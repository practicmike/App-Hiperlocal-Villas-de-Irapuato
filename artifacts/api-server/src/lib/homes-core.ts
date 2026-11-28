/**
 * «Busco ser vecino de Villas»: lo que se puede probar sin base de datos ni red.
 * - Leer lo que alguien escribió (sin IA): renta o compra, recámaras, presupuesto, cuándo y gustos.
 * - Quitar datos personales del texto que verán quienes ofrecen casa.
 * - Medir qué tanto le queda una casa a una búsqueda y explicar por qué (✓ y ~).
 */
import { calibrateSimilarity, normalize } from "./search-core";

export type Operation = "renta" | "venta";

export interface WishFacts {
  operation: Operation | null;
  bedrooms: number | null;
  budgetMax: number | null;
  moveWhen: string | null;
  tags: string[];
}

/** Gustos frecuentes: cómo se dicen al buscar y cómo se reconocen en la ficha de una casa. */
interface TagDef {
  label: string;
  wish: RegExp;
  home: RegExp;
  /** También se cumple con un dato duro de la ficha. */
  homeFact?: (h: HomeFacts) => boolean;
}
const TAGS: TagDef[] = [
  { label: "Patio", wish: /\b(patio|jardin)/, home: /\b(patio|jardin)/ },
  { label: "Mascotas", wish: /\b(perr[oa]s?|perrit|gat[oa]s?|mascota)/, home: /\b(mascota|perr|gato|pet friendly)/ },
  {
    label: "Cochera",
    wish: /\b(cochera|estacionamiento|garage|cajon|carro|auto|coche)/,
    home: /\b(cochera|estacionamiento|garage|cajon)/,
    homeFact: (h) => (h.parking ?? 0) > 0,
  },
  { label: "Escuela cerca", wish: /\b(escuela|primaria|kinder|colegio|secundaria|prepa)/, home: /\b(escuela|primaria|kinder|colegio|secundaria)/ },
  { label: "Parque cerca", wish: /\b(parque|area verde|areas verdes|correr)/, home: /\b(parque|area verde|areas verdes)/ },
  { label: "Oficina en casa", wish: /\b(home office|oficina|trabajo desde casa|trabajar desde casa|estudio)/, home: /\b(estudio|oficina)/ },
  { label: "Amueblada", wish: /\bamueblad/, home: /\bamueblad/ },
  { label: "Una planta", wish: /\b(una planta|un piso|un solo piso|planta baja|sin escaleras|adulto mayor|adultos mayores|mis papas)/, home: /\b(una planta|un piso|un solo piso|planta baja)/ },
  { label: "Privada con vigilancia", wish: /\b(vigilancia|seguridad|caseta|privada cerrada)/, home: /\b(vigilancia|seguridad|caseta|privada)/ },
  { label: "Tranquila", wish: /\b(tranquil|sin ruido|no sea sobre avenida|no este sobre avenida)/, home: /\b(tranquil|privada)/ },
  { label: "Alberca", wish: /\b(alberca|piscina)/, home: /\b(alberca|piscina)/ },
];
export const KNOWN_TAGS = TAGS.map((t) => t.label);

