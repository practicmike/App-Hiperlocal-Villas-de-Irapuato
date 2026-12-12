import { and, eq, sql } from "drizzle-orm";
import { waitUntil } from "@vercel/functions";
import { db, placesTable, endorsementsTable, residentsTable, visitsTable, constellationsTable, type Place } from "@workspace/db";
import { ensureSlug } from "./slug";
import { embed } from "./ai";
import { photosByPlace } from "./photos";
import { activeNews } from "./news";
import { placeEmbeddingText } from "./search-core";
import { logger } from "./logger";
import { livePassTo } from "./passes";
import { canHaveCatalog } from "./catalog-core";
import { factsSentence } from "./homes-core";
import { catalogItemsTable, passesTable } from "@workspace/db";
import { placeBadges } from "./badges-core";
import { DEMO_WHATSAPP_PREFIX } from "./demo-places";

/** Conteo de recomendaciones por lugar, en una sola consulta. */
export async function endorsementCounts(): Promise<Map<string, number>> {
  const rows = await db
    .select({ placeId: endorsementsTable.placeId, n: sql<number>`count(*)::int` })
    .from(endorsementsTable)
    .groupBy(endorsementsTable.placeId);
  return new Map(rows.map((r) => [r.placeId, r.n]));
}

/**
 * Tarjeta de una estrella. viewerId = null es un visitante sin llave: ve qué es
 * y cuántos vecinos lo recomiendan, pero no el contacto ni los nombres de vecinos.
 */
