import { pgTable, text, uuid, boolean, integer, timestamp, index } from "drizzle-orm/pg-core";
import { placesTable } from "./places";

/**
 * Catálogo de un negocio con servicio a domicilio dentro de Villas.
 * Lo carga y lo mantiene el propio negocio desde su link (foto del menú o a mano).
 * El vecino marca cantidades y se arma su pedido por WhatsApp.
 */
export const catalogItemsTable = pgTable(
  "catalog_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    /** Grupo del menú: "Tortas", "Bebidas". Vacío = sin grupo. */
    section: text("section").notNull().default(""),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    /** Pesos enteros; null = "pregunta el precio". */
    price: integer("price"),
    /** false = "Hoy no hay": se ve pero no se puede pedir. */
    available: boolean("available").notNull().default(true),
    /**
     * Paquete donde el cliente escoge qué lleva: "Pack 6 botellas" = 6.
     * Si el catálogo tiene paquetes, los productos sin precio son las opciones
     * para llenarlos (sabores). null = producto normal.
     */
    packSize: integer("pack_size"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("catalog_items_place_idx").on(t.placeId, t.position)],
);
export type CatalogItem = typeof catalogItemsTable.$inferSelect;
/** Suficiente para un menú de fonda o taquería sin volverse inmanejable en el celular. */
export const MAX_CATALOG_ITEMS = 120;
