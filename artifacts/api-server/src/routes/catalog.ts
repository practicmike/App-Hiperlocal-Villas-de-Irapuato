/**
 * Catálogo y fotos que carga el propio negocio desde su link.
 * El creador no captura menús: el negocio sube la foto de su menú (la IA lo lee)
 * o lo escribe a mano, y lo mantiene él ("Hoy no hay", precios).
 */
import express, { Router, type IRouter } from "express";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, catalogItemsTable, placePhotosTable, placesTable, MAX_CATALOG_ITEMS, MAX_PHOTOS } from "@workspace/db";
import {
  MerchantAddCatalogItemsBody,
  MerchantUpdateCatalogItemParams,
  MerchantUpdateCatalogItemBody,
  MerchantDeleteCatalogItemParams,
  MerchantDeletePhotoParams,
  MerchantSetOrderRulesBody,
  MerchantSetCoverPhotoParams,
  MerchantReorderPhotosBody,
  GetPlaceCatalogParams,
} from "@workspace/api-zod";
import { requireMerchant } from "../lib/merchant";
import { requireResident } from "../lib/auth";
import { rateLimit } from "../lib/rate-limit";
import { aiEnabled, config } from "../lib/config";
import { canHaveCatalog, readPackSize, readRules } from "../lib/catalog-core";
import { catalogDto, catalogOf, scanMenu } from "../lib/catalog";
import { photoUrl, sniffImage } from "../lib/photos";
import { getActivePlace } from "../lib/places";
import { isHome } from "../lib/homes";
import { notifyCreator } from "../lib/push";

const router: IRouter = Router();

const NO_CATALOG = "El catálogo es para negocios que llevan a domicilio a Villas.";

async function merchantCatalog(place: { id: string; kind: "comercio" | "oficio"; delivers: boolean; outsideVillas: boolean }) {
  // Se leen frescas: el negocio pudo cambiarlas hace un momento en otro teléfono.
  const [row] = await db.select({ orderRules: placesTable.orderRules }).from(placesTable).where(eq(placesTable.id, place.id)).limit(1);
  return {
    enabled: canHaveCatalog(place),
    aiEnabled: aiEnabled(),
    max: MAX_CATALOG_ITEMS,
    items: await catalogOf(place.id),
    rules: readRules(row?.orderRules),
  };
}

router.get("/merchant/catalog", requireMerchant, async (req, res) => {
  res.json(await merchantCatalog(req.merchantPlace!));
});

router.post("/merchant/catalog/items", requireMerchant, rateLimit("catalog-add", 60, 15 * 60_000), async (req, res) => {
  const p = req.merchantPlace!;
  if (!canHaveCatalog(p)) {
    res.status(403).json({ message: NO_CATALOG });
    return;
  }
  const { items } = MerchantAddCatalogItemsBody.parse(req.body);
  const [agg] = await db
    .select({ n: sql<number>`count(*)::int`, maxPos: sql<number>`coalesce(max(${catalogItemsTable.position}), -1)::int` })
    .from(catalogItemsTable)
    .where(eq(catalogItemsTable.placeId, p.id));
  const room = MAX_CATALOG_ITEMS - (agg?.n ?? 0);
  if (items.length > room) {
    res.status(400).json({ message: `Tu catálogo llega a ${MAX_CATALOG_ITEMS} productos. Te caben ${Math.max(0, room)} más.` });
    return;
  }
  if (items.length > 0) {
    const start = (agg?.maxPos ?? -1) + 1;
    await db.insert(catalogItemsTable).values(
      items.map((i, k) => ({
        placeId: p.id,
        section: i.section?.trim() ?? "",
        name: i.name.trim(),
        description: i.description?.trim() ?? "",
        price: i.price,
        available: i.available ?? true,
        // Un paquete necesita precio: sin él no hay forma de saber cuánto cuesta.
        packSize: i.price != null ? readPackSize(i.packSize) : null,
        position: start + k,
      })),
    );
  }
  res.status(201).json(await merchantCatalog(p));
});

/** Borrar todo para volver a cargar el catálogo. Envío y depósito no se tocan. */
router.delete("/merchant/catalog/items", requireMerchant, async (req, res) => {
  const p = req.merchantPlace!;
  await db.delete(catalogItemsTable).where(eq(catalogItemsTable.placeId, p.id));
  res.json(await merchantCatalog(p));
});

