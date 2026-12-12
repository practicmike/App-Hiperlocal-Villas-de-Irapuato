/**
 * Catálogo del negocio, desde su link. Dos formas de cargarlo:
 * foto del menú (la IA lo lee y el negocio revisa) o a mano.
 * Después lo mantiene él: "Hoy no hay", precios, productos nuevos.
 * También define cómo vende: paquetes (Pack 6 botellas), envío y depósito por envase.
 */
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useMerchantGetCatalog,
  getMerchantGetCatalogQueryKey,
  merchantAddCatalogItems,
  merchantUpdateCatalogItem,
  merchantDeleteCatalogItem,
  merchantSetOrderRules,
  merchantClearCatalog,
  type CatalogItem,
  type CatalogItemInput,
  type Deposit,
  type OrderRules,
} from "@workspace/api-client-react";
import { BookOpen, Camera, Pencil, Plus, Trash2, Truck, X } from "lucide-react";
import { shrinkPhoto, uploadPhoto } from "@/lib/photo";

import { money } from "@/lib/order";
export { money };

const errText = (e: unknown, fallback: string) =>
  (e as { data?: { message?: string } }).data?.message ?? ((e as Error).message || fallback);

/** Productos agrupados por sección, respetando el orden en que se cargaron. */
export function bySection<T extends { section: string }>(items: T[]): Array<[string, T[]]> {
  const groups = new Map<string, T[]>();
  for (const i of items) {
    const list = groups.get(i.section) ?? [];
    list.push(i);
    groups.set(i.section, list);
  }
  return [...groups.entries()];
}

const input = "w-full rounded-xl border border-white/15 bg-space-2 px-3 py-2.5 text-sm outline-none focus:border-confianza";

