import { useEffect, useState } from "react";
import { store } from "@/lib/storage";

/**
 * «OrbiTú» como en los carteles de Villas: letras verde fluorescente que brillan de noche,
 * y unas estrellas que se prenden al fondo. De noche se prende solo (7 pm a 7 am).
 * Tocar el nombre lo prende o apaga: no se anuncia, se descubre.
 */
const KEY = "orbitu_neon";
const nightNow = () => {
  const h = new Date().getHours();
  return h >= 19 || h < 7;
};

export function useNeon() {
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
  return { on, flick, toggle };
}

/** Cada tanto (entre 6 y 18 s) el letrero «pierde energía» un instante, como uno de verdad. */
function useSputter(on: boolean) {
  const [sputter, setSputter] = useState(false);
  useEffect(() => {
    if (!on || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(() => {
        setSputter(true);
        t = setTimeout(() => {
          setSputter(false);
          next();
        }, 1100);
      }, 6000 + Math.random() * 12000);
    };
    next();
    return () => {
      clearTimeout(t);
      setSputter(false);
    };
  }, [on]);
  return sputter;
}

export function NeonWordmark({
  on,
  flick,
  onToggle,
  festive = false,
}: {
  on: boolean;
  flick: number;
  onToggle: () => void;
  /** Temporada (Navidad): las letras alternan rojo y verde. No cambia lo que hace tocar el nombre. */
  festive?: boolean;
}) {
  const sputter = useSputter(on && !festive);
  return (
    <p className="min-w-0 flex-1 whitespace-nowrap text-[22px] font-black leading-none">
      <button
        onClick={onToggle}
        aria-pressed={on}
        aria-label="OrbiTú"
        className="-m-2 p-2 [-webkit-tap-highlight-color:transparent] focus:outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-[#39ff14]/50"
      >
        {festive ? (
          <span aria-hidden>
            {"OrbiTú".split("").map((l, i) => (
              <span key={i} className="nav-letter">
                {l}
              </span>
            ))}
          </span>
        ) : (
          <span key={flick} className={on ? `neon-on${sputter ? " neon-sputter" : ""}` : "neon-off"}>
            OrbiTú
          </span>
        )}
      </button>{" "}
      <span className="text-base font-normal text-muted">Villas</span>
    </p>
  );
}

/** Posición (%), tamaño (px) y retraso (s) de cada estrella: fijas para que siempre sea el mismo cielo. */
const STARS: Array<[number, number, number, number]> = [
  [8, 12, 3, 0.2], [22, 6, 2, 0.9], [37, 17, 2.5, 0.5], [55, 9, 2, 1.3], [71, 14, 3, 0.1], [88, 7, 2, 0.7],
  [93, 26, 2.5, 1.1], [14, 31, 2, 1.5], [64, 29, 2, 0.4], [44, 38, 1.5, 1.8], [80, 44, 2.5, 0.8], [5, 52, 2, 1.2],
  [29, 61, 1.5, 0.6], [91, 63, 2, 1.6], [60, 71, 2, 1.0], [18, 82, 2.5, 0.3], [76, 88, 2, 1.4], [47, 93, 1.5, 0.9],
];

/** Estrellas que se prenden al fondo con el neón (solo en el inicio). */
export function NeonStars({ on }: { on: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {STARS.map(([x, y, size, delay], i) => (
        <span
          key={i}
          className={`neon-star ${on ? "neon-star-on" : ""}`}
          style={
            {
              left: `${x}%`,
              top: `${y}%`,
              width: size + 1,
              height: size + 1,
              animationDelay: on ? `${delay}s, ${delay + 0.7 + (i % 5) * 0.6}s` : undefined,
              // Ritmos distintos (2.4 a 6 s) para que nunca titilen todas juntas.
              "--tw": `${2.4 + ((i * 7) % 13) * 0.3}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