router.put("/merchant/catalog/items/:id", requireMerchant, async (req, res) => {
  const { id } = MerchantUpdateCatalogItemParams.parse(req.params);
  const b = MerchantUpdateCatalogItemBody.parse(req.body);
  const [row] = await db
    .update(catalogItemsTable)
    .set({
      name: b.name.trim(),
      price: b.price,
      ...(b.section !== undefined && { section: b.section.trim() }),
      ...(b.description !== undefined && { description: b.description.trim() }),
      ...(b.available !== undefined && { available: b.available }),
      ...(b.packSize !== undefined && { packSize: b.price != null ? readPackSize(b.packSize) : null }),
      updatedAt: new Date(),
    })
    .where(and(eq(catalogItemsTable.id, id), eq(catalogItemsTable.placeId, req.merchantPlace!.id)))
    .returning();
  if (!row) {
    res.status(404).json({ message: "Ese producto ya no está." });
    return;
  }
  res.json(catalogDto(row));
});

router.delete("/merchant/catalog/items/:id", requireMerchant, async (req, res) => {
  const { id } = MerchantDeleteCatalogItemParams.parse(req.params);
  await db
    .delete(catalogItemsTable)
    .where(and(eq(catalogItemsTable.id, id), eq(catalogItemsTable.placeId, req.merchantPlace!.id)));
  res.status(204).end();
});

/** Envío a domicilio y depósito por envase. Se guardan ya limpios. */
router.put("/merchant/catalog/rules", requireMerchant, async (req, res) => {
  const p = req.merchantPlace!;
  if (!canHaveCatalog(p)) {
    res.status(403).json({ message: NO_CATALOG });
    return;
  }
  const rules = readRules(MerchantSetOrderRulesBody.parse(req.body));
  await db.update(placesTable).set({ orderRules: rules, updatedAt: new Date() }).where(eq(placesTable.id, p.id));
  res.json(await merchantCatalog(p));
});

router.post(
  "/merchant/catalog/scan",
  requireMerchant,
  rateLimit("catalog-scan", 10, 60 * 60_000),
  express.raw({ type: () => true, limit: "4mb" }),
  async (req, res) => {
    if (!canHaveCatalog(req.merchantPlace!)) {
      res.status(403).json({ message: NO_CATALOG });
      return;
    }
    const buf = req.body as Buffer;
    const mime = Buffer.isBuffer(buf) ? sniffImage(buf) : null;
    if (!mime) {
      res.status(400).json({ message: "Eso no parece una foto (JPG, PNG o WebP)." });
      return;
    }
    if (!aiEnabled()) {
      res.status(503).json({ message: "Ahorita no puedo leer fotos. Agrega tus productos a mano." });
      return;
    }
    const read = await scanMenu(buf, mime);
    if (read === null) {
      res.status(502).json({ message: "No pude leer la foto. Intenta otra vez o agrégalos a mano." });
      return;
    }
    res.json(read);
  },
);

// ---------------------------------------------------------- vecino: ver catálogo
router.get("/places/:id/catalog", requireResident, async (req, res) => {
  const { id } = GetPlaceCatalogParams.parse(req.params);
  const place = await getActivePlace(id);
  if (!place || !canHaveCatalog(place)) {
    res.status(404).json({ message: "Este negocio no tiene catálogo." });
    return;
  }
  res.json({ items: await catalogOf(place.id), rules: readRules(place.orderRules) });
});

// ---------------------------------------------------------- fotos del negocio
async function photosOf(placeId: string) {
  const rows = await db
    .select({
      id: placePhotosTable.id,
      width: placePhotosTable.width,
      height: placePhotosTable.height,
      uploadedBy: placePhotosTable.uploadedBy,
    })
    .from(placePhotosTable)
    .where(eq(placePhotosTable.placeId, placeId))
    .orderBy(asc(placePhotosTable.position), asc(placePhotosTable.createdAt));
  return {
    max: MAX_PHOTOS,
    photos: rows.map((r) => ({ id: r.id, url: photoUrl(r.id), width: r.width, height: r.height, mine: r.uploadedBy === "comercio" })),
  };
}

/** Las fotos de las casas las sube el creador; el link de una casa no las toca. */
async function notHome(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (await isHome(req.merchantPlace!)) {
    res.status(403).json({ message: `Las fotos de la casa las sube ${config.creator.name}.` });
    return;
  }
  next();
}

router.get("/merchant/photos", requireMerchant, async (req, res) => {
  res.json(await photosOf(req.merchantPlace!.id));
});

