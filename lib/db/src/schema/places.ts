import {
  pgTable,
  text,
  uuid,
  boolean,
  integer,
  jsonb,
  timestamp,
  unique,
  index,
  real,
  customType,
} from "drizzle-orm/pg-core";
import { residentsTable } from "./residents";

/**
 * Constelaciones: los grandes grupos del universo. Las decide el creador
 * (no la IA) para que el mapa sea estable y los vecinos lo aprendan de memoria.
 */
export const constellationsTable = pgTable("constellations", {
  /** Identificador corto y estable (hogar, resolver…); no cambia al renombrar. */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Frase corta bajo el nombre: "casas en venta y renta". */
  hint: text("hint").notNull().default(""),
  color: text("color").notNull(),
  /** Inmuebles: activa venta/renta y precio en sus estrellas. */
  isProperty: boolean("is_property").notNull().default(false),
  /** Orden alrededor de "Tú", empezando arriba y en sentido del reloj. */
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Imagen en la base: a la escala de Villas (cientos de fotos) evita depender de otro servicio. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/** Horario de un día; close menor que open = cierra pasada la medianoche. */
export interface DayHours {
  open: string;
  close: string;
}
/** 7 días, de domingo (0) a sábado (6); null = cerrado ese día. */
export type WeekHours = Array<DayHours | null>;

/** Máximo recomendado: más de 6 alrededor de "Tú" se enciman en un celular. */
export const MAX_CONSTELLATIONS = 10;

/**
 * Cada estrella del universo: una casa, una persona de confianza o un comercio.
 * Solo el creador da de alta lugares en la primera versión.
 */
export const placesTable = pgTable(
  "places",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    constellation: text("constellation")
      .notNull()
      .references(() => constellationsTable.id, { onUpdate: "cascade" }),
    name: text("name").notNull(),
    /** Giro u oficio: "Plomería", "Tacos", "Casa en renta". */
    category: text("category").notNull(),
    description: text("description").notNull().default(""),
    /** Quién atiende: "Don Roberto". */
    contactName: text("contact_name"),
    /** WhatsApp con lada, solo dígitos. Público: es un negocio o un anuncio. */
    whatsapp: text("whatsapp").notNull(),
    zone: text("zone"),
    /**
     * Ubicación del local (WGS84) para el radar. null = sin ubicación:
     * los oficios a domicilio no la necesitan y aparecen solo en la lista.
     */
    lat: real("lat"),
    lng: real("lng"),
    /**
     * Negocio de un vecino que está fuera de Villas (p. ej. su kínder en el centro).
     * Sale en la búsqueda en su propio bloque, con su zona y distancia, pero no en el radar.
     */
    outsideVillas: boolean("outside_villas").notNull().default(false),
    /** Solo casas. */
    operation: text("operation", { enum: ["venta", "renta"] }),
    priceLabel: text("price_label"),
    imageUrl: text("image_url"),
    /** comercio = el vecino va; oficio = la persona va a tu casa (plomero, maestra). */
    kind: text("kind", { enum: ["comercio", "oficio"] }).notNull().default("comercio"),
    /** Entrega o atiende a domicilio. */
    delivers: boolean("delivers").notNull().default(false),
    /** Casas: el vendedor acepta que visitantes le escriban directo (si no, pasan por el creador). */
    directContact: boolean("direct_contact").notNull().default(false),
    /** Acepta pedidos por WhatsApp para pasar a recoger. */
    pickup: boolean("pickup").notNull().default(false),
    /** null = sin horario capturado. */
    hours: jsonb("hours").$type<WeekHours | null>(),
    // Solo inmuebles.
    landM2: integer("land_m2"),
    builtM2: integer("built_m2"),
    bedrooms: integer("bedrooms"),
    bathrooms: real("bathrooms"),
    parking: integer("parking"),
    /** null = no se capturó; true = tiene jardín o patio. */
    garden: boolean("garden"),
    /** Plantas (pisos) de la casa. */
    floors: integer("floors"),
    /** El creador lo conoce y lo verificó en persona. */
    verified: boolean("verified").notNull().default(true),
    active: boolean("active").notNull().default(true),
    /** Lo llenó un fundador desde /fundadores: oculto hasta que el creador lo revise y lo publique. */
    pendingReview: boolean("pending_review").notNull().default(false),
    /** Vecino que lo invitó (pidió entrar como negocio desde /unirme?de=...). */
    invitedById: uuid("invited_by_id").references(() => residentsTable.id, { onDelete: "set null" }),
    /** Su dueño como vecino: desde su cuenta personal entra directo a su modo comercio. */
    ownerResidentId: uuid("owner_resident_id").references(() => residentsTable.id, { onDelete: "set null" }),
    /** Su ficha en Google Maps (link de «Compartir»): «Cómo llegar» abre esa ficha, con reseñas y fotos. */
    mapsUrl: text("maps_url"),
    /** Cómo le pagan: efectivo, tarjeta, transferencia. Vacío = no lo ha dicho. */
    payments: jsonb("payments").$type<Array<"efectivo" | "tarjeta" | "transferencia">>().notNull().default([]),
    /** Reglas del pedido por catálogo: envío y depósito por envase. Jsonb para crecer con otros modelos de negocio. */
    orderRules: jsonb("order_rules").$type<OrderRules>().notNull().default({}),
    /**
     * Impulso pagado (futuro). Va separado de la relevancia y el ranking
     * lo limita para que nunca tape un resultado mucho más relevante.
     */
    boost: integer("boost").notNull().default(0),
    sponsored: boolean("sponsored").notNull().default(false),
    /** Embedding de text-embedding-3-small; null si no hay OPENAI_API_KEY. */
    embedding: jsonb("embedding").$type<number[] | null>(),
    whatsappClicks: integer("whatsapp_clicks").notNull().default(0),
    /** Beneficio para la primera visita desde el universo: "Primer café 2x1". */
    welcomeOffer: text("welcome_offer"),
    /** Para el link público: /e/pizzas-del-parque. Se crea al guardar. */
    slug: text("slug").unique(),
    /** Hash del link del modo comercio; null = sin modo comercio. */
    merchantKeyHash: text("merchant_key_hash").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("places_constellation_idx").on(t.constellation)],
);

/** "Lo recomiendo": solo vecinos aprobados, uno por vecino y lugar. */
export const endorsementsTable = pgTable(
  "endorsements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    residentId: uuid("resident_id")
      .notNull()
      .references(() => residentsTable.id),
    /** Permiso explícito para mostrar su nombre en esta recomendación. */
    showName: boolean("show_name").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("endorsements_place_resident").on(t.placeId, t.residentId)],
);

