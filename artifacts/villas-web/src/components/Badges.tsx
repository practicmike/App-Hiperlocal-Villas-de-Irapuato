/**
 * Sellos: se ganan con visitas y pases reales, no se compran. Tocar uno dice cómo se ganó.
 */
import { useState } from "react";
import type { Badge } from "@workspace/api-client-react";

export function BadgeRow({ badges, className = "" }: { badges: Badge[]; className?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!badges.length) return null;
  const shown = badges.find((b) => b.id === open);
  return (
    <div className={className}>
      <div className="flex flex-wrap gap-1.5">
        {badges.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setOpen(open === b.id ? null : b.id)}
            aria-pressed={open === b.id}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border border-white/15 bg-space-2/70 px-2.5 text-xs font-bold"
          >
            <span aria-hidden>{b.emoji}</span> {b.label}
          </button>
        ))}
      </div>
      {shown && <p className="mt-1.5 text-xs text-muted">{shown.why} No se compra: se gana.</p>}
    </div>
  );
}
