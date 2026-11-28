import { useState } from "react";
import { store } from "@/lib/storage";

/**
 * «OrbiTú» como en los carteles de Villas: letras verde fluorescente que brillan de noche.
 * De noche se prenden solas (7 pm a 7 am). Tocar el nombre lo prende o apaga: no se anuncia,
 * se descubre.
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
    <p className="min-w-0 flex-1 whitespace-nowrap text-[22px] font-black leading-none">
      <button
        onClick={toggle}
        aria-pressed={on}
        aria-label="OrbiTú"
        className="-m-2 p-2 [-webkit-tap-highlight-color:transparent] focus:outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-[#39ff14]/50"
      >
        <span key={flick} className={on ? "neon-on" : "neon-off"}>
          OrbiTú
        </span>
      </button>{" "}
      <span className="text-base font-normal text-muted">Villas</span>
    </p>
  );
}
