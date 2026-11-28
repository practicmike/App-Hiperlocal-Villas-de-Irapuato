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

/** Frases para empezar a dar detalle: se agregan al final y la persona las termina. */
export const DETAIL_HINTS: Array<{ label: string; starter: string }> = [
  { label: "Presupuesto", starter: "Podemos pagar hasta $" },
  { label: "Recámaras", starter: "Recámaras que necesitamos: " },
  { label: "Cuándo", starter: "Nos gustaría mudarnos en " },
  { label: "Quiénes son", starter: "Somos " },
  { label: "Qué haces en el día", starter: "Entre semana " },
  { label: "Qué quieres cerca", starter: "Nos gustaría estar cerca de " },
  { label: "Qué no quieres", starter: "Preferimos que no " },
];

export const money = (n: number) => `$${n.toLocaleString("es-MX")}`;

/** Link de WhatsApp con un primer mensaje ya escrito. */
export const waLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

/** Última vez que el vecino abrió Vivir aquí: las casas publicadas después cuentan como nuevas. */
export const VIVIR_SEEN_KEY = "orbitu_vivir_visto";

/** El vecino escribió algo de mudarse: buscar casa le abre la puerta al módulo. */
export const MOVING_QUERY = /\b(casas?|rentas?|rento|renta[rn]?|ventas?|vend[oe]n?|depa|departamentos?|mudar(me|nos)?|mudanza)\b/i;
