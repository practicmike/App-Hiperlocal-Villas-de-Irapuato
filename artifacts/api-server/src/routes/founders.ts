/**
 * Lo que el negocio llena por su cuenta:
 * - El registro de fundador (/fundadores) crea su negocio oculto, «Por revisar».
 * - Desde su link cambia su información; el creador recibe aviso y puede deshacerlo.
 */
import { Router, type IRouter } from "express";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, placesTable, constellationsTable, placeChangesTable, residentsTable, type Place } from "@workspace/db";
import {
  FounderApplyBody,
  RequestBusinessBody,
  MerchantUpdateProfileBody,
  AdminListPlaceChangesParams,
  AdminRevertPlaceChangeParams,
  RequestMyBusinessBody,
} from "@workspace/api-zod";
import { rateLimit } from "../lib/rate-limit";
import { requireMerchant } from "../lib/merchant";
import { requireAdmin, requireResident, normalizePhone } from "../lib/auth";
import { cleanHours } from "../lib/hours";
import { refreshEmbedding } from "../lib/places";
import { notifyCreator } from "../lib/push";
import { inviterOf } from "../lib/invites";
import { ensureOwnerResident } from "../lib/owners";
import { GIRO_TO_CATEGORY } from "../lib/categories-core";

const router: IRouter = Router();

/** El giro que eligen en la presentación → la constelación más probable. El creador la ajusta al revisar. */
const GIRO_TO: Record<string, string[]> = {
  // Primero las 8 categorías nuevas; si aún no se aplican, las de antes.
  "Comida y bebidas": [GIRO_TO_CATEGORY["Comida y bebidas"]!, "antojos"],
  Salud: [GIRO_TO_CATEGORY.Salud!, "cuidar"],
  Educación: [GIRO_TO_CATEGORY["Educación"]!, "aprender"],
  "Servicio u oficio": [GIRO_TO_CATEGORY["Servicio u oficio"]!, "resolver"],
  Tienda: [GIRO_TO_CATEGORY.Tienda!, "resolver"],
  Arte: [GIRO_TO_CATEGORY.Arte!, "aprender", "resolver"],
  Belleza: [GIRO_TO_CATEGORY.Belleza!, "cuidar"],
  Mascotas: [GIRO_TO_CATEGORY.Mascotas!, "cuidar"],
};

async function guessConstellation(giro: string): Promise<string | null> {
  const all = await db.select().from(constellationsTable).orderBy(asc(constellationsTable.position));
  const daily = all.filter((c) => !c.isProperty);
  for (const id of GIRO_TO[giro] ?? []) if (daily.some((c) => c.id === id)) return id;
  return daily[0]?.id ?? null;
}

