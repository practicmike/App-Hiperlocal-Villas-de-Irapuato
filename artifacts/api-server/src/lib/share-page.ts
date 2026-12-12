/**
 * /e/<lugar> con vista previa: cuando alguien pega el link en WhatsApp, Facebook o
 * Instagram, esas apps leen las etiquetas Open Graph del HTML (no corren JavaScript).
 * Aquí se sirve el mismo index.html de la app con título, texto y portada del lugar,
 * y la app sigue funcionando igual para quien lo abre.
 *
 * Dos voces, según quién compartió (?de=):
 * - negocio (o sin parámetro): «Barvaqueros · OrbiTú Villas» y lo que cuenta de sí.
 * - vecino: «Te recomiendan Barvaqueros» — la recomendación de un vecino pesa más.
 */
import type { Request, Response } from "express";
import { and, asc, eq } from "drizzle-orm";
import { db, placesTable, placePhotosTable } from "@workspace/db";
import { logger } from "./logger";

import { esc, injectMeta, metaTags, shareMeta, type ShareMeta } from "./share-core";

let shell: { html: string; at: number } | null = null;
const SHELL_TTL = 5 * 60_000;

/** El index.html ya construido: en Vercel lo sirve el mismo dominio como archivo estático. */
async function appShell(origin: string): Promise<string | null> {
  if (shell && Date.now() - shell.at < SHELL_TTL) return shell.html;
  try {
    const r = await fetch(`${origin}/index.html`, { signal: AbortSignal.timeout(4_000) });
    if (!r.ok) throw new Error(`index.html ${r.status}`);
    const html = await r.text();
    if (!html.includes("<title>")) throw new Error("index.html sin <title>");
    shell = { html, at: Date.now() };
    return html;
  } catch (err) {
    logger.warn({ err }, "share page: could not load index.html");
    return shell?.html ?? null;
  }
}

/** Página mínima si no se pudo leer la app: la vista previa sale igual y el link lleva a la app. */
const fallback = (m: ShareMeta, large: boolean, slug: string) => `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(m.title)}</title>
    ${metaTags(m, large)}
</head><body style="background:#0b0d1f;color:#eef0ff;font-family:Lato,system-ui,sans-serif;text-align:center;padding:48px 20px">
<p style="font-size:22px;font-weight:900">${esc(m.title)}</p><p>${esc(m.description)}</p>
<p><a style="color:#50e3c2" href="/?e=${encodeURIComponent(slug)}">Abrir en OrbiTú Villas</a></p></body></html>`;

export async function sharePage(req: Request, res: Response) {
  const slug = String(req.params.slug ?? "").toLowerCase().slice(0, 60);
  const from = req.query.de === "vecino" ? "vecino" : "negocio";
  const origin = `${req.protocol}://${req.get("host")}`;
  const [place] = slug
    ? await db.select().from(placesTable).where(and(eq(placesTable.slug, slug), eq(placesTable.active, true))).limit(1)
    : [];
  const html = await appShell(origin);
  if (!place) {
    if (html) res.status(200).type("html").send(html);
    else res.redirect(302, "/");
    return;
  }
  const [photo] = await db
    .select({ id: placePhotosTable.id, width: placePhotosTable.width, height: placePhotosTable.height })
    .from(placePhotosTable)
    .where(eq(placePhotosTable.placeId, place.id))
    .orderBy(asc(placePhotosTable.position), asc(placePhotosTable.createdAt))
    .limit(1);
  const m = shareMeta(place, photo ?? null, origin, slug, from);
  res.setHeader("cache-control", "public, max-age=0, s-maxage=300, stale-while-revalidate=600");
  res.type("html").send(html ? injectMeta(html, m, !!photo) : fallback(m, !!photo, slug));
}
