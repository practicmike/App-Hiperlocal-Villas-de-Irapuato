/**
 * Catálogo del negocio, desde su link. Dos formas de cargarlo:
 * foto del menú (la IA lo lee y el negocio revisa) o a mano.
 * Después lo mantiene él: "Hoy no hay", precios, productos nuevos.
 */
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useMerchantGetCatalog,
  getMerchantGetCatalogQueryKey,
  merchantAddCatalogItems,
  merchantUpdateCatalogItem,
  merchantDeleteCatalogItem,
  type CatalogItem,
  type CatalogItemInput,
} from "@workspace/api-client-react";
import { BookOpen, Camera, Pencil, Plus, Trash2, X } from "lucide-react";
import { shrinkPhoto, uploadPhoto } from "@/lib/photo";

export const money = (n: number) => `$${n.toLocaleString("es-MX")}`;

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
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  if (!data?.enabled) return null;
  const refresh = () => qc.invalidateQueries({ queryKey: getMerchantGetCatalogQueryKey() });
  const sections = [...new Set(data.items.map((i) => i.section).filter(Boolean))];

  const scan = async (f: File) => {
    setBusy(true);
    setErr(null);
    setMode("scan");
    try {
      const r = await uploadPhoto<{ items: CatalogItemInput[] }>("/api/merchant/catalog/scan", await shrinkPhoto(f));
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
              <p className="mb-2 text-sm font-bold">Revisa lo que leí y corrige lo que haga falta.</p>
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
                      <input
                        value={d.price ?? ""}
                        inputMode="numeric"
                        placeholder="$"
                        onChange={(e) => {
                          const n = e.target.value.replace(/\D/g, "");
                          setDrafts(drafts.map((x, k) => (k === i ? { ...x, price: n ? Number(n) : null } : x)));
                        }}
                        className={`${input} w-20`}
                        aria-label="Precio"
                      />
                      <button
                        type="button"
                        onClick={() => setDrafts(drafts.filter((_, k) => k !== i))}
                        className="px-1 text-muted"
                        aria-label="Quitar"
                      >
                        <X size={18} />
                      </button>
                    </div>
                    {(d.section || d.description) && (
                      <p className="mt-1 px-1 text-xs text-muted">
                        {[d.section, d.description].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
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
        </>
      )}
      {err && <p className="mt-2 text-sm text-alert">{err}</p>}
    </div>
  );
}

function ItemList({ items, sections, onChange }: { items: CatalogItem[]; sections: string[]; onChange: () => Promise<unknown> }) {
  const [editing, setEditing] = useState<string | null>(null);
  const save = async (i: CatalogItem, patch: Partial<CatalogItemInput>) => {
    await merchantUpdateCatalogItem(i.id, {
      section: i.section,
      name: i.name,
      description: i.description,
      price: i.price,
      available: i.available,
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
                    <span className="text-xs text-muted">{i.price != null ? money(i.price) : "Sin precio"}</span>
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

function ItemForm({
  initial,
  sections,
  onSave,
  onCancel,
  onDelete,
}: {
  initial?: CatalogItem;
  sections: string[];
  onSave: (item: CatalogItemInput) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [price, setPrice] = useState(initial?.price != null ? String(initial.price) : "");
  const [section, setSection] = useState(initial?.section ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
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
  return (
    <form
      className="space-y-2 rounded-2xl bg-space-2/70 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        void run(() =>
          onSave({
            name: name.trim(),
            price: price ? Number(price) : null,
            section: section.trim(),
            description: description.trim(),
          }),
        );
      }}
    >
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Producto" maxLength={80} className={`${input} flex-1`} autoFocus />
        <input
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))}
          placeholder="$"
          inputMode="numeric"
          className={`${input} w-20`}
          aria-label="Precio"
        />
      </div>
      <input
        value={section}
        onChange={(e) => setSection(e.target.value)}
        placeholder="Sección (Tortas, Bebidas…)"
        list="catalog-sections"
        maxLength={60}
        className={input}
      />
      <datalist id="catalog-sections">
        {sections.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Detalle (opcional): tamaño, ingredientes"
        maxLength={200}
        className={input}
      />
      <div className="flex items-center gap-2">
        <button disabled={busy || !name.trim()} className="flex-1 rounded-xl bg-confianza py-2.5 text-sm font-black text-space disabled:opacity-50">
          {busy ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" onClick={onCancel} className="px-3 text-sm text-muted">
          Cancelar
        </button>
        {onDelete && (
          <button type="button" onClick={() => void run(onDelete)} className="p-2 text-alert" aria-label="Borrar">
            <Trash2 size={16} />
          </button>
        )}
      </div>
      {err && <p className="text-sm text-alert">{err}</p>}
    </form>
  );
}
