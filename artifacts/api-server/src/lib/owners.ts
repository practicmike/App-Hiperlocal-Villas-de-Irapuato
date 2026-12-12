/**
 * Dueños: el vecino que también tiene negocio.
 * Con su cuenta personal entra directo a su modo comercio (sin link aparte),
 * y Mike lo da de alta con un solo WhatsApp.
 */
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db, placesTable, residentsTable, type Place, type Resident } from "@workspace/db";
import { canHaveCatalog } from "./catalog-core";

/**
 * Negocios de un vecino: los ligados a él o, si nadie los ha ligado aún, los que
 * usan su mismo WhatsApp. Mike no hereda por WhatsApp los lugares que él mismo
 * atiende («vía Mike»): solo los que de verdad son suyos.
 */
export async function placesOwnedBy(r: Pick<Resident, "id" | "phone" | "role">): Promise<Place[]> {
  return db
    .select()
    .from(placesTable)
    .where(
      r.role === "admin"
        ? eq(placesTable.ownerResidentId, r.id)
        : or(eq(placesTable.ownerResidentId, r.id), and(isNull(placesTable.ownerResidentId), eq(placesTable.whatsapp, r.phone))),
    )
    .orderBy(placesTable.name);
}

export const ownedDto = (p: Place) => ({
  id: p.id,
  name: p.name,
  pendingReview: p.pendingReview,
  active: p.active,
  slug: p.slug,
  canCatalog: canHaveCatalog(p),
});

/** Negocios de varios vecinos en una consulta (lista del panel). */
export async function ownedByMany(residents: Array<Pick<Resident, "id" | "phone" | "role">>) {
  const out = new Map<string, Place[]>();
  if (residents.length === 0) return out;
  const ids = residents.map((r) => r.id);
  const phones = residents.filter((r) => r.role !== "admin").map((r) => r.phone);
  const rows = await db
    .select()
    .from(placesTable)
    .where(
      or(
        inArray(placesTable.ownerResidentId, ids),
        phones.length ? and(isNull(placesTable.ownerResidentId), inArray(placesTable.whatsapp, phones)) : undefined,
      ),
    )
    .orderBy(placesTable.name);
  const byPhone = new Map(residents.filter((r) => r.role !== "admin").map((r) => [r.phone, r.id]));
  for (const p of rows) {
    const owner = p.ownerResidentId ?? byPhone.get(p.whatsapp);
    if (!owner) continue;
    out.set(owner, [...(out.get(owner) ?? []), p]);
  }
  return out;
}

/** Vecino pendiente para el dueño de un negocio, o el que ya existe con ese WhatsApp. */
export async function ensureOwnerResident(input: {
  name: string;
  phone: string;
  zone: string | null;
  invitedById?: string | null;
}): Promise<{ resident: Resident; created: boolean }> {
  const [existing] = await db.select().from(residentsTable).where(eq(residentsTable.phone, input.phone)).limit(1);
  if (existing) return { resident: existing, created: false };
  const [resident] = await db
    .insert(residentsTable)
    .values({ name: input.name, phone: input.phone, zone: input.zone, invitedById: input.invitedById ?? null })
    .returning();
  return { resident: resident!, created: true };
}