/** Guardados: lugares que el vecino quiere tener a mano para después. Privados, solo él los ve. */
export const savedPlacesTable = pgTable(
  "saved_places",
  {
    residentId: uuid("resident_id")
      .notNull()
      .references(() => residentsTable.id, { onDelete: "cascade" }),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("saved_places_resident_place").on(t.residentId, t.placeId)],
);

/**
 * Visita registrada: el comercio escaneó la credencial del vecino.
 * Es lo que enciende la estrella en el cielo de ese vecino.
 */
export const visitsTable = pgTable(
  "visits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    residentId: uuid("resident_id")
      .notNull()
      .references(() => residentsTable.id),
    /** Se aplicó el beneficio de bienvenida en esta visita (solo la primera). */
    welcomeApplied: boolean("welcome_applied").notNull().default(false),
    welcomeOffer: text("welcome_offer"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("visits_resident_idx").on(t.residentId),
    index("visits_place_idx").on(t.placeId, t.createdAt),
  ],
);

/**
 * Pase («Te lo paso»): el comercio A le pasa un vecino al comercio B.
 * Lleva el regalo de bienvenida de B y vence en 7 días. Se canjea cuando B
 * registra la visita del vecino; así queda que A le mandó un cliente a B.
 */
export const passesTable = pgTable(
  "passes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    residentId: uuid("resident_id")
      .notNull()
      .references(() => residentsTable.id, { onDelete: "cascade" }),
    fromPlaceId: uuid("from_place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    toPlaceId: uuid("to_place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    /** Copia del regalo de B al momento de pasar (si B lo cambia, el pase respeta lo prometido). */
    offer: text("offer").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Visita en A que generó el pase. Si se borra (limpieza de pruebas), el pase se va con ella. */
    fromVisitId: uuid("from_visit_id").references(() => visitsTable.id, { onDelete: "cascade" }),
    /** Visita en B que canjeó el pase; null = sigue vivo o venció. Se borra con esa visita. */
    redeemedVisitId: uuid("redeemed_visit_id").references(() => visitsTable.id, { onDelete: "cascade" }),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("passes_resident_idx").on(t.residentId, t.expiresAt),
    index("passes_from_idx").on(t.fromPlaceId, t.redeemedAt),
    index("passes_to_idx").on(t.toPlaceId, t.redeemedAt),
  ],
);

/** Fotos de una estrella; la primera (position menor) es la portada. */
export const placePhotosTable = pgTable(
  "place_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    mime: text("mime").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    data: bytea("data").notNull(),
    /** Quién la subió: el creador decide la portada; el negocio solo agrega o borra las suyas. */
    uploadedBy: text("uploaded_by", { enum: ["creador", "comercio"] }).notNull().default("creador"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("place_photos_place_idx").on(t.placeId, t.position)],
);
export const MAX_PHOTOS = 5;

/** Reglas del pedido de un negocio (ver api-server/lib/catalog-core.ts → readRules). */
export interface OrderRules {
  delivery?: { mode: "sin_definir" | "gratis" | "fijo" | "confirma"; fee: number | null; freeFrom: number | null };
  deposit?: { amount: number; unit: string } | null;
}

/**
 * "Hoy en Villas": una novedad del día por estrella (pan recién salido, menú, oferta).
 * Caduca sola a las 24 h; publicar otra reemplaza la anterior.
 */
export const newsTable = pgTable(
  "news",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    photoMime: text("photo_mime"),
    photoData: bytea("photo_data"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("news_place_idx").on(t.placeId), index("news_expires_idx").on(t.expiresAt)],
);
export const NEWS_HOURS = 24;

/**
 * Interesados: alguien de fuera de Villas contactó por WhatsApp una casa
 * o una estrella desde su link público. Es el dato que se le puede cobrar al anunciante.
 */
export const leadsTable = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["casa", "link"] }).notNull(),
    /** A quién le escribió: al vendedor directo o al creador, que lo presenta. */
    via: text("via", { enum: ["vendedor", "creador"] }).notNull().default("vendedor"),
    name: text("name"),
    phone: text("phone"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("leads_place_idx").on(t.placeId), index("leads_created_idx").on(t.createdAt)],
);

/** Teléfonos del comercio con el modo comercio abierto (solo el hash). */
export const merchantSessionsTable = pgTable(
  "merchant_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [index("merchant_sessions_place_idx").on(t.placeId)],
);

export type Place = typeof placesTable.$inferSelect;
export type NewPlace = typeof placesTable.$inferInsert;
export type Visit = typeof visitsTable.$inferSelect;
export type Pass = typeof passesTable.$inferSelect;
export type ConstellationRow = typeof constellationsTable.$inferSelect;
