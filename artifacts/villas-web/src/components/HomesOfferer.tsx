/**
 * Quien ofrece casa (vecino o broker aprobado) abre el link de modo comercio de su casa
 * y ve aquí quién quiere vivir en Villas: búsquedas sin nombres ni teléfonos.
 * Ofrece sus casas (las que Mike subió con su WhatsApp); la otra persona decide si comparte su contacto.
 */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useMerchantGetHomes,
  getMerchantGetHomesQueryKey,
  useMerchantOfferHome,
  type DemandWish,
  type OffererHome,
  type OffererOffer,
  type Creator,
} from "@workspace/api-client-react";
import { Check, Home, MessageCircle } from "lucide-react";
import { errorMessage } from "@/pages/AccessPages";
import { InstallPrompt } from "@/components/InstallPrompt";
import { money, waLink } from "@/lib/vivir";

export function HomesOfferer({ placeName, creator }: { placeName: string; creator: Creator | null }) {
  const { data, isLoading, isError, error } = useMerchantGetHomes({
    query: { queryKey: getMerchantGetHomesQueryKey(), refetchOnWindowFocus: true, staleTime: 15_000 },
  });
  const [tab, setTab] = useState<"busquedas" | "ofertas">("busquedas");
  const [openId, setOpenId] = useState<string | null>(null);

  if (isLoading) return <p className="text-center text-muted">Cargando…</p>;
  if (isError || !data) return <p className="text-center text-alert">{errorMessage(error, "No pude cargar las búsquedas.")}</p>;

  const accepted = data.offers.filter((o) => o.status === "accepted").length;
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-casas">Ofreces casa en Villas</p>
      <h1 className="mb-1 text-3xl font-black leading-tight">Buscan casa en Villas</h1>
      <p className="mb-4 text-sm text-muted">{data.homes.length > 1 ? `Tus ${data.homes.length} casas en OrbiTú` : placeName}</p>
      {creator?.whatsapp && (
        <a
          href={waLink(creator.whatsapp, `Hola ${creator.name.split(" ")[0]}, te escribo por mis casas en OrbiTú Villas.`)}
          target="_blank"
          rel="noreferrer"
          className="mb-5 flex min-h-11 items-center gap-2 rounded-2xl border border-primary/40 bg-panel/80 px-4 text-sm"
        >
          <MessageCircle size={16} className="text-primary" aria-hidden />
          <span>
            ¿Dudas o quieres subir otra casa? <b className="text-primary">Escríbele a {creator.name.split(" ")[0]}</b>
          </span>
        </a>
      )}

      <section className="mb-4 rounded-3xl border border-casas/40 bg-casas/10 p-4">
        <p className="text-[11px] font-black tracking-[0.14em] text-casas">PARECIDO A LO QUE OFRECES</p>
        <p className="mt-1 text-3xl font-black">
          {data.counts.similar}{" "}
          <span className="text-base font-bold">{data.counts.similar === 1 ? "búsqueda le queda" : "búsquedas les quedan"} a tus casas</span>
        </p>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          En total quieren rentar {data.counts.renta} y comprar {data.counts.venta}.
          {data.topTags.length > 0 && <> Lo más pedido: {data.topTags.join(", ").toLowerCase()}.</>} Nadie ve nombres.
        </p>
      </section>

      <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-space-2/80 p-1">
        {(
          [
            ["busquedas", `Búsquedas (${data.wishes.length})`],
            ["ofertas", `Mis ofertas${accepted ? ` · ${accepted} match` : ""}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`min-h-11 rounded-xl text-sm font-bold ${tab === id ? "bg-panel text-casas" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "busquedas" ? (
        data.wishes.length === 0 ? (
          <p className="rounded-2xl bg-panel/70 p-4 text-sm leading-relaxed text-muted">
            Por ahora nadie busca algo que tus casas tengan. Cuando aparezca alguien, lo verás aquí.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.wishes.map((w) => (
              <li key={w.id}>
                <WishCard wish={w} homes={data.homes} open={openId === w.id} onToggle={() => setOpenId(openId === w.id ? null : w.id)} />
              </li>
            ))}
          </ul>
        )
      ) : (
        <MyOffers offers={data.offers} />
      )}

      <div className="mt-6">
        <InstallPrompt reason="Abre a un toque quién busca casa en Villas." />
      </div>
    </div>
  );
}

function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 2) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ayer" : `hace ${d} días`;
}