router.post(
  "/merchant/photos",
  requireMerchant,
  notHome,
  rateLimit("merchant-photo", 20, 60 * 60_000),
  express.raw({ type: () => true, limit: "3mb" }),
  async (req, res) => {
    const p = req.merchantPlace!;
    const buf = req.body as Buffer;
    const mime = Buffer.isBuffer(buf) ? sniffImage(buf) : null;
    if (!mime) {
      res.status(400).json({ message: "Eso no parece una foto (JPG, PNG o WebP)." });
      return;
    }
    const [count] = await db
      .select({ n: sql<number>`count(*)::int`, maxPos: sql<number>`coalesce(max(${placePhotosTable.position}), -1)::int` })
      .from(placePhotosTable)
      .where(eq(placePhotosTable.placeId, p.id));
    if ((count?.n ?? 0) >= MAX_PHOTOS) {
      res.status(400).json({ message: `Ya tienes ${MAX_PHOTOS} fotos. Borra una para subir otra.` });
      return;
    }
    const dim = (h: unknown) => Math.max(1, Math.min(10000, Number(h) || 1));
    const [photo] = await db
      .insert(placePhotosTable)
      .values({
        placeId: p.id,
        // Al final; el negocio elige su portada con «Poner de portada».
        position: (count?.maxPos ?? -1) + 1,
        mime,
        width: dim(req.header("x-width")),
        height: dim(req.header("x-height")),
        data: buf,
        uploadedBy: "comercio",
      })
      .returning({ id: placePhotosTable.id, width: placePhotosTable.width, height: placePhotosTable.height });
    notifyCreator("foto", {
      title: `📷 ${p.name} subió una foto`,
      body: "Revisa que se vea bien.",
      url: `/panel?editar=${p.id}`,
      tag: `foto-${p.id}`,
    });
    res.status(201).json({ id: photo!.id, url: photoUrl(photo!.id), width: photo!.width, height: photo!.height });
  },
);

router.delete("/merchant/photos/:id", requireMerchant, notHome, async (req, res) => {
  const { id } = MerchantDeletePhotoParams.parse(req.params);
  await db.delete(placePhotosTable).where(and(eq(placePhotosTable.id, id), eq(placePhotosTable.placeId, req.merchantPlace!.id)));
  res.status(204).end();
});

/** El negocio acomoda sus fotos con las flechas; la primera queda de portada. */
router.put("/merchant/photos/order", requireMerchant, notHome, async (req, res) => {
  const { ids } = MerchantReorderPhotosBody.parse(req.body);
  const placeId = req.merchantPlace!.id;
  const rows = await db.select({ id: placePhotosTable.id }).from(placePhotosTable).where(eq(placePhotosTable.placeId, placeId));
  const mine = new Set(rows.map((r) => r.id));
  // Solo se acepta el orden completo de sus propias fotos: si algo cambió en otro teléfono, se recarga.
  if (ids.length !== mine.size || new Set(ids).size !== ids.length || !ids.every((x) => mine.has(x))) {
    res.status(409).json({ message: "Tus fotos cambiaron. Vuelve a intentarlo." });
    return;
  }
  await db.transaction(async (tx) => {
    for (const [position, pid] of ids.entries()) {
      await tx.update(placePhotosTable).set({ position }).where(eq(placePhotosTable.id, pid));
    }
  });
  res.json(await photosOf(placeId));
});

/** Cada negocio elige su portada: la foto elegida pasa al primer lugar y las demás conservan su orden. */
router.post("/merchant/photos/:id/cover", requireMerchant, notHome, async (req, res) => {
  const { id } = MerchantSetCoverPhotoParams.parse(req.params);
  const placeId = req.merchantPlace!.id;
  const rows = await db
    .select({ id: placePhotosTable.id })
    .from(placePhotosTable)
    .where(eq(placePhotosTable.placeId, placeId))
    .orderBy(asc(placePhotosTable.position), asc(placePhotosTable.createdAt));
  if (!rows.some((r) => r.id === id)) {
    res.status(404).json({ message: "Esa foto ya no está." });
    return;
  }
  const order = [id, ...rows.map((r) => r.id).filter((x) => x !== id)];
  await db.transaction(async (tx) => {
    for (const [position, pid] of order.entries()) {
      await tx.update(placePhotosTable).set({ position }).where(eq(placePhotosTable.id, pid));
    }
  });
  res.json(await photosOf(placeId));
});

export default router;
