import { Router, type IRouter } from "express";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, residentsTable, invitesTable, accessKeysTable, placesTable } from "@workspace/db";
import {
  GetCreatorResponse,
  JoinWithInviteBody,
  RequestAccessBody,
  LoginWithKeyBody,
  UpdateMeBody,
} from "@workspace/api-zod";
import {
  hashToken,
  normalizePhone,
  startSession,
  endSession,
  requireResident,
} from "../lib/auth";
import { rateLimit } from "../lib/rate-limit";
import { notifyCreator } from "../lib/push";
import { config, aiEnabled } from "../lib/config";

const router: IRouter = Router();

const me = (r: {
  id: string;
  name: string;
  role: "resident" | "admin";
  showNameOnEndorsements: boolean;
  zone: string | null;
}) => ({
  id: r.id,
  name: r.name,
  role: r.role,
  showNameOnEndorsements: r.showNameOnEndorsements,
  zone: r.zone,
});

router.get("/creator", (_req, res) => {
  res.json(
    GetCreatorResponse.parse({
      name: config.creator.name,
      message: config.creator.message,
      whatsapp: config.creator.whatsapp,
      photoUrl: config.creator.photoUrl,
      aiEnabled: aiEnabled(),
    }),
  );
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Vecino aprobado que mandó una invitación (link /unirme?de=<id>). */
async function inviterOf(id: string | null | undefined) {
  if (!id || !UUID_RE.test(id)) return null;
  const [row] = await db
    .select({ id: residentsTable.id, name: residentsTable.name })
    .from(residentsTable)
    .where(and(eq(residentsTable.id, id), eq(residentsTable.status, "approved")))
    .limit(1);
  return row ?? null;
}

const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * Cuántos ya somos: vecinos aprobados y negocios publicados. Público (solo
 * números) para que la invitación pueda decir "ya somos 80"; con `de`
 * devuelve el nombre de pila de quien invita.
 */
router.get("/community", async (req, res) => {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60_000);
  const [[r], [p], inviter] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        week: sql<number>`count(*) filter (where ${residentsTable.approvedAt} >= ${weekAgo})::int`,
      })
      .from(residentsTable)
      .where(eq(residentsTable.status, "approved")),
    db.select({ total: sql<number>`count(*)::int` }).from(placesTable).where(eq(placesTable.active, true)),
    inviterOf(typeof req.query["de"] === "string" ? req.query["de"] : null),
  ]);
  res.setHeader("cache-control", "private, max-age=300");
  res.json({
    residents: r?.total ?? 0,
    places: p?.total ?? 0,
    newThisWeek: r?.week ?? 0,
    inviterName: inviter ? firstNameOf(inviter.name) : null,
  });
});

/** Canje del código: el vecino queda pendiente hasta que el creador lo conozca y lo apruebe. */
router.post("/auth/join", rateLimit("join", 10, 60 * 60_000), async (req, res) => {
  const body = JoinWithInviteBody.parse(req.body);
  const code = body.code.trim().toUpperCase();
  const phone = normalizePhone(body.phone);
  if (phone.length < 12) {
    res.status(400).json({ message: "Revisa tu número de WhatsApp (10 dígitos)." });
    return;
  }

  const result = await db.transaction(async (tx) => {
    const [invite] = await tx
      .select({ invite: invitesTable, inviter: residentsTable })
      .from(invitesTable)
      .innerJoin(residentsTable, eq(invitesTable.createdById, residentsTable.id))
      .where(and(eq(invitesTable.code, code), isNull(invitesTable.usedById)))
      .for("update")
      .limit(1);
    if (!invite) return { error: "Ese código no existe o ya se usó." } as const;

    const [existing] = await tx
      .select({ id: residentsTable.id })
      .from(residentsTable)
      .where(eq(residentsTable.phone, phone))
      .limit(1);
    if (existing) return { error: `Ese WhatsApp ya está registrado. Escríbele a ${config.creator.name}.` } as const;

    const [resident] = await tx
      .insert(residentsTable)
      .values({
        name: body.name.trim(),
        phone,
        zone: body.zone?.trim() || null,
        invitedById: invite.inviter.id,
        inviteCode: code,
      })
      .returning();
    await tx
      .update(invitesTable)
      .set({ usedById: resident!.id, usedAt: new Date() })
      .where(eq(invitesTable.code, code));
    return { invitedBy: invite.inviter.name } as const;
  });

  if ("error" in result) {
    res.status(400).json({ message: result.error });
    return;
  }
  notifyCreator("solicitud", {
    title: `🙋 ${body.name.trim()} pide entrar`,
    body: `Con código de ${result.invitedBy}. Apruébalo en el panel.`,
    url: "/panel?tab=vecinos",
  });
  res.status(201).json({ status: "pending", invitedBy: result.invitedBy });
});

