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
  type AdminHomeOfferer,
} from "@workspace/api-client-react";
import { BellRing, EyeOff, Eye, MessageCircle, Send } from "lucide-react";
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
        Revisa que el texto público no traiga datos personales.
        {matches > 0 && <b className="text-ai"> Tienes {matches} por presentar (ver Interesados).</b>}
      </p>
      <Demand wishes={data.wishes.filter((w) => w.status !== "hidden")} />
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
            <WishAdmin wish={w} homes={data.homes} offerers={data.offerers} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function WishAdmin({ wish, homes, offerers }: { wish: AdminHomeWish; homes: OffererHome[]; offerers: AdminHomeOfferer[] }) {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: getAdminListHomesQueryKey() });
  const [publicText, setPublicText] = useState(wish.publicText);
  const [showOriginal, setShowOriginal] = useState(false);
  const update = useAdminUpdateHomeWish({ mutation: { onSuccess: refresh } });
  const offer = useAdminOfferHome({ mutation: { onSuccess: refresh } });
  const offered = new Set(wish.offers.map((o) => o.placeName));
  const nameOf = (id: string) => homes.find((h) => h.placeId === id)?.name ?? "Casa";
  /** Quien ofrece la casa no recibe avisos de OrbiTú: se lo dices tú por WhatsApp, ya escrito. */
  const notifyLink = (placeId: string, score: number) => {
    const o = offerers.find((x) => x.placeId === placeId);
    if (!o) return null;
    // «Sr. Mendoza» completo; «Ana López» solo el nombre.
    const first = o.contactName?.split(" ")[0] ?? "";
    const hi = o.contactName ? `Hola ${first.endsWith(".") ? o.contactName : first}` : "Hola";
    const want = wish.publicText.length > 160 ? `${wish.publicText.slice(0, 160).trim()}…` : wish.publicText;
    return waLink(
      o.whatsapp,
      `${hi}, soy Mike de OrbiTú Villas. Alguien busca casa en Villas y «${nameOf(placeId)}» le queda en un ${score}%. Esto es lo que busca: «${want}». Abre tu link de OrbiTú, en «Buscan», y ofrécesela si te late.`,
    );
  };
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
        Texto público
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
          <p className="text-xs text-muted">«Avisar» le escribe por WhatsApp a quien ofrece la casa; «Ofrecer» se la ofreces tú.</p>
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
                  <span className="flex shrink-0 gap-1.5">
                  {notifyLink(m.placeId, m.score) && (
                    <a
                      href={notifyLink(m.placeId, m.score)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Avisarle a quien la ofrece"
                      className="flex items-center gap-1 rounded-lg border border-[#25D366]/60 px-2.5 py-1.5 text-xs font-bold text-[#25D366]"
                    >
                      <BellRing size={12} /> Avisar
                    </a>
                  )}
                  <button
                    disabled={offer.isPending}
                    onClick={() => offer.mutate({ data: { wishId: wish.id, placeId: m.placeId, message: null } })}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-casas/50 px-2.5 py-1.5 text-xs font-bold text-casas"
                  >
                    <Send size={12} /> Ofrecer
                  </button>
                  </span>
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

// ------------------------------------------------------------- estudio de mercado

const RENT_BUCKETS: Array<[number, string]> = [[8000, "menos de $8 mil"], [12000, "$8 a $12 mil"], [16000, "$12 a $16 mil"], [20000, "$16 a $20 mil"], [Infinity, "más de $20 mil"]];
const BUY_BUCKETS: Array<[number, string]> = [[2e6, "menos de $2 M"], [3e6, "$2 a $3 M"], [4e6, "$3 a $4 M"], [5e6, "$4 a $5 M"], [Infinity, "más de $5 M"]];
const bucketOf = (n: number, b: Array<[number, string]>) => b.find(([max]) => n < max)![1];
const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

/**
 * Qué está buscando la gente, en números: renta o compra, presupuesto, recámaras,
 * lo que más piden y la demanda que ninguna casa publicada cubre (qué casas conseguir).
 */
function Demand({ wishes }: { wishes: AdminHomeWish[] }) {
  const [open, setOpen] = useState(true);
  if (wishes.length === 0) return null;
  const rent = wishes.filter((w) => w.operation === "renta");
  const buy = wishes.filter((w) => w.operation === "venta");
  const residents = wishes.filter((w) => w.isResident).length;
  const budgets = [
    ...tally(rent.filter((w) => w.budgetMax).map((w) => `Rentar ${bucketOf(w.budgetMax!, RENT_BUCKETS)}`)),
    ...tally(buy.filter((w) => w.budgetMax).map((w) => `Comprar ${bucketOf(w.budgetMax!, BUY_BUCKETS)}`)),
  ].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const rooms = tally(wishes.filter((w) => w.bedrooms).map((w) => `${w.bedrooms! >= 4 ? "4 o más" : w.bedrooms} rec.`));
  const tags = tally(wishes.flatMap((w) => w.tags)).slice(0, 6);
  // Activas a las que ninguna casa publicada les queda arriba del 50%.
  const unmet = wishes.filter((w) => w.status === "active" && (w.matches[0]?.score ?? 0) < 50);

  const Row = ({ label, items }: { label: string; items: Array<[string, number]> }) =>
    items.length ? (
      <div>
        <p className="text-xs font-black uppercase tracking-wide text-muted">{label}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {items.map(([k, n]) => (
            <span key={k} className="rounded-full bg-space-2 px-2.5 py-1 text-xs">
              {k} <b className="text-casas">{n}</b>
            </span>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <section className="rounded-3xl border border-casas/40 bg-panel p-4">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
        <span className="font-black">Qué está buscando la gente</span>
        <span className="text-xs text-muted">{wishes.length} búsquedas · {open ? "ocultar" : "ver"}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Rentar", rent.length],
              ["Comprar", buy.length],
              ["Sin decir", wishes.length - rent.length - buy.length],
            ].map(([k, n]) => (
              <div key={k} className="rounded-2xl bg-space-2/70 py-2">
                <p className="text-xl font-black text-casas">{n}</p>
                <p className="text-xs text-muted">{k}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted">
            {residents} ya viven en Villas · {wishes.length - residents} quieren llegar
          </p>
          <Row label="Presupuesto" items={budgets} />
          <Row label="Recámaras" items={rooms} />
          <Row label="Lo que más piden" items={tags} />
          {unmet.length > 0 && (
            <div className="rounded-2xl bg-alert/10 p-3">
              <p className="text-xs font-black uppercase tracking-wide text-alert">Sin casa que les quede · {unmet.length}</p>
              <p className="mt-0.5 text-xs text-muted">Ninguna casa publicada les queda arriba del 50%. Esto es lo que conviene conseguir.</p>
              <ul className="mt-2 space-y-1 text-xs">
                {unmet.slice(0, 5).map((w) => (
                  <li key={w.id} className="line-clamp-1">
                    · {[w.operation === "renta" ? "Rentar" : w.operation === "venta" ? "Comprar" : null, w.bedrooms ? `${w.bedrooms} rec.` : null, w.budgetMax ? `hasta ${money(w.budgetMax)}` : null, ...w.tags].filter(Boolean).join(" · ") || w.publicText.slice(0, 80)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
