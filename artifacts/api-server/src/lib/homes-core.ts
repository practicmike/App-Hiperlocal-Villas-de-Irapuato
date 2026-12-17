/**
 * «Busco ser vecino de Villas»: lo que se puede probar sin base de datos ni red.
 * - Leer lo que alguien escribió (sin IA): renta o compra, recámaras, presupuesto, cuándo y gustos.
 * - Quitar datos personales del texto que verán quienes ofrecen casa.
 * - Medir qué tanto le queda una casa a una búsqueda y explicar por qué (✓ y ~).
 */
import { calibrateSimilarity, normalize } from "./search-core";

export type Operation = "renta" | "venta";

export type WishKind = "casa" | "depa" | "terreno" | "local";

export interface WishFacts {
  operation: Operation | null;
  /** Lo que busca. null = no lo dijo (cualquier vivienda). */
  propertyType?: WishKind | null;
  bedrooms: number | null;
  budgetMax: number | null;
  moveWhen: string | null;
  tags: string[];
}

/**
 * Gustos frecuentes: cómo se dicen al buscar, cómo se reconocen en la descripción
 * de una casa y cómo se cuentan en palabras de persona (no en etiquetas de portal).
 */
interface TagDef {
  label: string;
  wish: RegExp;
  home: RegExp;
  /** También se cumple con un dato duro de la ficha. */
  homeFact?: (h: HomeFacts) => boolean;
  /** «Tiene patio», «Aceptan mascotas». */
  has: string;
  /** Lo que falta saber, sin el verbo: «si tiene patio». */
  unknown: string;
}
const TAGS: TagDef[] = [
  { label: "Patio", wish: /\b(patio|jardin)/, home: /\b(patio|jardin)/, homeFact: (h) => h.garden === true, has: "Tiene patio o jardín", unknown: "si tiene patio" },
  { label: "Mascotas", wish: /\b(perr[oa]s?|perrit|gat[oa]s?|mascota)/, home: /\b(mascota|perr|gato|pet friendly)/, has: "Aceptan mascotas", unknown: "si aceptan mascotas" },
  {
    label: "Cochera",
    wish: /\b(cochera|estacionamiento|garage|cajon|carro|auto|coche)/,
    home: /\b(cochera|estacionamiento|garage|cajon)/,
    homeFact: (h) => (h.parking ?? 0) > 0,
    has: "Tiene dónde guardar el carro",
    unknown: "si tiene cochera",
  },
  { label: "Escuela cerca", wish: /\b(escuela|primaria|kinder|colegio|secundaria|prepa)/, home: /\b(escuela|primaria|kinder|colegio|secundaria)/, has: "Hay escuela cerca", unknown: "si hay escuela cerca" },
  { label: "Parque cerca", wish: /\b(parque|area verde|areas verdes|correr)/, home: /\b(parque|area verde|areas verdes)/, has: "Hay parque o área verde cerca", unknown: "si hay parque cerca" },
  { label: "Oficina en casa", wish: /\b(home office|oficina|trabajo desde casa|trabajar desde casa|estudio)/, home: /\b(estudio|oficina)/, has: "Tiene espacio para trabajar", unknown: "si hay espacio para trabajar" },
  { label: "Amueblada", wish: /\bamueblad/, home: /\bamueblad/, has: "Está amueblada", unknown: "si está amueblada" },
  { label: "Una planta", wish: /\b(una planta|un piso|un solo piso|planta baja|sin escaleras|adulto mayor|adultos mayores|mis papas)/, home: /\b(una planta|un piso|un solo piso|planta baja)/, homeFact: (h) => h.floors === 1, has: "Es de una planta, sin escaleras", unknown: "si es de una planta" },
  { label: "Privada con vigilancia", wish: /\b(vigilancia|seguridad|caseta|privada cerrada)/, home: /\b(vigilancia|seguridad|caseta|privada)/, has: "Está en privada con vigilancia", unknown: "si tiene vigilancia" },
  { label: "Tranquila", wish: /\b(tranquil|sin ruido|no sea sobre avenida|no este sobre avenida)/, home: /\b(tranquil|privada)/, has: "Es una calle tranquila", unknown: "si la calle es tranquila" },
  { label: "Alberca", wish: /\b(alberca|piscina)/, home: /\b(alberca|piscina)/, has: "Tiene alberca", unknown: "si tiene alberca" },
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

  const propertyType = readKind(n);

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
  return { operation, propertyType, bedrooms, budgetMax, moveWhen, tags };
}

