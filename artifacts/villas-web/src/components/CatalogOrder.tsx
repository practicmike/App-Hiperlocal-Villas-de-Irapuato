/**
 * El vecino arma su pedido y se abre WhatsApp con el mensaje escrito.
 * No hay carrito ni pago en la app: el negocio confirma por WhatsApp como siempre.
 *
 * Si el negocio vende por paquete (Pack 6 botellas), primero se elige el paquete
 * y luego se llenan sus lugares; no deja escoger más de lo que cabe.
 * Mientras se arma, abajo va el resumen: qué llevas, envío, depósito y total.
 */
import { useMemo, useRef, useState } from "react";
import { useGetPlaceCatalog, useRecordContact, type CatalogItem, type OrderRules, type PlaceDetail } from "@workspace/api-client-react";
import { ArrowLeft, Check, ChevronUp, MessageCircle, Minus, Plus, X } from "lucide-react";
import { whatsappLink } from "@/lib/constellations";
import { store } from "@/lib/storage";
import { bySection } from "@/components/CatalogEditor";
import { PAYMENTS, paymentsText } from "@/lib/payments";
import { emptyOrder, money, orderMessage, pieces, shortSummary, splitCatalog, summarize, type OrderState } from "@/lib/order";

const ADDRESS_KEY = "orbitu_direccion";
const NO_RULES: OrderRules = { delivery: { mode: "sin_definir", fee: null, freeFrom: null }, deposit: null };

const input = "w-full rounded-xl border border-white/15 bg-space-2 px-3 py-2.5 text-sm outline-none focus:border-confianza";

