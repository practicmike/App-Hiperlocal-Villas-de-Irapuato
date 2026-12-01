/**
 * El vecino arma su pedido: marca cantidades y se abre WhatsApp con el mensaje escrito.
 * No hay carrito ni pago en la app: el negocio confirma por WhatsApp como siempre.
 */
import { useMemo, useState } from "react";
import { useGetPlaceCatalog, useRecordContact, type PlaceDetail } from "@workspace/api-client-react";
import { ArrowLeft, MessageCircle, Minus, Plus } from "lucide-react";
import { whatsappLink } from "@/lib/constellations";
import { store } from "@/lib/storage";
import { bySection, money } from "@/components/CatalogEditor";
import { PAYMENTS, paymentsText } from "@/lib/payments";

const ADDRESS_KEY = "orbitu_direccion";

export function orderMessage(
  place: Pick<PlaceDetail, "contactName">,
  lines: Array<{ name: string; price: number | null; qty: number }>,
  address: string,
  note: string,
  pay: string | null = null,
) {
  const items = lines.map((l) => `${l.qty}× ${l.name}${l.price != null ? ` (${money(l.price * l.qty)})` : ""}`);
  const total = lines.reduce((s, l) => s + (l.price ?? 0) * l.qty, 0);
  const unpriced = lines.some((l) => l.price == null);
  return [
    `Hola${place.contactName ? ` ${place.contactName}` : ""}, te escribo de OrbiTú Villas. Quiero:`,
    ...items,
    total > 0 ? `Total aprox.: ${money(total)}${unpriced ? " más lo que no tiene precio" : ""}` : "",
    address.trim() ? `Para: ${address.trim()}` : "",
    pay ? `Pago con: ${pay}` : "",
    note.trim() ? `Nota: ${note.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function CatalogOrder({
  place,
  searchId,
  closed,
  onBack,
}: {
  place: PlaceDetail;
  searchId: string | null;
  /** "Cerrado · abre hoy 19:00": se ve el catálogo pero no se puede pedir. */
  closed: string | null;
  onBack: () => void;
}) {
  const { data, isLoading } = useGetPlaceCatalog(place.id);
  const contact = useRecordContact();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [address, setAddress] = useState(() => store.get(ADDRESS_KEY) ?? "");
  const [note, setNote] = useState("");
  const [pay, setPay] = useState<string | null>(place.payments.length === 1 ? place.payments[0]! : null);

  const items = data?.items ?? [];
  const lines = useMemo(
    () => items.filter((i) => (qty[i.id] ?? 0) > 0).map((i) => ({ name: i.name, price: i.price, qty: qty[i.id]! })),
    [items, qty],
  );
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + (l.price ?? 0) * l.qty, 0);
  const bump = (id: string, d: number) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(99, (q[id] ?? 0) + d)) }));

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center gap-2 pr-8">
        <button type="button" onClick={onBack} className="-ml-2 rounded-full p-2 text-muted" aria-label="Regresar">
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-[#E6C882]">Catálogo</p>
          <h2 className="truncate text-xl font-black">{place.name}</h2>
        </div>
      </div>
      {closed && <p className="rounded-2xl bg-alert/10 p-3 text-sm font-bold text-alert">{closed}. Ahorita no recibe pedidos.</p>}

      {isLoading ? (
        <div className="h-40 animate-pulse" />
      ) : (
        bySection(items).map(([section, list]) => (
          <div key={section}>
            {section && <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">{section}</p>}
            <ul className="space-y-1.5">
              {list.map((i) => {
                const n = qty[i.id] ?? 0;
                return (
                  <li key={i.id} className={`flex items-center gap-3 rounded-2xl bg-space-2/70 px-3 py-2.5 ${i.available ? "" : "opacity-50"}`}>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold leading-tight">{i.name}</p>
                      {i.description && <p className="text-xs text-muted">{i.description}</p>}
                      <p className="text-sm text-ink/80">{i.available ? (i.price != null ? money(i.price) : "Pregunta el precio") : "Hoy no hay"}</p>
                    </div>
                    {i.available && !closed && (
                      <div className="flex shrink-0 items-center gap-1">
                        {n > 0 && (
                          <>
                            <button type="button" onClick={() => bump(i.id, -1)} className="rounded-full border border-white/20 p-2" aria-label={`Quitar ${i.name}`}>
                              <Minus size={16} />
                            </button>
                            <span className="w-6 text-center font-black">{n}</span>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => bump(i.id, 1)}
                          className="rounded-full bg-[#E6C882] p-2 text-space"
                          aria-label={`Agregar ${i.name}`}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}

      {count > 0 && (
        <div className="sticky bottom-0 -mx-5 space-y-2 border-t border-white/10 bg-panel px-5 pb-3 pt-3">
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="¿A dónde te lo llevan? Calle y número"
            maxLength={120}
            className="w-full rounded-xl border border-white/15 bg-space-2 px-3 py-2.5 text-sm outline-none focus:border-confianza"
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Nota (opcional): llevo cambio de $500, toca el timbre"
            maxLength={140}
            className="w-full rounded-xl border border-white/15 bg-space-2 px-3 py-2.5 text-sm outline-none focus:border-confianza"
          />
          {place.payments.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Cómo vas a pagar">
              {PAYMENTS.filter((p) => place.payments.includes(p.id)).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={pay === p.id}
                  onClick={() => setPay(pay === p.id ? null : p.id)}
                  className={`min-h-10 rounded-full border px-3 text-sm ${pay === p.id ? "border-confianza bg-confianza/15 font-bold text-confianza" : "border-white/15 text-ink/80"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
          {place.payments.length === 1 && <p className="text-xs text-muted">{paymentsText(place.payments)}.</p>}
          <a
            href={whatsappLink(place.whatsapp, orderMessage(place, lines, address, note, pay))}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              store.set(ADDRESS_KEY, address.trim());
              contact.mutate({ id: place.id, data: { searchId } });
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] py-3.5 text-base font-black text-[#0b3d1f] active:scale-[0.98]"
          >
            <MessageCircle size={20} /> Pedir por WhatsApp{total > 0 ? ` · ${money(total)}` : ""}
          </a>
        </div>
      )}
    </div>
  );
}
