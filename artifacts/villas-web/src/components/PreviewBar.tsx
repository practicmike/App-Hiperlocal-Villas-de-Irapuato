import { Eye, RotateCcw, X } from "lucide-react";
import { forgetMyHomeWish } from "@workspace/api-client-react";
import { PREVIEW_INTRO_KEY, stopPreview } from "@/lib/preview";

/** Franja fija mientras el creador ve OrbiTú como visitante. */
export function PreviewBar() {
  const restart = async () => {
    try {
      window.localStorage.removeItem(PREVIEW_INTRO_KEY);
    } catch {
      // nada
    }
    await forgetMyHomeWish().catch(() => {});
    window.location.href = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/`;
  };
  return (
    <div className="pt-safe relative z-[45] shrink-0 bg-ai text-space">
      <div className="mx-auto flex max-w-lg items-center gap-2 px-3 py-1.5 text-[13px] font-bold">
        <Eye size={15} aria-hidden />
        <span className="min-w-0 flex-1 truncate">Estás viendo OrbiTú como visitante</span>
        <button onClick={restart} className="flex min-h-8 items-center gap-1 rounded-full bg-space/15 px-2.5" title="Ver la bienvenida otra vez y olvidar la búsqueda de prueba">
          <RotateCcw size={13} aria-hidden /> De cero
        </button>
        <button onClick={stopPreview} className="flex min-h-8 items-center gap-1 rounded-full bg-space px-2.5 text-ink">
          <X size={13} aria-hidden /> Salir
        </button>
      </div>
    </div>
  );
}
