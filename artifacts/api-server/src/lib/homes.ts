/**
 * «Busco ser vecino de Villas»: lectura con IA, casas que aplican y cómo se ve
 * cada búsqueda y cada oferta según quién pregunta.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  db,
  constellationsTable,
  homeOffersTable,
  homeWishesTable,
  placesTable,
  type HomeOffer,
  type HomeWish,
  type Place,
} from "@workspace/db";
import { config, aiEnabled } from "./config";
import { embed } from "./ai";
import { logger } from "./logger";
import { cosineSimilarity, placeFacts } from "./search-core";
import { photosByPlace } from "./photos";
import { KNOWN_TAGS, detailLevel, homeKind, kindFits, readWish, scrubPersonal, wishMatch, type Audience, type MatchExplained, type WishFacts, type WishKind } from "./homes-core";

/** Reglas del flujo. */
export const WISH_DAYS = 30;
export const OFFER_DAYS = 7;
export const MAX_LIVE_OFFERS = 5;

const DAY = 86_400_000;

export type WishStatus = "active" | "paused" | "closed" | "hidden" | "expired";
export type OfferStatus = "sent" | "accepted" | "declined" | "expired";

export function wishStatus(w: HomeWish, now = new Date()): WishStatus {
  return w.status === "active" && w.expiresAt < now ? "expired" : w.status;
}

/** Sin respuesta en 7 días, la oferta vence y libera su lugar. */
export function offerStatus(o: HomeOffer, now = new Date()): OfferStatus {
  return o.status === "sent" && now.getTime() - o.createdAt.getTime() > OFFER_DAYS * DAY ? "expired" : o.status;
}

export const wishFacts = (w: HomeWish): WishFacts => ({
  operation: w.operation,
  propertyType: w.propertyType,
  bedrooms: w.bedrooms,
  budgetMax: w.budgetMax,
  moveWhen: w.moveWhen,
  tags: w.tags ?? [],
});

/** Lo que entiende la IA de lo que escribió alguien. Sin IA (o si falla), las palabras clave. */
export async function understandWish(text: string): Promise<WishFacts & { publicText: string; embedding: number[] | null }> {
  const base = readWish(text);
  let facts: WishFacts = base;
  let publicText = scrubPersonal(text);
  if (aiEnabled()) {
    try {
      const ai = await askAi(text);
      facts = {
        operation: ai.operation ?? base.operation,
        propertyType: ai.propertyType ?? base.propertyType ?? null,
        bedrooms: ai.bedrooms ?? base.bedrooms,
        budgetMax: ai.budgetMax ?? base.budgetMax,
        moveWhen: ai.moveWhen ?? base.moveWhen,
        tags: ai.tags.length ? ai.tags : base.tags,
      };
      // La IA quita datos personales; el filtro local revisa otra vez por si algo se le pasó.
      if (ai.publicText && ai.publicText.length >= Math.min(40, text.length * 0.5)) publicText = scrubPersonal(ai.publicText);
    } catch (err) {
      logger.warn({ err }, "understandWish AI failed, using keywords");
    }
  }
  const embedding = await embed(`${publicText}. ${facts.tags.join(", ")}`);
  return { ...facts, publicText, embedding };
}

interface AiWish {
  operation: "renta" | "venta" | null;
  propertyType: WishKind | null;
  bedrooms: number | null;
  budgetMax: number | null;
  moveWhen: string | null;
  tags: string[];
  publicText: string | null;
}