/** Tipo de inmueble que pide, por palabras (texto ya normalizado). Lo más específico gana. */
export function readKind(n: string): WishKind | null {
  if (/\b(local(es)? comercial(es)?|un local|local para|para (mi|un|poner (un|mi)) (negocio|consultorio|estetica|tienda|oficina)|espacio (comercial|para (mi|un) negocio)|poner (un|mi) negocio)\b/.test(n)) return "local";
  if (/\blocal(es)?\b/.test(n) && !/\b(casas?|depa|departamentos?)\b/.test(n)) return "local";
  const land = /\b(terrenos?|lotes?)\b/.test(n);
  if (land && (!/\b(casas?|depa|departamentos?)\b/.test(n) || /\bconstrui/.test(n))) return "terreno";
  if (/\b(depa|depas|departamentos?|depto)\b/.test(n) && !/\bcasas?\b/.test(n)) return "depa";
  if (/\bcasas?\b/.test(n) && !/\b(depa|departamentos?)\b/.test(n) && !land) return "casa";
  return null;
}

const KIND_OF: Record<PropertyType, WishKind> = { Casa: "casa", Departamento: "depa", Terreno: "terreno", Local: "local" };
/** El tipo de una propiedad publicada, en las mismas claves que la búsqueda. */
export const homeKind = (category: string): WishKind => KIND_OF[propertyType(category)];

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
  /** true = tiene jardín o patio (dato de la ficha). */
  garden?: boolean | null;
  floors?: number | null;
  priceLabel: string | null;
  /** Nombre, giro y descripción juntos. */
  text: string;
}

export interface MatchExplained {
  /** 0 a 1. */
  score: number;
  /** Lo que sí cumple, en frases: «Cabe en tu presupuesto», «Aceptan mascotas». */
  ok: string[];
  /** Lo que queda a medias o falta saber: «Tiene 2 recámaras y buscas 3». */
  partial: string[];
  /** Palabras que aparecen en las dos descripciones: «patio», «primaria». Es la magia del match. */
  common: string[];
}

/** Para quién se escribe la explicación. */
export type Audience = "prospecto" | "anunciante" | "creador";

const money = (n: number) => `$${n.toLocaleString("es-MX")}`;

const WORDS: Record<Audience, { buscas: string; tu: string; dice: (what: string) => string }> = {
  prospecto: { buscas: "buscas", tu: "tu", dice: (w) => `Pregunta ${w}` },
  anunciante: { buscas: "busca", tu: "su", dice: (w) => `Tu descripción no dice ${w}` },
  creador: { buscas: "busca", tu: "su", dice: (w) => `La descripción no dice ${w}` },
};

/**
 * ¿Qué tanto le queda esta casa a esta búsqueda? null si no aplica (busca rentar y la casa se vende).
 * Sin IA usa los datos y las palabras en común; con IA mezcla mitad datos y mitad parecido de significado.
 */
