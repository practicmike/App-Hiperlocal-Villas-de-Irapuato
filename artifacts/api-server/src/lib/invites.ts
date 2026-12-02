import { and, eq } from "drizzle-orm";
import { db, residentsTable } from "@workspace/db";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Vecino aprobado que mandó una invitación (link /unirme?de=<id>). */
export async function inviterOf(id: string | null | undefined) {
  if (!id || !UUID_RE.test(id)) return null;
  const [row] = await db
    .select({ id: residentsTable.id, name: residentsTable.name })
    .from(residentsTable)
    .where(and(eq(residentsTable.id, id), eq(residentsTable.status, "approved")))
    .limit(1);
  return row ?? null;
}