function summary(w: DemandWish) {
  return [
    w.operation === "renta" ? "Renta" : w.operation === "venta" ? "Compra" : null,
    w.bedrooms ? `${w.bedrooms}+ rec.` : null,
    w.budgetMax ? `hasta ${money(w.budgetMax)}` : null,
    w.moveWhen,
    ...w.tags.slice(0, 3).map((t) => t.toLowerCase()),
  ]
    .filter(Boolean)
    .join(" · ");
}

function WishCard({ wish, homes, open, onToggle }: { wish: DemandWish; homes: OffererHome[]; open: boolean; onToggle: () => void }) {
  const best = wish.matches[0];
  const available = wish.matches.filter((m) => !wish.offeredPlaceIds.includes(m.placeId));
  const done = available.length === 0;
  return (
    <div className={`rounded-2xl bg-panel p-4 ${open ? "border border-casas/60" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[15px] font-bold leading-snug">{summary(wish)}</p>
        <span className="shrink-0 text-xs text-muted">{ago(wish.createdAt)}</span>
      </div>
      <p className={`mt-2 text-sm leading-relaxed text-ink/85 ${open ? "" : "line-clamp-3"}`}>“{wish.publicText}”</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-xs">
          <span className={wish.isResident ? "text-me" : "text-ai"}>{wish.isResident ? "Vecino de Villas" : "De fuera · pasa por Mike"}</span>
          {best && <span className="text-muted"> · tu mejor match {best.score}%</span>}
        </span>
        {!open &&
          (wish.full ? (
            <span className="text-xs text-muted">Ya tiene 5 ofertas</span>
          ) : done ? (
            <span className="flex items-center gap-1 text-xs font-bold text-confianza">
              <Check size={14} /> Ofrecida
            </span>
          ) : (
            <button onClick={onToggle} className="min-h-10 rounded-xl bg-casas px-3.5 text-[13px] font-black text-space">
              Tengo algo así
            </button>
          ))}
      </div>
      {open && <OfferForm wish={wish} homes={homes} available={available.map((m) => m.placeId)} onClose={onToggle} />}
    </div>
  );
}

function OfferForm({ wish, homes, available, onClose }: { wish: DemandWish; homes: OffererHome[]; available: string[]; onClose: () => void }) {
  const qc = useQueryClient();
  const options = wish.matches.filter((m) => available.includes(m.placeId));
  const [placeId, setPlaceId] = useState(options[0]?.placeId ?? "");
  const [message, setMessage] = useState("");
  const send = useMerchantOfferHome({
    mutation: {
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: getMerchantGetHomesQueryKey() });
        onClose();
      },
    },
  });
  const nameOf = (id: string) => homes.find((h) => h.placeId === id)?.name ?? "Tu casa";
  return (
    <div className="mt-4 border-t border-white/10 pt-4">
      <p className="text-xs font-black tracking-[0.14em] text-muted">¿CUÁL DE TUS CASAS?</p>
      <div className="mt-2 flex flex-col gap-2">
        {options.map((m) => (
          <label
            key={m.placeId}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${placeId === m.placeId ? "border-casas bg-casas/10" : "border-white/10"}`}
          >
            <input type="radio" name={`casa-${wish.id}`} checked={placeId === m.placeId} onChange={() => setPlaceId(m.placeId)} className="mt-1 accent-[#E6C882]" />
            <span className="min-w-0 flex-1">
              <span className="flex justify-between gap-2">
                <span className="text-sm font-bold">{nameOf(m.placeId)}</span>
                <span className={`text-sm font-black ${m.score >= 75 ? "text-confianza" : m.score >= 50 ? "text-casas" : "text-alert"}`}>{m.score}%</span>
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-muted">
                {[...m.ok.map((x) => `✓ ${x}`), ...m.partial.map((x) => `~ ${x}`)].join(" · ")}
              </span>
            </span>
          </label>
        ))}
      </div>
      <label className="mt-3 block text-xs font-black tracking-[0.14em] text-muted">
        MENSAJE CORTO
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={3}
          maxLength={300}
          placeholder="Lo que le gustaría saber: el patio es amplio, aceptamos mascotas…"
          className="mt-1.5 w-full resize-none rounded-xl border border-white/15 bg-space-2 p-3 text-sm font-normal tracking-normal text-ink outline-none focus:border-casas"
        />
      </label>
      <p className="mt-2 text-xs leading-relaxed text-confianza">Esa persona decide si te comparte su contacto. Una oferta por casa en cada búsqueda.</p>
      {send.isError && <p className="mt-2 text-sm text-alert">{errorMessage(send.error, "No pude enviarla.")}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={onClose} className="min-h-11 flex-1 rounded-xl border border-white/15 text-sm text-muted">
          Cancelar
        </button>
        <button
          disabled={!placeId || send.isPending}
          onClick={() => send.mutate({ data: { wishId: wish.id, placeId, message: message.trim() || null } })}
          className="min-h-11 flex-[2] rounded-xl bg-casas text-sm font-black text-space disabled:opacity-40"
        >
          {send.isPending ? "Enviando…" : "Enviar oferta"}
        </button>
      </div>
    </div>
  );
}

