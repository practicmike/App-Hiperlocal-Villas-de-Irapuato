/** Formas de pago de un negocio. */
export type Payment = "efectivo" | "tarjeta" | "transferencia";
export const PAYMENTS: Array<{ id: Payment; label: string }> = [
  { id: "efectivo", label: "Efectivo" },
  { id: "tarjeta", label: "Tarjeta" },
  { id: "transferencia", label: "Transferencia" },
];

/** «Efectivo, tarjeta y transferencia» / «Solo efectivo». */
export function paymentsText(list: Payment[]): string | null {
  if (list.length === 0) return null;
  const names = PAYMENTS.filter((p) => list.includes(p.id)).map((p) => p.label.toLowerCase());
  if (names.length === 1) return names[0] === "efectivo" ? "Solo efectivo" : `Solo ${names[0]}`;
  const text = `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
