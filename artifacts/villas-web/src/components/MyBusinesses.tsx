/**
 * «Tu negocio»: el vecino que también tiene negocio entra directo a su modo comercio
 * desde su cuenta, sin buscar el link que le mandaron.
 */
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListMyBusinesses,
  getListMyBusinessesQueryKey,
  useOpenMyBusiness,
  getGetMerchantMeQueryKey,
} from "@workspace/api-client-react";
import { ChevronRight, Home, Store } from "lucide-react";
import { errorMessage } from "@/pages/AccessPages";

export function useMyBusinesses(enabled = true) {
  return useListMyBusinesses({ query: { queryKey: getListMyBusinessesQueryKey(), enabled, retry: false, staleTime: 5 * 60_000 } });
}

/** Abre el modo comercio de uno de sus negocios en este teléfono y lo lleva ahí. */
export function useEnterBusiness() {
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  return useOpenMyBusiness({
    mutation: {
      onSuccess: async () => {
        await qc.invalidateQueries({ queryKey: getGetMerchantMeQueryKey() });
        navigate("/comercio");
      },
    },
  });
}

export function MyBusinesses() {
  const { data } = useMyBusinesses();
  const enter = useEnterBusiness();
  if (!data?.length) return null;
  return (
    <div className="mb-3 space-y-2">
      {data.map((b) => (
        <button
          key={b.id}
          type="button"
          disabled={enter.isPending}
          onClick={() => enter.mutate({ id: b.id })}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-confianza/50 bg-confianza/10 px-4 text-left disabled:opacity-60"
        >
          {b.isProperty ? <Home size={20} className="shrink-0 text-confianza" /> : <Store size={20} className="shrink-0 text-confianza" />}
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-confianza">
              {enter.isPending && enter.variables?.id === b.id ? "Abriendo…" : `Entrar a ${b.name}`}
            </span>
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
      ))}
      {enter.isError && <p className="text-sm text-alert">{errorMessage(enter.error, "No pude abrir tu negocio.")}</p>}
    </div>
  );
}

/** Puerta a tu negocio en el inicio: solo la ve quien tiene uno. Con varios, abre tu cuenta para elegir. */
export function BusinessDoor({ onMany }: { onMany: () => void }) {
  const { data } = useMyBusinesses();
  const enter = useEnterBusiness();
  if (!data?.length) return null;
  const only = data.length === 1 ? data[0]! : null;
  return (
    <button
      type="button"
      onClick={() => (only ? enter.mutate({ id: only.id }) : onMany())}
      disabled={enter.isPending}
      aria-label={only ? `Entrar a ${only.name}` : "Entrar a tu negocio"}
      title={only ? `Entrar a ${only.name}` : "Tu negocio"}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-confianza/40 bg-panel/80 text-confianza disabled:opacity-60"
    >
      <Store size={18} />
    </button>
  );
}