export async function placeDetail(place: Place, viewerId: string | null, opts: { shared?: boolean } = {}) {
  const [c] = await db
    .select({ isProperty: constellationsTable.isProperty })
    .from(constellationsTable)
    .where(eq(constellationsTable.id, place.constellation))
    .limit(1);
  const isProperty = c?.isProperty ?? false;
  const slug = await ensureSlug(place).catch(() => place.slug);
  const endorsements = await db
    .select({
      residentId: endorsementsTable.residentId,
      showName: endorsementsTable.showName,
      name: residentsTable.name,
    })
    .from(endorsementsTable)
    .innerJoin(residentsTable, eq(endorsementsTable.residentId, residentsTable.id))
    .where(eq(endorsementsTable.placeId, place.id))
    .orderBy(endorsementsTable.createdAt);
  const [v] = await db
    .select({
      neighbors: sql<number>`count(distinct ${visitsTable.residentId})::int`,
      mine: viewerId
        ? sql<number>`count(*) filter (where ${visitsTable.residentId} = ${viewerId})::int`
        : sql<number>`0`,
    })
    .from(visitsTable)
    .where(eq(visitsTable.placeId, place.id));
  // Recomendaciones «de verdad»: de vecinos que tienen al menos una visita registrada aquí.
  const visitors = new Set(
    endorsements.length
      ? (
          await db
            .selectDistinct({ r: visitsTable.residentId })
            .from(visitsTable)
            .where(eq(visitsTable.placeId, place.id))
        ).map((x) => x.r)
      : [],
  );
  const verifiedEndorsements = endorsements.filter((e) => visitors.has(e.residentId)).length;
  const [sent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(passesTable)
    .where(and(eq(passesTable.fromPlaceId, place.id), sql`${passesTable.redeemedAt} is not null`));
  const badges = isProperty
    ? []
    : placeBadges({
        createdAt: place.createdAt,
        isDemo: place.whatsapp.startsWith(DEMO_WHATSAPP_PREFIX),
        neighbors: v?.neighbors ?? 0,
        passesSent: sent?.n ?? 0,
        verifiedEndorsements,
      });

  const full = {
    id: place.id,
    constellation: place.constellation,
    name: place.name,
    category: place.category,
    description: place.description,
    contactName: place.contactName,
    whatsapp: place.whatsapp,
    zone: place.zone,
    outsideVillas: place.outsideVillas,
    lat: place.lat,
    lng: place.lng,
    operation: place.operation,
    priceLabel: place.priceLabel,
    imageUrl: place.imageUrl,
    verified: place.verified,
    sponsored: place.sponsored,
    endorsementCount: endorsements.length,
    verifiedEndorsements,
    badges,
    // Solo el nombre de pila, y solo con permiso explícito del vecino.
    endorserNames: endorsements
      .filter((e) => e.showName)
      .map((e) => e.name.trim().split(/\s+/)[0]!)
      .slice(0, 5),
    endorsedByMe: viewerId !== null && endorsements.some((e) => e.residentId === viewerId),
    locked: false,
    welcomeOffer: place.welcomeOffer,
    slug,
    leadForm: false,
    viaCreator: false,
    neighborsServed: v?.neighbors ?? 0,
    myVisits: Number(v?.mine ?? 0),
    myPass: viewerId ? await viewerPass(viewerId, place.id) : null,
    kind: place.kind,
    delivers: place.delivers,
    pickup: place.pickup,
    news: (await activeNews([place.id]))[0] ?? null,
    hours: place.hours ?? null,
    landM2: place.landM2,
    builtM2: place.builtM2,
    bedrooms: place.bedrooms,
    bathrooms: place.bathrooms,
    parking: place.parking,
    garden: place.garden,
    floors: place.floors,
    homeFacts: isProperty ? factsSentence(place) : null,
    mapsUrl: isProperty ? null : place.mapsUrl,
    payments: isProperty ? [] : place.payments,
    photos: (await photosByPlace([place.id])).get(place.id) ?? [],
    // El catálogo es para pedir: solo vecinos con cuenta lo ven.
    hasCatalog: viewerId !== null && canHaveCatalog(place) && (await hasItems(place.id)),
  };
  // Casas y depas: su ubicación no sale del servidor (ni radar ni «Cómo llegar»).
  if (isProperty) Object.assign(full, { lat: null, lng: null });
  if (viewerId !== null) return full;
  // Visitante con contacto abierto: casas (son anuncios para gente de fuera)
  // o el link público que el propio comercio compartió. Los nombres de vecinos siguen privados.
  // Casas sin contacto directo: el visitante no ve el WhatsApp del vendedor;
  // le escribe al creador, que filtra y lo presenta.
  if (isProperty && !place.directContact) {
    // Sin ubicación: la ruta exacta se saltaría el filtro del creador.
    return { ...full, whatsapp: "", contactName: null, endorserNames: [], leadForm: true, viaCreator: true, lat: null, lng: null };
  }
  if (isProperty || opts.shared) {
    return { ...full, endorserNames: [], leadForm: isProperty };
  }
  return {
    ...full,
    whatsapp: "",
    contactName: null,
    endorserNames: [],
    locked: true,
  };
}

async function hasItems(placeId: string) {
  const [row] = await db
    .select({ id: catalogItemsTable.id })
    .from(catalogItemsTable)
    .where(eq(catalogItemsTable.placeId, placeId))
    .limit(1);
  return !!row;
}

export async function getActivePlace(id: string) {
  const [place] = await db
    .select()
    .from(placesTable)
    .where(and(eq(placesTable.id, id), eq(placesTable.active, true)))
    .limit(1);
  return place;
}

/**
 * Recalcula el embedding en segundo plano. Si falla o no hay llave de OpenAI,
 * el lugar sigue siendo encontrable por palabras.
 *
 * waitUntil: en Vercel la función se congela al responder; esto le pide que
 * espere a que termine el cálculo. En Replit (proceso fijo) no cambia nada.
 */
export function refreshEmbedding(place: Place) {
  const job = (async () => {
    const vector = await embed(placeEmbeddingText(place));
    if (!vector) return;
    await db.update(placesTable).set({ embedding: vector }).where(eq(placesTable.id, place.id));
  })().catch((err) => logger.warn({ err, placeId: place.id }, "refreshEmbedding failed"));
  waitUntil(job);
}

async function viewerPass(residentId: string, placeId: string) {
  const p = await livePassTo(residentId, placeId);
  return p ? { fromPlaceName: p.fromPlaceName, expiresAt: p.expiresAt.toISOString() } : null;
}
