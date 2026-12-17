import { pgTable, text, uuid, integer, jsonb, timestamp, index, unique } from "drizzle-orm/pg-core";
import { residentsTable } from "./residents";
import { placesTable } from "./places";

/**
 * «Busco ser vecino de Villas»: alguien describe con sus palabras cómo se imagina
 * su vida aquí y quien ofrece una casa (o el creador) se la propone.
 *
 * - Vecino que se quiere mudar dentro de Villas: residentId.
 * - Persona de fuera: sin cuenta; deja nombre y WhatsApp (solo los ve el creador)
 *   y vuelve a su búsqueda con una cookie (ownerTokenHash).
 * - text es lo que escribió; publicText es lo mismo sin datos personales y es lo
 *   único que ve quien ofrece casa. Nunca se muestran nombre ni teléfono.
 */
export const homeWishesTable = pgTable(
  "home_wishes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    residentId: uuid("resident_id").references(() => residentsTable.id, { onDelete: "cascade" }),
    guestName: text("guest_name"),
    /** WhatsApp con lada, solo dígitos. Privado. */
    guestPhone: text("guest_phone"),
    /** Visitante: hash del token de su cookie. */
    ownerTokenHash: text("owner_token_hash").unique(),
    text: text("text").notNull(),
    publicText: text("public_text").notNull(),
    // Lo que entendió la IA (o las palabras clave). El prospecto lo puede corregir.
    operation: text("operation", { enum: ["venta", "renta"] }),
    /** Qué busca: casa, departamento, terreno o local. null = cualquier vivienda (o no lo dijo). */
    propertyType: text("property_type", { enum: ["casa", "depa", "terreno", "local"] }),
    bedrooms: integer("bedrooms"),
    budgetMax: integer("budget_max"),
    moveWhen: text("move_when"),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    embedding: jsonb("embedding").$type<number[] | null>(),
    /** hidden = la despublicó el creador. */
    status: text("status", { enum: ["active", "paused", "closed", "hidden"] }).notNull().default("active"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("home_wishes_resident_idx").on(t.residentId), index("home_wishes_status_idx").on(t.status)],
);

/**
 * Una casa ofrecida a una búsqueda. Doble aceptación: el prospecto decide si
 * comparte su contacto. Sin respuesta en 7 días se considera vencida (se calcula al leer).
 */
export const homeOffersTable = pgTable(
  "home_offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    wishId: uuid("wish_id")
      .notNull()
      .references(() => homeWishesTable.id, { onDelete: "cascade" }),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    message: text("message"),
    sentBy: text("sent_by", { enum: ["anunciante", "creador"] }).notNull(),
    status: text("status", { enum: ["sent", "accepted", "declined"] }).notNull().default("sent"),
    /** Al aceptar: directo (WhatsApp entre ellos) o creador (Mike los presenta). */
    via: text("via", { enum: ["directo", "creador"] }),
    /** El prospecto ya la vio (para el punto de «nueva»). */
    seenAt: timestamp("seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (t) => [unique("home_offers_once").on(t.wishId, t.placeId), index("home_offers_place_idx").on(t.placeId)],
);

export type HomeWish = typeof homeWishesTable.$inferSelect;
export type HomeOffer = typeof homeOffersTable.$inferSelect;
