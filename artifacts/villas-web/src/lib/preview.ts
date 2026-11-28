/**
 * «Ver como visitante»: el creador navega OrbiTú como alguien sin cuenta.
 * La sesión del creador sigue intacta; cada petición lleva un encabezado y la API
 * la atiende como si no hubiera sesión. Dura mientras la pestaña esté abierta.
 */
import { setExtraHeaders } from "@workspace/api-client-react";

const KEY = "orbitu_vista_visitante";
/** Bienvenida aparte: en vista de visitante se ve como la vería alguien nuevo. */
export const PREVIEW_INTRO_KEY = "villas_intro_visitante";

export function previewOn(): boolean {
  try {
    return window.sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export const previewHeaders = (): Record<string, string> => (previewOn() ? { "x-orbitu-vista": "visitante" } : {});

setExtraHeaders(previewHeaders);

const base = () => import.meta.env.BASE_URL.replace(/\/$/, "");

export function startPreview() {
  try {
    window.sessionStorage.setItem(KEY, "1");
    window.localStorage.removeItem(PREVIEW_INTRO_KEY);
  } catch {
    // Sin almacenamiento no hay vista de visitante; no pasa nada.
  }
  window.location.href = `${base()}/`;
}

export function stopPreview() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // nada
  }
  window.location.href = `${base()}/panel`;
}
