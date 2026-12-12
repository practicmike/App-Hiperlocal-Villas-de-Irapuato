/**
 * Sellos de OrbiTú (idea de las «insignias intransferibles» de Web3, sin blockchain):
 * no se compran ni se regalan, salen solo de lo que pasó de verdad en Villas
 * (visitas registradas con la credencial, pases canjeados, recomendaciones de quien sí fue).
 * Puro, con pruebas.
 */
export interface Badge {
  id: string;
  emoji: string;
  label: string;
  /** Cómo se ganó, en una frase (la tarjeta lo muestra al tocarlo). */
  why: string;
}

/** La etapa de fundación: quien llegó antes de esta fecha queda como fundador para siempre. */
export const FOUNDERS_UNTIL = new Date("2027-07-01T00:00:00-06:00");

export const PLACE_THRESHOLDS = { favorite: 25, passer: 10, endorsed: 5 } as const;
export const RESIDENT_THRESHOLDS = { explorer: 5, bridge: 3, voice: 5 } as const;

export function placeBadges(p: {
  createdAt: Date;
  isDemo: boolean;
  neighbors: number;
  passesSent: number;
  verifiedEndorsements: number;
}): Badge[] {
  if (p.isDemo) return [];
  const out: Badge[] = [];
  if (p.createdAt < FOUNDERS_UNTIL) out.push({ id: "fundador", emoji: "🌱", label: "Fundador", why: "Está en OrbiTú desde el principio." });
  if (p.neighbors >= PLACE_THRESHOLDS.favorite)
    out.push({ id: "favorito", emoji: "🏡", label: "Favorito del barrio", why: `Más de ${PLACE_THRESHOLDS.favorite} vecinos distintos lo han visitado.` });
  if (p.passesSent >= PLACE_THRESHOLDS.passer)
    out.push({ id: "pasa-vecinos", emoji: "🤝", label: "Pasa vecinos", why: `Ha mandado a ${PLACE_THRESHOLDS.passer} o más vecinos a otros negocios de Villas.` });
  if (p.verifiedEndorsements >= PLACE_THRESHOLDS.endorsed)
    out.push({ id: "recomendado", emoji: "✅", label: "Recomendado de verdad", why: `${PLACE_THRESHOLDS.endorsed} o más vecinos que sí fueron lo recomiendan.` });
  return out;
}

export function residentBadges(r: { approvedAt: Date | null; placesVisited: number; passesUsed: number; verifiedEndorsements: number }): Badge[] {
  const out: Badge[] = [];
  if (r.approvedAt && r.approvedAt < FOUNDERS_UNTIL) out.push({ id: "fundador", emoji: "🌱", label: "Vecino fundador", why: "Llegaste a OrbiTú desde el principio." });
  if (r.placesVisited >= RESIDENT_THRESHOLDS.explorer)
    out.push({ id: "explorador", emoji: "🧭", label: "Explorador", why: `Has visitado ${RESIDENT_THRESHOLDS.explorer} o más negocios de Villas.` });
  if (r.passesUsed >= RESIDENT_THRESHOLDS.bridge)
    out.push({ id: "puente", emoji: "🌉", label: "Puente", why: `Usaste ${RESIDENT_THRESHOLDS.bridge} o más pases de «Te lo paso».` });
  if (r.verifiedEndorsements >= RESIDENT_THRESHOLDS.voice)
    out.push({ id: "voz", emoji: "📣", label: "Voz del barrio", why: `Recomendaste ${RESIDENT_THRESHOLDS.voice} o más lugares donde sí fuiste.` });
  return out;
}

/** El siguiente sello que le falta, para que sepa qué hacer (sin números de más). */
export function nextResidentBadge(r: { placesVisited: number; passesUsed: number; verifiedEndorsements: number }): string | null {
  if (r.placesVisited < RESIDENT_THRESHOLDS.explorer) {
    const n = RESIDENT_THRESHOLDS.explorer - r.placesVisited;
    return `Visita ${n} ${n === 1 ? "negocio más" : "negocios más"} y ganas el sello Explorador.`;
  }
  if (r.verifiedEndorsements < RESIDENT_THRESHOLDS.voice) return "Recomienda los lugares donde ya fuiste y ganas el sello Voz del barrio.";
  if (r.passesUsed < RESIDENT_THRESHOLDS.bridge) return "Usa los pases que te dan los negocios y ganas el sello Puente.";
  return null;
}
