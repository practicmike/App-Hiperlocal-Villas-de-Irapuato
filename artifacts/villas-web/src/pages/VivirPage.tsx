/**
 * «Busco ser vecino de Villas»: módulo propio, separado del buscador.
 *
 * El prospecto escribe o dicta con sus palabras cómo se imagina su vida aquí.
 * Quien ofrece una casa (o Mike) se la propone; el prospecto decide si comparte
 * su contacto. Nunca se muestran su nombre ni su teléfono.
 * - Vecino con llave: «Me quiero mudar dentro de Villas».
 * - Persona de fuera: deja nombre y WhatsApp (solo los ve Mike) y vuelve a su
 *   búsqueda en este mismo teléfono.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMyHomeWish,
  getGetMyHomeWishQueryKey,
  useSaveMyHomeWish,
  useUpdateMyHomeWish,
  useRespondHomeOffer,
  useGetUniverse,
  type Creator,
  type Me,
  type MyHomeOffer,
  type MyHomeWish,
  type HomeOfferAnswerResult,
} from "@workspace/api-client-react";
import { ArrowLeft, Check, ChevronRight, Clock, Home, Lock, MessageCircle, Mic, Pause, Play, RotateCcw, Sparkles, X } from "lucide-react";
import { VoiceButton, voiceAvailable } from "@/components/VoiceButton";
import { PlaceSheet } from "@/components/PlaceSheet";
import { PlaceTile } from "@/components/PlaceTile";
import { RefineButton } from "@/components/RefineButton";
import { CreatorAvatar, CreatorSheet } from "@/components/CreatorSheet";
import { FALLBACK, byId, placeConstellations } from "@/lib/constellations";
import { useBackLayers } from "@/lib/back-stack";
import { errorMessage } from "@/pages/AccessPages";
import { DETAIL_CHECKS, detailLabel, liveDetail, money, waLink } from "@/lib/vivir";

const CASAS = "#E6C882";

const EXAMPLE =
  "Somos tres y un perro. Queremos rentar una casa con patio, cerca de una escuela primaria. Nos gustaría mudarnos en enero…";

export function VivirPage({ me, creator }: { me: Me | null; creator: Creator }) {
  const qc = useQueryClient();
  const state = useGetMyHomeWish({ query: { queryKey: getGetMyHomeWishQueryKey(), refetchOnWindowFocus: true, staleTime: 15_000 } });
  const wish = state.data?.wish ?? null;
  const isResident = state.data?.isResident ?? me !== null;

  const [composing, setComposing] = useState(false);
  const [openOfferId, setOpenOfferId] = useState<string | null>(null);
  const [answer, setAnswer] = useState<(HomeOfferAnswerResult & { placeName: string }) | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [creatorOpen, setCreatorOpen] = useState(false);

  const { data: universe } = useGetUniverse();
  const constellations = useMemo(() => byId(placeConstellations(universe?.constellations ?? [])), [universe]);
  const homes = useMemo(
    () => (universe?.places ?? []).filter((p) => constellations.get(p.constellation)?.isProperty),
    [universe, constellations],
  );
  /** Lo que tendría cerca quien se muda: cuántos lugares hay por categoría (datos reales de la guía). */
  const nearby = useMemo(() => {
    const n = new Map<string, number>();
    let welcome = 0;
    for (const p of universe?.places ?? []) {
      if (constellations.get(p.constellation)?.isProperty || p.outsideVillas) continue;
      if (p.welcome) welcome += 1;
      n.set(p.constellation, (n.get(p.constellation) ?? 0) + 1);
    }
    const groups = [...n.entries()]
      .map(([id, count]) => ({ id, count, name: constellations.get(id)?.name ?? id, color: (constellations.get(id) ?? FALLBACK).color }))
      .sort((a, b) => b.count - a.count);
    return { groups, welcome };
  }, [universe, constellations]);

  const openOffer = wish?.offers.find((o) => o.id === openOfferId) ?? null;
  const layers = (composing ? 1 : 0) + (openOffer ? 1 : 0) + (answer ? 1 : 0) + (placeId ? 1 : 0) + (creatorOpen ? 1 : 0);
  useBackLayers(layers, () => {
    if (creatorOpen) setCreatorOpen(false);
    else if (placeId) setPlaceId(null);
    else if (answer) setAnswer(null);
    else if (openOffer) setOpenOfferId(null);
    else setComposing(false);
  });

  // Cada pantalla nueva empieza arriba (al publicar, al abrir una oferta, al regresar).
  const scroller = useRef<HTMLDivElement>(null);
  const screenKey = `${composing}-${openOfferId}-${!!answer}-${wish?.id ?? ""}`;
  useEffect(() => {
    scroller.current?.scrollTo?.({ top: 0 });
  }, [screenKey]);

  const refresh = (w?: MyHomeWish) => {
    if (w) qc.setQueryData(getGetMyHomeWishQueryKey(), { wish: w, isResident });
    else void qc.invalidateQueries({ queryKey: getGetMyHomeWishQueryKey() });
  };

  const title = isResident ? "Me quiero mudar dentro de Villas" : "Busco ser vecino de Villas";

  let body: React.ReactNode;
  if (state.isLoading) {
    body = <div className="mt-10 h-40 animate-pulse rounded-3xl bg-panel/60" />;
  } else if (answer) {
    body = <MatchDone answer={answer} creator={creator} onBack={() => setAnswer(null)} />;
  } else if (openOffer) {
    body = (
      <OfferDetail
        offer={openOffer}
        onBack={() => setOpenOfferId(null)}
        onSeeHome={() => setPlaceId(openOffer.placeId)}
        onAnswered={(a) => {
          setOpenOfferId(null);
          refresh();
          if (a.via) setAnswer({ ...a, placeName: openOffer.placeName });
        }}
      />
    );
  } else if (composing) {
    body = (
      <Compose
        key={wish?.id ?? "nueva"}
        initial={wish?.text ?? ""}
        isResident={isResident}
        isEdit={!!wish}
        creator={creator}
        onDone={(w) => {
          refresh(w);
          setComposing(false);
        }}
        onCancel={() => setComposing(false)}
      />
    );
  } else if (wish) {
    body = (
      <MyWish
        wish={wish}
        isAdmin={me?.role === "admin"}
        homes={homes}
        colorOf={(c) => (constellations.get(c) ?? FALLBACK).color}
        onEdit={() => setComposing(true)}
        onOpenOffer={setOpenOfferId}
        onOpenHome={setPlaceId}
        onChanged={refresh}
      />
    );
  } else {
    body = (
      <Intro
        title={title}
        isResident={isResident}
        homes={homes}
        nearby={nearby}
        colorOf={(c) => (constellations.get(c) ?? FALLBACK).color}
        creator={creator}
        onStart={() => setComposing(true)}
        onOpenHome={setPlaceId}
        onOpenCreator={() => setCreatorOpen(true)}
      />
    );
  }

  return (
    <div className="relative h-full overflow-hidden">
      <div className="sky" aria-hidden />
      {/* Solo esto se desplaza; las hojas (casa, Mike) quedan fijas encima. */}
      <div ref={scroller} className={`relative z-10 h-full overflow-x-hidden ${placeId || creatorOpen ? "overflow-y-hidden" : "overflow-y-auto"}`}>
      <div className="pt-safe pb-safe mx-auto flex min-h-full w-full max-w-lg flex-col px-5 pb-8">
        {/* Mike siempre a la vista: quien busca casa casi siempre tiene una duda antes de escribir. */}
        <header className="sticky top-0 z-20 -mx-5 flex items-center gap-3 bg-space/85 px-5 pb-2 pt-3 backdrop-blur">
          <Link href="/" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 bg-panel/90" aria-label="Regresar al inicio">
            <ArrowLeft size={20} />
          </Link>
          <p className="min-w-0 flex-1 truncate text-base font-black">
            OrbiTú <span className="font-normal text-muted">Villas</span>
          </p>
        </header>
        {body}
      </div>
      </div>
      {placeId && (
        // Fondo oscuro: el dedo solo mueve la ficha, no la lista de atrás. Tocarlo cierra.
        <div className="absolute inset-0 z-30 bg-black/55" onClick={() => setPlaceId(null)} aria-hidden />
      )}
      {placeId && (
        <PlaceSheet
          key={placeId}
          placeId={placeId}
          searchId={null}
          match={null}
          constellations={constellations}
          creatorName={creator.name}
          creatorWhatsapp={creator.whatsapp}
          meName={me?.name ?? ""}
          isAdmin={me?.role === "admin"}
          onClose={() => setPlaceId(null)}
          onDescribe={() => {
            setPlaceId(null);
            setOpenOfferId(null);
            setComposing(true);
          }}
        />
      )}
      {creatorOpen && <CreatorSheet creator={creator} onClose={() => setCreatorOpen(false)} />}
    </div>
  );
}

