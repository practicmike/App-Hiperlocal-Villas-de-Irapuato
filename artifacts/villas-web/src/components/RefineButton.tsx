import { useState } from "react";
import { Sparkles, Undo2 } from "lucide-react";
import { useRefineText, type RefineHomeContext, type RefinePlaceContext } from "@workspace/api-client-react";
import { errorMessage } from "@/pages/AccessPages";

/**
 * «Refinar con IA» junto a un campo de descripción: deja más claro lo que escribiste,
 * con tu misma voz y sin inventar nada. Se puede deshacer.
 */
export function RefineButton({
  text,
  kind,
  aiEnabled,
  onChange,
  context,
  placeContext,
}: {
  text: string;
  kind: "busqueda" | "casa" | "lugar";
  aiEnabled: boolean;
  onChange: (text: string) => void;
  /** Casas: lo capturado en el editor (tipo, operación, datos) para escribir con ese enfoque. */
  context?: RefineHomeContext;
  /** Negocios: nombre, giro y si lleva a domicilio, para que dos líneas puedan volverse una buena descripción. */
  placeContext?: RefinePlaceContext;
}) {
  const [before, setBefore] = useState<string | null>(null);
  const refine = useRefineText({
    mutation: {
      onSuccess: (r) => {
        setBefore(text);
        onChange(r.text);
      },
    },
  });
  if (!aiEnabled) return null;
  const tooShort = text.trim().length < 10;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className="inline-flex items-center gap-3">
        <button
          type="button"
          disabled={tooShort || refine.isPending}
          onClick={() => refine.mutate({ data: { text: text.trim(), kind, ...(context && { context }), ...(placeContext && { placeContext }) } })}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ai/50 px-3 text-sm font-bold text-ai disabled:opacity-40"
        >
          <Sparkles size={15} aria-hidden /> {refine.isPending ? "Refinando…" : "Refinar con IA"}
        </button>
        {before !== null && !refine.isPending && (
          <button
            type="button"
            onClick={() => {
              onChange(before);
              setBefore(null);
            }}
            className="inline-flex min-h-10 items-center gap-1 text-sm text-muted"
          >
            <Undo2 size={14} aria-hidden /> Deshacer
          </button>
        )}
      </span>
      {/* Antes el botón solo se apagaba y nadie sabía por qué. */}
      {tooShort && !refine.isPending && <span className="text-xs text-muted">Escribe al menos una frase y la IA te ayuda a pulirla.</span>}
      {refine.isError && <span className="text-sm font-bold text-alert">{errorMessage(refine.error, "No pude refinarlo. Intenta otra vez.")}</span>}
    </span>
  );
}
