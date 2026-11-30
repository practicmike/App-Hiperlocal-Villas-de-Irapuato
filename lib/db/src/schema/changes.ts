import { pgTable, uuid, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { placesTable } from "./places";

/**
 * Cambios que un negocio hace a su propia información desde su link.
 * Guardan el antes y el después para que el creador pueda deshacerlos.
 */
export const placeChangesTable = pgTable(
  "place_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placeId: uuid("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    before: jsonb("before").$type<Record<string, unknown>>().notNull(),
    after: jsonb("after").$type<Record<string, unknown>>().notNull(),
    revertedAt: timestamp("reverted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("place_changes_place_idx").on(t.placeId, t.createdAt)],
);
export type PlaceChange = typeof placeChangesTable.$inferSelect;