type HomeType = "casa" | "depa" | "terreno" | "local";
const HOME_TYPES: Array<{ id: HomeType; label: string; one: string }> = [
  { id: "casa", label: "Casas", one: "Casa" },
  { id: "depa", label: "Departamentos", one: "Depa" },
  { id: "terreno", label: "Terrenos", one: "Terreno" },
  { id: "local", label: "Locales", one: "Local" },
];
/** El tipo va al inicio del giro que se elige en el panel: «Casa…», «Departamento…», «Terreno…», «Local…». */
function homeType(category: string): HomeType {
  const c = category.trim().toLowerCase();
  if (c.startsWith("depa")) return "depa";
  if (c.startsWith("terreno") || c.startsWith("lote")) return "terreno";
  if (c.startsWith("local")) return "local";
  return "casa";
}

type HomeItem = { id: string; name: string; category: string; constellation: string; coverUrl: string | null; operation: string | null; priceLabel: string | null; zone: string | null; teaser: string | null; factsLine: string | null; createdAt: string };

/** Las casas publicadas, con filtro de renta y venta (en el inicio del módulo y en «Lo que busco»). */
function HomesList({ homes, colorOf, onOpenHome }: { homes: HomeItem[]; colorOf: (constellation: string) => string; onOpenHome: (id: string) => void }) {
  const [op, setOp] = useState<"todas" | "renta" | "venta">("todas");
  const [type, setType] = useState<HomeType | "todo">("todo");
  const byOp = homes.filter((h) => op === "todas" || h.operation === op);
  // Solo los tipos que hay con la operación elegida: ningún botón lleva a una lista vacía.
  const types = HOME_TYPES.filter((t) => byOp.some((h) => homeType(h.category) === t.id));
  const activeType = type !== "todo" && types.some((t) => t.id === type) ? type : "todo";
  // Las nuevas primero.
  const shown = byOp
    .filter((h) => activeType === "todo" || homeType(h.category) === activeType)
    .sort((a, b) => Number(isNew(b.createdAt)) - Number(isNew(a.createdAt)));
  return (
    <>
          <div className="mt-3 flex gap-2" role="group" aria-label="Filtrar casas">
            {(
              [
                ["todas", "Todas"],
                ["renta", "En renta"],
                ["venta", "En venta"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setOp(id)}
                aria-pressed={op === id}
                className={`min-h-10 rounded-full px-3.5 text-[13px] font-bold ${op === id ? "bg-casas text-space" : "border border-white/15 text-muted"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {types.length > 1 && (
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Tipo de propiedad">
              {[{ id: "todo" as const, label: "Todo" }, ...types].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setType(t.id)}
                  aria-pressed={activeType === t.id}
                  className={`min-h-10 rounded-full px-3.5 text-[13px] font-bold ${activeType === t.id ? "bg-ink text-space" : "border border-white/15 text-muted"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          <ul className="mt-3 flex flex-col gap-2.5">
            {shown.map((h) => (
              <li key={h.id}>
                <button onClick={() => onOpenHome(h.id)} className="flex w-full items-start gap-3 rounded-2xl bg-panel/85 p-3 text-left">
                  <PlaceTile size={64} color={colorOf(h.constellation)} category={h.category} name={h.name} coverUrl={h.coverUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-black tracking-wider" style={{ color: CASAS }}>
                      {h.operation === "renta" ? "EN RENTA" : h.operation === "venta" ? "EN VENTA" : h.category.toUpperCase()}
                      {isNew(h.createdAt) && <span className="ml-1.5 rounded-full bg-casas px-1.5 py-px text-[10px] text-space">NUEVA</span>}
                    </span>
                    <span className="line-clamp-1 block text-[15px] font-bold">{h.name}</span>
                    {h.factsLine && <span className="mt-0.5 block text-[13px] font-bold text-ink/90">{h.factsLine}</span>}
                    {h.teaser && <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink/80">{h.teaser}</span>}
                    <span className="mt-0.5 block text-[13px] text-muted">{[h.priceLabel, h.zone].filter(Boolean).join(" · ")}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
    </>
  );
}

// ------------------------------------------------------------------ inicio del módulo

function Intro({
  title,
  isResident,
  homes,
  nearby,
  colorOf,
  creator,
  onStart,
  onOpenHome,
  onOpenCreator,
}: {
  title: string;
  isResident: boolean;
  homes: HomeItem[];
  nearby: { groups: Array<{ id: string; name: string; count: number; color: string }>; welcome: number };
  colorOf: (constellation: string) => string;
  creator: Creator;
  onStart: () => void;
  onOpenHome: (id: string) => void;
  onOpenCreator: () => void;
}) {
  const creatorFirst = creator.name.split(" ")[0] ?? creator.name;
  const nearbyTotal = nearby.groups.reduce((a, b) => a + b.count, 0);

  return (
    <main className="flex flex-1 flex-col">
      <h1 className="mt-8 text-[32px] font-black leading-[1.1]">{title}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        {isResident
          ? "Cuéntanos cómo te imaginas tu siguiente casa. Te llegan las que van contigo y tú decides con quién hablar."
          : "Cuéntanos cómo te imaginas tu vida aquí. Te llegan casas que van contigo y tú decides con quién hablar."}
      </p>

      <button onClick={onStart} className="mt-6 flex flex-col gap-4 rounded-3xl border border-casas/70 bg-panel/90 p-5 text-left shadow-xl">
        <span className="text-base leading-relaxed text-muted">“{EXAMPLE}”</span>
        <span className="flex items-center justify-between">
          <span className="text-sm font-bold text-casas">Escríbelo o díctalo</span>
          <span className="grid h-12 w-12 place-items-center rounded-full bg-casas text-space">
            <Mic size={22} aria-hidden />
          </span>
        </span>
      </button>
      <p className="mt-4 flex items-center gap-2 text-sm text-confianza">
        <Lock size={15} aria-hidden /> Nadie ve tu nombre ni tu teléfono
      </p>

      {homes.length > 0 && (
        <section className="mt-8" aria-label="Disponibles en Villas">
          <h2 className="text-lg font-black">Disponibles en Villas</h2>
          <HomesList homes={homes} colorOf={colorOf} onOpenHome={onOpenHome} />
          <button onClick={onStart} className="mt-3 min-h-11 w-full rounded-2xl border border-casas/50 text-sm font-bold text-casas">
            ¿Ninguna te convence? Cuéntanos qué buscas
          </button>
        </section>
      )}

      {!isResident && nearbyTotal > 0 && (
        <section className="mt-8" aria-label="Lo que tendrías cerca">
          <h2 className="text-lg font-black">Lo que tendrías cerca</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {nearbyTotal} negocios y oficios de confianza
            {nearby.welcome > 0 ? `. ${nearby.welcome} te reciben con regalo cuando ya vives aquí.` : "."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {nearby.groups.map((c) => (
              <span key={c.id} className="flex min-h-10 items-center gap-2 rounded-full bg-panel/85 px-3.5 text-sm">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} aria-hidden />
                {c.name} <b>{c.count}</b>
              </span>
            ))}
          </div>
          <Link href="/" className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-primary">
            Ver todo <ChevronRight size={16} aria-hidden />
          </Link>
        </section>
      )}


      {creator.whatsapp && (
        <a
          href={waLink(creator.whatsapp, `Hola ${creatorFirst}, tengo una casa en Villas para rentar o vender.`)}
          target="_blank"
          rel="noreferrer"
          className="mt-auto pt-8 text-center text-sm text-muted"
        >
          ¿Rentas o vendes casa en Villas? <span className="font-bold text-casas">Escríbele a {creatorFirst}</span>
        </a>
      )}
    </main>
  );
}

// ------------------------------------------------------------------ escribir o dictar

function Compose({
  initial,
  isResident,
  isEdit,
  creator,
  onDone,
  onCancel,
}: {
  initial: string;
  isResident: boolean;
  isEdit: boolean;
  creator: Creator;
  onDone: (w: MyHomeWish) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const hasVoice = useMemo(() => voiceAvailable(creator.aiEnabled), [creator.aiEnabled]);
  const save = useSaveMyHomeWish({ mutation: { onSuccess: onDone } });
  const detail = liveDetail(text);
  const needsContact = !isResident && !isEdit;
  const canSend = text.trim().length >= 20 && (!needsContact || (name.trim().length >= 2 && phone.replace(/\D/g, "").length >= 10));

  /** El dictado se suma a lo ya escrito. */
  const append = (more: string) => {
    setText((t) => (t.trim() ? `${t.trim()} ${more}` : more));
    setTimeout(() => {
      const el = area.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 30);
  };

  return (
    <main className="flex flex-1 flex-col">
      <h1 className="mt-6 text-2xl font-black">Cuéntanos cómo la quieres</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        Como se lo contarías a un amigo.
      </p>

      <div className="mt-5 rounded-3xl border border-casas/70 bg-panel/90 p-4 focus-within:border-casas">
        <label htmlFor="vivir-texto" className="sr-only">
          Describe lo que buscas
        </label>
        <textarea
          id="vivir-texto"
          ref={area}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={7}
          maxLength={1500}
          placeholder={listening ? "Te escucho…" : EXAMPLE}
          className="w-full resize-none bg-transparent text-base leading-relaxed outline-none placeholder:text-muted/70"
        />
        <div className="mt-2 flex items-center justify-end gap-2">
          <span className="text-sm font-bold text-casas">{listening ? "Te escucho… toca para terminar" : hasVoice ? "o díctalo" : ""}</span>
          {hasVoice && (
            <VoiceButton
              serverAi={creator.aiEnabled}
              maxMs={60_000}
              silenceMs={3_000}
              onListening={setListening}
              onError={setVoiceError}
              onText={(t) => append(t)}
            />
          )}
        </div>
      </div>
      {voiceError && <p className="mt-2 text-sm text-alert">{voiceError}</p>}
      <div className="mt-3">
        <RefineButton text={text} kind="busqueda" aiEnabled={creator.aiEnabled} onChange={setText} />
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-xs">
          <span className="text-muted">Entre más nos cuentes, mejor</span>
          <span className="font-bold text-confianza">{detailLabel(detail)}</span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-panel">
          <div className="h-full rounded-full bg-confianza transition-all duration-500" style={{ width: `${Math.max(4, detail)}%` }} />
        </div>
      </div>

      <div className="mt-5">
        <p className="text-xs text-muted">Lo que ayuda a encontrarla</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {DETAIL_CHECKS.map((c) => {
            const done = c.test(text);
            return (
              <li
                key={c.label}
                className={`flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] ${
                  done ? "bg-confianza/15 font-bold text-confianza" : "border border-white/15 text-muted"
                }`}
              >
                {done ? <Check size={14} aria-hidden /> : null}
                {c.label}
              </li>
            );
          })}
        </ul>
      </div>

      {needsContact && (
        <div className="mt-6 rounded-3xl bg-panel/70 p-4">
          <p className="flex items-center gap-2 text-sm font-bold">
            <Lock size={15} className="text-confianza" aria-hidden /> Solo los ve {creator.name.split(" ")[0]}
          </p>
          <div className="mt-3 grid gap-2">
            <label className="text-xs text-muted">
              Tu nombre
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                maxLength={80}
                className="mt-1 w-full rounded-xl border border-white/15 bg-space-2 px-3 py-2.5 text-base text-ink outline-none focus:border-casas"
              />
            </label>
            <label className="text-xs text-muted">
              Tu WhatsApp (10 dígitos)
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                maxLength={20}
                className="mt-1 w-full rounded-xl border border-white/15 bg-space-2 px-3 py-2.5 text-base text-ink outline-none focus:border-casas"
              />
            </label>
          </div>
        </div>
      )}

      {save.isError && <p className="mt-4 text-sm text-alert">{errorMessage(save.error, "No pude publicarla. Revisa tu conexión.")}</p>}

      <div className="mt-auto flex flex-col gap-2 pt-6">
        <button
          disabled={!canSend || save.isPending}
          onClick={() => save.mutate({ data: { text: text.trim(), name: needsContact ? name.trim() : null, phone: needsContact ? phone : null } })}
          className="min-h-13 rounded-2xl bg-casas px-4 py-3.5 text-base font-black text-space disabled:opacity-40"
        >
          {save.isPending ? "Publicando…" : isEdit ? "Guardar" : "Publicar"}
        </button>
        <button onClick={onCancel} className="min-h-11 text-sm text-muted">
          Cancelar
        </button>
      </div>
    </main>
  );
}

// ------------------------------------------------------------------ mi búsqueda

const STATUS: Record<MyHomeWish["status"], { label: string; color: string }> = {
  active: { label: "PUBLICADA", color: "text-confianza" },
  paused: { label: "EN PAUSA", color: "text-muted" },
  expired: { label: "VENCIÓ", color: "text-alert" },
  hidden: { label: "MIKE LA ESTÁ REVISANDO", color: "text-ai" },
  closed: { label: "CERRADA", color: "text-muted" },
};

function daysLeft(iso: string) {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  return d <= 1 ? "Vence mañana" : `Vence en ${d} días`;
}

function MyWish({
  wish,
  isAdmin,
  homes,
  colorOf,
  onEdit,
  onOpenOffer,
  onOpenHome,
  onChanged,
}: {
  wish: MyHomeWish;
  isAdmin: boolean;
  homes: HomeItem[];
  colorOf: (constellation: string) => string;
  onEdit: () => void;
  onOpenOffer: (id: string) => void;
  onOpenHome: (placeId: string) => void;
  onChanged: (w?: MyHomeWish) => void;
}) {
  const update = useUpdateMyHomeWish({ mutation: { onSuccess: (w) => onChanged(w) } });
  const [showPublic, setShowPublic] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showHomes, setShowHomes] = useState(false);
  const st = wish.status === "hidden" && isAdmin ? { label: "OCULTA · SOLO TÚ LA VES", color: "text-ai" } : STATUS[wish.status];
  const busy = update.isPending;
  // En revisión el vecino no la puede mover (solo editarla o borrarla); el admin sí.
  const editable = wish.status !== "hidden" || isAdmin;

  const facts = [
    wish.bedrooms ? `${wish.bedrooms} recámaras o más` : null,
    wish.budgetMax ? `Hasta ${money(wish.budgetMax)}${wish.operation === "renta" ? " al mes" : ""}` : null,
    wish.moveWhen,
  ].filter((x): x is string => !!x);

  return (
    <main className="flex flex-1 flex-col">
      <h1 className="mt-6 text-2xl font-black">Lo que busco</h1>

      <section className="mt-4 rounded-3xl bg-panel/90 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className={`text-[11px] font-black tracking-[0.14em] ${st.color}`}>{st.label}</span>
          {wish.status === "active" && <span className="text-xs text-muted">{daysLeft(wish.expiresAt)}</span>}
        </div>
        <p className="mt-3 text-[15px] leading-relaxed">“{showPublic ? wish.publicText : wish.text}”</p>
        {wish.publicText !== wish.text && (
          <button onClick={() => setShowPublic((v) => !v)} className="mt-1 min-h-9 text-xs font-bold text-confianza">
            {showPublic ? "Ver la mía" : "Así la ven los demás"}
          </button>
        )}

        <p className="mt-4 text-sm font-bold">Buscas</p>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Rentar o comprar">
          {(["renta", "venta"] as const).map((op) => (
            <button
              key={op}
              disabled={!editable || busy}
              onClick={() => update.mutate({ data: { operation: wish.operation === op ? null : op } })}
              aria-pressed={wish.operation === op}
              className={`min-h-9 rounded-full px-3 text-xs font-bold ${wish.operation === op ? "bg-casas text-space" : "border border-white/15 text-muted"}`}
            >
              {op === "renta" ? "Rentar" : "Comprar"}
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Tipo de propiedad">
          {HOME_TYPES.map((t) => (
            <button
              key={t.id}
              disabled={!editable || busy}
              onClick={() => update.mutate({ data: { propertyType: wish.propertyType === t.id ? null : t.id } })}
              aria-pressed={wish.propertyType === t.id}
              className={`min-h-9 rounded-full px-3 text-xs font-bold ${wish.propertyType === t.id ? "bg-ink text-space" : "border border-white/15 text-muted"}`}
            >
              {t.one}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          Te mostramos{" "}
          {wish.propertyType ? (HOME_TYPES.find((t) => t.id === wish.propertyType)?.label.toLowerCase() ?? "casas") : "casas y departamentos"}{" "}
          {wish.operation === "renta" ? "en renta" : wish.operation === "venta" ? "en venta" : "en renta y en venta"}.
          {editable && (wish.operation || wish.propertyType) ? " Toca otra vez para quitar un filtro." : ""}
        </p>

        {(facts.length > 0 || wish.tags.length > 0) && (
          <p className="mt-4 text-xs text-muted">Lo demás que entendimos{editable && wish.tags.length > 0 ? " (toca la × para quitarlo)" : ""}</p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {facts.map((f) => (
            <span key={f} className="flex min-h-9 items-center rounded-full bg-space-2 px-3 text-xs">
              {f}
            </span>
          ))}
          {wish.tags.map((t) => (
            <button
              key={t}
              disabled={!editable || busy}
              onClick={() => update.mutate({ data: { tags: wish.tags.filter((x) => x !== t) } })}
              className="flex min-h-9 items-center gap-1 rounded-full bg-space-2 px-3 text-xs"
              aria-label={`Quitar ${t}`}
            >
              {t} {editable && <X size={12} className="text-muted" aria-hidden />}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <button onClick={onEdit} className="min-h-10 font-bold text-casas">
            Editar
          </button>
          {editable && (
            <>
            {wish.status === "active" && (
              <button disabled={busy} onClick={() => update.mutate({ data: { status: "paused" } })} className="flex min-h-10 items-center gap-1 text-muted">
                <Pause size={14} aria-hidden /> Pausar
              </button>
            )}
            {wish.status === "paused" && (
              <button disabled={busy} onClick={() => update.mutate({ data: { status: "active" } })} className="flex min-h-10 items-center gap-1 text-confianza">
                <Play size={14} aria-hidden /> Reactivar
              </button>
            )}
            {wish.status === "expired" && (
              <button disabled={busy} onClick={() => update.mutate({ data: { renew: true } })} className="flex min-h-10 items-center gap-1 font-bold text-confianza">
                <RotateCcw size={14} aria-hidden /> Renovar 30 días
              </button>
            )}
            {!confirmClose ? (
              <button onClick={() => setConfirmClose(true)} className="min-h-10 text-alert">
                Ya encontré casa
              </button>
            ) : (
              <span className="flex min-h-10 items-center gap-3">
                <span className="text-muted">¿Cerrarla?</span>
                <button disabled={busy} onClick={() => update.mutate({ data: { status: "closed" } })} className="font-bold text-alert">
                  Sí, cerrar
                </button>
                <button onClick={() => setConfirmClose(false)} className="text-muted">
                  No
                </button>
              </span>
            )}
            </>
          )}
          {!confirmDelete ? (
            <button onClick={() => setConfirmDelete(true)} className="min-h-10 text-muted">
              Borrar
            </button>
          ) : (
            <span className="flex min-h-10 items-center gap-3">
              <span className="text-muted">¿Borrar tu búsqueda?</span>
              <button disabled={busy} onClick={() => update.mutate({ data: { status: "closed" } }, { onSuccess: () => onChanged() })} className="font-bold text-alert">
                Sí, borrar
              </button>
              <button onClick={() => setConfirmDelete(false)} className="text-muted">
                No
              </button>
            </span>
          )}
        </div>
        {wish.status === "hidden" && !isAdmin && (
          <p className="mt-3 text-sm leading-relaxed text-muted">Mike la está revisando. Si la editas, vuelve a revisión.</p>
        )}
        {update.isError && <p className="mt-2 text-sm text-alert">{errorMessage(update.error, "No pude guardar. Revisa tu conexión.")}</p>}
      </section>

      {wish.suggestions.length > 0 && (
        <>
          <h2 className="mt-6 text-base font-black">Ya publicadas que te quedan</h2>
          <ul className="mt-3 flex flex-col gap-3">
            {wish.suggestions.map((h) => (
              <li key={h.placeId}>
                <button
                  type="button"
                  onClick={() => onOpenHome(h.placeId)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-panel/90 p-3 text-left active:scale-[0.99]"
                >
                  <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-casas/70 bg-space-2 text-2xl">
                    {h.imageUrl ? <img src={h.imageUrl} alt="" className="h-full w-full object-cover" /> : "🏠"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-xs font-bold ${h.match.score >= 75 ? "text-confianza" : "text-casas"}`}>{h.match.score}% contigo</span>
                    <span className="line-clamp-1 block text-[15px] font-bold">{h.placeName}</span>
                    {h.match.ok[0] && <span className="line-clamp-1 block text-xs text-ink/80">{h.match.ok[0]}</span>}
                    <span className="block text-xs text-muted">{[h.priceLabel, h.zone].filter(Boolean).join(" · ")}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-6 text-base font-black">Te ofrecieron</h2>

      {wish.offers.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-panel/60 p-4 text-sm leading-relaxed text-muted">
          Aún nada. Quien ofrece casas ya puede ver lo que buscas; si alguien te ofrece una, aparece aquí.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {wish.offers.map((o) => (
            <li key={o.id}>
              <OfferRow offer={o} onOpen={() => onOpenOffer(o.id)} />
            </li>
          ))}
        </ul>
      )}

      {homes.length > 0 && (
        <section className="mt-8" aria-label="Todas las casas">
          {!showHomes ? (
            <button onClick={() => setShowHomes(true)} className="flex min-h-12 w-full items-center justify-center gap-1 rounded-2xl border border-casas/50 text-sm font-bold text-casas">
              Ver todas las casas ({homes.length}) <ChevronRight size={16} aria-hidden />
            </button>
          ) : (
            <>
              <h2 className="text-lg font-black">Disponibles en Villas</h2>
              <HomesList homes={homes} colorOf={colorOf} onOpenHome={onOpenHome} />
            </>
          )}
        </section>
      )}
    </main>
  );
}

const OFFER_BADGE: Record<MyHomeOffer["status"], { label: string; cls: string } | null> = {
  sent: null,
  accepted: { label: "Te interesa", cls: "text-confianza" },
  declined: null,
  expired: { label: "Venció", cls: "text-muted" },
};

function OfferRow({ offer, onOpen }: { offer: MyHomeOffer; onOpen: () => void }) {
  const badge = OFFER_BADGE[offer.status];
  const score = offer.match.score;
  return (
    <button
      onClick={onOpen}
      className={`flex w-full items-center gap-3 rounded-2xl bg-panel/90 p-3 text-left ${offer.isNew ? "border border-casas" : "border border-transparent"} ${offer.status === "expired" ? "opacity-60" : ""}`}
    >
      <HomeThumb url={offer.imageUrl} size={60} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-1 block text-[15px] font-bold">{offer.placeName}</span>
        <span className="block text-[13px] text-muted">
          {[offer.priceLabel, offer.sentBy === "creador" ? "Te la ofrece Mike" : offer.contactName].filter(Boolean).join(" · ")}
        </span>
        <span className={`block text-xs font-bold ${score >= 75 ? "text-confianza" : "text-casas"}`}>
          {score}% contigo{badge ? <span className={badge.cls}> · {badge.label}</span> : null}
        </span>
      </span>
      {offer.isNew && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-casas" aria-label="Nueva" />}
    </button>
  );
}

const imgSrc = (url: string) => (url.startsWith("/") ? `${import.meta.env.BASE_URL.replace(/\/$/, "")}${url}` : url);

function HomeThumb({ url, size }: { url: string | null; size: number }) {
  return url ? (
    <img src={imgSrc(url)} alt="" className="shrink-0 rounded-xl object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-xl bg-[#2a2550]" style={{ width: size, height: size }}>
      <Home size={size * 0.45} className="text-casas" aria-hidden />
    </span>
  );
}

// ------------------------------------------------------------------ una oferta

function OfferDetail({
  offer,
  onBack,
  onSeeHome,
  onAnswered,
}: {
  offer: MyHomeOffer;
  onBack: () => void;
  onSeeHome: () => void;
  onAnswered: (a: HomeOfferAnswerResult) => void;
}) {
  const respond = useRespondHomeOffer({ mutation: { onSuccess: onAnswered } });
  const by = offer.sentBy === "creador" ? "Mike" : (offer.contactName ?? "Quien la ofrece");
  return (
    <main className="flex flex-1 flex-col">
      <button onClick={onBack} className="mt-4 flex min-h-10 items-center gap-1 self-start text-sm text-muted">
        <ArrowLeft size={16} aria-hidden /> Lo que busco
      </button>
      {offer.imageUrl && <img src={imgSrc(offer.imageUrl)} alt="" className="mt-2 h-52 w-full rounded-3xl object-cover" />}
      <p className="mt-2 text-[11px] font-black tracking-[0.14em] text-casas">
        {offer.operation === "renta" ? "SE RENTA" : offer.operation === "venta" ? "SE VENDE" : "TE LA OFRECEN"}
      </p>
      <h1 className="mt-1 text-2xl font-black leading-tight">{offer.placeName}</h1>
      <p className="mt-1 text-[15px] text-muted">{[offer.priceLabel, offer.zone].filter(Boolean).join(" · ")}</p>

      <section className="mt-4 rounded-2xl bg-panel/90 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[15px] font-bold">Por qué te queda</span>
          <span className="shrink-0 text-sm font-black text-confianza">{offer.match.score}%</span>
        </div>
        {offer.match.common.length > 0 && (
          <p className="mt-2 text-sm leading-relaxed text-ink/90">
            Los dos mencionan: <b className="text-casas">{offer.match.common.join(", ")}</b>.
          </p>
        )}
        <ul className="mt-3 space-y-1.5 text-sm">
          {offer.match.ok.map((x) => (
            <li key={x} className="flex items-start gap-2 text-confianza">
              <Check size={15} className="mt-0.5 shrink-0" aria-hidden /> <span className="text-ink/90">{x}</span>
            </li>
          ))}
          {offer.match.partial.map((x) => (
            <li key={x} className="flex items-start gap-2">
              <span className="w-[15px] shrink-0 text-center font-black text-casas" aria-hidden>
                ?
              </span>
              <span className="text-muted">{x}</span>
            </li>
          ))}
        </ul>
      </section>

      {offer.message && (
        <div className="mt-4 flex gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-space-2 text-sm font-black text-casas">{by.charAt(0)}</span>
          <div className="rounded-2xl rounded-tl-sm bg-space-2/90 px-3 py-2.5 text-sm leading-relaxed">
            “{offer.message}”<p className="mt-1 text-xs text-muted">{by}</p>
          </div>
        </div>
      )}

      <button onClick={onSeeHome} className="mt-4 min-h-11 self-start text-sm font-bold text-primary">
        Ver la casa
      </button>

      {offer.status === "sent" ? (
        <>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {offer.sentBy === "creador"
              ? "Si te interesa, Mike te escribe para que la vayas a ver."
              : "Si te interesa, le pasamos tu nombre y tu WhatsApp."}
          </p>
          {respond.isError && <p className="mt-2 text-sm text-alert">{errorMessage(respond.error, "No pude responder. Revisa tu conexión.")}</p>}
          <div className="mt-auto flex flex-col gap-2 pt-6">
            <button
              disabled={respond.isPending}
              onClick={() => respond.mutate({ id: offer.id, data: { accept: true } })}
              className="min-h-13 rounded-2xl bg-confianza px-4 py-3.5 text-base font-black text-space disabled:opacity-50"
            >
              Me interesa
            </button>
            <button
              disabled={respond.isPending}
              onClick={() => respond.mutate({ id: offer.id, data: { accept: false } })}
              className="min-h-12 rounded-2xl border border-white/15 text-[15px] font-bold text-muted"
            >
              No es para mí
            </button>
          </div>
        </>
      ) : offer.status === "accepted" ? (
        <div className="mt-6 rounded-2xl border border-confianza/50 bg-confianza/10 p-4 text-sm leading-relaxed">
          {offer.whatsapp ? (
            <a
              href={waLink(offer.whatsapp, `Hola, vi ${offer.placeName} en OrbiTú Villas y me interesa.`)}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-confianza font-black text-space"
            >
              <MessageCircle size={18} aria-hidden /> Escribir por WhatsApp
            </a>
          ) : (
            <p>Te interesa. Mike te va a presentar.</p>
          )}
        </div>
      ) : (
        <p className="mt-6 flex items-center gap-2 text-sm text-muted">
          <Clock size={15} aria-hidden /> Esta oferta ya venció.
        </p>
      )}
    </main>
  );
}

// ------------------------------------------------------------------ match

function MatchDone({ answer, creator, onBack }: { answer: HomeOfferAnswerResult & { placeName: string }; creator: Creator; onBack: () => void }) {
  const direct = answer.via === "directo" && answer.whatsapp;
  const creatorFirst = creator.name.split(" ")[0] ?? creator.name;
  return (
    <main className="flex flex-1 flex-col items-center text-center">
      <div className="relative mt-14 grid h-40 w-40 place-items-center">
        <span className="absolute inset-0 rounded-full border border-confianza/40" />
        <span className="absolute inset-6 rounded-full border border-confianza/70" />
        <span className="absolute left-2 top-[58px] grid h-11 w-11 place-items-center rounded-full bg-me text-sm font-black text-space">Tú</span>
        <span className="absolute right-2 top-[58px] grid h-11 w-11 place-items-center rounded-full bg-casas text-space">
          <Home size={20} aria-hidden />
        </span>
        <span className="h-3.5 w-3.5 rounded-full bg-confianza" />
      </div>
      <p className="mt-6 text-xs font-black tracking-[0.18em] text-confianza">HICIERON MATCH</p>
      <h1 className="mt-2 text-2xl font-black leading-tight">{answer.placeName}</h1>
      {direct ? (
        <>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">Ya pueden hablar.</p>
          <a
            href={waLink(answer.whatsapp!, `Hola, vi ${answer.placeName} en OrbiTú Villas y me interesa.`)}
            target="_blank"
            rel="noreferrer"
            className="mt-6 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-confianza px-4 py-3.5 font-black text-space"
          >
            <MessageCircle size={18} aria-hidden /> Escribir por WhatsApp
          </a>
        </>
      ) : (
        <>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            {creatorFirst} te escribe por WhatsApp para que la vayas a ver.
          </p>
        </>
      )}
      <button onClick={onBack} className="mt-auto min-h-12 pt-6 text-sm text-muted">
        Volver
      </button>
    </main>
  );
}

/** Las novedades de casas viven aquí, no en las del inicio: publicadas en los últimos 7 días. */
const isNew = (iso: string) => Date.now() - Date.parse(iso) < 7 * 86_400_000;
