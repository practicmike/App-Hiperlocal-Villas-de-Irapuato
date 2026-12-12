/**
 * Las 8 categorías de OrbiTú, ordenadas por lo que el vecino necesita (no por rubro),
 * y la regla para acomodar cada lugar. Puro, con pruebas: el panel muestra el plan
 * y Mike corrige antes de aplicar.
 */
import { normalize } from "./search-core";

export interface ProposedCategory {
  id: string;
  name: string;
  hint: string;
  color: string;
  /** Raíces (normalizadas, sin acentos) que delatan la categoría en giro, nombre o descripción. */
  roots: string[];
}

export const PROPOSED: ProposedCategory[] = [
  {
    id: "antojos",
    name: "Antojos",
    hint: "Comida, postres, bebidas y pedidos",
    color: "#e38fc1",
    roots: ["comida", "bebida", "taco", "barbacoa", "pay", "pastel", "postre", "cafe", "hot dog", "hotdog", "pizza", "hamburgues", "te ", "tea", "nieve", "helado", "pan", "reposter", "cocina", "antojo", "birria", "tamal", "torta", "sushi", "mariscos", "jugo", "botana", "galleta", "restaur", "cena", "desayun"],
  },
  {
    id: "tu-casa",
    name: "Tu casa",
    hint: "Mantenimiento, remodelación, jardín y limpieza",
    color: "#50e3c2",
    roots: ["manten", "remodel", "plomer", "electric", "jardin", "limpieza", "pintur", "herrer", "carpinter", "albanil", "impermeab", "fumiga", "cerrajer", "tablaroca", "clima", "aire acondicionado", "persiana", "residencial", "reparac", "instalac", "mudanz", "vidrier", "construcc"],
  },
  {
    id: "ninos",
    name: "Niños y escuela",
    hint: "Kínder, clases y regularización",
    color: "#6eb5ff",
    roots: ["kinder", "jardin de ninos", "escuela", "colegio", "clase", "regulariz", "tarea", "guarder", "estancia", "ingles", "musica", "natacion", "karate", "ballet", "danza", "taller infantil", "montessori", "educac", "maestr", "tutor"],
  },
  {
    id: "salud",
    name: "Salud y bienestar",
    hint: "Óptica, consultorio, terapia y ejercicio",
    color: "#c38cf3",
    roots: ["salud", "optica", "lentes", "doctor", "medic", "dentist", "dental", "consultorio", "psicolog", "terapia", "fisio", "nutri", "gym", "gimnas", "yoga", "pilates", "entrenad", "masaje", "farmacia", "enfermer", "laboratorio", "pediatr"],
  },
  {
    id: "belleza",
    name: "Belleza y cuidado",
    hint: "Estética, uñas, barbería y spa",
    color: "#ffabab",
    roots: ["belleza", "estetica", "unas", "manicur", "pedicur", "barber", "peluquer", "corte de cabello", "maquilla", "pestan", "ceja", "spa", "depilac", "facial", "cosmet"],
  },
  {
    id: "mascotas",
    name: "Mascotas",
    hint: "Veterinaria, estética canina y alimento",
    color: "#f2a65a",
    roots: ["mascota", "veterinar", "perro", "gato", "canin", "felin", "croquet", "pet ", "adiestra", "paseador"],
  },
  {
    id: "mandados",
    name: "Mandados",
    hint: "Tienditas, papelería, lavandería y más",
    color: "#7d80d9",
    roots: ["tienda", "abarrote", "papeler", "lavander", "tintorer", "minisuper", "ferreter", "recarga", "paqueter", "envio", "mensajer", "copias", "imprent", "refaccion", "llantera", "taller mecanic", "mecanic", "autolavado", "agua purificada", "garrafon", "gas"],
  },
  {
    id: "hecho-en-villas",
    name: "Hecho en Villas",
    hint: "Arte, hecho a mano y emprendimientos de casa",
    color: "#7dff5a",
    roots: ["arte", "artesan", "hecho a mano", "manualidad", "pintor", "ilustra", "foto", "diseno", "joyer", "bisuter", "tejido", "costura", "velas", "jabon", "ceramica", "emprend", "regalo", "decorac", "eventos", "fiesta", "globos", "musico"],
  },
];

export const PROPOSED_IDS = new Set(PROPOSED.map((c) => c.id));

/** Categorías de antes → la nueva más probable, si las palabras no deciden. */
const LEGACY: Record<string, string> = {
  antojos: "antojos",
  resolver: "tu-casa",
  aprender: "ninos",
  cuidar: "salud",
};

/** Giros del registro de fundadores y de «Suma lo que haces» → categoría. */
export const GIRO_TO_CATEGORY: Record<string, string> = {
  "Comida y bebidas": "antojos",
  "Servicio u oficio": "tu-casa",
  Tienda: "mandados",
  Salud: "salud",
  Educación: "ninos",
  Arte: "hecho-en-villas",
  Belleza: "belleza",
  Mascotas: "mascotas",
};

const score = (text: string, roots: string[]) => {
  const t = ` ${text} `;
  // Al inicio de palabra: «pan» cuenta en «panadería», «te» solo como palabra suelta.
  return roots.reduce((n, r) => n + (t.includes(` ${r}`) ? (r.trim().length >= 6 ? 2 : 1) : 0), 0);
};

/**
 * La categoría nueva de un lugar. El giro pesa el triple que la descripción
 * (es lo que el dueño dijo que es); el nombre, el doble.
 */
export function classify(p: { name: string; category: string; description: string; constellation: string }): string {
  const giro = normalize(p.category);
  const name = normalize(p.name);
  const desc = normalize(p.description).slice(0, 600);
  let best = "";
  let bestScore = 0;
  for (const c of PROPOSED) {
    const s = score(giro, c.roots) * 3 + score(name, c.roots) * 2 + score(desc, c.roots);
    if (s > bestScore) {
      best = c.id;
      bestScore = s;
    }
  }
  if (best) return best;
  if (PROPOSED_IDS.has(p.constellation)) return p.constellation;
  return LEGACY[p.constellation] ?? "mandados";
}
