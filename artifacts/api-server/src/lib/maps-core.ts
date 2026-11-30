/**
 * Coordenadas a partir de un link de Google Maps. Puro, sin red, para probarlo.
 * Preferencia: el pin del lugar (!3d…!4d…) sobre el centro de la vista (@lat,lng).
 */
const ok = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
const round = (n: number) => Math.round(n * 1e6) / 1e6;

export function coordsFromMapsUrl(raw: string): { lat: number; lng: number } | null {
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {
    /* tal cual */
  }
  const num = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const patterns = [
    new RegExp(`!3d${num}!4d${num}`),
    new RegExp(`[?&](?:q|query|ll|destination|daddr|center)=${num},\\s*${num}`),
    new RegExp(`/place/${num},\\s*${num}`),
    new RegExp(`/search/${num},\\s*\\+?${num}`),
    new RegExp(`@${num},${num}`),
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && ok(Number(m[1]), Number(m[2]))) return { lat: round(Number(m[1])), lng: round(Number(m[2])) };
  }
  return null;
}

/** Solo links de Google Maps: el servidor no sigue redirecciones a cualquier sitio. */
export function isMapsHost(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === "maps.app.goo.gl" || h === "goo.gl" || h === "g.co" || /(^|\.)google\.[a-z.]+$/.test(h);
  } catch {
    return false;
  }
}