/**
 * Pedir entrar sin código: el vecino deja nombre y WhatsApp y queda pendiente.
 * El creador lo conoce en persona, lo aprueba en el panel y le muestra su QR.
 */
router.post("/auth/request", rateLimit("request", 5, 60 * 60_000), async (req, res) => {
  const body = RequestAccessBody.parse(req.body);
  const phone = normalizePhone(body.phone);
  if (phone.length < 12) {
    res.status(400).json({ message: "Revisa tu número de WhatsApp (10 dígitos)." });
    return;
  }
  const [existing] = await db
    .select({ status: residentsTable.status })
    .from(residentsTable)
    .where(eq(residentsTable.phone, phone))
    .limit(1);
  if (existing) {
    res.status(400).json({
      message:
        existing.status === "pending"
          ? "Ya recibimos tu solicitud. Pronto te contactan para darte de alta."
          : "Ese WhatsApp ya está registrado. Si perdiste tu acceso, pide uno nuevo en persona.",
    });
    return;
  }
  const inviter = await inviterOf(body.invitedBy);
  await db.insert(residentsTable).values({
    name: body.name.trim(),
    phone,
    zone: body.zone?.trim() || null,
    invitedById: inviter?.id ?? null,
  });
  const from = body.zone?.trim() ? `De ${body.zone.trim()}. ` : "";
  const by = inviter ? `Lo invita ${inviter.name}. ` : "";
  notifyCreator("solicitud", {
    title: `🙋 ${body.name.trim()} pide entrar`,
    body: `${from}${by}Apruébalo en el panel.`,
    url: "/panel?tab=vecinos",
  });
  res.status(201).end();
});

/**
 * Entrar con la llave personal que el creador envió por WhatsApp.
 * Es de un solo uso: si alguien reenvía el link, a esa otra persona no le abre.
 */
const KEY_GRACE_MS = 15 * 60_000;
const KEY_MAX_SESSIONS = 2;

router.post("/auth/key", rateLimit("key", 20, 15 * 60_000), async (req, res) => {
  const { token } = LoginWithKeyBody.parse(req.body);
  const [row] = await db
    .select({ key: accessKeysTable, resident: residentsTable })
    .from(accessKeysTable)
    .innerJoin(residentsTable, eq(accessKeysTable.residentId, residentsTable.id))
    .where(and(eq(accessKeysTable.tokenHash, hashToken(token)), isNull(accessKeysTable.revokedAt)))
    .limit(1);

  if (!row || row.resident.status !== "approved") {
    res.status(401).json({ message: `Este acceso ya no sirve. Pídele uno nuevo a ${config.creator.name}.` });
    return;
  }

  // El mismo vecino que ya tiene sesión en este teléfono vuelve a tocar su link:
  // entra directo, sin gastar la llave ni contarlo como intento sospechoso.
  if (req.resident?.id === row.resident.id) {
    res.json(me(row.resident));
    return;
  }

  const now = new Date();
  const first = row.key.firstUsedAt;
  const withinGrace = first !== null && now.getTime() - first.getTime() <= KEY_GRACE_MS;
  const allowed = first === null || (withinGrace && row.key.sessionsCreated < KEY_MAX_SESSIONS);

  if (!allowed) {
    // Queda registrado: el creador lo ve en el panel como aviso.
    await db
      .update(accessKeysTable)
      .set({ rejectedAttempts: sql`${accessKeysTable.rejectedAttempts} + 1` })
      .where(eq(accessKeysTable.id, row.key.id));
    res.status(401).json({
      message: `Este acceso ya se usó en otro teléfono y solo sirve una vez. Pídele uno nuevo a ${config.creator.name}.`,
      used: true,
    });
    return;
  }

  await db
    .update(accessKeysTable)
    .set({
      firstUsedAt: first ?? now,
      lastUsedAt: now,
      sessionsCreated: sql`${accessKeysTable.sessionsCreated} + 1`,
    })
    .where(eq(accessKeysTable.id, row.key.id));
  await startSession(res, row.resident.id);
  res.json(me(row.resident));
});

router.post("/auth/logout", async (req, res) => {
  await endSession(req, res);
  res.status(204).end();
});

router.get("/me", requireResident, (req, res) => {
  res.json(me(req.resident!));
});

router.patch("/me", requireResident, async (req, res) => {
  const body = UpdateMeBody.parse(req.body);
  const [updated] = await db
    .update(residentsTable)
    .set({ showNameOnEndorsements: body.showNameOnEndorsements })
    .where(eq(residentsTable.id, req.resident!.id))
    .returning();
  res.json(me(updated!));
});

export default router;
