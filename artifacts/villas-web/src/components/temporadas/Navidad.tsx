/**
 * Easter egg de Navidad (Guadalupe–Reyes: 12 dic – 6 ene, hora de CDMX).
 * Una estrella amarilla entre las del fondo; quien la toca «prende la Navidad» ~9 s.
 * Sin botón ni aviso: se descubre por curiosidad. Para probarlo fuera de temporada: ?navidad=1.
 *
 * Con tonadita (tonada.ts): «Jingle Bells» en campanitas, de dominio público.
 * Primer experimento de temporadas/skins: todo vive aquí, en navidad.css y en tonada.ts.
 * Para apagarlo: NAVIDAD_ACTIVA = false.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./navidad.css";
import { callarTonada, tocarTonada } from "./tonada";

export const NAVIDAD_ACTIVA = true;
const DURACION_MS = 9000;

/** Mes y día en Ciudad de México, sin importar la zona del teléfono. */
function hoyEnCdmx(now = new Date()): { m: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", month: "numeric", day: "numeric" }).formatToParts(now);
  return { m: Number(parts.find((p) => p.type === "month")?.value), d: Number(parts.find((p) => p.type === "day")?.value) };
}

/** Del Guadalupe al Reyes: 12 de diciembre al 6 de enero, ambos incluidos. */
export function esTemporadaNavidad(now = new Date()): boolean {
  const { m, d } = hoyEnCdmx(now);
  return (m === 12 && d >= 12) || (m === 1 && d <= 6);
}

export function navidadDisponible(): boolean {
  if (!NAVIDAD_ACTIVA) return false;
  const prueba = new URLSearchParams(window.location.search).get("navidad") === "1";
  return prueba || esTemporadaNavidad();
}

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Estado del momento: solo cambia cuando el vecino toca la estrella; se apaga solo a los 9 s. */
export function useNavidad() {
  const disponible = useMemo(navidadDisponible, []);
  const [on, setOn] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onRef = useRef(false);
  const toggle = useCallback(() => {
    clearTimeout(timer.current);
    // Prendido: tocarla otra vez lo apaga. Apagado: prende ~9 s y se apaga solo.
    const next = !onRef.current;
    onRef.current = next;
    setOn(next);
    if (next) {
      setVuelta((n) => n + 1);
      // Tonadita: arranca con el toque (los navegadores solo dejan sonar así).
      tocarTonada();
      timer.current = setTimeout(() => {
        onRef.current = false;
        setOn(false);
        callarTonada();
      }, DURACION_MS);
    } else {
      callarTonada();
    }
  }, []);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      callarTonada();
    },
    [],
  );
  return { disponible, on, vuelta, toggle };
}

/** La estrella amarilla: posición fija en el cielo, área táctil de 44×44. */
export function NavidadStar({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="nav-star-btn"
      style={{ right: "7%", top: "calc(env(safe-area-inset-top) + 128px)" }}
      onClick={onToggle}
      aria-label={on ? "Apagar la Navidad" : "Una estrella distinta"}
      aria-pressed={on}
    >
      <span className="nav-star" />
    </button>
  );
}

const BULB_COLORS = ["#ff4d5e", "#39ff88", "#ffd76a", "#6eb5ff", "#e38fc1"];

/** Foquitos colgando de un cable en curva (SVG que se estira al ancho de la pantalla). */
function Foquitos() {
  const n = 14;
  const bulbs = Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    const x = t * 400;
    // Sobre el cable: dos curvas cuadráticas (0→200 y 200→400) que bajan hasta y≈36.
    const u = (x % 200) / 200;
    const y = 10 + 104 * u * (1 - u);
    return { x, y, c: BULB_COLORS[i % BULB_COLORS.length]!, delay: ((i * 37) % 11) * 0.12 };
  });
  return (
    <svg className="nav-lights" viewBox="0 0 400 70" preserveAspectRatio="none" aria-hidden>
      <path d="M0 10 Q100 62 200 10 Q300 62 400 10" fill="none" stroke="#2a2f5a" strokeWidth="2" />
      {bulbs.map((b, i) => (
        <g key={i}>
          <line x1={b.x} y1={b.y - 6} x2={b.x} y2={b.y} stroke="#2a2f5a" strokeWidth="1.5" />
          <ellipse
            className="nav-bulb"
            cx={b.x}
            cy={b.y + 6}
            rx="4.2"
            ry="6.5"
            fill={b.c}
            style={{ animationDelay: `${b.delay}s`, filter: `drop-shadow(0 0 4px ${b.c})` }}
          />
        </g>
      ))}
    </svg>
  );
}

/** ~36 copos con tamaños, velocidades y derivas distintas (fijos por índice, siempre el mismo cielo). */
function Nieve() {
  const copos = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: (i * 29) % 100,
        size: 2 + ((i * 7) % 4),
        dur: 4.5 + ((i * 13) % 7) * 0.6,
        delay: -((i * 17) % 9) * 0.5,
        drift: ((i % 5) - 2) * 14,
      })),
    [],
  );
  return (
    <>
      {copos.map((c, i) => (
        <span
          key={i}
          className="nav-flake"
          style={
            {
              left: `${c.left}%`,
              width: c.size,
              height: c.size,
              animationDuration: `${c.dur}s`,
              animationDelay: `${c.delay}s`,
              "--drift": `${c.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </>
  );
}

/** Trineo con dos renos genéricos, en línea de neón. */
function Trineo() {
  const s = { fill: "none", stroke: "#39ff88", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const reno = (x: number) => (
    <g transform={`translate(${x} 0)`}>
      {/* cuerpo, cuello y cabeza */}
      <path {...s} d="M0 30 Q14 22 30 26 Q36 27 38 22 L44 16 Q47 14 49 17 L46 23 Q40 30 30 34 Q14 37 0 34 Z" />
      {/* patas en galope */}
      <path {...s} d="M6 34 L0 44 M12 35 L10 46 M26 34 L32 44 M32 33 L40 41" />
      {/* astas */}
      <path {...s} stroke="#ffd76a" d="M43 15 L40 6 M41 9 L36 6 M46 14 L49 5 M48 8 L53 6" />
    </g>
  );
  return (
    <div className="nav-sleigh-x">
      <div className="nav-sleigh-y nav-sleigh">
        <svg width="230" height="60" viewBox="0 0 230 60" aria-hidden>
          {/* trineo */}
          <path {...s} stroke="#ff4d5e" d="M4 30 L8 44 Q10 48 16 48 L62 48 Q68 48 70 42 L72 30 M2 52 Q30 56 70 52 Q78 51 80 46" />
          <path {...s} stroke="#ffd76a" d="M14 30 L14 22 L30 22 L32 30" />
          {/* riendas */}
          <path {...s} stroke="#ffd76a" strokeWidth={1.2} d="M72 34 Q100 30 118 30 M72 36 Q130 34 172 30" />
          {reno(110)}
          {reno(166)}
        </svg>
      </div>
    </div>
  );
}

/** La capa de la fiesta. Encima de todo, sin bloquear nada (pointer-events: none). */
export function NavidadOverlay({ vuelta }: { vuelta: number }) {
  const calma = reducedMotion();
  return (
    <div key={vuelta} className="nav-layer" aria-hidden={false}>
      <Foquitos />
      {!calma && <Nieve />}
      {!calma && <Trineo />}
      <div className="nav-msg" role="status">
        <p className="text-base font-black text-ink">Felices fiestas, vecino</p>
        <p className="mt-0.5 text-sm text-ink/80">Del Guadalupe al Reyes, aquí andamos. — Mike</p>
      </div>
    </div>
  );
}
