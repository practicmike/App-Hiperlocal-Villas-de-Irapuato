/**
 * «Busco ser vecino de Villas».
 *
 * - Prospecto: vecino con sesión (se quiere mudar dentro de Villas) o visitante
 *   sin cuenta, que vuelve a su búsqueda con una cookie propia.
 * - Quien ofrece casa: abre el link de modo comercio de su casa (el mismo de los
 *   comercios). Ve búsquedas sin nombres y ofrece sus casas (las que comparten su WhatsApp).
 * - Creador: ve todo, corrige el texto público, despublica y ofrece cualquier casa.
 * Al aceptar: vecino o casa con contacto directo → WhatsApp entre ellos; si no, Mike los presenta.
 */
import { Router, type IRouter, type Request, type Response } from "express";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db, homeOffersTable, homeWishesTable, leadsTable, placesTable, residentsTable, type HomeWish } from "@workspace/db";
import {
  SaveMyHomeWishBody,
  UpdateMyHomeWishBody,
  RespondHomeOfferParams,
  RespondHomeOfferBody,
  MerchantOfferHomeBody,
  AdminUpdateHomeWishParams,
  AdminUpdateHomeWishBody,
  AdminOfferHomeBody,
  MerchantDescribeHomeParams,
  RefineTextBody,
  MerchantDescribeHomeBody,
} from "@workspace/api-zod";
import { refreshEmbedding } from "../lib/places";
import { refineText } from "../lib/refine";
import { hashToken, newToken, normalizePhone, requireAdmin } from "../lib/auth";
import { requireMerchant, firstName } from "../lib/merchant";
import { rateLimit } from "../lib/rate-limit";
import { hasProfanity, isBlockedSearch } from "../lib/content-filter";
import { notifyCreator } from "../lib/push";
import { aiStatus, config } from "../lib/config";
import {
  activeHomes,
  canOffer,
  homesOfOfferer,
  isHome,
  markOffersSeen,
  matchDto,
  matchHome,
  myWishDto,
  newExpiry,
  offerStatus,
  offersOf,
  understandWish,
  wishStatus,
  liveOffers,
  MAX_LIVE_OFFERS,
} from "../lib/homes";

const router: IRouter = Router();

export const VIVIR_COOKIE = "villas_vivir";
const COOKIE_DAYS = 180;

const isResident = (req: Request) => req.resident?.status === "approved";

/** La búsqueda de quien pregunta (la más reciente que no cerró). */
async function myWish(req: Request): Promise<HomeWish | null> {
  if (isResident(req)) {
    const [w] = await db
      .select()
      .from(homeWishesTable)
      .where(and(eq(homeWishesTable.residentId, req.resident!.id), ne(homeWishesTable.status, "closed")))
      .orderBy(desc(homeWishesTable.createdAt))
      .limit(1);
    return w ?? null;
  }
  const token = req.cookies?.[VIVIR_COOKIE];
  if (typeof token !== "string" || token.length < 20) return null;
  const [w] = await db.select().from(homeWishesTable).where(eq(homeWishesTable.ownerTokenHash, hashToken(token))).limit(1);
  return w && w.status !== "closed" ? w : null;
}

function setVivirCookie(res: Response, token: string) {
  res.cookie(VIVIR_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction,
    path: "/",
    expires: new Date(Date.now() + COOKIE_DAYS * 86_400_000),
  });
}

// ------------------------------------------------------------------ prospecto

router.get("/homes/wish", async (req, res) => {
  const wish = await myWish(req);
  const dto = wish ? await myWishDto(wish) : null;
  if (wish) await markOffersSeen(wish.id);
  res.json({ wish: dto, isResident: isResident(req) });
});