export function wishMatch(
  wish: WishFacts & { text?: string },
  home: HomeFacts,
  similarity: number | null = null,
  audience: Audience = "prospecto",
): MatchExplained | null {
  if (wish.operation && home.operation && wish.operation !== home.operation) return null;
  const w = WORDS[audience];
  const ok: string[] = [];
  const partial: string[] = [];
  let got = 0;
  let total = 0;
  const add = (weight: number, value: number) => {
    total += weight;
    got += weight * value;
  };

  if (wish.operation && home.operation) add(1, 1);

  if (wish.bedrooms && home.bedrooms != null) {
    if (home.bedrooms === wish.bedrooms) {
      ok.push(`Tiene las ${wish.bedrooms} recámaras que ${w.buscas}`);
      add(1.5, 1);
    } else if (home.bedrooms > wish.bedrooms) {
      ok.push(`Tiene ${home.bedrooms} recámaras (${w.buscas} ${wish.bedrooms})`);
      add(1.5, 1);
    } else {
      partial.push(`Tiene ${home.bedrooms} recámara${home.bedrooms === 1 ? "" : "s"} y ${w.buscas} ${wish.bedrooms}`);
      add(1.5, home.bedrooms === wish.bedrooms - 1 ? 0.4 : 0);
    }
  }

  const price = parsePrice(home.priceLabel);
  if (wish.budgetMax && price) {
    if (price <= wish.budgetMax) {
      ok.push(`Cabe en ${w.tu} presupuesto`);
      add(1.5, 1);
    } else if (price <= wish.budgetMax * 1.1) {
      partial.push(`Se pasa un poco de ${w.tu} presupuesto: ${money(price)}`);
      add(1.5, 0.5);
    } else {
      partial.push(`Está arriba de ${w.tu} presupuesto: ${money(price)}`);
      add(1.5, 0);
    }
  }

  const text = normalize(home.text);
  for (const tag of wish.tags) {
    const def = TAGS.find((t) => t.label === tag);
    const hit = def ? def.home.test(text) || (def.homeFact?.(home) ?? false) : looseHit(tag, text);
    if (hit) ok.push(def ? def.has : `Tiene ${tag.toLowerCase()}`);
    else partial.push(w.dice(def ? def.unknown : `nada de ${tag.toLowerCase()}`));
    add(1, hit ? 1 : 0);
  }

  // Lo que los dos contaron con sus palabras: entre más coincide, mejor match.
  const common = wish.text ? commonWords(wish.text, home.text) : [];
  if (wish.text && meaningful(wish.text).length >= 3) add(2, Math.min(1, common.length / 4));

  const facts = total > 0 ? got / total : 0.5;
  const score = similarity == null ? facts : 0.5 * facts + 0.5 * calibrateSimilarity(similarity);
  return { score: Math.round(score * 100) / 100, ok, partial, common };
}

/** Palabras que no dicen nada de la casa ni de la vida de nadie. */
const STOP = new Set(
  (
    "casa casas depto departamento queremos quiero buscamos busco buscando villas irapuato renta rentar compra comprar " +
    "recamara recamaras cuarto cuartos tiene tienen tenemos donde cerca somos estamos nuestra nuestro nuestros vivir " +
    "gustaria mudarnos mudar mudamos meses enero febrero marzo abril junio julio agosto septiembre octubre noviembre " +
    "diciembre para pero como esta este estos esas esos todo todos mucho mucha muchos porque desde hasta entre sobre " +
    "cuando tambien solo tener hacer puede pueden algo nada bien mejor poco cada otro otra otros otras sera seria " +
    "podemos pagar presupuesto precio pesos credito ideal lista listo sección seccion privada incluye"
  ).split(" "),
);

function meaningful(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((x) => x.length >= 5 && !STOP.has(x) && !/^\d+$/.test(x));
}

/** Palabras con la misma raíz (5 letras) en las dos descripciones; se muestran como las escribió quien busca. */
export function commonWords(wishText: string, homeText: string, max = 6): string[] {
  const homeStems = new Set(meaningful(homeText).map((x) => x.slice(0, 5)));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const original of wishText.toLowerCase().match(/[a-záéíóúüñ]+/g) ?? []) {
    const word = normalize(original);
    if (word.length < 5 || STOP.has(word)) continue;
    const stem = word.slice(0, 5);
    if (seen.has(stem) || !homeStems.has(stem)) continue;
    seen.add(stem);
    out.push(original);
    if (out.length >= max) break;
  }
  return out;
}

