/** Casillas de formas de pago (panel del creador y modo comercio). */
import { PAYMENTS, type Payment } from "@/lib/payments";

export function PaymentsPicker({ value, onChange }: { value: Payment[]; onChange: (v: Payment[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Formas de pago">
      {PAYMENTS.map((p) => {
        const on = value.includes(p.id);
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])}
            className={`min-h-11 rounded-full border px-4 text-sm ${on ? "border-confianza bg-confianza/15 font-bold text-confianza" : "border-white/15 text-ink/80"}`}
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );
}
