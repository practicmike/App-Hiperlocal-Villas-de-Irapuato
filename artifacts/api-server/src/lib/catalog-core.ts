/**
 * Catálogo: reglas puras (sin base ni red) para poder probarlas.
 */
import type { Place } from "@workspace/db";

export interface CatalogDraft {
  section: string;
  name: string;
  description: string;
  price: number | null;
  packSize: number | null;
}

export interface Deposit {
  amount: number;
  unit: string;
}

export interface Rules {
  delivery: { mode: "sin_definir" | "gratis" | "fijo" | "confirma"; fee: number | null; freeFrom: number | null };
  deposit: Deposit | null;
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
    out.push({ section, name, description: clip(o["description"], 200), price: readPrice(o["price"]), packSize: readPackSize(o["packSize"]) });
    if (out.length >= max) break;
  }
  return out;
}

/** Piezas de un paquete: entero de 2 a 100; cualquier otra cosa = no es paquete. */
export function readPackSize(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v.replace(/\D/g, "")) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= 2 && n <= 100 ? n : null;
}

const money = (v: unknown, max: number): number | null => {
  const n = readPrice(v);
  return n != null && n <= max ? n : null;
};

/** Depósito por envase: monto > 0 y la palabra del envase ("botella"). */
export function readDeposit(v: unknown): Deposit | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const amount = money(o["amount"], 5000);
  const unit = clip(o["unit"], 30).toLowerCase() || "envase";
  return amount && amount > 0 ? { amount, unit } : null;
}

/**
 * Reglas del pedido guardadas en el lugar. Lo que falte o venga raro queda
 * en su valor neutro, para que un negocio sin reglas funcione como siempre.
 */
export function readRules(raw: unknown): Rules {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const d = o["delivery"] && typeof o["delivery"] === "object" ? (o["delivery"] as Record<string, unknown>) : {};
  const mode = d["mode"] === "gratis" || d["mode"] === "fijo" || d["mode"] === "confirma" ? d["mode"] : "sin_definir";
  const fee = mode === "fijo" ? money(d["fee"], 5000) : null;
  const freeFrom = mode === "fijo" ? money(d["freeFrom"], 100000) : null;
  return {
    // Costo fijo sin monto no tiene sentido: se trata como "te lo confirmo".
    delivery: mode === "fijo" && fee == null ? { mode: "confirma", fee: null, freeFrom: null } : { mode, fee, freeFrom: freeFrom || null },
    deposit: readDeposit(o["deposit"]),
  };
}