router.post("/homes/wish", rateLimit("home-wish", 10, 60 * 60_000), async (req, res) => {
  const body = SaveMyHomeWishBody.parse(req.body);
  const text = body.text.trim();
  if (await isBlockedSearch(text)) {
    res.status(400).json({ message: "Cuéntalo sin groserías, por favor." });
    return;
  }
  const existing = await myWish(req);
  const resident = isResident(req);

  let guestName: string | null = null;
  let guestPhone: string | null = null;
  if (!resident) {
    guestName = body.name?.trim() || existing?.guestName || null;
    const digits = body.phone ? normalizePhone(body.phone) : (existing?.guestPhone ?? "");
    guestPhone = digits.length >= 12 && digits.length <= 15 ? digits : null;
    if (!guestName || guestName.length < 2) {
      res.status(400).json({ message: "Escribe tu nombre." });
      return;
    }
    if (!guestPhone) {
      res.status(400).json({ message: "Escribe tu WhatsApp a 10 dígitos." });
      return;
    }
  }

  const read = await understandWish(text);
  const values = {
    text,
    publicText: read.publicText,
    operation: read.operation,
    propertyType: read.propertyType ?? null,
    bedrooms: read.bedrooms,
    budgetMax: read.budgetMax,
    moveWhen: read.moveWhen,
    tags: read.tags,
    embedding: read.embedding,
    updatedAt: new Date(),
  };

  let wish: HomeWish;
  if (existing) {
    // Reescribir no reinicia la vigencia ni borra ofertas; si estaba vencida o pausada, vuelve a estar activa.
    const revive = existing.status === "paused" || wishStatus(existing) === "expired";
    [wish] = (await db
      .update(homeWishesTable)
      .set({ ...values, guestName, guestPhone, ...(revive ? { status: "active" as const, expiresAt: newExpiry() } : {}) })
      .where(eq(homeWishesTable.id, existing.id))
      .returning()) as [HomeWish];
  } else {
    let token: string | null = null;
    if (!resident) {
      token = newToken();
      setVivirCookie(res, token);
    }
    [wish] = (await db
      .insert(homeWishesTable)
      .values({
        ...values,
        residentId: resident ? req.resident!.id : null,
        guestName,
        guestPhone,
        ownerTokenHash: token ? hashToken(token) : null,
        expiresAt: newExpiry(),
      })
      .returning()) as [HomeWish];
    // Quien ofrece casas no recibe avisos: te dice cuál le queda para que le avises tú por WhatsApp.
    const best = (await activeHomes())
      .map((h) => ({ h, m: matchHome(wish!, h, "creador") }))
      .filter((x) => x.m && x.m.score >= 0.5)
      .sort((a, b) => b.m!.score - a.m!.score)[0];
    notifyCreator("vivir", {
      title: resident ? "🏡 Un vecino busca casa en Villas" : "🏡 Alguien busca casa en Villas",
      body: best
        ? `Le queda «${best.h.name}» (${Math.round(best.m!.score * 100)}%). Avísale a quien la ofrece.`
        : read.publicText.slice(0, 120),
      url: "/panel?tab=vivir",
      tag: `vivir-${wish.id}`,
    });
  }
  res.status(201).json(await myWishDto(wish));
});

router.post("/ai/refine", rateLimit("refine", 60, 60 * 60_000), async (req, res) => {
  const { text, kind, context, placeContext } = RefineTextBody.parse(req.body);
  // Negocios: solo la lista de groserías. La moderación automática puede marcar textos normales
  // (una barbacoa «de borrego en hoyo» le suena a violencia) y Mike revisa cada cambio igual.
  if (kind === "lugar" ? hasProfanity(text) : await isBlockedSearch(text)) {
    res.status(400).json({ message: "Cuéntalo sin groserías, por favor." });
    return;
  }
  const refined = await refineText(text, kind, kind === "casa" ? (context ?? null) : null, kind === "lugar" ? (placeContext ?? null) : null);
  if (!refined) {
    const admin = req.resident?.role === "admin" && req.resident.status === "approved";
    res.status(503).json({
      message: aiStatus.noCredits
        ? admin
          ? "Tu cuenta de OpenAI se quedó sin saldo. Recárgala en platform.openai.com → Billing y vuelve a intentar. Mientras, la búsqueda sigue funcionando por palabras."
          : "La IA está en pausa por ahora. Tu texto se guarda igual tal como lo escribiste."
        : "La IA no respondió esta vez. Intenta de nuevo en un momento.",
    });
    return;
  }
  res.json({ text: refined });
});

router.post("/homes/wish/forget", (_req, res) => {
  res.clearCookie(VIVIR_COOKIE, { path: "/" });
  res.status(204).end();
});