router.post("/founders/apply", rateLimit("founder-apply", 5, 60 * 60_000), async (req, res) => {
  const b = FounderApplyBody.parse(req.body);
  const whatsapp = normalizePhone(b.whatsapp);
  // Su cuenta de vecino va en el mismo registro: un solo aviso para Mike y un solo paso al aprobar.
  const ownerPhone = b.ownerPhone ? normalizePhone(b.ownerPhone) : null;
  const owner =
    ownerPhone && ownerPhone.length >= 12
      ? await ensureOwnerResident({
          name: b.contactName.trim(),
          phone: ownerPhone,
          zone: `Fundador · ${b.business.trim()}`.slice(0, 80),
        })
      : null;
  const alsoResident = owner?.created || owner?.resident.status === "pending" ? ` ${b.contactName.trim().split(/\s+/)[0]} también pide su cuenta de vecino.` : "";
  // Bienes raíces no es un lugar: sus casas, locales y terrenos los da de alta el creador.
  if (b.giro === "Bienes raíces") {
    notifyCreator("fundador", {
      title: `🚀 Fundador: ${b.business.trim()}`,
      body: `Bienes raíces: da de alta sus propiedades en Tu lugar en Villas.${alsoResident}`,
      url: "/panel?tab=vivir",
      tag: `fundador-${whatsapp}`,
    });
    res.status(201).json({ placeId: null });
    return;
  }
  const constellation = await guessConstellation(b.giro);
  if (!constellation) {
    res.status(201).json({ placeId: null });
    return;
  }
  const values = {
    constellation,
    name: b.business.trim(),
    category: b.giro.trim() || "Negocio",
    description: b.story.trim(),
    contactName: b.contactName.trim(),
    whatsapp,
    kind: b.where === "servicio" ? ("oficio" as const) : ("comercio" as const),
    outsideVillas: b.where === "fuera",
    delivers: b.delivers ?? false,
    welcomeOffer: b.welcomeOffer?.trim() || null,
    hours: cleanHours(b.hours),
    payments: [...new Set(b.payments ?? [])],
    active: false,
    pendingReview: true,
    verified: false,
    ...(owner && { ownerResidentId: owner.resident.id }),
  };
  // Si ya mandó su registro y sigue por revisar, se actualiza en vez de duplicarse.
  const [existing] = await db
    .select({ id: placesTable.id })
    .from(placesTable)
    .where(and(eq(placesTable.whatsapp, whatsapp), eq(placesTable.pendingReview, true)))
    .limit(1);
  const [place] = existing
    ? await db.update(placesTable).set({ ...values, updatedAt: new Date() }).where(eq(placesTable.id, existing.id)).returning()
    : await db.insert(placesTable).values(values).returning();
  notifyCreator("fundador", {
    title: `🚀 Fundador: ${place!.name}`,
    body: alsoResident
      ? `Revisa su ficha y luego, en Vecinos, «Aprobar y publicar»: un solo WhatsApp para los dos.${alsoResident}`
      : "Revísalo y publícalo desde su ficha.",
    url: `/panel?editar=${place!.id}`,
    tag: `fundador-${place!.id}`,
  });
  res.status(201).json({ placeId: place!.id, residentPending: owner ? owner.resident.status === "pending" : null });
});

/**
 * «Tengo un negocio u oficio» desde /unirme: queda oculto, «Por revisar», con
 * quién lo invitó. Si también vive en Villas, pide su cuenta de vecino (pendiente).
 * Los dueños de fuera de Villas solo tendrán su link de comercio.
 */