const STATE: Record<OffererOffer["status"], { label: string; cls: string }> = {
  sent: { label: "ENVIADA · ESPERANDO", cls: "text-casas" },
  accepted: { label: "ACEPTÓ · MATCH", cls: "text-confianza" },
  declined: { label: "NO FUE ESTA VEZ", cls: "text-muted" },
  expired: { label: "VENCIÓ SIN RESPUESTA", cls: "text-muted" },
};

function MyOffers({ offers }: { offers: OffererOffer[] }) {
  if (offers.length === 0) {
    return <p className="rounded-2xl bg-panel/70 p-4 text-sm leading-relaxed text-muted">Aún no has ofrecido ninguna casa.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {offers.map((o) => {
        const st = o.status === "accepted" && o.via === "creador" ? { label: "ACEPTÓ · TE PRESENTA MIKE", cls: "text-ai" } : STATE[o.status];
        return (
          <li key={o.id} className={`rounded-2xl p-4 ${o.status === "declined" || o.status === "expired" ? "bg-space-2/70" : "bg-panel"}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-black tracking-[0.14em] ${st.cls}`}>{st.label}</span>
              <span className="text-xs text-muted">{ago(o.createdAt)}</span>
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 text-[15px] font-bold">
              <Home size={15} className="shrink-0 text-casas" aria-hidden /> {o.placeName}
            </p>
            <p className="mt-1 line-clamp-2 text-sm text-muted">“{o.wishPublicText}”</p>
            {o.status === "accepted" && o.contactWhatsapp && (
              <a
                href={waLink(o.contactWhatsapp, `Hola${o.contactName ? ` ${o.contactName}` : ""}, te escribo por la casa ${o.placeName} que viste en OrbiTú Villas.`)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-confianza text-sm font-black text-space"
              >
                <MessageCircle size={16} aria-hidden /> Escribir a {o.contactName ?? "esta persona"} por WhatsApp
              </a>
            )}
            {o.status === "accepted" && o.via === "creador" && (
              <p className="mt-2 text-sm text-muted">Es alguien de fuera de Villas. Mike te escribe para coordinar la visita.</p>
            )}
          </li>
        );
      })}
      <li className="pt-1 text-center text-xs text-muted">No mostramos por qué alguien dijo que no. Así nadie se siente presionado.</li>
    </ul>
  );
}
