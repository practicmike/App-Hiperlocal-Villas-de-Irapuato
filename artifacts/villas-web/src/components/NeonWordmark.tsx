import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { store } from "@/lib/storage";

/**
 * «OrbiTú» como en los carteles de Villas: letras verde fluorescente que brillan de noche.
 * De noche se prenden solas (7 pm a 7 am); el botón de sol y luna las prende o apaga a mano.
 */
const KEY = "orbitu_neon";
const nightNow = () => {
  const h = new Date().getHours();
  return h >= 19 || h < 7;
};

export function NeonWordmark() {
  const [on, setOn] = useState(() => {
    const saved = store.get(KEY);
    return saved === "on" ? true : saved === "off" ? false : nightNow();
  });
  const [flick, setFlick] = useState(0);
  const toggle = () => {
    const next = !on;
    setOn(next);
    store.set(KEY, next ? "on" : "off");
    if (next) setFlick((n) => n + 1);
  };
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 overflow-visible">
      <p className="whitespace-nowrap text-[22px] font-black leading-none">
        <span key={flick} className={on ? "neon-on" : "neon-off"}>
          OrbiTú
        </span>{" "}
        <span className="text-base font-normal text-muted">Villas</span>
      </p>
      <button
        onClick={toggle}
        aria-pressed={on}
        aria-label={on ? "Apagar el neón" : "Prender el neón"}
        className={`relative flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors ${on ? "border-[#39ff14]/60 bg-[#0d2a0d]" : "border-white/15 bg-panel/80"}`}
      >
        <span
          className={`absolute grid h-6 w-6 place-items-center rounded-full transition-all duration-300 ${on ? "left-[26px] bg-[#39ff14] text-space shadow-[0_0_10px_#39ff14]" : "left-1 bg-casas text-space"}`}
        >
          {on ? <Moon size={14} aria-hidden /> : <Sun size={14} aria-hidden />}
        </span>
      </button>
    </div>
  );
}