router.post("/business/request", rateLimit("business-request", 5, 60 * 60_000), async (req, res) => {
  const b = RequestBusinessBody.parse(req.body);
  const whatsapp = normalizePhone(b.whatsapp);
  const personal = b.livesInVillas ? normalizePhone(b.phone?.trim() || b.whatsapp) : null;
  if (whatsapp.length < 12 || (personal !== null && personal.length < 12)) {
    res.status(400).json({ message: "Revisa el WhatsApp: son 10 dígitos." });
    return;
  }
  const inviter = await inviterOf(b.invitedBy);

  // Su cuenta personal, solo si vive en Villas y aún no la tiene.
  const residentRequest = async (placeId?: string) => {
    if (!personal) return false;
    const { resident, created } = await ensureOwnerResident({
      name: b.contactName.trim(),
      phone: personal,
      zone: b.zone?.trim() || null,
      invitedById: inviter?.id ?? null,
    });
    if (placeId) await db.update(placesTable).set({ ownerResidentId: resident.id }).where(eq(placesTable.id, placeId));
    return created;
  };

  // Bienes raíces no es un lugar: sus casas, locales y terrenos los da de alta el creador en «Tu lugar en Villas».
  if (b.giro === "Bienes raíces") {
    const asResident = await residentRequest();
    const parts = [
      `${b.contactName.trim()} · WhatsApp ${whatsapp.replace(/^52/, "")}.`,
      inviter ? `Lo invita ${inviter.name}.` : null,
      asResident ? "También pide su cuenta de vecino." : null,
      "Da de alta sus propiedades en Tu lugar en Villas.",
    ];
    notifyCreator("solicitud", {
      title: `🏡 ${b.business.trim()} quiere ofrecer propiedades`,
      body: parts.filter(Boolean).join(" "),
      url: "/panel?tab=vivir",
      tag: `inmuebles-${whatsapp}`,
    });
    res.status(201).end();
    return;
  }

  const constellation = await guessConstellation(b.giro);
  if (!constellation) {
    res.status(400).json({ message: "Aún no se pueden registrar negocios. Escríbele directo a quien te invitó." });
    return;
  }
  const values = {
    constellation,
    name: b.business.trim(),
    category: b.giro.trim() || "Negocio",
    description: b.story.trim(),
    contactName: b.contactName.trim(),
    whatsapp,
    kind: b.where === "servicio" ? ("oficio" as const) : ("comercio" as const),
    outsideVillas: b.where === "fuera",
    active: false,
    pendingReview: true,
    verified: false,
    invitedById: inviter?.id ?? null,
  };
  // Si ya lo mandó y sigue por revisar, se actualiza en vez de duplicarse.
  const [existing] = await db
    .select({ id: placesTable.id })
    .from(placesTable)
    .where(and(eq(placesTable.whatsapp, whatsapp), eq(placesTable.pendingReview, true)))
    .limit(1);
  const [place] = existing
    ? await db.update(placesTable).set({ ...values, updatedAt: new Date() }).where(eq(placesTable.id, existing.id)).returning()
    : await db.insert(placesTable).values(values).returning();
  const asResident = await residentRequest(place!.id);

  const parts = [
    `${b.contactName.trim()} · ${values.category}.`,
    b.where === "fuera" ? "Fuera de Villas." : null,
    inviter ? `Lo invita ${inviter.name}.` : null,
    asResident ? "También pide su cuenta de vecino: al aprobarlo en Vecinos, un solo WhatsApp para los dos." : null,
    "Revísalo en el panel.",
  ];
  notifyCreator("solicitud", {
    title: `🏪 ${place!.name} quiere entrar`,
    body: parts.filter(Boolean).join(" "),
    url: `/panel?editar=${place!.id}`,
    tag: `negocio-${place!.id}`,
  });
  res.status(201).end();
});

/**
 * Un vecino con cuenta suma lo que hace (negocio, servicio, emprendimiento).
 * Queda oculto y «Por revisar», ya ligado a su cuenta: puede entrar y llenar
 * su información mientras Mike lo revisa.
 */
router.post("/me/businesses/request", requireResident, rateLimit("my-business", 5, 60 * 60_000), async (req, res) => {
  const r = req.resident!;
  const b = RequestMyBusinessBody.parse(req.body);
  const whatsapp = b.whatsapp?.trim() ? normalizePhone(b.whatsapp) : r.phone;
  if (whatsapp.length < 12) {
    res.status(400).json({ message: "Revisa el WhatsApp del negocio: son 10 dígitos." });
    return;
  }
  const constellation = await guessConstellation(b.giro);
  if (!constellation) {
    res.status(400).json({ message: "Aún no se pueden registrar negocios. Escríbele a Mike." });
    return;
  }
  const [place] = await db
    .insert(placesTable)
    .values({
      constellation,
      name: b.business.trim(),
      category: b.giro.trim() || "Negocio",
      description: b.story.trim(),
      contactName: r.name,
      whatsapp,
      kind: b.where === "servicio" ? "oficio" : "comercio",
      outsideVillas: b.where === "fuera",
      active: false,
      pendingReview: true,
      verified: false,
      ownerResidentId: r.id,
    })
    .returning();
  notifyCreator("solicitud", {
    title: `🏪 ${r.name.split(" ")[0]} sumó «${place!.name}»`,
    body: `${place!.category}${b.where === "fuera" ? " · fuera de Villas" : ""}. Revísalo y publícalo desde su ficha.`,
    url: `/panel?editar=${place!.id}`,
    tag: `negocio-${place!.id}`,
  });
  res.status(201).json({ id: place!.id, name: place!.name, active: false, isProperty: false, mine: true, category: place!.category });
});

// ------------------------------------------------------------ el negocio edita lo suyo

