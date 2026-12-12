/**
 * «Refinar con IA»: deja más claro lo que alguien escribió, con su misma voz.
 * Nunca inventa datos: solo ordena, corrige y completa la redacción.
 */
import { config, aiEnabled, noteAiFailure, noteAiSuccess } from "./config";
import { logger } from "./logger";
import { and, eq, notInArray } from "drizzle-orm";
import { db, placesTable, constellationsTable } from "@workspace/db";
import { factsSentence, propertyType, scrubPersonal, type PropertyType } from "./homes-core";

export type RefineKind = "busqueda" | "casa" | "lugar";

const GUIDE: Record<RefineKind, string> = {
  busqueda:
    "Es alguien que busca casa para vivir en Villas de Irapuato y describe cómo se imagina su vida ahí. " +
    "Escríbelo en primera persona, como lo diría esa persona platicando. Quita nombres propios, teléfonos, correos y direcciones.",
  casa:
    "Es la descripción de un inmueble en Villas de Irapuato, para que alguien se imagine viviendo o trabajando ahí. " +
    "Voz neutral, hablándole de tú a quien lo lee (\"Aquí tienes…\", \"Te queda…\"); nunca en primera persona, porque lo puede publicar el vecino, un broker o Mike. " +
    "Cálido y concreto, con frases que pinten la vida diaria. Nada de listas ni etiquetas de portal (\"3 rec · 2 baños\").",
  lugar:
    "Es la descripción de un negocio u oficio de Villas de Irapuato, escrita por su dueño. Respeta su voz (si habla en primera persona, sigue así). " +
    "Que quede claro qué hace, qué lo hace distinto, para quién es y cómo atiende, con frases cortas y naturales. " +
    "Esta descripción es la que hace match cuando un vecino busca con sus palabras: usa las palabras que diría un vecino al buscarlo " +
    "(p. ej. «barbacoa», «a domicilio», «para llevar») sin volverlo una lista de palabras clave. Horarios y formas de pago ya se muestran aparte: no los repitas.",
};

export interface HomeContext {
  category: string;
  operation?: "venta" | "renta" | null;
  zone?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  parking?: number | null;
  garden?: boolean | null;
  floors?: number | null;
  landM2?: number | null;
  builtM2?: number | null;
}

/** Qué contar según lo que es: no se vende igual un local que una casa en renta. */
const ANGLE: Record<PropertyType, Record<"renta" | "venta", string>> = {
  Casa: {
    renta: "Enfoque: la vida diaria. Qué te queda caminando, cómo se vive el día a día y para quién es ideal.",
    venta: "Enfoque: echar raíz. Espacio para crecer, el entorno a largo plazo y por qué vale la pena quedarse.",
  },
  Departamento: {
    renta: "Enfoque: practicidad. Poco mantenimiento, qué te queda cerca y para quién es ideal.",
    venta: "Enfoque: primer patrimonio o inversión. Lo práctico y lo que tiene cerca.",
  },
  Local: {
    renta: "Enfoque: el negocio. Cuánta gente pasa, qué hay alrededor y para qué giro sirve.",
    venta: "Enfoque: el negocio y la inversión. Ubicación, flujo de gente y para qué giro sirve.",
  },
  Terreno: {
    renta: "Enfoque: qué se puede hacer ahí y qué tiene cerca.",
    venta: "Enfoque: qué puedes construir ahí, el entorno y qué tiene cerca.",
  },
};

/** Lo que de verdad hay en Villas (la guía), para que «qué hay cerca» no sea inventado. */
export async function villasHas(): Promise<string[]> {
  const props = db.select({ id: constellationsTable.id }).from(constellationsTable).where(eq(constellationsTable.isProperty, true));
  const rows = await db
    .selectDistinct({ category: placesTable.category })
    .from(placesTable)
    .where(and(eq(placesTable.active, true), eq(placesTable.outsideVillas, false), notInArray(placesTable.constellation, props)))
    .limit(40);
  return rows.map((r) => r.category.toLowerCase());
}

