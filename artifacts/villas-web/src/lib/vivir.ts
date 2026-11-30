import { waNumber } from "@/lib/constellations";
/**
 * «Busco ser vecino de Villas»: lo que el celular calcula solo, sin esperar al servidor.
 */

/** Qué tan bien se describió (0 a 100), en vivo mientras escribe. El servidor da el valor final. */
export function liveDetail(text: string): number {
  const t = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  let s = Math.min(30, Math.round(text.trim().length / 6));
  if (/\b(rent|alquil|compr|credito|infonavit|fovissste)/.test(t)) s += 15;
  if (/\b(\d|una|dos|tres|cuatro|cinco)\s+(recamaras?|cuartos?|habitaciones?)/.test(t)) s += 15;
  if (/(\$\s?\d|\d\s?mil\b|\d+\s?millon|\d{1,3},\d{3})/.test(t)) s += 15;
  if (/\b(ya|urgente|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|meses|sin prisa)\b/.test(t)) s += 10;
  const likes = [/patio|jardin/, /perr|gat|mascota/, /cochera|estacionamiento|carro|auto/, /escuela|primaria|kinder|colegio/, /parque|area verde/, /oficina|desde casa|estudio/, /amueblad/, /una planta|planta baja/];
  s += Math.min(15, likes.filter((r) => r.test(t)).length * 5);
  return Math.min(100, s);
}

export const detailLabel = (n: number) => (n < 35 ? "Poco" : n < 70 ? "Bien" : "Muy bien");

const plain = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const has = (re: RegExp) => ({ test: (t: string) => re.test(plain(t)) });

/** Lo que más ayuda al match: se va palomeando solo mientras escribe o dicta. */
export const DETAIL_CHECKS: Array<{ label: string; test: (t: string) => boolean }> = [
  { label: "Rentar o comprar", ...has(/\b(rent|alquil|compr|credito|infonavit|fovissste)/) },
  { label: "Presupuesto", ...has(/(\$\s?\d|\d\s?mil\b|\d+\s?millon|\d{1,3},\d{3}|hasta \d)/) },
  { label: "Recámaras", ...has(/\b(\d|una|dos|tres|cuatro|cinco)\s+(recamaras?|cuartos?|habitaciones?)/) },
  { label: "Quiénes son", ...has(/\b(somos|soy|vivo con|mi esposa|mi esposo|mi pareja|hijos?|bebe|mascota|perr|gat)/) },
  { label: "Cuándo", ...has(/\b(ya|urgente|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|meses|semanas|sin prisa)\b/) },
  { label: "Qué quieres cerca", ...has(/\bcerca de|escuela|primaria|kinder|colegio|parque|caseta|trabajo|oficina\b/) },
];

export const money = (n: number) => `$${n.toLocaleString("es-MX")}`;

/** Link de WhatsApp con un primer mensaje ya escrito. */
export const waLink = (phone: string, text: string) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

/** El vecino escribió algo de mudarse: buscar casa le abre la puerta al módulo. */
export const MOVING_QUERY = /\b(casas?|rentas?|rento|renta[rn]?|ventas?|vend[oe]n?|depa|departamentos?|mudar(me|nos)?|mudanza)\b/i;
