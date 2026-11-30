/**
 * Horario por día (domingo a sábado). Lo usan el panel del creador y el modo comercio.
 */
import { useState } from "react";
import type { PlaceInput } from "@workspace/api-client-react";

const DAYS_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/** Horario por día (lunes primero). Con él la tarjeta dice "Abierto · cierra 13:00". */
export function HoursEditor({ value, onChange }: { value: PlaceInput["hours"]; onChange: (h: PlaceInput["hours"]) => void }) {
  const week = value ?? [null, null, null, null, null, null, null];
  const setDay = (d: number, v: { open: string; close: string } | null) => {
    const next = [...week];
    next[d] = v;
    onChange(next.some(Boolean) ? next : null);
  };
  const copyMonday = () => {
    const mon = week[1];
    if (!mon) return;
    onChange(week.map((d, i) => (i >= 1 && i <= 5 ? { ...mon } : d)));
  };
  // Ancho flexible: en celulares con reloj de 12 h el campo muestra "6:00 p.m." completo.
  const time = "time-field min-w-0 flex-1 rounded-lg border border-white/15 bg-space-2 px-1.5 py-1.5 text-sm";
  return (
    <div className="rounded-2xl border border-white/10 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-muted">Horario (opcional)</span>
        {week[1] && (
          <button type="button" onClick={copyMonday} className="text-xs font-bold text-primary">
            Copiar lunes a toda la semana
          </button>
        )}
      </div>
      <ul className="space-y-1.5">
        {DAYS_ORDER.map((d) => {
          const h = week[d];
          return (
            <li key={d} className="flex items-center gap-2 text-sm">
              <label className="flex w-16 shrink-0 items-center gap-1.5">
                <input
                  type="checkbox"
                  className="accent-[#7d80d9]"
                  checked={!!h}
                  onChange={(e) => setDay(d, e.target.checked ? { open: "09:00", close: "18:00" } : null)}
                />
                {DAY_NAMES[d]}
              </label>
              {h ? (
                <>
                  <input type="time" className={time} value={h.open} onChange={(e) => setDay(d, { ...h, open: e.target.value })} />
                  <span className="text-muted">a</span>
                  <input type="time" className={time} value={h.close === "24:00" ? "00:00" : h.close} onChange={(e) => setDay(d, { ...h, close: e.target.value })} />
                </>
              ) : (
                <span className="text-xs text-muted">Cerrado</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-muted">Si cierra después de medianoche, pon la hora de cierre del día siguiente (ej. 19:00 a 02:00).</p>
    </div>
  );
}

