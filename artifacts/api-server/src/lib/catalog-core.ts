/**
 * Catálogo: reglas puras (sin base ni red) para poder probarlas.
 */
import type { Place } from "@workspace/db";

export interface CatalogDraft {
  section: string;
  name: string;
  description: string;
  price: number | null;
}

/**
 * Negocios que llevan a domicilio a Villas: el pedido es para que se lo traigan.
 * Incluye a los de vecinos que están fuera pero entregan aquí.
 */
export const canHaveCatalog = (p: Pick<Place, "kind" | "delivers" | "outsideVillas">) =>
  p.kind === "comercio" && p.delivers;

const clip = (v: unknown, n: number) =>
  (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, n);

/** "$1,250.00", "85 pesos", 70 → pesos enteros. Lo que no se entiende queda en null (pregunta el precio). */
export function readPrice(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v >= 0 && v <= 100000 ? Math.round(v) : null;
  if (typeof v !== "string") return null;
  const m = v.replace(/,(?=\d{3}\b)/g, "").match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Math.round(Number(m[0]));
  return n >= 0 && n <= 100000 ? n : null;
}

/** Limpia lo que devolvió la IA: sin vacíos, sin repetidos, máximo `max`. */
export function cleanDrafts(raw: unknown, max = 120): CatalogDraft[] {
  const list = Array.isArray(raw) ? raw : Array.isArray((raw as { items?: unknown })?.items) ? (raw as { items: unknown[] }).items : [];
  const seen = new Set<string>();
  const out: CatalogDraft[] = [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const name = clip(o["name"], 80);
    if (name.length < 2) continue;
    const section = clip(o["section"], 60);
    const key = `${section.toLowerCase()}|${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ section, name, description: clip(o["description"], 200), price: readPrice(o["price"]) });
    if (out.length >= max) break;
  }
  return out;
}
