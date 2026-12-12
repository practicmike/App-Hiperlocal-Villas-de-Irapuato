import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Link } from "wouter";
import {
  useGetUniverse,
  useGetMySky,
  getGetMySkyQueryKey,
  useListNews,
  getListNewsQueryKey,
  useSearch,
  useSendSearchSuggestion,
  useGetFrequentSearches,
  getGetFrequentSearchesQueryKey,
  type Creator,
  type Me,
  type PlaceSummary,
  type SearchResult,
  useGetMyHomeWish,
  getGetMyHomeWishQueryKey,
} from "@workspace/api-client-react";
import { ArrowLeft, Bell, Bookmark, Gift, Check, Heart, Sparkles, ChevronDown, ChevronUp, History, KeyRound, LocateFixed, Lightbulb, QrCode, RotateCcw, Search, Settings2, X, Home, MapPinned } from "lucide-react";
import { PlaceSheet } from "@/components/PlaceSheet";
import { CreatorAvatar, CreatorSheet } from "@/components/CreatorSheet";
import { MeSheet } from "@/components/MeSheet";
import { AddBusinessCard, BusinessDoor } from "@/components/MyBusinesses";
import { expiresLabel } from "@/lib/passes";
import { Intro, introSeen } from "@/components/Intro";
import { InstallPrompt } from "@/components/InstallPrompt";
import { VoiceButton, voiceAvailable } from "@/components/VoiceButton";
import { RadarMap, type RadarPoint } from "@/components/RadarMap";
import { NovedadesSheet, hasUnseen, markSeen } from "@/components/NovedadesSheet";
import { NeonStars, NeonWordmark, useNeon } from "@/components/NeonWordmark";
import { NavidadOverlay, NavidadStar, useNavidad } from "@/components/temporadas/Navidad";
import { NoticesBar, NoticesSheet, useNotices } from "@/components/Notices";
import { useSaved } from "@/lib/saved";
import { MOVING_QUERY } from "@/lib/vivir";
import { PlaceTile } from "@/components/PlaceTile";
import { FALLBACK, byId, placeConstellations } from "@/lib/constellations";
import { useBackLayers } from "@/lib/back-stack";
import { distanceM, formatDistance, useMyLocation, type LatLng } from "@/lib/geo";

/** Si no hay lugares con ubicación todavía: centro de Irapuato, solo para que el mapa abra en algún lado. */
/**
 * Centro de Villas de Irapuato. Fijo, no el promedio de los lugares:
 * así el radar siempre abre en Villas aunque haya pocos lugares o algunos estén lejos.
 */
const VILLAS: LatLng = { lat: 20.68732, lng: -101.4033 };
/** Más lejos que esto, tu ubicación no es "Villas" (estás en otra ciudad): el radar abre en Villas. */
const NEAR_M = 3_000;
/** Alto de la hoja de resultados sobre el mapa. */
const SHEET_PX = 340;
/** Hoja plegada: solo la barra con el conteo, para ver el mapa completo. */
const SHEET_FOLDED_PX = 72;

/**
 * Inicio de Villas: primero la pregunta (escrita o hablada) con tus búsquedas
 * frecuentes como atajo; luego el radar con lo que te queda más cerca.
 * me = null es un visitante sin llave: busca con límite y el contacto queda detrás de "Únete".
 */
