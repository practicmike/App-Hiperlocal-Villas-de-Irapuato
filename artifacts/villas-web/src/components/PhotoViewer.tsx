/**
 * Foto en grande: el vecino toca una foto del lugar y se abre a pantalla completa.
 * Desliza para ver las demás, doble toque para acercar (y mover con el dedo),
 * se cierra con ✕, tocando el fondo o con el botón «atrás» del celular.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export interface ViewerPhoto {
  id: string;
  url: string;
  width: number;
  height: number;
}

export function PhotoViewer({
  photos,
  start,
  name,
  onClose,
}: {
  photos: ViewerPhoto[];
  start: number;
  name: string;
  onClose: () => void;
}) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const [zoom, setZoom] = useState<{ i: number; x: number; y: number } | null>(null);
  const lastTap = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Abre directo en la foto que tocaron.
  useLayoutEffect(() => {
    const el = strip.current;
    if (el) el.scrollLeft = start * el.clientWidth;
  }, [start]);

  // «Atrás» cierra la foto, no la ficha del lugar. Se atiende antes que el resto
  // de las capas (capture) y no deja pasar el evento.
  useEffect(() => {
    window.history.pushState({ villasFoto: true }, "");
    const onPop = (e: PopStateEvent) => {
      e.stopImmediatePropagation();
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPop, { capture: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") window.history.back();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", onPop, { capture: true });
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  const close = () => window.history.back();

  // Al acercar, se centra donde tocaron.
  useLayoutEffect(() => {
    if (!zoom) return;
    const slide = strip.current?.children[zoom.i] as HTMLElement | undefined;
    if (!slide) return;
    slide.scrollLeft = zoom.x * slide.scrollWidth - slide.clientWidth / 2;
    slide.scrollTop = zoom.y * slide.scrollHeight - slide.clientHeight / 2;
  }, [zoom]);

  const onImgClick = (e: React.MouseEvent<HTMLImageElement>, i: number) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - lastTap.current < 320) {
      lastTap.current = 0;
      if (zoom) setZoom(null);
      else {
        const r = e.currentTarget.getBoundingClientRect();
        setZoom({ i, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
      }
    } else lastTap.current = now;
  };

  return createPortal(
    <div className="fixed inset-0 z-[200] bg-black/95" role="dialog" aria-modal="true" aria-label={`Fotos de ${name}`}>
      <div
        ref={strip}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className={`flex h-full w-full snap-x snap-mandatory [scrollbar-width:none] ${zoom ? "overflow-hidden" : "overflow-x-auto"}`}
      >
        {photos.map((p, i) => {
          const zoomed = zoom?.i === i;
          return (
            <div
              key={p.id}
              onClick={zoomed ? undefined : close}
              className={`h-full w-full shrink-0 snap-center [scrollbar-width:none] ${zoomed ? "overflow-auto" : "grid place-items-center overflow-hidden"}`}
            >
              <img
                src={`${base}${p.url}`}
                alt={i === 0 ? name : `${name}, foto ${i + 1}`}
                width={p.width}
                height={p.height}
                onClick={(e) => onImgClick(e, i)}
                draggable={false}
                className={zoomed ? "h-auto w-[220%] max-w-none" : "max-h-full max-w-full object-contain"}
              />
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Cerrar foto"
        className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"
      >
        <X size={22} />
      </button>
      {photos.length > 1 && !zoom && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex justify-center gap-1.5">
          {photos.map((p, i) => (
            <span key={p.id} className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-white" : "w-1.5 bg-white/40"}`} />
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
