/**
 * Recorrido del modo comercio: la primera vez que el negocio abre su link.
 * Mismo estilo que la bienvenida de vecinos; se desliza, se puede saltar y se
 * vuelve a ver desde «Ver recorrido» al final de su página.
 */
import { useRef, useState, type ReactNode } from "react";
import { BarChart3, BookOpen, Handshake, Images, KeyRound, QrCode, Sparkles } from "lucide-react";
import { store } from "@/lib/storage";

const KEY = "orbitu_tour_comercio";
const VERSION = 1;
export const merchantTourSeen = () => Number(store.get(KEY) ?? 0) >= VERSION;

const art = (icon: ReactNode, color: string) => (
  <div className="grid h-32 w-32 place-items-center rounded-full" style={{ background: `${color}22`, color }}>
    {icon}
  </div>
);

export function MerchantTour({ placeName, hasCatalog, creatorName, onDone }: { placeName: string; hasCatalog: boolean; creatorName: string; onDone: () => void }) {
  const [i, setI] = useState(0);
  const startX = useRef<number | null>(null);
  const first = creatorName.split(" ")[0] ?? creatorName;
  const finish = () => {
    store.set(KEY, String(VERSION));
    onDone();
  };
  const slides: Array<{ art: ReactNode; title: string; text: string }> = [
    {
      art: art(<KeyRound size={56} />, "#39ff14"),
      title: `${placeName}, ya estás en OrbiTú`,
      text: "Esta es la página de tu negocio. Desde aquí manejas todo. Guarda este link o instálalo en tu celular: es tu llave para entrar.",
    },
    {
      art: art(<QrCode size={56} />, "#50e3c2"),
      title: "Registra cada visita",
      text: "Cuando un vecino te enseñe su credencial, apunta la cámara a su QR y confirma. Así le das tu regalo de bienvenida y queda contado.",
    },
    {
      art: art(<Handshake size={56} />, "#E6C882"),
      title: "Te lo paso",
      text: "Con cada visita, OrbiTú le recomienda al vecino otro negocio de Villas con regalo. Y otros te mandan vecinos a ti. Para entrar, ten un regalo de bienvenida.",
    },
    {
      art: art(<Sparkles size={56} />, "#c38cf3"),
      title: "Hoy en Villas",
      text: "Publica lo del día: lo recién salido, la promoción, lo que se acaba. Los vecinos lo ven en sus novedades por 24 horas.",
    },
    ...(hasCatalog
      ? [
          {
            art: art(<BookOpen size={56} />, "#E6C882"),
            title: "Tu catálogo",
            text: "Tómale foto a tu menú y queda listo, o agrégalo a mano. El vecino elige y te llega el pedido armado por WhatsApp.",
          },
        ]
      : []),
    {
      art: art(<Images size={56} />, "#6eb5ff"),
      title: "Tus fotos y tu información",
      text: "Sube tus fotos y elige tu portada. Cambia tu descripción, horario, regalo y WhatsApp cuando quieras.",
    },
    {
      art: art(<BarChart3 size={56} />, "#ffabab"),
      title: "Ve lo que te trae Villas",
      text: `Cuántos vecinos te visitan, cuántos llegan con pase y cuántos mandas tú. Cualquier duda, escríbele a ${first}.`,
    },
  ];
  const last = i === slides.length - 1;
  const s = slides[i]!;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-space"
      role="dialog"
      aria-label="Recorrido del modo comercio"
      onTouchStart={(e) => (startX.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        if (startX.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? startX.current) - startX.current;
        if (dx < -50 && !last) setI(i + 1);
        if (dx > 50 && i > 0) setI(i - 1);
        startX.current = null;
      }}
    >
      <div className="sky" aria-hidden />
      <div className="pt-safe relative flex justify-end px-4 pt-3">
        {!last && (
          <button onClick={finish} className="rounded-full px-4 py-2 text-sm text-muted">
            Saltar
          </button>
        )}
      </div>
      <div key={i} className="sheet-enter relative mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-8 text-center">
        <div className="mb-10">{s.art}</div>
        <h1 className="mb-4 text-3xl font-black leading-tight">{s.title}</h1>
        <p className="text-base leading-relaxed text-ink/85">{s.text}</p>
      </div>
      <div className="pb-safe relative mx-auto w-full max-w-md px-8 pb-8">
        <div className="mb-6 flex justify-center gap-2" aria-hidden>
          {slides.map((_, k) => (
            <span key={k} className={`h-2 rounded-full transition-all ${k === i ? "w-6 bg-confianza" : "w-2 bg-white/25"}`} />
          ))}
        </div>
        <button onClick={() => (last ? finish() : setI(i + 1))} className="w-full rounded-2xl bg-confianza py-4 text-lg font-black text-space active:scale-[0.98]">
          {last ? "Empezar" : "Siguiente"}
        </button>
      </div>
    </div>
  );
}
