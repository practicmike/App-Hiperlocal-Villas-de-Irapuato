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

/**
 * Cuando el link corto lleva a una página sin coordenadas en la dirección
 * (solo el nombre del lugar), la página de Google sí las trae dentro:
 * el pin (!3d…!4d…), el mapa de vista previa (center=lat%2Clng) o el estado
 * inicial del mapa ([[[distancia, lng, lat]…, en ese orden).
 */
export function coordsFromMapsPage(html: string): { lat: number; lng: number } | null {
  const fromUrl = coordsFromMapsUrl(html.slice(0, 400_000));
  if (fromUrl) return fromUrl;
  const num = "(-?\\d{1,3}\\.\\d+)";
  const center = html.match(new RegExp(`(?:center|markers)=${num}(?:%2C|,)${num}`));
  if (center && ok(Number(center[1]), Number(center[2]))) return { lat: round(Number(center[1])), lng: round(Number(center[2])) };
  const state = html.match(new RegExp(`APP_INITIALIZATION_STATE=\\[\\[\\[-?\\d+(?:\\.\\d+)?,${num},${num}\\]`));
  if (state && ok(Number(state[2]), Number(state[1]))) return { lat: round(Number(state[2])), lng: round(Number(state[1])) };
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

/**
 * «/maps/place/Los+Barvaqueros,+Florencia+749,+Residencial+Campestre,+Irapuato/…»
 * → búsquedas de la más completa a la más corta, sin el nombre del negocio.
 */
export function addressQueries(url: string): string[] {
  const m = url.match(/\/maps\/place\/([^/?#]+)/);
  if (!m) return [];
  let text = m[1]!.replace(/\+/g, " ");
  try {
    text = decodeURIComponent(text);
  } catch {
    /* tal cual */
  }
  const parts = text.split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return [];
  const rest = parts.slice(1);
  const out: string[] = [];
  for (let i = 0; i < rest.length - 1; i++) out.push(rest.slice(i).join(", "));
  return out;
}
