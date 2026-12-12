/**
 * «Qué falta en Villas» (consenso entre vecinos, sin blockchain): las búsquedas sin
 * resultado de vecinos distintos que piden lo mismo suman. Puro, con pruebas.
 */
import { normalize } from "./search-core";

const STOP = new Set([
  "para", "haga", "hacer", "que", "del", "los", "las", "con", "una", "uno", "busco", "buscar", "quiero", "necesito", "alguien", "algun", "alguna", "donde", "venda", "vendan", "hace", "hagan",
  "villas", "cerca", "aqui", "favor", "tienen", "tiene", "hay", "mejor", "bueno", "buena", "urgente", "domicilio", "precio",
  "como", "quien", "porque", "esta", "estos", "estas", "este", "algo", "unos", "unas", "todo", "toda", "hoy", "mañana",
]);

/** Plural del español, aproximado: pasteles → pastel, leches → leche, pays → pay, tres → tres. */
function singular(w: string): string {
  if (w.length > 5 && /[lrndjz]es$/.test(w)) return w.endsWith("ces") ? `${w.slice(0, -3)}z` : w.slice(0, -2);
  if (w.endsWith("ys")) return w.slice(0, -1);
  if (w.length > 4 && w.endsWith("s")) return w.slice(0, -1);
  return w;
}

/** Palabras que dicen la necesidad: «busco quien haga pays de queso» → pay, queso. */
export function needWords(query: string): string[] {
  return [
    ...new Set(
      normalize(query)
        .split(" ")
        .filter((w) => w.length >= 3 && !STOP.has(w))
        // Singular aproximado: «pays» y «pay», «pasteles» y «pastel».
        .map(singular),
    ),
  ];
}

export const sameNeed = (a: string, b: string) => {
  const wb = new Set(needWords(b));
  return needWords(a).some((w) => wb.has(w));
};

/** Cuántos vecinos distintos (sin contarte) buscaron algo así sin encontrarlo. */
export function othersWithSameNeed(query: string, me: string | null, past: Array<{ residentId: string | null; query: string }>): number {
  const who = new Set<string>();
  for (const s of past) if (s.residentId && s.residentId !== me && sameNeed(query, s.query)) who.add(s.residentId);
  return who.size;
}

/** Lo que más falta: palabra → vecinos distintos que la buscaron sin resultado, con un ejemplo. */
export function missingRanking(past: Array<{ residentId: string | null; query: string }>, top = 15) {
  const by = new Map<string, { who: Set<string>; example: string }>();
  for (const s of past) {
    if (!s.residentId) continue;
    for (const w of needWords(s.query)) {
      const e = by.get(w) ?? { who: new Set<string>(), example: s.query };
      e.who.add(s.residentId);
      by.set(w, e);
    }
  }
  return [...by.entries()]
    .map(([word, e]) => ({ word, residents: e.who.size, example: e.example }))
    .filter((x) => x.residents >= 1)
    .sort((a, b) => b.residents - a.residents || a.word.localeCompare(b.word))
    .slice(0, top);
}
