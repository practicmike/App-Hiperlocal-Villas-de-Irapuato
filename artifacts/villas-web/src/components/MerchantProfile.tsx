/**
 * «Tu información»: lo que el negocio mantiene al día desde su link.
 * Descripción, horario, regalo, a domicilio y WhatsApp. Nombre y categoría los cuida el creador.
 */
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useMerchantGetProfile,
  useMerchantUpdateProfile,
  getMerchantGetProfileQueryKey,
  getGetMerchantMeQueryKey,
  type MerchantProfile as Profile,
} from "@workspace/api-client-react";
import { ChevronDown, Pencil } from "lucide-react";
import { HoursEditor } from "@/components/HoursEditor";
import { PaymentsPicker } from "@/components/PaymentsPicker";
import type { Payment } from "@/lib/payments";
import { RefineButton } from "@/components/RefineButton";
import { errorMessage } from "@/pages/AccessPages";

/** Para qué sirve la descripción: no es un trámite, es lo que hace el match. */
export const DESCRIBE_PURPOSE =
  "Cuéntalo con tus palabras: qué haces, qué te hace distinto y para quién es. Entre mejor describas tu negocio, mejores matches consigues cuando un vecino busca algo como lo tuyo.";

const input = "w-full rounded-xl border border-white/15 bg-space-2 px-3 py-2.5 text-base outline-none focus:border-confianza";

export function MerchantProfile({
  creatorName,
  aiEnabled,
  placeName,
  kind,
}: {
  creatorName: string;
  aiEnabled: boolean;
  placeName: string;
  kind: "comercio" | "oficio";
}) {
  const qc = useQueryClient();
  const { data } = useMerchantGetProfile({ query: { queryKey: getMerchantGetProfileQueryKey() } });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Profile | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (data && !f) setF(data);
  }, [data, f]);
  const save = useMerchantUpdateProfile({
    mutation: {
      onSuccess: (p) => {
        setF(p);
        setSaved(true);
        qc.setQueryData(getMerchantGetProfileQueryKey(), p);
        void qc.invalidateQueries({ queryKey: getGetMerchantMeQueryKey() });
      },
    },
  });
  if (!f) return null;
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => {
    setSaved(false);
    setF({ ...f, [k]: v });
  };
  const dirty = JSON.stringify(f) !== JSON.stringify(data);

  return (
    <div className="rounded-3xl border border-white/10 bg-panel p-4">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
        <span className="flex items-center gap-2 font-black">
          <Pencil size={17} className="text-[#c38cf3]" /> Tu información
        </span>
        <ChevronDown size={18} className={`text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {!open && <p className="mt-1 text-xs text-muted">Tu descripción, horario, regalo, formas de pago y WhatsApp. Cámbialos cuando quieras.</p>}
      {open && (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ data: { ...f, description: f.description.trim() } });
          }}
        >
          <div>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">Cómo es tu negocio</span>
              <span className="mb-2 block text-xs text-ink/70">{DESCRIBE_PURPOSE}</span>
              <textarea rows={6} maxLength={1500} value={f.description} onChange={(e) => set("description", e.target.value)} className={input} />
            </label>
            {/* Fuera del <label>: en algunos celulares el toque se iba al texto y no al botón. */}
            <div className="mt-2">
              <RefineButton
                text={f.description}
                kind="lugar"
                aiEnabled={aiEnabled}
                onChange={(t) => set("description", t)}
                placeContext={{ name: placeName, kind, delivers: f.delivers }}
              />
            </div>
          </div>
          <div>
            <span className="mb-1 block text-xs font-bold text-muted">Horario</span>
            <HoursEditor value={f.hours} onChange={(h) => set("hours", h)} />
            <p className="mt-1 text-xs text-muted">Fuera de horario nadie te escribe ni te pide desde OrbiTú.</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-muted">Regalo de bienvenida (opcional)</span>
            <input value={f.welcomeOffer ?? ""} maxLength={80} placeholder="10% en tu primera compra" onChange={(e) => set("welcomeOffer", e.target.value || null)} className={input} />
            <span className="mt-1 block text-xs text-muted">Con regalo, otros negocios de Villas te mandan vecinos con pase.</span>
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[#50e3c2]" checked={f.delivers} onChange={(e) => set("delivers", e.target.checked)} />
            Llevo a domicilio dentro de Villas
          </label>
          <div>
            <span className="mb-1 block text-xs font-bold text-muted">¿Cómo te pagan?</span>
            <PaymentsPicker value={f.payments as Payment[]} onChange={(v) => set("payments", v)} />
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-muted">WhatsApp del negocio</span>
            <input value={f.whatsapp} inputMode="tel" maxLength={20} onChange={(e) => set("whatsapp", e.target.value)} className={input} />
          </label>
          <p className="text-xs text-muted">El nombre y la categoría los ajusta {creatorName.split(" ")[0]}. Si quieres cambiarlos, escríbele.</p>
          {save.isError && <p className="text-sm text-alert">{errorMessage(save.error, "No se pudo guardar.")}</p>}
          <button disabled={!dirty || save.isPending} className="w-full rounded-2xl bg-confianza py-3 font-black text-space disabled:opacity-40">
            {save.isPending ? "Guardando…" : saved && !dirty ? "Guardado" : "Guardar"}
          </button>
        </form>
      )}
    </div>
  );
}
