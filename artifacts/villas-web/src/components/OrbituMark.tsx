/**
 * El logo de OrbiTú (C · Órbita): el vecino al centro y el barrio girando alrededor.
 * Única fuente del dibujo dentro de la app; los íconos (public/brand/logo-c.svg,
 * favicon, PNG) usan la misma geometría. Dibuja en coordenadas 0–512 sin fondo.
 */
import { useId } from "react";

export function OrbituMarkShapes() {
  const g = useId();
  return (
    <>
      <defs>
        <radialGradient id={g} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#6eb5ff" stopOpacity=".6" />
          <stop offset="1" stopColor="#6eb5ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="256" cy="256" rx="176" ry="104" transform="rotate(-24 256 256)" fill="none" stroke="#a6abd6" strokeOpacity=".5" strokeWidth="7" />
      <circle cx="256" cy="256" r="96" fill={`url(#${g})`} />
      <circle cx="256" cy="256" r="52" fill="#6eb5ff" />
      <circle cx="256" cy="256" r="18" fill="#fff" opacity=".85" />
      <circle cx="98" cy="300" r="26" fill="#E6C882" />
      <circle cx="404" cy="168" r="26" fill="#e38fc1" />
      <circle cx="330" cy="356" r="20" fill="#50e3c2" />
      <circle cx="176" cy="150" r="20" fill="#7d80d9" />
    </>
  );
}
