/**
 * Cuentas del pedido por catálogo, sin pantalla, para poder probarlas.
 *
 * Modelos de negocio que entiende hoy:
 *  - Productos sueltos con precio (tortas, pays).
 *  - Paquetes donde el cliente escoge qué lleva (Pack 6 botellas, docena surtida):
 *    primero se elige el paquete y luego se llenan sus lugares con las opciones
 *    (los productos sin precio). No deja escoger más de lo que cabe.
 * Más adelante entrarán otros modelos (por kilo, por suscripción…): se agregan aquí.
 */
import type { CatalogItem, OrderRules } from "@workspace/api-client-react";

export const money = (n: number) => `$${n.toLocaleString("es-MX")}`;

export interface PackPick {
  /** Identificador de este pack dentro del pedido (puede haber dos «Pack 6»). */
  key: string;
  itemId: string;
  picks: Record<string, number>;
}

export interface OrderState {
  packs: PackPick[];
  extras: Record<string, number>;
  firstOrder: boolean;
}

export const emptyOrder = (): OrderState => ({ packs: [], extras: {}, firstOrder: false });

export type Item = Pick<CatalogItem, "id" | "name" | "price" | "packSize" | "available">;

/** Cómo se reparte el catálogo: paquetes, opciones para llenarlos y productos sueltos. */
export function splitCatalog<T extends Item>(items: T[]) {
  const packs = items.filter((i) => i.packSize != null && i.price != null);
  if (packs.length === 0) return { packs, options: [] as T[], extras: items };
  return {
    packs,
    options: items.filter((i) => i.packSize == null && i.price == null),
    extras: items.filter((i) => i.packSize == null && i.price != null),
  };
}

const sum = (r: Record<string, number>) => Object.values(r).reduce((s, n) => s + n, 0);

export interface Summary {
  packs: Array<{ key: string; name: string; price: number; size: number; filled: number; picks: Array<{ name: string; qty: number }> }>;
  extras: Array<{ name: string; price: number | null; qty: number }>;
  subtotal: number;
  /** null = el negocio no lo definió; amount null = te lo confirma. */
  delivery: { amount: number | null; freeHint: string | null } | null;
  deposit: { pieces: number; each: number; unit: string; amount: number } | null;
  total: number;
  /** Lo que el total todavía no incluye. */
  pending: string[];
  /** Lugares vacíos en los packs. */
  missing: number;
  count: number;
  ready: boolean;
}

export function summarize(items: Item[], rules: OrderRules, s: OrderState): Summary {
  const byId = new Map(items.map((i) => [i.id, i]));
  const packs = s.packs.flatMap((p) => {
    const it = byId.get(p.itemId);
    if (!it || it.packSize == null || it.price == null) return [];
    const picks = Object.entries(p.picks)
      .filter(([id, n]) => n > 0 && byId.has(id))
      .map(([id, qty]) => ({ name: byId.get(id)!.name, qty }));
    return [{ key: p.key, name: it.name, price: it.price, size: it.packSize, filled: sum(p.picks), picks }];
  });
  const extras = Object.entries(s.extras)
    .filter(([id, n]) => n > 0 && byId.has(id))
    .map(([id, qty]) => ({ name: byId.get(id)!.name, price: byId.get(id)!.price, qty }));

  const subtotal = packs.reduce((t, p) => t + p.price, 0) + extras.reduce((t, e) => t + (e.price ?? 0) * e.qty, 0);
  const count = packs.length + extras.reduce((t, e) => t + e.qty, 0);
  const missing = packs.reduce((t, p) => t + Math.max(0, p.size - p.filled), 0);
  const pending: string[] = [];
  if (extras.some((e) => e.price == null)) pending.push("lo que no tiene precio");

  let delivery: Summary["delivery"] = null;
  const d = rules.delivery;
  if (count > 0 && d.mode === "gratis") delivery = { amount: 0, freeHint: null };
  if (count > 0 && d.mode === "fijo" && d.fee != null) {
    const free = d.freeFrom != null && subtotal >= d.freeFrom;
    delivery = {
      amount: free ? 0 : d.fee,
      freeHint: !free && d.freeFrom != null ? `Te faltan ${money(d.freeFrom - subtotal)} para envío gratis` : null,
    };
  }
  if (count > 0 && d.mode === "confirma") {
    delivery = { amount: null, freeHint: null };
    pending.push("el envío");
  }

  let deposit: Summary["deposit"] = null;
  if (s.firstOrder && rules.deposit) {
    // En negocios por paquete el envase va por pieza del paquete; si no, por producto.
    const pieces = packs.length > 0 ? packs.reduce((t, p) => t + p.size, 0) : extras.reduce((t, e) => t + e.qty, 0);
    if (pieces > 0) deposit = { pieces, each: rules.deposit.amount, unit: rules.deposit.unit, amount: pieces * rules.deposit.amount };
  }

  const total = subtotal + (delivery?.amount ?? 0) + (deposit?.amount ?? 0);
  return { packs, extras, subtotal, delivery, deposit, total, pending, missing, count, ready: count > 0 && missing === 0 };
}

function plural(n: number, one: string) {
  if (n === 1) return one;
  if (/[aeiou]$/i.test(one)) return `${one}s`;
  return `${one.replace(/ón$/, "on")}es`; // garrafón → garrafones, frasco → frascos
}

/** «2 botellas», «1 frasco». */
export const pieces = (n: number, unit: string) => `${n} ${plural(n, unit)}`;

/** Mensaje de WhatsApp: se lee como lo escribiría un vecino. */
export function orderMessage(
  contactName: string | null | undefined,
  sum: Summary,
  address: string,
  note: string,
  pay: string | null = null,
) {
  const lines: string[] = [`Hola${contactName ? ` ${contactName}` : ""}, te escribo de OrbiTú Villas. Quiero:`];
  for (const p of sum.packs) {
    lines.push(`${p.name} (${money(p.price)}):`);
    for (const k of p.picks) lines.push(`• ${k.qty} ${k.name}`);
  }
  for (const e of sum.extras) lines.push(`${e.qty}× ${e.name}${e.price != null ? ` (${money(e.price * e.qty)})` : ""}`);
  if (sum.delivery) lines.push(sum.delivery.amount == null ? "Envío: me lo confirmas" : sum.delivery.amount === 0 ? "Envío: gratis" : `Envío: ${money(sum.delivery.amount)}`);
  if (sum.deposit) lines.push(`Depósito (primer pedido): ${pieces(sum.deposit.pieces, sum.deposit.unit)} × ${money(sum.deposit.each)} = ${money(sum.deposit.amount)}`);
  if (sum.total > 0) lines.push(`Total: ${money(sum.total)}${sum.pending.length ? ` + ${sum.pending.join(" y ")} (me confirmas)` : ""}`);
  if (address.trim()) lines.push(`Para: ${address.trim()}`);
  if (pay) lines.push(`Pago con: ${pay}`);
  if (note.trim()) lines.push(`Nota: ${note.trim()}`);
  return lines.join("\n");
}

/** Resumen de una línea para la barra de abajo: «Pack 6 botellas: 2 Jamaica con fresa, 1 Manzana…». */
export function shortSummary(sum: Summary): string {
  const parts = [
    ...sum.packs.map((p) => (p.picks.length ? `${p.name}: ${p.picks.map((k) => `${k.qty} ${k.name}`).join(", ")}` : p.name)),
    ...sum.extras.map((e) => `${e.qty} ${e.name}`),
  ];
  return parts.join(" · ");
}