router.patch("/homes/wish", async (req, res) => {
  const body = UpdateMyHomeWishBody.parse(req.body);
  const wish = await myWish(req);
  if (!wish) {
    res.status(404).json({ message: "No tienes una búsqueda activa." });
    return;
  }
  // En revisión solo se puede borrar (cerrar). El admin sí puede moverle a la suya.
  const admin = req.resident?.role === "admin" && req.resident.status === "approved";
  if (wish.status === "hidden" && body.status !== "closed" && !admin) {
    res.status(403).json({ message: "Mike está revisando tu búsqueda." });
    return;
  }
  const set: Partial<typeof homeWishesTable.$inferInsert> = { updatedAt: new Date() };
  if (body.status) set.status = body.status;
  if (body.renew || (body.status === "active" && wishStatus(wish) === "expired")) {
    set.status = "active";
    set.expiresAt = newExpiry();
  }
  if (body.operation !== undefined) set.operation = body.operation;
  if (body.bedrooms !== undefined) set.bedrooms = body.bedrooms;
  if (body.propertyType !== undefined) set.propertyType = body.propertyType;
  if (body.tags) set.tags = [...new Set(body.tags.map((t) => t.trim()).filter(Boolean))].slice(0, 12);
  const [updated] = (await db.update(homeWishesTable).set(set).where(eq(homeWishesTable.id, wish.id)).returning()) as [HomeWish];
  if (body.status === "closed") {
    // Cerrada: lo que esperaba respuesta ya no cuenta.
    await db
      .update(homeOffersTable)
      .set({ status: "declined", respondedAt: new Date() })
      .where(and(eq(homeOffersTable.wishId, wish.id), eq(homeOffersTable.status, "sent")));
  }
  res.json(await myWishDto(updated));
});

router.post("/homes/offers/:id/response", rateLimit("home-answer", 40, 60 * 60_000), async (req, res) => {
  const { id } = RespondHomeOfferParams.parse(req.params);
  const { accept } = RespondHomeOfferBody.parse(req.body);
  const wish = await myWish(req);
  const [row] = wish
    ? await db
        .select({ offer: homeOffersTable, place: placesTable })
        .from(homeOffersTable)
        .innerJoin(placesTable, eq(homeOffersTable.placeId, placesTable.id))
        .where(and(eq(homeOffersTable.id, id), eq(homeOffersTable.wishId, wish.id)))
        .limit(1)
    : [];
  if (!wish || !row) {
    res.status(404).json({ message: "Esa oferta ya no existe." });
    return;
  }
  const status = offerStatus(row.offer);
  if (status !== "sent") {
    res.status(409).json({ message: status === "expired" ? "Esa oferta venció." : "Ya respondiste esta oferta." });
    return;
  }
  if (!accept) {
    await db.update(homeOffersTable).set({ status: "declined", respondedAt: new Date() }).where(eq(homeOffersTable.id, id));
    res.json({ via: null, whatsapp: null });
    return;
  }

  // Vecino ↔ quien ofrece: directo. Visitante: directo solo si la casa lo permite; si no, Mike los presenta.
  const via = wish.residentId || (row.place.directContact && row.offer.sentBy === "anunciante") ? "directo" : "creador";
  await db.update(homeOffersTable).set({ status: "accepted", via, respondedAt: new Date() }).where(eq(homeOffersTable.id, id));

  const who = wish.residentId
    ? (await db.select().from(residentsTable).where(eq(residentsTable.id, wish.residentId)).limit(1))[0]
    : null;
  const name = who?.name ?? wish.guestName;
  const phone = who?.phone ?? wish.guestPhone;
  // Queda también en «Interesados», como cualquier contacto de una casa.
  await db.insert(leadsTable).values({ placeId: row.place.id, source: "casa", via: via === "directo" ? "vendedor" : "creador", name, phone });
  notifyCreator("interesado", {
    title: `🏠 Match: ${row.place.name}`,
    body: via === "creador" ? `A ${name ?? "alguien"} le interesa. Preséntalos.` : `${name ?? "Un vecino"} ya habla con quien la ofrece.`,
    url: "/panel?tab=vivir",
    tag: `match-${id}`,
  });
  res.json({ via, whatsapp: via === "directo" ? row.place.whatsapp : null });
});

// ------------------------------------------------------------------ quien ofrece casa

