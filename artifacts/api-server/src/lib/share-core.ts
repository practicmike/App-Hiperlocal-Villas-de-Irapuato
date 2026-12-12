/**
 * Vista previa al compartir un lugar (Open Graph): reglas puras, con pruebas.
 */
export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Primera o dos primeras frases, cortadas con gracia (WhatsApp muestra ~2 líneas). */
export function shareTeaser(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (end > 60) return cut.slice(0, end + 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "")}…`;
}

export interface ShareMeta {
  title: string;
  description: string;
  image: string;
  imageWidth: number | null;
  imageHeight: number | null;
  url: string;
}

export function shareMeta(
  place: { name: string; description: string; category: string; outsideVillas: boolean; delivers: boolean; welcomeOffer: string | null },
  photo: { id: string; width: number; height: number } | null,
  origin: string,
  slug: string,
  from: "negocio" | "vecino",
): ShareMeta {
  const where = place.outsideVillas ? "De un vecino de Villas" : "En Villas de Irapuato";
  const extra = [place.delivers ? "Lleva a domicilio en Villas." : "", place.welcomeOffer ? `Regalo de bienvenida: ${place.welcomeOffer}.` : ""]
    .filter(Boolean)
    .join(" ");
  const teaser = shareTeaser(place.description || `${place.category}. ${where}.`);
  return {
    title: from === "vecino" ? `Te recomiendan ${place.name} · OrbiTú Villas` : `${place.name} · OrbiTú Villas`,
    description: [teaser, extra].filter(Boolean).join(" ").slice(0, 280),
    image: photo ? `${origin}/api/photos/${photo.id}` : `${origin}/icon-512.png`,
    imageWidth: photo?.width ?? 512,
    imageHeight: photo?.height ?? 512,
    url: `${origin}/e/${slug}`,
  };
}

export function metaTags(m: ShareMeta, large: boolean): string {
  return [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="OrbiTú Villas" />`,
    `<meta property="og:locale" content="es_MX" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${esc(m.url)}" />`,
    `<meta property="og:image" content="${esc(m.image)}" />`,
    `<meta property="og:image:secure_url" content="${esc(m.image)}" />`,
    m.imageWidth ? `<meta property="og:image:width" content="${m.imageWidth}" />` : "",
    m.imageHeight ? `<meta property="og:image:height" content="${m.imageHeight}" />` : "",
    `<meta name="twitter:card" content="${large ? "summary_large_image" : "summary"}" />`,
    `<meta name="description" content="${esc(m.description)}" />`,
  ]
    .filter(Boolean)
    .join("\n    ");
}

/** Pone las etiquetas en el index.html de la app (y cambia su <title>). */
export function injectMeta(html: string, m: ShareMeta, large: boolean): string {
  return html
    .replace(/<meta name="description"[^>]*>/, "")
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(m.title)}</title>\n    ${metaTags(m, large)}`);
}
