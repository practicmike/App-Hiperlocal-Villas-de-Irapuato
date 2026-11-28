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
import { CreatorAvatar, CreatorSheet } from "@/components/CreatorSheet";
import { FALLBACK, byId, placeConstellations } from "@/lib/constellations";
import { useBackLayers } from "@/lib/back-stack";
import { errorMessage } from "@/pages/AccessPages";
import { DETAIL_HINTS, detailLabel, liveDetail, money, waLink } from "@/lib/vivir";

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
    body = <MyWish wish={wish} onEdit={() => setComposing(true)} onOpenOffer={setOpenOfferId} onChanged={refresh} />;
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
          <button
            onClick={() => setCreatorOpen(true)}
            className="flex min-h-11 items-center gap-2 rounded-full border border-primary/50 bg-panel/90 py-1 pl-1 pr-3 text-sm font-bold"
            aria-label={`¿Dudas? Habla con ${creator.name}`}
          >
            <span className="pointer-events-none scale-[0.75]">
              <CreatorAvatar creator={creator} onClick={() => {}} />
            </span>
            <span className="-ml-2">¿Dudas? {creator.name.split(" ")[0]}</span>
          </button>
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
        />
      )}
      {creatorOpen && <CreatorSheet creator={creator} onClose={() => setCreatorOpen(false)} />}
    </div>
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
  homes: Array<{ id: string; name: string; category: string; constellation: string; coverUrl: string | null; operation: string | null; priceLabel: string | null; zone: string | null; teaser: string | null }>;
  nearby: { groups: Array<{ id: string; name: string; count: number; color: string }>; welcome: number };
  colorOf: (constellation: string) => string;
  creator: Creator;
  onStart: () => void;
  onOpenHome: (id: string) => void;
  onOpenCreator: () => void;
}) {
  const creatorFirst = creator.name.split(" ")[0] ?? creator.name;
  const [op, setOp] = useState<"todas" | "renta" | "venta">("todas");
  const shown = homes.filter((h) => op === "todas" || h.operation === op);
  const counts = { renta: homes.filter((h) => h.operation === "renta").length, venta: homes.filter((h) => h.operation === "venta").length };
  const nearbyTotal = nearby.groups.reduce((a, b) => a + b.count, 0);

  return (
    <main className="flex flex-1 flex-col">
      <p className="mt-6 text-[11px] font-black tracking-[0.18em] text-casas">{isResident ? "VIVIR AQUÍ" : "VIVE EN VILLAS DE IRAPUATO"}</p>
      <h1 className="mt-2 text-[32px] font-black leading-[1.1]">{title}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        {isResident
          ? "Cuéntanos cómo te imaginas tu siguiente casa en Villas. Quien tenga una así te la ofrece, y tú decides con quién hablar."
          : "Cuéntanos cómo te imaginas tu vida aquí. Quien tenga una casa así te la ofrece, y tú decides con quién hablar. No necesitas cuenta."}
      </p>

      <button onClick={onStart} className="mt-6 flex flex-col gap-4 rounded-3xl border border-casas/70 bg-panel/90 p-5 text-left shadow-xl">
        <span className="text-base leading-relaxed text-muted">“{EXAMPLE}”</span>
        <span className="flex items-center justify-between">
          <span className="text-sm font-bold text-casas">Escribe o dicta lo que buscas</span>
          <span className="grid h-12 w-12 place-items-center rounded-full bg-casas text-space">
            <Mic size={22} aria-hidden />
          </span>
        </span>
      </button>
      <p className="mt-4 flex items-center gap-2 text-sm text-confianza">
        <Lock size={15} aria-hidden /> Tu nombre y teléfono no se muestran
      </p>

      {homes.length > 0 && (
        <section className="mt-8" aria-label="Casas disponibles hoy">
          <h2 className="text-lg font-black">Casas disponibles hoy</h2>
          <div className="mt-3 flex gap-2" role="group" aria-label="Filtrar casas">
            {(
              [
                ["todas", `Todas · ${homes.length}`],
                ["renta", `En renta · ${counts.renta}`],
                ["venta", `En venta · ${counts.venta}`],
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
          <ul className="mt-3 flex flex-col gap-2.5">
            {shown.map((h) => (
              <li key={h.id}>
                <button onClick={() => onOpenHome(h.id)} className="flex w-full items-start gap-3 rounded-2xl bg-panel/85 p-3 text-left">
                  <PlaceTile size={64} color={colorOf(h.constellation)} category={h.category} name={h.name} coverUrl={h.coverUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-black tracking-wider" style={{ color: CASAS }}>
                      {h.operation === "renta" ? "EN RENTA" : h.operation === "venta" ? "EN VENTA" : h.category.toUpperCase()}
                    </span>
                    <span className="line-clamp-1 block text-[15px] font-bold">{h.name}</span>
                    {h.teaser && <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink/80">{h.teaser}</span>}
                    <span className="mt-0.5 block text-[13px] text-muted">{[h.priceLabel, h.zone].filter(Boolean).join(" · ")}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <button onClick={onStart} className="mt-3 min-h-11 w-full rounded-2xl border border-casas/50 text-sm font-bold text-casas">
            ¿No está la tuya? Cuéntanos qué buscas
          </button>
        </section>
      )}

      {!isResident && nearbyTotal > 0 && (
        <section className="mt-8" aria-label="Lo que tendrías cerca">
          <h2 className="text-lg font-black">Lo que tendrías cerca</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {nearbyTotal} negocios y oficios de Villas que un vecino conoce en persona. Como vecino los contactas directo por WhatsApp
            {nearby.welcome > 0 ? ` y ${nearby.welcome} te dan regalo de bienvenida con tu credencial.` : "."}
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
            Ver la guía de Villas <ChevronRight size={16} aria-hidden />
          </Link>
        </section>
      )}

      <section className="mt-8 rounded-3xl border border-primary/40 bg-panel/85 p-4" aria-label={`${creatorFirst} te ayuda`}>
        <div className="flex items-center gap-3">
          <CreatorAvatar creator={creator} onClick={onOpenCreator} />
          <p className="text-sm leading-snug">
            <b>{creatorFirst} te acompaña.</b>{" "}
            <span className="text-muted">
              {isResident
                ? "Si tienes dudas sobre tu búsqueda o una casa, escríbele."
                : "Vive en Villas, conoce a quien ofrece cada casa y te presenta cuando haya match."}
            </span>
          </p>
        </div>
        {creator.whatsapp && (
          <a
            href={waLink(creator.whatsapp, `Hola ${creatorFirst}, vi las casas de Villas en OrbiTú y tengo una pregunta.`)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-black text-space"
          >
            <MessageCircle size={16} aria-hidden /> Escribirle a {creatorFirst}
          </a>
        )}
      </section>

      {creator.whatsapp && (
        <a
          href={waLink(creator.whatsapp, `Hola ${creatorFirst}, tengo una casa en Villas para rentar o vender. ¿La subes a OrbiTú?`)}
          target="_blank"
          rel="noreferrer"
          className="pt-6 text-center text-sm text-muted"
        >
          ¿Tienes una casa para rentar o vender en Villas? <span className="font-bold text-casas">Escríbele a {creatorFirst}</span>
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
      <h1 className="mt-6 text-2xl font-black">{isResident ? "Tu siguiente casa en Villas" : "Tu vida en Villas"}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        Escríbelo o díctalo como se lo contarías a un amigo. Entre más detalle, mejor match.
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
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-xs text-muted">{listening ? "Te escucho… toca para terminar" : hasVoice ? "o díctalo" : ""}</span>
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

      <div className="mt-4">
        <div className="flex justify-between text-xs">
          <span className="text-muted">Qué tan bien te conocemos</span>
          <span className="font-bold text-confianza">{detailLabel(detail)}</span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-panel">
          <div className="h-full rounded-full bg-confianza transition-all duration-500" style={{ width: `${Math.max(4, detail)}%` }} />
        </div>
      </div>

      <div className="mt-5">
        <p className="text-xs text-muted">Ideas para darle más detalle</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {DETAIL_HINTS.map((h) => (
            <button
              key={h.label}
              type="button"
              onClick={() => append(h.starter)}
              className="min-h-10 rounded-full border border-white/15 bg-space-2/80 px-3 text-[13px]"
            >
              + {h.label}
            </button>
          ))}
        </div>
      </div>

      {needsContact && (
        <div className="mt-6 rounded-3xl bg-panel/70 p-4">
          <p className="flex items-center gap-2 text-sm font-bold">
            <Lock size={15} className="text-confianza" aria-hidden /> Solo para Mike
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Con esto {creator.name.split(" ")[0]} te presenta cuando aceptes una casa. Nadie más los ve.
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
          {save.isPending ? "Leyendo lo que buscas…" : isEdit ? "Guardar cambios" : "Publicar lo que busco"}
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
  active: { label: "VISIBLE, SIN TU NOMBRE", color: "text-confianza" },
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
  onEdit,
  onOpenOffer,
  onChanged,
}: {
  wish: MyHomeWish;
  onEdit: () => void;
  onOpenOffer: (id: string) => void;
  onChanged: (w?: MyHomeWish) => void;
}) {
  const update = useUpdateMyHomeWish({ mutation: { onSuccess: (w) => onChanged(w) } });
  const [showPublic, setShowPublic] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const st = STATUS[wish.status];
  const busy = update.isPending;
  const editable = wish.status !== "hidden";

  const facts = [
    wish.bedrooms ? `${wish.bedrooms} recámaras o más` : null,
    wish.budgetMax ? `Hasta ${money(wish.budgetMax)}${wish.operation === "renta" ? " al mes" : ""}` : null,
    wish.moveWhen ? `Te mudas: ${wish.moveWhen.toLowerCase()}` : null,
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
            {showPublic ? "Ver lo que escribí" : "Así la ven quienes ofrecen casa"}
          </button>
        )}

        <p className="mt-3 text-xs text-muted">Lo que entendimos{editable ? " · toca para corregir" : ""}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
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

        {editable && (
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <button onClick={onEdit} className="min-h-10 font-bold text-casas">
              Editar
            </button>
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
          </div>
        )}
        {wish.status === "hidden" && (
          <p className="mt-3 text-sm leading-relaxed text-muted">Mike la está revisando antes de mostrarla. Te escribe pronto.</p>
        )}
        {update.isError && <p className="mt-2 text-sm text-alert">{errorMessage(update.error, "No pude guardar. Revisa tu conexión.")}</p>}
      </section>

      <div className="mt-6 flex items-baseline justify-between">
        <h2 className="text-base font-black">Te ofrecieron</h2>
        <span className="text-xs text-muted">
          {wish.liveOffers} de {wish.maxLiveOffers} lugares
        </span>
      </div>

      {wish.offers.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-panel/60 p-4 text-sm leading-relaxed text-muted">
          Todavía nada. Cuando alguien te ofrezca una casa la verás aquí, con qué tanto te queda y por qué.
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

      <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-muted">
        <Sparkles size={14} className="mt-0.5 shrink-0 text-ai" aria-hidden />
        Te avisamos aquí cuando llegue otra oferta. Sin notificaciones.
      </p>
    </main>
  );
}

const OFFER_BADGE: Record<MyHomeOffer["status"], { label: string; cls: string } | null> = {
  sent: null,
  accepted: { label: "Match", cls: "text-confianza" },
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
          Match {score}%{badge ? <span className={badge.cls}> · {badge.label}</span> : null}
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
        TE LA OFRECEN{offer.operation === "renta" ? " · EN RENTA" : offer.operation === "venta" ? " · EN VENTA" : ""}
      </p>
      <h1 className="mt-1 text-2xl font-black leading-tight">{offer.placeName}</h1>
      <p className="mt-1 text-[15px] text-muted">{[offer.priceLabel, offer.zone].filter(Boolean).join(" · ")}</p>

      <section className="mt-4 rounded-2xl bg-panel/90 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[15px] font-bold">Por qué te la ofrecen</span>
          <span className="shrink-0 text-sm font-black text-confianza">{offer.match.score}% match</span>
        </div>
        {offer.match.common.length > 0 && (
          <p className="mt-2 text-sm leading-relaxed text-ink/90">
            Ustedes dos hablan de lo mismo: <b className="text-casas">{offer.match.common.join(", ")}</b>.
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
        Ver la casa completa
      </button>

      {offer.status === "sent" ? (
        <>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {offer.sentBy === "creador"
              ? "Si te interesa, Mike te escribe para quedar en una visita."
              : "Quien te la ofrece todavía no sabe quién eres. Si aceptas, compartimos tu nombre y tu WhatsApp."}
          </p>
          {respond.isError && <p className="mt-2 text-sm text-alert">{errorMessage(respond.error, "No pude responder. Revisa tu conexión.")}</p>}
          <div className="mt-auto flex flex-col gap-2 pt-6">
            <button
              disabled={respond.isPending}
              onClick={() => respond.mutate({ id: offer.id, data: { accept: true } })}
              className="min-h-13 rounded-2xl bg-confianza px-4 py-3.5 text-base font-black text-space disabled:opacity-50"
            >
              Me interesa, compartir mi contacto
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
            <p>Hicieron match. Mike te va a presentar con quien ofrece la casa.</p>
          )}
        </div>
      ) : (
        <p className="mt-6 flex items-center gap-2 text-sm text-muted">
          <Clock size={15} aria-hidden /> Esta oferta venció sin respuesta.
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
          <p className="mt-3 text-[15px] leading-relaxed text-muted">Ya eres casi vecino. Pueden hablar directo.</p>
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
            {creatorFirst} te va a presentar con quien ofrece la casa. Te escribe a tu WhatsApp para quedar en una visita.
          </p>
          <div className="mt-6 flex w-full items-center gap-3 rounded-2xl bg-panel/90 p-3 text-left">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary font-black text-space">{creatorFirst.charAt(0)}</span>
            <span className="text-sm leading-snug">
              {creatorFirst} · creador de OrbiTú
              <span className="block text-xs text-muted">Ya tiene tu búsqueda y la oferta</span>
            </span>
          </div>
        </>
      )}
      <button onClick={onBack} className="mt-auto min-h-12 pt-6 text-sm text-muted">
        Volver a lo que busco
      </button>
    </main>
  );
}