function Stepper({ n, onMinus, onPlus, canPlus, label }: { n: number; onMinus: () => void; onPlus: () => void; canPlus: boolean; label: string }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      {n > 0 && (
        <>
          <button type="button" onClick={onMinus} className="rounded-full border border-white/20 p-2" aria-label={`Quitar ${label}`}>
            <Minus size={16} />
          </button>
          <span className="w-6 text-center font-black">{n}</span>
        </>
      )}
      <button
        type="button"
        onClick={onPlus}
        disabled={!canPlus}
        className="rounded-full bg-[#E6C882] p-2 text-space disabled:bg-white/10 disabled:text-muted"
        aria-label={`Agregar ${label}`}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

function Row({ item, children, dim, noPrice }: { item: CatalogItem; children?: React.ReactNode; dim?: boolean; noPrice?: string }) {
  return (
    <li className={`flex items-center gap-3 rounded-2xl bg-space-2/70 px-3 py-2.5 ${item.available && !dim ? "" : "opacity-50"}`}>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold leading-tight">{item.name}</p>
        {item.description && <p className="text-xs text-muted">{item.description}</p>}
        {!item.available && <p className="text-sm text-ink/80">Hoy no hay</p>}
        {item.available && item.packSize != null && (
          <p className="text-sm text-ink/80">
            {money(item.price ?? 0)} · {item.packSize} piezas
          </p>
        )}
        {item.available && item.packSize == null && item.price != null && <p className="text-sm text-ink/80">{money(item.price)}</p>}
        {item.available && item.packSize == null && item.price == null && noPrice && <p className="text-sm text-ink/80">{noPrice}</p>}
      </div>
      {children}
    </li>
  );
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
  const [order, setOrder] = useState<OrderState>(emptyOrder);
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState(() => store.get(ADDRESS_KEY) ?? "");
  const [note, setNote] = useState("");
  const [pay, setPay] = useState<string | null>(place.payments.length === 1 ? place.payments[0]! : null);
  const addressRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);

  const items = data?.items ?? [];
  const rules = data?.rules ?? NO_RULES;
  const split = useMemo(() => splitCatalog(items), [items]);
  const sum = useMemo(() => summarize(items, rules, order), [items, rules, order]);
  const who = place.contactName || "el negocio";
  const can = !closed;

  const activePack = order.packs.find((p) => p.key === active) ?? null;
  const activeSize = activePack ? items.find((i) => i.id === activePack.itemId)?.packSize ?? 0 : 0;
  const activeFilled = activePack ? Object.values(activePack.picks).reduce((s, n) => s + n, 0) : 0;
  const activeName = activePack ? items.find((i) => i.id === activePack.itemId)?.name ?? "" : "";

  const addPack = (itemId: string) => {
    const key = `p${nextKey.current++}`;
    setOrder((o) => ({ ...o, packs: [...o.packs, { key, itemId, picks: {} }] }));
    setActive(key);
  };
  const removePack = (key: string) => {
    const packs = order.packs.filter((p) => p.key !== key);
    setOrder({ ...order, packs });
    if (active === key) setActive(packs.at(-1)?.key ?? null);
  };
  const pick = (optionId: string, d: number) => {
    if (!activePack) return;
    setOrder((o) => ({
      ...o,
      packs: o.packs.map((p) => {
        if (p.key !== activePack.key) return p;
        const filled = Object.values(p.picks).reduce((s, n) => s + n, 0);
        if (d > 0 && filled >= activeSize) return p; // Ya está lleno: no cabe más.
        return { ...p, picks: { ...p.picks, [optionId]: Math.max(0, (p.picks[optionId] ?? 0) + d) } };
      }),
    }));
  };
  const bump = (id: string, d: number) =>
    setOrder((o) => ({ ...o, extras: { ...o.extras, [id]: Math.max(0, Math.min(99, (o.extras[id] ?? 0) + d)) } }));

  const hasPacks = split.packs.length > 0;
  const buttonText = sum.missing > 0
    ? `Te ${sum.missing === 1 ? "falta 1" : `faltan ${sum.missing}`} para completar tu${order.packs.length > 1 ? "s packs" : " pack"}`
    : `Pedir por WhatsApp${sum.total > 0 ? ` · ${money(sum.total)}` : ""}`;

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
      ) : hasPacks ? (
        <>
          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">1 · Elige tu pack</p>
            <ul className="space-y-1.5">
              {split.packs.map((i) => (
                <Row key={i.id} item={i}>
                  {i.available && can && (
                    <button type="button" onClick={() => addPack(i.id)} className="flex shrink-0 items-center gap-1 rounded-full bg-[#E6C882] px-3 py-2 text-sm font-black text-space">
                      <Plus size={15} /> {order.packs.some((p) => p.itemId === i.id) ? "Otro" : "Lo quiero"}
                    </button>
                  )}
                </Row>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">2 · Escoge qué lleva</p>
            {order.packs.length > 1 && (
              <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Tus packs">
                {sum.packs.map((p) => (
                  <span
                    key={p.key}
                    className={`flex items-center rounded-full border text-sm ${p.key === active ? "border-confianza bg-confianza/15 font-bold text-confianza" : "border-white/15 text-ink/80"}`}
                  >
                    <button type="button" onClick={() => setActive(p.key)} className="flex items-center gap-1 py-1.5 pl-3">
                      {p.filled >= p.size && <Check size={14} />} {p.name}
                    </button>
                    <button type="button" onClick={() => removePack(p.key)} className="px-2 py-1.5" aria-label={`Quitar ${p.name}`}>
                      <X size={14} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {activePack ? (
              <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                <p className={activeFilled >= activeSize ? "font-bold text-confianza" : "text-ink/80"}>
                  {activeFilled >= activeSize
                    ? `Tu ${activeName} está completo`
                    : `${activeName}: te ${activeSize - activeFilled === 1 ? "falta 1" : `faltan ${activeSize - activeFilled}`}`}
                </p>
                {order.packs.length === 1 && (
                  <button type="button" onClick={() => removePack(activePack.key)} className="shrink-0 text-xs text-muted underline">
                    Quitar pack
                  </button>
                )}
              </div>
            ) : (
              <p className="mb-2 text-sm text-muted">Primero elige tu pack.</p>
            )}
            <ul className="space-y-1.5">
              {split.options.map((i) => (
                <Row key={i.id} item={i} dim={!activePack}>
                  {i.available && can && activePack && (
                    <Stepper
                      n={activePack.picks[i.id] ?? 0}
                      label={i.name}
                      canPlus={activeFilled < activeSize}
                      onMinus={() => pick(i.id, -1)}
                      onPlus={() => pick(i.id, 1)}
                    />
                  )}
                </Row>
              ))}
            </ul>
          </div>

          {split.extras.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">También hay</p>
              <ul className="space-y-1.5">
                {split.extras.map((i) => (
                  <Row key={i.id} item={i}>
                    {i.available && can && (
                      <Stepper n={order.extras[i.id] ?? 0} label={i.name} canPlus onMinus={() => bump(i.id, -1)} onPlus={() => bump(i.id, 1)} />
                    )}
                  </Row>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        bySection(items).map(([section, list]) => (
          <div key={section}>
            {section && <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">{section}</p>}
            <ul className="space-y-1.5">
              {list.map((i) => (
                <Row key={i.id} item={i} noPrice={`Precio: te lo confirma ${who}`}>
                  {i.available && can && (
                    <Stepper n={order.extras[i.id] ?? 0} label={i.name} canPlus onMinus={() => bump(i.id, -1)} onPlus={() => bump(i.id, 1)} />
                  )}
                </Row>
              ))}
            </ul>
          </div>
        ))
      )}

      {sum.count > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">{hasPacks ? "3 · Entrega" : "Entrega"}</p>
          <input
            ref={addressRef}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="¿A dónde te lo llevan? Calle y número"
            maxLength={120}
            className={input}
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Nota (opcional): llevo cambio de $500, toca el timbre"
            maxLength={140}
            className={input}
          />
          {rules.deposit && (
            <label className="flex items-start gap-3 rounded-xl border border-white/15 px-3 py-2.5 text-sm">
              <input
                type="checkbox"
                checked={order.firstOrder}
                onChange={(e) => setOrder((o) => ({ ...o, firstOrder: e.target.checked }))}
                className="mt-0.5 h-5 w-5 accent-[#50e3c2]"
              />
              <span>
                Es mi primer pedido
                <span className="block text-xs text-muted">
                  Se cobra un depósito de {money(rules.deposit.amount)} por {rules.deposit.unit}. Después solo devuelves tus envases.
                </span>
              </span>
            </label>
          )}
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
        </div>
      )}

      {sum.count > 0 && (
        <div className="sticky bottom-0 -mx-5 border-t border-white/10 bg-panel px-5 pb-3 pt-2">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="flex w-full items-center gap-2 py-1.5 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold uppercase tracking-wide text-[#E6C882]">Tu pedido</span>
              {!open && <span className="block truncate text-sm text-ink/80">{shortSummary(sum)}</span>}
            </span>
            <ChevronUp size={18} className={`shrink-0 text-muted transition-transform ${open ? "" : "rotate-180"}`} />
          </button>
          {open && (
            <div className="mb-2 max-h-[34vh] space-y-1 overflow-y-auto text-sm">
              {sum.packs.map((p) => (
                <div key={p.key}>
                  <p className="flex justify-between font-bold">
                    <span>{p.name}</span>
                    <span>{money(p.price)}</span>
                  </p>
                  {p.picks.map((k) => (
                    <p key={k.name} className="pl-3 text-ink/80">
                      {k.qty} {k.name}
                    </p>
                  ))}
                  {p.filled < p.size && (
                    <p className="pl-3 text-[#E6C882]">
                      {p.size - p.filled === 1 ? "Falta 1" : `Faltan ${p.size - p.filled}`}
                    </p>
                  )}
                </div>
              ))}
              {sum.extras.map((e) => (
                <p key={e.name} className="flex justify-between">
                  <span>
                    {e.qty} {e.name}
                  </span>
                  <span className="text-ink/80">{e.price != null ? money(e.price * e.qty) : `te lo confirma ${who}`}</span>
                </p>
              ))}
              {sum.delivery && (
                <p className="flex justify-between">
                  <span>Envío</span>
                  <span className="text-ink/80">
                    {sum.delivery.amount == null ? `te lo confirma ${who}` : sum.delivery.amount === 0 ? "Gratis" : money(sum.delivery.amount)}
                  </span>
                </p>
              )}
              {sum.delivery?.freeHint && <p className="text-xs text-confianza">{sum.delivery.freeHint}</p>}
              {sum.deposit && (
                <p className="flex justify-between">
                  <span>Depósito · {pieces(sum.deposit.pieces, sum.deposit.unit)}</span>
                  <span className="text-ink/80">{money(sum.deposit.amount)}</span>
                </p>
              )}
              <p className="flex justify-between border-t border-white/10 pt-1 font-black">
                <span>Total</span>
                <span>{money(sum.total)}</span>
              </p>
              {sum.pending.length > 0 && (
                <p className="text-xs text-muted">
                  Falta sumar {sum.pending.join(" y ")}: te lo confirma {who} por WhatsApp.
                </p>
              )}
            </div>
          )}
          {sum.ready && can ? (
            <a
              href={whatsappLink(place.whatsapp, orderMessage(place.contactName, sum, address, note, pay))}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                // Sin dirección no se sabe a dónde llevarlo: primero eso.
                if (!address.trim()) {
                  e.preventDefault();
                  addressRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                  addressRef.current?.focus();
                  return;
                }
                store.set(ADDRESS_KEY, address.trim());
                contact.mutate({ id: place.id, data: { searchId } });
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] py-3.5 text-base font-black text-[#0b3d1f] active:scale-[0.98]"
            >
              <MessageCircle size={20} /> {buttonText}
            </a>
          ) : (
            <p className="flex w-full items-center justify-center rounded-2xl bg-white/10 py-3.5 text-center text-sm font-bold text-ink/80">
              {closed ? "Ahorita no recibe pedidos" : buttonText}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
