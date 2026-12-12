/**
 * Tonadita del easter egg: el coro de «Jingle Bells» (James Lord Pierpont, 1857, dominio público),
 * tocada con campanitas sintetizadas (Web Audio, sin archivos ni librerías). Volumen bajo.
 * Solo suena porque el vecino tocó la estrella (los navegadores no dejan sonar sin un toque).
 */
const NOTE: Record<string, number> = { C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, C6: 1046.5 };

// [nota, duración en tiempos]; un tiempo = 0.24 s (≈ 8 s en total).
const MELODY: Array<[string, number]> = [
  ["E5", 1], ["E5", 1], ["E5", 2],
  ["E5", 1], ["E5", 1], ["E5", 2],
  ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5],
  ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
  ["G5", 1], ["G5", 1], ["F5", 1], ["D5", 1], ["C5", 4],
];
const BEAT = 0.24;

type Ctx = AudioContext;
let ctx: Ctx | null = null;
let master: GainNode | null = null;

/** Una campanita: fundamental + armónico brillante, con caída rápida. */
function bell(c: Ctx, out: AudioNode, freq: number, at: number, len: number) {
  for (const [mult, vol] of [[1, 0.5], [2.76, 0.12], [5.4, 0.05]] as const) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.35, len * 1.3));
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + Math.max(0.4, len * 1.4));
  }
}

export function tocarTonada() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    callarTonada();
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
    let t = ctx.currentTime + 0.35;
    for (const [n, beats] of MELODY) {
      bell(ctx, master, NOTE[n]!, t, beats * BEAT);
      t += beats * BEAT;
    }
    // Cascabeles al final, como remate.
    bell(ctx, master, NOTE.C6!, t, 0.3);
  } catch {
    // Sin audio (navegador viejo o bloqueado): el easter egg sigue igual, solo sin música.
  }
}

/** Corta la música (si lo apagan antes o se termina el momento). */
export function callarTonada() {
  const c = ctx;
  ctx = null;
  if (!c) return;
  try {
    master?.gain.setTargetAtTime(0.0001, c.currentTime, 0.08);
    setTimeout(() => void c.close().catch(() => {}), 400);
  } catch {
    void c.close().catch(() => {});
  }
}
