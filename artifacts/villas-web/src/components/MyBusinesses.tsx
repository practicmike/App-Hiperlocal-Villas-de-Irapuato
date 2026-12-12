/**
 * Tu negocio desde tu cuenta:
 * - El vecino con negocio entra directo a su modo comercio (y vuelve a su cuenta con un toque).
 * - El vecino sin negocio ve la invitación a sumar lo que hace.
 * - Mike puede entrar a cualquiera para dar soporte.
 */
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListMyBusinesses,
  getListMyBusinessesQueryKey,
  useOpenMyBusiness,
  useRequestMyBusiness,
  getGetMerchantMeQueryKey,
  useGetCreator,
  getGetCreatorQueryKey,
  type MyBusiness,
} from "@workspace/api-client-react";
import { Check, ChevronRight, Home, Plus, Search, Store, X } from "lucide-react";
import { errorMessage } from "@/pages/AccessPages";
import { RefineButton } from "@/components/RefineButton";

export function useMyBusinesses(enabled = true) {
  return useListMyBusinesses({ query: { queryKey: getListMyBusinessesQueryKey(), enabled, retry: false, staleTime: 60_000 } });
}

/** Abre el modo comercio de uno de sus negocios en este teléfono y lo lleva ahí. */
export function useEnterBusiness() {
  const qc = useQueryClient();
  return useOpenMyBusiness({
    mutation: {
      onSuccess: async () => {
        qc.removeQueries({ queryKey: getGetMerchantMeQueryKey() });
        // Carga completa: limpia lo del negocio anterior y quita ?elegir de la barra.
        window.location.assign(`${import.meta.env.BASE_URL}comercio`);
      },
    },
  });
}

function BusinessButton({ b, enter }: { b: MyBusiness; enter: ReturnType<typeof useEnterBusiness> }) {
  const busy = enter.isPending && enter.variables?.id === b.id;
  return (
    <button
      type="button"
      disabled={enter.isPending}
      onClick={() => enter.mutate({ id: b.id })}
      className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-confianza/50 bg-confianza/10 px-4 text-left disabled:opacity-60"
    >
      {b.isProperty ? <Home size={20} className="shrink-0 text-confianza" /> : <Store size={20} className="shrink-0 text-confianza" />}
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-confianza">{busy ? "Abriendo…" : `Entrar a ${b.name}`}</span>
        <span className="block text-xs text-muted">
          {b.active
            ? b.isProperty
              ? "Quién busca casa y cómo le queda la tuya."
              : "Escanea credenciales, publica tu novedad y cambia tu información."
            : "Mike lo está revisando. Ya puedes ir llenando tu información."}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted" />
    </button>
  );
}

/** En «Tu cuenta»: tus negocios o, si no tienes, la invitación a sumar lo que haces. */
export function MyBusinesses({ isAdmin = false }: { isAdmin?: boolean }) {
  const { data, isLoading } = useMyBusinesses();
  const enter = useEnterBusiness();
  if (isLoading || !data) return null;
  const mine = data.filter((b) => b.mine);
  return (
    <div className="mb-4 space-y-2">
      {mine.map((b) => (
        <BusinessButton key={b.id} b={b} enter={enter} />
      ))}
      {isAdmin && (
        <Link href="/comercio?elegir=1" className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-white/15 px-4 text-sm font-bold">
          <Search size={18} className="shrink-0 text-primary" /> Entrar a cualquier negocio (soporte)
        </Link>
      )}
      {mine.length === 0 && !isAdmin && <AddBusinessCard />}
      {enter.isError && <p className="text-sm text-alert">{errorMessage(enter.error, "No pude abrir tu negocio.")}</p>}
    </div>
  );
}

/** Invitación discreta: se abre en el formulario corto. */
export function AddBusinessCard({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  if (open) return <AddBusinessForm onClose={() => setOpen(false)} />;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className={`flex w-full items-center gap-3 rounded-2xl border border-dashed border-confianza/50 px-4 text-left ${compact ? "min-h-12" : "min-h-16"}`}
    >
      <Plus size={20} className="shrink-0 text-confianza" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-confianza">{compact ? "¿Tú lo haces? Súmalo a OrbiTú" : "¿Vendes, haces o enseñas algo?"}</span>
        {!compact && (
          <span className="block text-xs text-muted">Tu negocio, tu oficio o tu emprendimiento desde casa. Súmalo y los vecinos te encuentran.</span>
        )}
      </span>
    </button>
  );
}

const GIROS = ["Comida y bebidas", "Servicio u oficio", "Tienda", "Salud", "Belleza", "Mascotas", "Educación", "Arte"];
const WHERE: Array<[string, "dentro" | "servicio" | "fuera"]> = [
  ["En Villas", "dentro"],
  ["Voy a domicilio", "servicio"],
  ["Fuera de Villas", "fuera"],
];
const field = "w-full rounded-xl border border-white/15 bg-space-2 px-3 py-2.5 text-base outline-none focus:border-confianza";

