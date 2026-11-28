/**
 * Panel → Vivir aquí. Cada búsqueda con lo que solo ve el creador (nombre,
 * WhatsApp y el texto original), el texto público para corregir a mano si a la
 * IA se le pasó un dato personal, las casas que mejor le quedan para ofrecerlas
 * y lo que ya le ofrecieron.
 */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminListHomes,
  getAdminListHomesQueryKey,
  useAdminUpdateHomeWish,
  useAdminOfferHome,
  type AdminHomeWish,
  type OffererHome,
} from "@workspace/api-client-react";
import { EyeOff, Eye, MessageCircle, Send } from "lucide-react";
import { errorMessage } from "@/pages/AccessPages";
import { money, waLink } from "@/lib/vivir";

const ago = (iso: string) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`;
};

const STATUS: Record<AdminHomeWish["status"], string> = {
  active: "Activa",
  paused: "En pausa",
  expired: "Vencida",
  hidden: "Despublicada",
  closed: "Cerrada",
};

const OFFER: Record<string, string> = { sent: "esperando", accepted: "match", declined: "no", expired: "venció" };

export function AdminHomes() {
  const { data, isLoading } = useAdminListHomes({ query: { queryKey: getAdminListHomesQueryKey(), refetchOnWindowFocus: true } });
  const [filter, setFilter] = useState<"vivas" | "todas">("vivas");
  if (isLoading || !data) return <p className="text-muted">Cargando…</p>;
  const live = data.wishes.filter((w) => w.status === "active" || w.status === "hidden");
  const list = filter === "vivas" ? live : data.wishes;
  const matches = data.wishes.flatMap((w) => w.offers).filter((o) => o.status === "accepted" && o.via === "creador").length;

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted">
        Quien busca casa lo escribe con sus palabras. Revisa que el texto público no traiga datos personales; ofrécele casas o deja que
        las ofrezcan desde el link de cada casa (Lugares → link de modo comercio).
        {matches > 0 && <b className="text-ai"> Tienes {matches} match por presentar en Interesados.</b>}
      </p>
      <div className="flex gap-2">
        {(
          [
            ["vivas", `Activas · ${live.length}`],
            ["todas", `Todas · ${data.wishes.length}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${filter === id ? "bg-casas text-space" : "border border-white/15 text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {list.length === 0 && <p className="rounded-2xl bg-panel p-4 text-sm text-muted">Nadie ha dejado su búsqueda todavía.</p>}
      <ul className="space-y-3">
        {list.map((w) => (
          <li key={w.id}>
            <WishAdmin wish={w} homes={data.homes} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function WishAdmin({ wish, homes }: { wish: AdminHomeWish; homes: OffererHome[] }) {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: getAdminListHomesQueryKey() });
  const [publicText, setPublicText] = useState(wish.publicText);
  const [showOriginal, setShowOriginal] = useState(false);
  const update = useAdminUpdateHomeWish({ mutation: { onSuccess: refresh } });
  const offer = useAdminOfferHome({ mutation: { onSuccess: refresh } });
  const offered = new Set(wish.offers.map((o) => o.placeName));
  const nameOf = (id: string) => homes.find((h) => h.placeId === id)?.name ?? "Casa";
  const facts = [
    wish.operation === "renta" ? "Renta" : wish.operation === "venta" ? "Compra" : "¿Renta o compra?",
    wish.bedrooms ? `${wish.bedrooms}+ rec.` : null,
    wish.budgetMax ? `hasta ${money(wish.budgetMax)}` : null,
    wish.moveWhen,
    ...wish.tags,
  ].filter(Boolean);
  const first = wish.name.split(" ")[0] ?? wish.name;

  return (
    <div className={`rounded-2xl bg-panel p-4 ${wish.status === "hidden" ? "border border-ai/50" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-black">
          {wish.name}
          <span className={`ml-2 text-xs font-bold ${wish.isResident ? "text-me" : "text-ai"}`}>
            {wish.isResident ? `Vecino${wish.zone ? ` · ${wish.zone}` : ""}` : "De fuera"}
          </span>
        </p>
        <span className="text-xs text-muted">
          {STATUS[wish.status]} · {ago(wish.createdAt)}
        </span>
      </div>
      {wish.phone && (
        <a
          href={waLink(wish.phone, `Hola ${first}, soy Mike de OrbiTú Villas. Vi lo que buscas para vivir en Villas.`)}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-confianza"
        >
          <MessageCircle size={15} /> {wish.phone}
        </a>
      )}
      <p className="mt-2 text-xs text-muted">{facts.join(" · ")}</p>

      <label className="mt-3 block text-xs font-bold text-muted">
        Texto público (lo ven quienes ofrecen casa)
        <textarea
          value={publicText}
          onChange={(e) => setPublicText(e.target.value)}
          rows={4}
          className="mt-1 w-full resize-y rounded-xl border border-white/15 bg-space-2 p-3 text-sm font-normal text-ink outline-none focus:border-casas"
        />
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {publicText.trim() !== wish.publicText && (
          <button
            disabled={update.isPending || publicText.trim().length < 10}
            onClick={() => update.mutate({ id: wish.id, data: { publicText: publicText.trim() } })}
            className="min-h-9 font-bold text-casas"
          >
            Guardar texto
          </button>
        )}
        {wish.text !== wish.publicText && (
          <button onClick={() => setShowOriginal((v) => !v)} className="min-h-9 text-muted">
            {showOriginal ? "Ocultar original" : "Ver lo que escribió"}
          </button>
        )}
        {wish.status === "hidden" ? (
          <button onClick={() => update.mutate({ id: wish.id, data: { status: "active" } })} className="flex min-h-9 items-center gap-1 font-bold text-confianza">
            <Eye size={14} /> Publicar
          </button>
        ) : wish.status === "active" ? (
          <button onClick={() => update.mutate({ id: wish.id, data: { status: "hidden" } })} className="flex min-h-9 items-center gap-1 text-alert">
            <EyeOff size={14} /> Despublicar
          </button>
        ) : null}
      </div>
      {showOriginal && <p className="mt-2 rounded-xl bg-space-2/70 p-3 text-sm leading-relaxed text-muted">{wish.text}</p>}
      {update.isError && <p className="mt-1 text-sm text-alert">{errorMessage(update.error, "No pude guardar.")}</p>}

      {wish.status === "active" && wish.matches.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-black uppercase tracking-wide text-muted">Le quedan</p>
          <ul className="mt-2 space-y-1.5">
            {wish.matches.map((m) => (
              <li key={m.placeId} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0">
                  <span className="font-bold">{nameOf(m.placeId)}</span>
                  <span className={`ml-2 font-black ${m.score >= 75 ? "text-confianza" : "text-casas"}`}>{m.score}%</span>
                  {m.partial.length > 0 && <span className="block truncate text-xs text-muted">~ {m.partial.join(" · ")}</span>}
                </span>
                {offered.has(nameOf(m.placeId)) ? (
                  <span className="shrink-0 text-xs text-muted">Ofrecida</span>
                ) : (
                  <button
                    disabled={offer.isPending}
                    onClick={() => offer.mutate({ data: { wishId: wish.id, placeId: m.placeId, message: null } })}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-casas/50 px-2.5 py-1.5 text-xs font-bold text-casas"
                  >
                    <Send size={12} /> Ofrecer
                  </button>
                )}
              </li>
            ))}
          </ul>
          {offer.isError && <p className="mt-1 text-sm text-alert">{errorMessage(offer.error, "No pude ofrecerla.")}</p>}
        </div>
      )}

      {wish.offers.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-black uppercase tracking-wide text-muted">Le ofrecieron</p>
          <ul className="mt-1 space-y-1 text-sm">
            {wish.offers.map((o) => (
              <li key={o.id} className="flex justify-between gap-2">
                <span>
                  {o.placeName} <span className="text-muted">· {o.score}% · {o.sentBy === "creador" ? "tú" : "anunciante"}</span>
                </span>
                <span className={o.status === "accepted" ? "font-bold text-confianza" : "text-muted"}>
                  {OFFER[o.status]}
                  {o.status === "accepted" && o.via === "creador" ? " · preséntalos" : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