async function homeBrief(ctx: HomeContext): Promise<string> {
  const type = propertyType(ctx.category);
  const facts = factsSentence({
    category: ctx.category,
    bedrooms: ctx.bedrooms ?? null,
    bathrooms: ctx.bathrooms ?? null,
    parking: ctx.parking ?? null,
    garden: ctx.garden ?? null,
    floors: ctx.floors ?? null,
    landM2: ctx.landM2 ?? null,
    builtM2: ctx.builtM2 ?? null,
  });
  const near = await villasHas().catch(() => []);
  return [
    `Es: ${type.toLowerCase()}${ctx.operation ? ` en ${ctx.operation}` : ""}${ctx.zone ? `, en ${ctx.zone}` : ""}.`,
    ANGLE[type][ctx.operation ?? "renta"],
    facts ? `Datos de la ficha (ya se muestran aparte; úsalos dentro de frases solo si suman): ${facts}` : "",
    near.length
      ? `Dentro de Villas hay, sin salir del fraccionamiento: ${near.join(", ")}. Puedes mencionar 2 o 3 que vengan al caso; nada que no esté en esta lista.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export interface PlaceContext {
  name: string;
  category?: string | null;
  kind?: "comercio" | "oficio" | null;
  delivers?: boolean | null;
  outsideVillas?: boolean | null;
}

/** Lo que ya sabemos del negocio: con eso, dos líneas pueden volverse una descripción que haga match. */
function placeBrief(ctx: PlaceContext): string {
  return [
    `Negocio: «${ctx.name}»${ctx.category ? `, giro: ${ctx.category}` : ""}${ctx.kind === "oficio" ? " (oficio, va a domicilio)" : ""}.`,
    ctx.outsideVillas ? "Está fuera de Villas, pero es de un vecino de Villas." : "",
    ctx.delivers ? "Lleva a domicilio dentro de Villas." : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function refineText(
  text: string,
  kind: RefineKind,
  ctx: HomeContext | null = null,
  placeCtx: PlaceContext | null = null,
): Promise<string | null> {
  if (!aiEnabled()) return null;
  const brief = kind === "casa" && ctx ? await homeBrief(ctx) : kind === "lugar" && placeCtx ? placeBrief(placeCtx) : "";
  // Con contexto puede crecer: dos líneas se vuelven una descripción que inspire.
  // Un negocio con texto corto también puede crecer: antes solo se pulía y parecía que «no hacía nada».
  const maxLen = brief
    ? Math.max(Math.round(text.length * 1.2), kind === "lugar" ? 600 : 700)
    : Math.max(Math.round(text.length * 1.2), kind === "lugar" ? 400 : 0);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${config.openai.apiKey}` },
      body: JSON.stringify({
        model: config.openai.chatModel,
        temperature: 0.4,
        messages: [
          {
            role: "system",
            content:
              `${GUIDE[kind]}\n` +
              (brief ? `${brief}\n` : "") +
              "Reglas: español de México, de tú, natural y humano, sin frases de relleno, sin signos de exclamación de anuncio, sin emojis. " +
              "Corrige ortografía y ordena las ideas. NO inventes cualidades que nadie escribió (luminosa, tranquila, remodelada…): si no está en el texto ni en los datos de arriba, no va. " +
              (brief || kind === "lugar"
                ? `Puede crecer para que inspire y se entienda, hasta ${maxLen} caracteres, pero solo con lo que ya está escrito o en los datos de arriba. `
                : "Largo parecido al original (máximo 20% más). ") +
              "Devuelve solo el texto final, sin comillas.",
          },
          { role: "user", content: text.slice(0, 2000) },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      noteAiFailure(res.status, await res.text().catch(() => ""));
      throw new Error(`OpenAI ${res.status}`);
    }
    noteAiSuccess();
    const data = (await res.json()) as { choices: Array<{ message: { content: string } }> };
    let out = (data.choices[0]?.message.content ?? "").trim().replace(/^["“]|["”]$/g, "");
    if (!out) return null;
    if (kind === "busqueda") out = scrubPersonal(out);
    return out.slice(0, kind === "casa" ? 2000 : 1500);
  } catch (err) {
    logger.warn({ err }, "refineText failed");
    return null;
  }
}