/** Lo mínimo para empezar; lo demás lo llena desde su modo comercio. */
export function AddBusinessForm({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const creator = useGetCreator({ query: { queryKey: getGetCreatorQueryKey(), staleTime: Infinity } });
  const aiEnabled = !!creator.data?.aiEnabled;
  const enter = useEnterBusiness();
  const [f, setF] = useState({ business: "", giro: "", where: "dentro" as "dentro" | "servicio" | "fuera", story: "" });
  const send = useRequestMyBusiness({
    mutation: { onSuccess: () => void qc.invalidateQueries({ queryKey: getListMyBusinessesQueryKey() }) },
  });
  if (send.isSuccess) {
    return (
      <div className="rounded-2xl border border-confianza/40 bg-confianza/5 p-4 text-sm">
        <p className="mb-1 flex items-center gap-2 font-black">
          <Check size={18} className="text-confianza" /> Listo, {send.data.name} ya está con Mike
        </p>
        <p className="mb-3 text-muted">Lo revisa y lo publica. Mientras, entra y sube tus fotos, tu horario y tu regalo de bienvenida.</p>
        <button
          type="button"
          onClick={() => enter.mutate({ id: send.data.id })}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-confianza font-bold text-space"
        >
          <Store size={16} /> {enter.isPending ? "Abriendo…" : `Entrar a ${send.data.name}`}
        </button>
      </div>
    );
  }
  const ok = f.business.trim().length >= 2 && !!f.giro && f.story.trim().length >= 20;
  return (
    <form
      className="space-y-3 rounded-2xl border border-confianza/40 bg-panel p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) send.mutate({ data: { ...f, business: f.business.trim(), story: f.story.trim(), whatsapp: null } });
      }}
    >
      <div className="flex items-center justify-between">
        <p className="font-black">Suma lo que haces</p>
        <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted" aria-label="Cerrar">
          <X size={18} />
        </button>
      </div>
      <input className={field} placeholder="¿Cómo se llama? (Pays de la Abuela)" maxLength={80} value={f.business} onChange={(e) => setF({ ...f, business: e.target.value })} />
      <div className="flex flex-wrap gap-2">
        {GIROS.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={f.giro === g}
            onClick={() => setF({ ...f, giro: g })}
            className={`min-h-10 rounded-full border px-3 text-sm ${f.giro === g ? "border-confianza bg-confianza/15 font-bold text-confianza" : "border-white/15"}`}
          >
            {g}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {WHERE.map(([label, v]) => (
          <button
            key={v}
            type="button"
            aria-pressed={f.where === v}
            onClick={() => setF({ ...f, where: v })}
            className={`min-h-10 rounded-full border px-3 text-sm ${f.where === v ? "border-confianza bg-confianza/15 font-bold text-confianza" : "border-white/15"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div>
        <p className="mb-1 text-xs text-ink/70">
          Cuéntalo con tus palabras: qué haces, qué te hace distinto y para quién es. Entre mejor lo describas, mejores matches consigues.
        </p>
        <textarea rows={4} maxLength={1500} className={field} value={f.story} onChange={(e) => setF({ ...f, story: e.target.value })} />
        <div className="mt-2">
          <RefineButton
            text={f.story}
            kind="lugar"
            aiEnabled={aiEnabled}
            onChange={(t) => setF({ ...f, story: t })}
            placeContext={{ name: f.business.trim() || "Mi negocio", category: f.giro || null, kind: f.where === "servicio" ? "oficio" : "comercio", outsideVillas: f.where === "fuera" }}
          />
        </div>
      </div>
      {send.isError && <p className="text-sm text-alert">{errorMessage(send.error, "No se pudo enviar. Intenta otra vez.")}</p>}
      <button disabled={!ok || send.isPending} className="flex min-h-12 w-full items-center justify-center rounded-full bg-confianza font-black text-space disabled:opacity-40">
        {send.isPending ? "Enviando…" : "Mandárselo a Mike"}
      </button>
    </form>
  );
}

/** Lista para elegir negocio. Mike ve todos (con buscador); el vecino, los suyos. */
export function BusinessPicker() {
  const { data } = useMyBusinesses();
  const enter = useEnterBusiness();
  const [q, setQ] = useState("");
  const list = (data ?? []).filter((b) => `${b.name} ${b.category}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-2">
      {(data?.length ?? 0) > 6 && (
        <input className={field} placeholder="Buscar negocio" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {list.map((b) => (
        <BusinessButton key={b.id} b={b} enter={enter} />
      ))}
      {enter.isError && <p className="text-sm text-alert">{errorMessage(enter.error, "No pude abrir ese negocio.")}</p>}
    </div>
  );
}

/** Puerta a tu negocio en el inicio: la ve quien tiene uno (y Mike). */
export function BusinessDoor({ onMany, isAdmin = false }: { onMany: () => void; isAdmin?: boolean }) {
  const { data } = useMyBusinesses();
  const enter = useEnterBusiness();
  const [, navigate] = useLocation();
  const mine = (data ?? []).filter((b) => b.mine);
  if (!isAdmin && mine.length === 0) return null;
  const only = !isAdmin && mine.length === 1 ? mine[0]! : null;
  return (
    <button
      type="button"
      onClick={() => (only ? enter.mutate({ id: only.id }) : isAdmin ? navigate("/comercio") : onMany())}
      disabled={enter.isPending}
      aria-label={only ? `Entrar a ${only.name}` : "Modo comercio"}
      title={only ? `Entrar a ${only.name}` : "Modo comercio"}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-confianza/40 bg-panel/80 text-confianza disabled:opacity-60"
    >
      <Store size={18} />
    </button>
  );
}