const NUMBER_WORDS: Record<string, number> = { una: 1, un: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "$14,500 / mes", "14 mil", "1.8 millones", "$2.5M" → número. null si no hay precio. */
export function parsePrice(label: string | null | undefined): number | null {
  if (!label) return null;
  const s = label.toLowerCase().replace(/\s+/g, " ");
  const m = s.match(/(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(millones|millon|mdp|m\b|mil|k\b)?/);
  if (!m) return null;
  const base = Number(m[1]!.replace(/,/g, ""));
  if (!Number.isFinite(base)) return null;
  const unit = m[2] ?? "";
  const value = unit.startsWith("mill") || unit === "mdp" || unit === "m" ? base * 1_000_000 : unit === "mil" || unit === "k" ? base * 1000 : base;
  return value >= 500 ? Math.round(value) : null;
}

/** Lectura sin IA. Sirve de respaldo y para completar lo que la IA no dijo. */
export function readWish(text: string): WishFacts {
  const n = normalize(scrubPersonal(text));
  const operation: Operation | null = /\b(rentar|renta|rento|alquil)/.test(n)
    ? "renta"
    : /\b(comprar|compra|compro|credito|infonavit|fovissste|hipoteca)/.test(n)
      ? "venta"
      : null;

  let bedrooms: number | null = null;
  const b = n.match(/\b(\d|una|un|uno|dos|tres|cuatro|cinco|seis)\s+(recamaras?|cuartos?|habitaciones?|rec)\b/);
  if (b) bedrooms = /\d/.test(b[1]!) ? Number(b[1]) : (NUMBER_WORDS[b[1]!] ?? null);

  // Presupuesto: la cantidad más alta con forma de dinero (las recámaras y años no cuentan).
  let budgetMax: number | null = null;
  const money = text
    .toLowerCase()
    .matchAll(/\$?\s?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(millones|millon|mdp|mil|k\b|m\b)?/g);
  for (const m of money) {
    const raw = m[1]!;
    const unit = m[2] ?? "";
    if (!unit && !raw.includes(",") && !m[0].includes("$")) continue;
    const v = parsePrice(`${raw} ${unit}`);
    if (v && v >= 1000 && (!budgetMax || v > budgetMax)) budgetMax = v;
  }

  let moveWhen: string | null = null;
  const month = MONTHS.find((mm) => new RegExp(`\\b${mm}\\b`).test(n));
  if (/\b(ya|urgente|cuanto antes|lo antes posible|de inmediato|este mes)\b/.test(n)) moveWhen = "Ya";
  else if (month) moveWhen = `En ${month}`;
  else {
    const months = n.match(/\b(\d+|dos|tres|cuatro|seis)\s+meses\b/);
    if (months) moveWhen = `En ${/\d/.test(months[1]!) ? months[1] : NUMBER_WORDS[months[1]!]} meses`;
    else if (/\bsin prisa\b/.test(n)) moveWhen = "Sin prisa";
  }

  const tags = TAGS.filter((t) => t.wish.test(n)).map((t) => t.label);
  return { operation, bedrooms, budgetMax, moveWhen, tags };
}

/**
 * Quita lo que identifica a alguien: teléfonos, correos, links, su nombre
 * («me llamo Ana López») y direcciones con número. Lo demás se queda igual.
 */
export function scrubPersonal(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[correo]")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[link]")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, (m) => (m.replace(/\D/g, "").length >= 7 ? "[teléfono]" : m))
    .replace(
      /\b([Mm]e llamo|[Mm]i nombre es|[Ss]oy|[Ss]omos los|[Ss]omos la familia|[Ff]amilia)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){0,2})/g,
      "$1 [nombre]",
    )
    .replace(/\b(calle|avenida|av\.|privada|priv\.|circuito|cerrada)\s+([A-ZÁÉÍÓÚÑ0-9][\wáéíóúñ.]*(?:\s+[\wáéíóúñ.]+){0,3}?)\s+#?\s?\d{1,5}\b/gi, "$1 [dirección]")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lo que importa de una casa para comparar. */
export interface HomeFacts {
  operation: string | null;
  bedrooms: number | null;
  parking: number | null;
  priceLabel: string | null;
  /** Nombre, giro y descripción juntos. */
  text: string;
}

export interface MatchExplained {
  /** 0 a 1. */
  score: number;
  /** Lo que sí cumple: «3 recámaras», «En tu presupuesto», «Patio». */
  ok: string[];
  /** Lo que queda a medias o la ficha no dice: «2 recámaras, no 3», «No dice: alberca». */
  partial: string[];
}

const money = (n: number) => `$${n.toLocaleString("es-MX")}`;

/**
 * ¿Qué tanto le queda esta casa a esta búsqueda? null si no aplica (busca rentar y la casa se vende).
 * Sin IA usa solo los datos; con IA mezcla 60% datos y 40% parecido de significado.
 */
export function wishMatch(wish: WishFacts, home: HomeFacts, similarity: number | null = null): MatchExplained | null {
  if (wish.operation && home.operation && wish.operation !== home.operation) return null;
  const ok: string[] = [];
  const partial: string[] = [];
  let got = 0;
  let total = 0;
  const add = (weight: number, value: number) => {
    total += weight;
    got += weight * value;
  };

  if (wish.operation && home.operation) {
    ok.push(wish.operation === "renta" ? "Renta" : "Venta");
    add(1, 1);
  }

  if (wish.bedrooms && home.bedrooms != null) {
    if (home.bedrooms >= wish.bedrooms) {
      ok.push(`${home.bedrooms} recámaras`);
      add(1.5, 1);
    } else {
      partial.push(`${home.bedrooms} recámara${home.bedrooms === 1 ? "" : "s"}, no ${wish.bedrooms}`);
      add(1.5, home.bedrooms === wish.bedrooms - 1 ? 0.4 : 0);
    }
  }

  const price = parsePrice(home.priceLabel);
  if (wish.budgetMax && price) {
    if (price <= wish.budgetMax) {
      ok.push("Dentro del presupuesto");
      add(1.5, 1);
    } else if (price <= wish.budgetMax * 1.1) {
      partial.push(`Un poco arriba del presupuesto: ${money(price)}`);
      add(1.5, 0.5);
    } else {
      partial.push(`Arriba del presupuesto: ${money(price)}`);
      add(1.5, 0);
    }
  }

  const text = normalize(home.text);
  for (const tag of wish.tags) {
    const def = TAGS.find((t) => t.label === tag);
    const hit = def ? def.home.test(text) || (def.homeFact?.(home) ?? false) : looseHit(tag, text);
    if (hit) ok.push(tag);
    else partial.push(`No dice: ${tag.toLowerCase()}`);
    add(1, hit ? 1 : 0);
  }

  const facts = total > 0 ? got / total : 0.5;
  const score = similarity == null ? facts : 0.6 * facts + 0.4 * calibrateSimilarity(similarity);
  return { score: Math.round(score * 100) / 100, ok, partial };
}

/** Un gusto que no está en la lista: alguna palabra suya (raíz de 5 letras) aparece en la ficha. */
function looseHit(tag: string, homeText: string): boolean {
  const words = normalize(tag)
    .split(" ")
    .filter((w) => w.length >= 4 && !["cerca", "casa", "para", "con", "que"].includes(w));
  return words.length > 0 && words.some((w) => homeText.includes(w.slice(0, 5)));
}

/** 0 a 100: qué tan bien se describió. Guía al que escribe («entre más detalle, mejor match»). */
export function detailLevel(f: WishFacts, text: string): number {
  let s = Math.min(30, Math.round(text.trim().length / 6));
  if (f.operation) s += 15;
  if (f.bedrooms) s += 15;
  if (f.budgetMax) s += 15;
  if (f.moveWhen) s += 10;
  s += Math.min(15, f.tags.length * 5);
  return Math.min(100, s);
}