/** Un gusto que no está en la lista: alguna palabra suya (raíz de 5 letras) aparece en la ficha. */
function looseHit(tag: string, homeText: string): boolean {
  const words = normalize(tag)
    .split(" ")
    .filter((x) => x.length >= 4 && !["cerca", "casa", "para", "con", "que"].includes(x));
  return words.length > 0 && words.some((x) => homeText.includes(x.slice(0, 5)));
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


/** Datos duros de un inmueble, como se capturan en el editor. */
export interface PropertyData {
  category: string;
  bedrooms: number | null;
  bathrooms: number | null;
  parking: number | null;
  garden: boolean | null;
  floors: number | null;
  landM2: number | null;
  builtM2: number | null;
}

const NUM_WORD = ["", "una", "dos", "tres", "cuatro", "cinco", "seis"];
const plantas = (n: number) => (n === 1 ? "de una planta" : `en ${NUM_WORD[n] ?? n} plantas`);
const baths = (b: number) => {
  const whole = Math.floor(b);
  const half = b - whole >= 0.5;
  if (whole === 0) return "medio baño";
  return `${whole} baño${whole === 1 ? "" : "s"}${half ? " y medio" : ""}`;
};
const cars = (n: number, local = false) => `${local ? "estacionamiento" : "cochera"} para ${n === 1 ? "un carro" : `${n} carros`}`;
const joinY = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)}`);
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export type PropertyType = "Casa" | "Departamento" | "Terreno" | "Local";
export function propertyType(category: string): PropertyType {
  const c = category.toLowerCase();
  if (c.startsWith("terreno")) return "Terreno";
  if (c.startsWith("local")) return "Local";
  if (c.startsWith("depa")) return "Departamento";
  return "Casa";
}

/**
 * La ficha en frases, no en etiquetas: «4 recámaras y 1 baño y medio, en dos plantas.
 * Cochera para 2 carros y jardín. 154 m² construidos en 200 m² de terreno.»
 */
export function factsSentence(p: PropertyData): string | null {
  const type = propertyType(p.category);
  const size =
    p.builtM2 != null && p.landM2 != null && type !== "Terreno"
      ? `${p.builtM2} m² construidos en ${p.landM2} m² de terreno`
      : p.builtM2 != null && type !== "Terreno"
        ? `${p.builtM2} m² construidos`
        : p.landM2 != null
          ? `${p.landM2} m² de terreno`
          : null;
  if (type === "Terreno") return size ? `${cap(size)}.` : null;
  const out: string[] = [];
  const rooms: string[] = [];
  if (p.bedrooms != null && type !== "Local") rooms.push(`${p.bedrooms} recámara${p.bedrooms === 1 ? "" : "s"}`);
  if (p.bathrooms != null) rooms.push(baths(p.bathrooms));
  let first = rooms.join(" y ");
  if (p.floors != null && p.floors > 0 && type !== "Local") first = first ? `${first}, ${plantas(p.floors)}` : cap(plantas(p.floors));
  if (first) out.push(`${cap(first)}.`);
  const extras: string[] = [];
  if (p.parking != null && p.parking > 0) extras.push(cars(p.parking, type === "Local"));
  if (p.garden) extras.push("jardín");
  if (extras.length) out.push(`${cap(joinY(extras))}.`);
  if (size) out.push(`${cap(size)}.`);
  return out.length ? out.join(" ") : null;
}

/** Una línea para la tarjeta de la lista: «4 recámaras, cochera para 2 carros y jardín». */
export function factsLine(p: PropertyData): string | null {
  const type = propertyType(p.category);
  if (type === "Terreno") return p.landM2 != null ? `${p.landM2} m² de terreno` : null;
  const parts: string[] = [];
  if (type === "Local") {
    const m2 = p.builtM2 ?? p.landM2;
    if (m2 != null) parts.push(`${m2} m²`);
  } else if (p.bedrooms != null) parts.push(`${p.bedrooms} recámara${p.bedrooms === 1 ? "" : "s"}`);
  if (p.parking != null && p.parking > 0) parts.push(cars(p.parking, type === "Local"));
  if (p.garden) parts.push("jardín");
  return parts.length ? cap(joinY(parts.slice(0, 3))) : null;
}

/**
 * ¿El tipo de inmueble va con lo que busca? Locales y terrenos solo para quien los menciona;
 * quien busca un local o terreno (y no casa) no recibe casas.
 */
export function kindFits(wishText: string, category: string): boolean {
  const t = wishText.toLowerCase();
  const wantsLocal = /\blocal(es)?\b/.test(t);
  const wantsLand = /\bterrenos?\b/.test(t);
  const wantsHome = /\b(casas?|depa|departamentos?|recamaras?|recámaras?|vivir)\b/.test(t);
  const type = propertyType(category);
  if (type === "Local") return wantsLocal;
  if (type === "Terreno") return wantsLand;
  return wantsHome || (!wantsLocal && !wantsLand);
}