router.get("/merchant/homes", requireMerchant, async (req, res) => {
  const place = req.merchantPlace!;
  if (!(await isHome(place))) {
    res.status(404).json({ message: "Este link es de un comercio, no de una casa." });
    return;
  }
  const homes = await homesOfOfferer(place);
  const now = new Date();
  const wishes = (await db.select().from(homeWishesTable).where(eq(homeWishesTable.status, "active")).orderBy(desc(homeWishesTable.createdAt)))
    .filter((w) => wishStatus(w, now) === "active");
  const allOffers = await offersOf(wishes.map((w) => w.id));
  const homeIds = new Set(homes.map((h) => h.id));

  const demand = wishes
    .map((w) => {
      const offers = allOffers.filter((o) => o.offer.wishId === w.id).map((o) => o.offer);
      const matches = homes
        .map((h) => matchHome(w, h, "anunciante"))
        .filter((m): m is NonNullable<typeof m> => m !== null)
        .sort((a, b) => b.score - a.score)
        .map(matchDto);
      return {
        id: w.id,
        publicText: w.publicText,
        operation: w.operation,
        bedrooms: w.bedrooms,
        budgetMax: w.budgetMax,
        moveWhen: w.moveWhen,
        tags: w.tags ?? [],
        isResident: w.residentId !== null,
        createdAt: w.createdAt.toISOString(),
        matches,
        offeredPlaceIds: offers.filter((o) => homeIds.has(o.placeId)).map((o) => o.placeId),
        full: liveOffers(offers, now) >= MAX_LIVE_OFFERS,
      };
    })
    // Solo búsquedas a las que alguna de sus casas les aplica (misma operación), las que mejor le quedan primero.
    .filter((d) => d.matches.length > 0)
    .sort((a, b) => (b.matches[0]?.score ?? 0) - (a.matches[0]?.score ?? 0) || b.createdAt.localeCompare(a.createdAt));

  const tagCount = new Map<string, number>();
  for (const w of wishes) for (const t of w.tags ?? []) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);

  // Ofertas viejas (búsquedas ya cerradas o vencidas) también: el anunciante quiere ver con quién hizo match.
  const older = homes.length
    ? await db
        .select({ offer: homeOffersTable, place: placesTable, wish: homeWishesTable })
        .from(homeOffersTable)
        .innerJoin(placesTable, eq(homeOffersTable.placeId, placesTable.id))
        .innerJoin(homeWishesTable, eq(homeOffersTable.wishId, homeWishesTable.id))
        .where(inArray(homeOffersTable.placeId, [...homeIds]))
        .orderBy(desc(homeOffersTable.createdAt))
        .limit(50)
    : [];
  const residentIds = [...new Set(older.map((o) => o.wish.residentId).filter((x): x is string => !!x))];
  const residents = residentIds.length
    ? await db.select({ id: residentsTable.id, name: residentsTable.name, phone: residentsTable.phone }).from(residentsTable).where(inArray(residentsTable.id, residentIds))
    : [];

  res.json({
    homes: homes.map((h) => ({ placeId: h.id, name: h.name, operation: h.operation, priceLabel: h.priceLabel, bedrooms: h.bedrooms, description: h.description })),
    counts: {
      renta: wishes.filter((w) => w.operation === "renta").length,
      venta: wishes.filter((w) => w.operation === "venta").length,
      similar: demand.filter((d) => (d.matches[0]?.score ?? 0) >= 60).length,
    },
    topTags: [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t),
    wishes: demand,
    offers: older.map(({ offer, place: p, wish }) => {
      const status = offerStatus(offer, now);
      const direct = status === "accepted" && offer.via === "directo";
      const r = wish.residentId ? residents.find((x) => x.id === wish.residentId) : null;
      return {
        id: offer.id,
        placeName: p.name,
        wishPublicText: wish.publicText,
        status,
        via: offer.via,
        contactName: direct ? firstName(r?.name ?? wish.guestName ?? "") || null : null,
        contactWhatsapp: direct ? (r?.phone ?? wish.guestPhone) : null,
        createdAt: offer.createdAt.toISOString(),
      };
    }),
  });
});

router.put("/merchant/homes/:id", requireMerchant, rateLimit("home-describe", 30, 60 * 60_000), async (req, res) => {
  const { id } = MerchantDescribeHomeParams.parse(req.params);
  const { description } = MerchantDescribeHomeBody.parse(req.body);
  const home = (await homesOfOfferer(req.merchantPlace!)).find((h) => h.id === id);
  if (!home) {
    res.status(403).json({ message: "Esa casa no es tuya en OrbiTú." });
    return;
  }
  if (await isBlockedSearch(description)) {
    res.status(400).json({ message: "Cuéntalo sin groserías, por favor." });
    return;
  }
  const [updated] = await db
    .update(placesTable)
    .set({ description: description.trim(), embedding: null, updatedAt: new Date() })
    .where(eq(placesTable.id, id))
    .returning();
  // Con la descripción nueva cambia el match: se recalcula su significado en segundo plano.
  if (updated) refreshEmbedding(updated);
  res.status(204).end();
});