export function HomePage({ me, creator }: { me: Me | null; creator: Creator }) {
  const guest = me === null;
  const neon = useNeon();
  // Easter egg de temporada (Guadalupe–Reyes). Aislado en components/temporadas.
  const navidad = useNavidad();
  const { data, isLoading } = useGetUniverse();
  const places = data?.places ?? [];
  const constellations = useMemo(() => placeConstellations(data?.constellations ?? []), [data]);
  const cById = useMemo(() => byId(constellations), [constellations]);
  const colorOf = (p: PlaceSummary) => (cById.get(p.constellation) ?? FALLBACK).color;

  const sky = useGetMySky({
    query: { queryKey: getGetMySkyQueryKey(), enabled: !guest, refetchOnWindowFocus: true, staleTime: 20_000 },
  });
  /** «Te lo paso»: regalos vivos, del que vence primero. */
  const passes = sky.data?.passes ?? [];
  const frequent = useGetFrequentSearches({
    query: { queryKey: getGetFrequentSearchesQueryKey(), staleTime: 5 * 60_000 },
  }).data;
  const news = useListNews({ query: { queryKey: getListNewsQueryKey(), refetchOnWindowFocus: true, staleTime: 60_000 } }).data ?? [];
  /** Lo último que publicó un comercio hoy: lo que hace que el inicio cambie cada día. */
  const latestNews = [...news].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;

  // ?ver=<lugar>: viene de un link compartido; abre el radar con ese lugar (y de ahí sigue explorando).
  const verInicial = useMemo(() => new URLSearchParams(window.location.search).get("ver"), []);
  const [screen, setScreen] = useState<"ask" | "radar">(verInicial ? "radar" : "ask");
  /** Radar mostrando solo lo que el vecino guardó. */
  const [savedOnly, setSavedOnly] = useState(false);
  const saved = useSaved(!guest);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(verInicial);
  useEffect(() => {
    if (verInicial) window.history.replaceState(null, "", window.location.pathname);
  }, [verInicial]);
  /** Lugar que se pidió «Ver en el mapa» desde su tarjeta. */
  const [focusId, setFocusId] = useState<string | null>(null);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [meOpen, setMeOpen] = useState(() => !guest && new URLSearchParams(window.location.search).has("credencial"));
  const [showIntro, setShowIntro] = useState(() => !introSeen());
  const [novedadesOpen, setNovedadesOpen] = useState(false);
  /** Avisos de la colonia: null = cerrado; "ver" o "reportar" = qué abre primero. */
  const [noticesOpen, setNoticesOpen] = useState<null | "ver" | "reportar">(null);
  const notices = useNotices(!guest);
  const [unseen, setUnseen] = useState(false);
  // Novedades del inicio: solo el día a día. Las casas nuevas se ven en Tu lugar en Villas.
  const dailyPlaces = useMemo(() => places.filter((p) => cById.get(p.constellation)?.isProperty !== true), [places, cById]);
  const dailyIds = useMemo(() => new Set(dailyPlaces.map((p) => p.id)), [dailyPlaces]);
  const dailyNews = useMemo(() => news.filter((n) => dailyIds.has(n.placeId)), [news, dailyIds]);
  useEffect(() => setUnseen(hasUnseen(dailyNews, dailyPlaces)), [dailyNews, dailyPlaces]);


  const inputRef = useRef<HTMLInputElement>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  useEffect(() => {
    if (!voiceError) return;
    const t = setTimeout(() => setVoiceError(null), 6000);
    return () => clearTimeout(t);
  }, [voiceError]);
  const hasVoice = useMemo(() => voiceAvailable(creator.aiEnabled), [creator.aiEnabled]);

  const search = useSearch({
    mutation: {
      onSuccess: (r) => {
        setResult(r);
        setSelectedId(null);
        inputRef.current?.blur();
        // Con algo que mostrar, directo al radar; sin nada, se queda en la pregunta con la salida a WhatsApp.
        if (r.matches.length > 0) {
          setSavedOnly(false);
          setScreen("radar");
        }
      },
    },
  });
  const run = (text?: string) => {
    const q = (text ?? query).trim();
    if (!q || search.isPending) return;
    setQuery(q);
    search.mutate({ data: { query: q, refine: false } });
  };
  const explore = () => {
    setResult(null);
    setSavedOnly(false);
    setSelectedId(null);
    setScreen("radar");
  };
  const openSaved = () => {
    setResult(null);
    setSavedOnly(true);
    setSelectedId(null);
    setScreen("radar");
  };
  const backToAsk = () => {
    setScreen("ask");
    setFocusId(null);
    setSavedOnly(false);
    setSelectedId(null);
  };

  // «Atrás» del celular o gesto de deslizar: cierra la capa de arriba en vez de salir de la app.
  const overlayOpen = !!selectedId || creatorOpen || meOpen || novedadesOpen || !!noticesOpen;
  useBackLayers((screen === "radar" ? 1 : 0) + (overlayOpen ? 1 : 0), () => {
    if (overlayOpen) {
      setSelectedId(null);
      setCreatorOpen(false);
      setMeOpen(false);
      setNovedadesOpen(false);
      setNoticesOpen(null);
    } else {
      backToAsk();
    }
  });

  // ---------------------------------------------------------- radar
  const geo = useMyLocation(screen === "radar");
  const villasCenter = VILLAS;
  const me_at = geo.state.status === "ok" && distanceM(geo.state.at, villasCenter) < NEAR_M ? geo.state.at : null;
  const farAway = geo.state.status === "ok" && !me_at;

  const shown = useMemo(() => {
    if (savedOnly) {
      const order = new Map(saved.ids.map((id, i) => [id, i]));
      return places.filter((p) => order.has(p.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    }
    // Bienes raíces viven aparte («Tu lugar en Villas»): explorar y buscar son para el día a día.
    const daily = places.filter((p) => cById.get(p.constellation)?.isProperty !== true);
    if (!result) return daily;
    const ids = new Set(result.matches.map((m) => m.placeId));
    return daily.filter((p) => ids.has(p.id));
  }, [places, result, savedOnly, saved.ids, cById]);
  // Casas que salieron en la búsqueda: no se listan aquí, se invita a verlas en su sección.
  const homeHits = result ? result.matches.filter((m) => cById.get(places.find((p) => p.id === m.placeId)?.constellation ?? "")?.isProperty).length : 0;
  const reasons = useMemo(() => new Map((result?.matches ?? []).map((m) => [m.placeId, m.reason])), [result]);

  // Lugares con ubicación: por distancia si sabemos dónde estás; si no, por relevancia o por nombre.
  const rank = useMemo(() => new Map((result?.matches ?? []).map((m, i) => [m.placeId, i])), [result]);
  const inVillas = shown.filter((p) => !p.outsideVillas);
  const withDistance = inVillas
    .filter((p): p is PlaceSummary & LatLng => p.lat != null && p.lng != null)
    .map((p) => ({ place: p, m: me_at ? distanceM(me_at, p) : null }))
    .sort((a, b) =>
      a.m !== null && b.m !== null
        ? a.m - b.m
        : result
          ? (rank.get(a.place.id) ?? 0) - (rank.get(b.place.id) ?? 0)
          : a.place.name.localeCompare(b.place.name, "es"),
    );
  // Casas y departamentos: en la lista, nunca en el radar.
  const isHome = (p: PlaceSummary) => cById.get(p.constellation)?.isProperty === true;
  const homes = inVillas
    .filter(isHome)
    .sort((a, b) => (result ? (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0) : a.name.localeCompare(b.name, "es")));
  // A domicilio: los que van a tu casa o aún no tienen ubicación. Sin punto en el mapa.
  const atHome = inVillas
    .filter((p) => (p.lat == null || p.lng == null) && !isHome(p))
    .sort((a, b) => (result ? (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0) : a.name.localeCompare(b.name, "es")));
  // Negocios de vecinos fuera de Villas: bloque aparte, sin punto en el radar, con su distancia a Villas.
  const outside = shown
    .filter((p) => p.outsideVillas)
    .map((p) => ({ place: p, m: p.lat != null && p.lng != null ? distanceM(villasCenter, { lat: p.lat, lng: p.lng }) : null }))
    .sort((a, b) => (result ? (rank.get(a.place.id) ?? 0) - (rank.get(b.place.id) ?? 0) : a.place.name.localeCompare(b.place.name, "es")));
  // Con búsqueda: UNA sola lista, del mejor match al peor (casa, café u oficio, todo junto).
  // Agrupar por tipo escondía un 90% de una casa debajo de un 50% de un café.
  const searching = !!result && !savedOnly;
  const scoreOf = useMemo(() => new Map((result?.matches ?? []).map((m) => [m.placeId, m.score])), [result]);
  const ranked = searching
    ? [...shown]
        .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
        .map((p) => {
          const at = p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null;
          const m = at ? distanceM(p.outsideVillas ? villasCenter : me_at ?? villasCenter, at) : null;
          return { place: p, m: p.outsideVillas || me_at ? m : null };
        })
    : [];
  const kindLabel = (p: PlaceSummary) =>
    p.outsideVillas
      ? `${p.category} · negocio de un vecino, afuera`
      : cById.get(p.constellation)?.isProperty
        ? p.zone ? `${p.category} · ${p.zone}` : p.category
        : p.kind === "oficio"
          ? `${p.category} · va a tu casa`
          : p.delivers && (p.lat == null || p.lng == null)
            ? `${p.category} · a domicilio`
            : p.category;
  const intro = searching && result?.mode === "ai" ? (result.intro ?? null) : null;

  // El lugar de «Ver en el mapa» se dibuja aunque no esté en la lista actual o esté fuera de Villas.
  const focused = focusId ? places.find((p) => p.id === focusId && p.lat != null && p.lng != null) : undefined;
  const points: RadarPoint[] = useMemo(() => {
    const pts = withDistance.map(({ place: p }) => ({ id: p.id, lat: p.lat, lng: p.lng, name: p.name, color: colorOf(p) }));
    if (focused && !pts.some((x) => x.id === focused.id)) {
      pts.push({ id: focused.id, lat: focused.lat!, lng: focused.lng!, name: focused.name, color: colorOf(focused) });
    }
    return pts;
  }, [shown, cById, focused?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const showOnMap = (id: string) => {
    setSelectedId(null);
    setFocusId(id);
    setScreen("radar");
    setSheetOpen(false);
  };

  // Explorar (sin búsqueda): agrupado por constelación, en el orden del panel.
  // Dentro de cada grupo: lo más cercano primero (o por nombre sin tu ubicación), luego lo que va a domicilio,
  // las casas separadas en venta y renta, y al final lo de vecinos que está fuera de Villas.
  const exploring = !result && !savedOnly;
  const groupOf = (p: PlaceSummary) => (cById.has(p.constellation) ? p.constellation : FALLBACK.id);
  const groups = exploring
    ? [...constellations, FALLBACK]
        .map((c) => ({
          c,
          near: withDistance.filter(({ place: p }) => groupOf(p) === c.id),
          home: atHome.filter((p) => groupOf(p) === c.id),
          houses: byOperation(homes.filter((p) => groupOf(p) === c.id)),
          out: outside.filter(({ place: p }) => groupOf(p) === c.id),
        }))
        .map((g) => ({ ...g, total: g.near.length + g.home.length + g.houses.reduce((n, s) => n + s.items.length, 0) + g.out.length }))
        .filter((g) => g.total > 0)
    : [];
  const jumpTo = (id: string) => document.getElementById(`grupo-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  // La hoja crece con los resultados hasta SHEET_PX; con uno solo, el mapa se ve más.
  const rows = withDistance.length + atHome.length + homes.length + outside.length;
  const [sheetOpen, setSheetOpen] = useState(true);
  // Cada búsqueda nueva vuelve a mostrar la lista.
  useEffect(() => {
    setSheetOpen(true);
    setFocusId(null);
  }, [result?.searchId]);
  const sheetFull = Math.min(SHEET_PX, 92 + Math.max(rows, 1) * 69 + (intro ? 96 : 0) + (exploring ? groups.length * 36 + 48 : (atHome.length ? 36 : 0) + (homes.length ? 36 : 0)) + (!exploring && outside.length ? 56 : 0));
  // Alto que el vecino eligió arrastrando el borde (null = automático según resultados).
  const [snapH, setSnapH] = useState<number | null>(null);
  // Alto en vivo mientras arrastra.
  const [dragH, setDragH] = useState<number | null>(null);
  const settledH = sheetOpen ? (snapH ?? sheetFull) : SHEET_FOLDED_PX;
  const sheetH = dragH ?? settledH;
  const drag = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  /** Paradas: plegada, 1/4, 1/2 y casi pantalla completa (deja ver la barra de búsqueda). */
  const sheetStops = () => {
    const vh = window.innerHeight;
    return [SHEET_FOLDED_PX, Math.round(vh * 0.25), Math.round(vh * 0.5), vh - 84].filter((h, i, a) => i === 0 || h > a[i - 1]!);
  };
  const onSheetDown = (e: RPointerEvent) => {
    drag.current = { y: e.clientY, h: settledH, moved: false };
    dragged.current = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onSheetMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.y - e.clientY;
    if (!d.moved && Math.abs(dy) < 6) return;
    d.moved = true;
    const stops = sheetStops();
    setDragH(Math.min(stops.at(-1)!, Math.max(SHEET_FOLDED_PX, d.h + dy)));
  };
  const onSheetUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved || dragH === null) return;
    dragged.current = true;
    const nearest = sheetStops().reduce((best, h) => (Math.abs(h - dragH) < Math.abs(best - dragH) ? h : best));
    setDragH(null);
    if (nearest === SHEET_FOLDED_PX) {
      setSheetOpen(false);
    } else {
      setSheetOpen(true);
      setSnapH(nearest);
    }
  };

  // ---------------------------------------------------------- atajos
  const shortcuts = useMemo(() => {
    // Atajos del día a día: lo de casas vive en Tu lugar en Villas.
    const daily = (qs: string[]) => qs.filter((q) => !MOVING_QUERY.test(q));
    const mine = daily(frequent?.mine ?? []);
    if (mine.length >= 3) return { title: "Tus búsquedas frecuentes", items: mine.slice(0, 4) };
    const merged = [...new Set([...mine, ...daily(frequent?.barrio ?? [])])].slice(0, 4);
    if (merged.length) return { title: mine.length ? "Tus búsquedas y las de Villas" : "Lo más buscado en Villas", items: merged };
    // Villas recién empezando: los giros con más lugares.
    const count = new Map<string, number>();
    for (const p of dailyPlaces) count.set(p.category, (count.get(p.category) ?? 0) + 1);
    const cats = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c]) => c);
    return { title: "Para empezar", items: cats };
  }, [frequent, dailyPlaces]);

  const firstName = creator.name.split(" ")[0] ?? creator.name;
  const meFirst = me ? (me.name.trim().split(/\s+/)[0] ?? me.name) : "Tú";
  const noResults = result && result.matches.length === 0 && screen === "ask";
  // Tu lugar en Villas vive en «Tu cuenta», no a la vista. Solo sale en el inicio si alguien le ofreció una casa.
  const myWish = useGetMyHomeWish({ query: { queryKey: getGetMyHomeWishQueryKey(), enabled: !guest, staleTime: 60_000 } }).data?.wish;
  const pendingOffers = myWish?.offers.filter((o) => o.status === "sent").length ?? 0;
  const vivirChip = pendingOffers === 0 ? null : pendingOffers === 1 ? "Te ofrecieron una casa" : `Te ofrecieron ${pendingOffers} casas`;
  const tooManyGuestSearches = search.isError && (search.error as { status?: number } | null)?.status === 429;

  const status = (
    <div className="mt-3 min-h-5 text-center text-sm text-muted" aria-live="polite">
      {search.isPending && "Buscando…"}
      {tooManyGuestSearches && (
        <span className="text-casas">Llegaste al límite de búsquedas sin cuenta. Pide entrar para seguir.</span>
      )}
      {search.isError && !tooManyGuestSearches && <span className="text-alert">No pude buscar. Revisa tu conexión.</span>}
      {voiceError && !search.isPending && <span className="text-alert">{voiceError}</span>}
    </div>
  );

  const bell = (
    <button
      onClick={() => {
        setNovedadesOpen(true);
        markSeen();
        setUnseen(false);
      }}
      className="relative grid h-12 w-12 place-items-center rounded-full border border-white/10 bg-panel/80"
      aria-label={unseen ? "Novedades (hay nuevas)" : "Novedades"}
    >
      <Bell size={20} className="text-muted" />
      {unseen && <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-space bg-me" aria-hidden />}
    </button>
  );

  return (
    <div className="relative h-full overflow-hidden">
      {screen === "ask" ? (
        <div className="relative flex h-full flex-col">
          <div className="sky" aria-hidden />
          <NeonStars on={neon.on} />
          {navidad.disponible && <NavidadStar on={navidad.on} onToggle={navidad.toggle} />}
          {navidad.on && <NavidadOverlay vuelta={navidad.vuelta} />}
          <header className="pt-safe relative z-10 mx-auto flex w-full max-w-lg items-center gap-2 px-4 pt-3">
            <NeonWordmark on={neon.on} flick={neon.flick} onToggle={neon.toggle} festive={navidad.on} />
            {bell}
            {!guest && <BusinessDoor isAdmin={me?.role === "admin"} onMany={() => setMeOpen(true)} />}
            <CreatorAvatar creator={creator} onClick={() => setCreatorOpen(true)} />
          </header>
          <NoticesBar notices={notices} onOpen={() => setNoticesOpen("ver")} />

          <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5">
            <h1 className="text-[40px] font-light leading-tight">
              ¿Qué necesitas
              <br />
              <span className="font-black">hoy</span>?
            </h1>

            <form
              className="mt-6 flex items-center gap-2 rounded-full border border-white/10 bg-panel/90 py-1.5 pl-4 pr-1.5 shadow-xl focus-within:border-primary"
              onSubmit={(e) => {
                e.preventDefault();
                run();
              }}
              role="search"
            >
              <Search size={18} className="shrink-0 text-muted" aria-hidden />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (result) setResult(null);
                }}
                placeholder={listening ? "Te escucho…" : guest ? "Tacos, café, farmacia…" : "Plomero, tacos, farmacia…"}
                aria-label="Buscar en Villas"
                enterKeyHint="search"
                maxLength={400}
                className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-muted/70"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setResult(null);
                  }}
                  className="rounded-full p-2 text-muted hover:bg-white/10"
                  aria-label="Borrar"
                >
                  <X size={18} />
                </button>
              )}
            </form>

            {hasVoice && (
              <div className="mt-6 flex flex-col items-center gap-2">
                <VoiceButton
                  size="lg"
                  serverAi={creator.aiEnabled}
                  onPartial={setQuery}
                  onError={setVoiceError}
                  onListening={setListening}
                  onText={(t) => {
                    setQuery(t);
                    run(t);
                  }}
                />
                <span className="text-xs text-muted">{listening ? "Te escucho… toca para terminar" : "o dímelo"}</span>
              </div>
            )}

            {status}

            {latestNews && !noResults && (
              <div className="mt-4 flex items-stretch gap-2">
                <button
                  onClick={() => setSelectedId(latestNews.placeId)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-ai/40 bg-panel/80 p-3 text-left"
                >
                  <PlaceTile
                    size={40}
                    color={(cById.get(latestNews.constellation) ?? FALLBACK).color}
                    category={places.find((p) => p.id === latestNews.placeId)?.category ?? ""}
                    name={latestNews.placeName}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-ai">
                      <Sparkles size={12} aria-hidden /> Hoy en Villas · {latestNews.placeName}
                    </span>
                    <span className="line-clamp-2 block text-[15px] font-bold leading-snug">{latestNews.text}</span>
                  </span>
                </button>
                {news.length > 1 && (
                  <button
                    onClick={() => {
                      setNovedadesOpen(true);
                      markSeen();
                      setUnseen(false);
                    }}
                    className="shrink-0 rounded-2xl border border-white/10 bg-panel/80 px-3 text-sm font-bold text-ai"
                    aria-label={`Ver ${news.length - 1} novedades más`}
                  >
                    +{news.length - 1}
                  </button>
                )}
              </div>
            )}

            {passes[0] && !noResults && !result && (
              <div className="mt-3 flex items-stretch gap-2">
                <button
                  onClick={() => setSelectedId(passes[0]!.toPlaceId)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-[#E6C882]/50 bg-[#E6C882]/10 p-3 text-left"
                >
                  <Gift size={22} className="shrink-0 text-[#E6C882]" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block text-[15px] font-bold leading-snug text-[#E6C882]">
                      {passes[0].offer} en {passes[0].toPlaceName}
                    </span>
                    {/* Lo urgente es la fecha; «de parte de» va en la tarjeta y en tu cuenta. */}
                    <span className="block text-xs text-muted">Regalo · {expiresLabel(passes[0].expiresAt)}</span>
                  </span>
                </button>
                {passes.length > 1 && (
                  <button
                    onClick={() => setMeOpen(true)}
                    className="shrink-0 rounded-2xl border border-white/10 bg-panel/80 px-3 text-sm font-bold text-[#E6C882]"
                    aria-label={`Ver ${passes.length - 1} regalos más`}
                  >
                    +{passes.length - 1}
                  </button>
                )}
              </div>
            )}

            {noResults && result?.blocked && (
              <div className="mt-6 rounded-2xl border border-[#ffabab]/40 bg-[#ffabab]/10 p-4 text-[15px] leading-snug" role="alert">
                {result.intro}
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setResult(null);
                    setTimeout(() => inputRef.current?.focus(), 50);
                  }}
                  className="mt-3 block min-h-11 font-bold text-primary"
                >
                  Buscar otra cosa
                </button>
              </div>
            )}

            {noResults && result && !result.blocked && result.intro && (
              <p className="mt-6 rounded-2xl border border-[#c38cf3]/30 bg-[#c38cf3]/10 p-4 text-[15px] leading-snug">{result.intro}</p>
            )}

            {noResults && result && !result.blocked && (
              <NoResults
                key={result.searchId}
                query={query}
                searchId={result.searchId}
                creatorFirst={firstName}
                canOffer={!guest}
                alsoSearched={result.alsoSearched ?? 0}
                onRetry={() => {
                  setQuery("");
                  setResult(null);
                  setTimeout(() => inputRef.current?.focus(), 50);
                }}
              />
            )}

            {!noResults && shortcuts.items.length > 0 && (
              <section className="mt-6" aria-label={shortcuts.title}>
                <h2 className="text-center text-xs font-bold tracking-widest text-muted">{shortcuts.title.toUpperCase()}</h2>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {shortcuts.items.map((s) => (
                    <button
                      key={s}
                      onClick={() => run(s)}
                      disabled={search.isPending}
                      className="flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-panel/60 px-4 text-[15px] hover:border-primary"
                    >
                      <History size={15} className="text-muted" aria-hidden />
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {guest && !noResults && (
              <Link
                href="/vivir"
                className="mt-6 flex items-center gap-3 rounded-2xl border border-casas/50 bg-casas/10 p-3.5 text-left"
              >
                <Home size={24} className="shrink-0 text-casas" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-black text-casas">¿Buscas casa en Villas?</span>
                  <span className="block text-xs text-muted">Cuéntanos cómo la quieres y te la ofrecen.</span>
                </span>
              </Link>
            )}

            {guest && (
              <div className="mt-5 flex justify-center">
                <Link
                  href="/unirme"
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-panel/80 px-3 py-1.5 text-xs font-bold text-primary"
                >
                  <KeyRound size={13} /> Vista previa · Pide entrar para ver contactos
                </Link>
              </div>
            )}
          </main>

          <nav className="pb-safe relative z-10 mx-auto w-full max-w-lg px-4 pb-4">
            {!guest && !showIntro && !meOpen && <InstallPrompt />}
            <button
              onClick={explore}
              className="mx-auto flex min-h-12 items-center justify-center gap-2 px-4 text-[15px] font-bold text-primary"
            >
              <LocateFixed size={18} /> o explora lo que hay cerca
            </button>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              {/* Visitantes ya tienen la tarjeta «¿Buscas casa en Villas?» arriba. */}
              {vivirChip && (
                <Link href="/vivir" className="flex items-center gap-2 rounded-full border border-casas/40 bg-panel/90 px-4 py-2.5 text-sm font-bold text-casas">
                  <Home size={16} /> {vivirChip}
                </Link>
              )}
              {!guest && (
                <button onClick={openSaved} className="flex items-center gap-2 rounded-full border border-white/10 bg-panel/90 px-4 py-2.5 text-sm font-bold">
                  <Bookmark size={16} /> Guardados{saved.ids.length > 0 && <span className="text-casas">{saved.ids.length}</span>}
                </button>
              )}
              {!guest && (
                <button onClick={() => setMeOpen(true)} className="flex items-center gap-2 rounded-full border border-white/10 bg-panel/90 px-4 py-2.5 text-sm font-bold">
                  <QrCode size={16} /> Credencial
                </button>
              )}
              {me?.role === "admin" && (
                <Link href="/panel" className="flex items-center gap-2 rounded-full border border-white/10 bg-panel/90 px-4 py-2.5 text-sm font-bold">
                  <Settings2 size={16} /> Panel
                </Link>
              )}
            </div>
          </nav>
        </div>
      ) : (
        <div className="relative h-full">
          <RadarMap
            center={me_at ?? villasCenter}
            me={me_at}
            points={points}
            selectedId={selectedId ?? focusId}
            onSelect={setSelectedId}
            focus={focused ? { id: focused.id, lat: focused.lat!, lng: focused.lng! } : null}
            bottomInset={settledH}
            fitKey={savedOnly ? `guardados-${saved.ids.length}` : (result?.searchId ?? "todo")}
          />

          <header className="pt-safe pointer-events-none absolute inset-x-0 top-0 z-10 px-3 pt-3">
            <div className="pointer-events-auto mx-auto flex max-w-lg items-center gap-2">
              <button onClick={backToAsk} className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/10 bg-panel/95 shadow-lg" aria-label="Regresar a la pregunta">
                <ArrowLeft size={20} />
              </button>
              <button
                onClick={() => {
                  backToAsk();
                  setTimeout(() => inputRef.current?.focus(), 50);
                }}
                className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full border border-white/10 bg-panel/95 px-4 text-left shadow-lg"
                aria-label="Cambiar búsqueda"
              >
                <Search size={16} className="shrink-0 text-muted" aria-hidden />
                <span className={`truncate ${result || savedOnly ? "font-bold" : "text-muted"}`}>
                  {savedOnly ? "Tus guardados" : result ? query : "Todo lo cercano"}
                </span>
              </button>
              {bell}
            </div>
            {(geo.state.status === "denied" || geo.state.status === "unavailable" || farAway) && (
              <div className="pointer-events-auto mx-auto mt-2 flex max-w-lg items-center gap-2 rounded-2xl border border-white/10 bg-panel/95 px-3 py-2 text-xs text-muted shadow-lg">
                <LocateFixed size={14} className="shrink-0" />
                <span className="flex-1">
                  {farAway
                    ? "Estás lejos de Villas: el radar te muestra Villas, sin distancias."
                    : "Sin tu ubicación no puedo decirte a cuántos metros está cada lugar."}
                </span>
                {!farAway && (
                  <button onClick={geo.request} className="shrink-0 font-bold text-primary">
                    Activar
                  </button>
                )}
              </div>
            )}
          </header>

          <section
            aria-label="Resultados"
            className="pb-safe absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-lg flex-col rounded-t-3xl border-t border-white/10 bg-panel/[0.97] shadow-2xl"
            style={{ height: sheetH, transition: dragH === null ? "height 220ms ease" : "none" }}
          >
            <button
              type="button"
              onPointerDown={onSheetDown}
              onPointerMove={onSheetMove}
              onPointerUp={onSheetUp}
              onPointerCancel={onSheetUp}
              onClick={() => {
                // Al soltar un arrastre también llega un clic: ese no cuenta.
                if (dragged.current) {
                  dragged.current = false;
                  return;
                }
                setSheetOpen((o) => !o);
              }}
              aria-expanded={sheetOpen}
              aria-controls="lista-resultados"
              className="flex w-full touch-none select-none flex-col px-5 pb-2 pt-3 text-left"
              title="Arrastra para ajustar el tamaño de la lista"
            >
              <span className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-white/30" aria-hidden />
              <span className="flex w-full items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm text-muted">
                  {isLoading
                    ? "Cargando…"
                    : exploring
                      ? `${shown.length} ${shown.length === 1 ? "lugar" : "lugares"}${me_at ? ", lo más cerca primero" : ""}`
                      : searching
                        ? shown.length === 0 && homeHits > 0
                          ? "Lo que buscas está en Tu lugar en Villas"
                          : `${shown.length} ${shown.length === 1 ? "resultado" : "resultados"}, del mejor match al menor`
                      : `${withDistance.length} ${withDistance.length === 1 ? "lugar" : "lugares"}${homes.length ? `, ${homes.length} ${homes.length === 1 ? "casa" : "casas"}` : ""}${atHome.length ? `, ${atHome.length} a domicilio` : ""}${outside.length ? `, ${outside.length} fuera de Villas` : ""}${me_at ? ", por distancia" : ""}`}
                </span>
                <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-bold text-primary">
                  {sheetOpen ? "Ver mapa" : "Ver lista"}
                  {sheetOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronUp size={16} aria-hidden />}
                </span>
              </span>
            </button>
            <ul id="lista-resultados" hidden={sheetH <= SHEET_FOLDED_PX + 8} className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
              {exploring ? (
                <>
                  {groups.length > 1 && (
                    <li className="sticky top-0 z-10 -mx-5 bg-panel px-5 pb-2">
                      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" aria-label="Ir a una categoría">
                        {groups.map((g) => (
                          <button
                            key={g.c.id}
                            type="button"
                            onClick={() => jumpTo(g.c.id)}
                            className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold"
                          >
                            <span className="h-2 w-2 rounded-full" style={{ background: g.c.color }} aria-hidden />
                            {g.c.name}
                            <span className="font-normal text-muted">{g.total}</span>
                          </button>
                        ))}
                      </div>
                    </li>
                  )}
                  {groups.map((g) => (
                    <li key={g.c.id} id={`grupo-${g.c.id}`} className="scroll-mt-12 pt-3">
                      <h3 className="flex items-center gap-1.5 pb-1 text-xs font-bold uppercase tracking-widest" style={{ color: g.c.color }}>
                        <span className="h-2 w-2 rounded-full" style={{ background: g.c.color }} aria-hidden />
                        {g.c.name}
                        {g.c.hint && <span className="truncate font-normal normal-case tracking-normal text-muted">· {g.c.hint}</span>}
                      </h3>
                      <ul>
                        {g.near.map(({ place: p, m }) => (
                          <ResultRow
                            key={p.id}
                            place={p}
                            color={g.c.color}
                            right={m !== null ? formatDistance(m) : null}
                            reason={null}
                            selected={selectedId === p.id}
                            onClick={() => setSelectedId(p.id)}
                          />
                        ))}
                        {g.home.map((p) => (
                          <ResultRow
                            key={p.id}
                            place={p}
                            color={g.c.color}
                            right={null}
                            reason={null}
                            selected={selectedId === p.id}
                            onClick={() => setSelectedId(p.id)}
                            sub={p.kind === "oficio" ? `${p.category} · va a tu casa` : p.delivers ? `${p.category} · a domicilio` : p.category}
                          />
                        ))}
                        {g.houses.map((s) => (
                          <li key={s.key}>
                            {s.label && <SubHead>{s.label}</SubHead>}
                            <ul>
                              {s.items.map((p) => (
                                <ResultRow
                                  key={p.id}
                                  place={p}
                                  color={g.c.color}
                                  right={null}
                                  reason={null}
                                  selected={selectedId === p.id}
                                  onClick={() => setSelectedId(p.id)}
                                  sub={p.zone ? `${p.category} · ${p.zone}` : p.category}
                                />
                              ))}
                            </ul>
                          </li>
                        ))}
                        {g.out.length > 0 && (
                          <li>
                            <SubHead>Negocios de vecinos, afuera de Villas</SubHead>
                            <ul>
                              {g.out.map(({ place: p, m }) => (
                                <ResultRow
                                  key={p.id}
                                  place={p}
                                  color={g.c.color}
                                  right={m !== null ? formatDistance(m) : null}
                                  reason={null}
                                  selected={selectedId === p.id}
                                  onClick={() => setSelectedId(p.id)}
                                  sub={p.zone ?? p.category}
                                />
                              ))}
                            </ul>
                          </li>
                        )}
                      </ul>
                    </li>
                  ))}
                </>
              ) : searching ? (
                <>
                  {intro && (
                    <li className="mb-2 rounded-2xl border border-[#c38cf3]/30 bg-[#c38cf3]/10 p-3 text-[15px] leading-snug">
                      <span className="mb-1 flex items-center gap-1.5 text-xs font-bold tracking-widest text-[#c38cf3]">
                        <Sparkles size={13} aria-hidden /> PARA TU BÚSQUEDA
                      </span>
                      {intro}
                    </li>
                  )}
                  {ranked.map(({ place: p, m }) => {
                    const sc = scoreOf.get(p.id);
                    return (
                      <ResultRow
                        key={p.id}
                        place={p}
                        color={colorOf(p)}
                        right={result?.mode === "ai" && sc != null ? `${Math.round(sc * 100)}%` : m !== null ? formatDistance(m) : null}
                        reason={reasons.get(p.id) ?? null}
                        selected={selectedId === p.id}
                        onClick={() => setSelectedId(p.id)}
                        sub={kindLabel(p)}
                      />
                    );
                  })}
                  {(homeHits > 0 || MOVING_QUERY.test(query)) && (
                    <li className="pt-3">
                      <Link
                        href="/vivir"
                        className="flex items-center gap-3 rounded-2xl border border-casas/50 bg-casas/10 p-3 text-left"
                      >
                        <Home size={22} className="shrink-0 text-casas" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-black text-casas">
                            {homeHits > 0
                              ? `${homeHits === 1 ? "Uno va" : `${homeHits} van`} con lo que buscas`
                              : guest
                                ? "¿Buscas casa en Villas?"
                                : "¿Te cambias de casa?"}
                          </span>
                          <span className="block text-xs text-muted">
                            {homeHits > 0 ? "Míralos en Tu lugar en Villas." : "Cuéntanos cómo la quieres y te la ofrecen."}
                          </span>
                        </span>
                      </Link>
                    </li>
                  )}
                  {!isLoading && ranked.length === 0 && !intro && homeHits === 0 && (
                    <li className="py-6 text-center text-sm text-muted">
                      No encontré nada así. Prueba con otras palabras.
                    </li>
                  )}
                </>
              ) : (
                <>
              {withDistance.map(({ place: p, m }) => (
                <ResultRow
                  key={p.id}
                  place={p}
                  color={colorOf(p)}
                  right={m !== null ? formatDistance(m) : null}
                  reason={reasons.get(p.id) ?? null}
                  selected={selectedId === p.id}
                  onClick={() => setSelectedId(p.id)}
                />
              ))}
              {homes.length > 0 && (
                <li className="pt-4">
                  <h3 className="flex items-center gap-1.5 pb-1 text-xs font-bold tracking-widest text-casas">
                    <Home size={13} aria-hidden /> CASAS Y DEPAS
                  </h3>
                  {byOperation(homes).map((s) => (
                    <div key={s.key}>
                      {s.label && <SubHead>{s.label}</SubHead>}
                      <ul>
                        {s.items.map((p) => (
                          <ResultRow
                            key={p.id}
                            place={p}
                            color={colorOf(p)}
                            right={null}
                            reason={reasons.get(p.id) ?? null}
                            selected={selectedId === p.id}
                            onClick={() => setSelectedId(p.id)}
                            sub={p.zone ? `${p.category} · ${p.zone}` : p.category}
                          />
                        ))}
                      </ul>
                    </div>
                  ))}
                </li>
              )}
              {atHome.length > 0 && (
                <li className="pt-4">
                  <h3 className="flex items-center gap-1.5 pb-1 text-xs font-bold tracking-widest text-confianza">
                    <Home size={13} aria-hidden /> A DOMICILIO
                  </h3>
                  <ul>
                    {atHome.map((p) => (
                      <ResultRow
                        key={p.id}
                        place={p}
                        color={colorOf(p)}
                        right={null}
                        reason={reasons.get(p.id) ?? null}
                        selected={selectedId === p.id}
                        onClick={() => setSelectedId(p.id)}
                        sub={p.kind === "oficio" ? "Va a tu casa" : p.delivers ? "Entrega a domicilio" : "Sin ubicación en el mapa"}
                      />
                    ))}
                  </ul>
                </li>
              )}
                </>
              )}
              {!exploring && !searching && outside.length > 0 && (
                <li className="pt-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-widest text-[#c38cf3]">
                    <MapPinned size={13} aria-hidden /> FUERA DE VILLAS
                  </h3>
                  <p className="pb-1 text-xs text-muted">Están afuera del fraccionamiento, pero sus dueños viven en Villas.</p>
                  <ul>
                    {outside.map(({ place: p, m }) => (
                      <ResultRow
                        key={p.id}
                        place={p}
                        color={colorOf(p)}
                        right={m !== null ? formatDistance(m) : null}
                        reason={reasons.get(p.id) ?? null}
                        selected={selectedId === p.id}
                        onClick={() => setSelectedId(p.id)}
                        sub={p.zone ? `Negocio de un vecino · en ${p.zone}` : "Negocio de un vecino"}
                      />
                    ))}
                  </ul>
                </li>
              )}
              {!isLoading && shown.length === 0 && savedOnly && (
                <li className="py-6 text-center text-sm text-muted">
                  Aún no guardas nada. Abre un lugar y toca «Guardar para después».
                </li>
              )}
              {!isLoading && shown.length === 0 && !savedOnly && (
                <li className="py-6 text-center text-sm text-muted">
                  Aún no hay lugares. {me?.role === "admin" ? "Dalos de alta desde el panel." : `${firstName} está sumando los primeros.`}
                </li>
              )}
            </ul>
          </section>
        </div>
      )}

      {selectedId && (
        <PlaceSheet
          key={selectedId}
          placeId={selectedId}
          searchId={result?.searchId ?? null}
          match={
            result?.mode === "ai"
              ? (() => {
                  const m = result.matches.find((x) => x.placeId === selectedId);
                  return m ? { score: m.score, reason: m.reason ?? null } : null;
                })()
              : null
          }
          constellations={cById}
          creatorName={creator.name}
          creatorWhatsapp={creator.whatsapp}
          meName={me?.name ?? ""}
          isAdmin={me?.role === "admin"}
          onClose={() => setSelectedId(null)}
          onShowOnMap={showOnMap}
        />
      )}
      {novedadesOpen && (
        <NovedadesSheet
          news={dailyNews}
          places={dailyPlaces}
          constellations={cById}
          onOpen={(id) => {
            setNovedadesOpen(false);
            setSelectedId(id);
          }}
          onClose={() => setNovedadesOpen(false)}
        />
      )}
      {noticesOpen && me && (
        <NoticesSheet
          notices={notices}
          myZone={me.zone}
          creatorFirst={firstName}
          startReporting={noticesOpen === "reportar"}
          onClose={() => setNoticesOpen(null)}
        />
      )}
      {showIntro && <Intro creator={creator} guest={guest} onDone={() => setShowIntro(false)} />}
      {creatorOpen && <CreatorSheet creator={creator} onClose={() => setCreatorOpen(false)} />}
      {meOpen && me && (
        <MeSheet
          me={me}
          creatorFirstName={firstName}
          memberCode={sky.data?.memberCode ?? null}
          passes={passes}
          badges={sky.data?.badges ?? []}
          nextBadge={sky.data?.nextBadge ?? null}
          onOpenPlace={(id) => {
            setMeOpen(false);
            setSelectedId(id);
          }}
          onReport={() => {
            setMeOpen(false);
            setNoticesOpen("reportar");
          }}
          onClose={() => setMeOpen(false)}
        />
      )}
    </div>
  );
}

/**
 * Sin resultados: no se manda al vecino a escribirle al creador. Se le ofrece
 * dejarle una recomendación o propuesta (queda en Panel → Búsquedas) o buscar otra cosa.
 */
function NoResults({
  query,
  searchId,
  creatorFirst,
  onRetry,
  canOffer = false,
  alsoSearched = 0,
}: {
  query: string;
  searchId: string;
  creatorFirst: string;
  onRetry: () => void;
  /** Vecino con cuenta: si nadie lo ofrece, quizá él sí (el mejor momento para descubrir que puede sumarse). */
  canOffer?: boolean;
  /** Otros vecinos que buscaron algo así sin encontrarlo: lo que falta en Villas. */
  alsoSearched?: number;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const send = useSendSearchSuggestion();
  if (send.isSuccess) {
    return (
      <div className="sheet-enter mt-2 rounded-2xl border border-confianza/40 bg-panel/95 p-4 text-sm shadow-xl">
        <p className="flex items-center gap-2 font-bold">
          <Check size={18} className="text-confianza" /> Gracias, {creatorFirst} lo revisa.
        </p>
        <button onClick={onRetry} className="mt-3 inline-flex min-h-11 items-center gap-2 font-bold text-primary">
          <RotateCcw size={16} /> Buscar otra cosa
        </button>
      </div>
    );
  }
  return (
    <div className="sheet-enter mt-2 rounded-2xl border border-primary/40 bg-panel/95 p-4 text-sm shadow-xl">
      <p>
        No encontré nada para <b>«{query}»</b> en Villas.
      </p>
      {alsoSearched > 0 && (
        <p className="mt-1 text-xs text-casas">
          {alsoSearched === 1 ? "Otro vecino también lo buscó." : `Otros ${alsoSearched} vecinos también lo buscaron.`} Entre más lo pidan, más fácil es traerlo a Villas.
        </p>
      )}
      {open ? (
        <form
          className="mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim().length >= 3) send.mutate({ id: searchId, data: { text: text.trim() } });
          }}
        >
          <label htmlFor="sugerencia" className="mb-1.5 block text-xs font-bold text-muted">
            Tu recomendación o propuesta para {creatorFirst}
          </label>
          <textarea
            id="sugerencia"
            autoFocus
            rows={3}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ej. La señora Lupe de Privada Encino hace pasteles por encargo"
            className="w-full rounded-xl border border-white/15 bg-space-2 px-3 py-2 text-[15px] outline-none focus:border-primary"
          />
          {send.isError && <p className="mt-1 text-alert">No se pudo enviar. Intenta otra vez.</p>}
          <div className="mt-2 flex gap-2">
            <button disabled={send.isPending || text.trim().length < 3} className="min-h-11 rounded-full bg-primary px-5 font-bold text-space disabled:opacity-50">
              {send.isPending ? "Enviando…" : "Enviar"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="min-h-11 px-3 text-muted">
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <button onClick={() => setOpen(true)} className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 font-bold text-space">
            <Lightbulb size={16} /> Recomendar o proponer a {creatorFirst}
          </button>
          <button onClick={onRetry} className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 px-4 font-bold">
            <RotateCcw size={16} /> Intentar otra búsqueda
          </button>
          {canOffer && <AddBusinessCard compact />}
        </div>
      )}
    </div>
  );
}

/** Casas y departamentos separados en venta y renta (las demás, al final sin título). */
function byOperation(list: PlaceSummary[]) {
  return [
    { key: "venta", label: "En venta", items: list.filter((p) => p.operation === "venta") },
    { key: "renta", label: "En renta", items: list.filter((p) => p.operation === "renta") },
    { key: "otro", label: null, items: list.filter((p) => p.operation !== "venta" && p.operation !== "renta") },
  ].filter((s) => s.items.length > 0);
}

/** Subtítulo dentro de un grupo de la lista. */
function SubHead({ children }: { children: React.ReactNode }) {
  return <p className="pt-3 text-[11px] font-bold uppercase tracking-widest text-muted">{children}</p>;
}

function ResultRow({
  place,
  color,
  right,
  reason,
  selected,
  onClick,
  sub,
}: {
  place: PlaceSummary;
  color: string;
  right: string | null;
  reason: string | null;
  selected: boolean;
  onClick: () => void;
  sub?: string;
}) {
  return (
    <li>
      <button
        onClick={onClick}
        className={`flex w-full items-center gap-3 border-b border-white/5 py-3 text-left ${selected ? "bg-white/5" : ""}`}
      >
        <PlaceTile color={color} category={place.category} name={place.name} coverUrl={place.coverUrl} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{place.name}</span>
          <span className="flex items-center gap-2 text-sm text-muted">
            <span className="truncate">{reason ?? sub ?? place.category}</span>
            {place.endorsementCount > 0 && (
              <span
                className="flex shrink-0 items-center gap-0.5 font-bold text-alert"
                aria-label={`${place.endorsementCount} ${place.endorsementCount === 1 ? "vecino lo recomienda" : "vecinos lo recomiendan"}`}
              >
                <Heart size={13} fill="currentColor" aria-hidden /> {place.endorsementCount}
              </span>
            )}
          </span>
        </span>
        {right && <span className="shrink-0 text-[15px] font-bold">{right}</span>}
      </button>
    </li>
  );
}