export function CatalogEditor() {
  const qc = useQueryClient();
  const { data } = useMerchantGetCatalog({ query: { queryKey: getMerchantGetCatalogQueryKey() } });
  const [mode, setMode] = useState<"list" | "add" | "scan">("list");
  const [drafts, setDrafts] = useState<CatalogItemInput[] | null>(null);
  const [foundDeposit, setFoundDeposit] = useState<Deposit | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  if (!data?.enabled) return null;
  const refresh = () => qc.invalidateQueries({ queryKey: getMerchantGetCatalogQueryKey() });
  const sections = [...new Set(data.items.map((i) => i.section).filter(Boolean))];
  const hasPacks = data.items.some((i) => i.packSize != null);

  const scan = async (f: File) => {
    setBusy(true);
    setErr(null);
    setMode("scan");
    try {
      const r = await uploadPhoto<{ items: CatalogItemInput[]; deposit: Deposit | null }>("/api/merchant/catalog/scan", await shrinkPhoto(f));
      setFoundDeposit(r.deposit && !data.rules.deposit ? r.deposit : null);
      if (r.items.length === 0) {
        setErr("No encontré productos en esa foto. Prueba con otra más de cerca o agrégalos a mano.");
        setDrafts(null);
      } else setDrafts(r.items);
    } catch (e) {
      setErr(errText(e, "No pude leer la foto."));
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  };

  const publishDrafts = async () => {
    if (!drafts) return;
    setBusy(true);
    setErr(null);
    try {
      await merchantAddCatalogItems({ items: drafts.filter((d) => d.name.trim()) });
      if (foundDeposit) await merchantSetOrderRules({ ...data.rules, deposit: foundDeposit });
      setFoundDeposit(null);
      setDrafts(null);
      setMode("list");
      await refresh();
    } catch (e) {
      setErr(errText(e, "No se pudo guardar."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl border border-[#E6C882]/40 bg-panel p-4">
      <p className="flex items-center gap-2 font-black">
        <BookOpen size={18} className="text-[#E6C882]" /> Tu catálogo
      </p>
      <p className="mb-3 text-xs text-muted">Los vecinos eligen qué quieren y te llega el pedido por WhatsApp.</p>

      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void scan(f);
        }}
      />

      {mode === "scan" ? (
        <div>
          {busy && !drafts && <p className="py-6 text-center text-sm text-muted">Leyendo tu menú…</p>}
          {drafts && (
            <>
              <p className="mb-1 text-sm font-bold">Revisa lo que leí y corrige lo que haga falta.</p>
              <p className="mb-2 flex px-2 text-xs font-bold text-muted">
                <span className="flex-1">Nombre</span>
                <span className="w-24 pr-7">Precio</span>
              </p>
              <ul className="space-y-2">
                {drafts.map((d, i) => (
                  <li key={i} className="rounded-2xl bg-space-2/70 p-2">
                    <div className="flex gap-2">
                      <input
                        value={d.name}
                        onChange={(e) => setDrafts(drafts.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))}
                        className={`${input} flex-1`}
                        aria-label="Producto"
                      />
                      <span className="flex w-24 shrink-0 items-center rounded-xl border border-white/15 bg-space-2 px-2 focus-within:border-confianza">
                        <span className="text-muted">$</span>
                        <input
                          value={d.price ?? ""}
                          inputMode="numeric"
                          placeholder="—"
                          onChange={(e) => {
                            const n = e.target.value.replace(/\D/g, "");
                            setDrafts(drafts.map((x, k) => (k === i ? { ...x, price: n ? Number(n) : null } : x)));
                          }}
                          className="w-full bg-transparent py-2.5 pl-1 text-sm outline-none"
                          aria-label="Precio"
                        />
                      </span>
                      <button
                        type="button"
                        onClick={() => setDrafts(drafts.filter((_, k) => k !== i))}
                        className="px-1 text-muted"
                        aria-label="Quitar"
                      >
                        <X size={18} />
                      </button>
                    </div>
                    {(d.section || d.description || d.packSize || drafts.some((x) => x.packSize)) && (
                      <p className="mt-1 px-1 text-xs text-muted">
                        {[
                          d.packSize ? `Paquete de ${d.packSize} piezas` : drafts.some((x) => x.packSize) && d.price == null ? "Va dentro del paquete" : "",
                          d.section,
                          d.description,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              {foundDeposit && (
                <div className="mt-2 flex items-center gap-2 rounded-2xl bg-space-2/70 p-3 text-sm">
                  <span className="flex-1">
                    Depósito de {money(foundDeposit.amount)} por {foundDeposit.unit}
                    <span className="block text-xs text-muted">Se cobra solo en el primer pedido.</span>
                  </span>
                  <button type="button" onClick={() => setFoundDeposit(null)} className="px-1 text-muted" aria-label="No cobrar depósito">
                    <X size={18} />
                  </button>
                </div>
              )}
              {drafts.some((d) => d.packSize) && (
                <p className="mt-2 text-xs text-muted">
                  Vendes por paquete: el vecino primero elige su paquete y luego escoge qué lleva entre tus productos sin precio.
                </p>
              )}
              <button
                type="button"
                disabled={busy || drafts.length === 0}
                onClick={() => void publishDrafts()}
                className="mt-3 w-full rounded-2xl bg-confianza py-3 font-black text-space disabled:opacity-50"
              >
                {busy ? "Guardando…" : `Publicar ${drafts.length} ${drafts.length === 1 ? "producto" : "productos"}`}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setMode("list");
              setDrafts(null);
              setFoundDeposit(null);
              setErr(null);
            }}
            className="mt-2 w-full py-2 text-sm text-muted"
          >
            Cancelar
          </button>
        </div>
      ) : mode === "add" ? (
        <ItemForm
          sections={sections}
          hasPacks={hasPacks}
          onCancel={() => setMode("list")}
          onSave={async (item) => {
            await merchantAddCatalogItems({ items: [item] });
            await refresh();
            setMode("list");
          }}
        />
      ) : (
        <>
          {data.items.length > 0 && <ItemList items={data.items} sections={sections} onChange={refresh} />}
          {data.items.length > 0 && <RulesForm rules={data.rules} onSaved={refresh} />}
          <div className="mt-3 grid grid-cols-2 gap-2">
            {data.aiEnabled && (
              <button
                type="button"
                onClick={() => file.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/20 py-3 text-sm font-bold"
              >
                <Camera size={16} /> Foto de tu menú
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode("add")}
              className={`flex items-center justify-center gap-1.5 rounded-2xl border border-white/20 py-3 text-sm font-bold ${data.aiEnabled ? "" : "col-span-2"}`}
            >
              <Plus size={16} /> Agregar a mano
            </button>
          </div>
          {data.items.length > 0 && <ClearAll count={data.items.length} onCleared={refresh} />}
        </>
      )}
      {err && <p className="mt-2 text-sm text-alert">{err}</p>}
    </div>
  );
}

function ItemList({ items, sections, onChange }: { items: CatalogItem[]; sections: string[]; onChange: () => Promise<unknown> }) {
  const [editing, setEditing] = useState<string | null>(null);
  const sellsPacks = items.some((i) => i.packSize != null);
  const save = async (i: CatalogItem, patch: Partial<CatalogItemInput>) => {
    await merchantUpdateCatalogItem(i.id, {
      section: i.section,
      name: i.name,
      description: i.description,
      price: i.price,
      available: i.available,
      packSize: i.packSize,
      ...patch,
    });
    await onChange();
  };
  return (
    <div className="space-y-3">
      {bySection(items).map(([section, list]) => (
        <div key={section}>
          {section && <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{section}</p>}
          <ul className="space-y-1.5">
            {list.map((i) =>
              editing === i.id ? (
                <li key={i.id}>
                  <ItemForm
                    initial={i}
                    sections={sections}
                    hasPacks={sellsPacks}
                    onCancel={() => setEditing(null)}
                    onSave={async (patch) => {
                      await save(i, patch);
                      setEditing(null);
                    }}
                    onDelete={async () => {
                      await merchantDeleteCatalogItem(i.id);
                      await onChange();
                      setEditing(null);
                    }}
                  />
                </li>
              ) : (
                <li key={i.id} className="flex items-center gap-2 rounded-2xl bg-space-2/70 px-3 py-2">
                  <button type="button" onClick={() => setEditing(i.id)} className="min-w-0 flex-1 text-left">
                    <span className={`block truncate text-sm font-bold ${i.available ? "" : "text-muted line-through"}`}>{i.name}</span>
                    <span className="text-xs text-muted">
                      {i.price != null ? money(i.price) : sellsPacks ? "Va dentro del paquete" : "Sin precio"}
                      {i.packSize != null && ` · paquete de ${i.packSize}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void save(i, { available: !i.available })}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold ${
                      i.available ? "border-white/20 text-ink" : "border-alert bg-alert/15 text-alert"
                    }`}
                  >
                    {i.available ? "Hay" : "Hoy no hay"}
                  </button>
                  <button type="button" onClick={() => setEditing(i.id)} className="shrink-0 p-1 text-muted" aria-label="Editar">
                    <Pencil size={15} />
                  </button>
                </li>
              ),
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}

type Kind = "producto" | "paquete" | "opcion";

const label = "mb-1 block text-xs font-bold text-muted";

/** Botones de una sola opción (chips). */
function Chips<T extends string>({ value, options, onChange, aria }: { value: T; options: Array<{ id: T; label: string }>; onChange: (v: T) => void; aria: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={aria}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-9 rounded-full border px-3 text-sm ${value === o.id ? "border-confianza bg-confianza/15 font-bold text-confianza" : "border-white/15 text-ink/80"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Agregar o editar un producto. Cada campo con su etiqueta fija (no solo el texto
 * gris, que desaparece al escribir) y «¿Qué es?» decide qué campos se piden.
 */
function ItemForm({
  initial,
  sections,
  hasPacks,
  onSave,
  onCancel,
  onDelete,
}: {
  initial?: CatalogItem;
  sections: string[];
  /** Si el catálogo ya tiene paquetes, aparece «Va dentro de un paquete». */
  hasPacks: boolean;
  onSave: (item: CatalogItemInput) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
}) {
  const startKind: Kind = initial?.packSize != null ? "paquete" : hasPacks && initial && initial.price == null ? "opcion" : "producto";
  const [kind, setKind] = useState<Kind>(startKind);
  const [name, setName] = useState(initial?.name ?? "");
  const [price, setPrice] = useState(initial?.price != null ? String(initial.price) : "");
  const [pack, setPack] = useState(initial?.packSize != null ? String(initial.packSize) : "");
  const [section, setSection] = useState(initial?.section ?? "");
  const [newSection, setNewSection] = useState(sections.length === 0);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [available, setAvailable] = useState(initial?.available ?? true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(errText(e, "No se pudo guardar."));
      setBusy(false);
    }
  };
  const kinds: Array<{ id: Kind; label: string }> = [
    { id: "producto", label: "Producto" },
    { id: "paquete", label: "Paquete" },
    ...(hasPacks || kind === "opcion" ? [{ id: "opcion" as const, label: "Va dentro de un paquete" }] : []),
  ];
  const digits = (v: string, n: number) => v.replace(/\D/g, "").slice(0, n);

  return (
    <form
      className="space-y-3 rounded-2xl bg-space-2/70 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return setErr("Escribe el nombre.");
        const size = kind === "paquete" ? Number(pack) : null;
        if (kind === "paquete" && (!price || !size || size < 2)) return setErr("Un paquete necesita su precio y cuántas piezas trae (2 o más).");
        void run(() =>
          onSave({
            name: name.trim(),
            price: kind === "opcion" || !price ? null : Number(price),
            section: section.trim(),
            description: description.trim(),
            packSize: size,
            available,
          }),
        );
      }}
    >
      <label className="block">
        <span className={label}>Nombre</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Pack 6 botellas, Torta de pierna…" maxLength={80} className={input} autoFocus={!initial} />
      </label>

      <div>
        <span className={label}>¿Qué es?</span>
        <Chips<Kind> value={kind} options={kinds} onChange={setKind} aria="Qué es" />
        {kind === "opcion" && <p className="mt-1 text-xs text-muted">El vecino lo escoge para llenar su paquete. No lleva precio.</p>}
      </div>

      {kind !== "opcion" && (
        <div className="flex gap-3">
          <label className="block w-32">
            <span className={label}>Precio</span>
            <span className="flex items-center rounded-xl border border-white/15 bg-space-2 px-3 focus-within:border-confianza">
              <span className="text-muted">$</span>
              <input
                value={price}
                onChange={(e) => setPrice(digits(e.target.value, 6))}
                inputMode="numeric"
                placeholder="0"
                className="w-full bg-transparent py-2.5 pl-1 text-sm outline-none"
              />
            </span>
          </label>
          {kind === "paquete" && (
            <label className="block w-28">
              <span className={label}>Piezas que trae</span>
              <input value={pack} onChange={(e) => setPack(digits(e.target.value, 3))} inputMode="numeric" placeholder="6" className={input} />
            </label>
          )}
        </div>
      )}
      {kind === "producto" && !price && <p className="-mt-2 text-xs text-muted">Sin precio: el vecino ve que se lo confirmas por WhatsApp.</p>}

      <div>
        <span className={label}>Sección del menú</span>
        <div className="flex flex-wrap gap-1.5">
          {sections.map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={!newSection && section === x}
              onClick={() => {
                setNewSection(false);
                setSection(section === x ? "" : x);
              }}
              className={`min-h-9 rounded-full border px-3 text-sm ${!newSection && section === x ? "border-confianza bg-confianza/15 font-bold text-confianza" : "border-white/15 text-ink/80"}`}
            >
              {x}
            </button>
          ))}
          {sections.length > 0 && (
            <button
              type="button"
              aria-pressed={newSection}
              onClick={() => {
                setNewSection(true);
                setSection("");
              }}
              className={`min-h-9 rounded-full border border-dashed px-3 text-sm ${newSection ? "border-confianza text-confianza" : "border-white/25 text-muted"}`}
            >
              + Nueva
            </button>
          )}
        </div>
        {newSection && (
          <input
            value={section}
            onChange={(e) => setSection(e.target.value)}
            placeholder="Tortas, Bebidas, Noche…"
            maxLength={60}
            className={`${input} mt-1.5`}
            aria-label="Nombre de la sección"
          />
        )}
      </div>

      <label className="block">
        <span className={label}>Descripción (opcional)</span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Tamaño, ingredientes, sabor" maxLength={200} className={input} />
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} className="h-5 w-5 accent-[#50e3c2]" />
        Hay hoy
      </label>

      {confirmDelete ? (
        <div className="flex items-center gap-2 rounded-xl bg-alert/10 p-2 text-sm">
          <span className="flex-1">¿Borrar «{name || initial?.name}»?</span>
          <button type="button" disabled={busy} onClick={() => onDelete && void run(onDelete)} className="rounded-lg bg-alert px-3 py-1.5 font-black text-space">
            Sí, borrar
          </button>
          <button type="button" onClick={() => setConfirmDelete(false)} className="px-2 text-muted">
            No
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button disabled={busy || !name.trim()} className="flex-1 rounded-xl bg-confianza py-2.5 text-sm font-black text-space disabled:opacity-50">
            {busy ? "Guardando…" : "Guardar"}
          </button>
          <button type="button" onClick={onCancel} className="px-3 text-sm text-muted">
            Cancelar
          </button>
          {onDelete && (
            <button type="button" onClick={() => setConfirmDelete(true)} className="flex items-center gap-1 p-2 text-sm text-alert">
              <Trash2 size={16} /> Borrar
            </button>
          )}
        </div>
      )}
      {err && <p className="text-sm text-alert">{err}</p>}
    </form>
  );
}

/** Envío a domicilio y depósito por envase. */
function RulesForm({ rules, onSaved }: { rules: OrderRules; onSaved: () => Promise<unknown> }) {
  const [mode, setMode] = useState(rules.delivery.mode);
  const [fee, setFee] = useState(rules.delivery.fee != null ? String(rules.delivery.fee) : "");
  const [freeFrom, setFreeFrom] = useState(rules.delivery.freeFrom != null ? String(rules.delivery.freeFrom) : "");
  const [hasDeposit, setHasDeposit] = useState(rules.deposit != null);
  const [amount, setAmount] = useState(rules.deposit ? String(rules.deposit.amount) : "");
  const [unit, setUnit] = useState(rules.deposit?.unit ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 6);
  const MODES = [
    { id: "gratis", label: "Gratis" },
    { id: "fijo", label: "Costo fijo" },
    { id: "confirma", label: "Lo confirmo yo" },
  ] as const;

  const save = async () => {
    if (mode === "fijo" && !fee) return setMsg("Escribe cuánto cobras de envío.");
    if (hasDeposit && (!Number(amount) || !unit.trim())) return setMsg("Escribe el depósito y por qué envase (botella, frasco…).");
    setBusy(true);
    setMsg(null);
    try {
      await merchantSetOrderRules({
        delivery: { mode, fee: mode === "fijo" ? Number(fee) : null, freeFrom: mode === "fijo" && freeFrom ? Number(freeFrom) : null },
        deposit: hasDeposit ? { amount: Number(amount), unit: unit.trim().toLowerCase() } : null,
      });
      await onSaved();
      setMsg("Listo, guardado.");
    } catch (e) {
      setMsg(errText(e, "No se pudo guardar."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
      <p className="flex items-center gap-2 text-sm font-black">
        <Truck size={16} className="text-[#E6C882]" /> Envío a domicilio
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Costo de envío">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={mode === m.id}
            onClick={() => setMode(m.id)}
            className={`min-h-10 rounded-full border px-3 text-sm ${mode === m.id ? "border-confianza bg-confianza/15 font-bold text-confianza" : "border-white/15 text-ink/80"}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      {mode === "fijo" && (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-muted">
            Cobras de envío
            <input value={fee} onChange={(e) => setFee(digits(e.target.value))} inputMode="numeric" placeholder="$30" className={`${input} mt-1`} />
          </label>
          <label className="text-xs text-muted">
            Gratis desde (opcional)
            <input value={freeFrom} onChange={(e) => setFreeFrom(digits(e.target.value))} inputMode="numeric" placeholder="$500" className={`${input} mt-1`} />
          </label>
        </div>
      )}
      {mode === "confirma" && <p className="text-xs text-muted">El vecino ve que el envío se lo confirmas por WhatsApp.</p>}
      <label className="flex items-center gap-2 pt-1 text-sm">
        <input type="checkbox" checked={hasDeposit} onChange={(e) => setHasDeposit(e.target.checked)} className="h-5 w-5 accent-[#50e3c2]" />
        <span className="flex-1">Cobro depósito por envase retornable</span>
      </label>
      {hasDeposit && (
        <div className="flex items-center gap-2 text-sm">
          <div className="w-24 shrink-0">
            <input value={amount} onChange={(e) => setAmount(digits(e.target.value))} inputMode="numeric" placeholder="$25" className={input} aria-label="Depósito" />
          </div>
          <span>por</span>
          <div className="min-w-0 flex-1">
            <input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={30} placeholder="botella" className={input} aria-label="Envase" />
          </div>
        </div>
      )}
      {hasDeposit && <p className="text-xs text-muted">Solo se cobra cuando el vecino marca que es su primer pedido.</p>}
      <button type="button" disabled={busy} onClick={() => void save()} className="w-full rounded-xl bg-confianza py-2.5 text-sm font-black text-space disabled:opacity-50">
        {busy ? "Guardando…" : "Guardar envío y depósito"}
      </button>
      {msg && <p className="text-sm text-muted">{msg}</p>}
    </div>
  );
}

/** Borrar todo para volver a cargar el catálogo. Pide confirmación; envío y depósito se quedan. */
function ClearAll({ count, onCleared }: { count: number; onCleared: () => Promise<unknown> }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!ask)
    return (
      <button type="button" onClick={() => setAsk(true)} className="mt-4 w-full py-1 text-center text-xs text-alert/80 underline">
        Borrar todo y volver a cargar
      </button>
    );
  return (
    <div className="mt-4 space-y-2 rounded-2xl border border-alert/40 bg-alert/10 p-3 text-sm">
      <p>
        Se {count === 1 ? "borra tu producto" : `borran tus ${count} productos`}. Tu envío y tu depósito se quedan como están. ¿Seguro?
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              await merchantClearCatalog();
              await onCleared();
              setAsk(false);
            } catch (e) {
              setErr(errText(e, "No se pudo borrar."));
            } finally {
              setBusy(false);
            }
          }}
          className="flex-1 rounded-xl bg-alert py-2.5 font-black text-space disabled:opacity-50"
        >
          {busy ? "Borrando…" : "Sí, borrar todo"}
        </button>
        <button type="button" onClick={() => setAsk(false)} className="px-4 text-muted">
          No
        </button>
      </div>
      {err && <p className="text-alert">{err}</p>}
    </div>
  );
}