router.post("/merchant/homes/offers", requireMerchant, rateLimit("home-offer", 30, 60 * 60_000), async (req, res) => {
  const body = MerchantOfferHomeBody.parse(req.body);
  const homes = await homesOfOfferer(req.merchantPlace!);
  const home = homes.find((h) => h.id === body.placeId);
  if (!home) {
    res.status(403).json({ message: "Esa casa no está a tu nombre. Escríbele a Mike." });
    return;
  }
  const [wish] = await db.select().from(homeWishesTable).where(eq(homeWishesTable.id, body.wishId)).limit(1);
  const check = await canOffer(wish, home);
  if (!check.ok) {
    res.status(check.status).json({ message: check.message });
    return;
  }
  await db.insert(homeOffersTable).values({ wishId: wish!.id, placeId: home.id, message: body.message?.trim() || null, sentBy: "anunciante" });
  res.status(201).end();
});

// ------------------------------------------------------------------ creador

router.get("/admin/homes", requireAdmin, async (_req, res) => {
  const wishes = await db.select().from(homeWishesTable).orderBy(desc(homeWishesTable.createdAt)).limit(300);
  const homes = await activeHomes();
  const offers = await offersOf(wishes.map((w) => w.id));
  const residentIds = [...new Set(wishes.map((w) => w.residentId).filter((x): x is string => !!x))];
  const residents = residentIds.length ? await db.select().from(residentsTable).where(inArray(residentsTable.id, residentIds)) : [];
  const now = new Date();
  res.json({
    wishes: wishes.map((w) => {
      const r = w.residentId ? residents.find((x) => x.id === w.residentId) : null;
      return {
        id: w.id,
        text: w.text,
        publicText: w.publicText,
        operation: w.operation,
        bedrooms: w.bedrooms,
        budgetMax: w.budgetMax,
        moveWhen: w.moveWhen,
        tags: w.tags ?? [],
        status: wishStatus(w, now),
        isResident: !!w.residentId,
        name: r?.name ?? w.guestName ?? "Sin nombre",
        phone: r?.phone ?? w.guestPhone,
        zone: r?.zone ?? null,
        expiresAt: w.expiresAt.toISOString(),
        createdAt: w.createdAt.toISOString(),
        offers: offers
          .filter((o) => o.offer.wishId === w.id)
          .map(({ offer, place }) => ({
            id: offer.id,
            placeName: place.name,
            sentBy: offer.sentBy,
            status: offerStatus(offer, now),
            via: offer.via,
            score: Math.round((matchHome(w, place)?.score ?? 0) * 100),
            createdAt: offer.createdAt.toISOString(),
          })),
        matches: homes
          .map((h) => matchHome(w, h, "creador"))
          .filter((m): m is NonNullable<typeof m> => m !== null)
          .sort((a, b) => b.score - a.score)
          .slice(0, 5)
          .map(matchDto),
      };
    }),
    homes: homes.map((h) => ({ placeId: h.id, name: h.name, operation: h.operation, priceLabel: h.priceLabel, bedrooms: h.bedrooms, description: h.description })),
    // Para avisarle por WhatsApp a quien ofrece cada casa (solo lo ve el creador).
    offerers: homes.map((h) => ({ placeId: h.id, contactName: h.contactName, whatsapp: h.whatsapp })),
  });
});

router.patch("/admin/homes/wishes/:id", requireAdmin, async (req, res) => {
  const { id } = AdminUpdateHomeWishParams.parse(req.params);
  const body = AdminUpdateHomeWishBody.parse(req.body);
  const set: Partial<typeof homeWishesTable.$inferInsert> = { updatedAt: new Date() };
  if (body.publicText) set.publicText = body.publicText.trim();
  if (body.status) set.status = body.status;
  await db.update(homeWishesTable).set(set).where(eq(homeWishesTable.id, id));
  res.status(204).end();
});

router.post("/admin/homes/offers", requireAdmin, async (req, res) => {
  const body = AdminOfferHomeBody.parse(req.body);
  const [home] = (await activeHomes()).filter((h) => h.id === body.placeId);
  if (!home) {
    res.status(404).json({ message: "Esa casa no está activa." });
    return;
  }
  const [wish] = await db.select().from(homeWishesTable).where(eq(homeWishesTable.id, body.wishId)).limit(1);
  const check = await canOffer(wish, home);
  if (!check.ok) {
    res.status(check.status).json({ message: check.message });
    return;
  }
  await db.insert(homeOffersTable).values({ wishId: wish!.id, placeId: home.id, message: body.message?.trim() || null, sentBy: "creador" });
  res.status(201).end();
});

export default router;