const profileOf = (p: Place) => ({
  description: p.description,
  hours: p.hours ?? null,
  welcomeOffer: p.welcomeOffer,
  delivers: p.delivers,
  payments: p.payments,
  whatsapp: p.whatsapp.replace(/^52(?=\d{10}$)/, ""),
});

router.get("/merchant/profile", requireMerchant, async (req, res) => {
  res.json(profileOf(req.merchantPlace!));
});

router.put("/merchant/profile", requireMerchant, rateLimit("merchant-profile", 30, 60 * 60_000), async (req, res) => {
  const p = req.merchantPlace!;
  const b = MerchantUpdateProfileBody.parse(req.body);
  const next = {
    description: b.description.trim(),
    hours: cleanHours(b.hours),
    welcomeOffer: b.welcomeOffer?.trim() || null,
    delivers: b.delivers,
    payments: [...new Set(b.payments ?? [])],
    whatsapp: normalizePhone(b.whatsapp),
  };
  if (next.whatsapp.length < 12) {
    res.status(400).json({ message: "Revisa tu WhatsApp: son 10 dígitos." });
    return;
  }
  const prev = { description: p.description, hours: p.hours ?? null, welcomeOffer: p.welcomeOffer, delivers: p.delivers, payments: p.payments, whatsapp: p.whatsapp };
  const fields = (Object.keys(next) as Array<keyof typeof next>).filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(next[k]));
  if (fields.length === 0) {
    res.json(profileOf(p));
    return;
  }
  const before = Object.fromEntries(fields.map((k) => [k, prev[k]]));
  const after = Object.fromEntries(fields.map((k) => [k, next[k]]));
  const [saved] = await db
    .update(placesTable)
    .set({ ...after, ...(fields.includes("description") && { embedding: null }), updatedAt: new Date() })
    .where(eq(placesTable.id, p.id))
    .returning();
  await db.insert(placeChangesTable).values({ placeId: p.id, before, after });
  if (fields.includes("description")) refreshEmbedding(saved!);
  const LABEL: Record<string, string> = { description: "descripción", hours: "horario", welcomeOffer: "regalo", delivers: "a domicilio", payments: "formas de pago", whatsapp: "WhatsApp" };
  notifyCreator("cambio", {
    title: `✏️ ${p.name} cambió su información`,
    body: `Cambió: ${fields.map((f) => LABEL[f]).join(", ")}. Lo puedes deshacer en su ficha.`,
    url: `/panel?editar=${p.id}`,
    tag: `cambio-${p.id}`,
  });
  res.json(profileOf(saved!));
});

// ------------------------------------------------------------ el creador revisa y deshace

router.get("/admin/places/:id/changes", requireAdmin, async (req, res) => {
  const { id } = AdminListPlaceChangesParams.parse(req.params);
  const rows = await db
    .select()
    .from(placeChangesTable)
    .where(eq(placeChangesTable.placeId, id))
    .orderBy(desc(placeChangesTable.createdAt))
    .limit(10);
  res.json(
    rows.map((r) => ({
      id: r.id,
      fields: Object.keys(r.after),
      before: r.before,
      after: r.after,
      createdAt: r.createdAt.toISOString(),
      revertedAt: r.revertedAt?.toISOString() ?? null,
    })),
  );
});

router.post("/admin/changes/:id/revert", requireAdmin, async (req, res) => {
  const { id } = AdminRevertPlaceChangeParams.parse(req.params);
  const [c] = await db.select().from(placeChangesTable).where(eq(placeChangesTable.id, id)).limit(1);
  if (!c || c.revertedAt) {
    res.status(204).end();
    return;
  }
  const [saved] = await db
    .update(placesTable)
    .set({ ...c.before, ...("description" in c.before && { embedding: null }), updatedAt: new Date() })
    .where(eq(placesTable.id, c.placeId))
    .returning();
  await db.update(placeChangesTable).set({ revertedAt: new Date() }).where(eq(placeChangesTable.id, id));
  if (saved && "description" in c.before) refreshEmbedding(saved);
  res.status(204).end();
});

export default router;