async function askAi(text: string): Promise<AiWish> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${config.openai.apiKey}` },
    body: JSON.stringify({
      model: config.openai.chatModel,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "Alguien describe la casa que busca en Villas de Irapuato (México) para rentar o comprar. Extrae:\n" +
            '- operation: "renta", "venta" (si quiere comprar) o null.\n' +
            '- propertyType: qué busca: "casa", "depa" (departamento), "terreno" (o lote) o "local" (para negocio, consultorio, oficina); null si no lo dice o le da igual casa o depa.\n' +
            "- bedrooms: recámaras mínimas (número) o null.\n" +
            "- budgetMax: presupuesto máximo en pesos (número entero; renta al mes) o null.\n" +
            '- moveWhen: cuándo se quiere mudar, máximo 3 palabras ("Ya", "En enero", "En 3 meses", "Sin prisa") o null.\n' +
            `- tags: lo que pide la casa o su entorno, de 1 a 3 palabras cada uno. Usa estas etiquetas cuando apliquen: ${KNOWN_TAGS.join(", ")}. Agrega como máximo 3 propias. Máximo 8.\n` +
            "- publicText: el MISMO texto, con sus palabras, quitando solo lo que identifica a la persona: nombres propios, teléfonos, correos, direcciones exactas, lugar de trabajo con nombre. No resumas ni agregues nada.\n" +
            "Responde solo JSON con esas llaves.",
        },
        { role: "user", content: text.slice(0, 1500) },
      ],
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}`);
  const data = (await res.json()) as { choices: Array<{ message: { content: string } }> };
  const p = JSON.parse(data.choices[0]?.message.content ?? "{}") as Record<string, unknown>;
  const int = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max ? Math.round(v) : null);
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  return {
    operation: p["operation"] === "renta" || p["operation"] === "venta" ? p["operation"] : null,
    propertyType: (["casa", "depa", "terreno", "local"] as const).find((k) => k === p["propertyType"]) ?? null,
    bedrooms: int(p["bedrooms"], 10),
    budgetMax: int(p["budgetMax"], 200_000_000),
    moveWhen: str(p["moveWhen"], 30),
    tags: Array.isArray(p["tags"])
      ? [...new Set(p["tags"].filter((t): t is string => typeof t === "string" && !!t.trim()).map((t) => cap(t.trim().slice(0, 40))))].slice(0, 8)
      : [],
    publicText: str(p["publicText"], 1500),
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Casas activas (lugares de una categoría de inmuebles). */
export async function activeHomes(): Promise<Place[]> {
  const rows = await db
    .select({ place: placesTable })
    .from(placesTable)
    .innerJoin(constellationsTable, eq(placesTable.constellation, constellationsTable.id))
    .where(and(eq(constellationsTable.isProperty, true), eq(placesTable.active, true)));
  return rows.map((r) => r.place);
}

export async function isHome(place: Place): Promise<boolean> {
  const [c] = await db
    .select({ isProperty: constellationsTable.isProperty })
    .from(constellationsTable)
    .where(eq(constellationsTable.id, place.constellation))
    .limit(1);
  return c?.isProperty === true;
}

/** Las casas de quien abrió el link: todas las que comparten su WhatsApp. */
export async function homesOfOfferer(place: Place): Promise<Place[]> {
  return (await activeHomes()).filter((h) => h.whatsapp === place.whatsapp);
}

export function matchHome(wish: HomeWish, home: Place, audience: Audience = "prospecto"): (MatchExplained & { placeId: string }) | null {
  // Quien busca casa no quiere que le ofrezcan un local o un terreno (y al revés).
  // Con el tipo ya entendido (o corregido por la persona) manda ese; las búsquedas viejas, por palabras.
  if (wish.propertyType ? wish.propertyType !== homeKind(home.category) : !kindFits(wish.publicText, home.category)) return null;
  const similarity = wish.embedding && home.embedding ? cosineSimilarity(wish.embedding, home.embedding) : null;
  const m = wishMatch(
    // El texto público: lo que se muestra en común nunca trae datos personales.
    { ...wishFacts(wish), text: wish.publicText },
    {
      operation: home.operation,
      // Muchas fichas solo lo dicen en la descripción («tres recámaras»).
      bedrooms: home.bedrooms ?? readWish(home.description).bedrooms,
      parking: home.parking,
      garden: home.garden,
      floors: home.floors,
      priceLabel: home.priceLabel,
      text: `${home.name} ${home.category} ${home.description} ${placeFacts(home)}`,
    },
    similarity,
    audience,
  );
  return m ? { ...m, placeId: home.id } : null;
}

export const matchDto = (m: MatchExplained & { placeId: string }) => ({
  placeId: m.placeId,
  score: Math.round(m.score * 100),
  ok: m.ok,
  partial: m.partial,
  common: m.common,
});

export async function offersOf(wishIds: string[]) {
  if (wishIds.length === 0) return [];
  return db
    .select({ offer: homeOffersTable, place: placesTable })
    .from(homeOffersTable)
    .innerJoin(placesTable, eq(homeOffersTable.placeId, placesTable.id))
    .where(inArray(homeOffersTable.wishId, wishIds))
    .orderBy(desc(homeOffersTable.createdAt));
}

export const liveOffers = (offers: HomeOffer[], now = new Date()) => offers.filter((o) => offerStatus(o, now) === "sent").length;

/** Lo que ve el prospecto de su búsqueda. */
/** Arriba de esto, una casa publicada se le sugiere sola a quien busca. */
const SUGGEST_MIN = 0.45;

export async function myWishDto(wish: HomeWish) {
  const rows = await offersOf([wish.id]);
  // Lo publicado que ya le queda: no tiene que esperar a que alguien se lo ofrezca.
  const offeredIds = new Set(rows.map((r) => r.place.id));
  const suggested = (await activeHomes())
    .filter((h) => !offeredIds.has(h.id))
    .map((h) => ({ h, m: matchHome(wish, h) }))
    .filter((x): x is { h: Place; m: NonNullable<typeof x.m> } => !!x.m && x.m.score >= SUGGEST_MIN)
    .sort((a, b) => b.m.score - a.m.score)
    .slice(0, 4);
  const photos = await photosByPlace([...rows.map((r) => r.place.id), ...suggested.map((x) => x.h.id)]);
  const now = new Date();
  const offers = rows
    .filter((r) => offerStatus(r.offer, now) !== "declined")
    .map(({ offer, place }) => {
      const status = offerStatus(offer, now);
      const m = matchHome(wish, place) ?? { placeId: place.id, score: 0, ok: [], partial: [], common: [] };
      return {
        id: offer.id,
        placeId: place.id,
        placeName: place.name,
        slug: place.slug,
        priceLabel: place.priceLabel,
        operation: place.operation,
        zone: place.zone,
        imageUrl: photos.get(place.id)?.[0]?.url ?? place.imageUrl,
        contactName: offer.sentBy === "creador" ? config.creator.name : place.contactName,
        message: offer.message,
        sentBy: offer.sentBy,
        match: matchDto(m),
        status,
        via: offer.via,
        whatsapp: status === "accepted" && offer.via === "directo" ? place.whatsapp : null,
        isNew: offer.seenAt === null && status === "sent",
        createdAt: offer.createdAt.toISOString(),
      };
    });
  return {
    id: wish.id,
    text: wish.text,
    publicText: wish.publicText,
    ...wishFacts(wish),
    status: wishStatus(wish, now),
    expiresAt: wish.expiresAt.toISOString(),
    createdAt: wish.createdAt.toISOString(),
    detail: detailLevel(wishFacts(wish), wish.text),
    liveOffers: liveOffers(rows.map((r) => r.offer), now),
    maxLiveOffers: MAX_LIVE_OFFERS,
    offers,
    suggestions:
      wish.status === "active"
        ? suggested.map(({ h, m }) => ({
            placeId: h.id,
            placeName: h.name,
            priceLabel: h.priceLabel,
            operation: h.operation,
            zone: h.zone,
            imageUrl: photos.get(h.id)?.[0]?.url ?? h.imageUrl,
            match: matchDto(m),
          }))
        : [],
  };
}

/** Marca como vistas las ofertas nuevas (después de mandarlas con su punto). */
export async function markOffersSeen(wishId: string) {
  await db
    .update(homeOffersTable)
    .set({ seenAt: new Date() })
    .where(and(eq(homeOffersTable.wishId, wishId), eq(homeOffersTable.status, "sent")));
}

export type OfferCheck = { ok: true } | { ok: false; status: number; message: string };

/** Reglas para ofrecer: búsqueda viva, casa que aplica, una vez por casa y máximo 5 vivas. */
export async function canOffer(wish: HomeWish | undefined, home: Place): Promise<OfferCheck> {
  if (!wish || wishStatus(wish) !== "active") return { ok: false, status: 404, message: "Esa búsqueda ya no está activa." };
  if (!matchHome(wish, home)) {
    return { ok: false, status: 400, message: wish.operation === "renta" ? "Esta búsqueda es para rentar." : "Esta búsqueda es para comprar." };
  }
  const offers = (await db.select().from(homeOffersTable).where(eq(homeOffersTable.wishId, wish.id))) as HomeOffer[];
  if (offers.some((o) => o.placeId === home.id)) return { ok: false, status: 409, message: "Ya ofreciste esta casa a esta búsqueda." };
  if (liveOffers(offers) >= MAX_LIVE_OFFERS) {
    return { ok: false, status: 409, message: "Ya tiene 5 ofertas esperando respuesta. Intenta en unos días." };
  }
  return { ok: true };
}

export const newExpiry = () => new Date(Date.now() + WISH_DAYS * DAY);
