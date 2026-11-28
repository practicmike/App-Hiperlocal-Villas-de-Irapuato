/**
 * «Refinar con IA»: deja más claro lo que alguien escribió, con su misma voz.
 * Nunca inventa datos: solo ordena, corrige y completa la redacción.
 */
import { config, aiEnabled } from "./config";
import { logger } from "./logger";
import { scrubPersonal } from "./homes-core";

export type RefineKind = "busqueda" | "casa" | "lugar";

const GUIDE: Record<RefineKind, string> = {
  busqueda:
    "Es alguien que busca casa para vivir en Villas de Irapuato y describe cómo se imagina su vida ahí. " +
    "Escríbelo en primera persona, como lo diría esa persona platicando. Quita nombres propios, teléfonos, correos y direcciones.",
  casa:
    "Es quien ofrece una casa en Villas de Irapuato y cuenta cómo es vivir ahí. " +
    "Escríbelo en primera persona, cálido y concreto: la luz, el ruido, qué hay cerca, para quién es ideal. " +
    "Nada de listas ni etiquetas de portal (\"3 rec · 2 baños\"): los datos van dentro de frases.",
  lugar:
    "Es la descripción de un negocio u oficio de Villas de Irapuato. Que quede claro qué hace, cómo atiende, horarios, zona y cómo contactarlo, " +
    "con frases cortas y naturales.",
};

export async function refineText(text: string, kind: RefineKind): Promise<string | null> {
  if (!aiEnabled()) return null;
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
              "Reglas: español de México, de tú, natural y humano, sin frases de relleno, sin signos de exclamación de anuncio, sin emojis. " +
              "Corrige ortografía y ordena las ideas. NO inventes nada que no esté en el texto. " +
              "Largo parecido al original (máximo 20% más). Devuelve solo el texto final, sin comillas.",
          },
          { role: "user", content: text.slice(0, 2000) },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}`);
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
