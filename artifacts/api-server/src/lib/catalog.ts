/**
 * Catálogo de un negocio: lo carga el negocio (foto del menú o a mano) y lo ven solo vecinos.
 */
import { asc, eq } from "drizzle-orm";
import { db, catalogItemsTable, type CatalogItem } from "@workspace/db";
import { config, aiEnabled } from "./config";
import { logger } from "./logger";
import { cleanDrafts, readDeposit, type CatalogDraft, type Deposit } from "./catalog-core";

export const catalogDto = (i: CatalogItem) => ({
  id: i.id,
  section: i.section,
  name: i.name,
  description: i.description,
  price: i.price,
  available: i.available,
  packSize: i.packSize,
});

export async function catalogOf(placeId: string) {
  const rows = await db
    .select()
    .from(catalogItemsTable)
    .where(eq(catalogItemsTable.placeId, placeId))
    .orderBy(asc(catalogItemsTable.position), asc(catalogItemsTable.createdAt));
  return rows.map(catalogDto);
}

/**
 * Lee la foto de un menú, pizarrón o lista de precios. No guarda nada:
 * el negocio revisa lo leído antes de publicarlo.
 */
export async function scanMenu(image: Buffer, mime: string): Promise<{ items: CatalogDraft[]; deposit: Deposit | null } | null> {
  if (!aiEnabled()) return null;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${config.openai.apiKey}` },
      body: JSON.stringify({
        model: config.openai.chatModel,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Lees la foto de un menú o lista de precios de un negocio de Villas de Irapuato (México). " +
              'Devuelve JSON: {"items":[{"section":"","name":"","description":"","price":0,"packSize":null}],"deposit":null}. ' +
              "section = el grupo como aparece en el menú (Tortas, Bebidas…), vacío si no hay. " +
              "name = el producto tal cual, con ortografía corregida. description = solo si el menú la trae (tamaño, ingredientes), corta. " +
              "price = número en pesos; null si no se ve. Si un producto tiene varios tamaños con precio, uno por tamaño (\"Agua chica\", \"Agua grande\"). " +
              "packSize: si el negocio vende por paquete donde el cliente escoge qué lleva (\"Pack 6 botellas\", \"Docena surtida\", \"Caja de 12\"), " +
              "ese paquete es un producto con su precio y packSize = número de piezas; las opciones para llenarlo (sabores, guisos) van como productos con price null. " +
              "En cualquier otro producto packSize = null. " +
              'deposit: si el menú cobra depósito por envase retornable, {"amount":25,"unit":"botella"}; si no, null. El depósito NO va en items. ' +
              "No inventes productos ni precios. Si la foto no es un menú, devuelve {\"items\":[],\"deposit\":null}.",
          },
          {
            role: "user",
            content: [{ type: "image_url", image_url: { url: `data:${mime};base64,${image.toString("base64")}`, detail: "high" } }],
          },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as { choices: Array<{ message: { content: string } }> };
    const parsed = JSON.parse(data.choices[0]?.message.content ?? "{}") as { deposit?: unknown };
    return { items: cleanDrafts(parsed), deposit: readDeposit(parsed.deposit) };
  } catch (err) {
    logger.warn({ err }, "scanMenu failed");
    return null;
  }
}
