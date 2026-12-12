import { useEffect, useId, useRef, useState } from "react";

/**
 * Sello de OrbiTú (easter egg en «Quién hizo esto»).
 * Se adelanta a la crítica: la plataforma se hizo con IA, la comunidad la hacen personas.
 * Al tocarlo gira el anillo, el sello crece un momento para que se lea y en el
 * centro aparece un saludo de vecino; luego regresa a su tamaño.
 */

const VERDE = "#50e3c2";
const ROSA = "#e38fc1";

/** Saludos de buena vibra, como si te los dijera un vecino. Máx. 3 líneas cortas. */
const SALUDOS: string[][] = [
  ["Que tengas", "excelente", "día"],
  ["Hoy te pasa", "algo", "mágico"],
  ["Eres", "espectacular"],
  ["¡Qué gusto", "verte!"],
  ["Que te vaya", "bonito"],
  ["Hoy es", "tu día"],
  ["Brillas más", "que el", "neón"],
  ["Te mando", "un abrazo"],
  ["Algo bueno", "viene en", "camino"],
  ["Hoy todo", "te sale"],
  ["Qué bueno", "que estás", "aquí"],
  ["Échale,", "tú puedes"],
  ["Te lo", "mereces", "todo"],
  ["Sonríe,", "que te", "queda bien"],
  ["¡Qué milagro,", "vecino!"],
  ["Pásala", "chido"],
  ["Ánimo, que", "hoy se", "arma"],
  ["Está chido", "que andes", "por aquí"],
  ["Hoy amaneció", "bonito", "Villas"],
  ["Ponte", "trucha:", "hoy ganas"],
  ["Ándale,", "que sí", "se puede"],
  ["Nomás", "puras cosas", "buenas"],
  ["Hoy te va", "a ir de", "lujo"],
  ["Qué padre", "que seas", "de Villas"],
  ["Échate un", "cafecito,", "te lo ganaste"],
  ["Cuídate", "mucho,", "vecino"],
  ["Ahí la", "llevas"],
  ["Con todo,", "como siempre"],
  ["Qué onda,", "¿todo", "bien?"],
];

function saludoPorHora(): string[] {
  const h = new Date().getHours();
  if (h < 12) return ["Buen día,", "vecino"];
  if (h < 19) return ["Buenas tardes,", "vecino"];
  return ["Buenas", "noches,", "vecino"];
}

export function SelloOrbitu({ size = 128 }: { size?: number }) {
  const pathId = useId();
  const [giro, setGiro] = useState(0);
  const [saludo, setSaludo] = useState<string[] | null>(null);
  const primero = useRef(true);
  const ultimo = useRef(-1);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const tocar = () => {
    setGiro((g) => g + 360);
    let lineas: string[];
    if (primero.current) {
      primero.current = false;
      lineas = saludoPorHora();
    } else {
      let i: number;
      do i = Math.floor(Math.random() * SALUDOS.length);
      while (i === ultimo.current);
      ultimo.current = i;
      lineas = SALUDOS[i];
    }
    setSaludo(lineas);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaludo(null), 3500);
  };

  // El saludo se ajusta al centro: entre más larga la línea, más chica la letra.
  const largo = saludo ? Math.max(...saludo.map((l) => l.length)) : 0;
  const fs = saludo ? Math.min(12.5, 64 / (largo * 0.56)) : 12;
  const alto = fs * 1.15;
  const y0 = saludo ? 70 - ((saludo.length - 1) * alto) / 2 + fs * 0.35 : 70;

  return (
    <button
      type="button"
      onClick={tocar}
      className={`sello-orbitu relative mx-auto block rounded-full ${saludo ? "sello-grande" : ""}`}
      aria-label="Plataforma hecha con IA, comunidad hecha por personas. Tócalo."
    >
      <svg viewBox="0 0 140 140" width={size} height={size} aria-hidden>
        <defs>
          <path id={pathId} d="M70,70 m-50,0 a50,50 0 1,1 100,0 a50,50 0 1,1 -100,0" />
        </defs>
        <circle cx="70" cy="70" r="62" fill="none" stroke={VERDE} strokeWidth="1.5" />
        <g className="sello-anillo" style={{ transform: `rotate(${giro}deg)` }}>
          <text fontSize="8.8" letterSpacing="0.6" fill={VERDE} textLength="306" lengthAdjust="spacing">
            <textPath href={`#${pathId}`}>plataforma hecha con IA · comunidad hecha por personas ·</textPath>
          </text>
        </g>
        <circle cx="70" cy="70" r="37" fill="none" stroke={VERDE} strokeWidth="1" strokeDasharray="2 3" />
        <g className="sello-fade" style={{ opacity: saludo ? 0 : 1 }}>
          <ellipse cx="70" cy="70" rx="24" ry="9" fill="none" stroke={VERDE} strokeWidth="1" transform="rotate(-20 70 70)" />
          <circle cx="70" cy="70" r="6.5" fill={ROSA} />
          <circle cx="91" cy="62.5" r="2.8" fill={VERDE} />
        </g>
        <text
          className="sello-fade sello-saludo"
          x="70"
          textAnchor="middle"
          fontSize={fs}
          fontWeight="900"
          letterSpacing="-0.2"
          style={{ opacity: saludo ? 1 : 0 }}
        >
          {saludo?.map((l, k) => (
            <tspan key={k} x="70" y={y0 + k * alto} fill={k === saludo.length - 1 ? VERDE : "#ffffff"}>
              {l}
            </tspan>
          ))}
        </text>
      </svg>
      <span className="sr-only" aria-live="polite">
        {saludo?.join(" ")}
      </span>
    </button>
  );
}
