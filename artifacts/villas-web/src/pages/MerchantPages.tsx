/**
 * Modo comercio: el teléfono del negocio registra visitas de vecinos.
 * El comercio no instala nada: apunta la cámara normal de su celular al QR
 * de la credencial y el link abre aquí, ya con su sesión de comercio.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useMerchantLogin,
  useGetMerchantMe,
  useGetCreator,
  getGetCreatorQueryKey,
  getGetMerchantMeQueryKey,
  useMerchantLookupMember,
  getMerchantLookupMemberQueryKey,
  useMerchantRecordVisit,
  useMerchantChangePass,
  type MerchantPass,
  merchantPublishNews,
  merchantRemoveNews,
  getListNewsQueryKey,
  getGetUniverseQueryKey,
  type VisitResult,
  useMerchantGetCatalog,
  getMerchantGetCatalogQueryKey,
  useMerchantGetProfile,
  getMerchantGetProfileQueryKey,
  useGetMe,
  getGetMeQueryKey,
  useMerchantLogout,
  useMerchantPassLedger,
  getMerchantPassLedgerQueryKey,
} from "@workspace/api-client-react";
import { NewsComposer } from "@/components/NewsComposer";
import { ShareButton } from "@/components/PlaceSheet";
import { ArrowRightLeft, Camera, Check, Gift, Handshake, Store, Star, User } from "lucide-react";
import { Shell, errorMessage } from "@/pages/AccessPages";
import { InstallPrompt } from "@/components/InstallPrompt";
import { HomesOfferer } from "@/components/HomesOfferer";
import { CatalogEditor } from "@/components/CatalogEditor";
import { MerchantProfile } from "@/components/MerchantProfile";
import { MerchantTour, merchantTourSeen } from "@/components/MerchantTour";
import { MerchantPhotos } from "@/components/MerchantPhotos";
import { AddBusinessCard, BusinessPicker, useEnterBusiness, useMyBusinesses } from "@/components/MyBusinesses";

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { weekday: "short", hour: "2-digit", minute: "2-digit" });

function useMerchant() {
  return useGetMerchantMe({ query: { queryKey: getGetMerchantMeQueryKey(), retry: false, staleTime: 15_000 } });
}

/** /comercio/<token>: abre el modo comercio en este teléfono y quita el token de la barra. */
export function MerchantKeyPage({ token }: { token: string }) {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const login = useMerchantLogin({
    mutation: {
      onSuccess: (m) => {
        qc.setQueryData(getGetMerchantMeQueryKey(), m);
        navigate("/comercio", { replace: true });
      },
    },
  });
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    login.mutate({ data: { token } });
  }, [login, token]);
  return (
    <Shell>
      <div className="text-center">
        <Store className="mx-auto mb-4 text-confianza" size={40} />
        {login.isError ? (
          <>
            <h1 className="mb-2 text-2xl font-black">Este link ya no abre</h1>
            <p className="text-ink/80">{errorMessage(login.error, "Pide uno nuevo.")}</p>
          </>
        ) : (
          <h1 className="text-2xl font-black">Abriendo modo comercio…</h1>
        )}
      </div>
    </Shell>
  );
}

/** /comercio: la pantalla de la caja. */
export function MerchantHomePage() {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { data: m, isLoading, isError } = useMerchant();
  const creator = useGetCreator({ query: { queryKey: getGetCreatorQueryKey(), staleTime: Infinity } });
  const [code, setCode] = useState("");
  const [tour, setTour] = useState(() => !merchantTourSeen());
  // ?elegir=1: cambiar de negocio (o Mike entrando a cualquiera).
  // useSearch (no window.location): así el cambio a ?elegir=1 se ve sin recargar la página.
  const search = useSearch();
  const choose = new URLSearchParams(search).has("elegir");
  const catalog = useMerchantGetCatalog({ query: { queryKey: getMerchantGetCatalogQueryKey(), enabled: !!m && !m.isProperty } });

  if (isLoading) return <Shell><p className="text-center text-muted">Cargando…</p></Shell>;
  if (isError || !m || choose) return <NoMerchant choose={choose} />;
  // Link de una casa: no hay caja ni visitas, hay gente que quiere vivir en Villas.
  if (m.isProperty) {
    return (
      <Shell>
        <OwnerBar placeId={m.placeId} placeName={m.placeName} />
        <HomesOfferer placeName={m.placeName} creator={creator.data ?? null} />
      </Shell>
    );
  }

  return (
    <Shell>
      {tour && (
        <MerchantTour placeName={m.placeName} hasCatalog={!!catalog.data?.enabled} creatorName={creator.data?.name ?? "Mike"} onDone={() => setTour(false)} />
      )}
      <OwnerBar placeId={m.placeId} placeName={m.placeName} />
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-confianza">Modo comercio</p>
      <h1 className="mb-5 text-3xl font-black leading-tight">{m.placeName}</h1>

      <div className="mb-4 rounded-3xl border border-confianza/40 bg-panel p-5">
        <Camera className="mb-2 text-confianza" size={28} />
        <p className="text-lg font-black">
          {m.kind === "oficio" ? "Al terminar una chamba, escanea al vecino" : "Escanea la credencial del vecino"}
        </p>
        <p className="mt-1 text-sm text-ink/80">
          Abre la cámara normal de tu celular y apunta al código QR que te enseña el vecino. Toca el link que aparece y confirma
          {m.kind === "oficio" ? " la chamba. Cada chamba registrada suma a tu historial en Villas." : " la visita."}
        </p>
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const c = code.replace(/[^a-z0-9]/gi, "").toUpperCase();
            if (c.length >= 4) navigate(`/v/${c}`);
          }}
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="O escribe su código"
            autoCapitalize="characters"
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-space-2 px-3 py-2.5 font-mono text-sm uppercase tracking-widest outline-none placeholder:font-sans placeholder:normal-case placeholder:tracking-normal focus:border-confianza"
          />
          <button className="rounded-xl bg-confianza px-4 text-sm font-black text-space">Buscar</button>
        </form>
      </div>

      <div className="mb-4">
        <NewsComposer
          current={m.news}
          publish={(text) => merchantPublishNews({ text })}
          photoPath={(id) => `/api/merchant/news/${id}/photo`}
          remove={() => merchantRemoveNews()}
          onChange={() => {
            void qc.invalidateQueries({ queryKey: getGetMerchantMeQueryKey() });
            void qc.invalidateQueries({ queryKey: getListNewsQueryKey() });
            void qc.invalidateQueries({ queryKey: getGetUniverseQueryKey() });
          }}
          examples={m.kind === "oficio" ? "Esta semana tengo espacio el jueves · Promoción en mantenimiento" : undefined}
        />
      </div>

      <div className="mb-4">
        <MerchantProfile creatorName={creator.data?.name ?? "Mike"} aiEnabled={!!creator.data?.aiEnabled} placeName={m.placeName} kind={m.kind} />
      </div>

      <div className="mb-4">
        <CatalogEditor />
      </div>

      <div className="mb-4">
        <MerchantPhotos />
      </div>

      {m.slug && <ShareOwn slug={m.slug} name={m.placeName} welcome={m.welcomeOffer ?? null} hasCover={m.hasCover} />}

      {m.welcomeOffer && (
        <p className="mb-4 flex items-center gap-2 rounded-2xl bg-[#E6C882]/10 p-3 text-sm text-[#E6C882]">
          <Gift size={18} className="shrink-0" />
          <span>
            Tu regalo de bienvenida: <b>{m.welcomeOffer}</b>
          </span>
        </p>
      )}

      <TeLoPaso sent={m.sentThisMonth} received={m.receivedThisMonth} />

      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="Hoy" value={m.todayVisits} />
        <Stat label={m.kind === "oficio" ? "Chambas" : "Visitas"} value={m.totalVisits} />
        <Stat label="Vecinos" value={m.neighbors} />
      </div>

      {m.recent.length > 0 && (
        <div className="rounded-2xl bg-panel/70 p-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{m.kind === "oficio" ? "Últimas chambas" : "Últimas visitas"}</p>
          <ul className="space-y-1.5 text-sm">
            {m.recent.map((v, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>
                  {v.firstName}
                  {v.welcomeApplied && <span className="text-[#E6C882]"> · regalo</span>}
                  {v.referredBy && <span className="text-confianza"> · de parte de {v.referredBy}</span>}
                </span>
                <span className="text-muted">{fmtTime(v.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-6">
        <InstallPrompt reason="Abre el modo comercio a un toque desde la caja." />
      </div>
      <button type="button" onClick={() => setTour(true)} className="mx-auto mt-4 block min-h-11 text-sm text-muted underline">
        Ver recorrido
      </button>
    </Shell>
  );
}

/**
 * «Te lo paso»: el marcador del mes. El sistema elige a quién pasar a cada vecino,
 * repartiendo parejo entre los comercios de Villas que tienen regalo.
 */
function TeLoPaso({ sent, received }: { sent: number; received: number }) {
  return (
    <div className="mb-4 rounded-3xl border border-confianza/30 bg-panel p-4">
      <p className="flex items-center gap-2 font-black">
        <Handshake size={20} className="text-confianza" /> Te lo paso
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-2xl bg-space-2/60 p-2">
          <p className="text-2xl font-black">{sent}</p>
          <p className="text-[11px] text-muted">Mandaste</p>
        </div>
        <div className="rounded-2xl bg-space-2/60 p-2">
          <p className="text-2xl font-black">{received}</p>
          <p className="text-[11px] text-muted">Te mandaron</p>
        </div>
      </div>
      <p className="mt-1 text-xs text-muted">Vecinos que llegaron con pase este mes.</p>
      <p className="mt-2 text-sm text-ink/80">
        Cada visita que registras manda al vecino a otro negocio que no conoce, con regalo. Otros te mandan vecinos igual. Entre
        más mandas, más arriba sales en las búsquedas.
      </p>
      <Ledger />
    </div>
  );
}

/** Libro abierto del mes: todos los negocios ven quién mandó y quién recibió. Así se ve que el reparto es parejo. */
function Ledger() {
  const [open, setOpen] = useState(false);
  const { data } = useMerchantPassLedger({ query: { queryKey: getMerchantPassLedgerQueryKey(), enabled: open } });
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 text-sm font-bold text-confianza">
        Ver el libro del mes →
      </button>
    );
  }
  return (
    <div className="mt-3 rounded-2xl bg-space-2/60 p-3">
      <p className="mb-1 font-bold">Libro de {data?.month ?? "este mes"}</p>
      <p className="mb-2 text-xs text-muted">Lo ven todos los negocios. Sin nombres de vecinos. Solo reciben pases los que tienen regalo de bienvenida.</p>
      {!data ? (
        <p className="text-xs text-muted">Cargando…</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] text-muted">
              <th className="py-1 font-normal">Negocio</th>
              <th className="py-1 text-right font-normal">Mandó</th>
              <th className="py-1 text-right font-normal">Recibió</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.name} className={r.isMe ? "font-bold text-confianza" : ""}>
                <td className="py-1">
                  {r.name}
                  {!r.acceptsPasses && <span className="text-[11px] font-normal text-muted"> · sin regalo</span>}
                </td>
                <td className="py-1 text-right tabular-nums">{r.sent}</td>
                <td className="py-1 text-right tabular-nums">{r.received}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-panel p-3">
      <p className="text-2xl font-black">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}

/**
 * Sin modo comercio en este teléfono (o ?elegir=1). Vecino con un negocio: entra directo.
 * Con varios, o si es Mike: elige (Mike ve todos). Sin negocio: invitación a sumar lo que hace.
 */
function NoMerchant({ choose = false }: { choose?: boolean }) {
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey(), retry: false, staleTime: 5 * 60_000 } });
  const mine = useMyBusinesses(!!me.data);
  const enter = useEnterBusiness();
  const auto = useRef(false);
  const admin = me.data?.role === "admin";
  const list = mine.data ?? [];
  const own = list.filter((b) => b.mine);
  const single = !choose && !admin && own.length === 1;
  useEffect(() => {
    if (auto.current || !single) return;
    auto.current = true;
    enter.mutate({ id: own[0]!.id });
  }, [single, own, enter]);
  if (me.isLoading || (me.data && mine.isLoading) || single) {
    return <Shell><p className="text-center text-muted">{enter.isError ? errorMessage(enter.error, "No pude abrir tu negocio.") : "Abriendo tu negocio…"}</p></Shell>;
  }
  if (admin || list.length > 1) {
    return (
      <Shell>
        <ModeSwitch active="comercio" />
        <h1 className="mb-1 text-2xl font-black">¿A cuál entras?</h1>
        {admin && <p className="mb-4 text-sm text-muted">Ves todos para dar soporte. Los tuyos van primero.</p>}
        <BusinessPicker />
      </Shell>
    );
  }
  if (me.data) {
    return (
      <Shell>
        <ModeSwitch active="comercio" />
        <Store className="mb-3 text-confianza" size={36} />
        <h1 className="mb-2 text-2xl font-black">Aquí vive tu negocio</h1>
        <p className="mb-5 text-ink/80">
          Si vendes, haces o enseñas algo (un local, un oficio o un emprendimiento desde casa), súmalo y los vecinos de Villas te encuentran cuando lo buscan.
        </p>
        <AddBusinessCard />
      </Shell>
    );
  }
  return (
    <Shell>
      <div className="text-center">
        <Store className="mx-auto mb-4 text-muted" size={40} />
        <h1 className="mb-2 text-2xl font-black">Este teléfono no tiene el modo comercio</h1>
        <p className="mb-6 text-ink/80">Entra con tu cuenta de vecino o abre el link que te mandaron por WhatsApp.</p>
        <Link href="/" className="text-sm text-muted underline">Ir a OrbiTú Villas</Link>
      </div>
    </Shell>
  );
}

/** Interruptor arriba: tu cuenta de vecino ⇄ tu negocio. Solo si hay cuenta de vecino en este teléfono. */
function ModeSwitch({ active, placeName }: { active: "vecino" | "comercio"; placeName?: string }) {
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey(), retry: false, staleTime: 5 * 60_000 } });
  if (!me.data) return null;
  const pill = "flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-bold";
  return (
    <div className="mb-5 flex rounded-full border border-white/10 bg-panel/80 p-1" role="tablist" aria-label="Cambiar de modo">
      <Link href="/" className={`${pill} ${active === "vecino" ? "bg-me text-space" : "text-muted"}`} role="tab" aria-selected={active === "vecino"}>
        <User size={15} /> Mi cuenta
      </Link>
      <span className={`${pill} min-w-0 ${active === "comercio" ? "bg-confianza text-space" : "text-muted"}`} role="tab" aria-selected={active === "comercio"}>
        <Store size={15} className="shrink-0" /> <span className="truncate">{placeName ?? "Mi negocio"}</span>
      </span>
    </div>
  );
}

/**
 * /v/<código>: lo que abre el QR de la credencial.
 * En el teléfono de un comercio: confirmar la visita. En cualquier otro: qué es esto.
 */
export function MemberPassPage({ code }: { code: string }) {
  const merchant = useMerchant();
  if (merchant.isLoading) return <Shell><p className="text-center text-muted">Cargando…</p></Shell>;
  if (merchant.isError || !merchant.data) {
    return (
      <Shell>
        <div className="text-center">
          <Star className="mx-auto mb-4 text-me" size={40} fill="currentColor" />
          <h1 className="mb-2 text-2xl font-black">Credencial de vecino de Villas</h1>
          <p className="mb-6 text-ink/80">
            Los comercios de Villas la escanean para registrar la visita del vecino y darle su regalo de bienvenida.
          </p>
          <Link href="/" className="inline-flex rounded-2xl bg-primary px-5 py-3 font-black text-space">
            Ir a OrbiTú Villas
          </Link>
        </div>
      </Shell>
    );
  }
  return <ConfirmVisit code={code} placeName={merchant.data.placeName} chamba={merchant.data.kind === "oficio"} />;
}

/** Al cambiar de comercio, el anterior pasa a ser la opción y el nuevo sale de la lista. */
function swapOption(done: VisitResult, next: MerchantPass) {
  const prev = done.pass;
  const rest = done.passOptions.filter((o) => o.placeId !== next.toPlaceId);
  return prev ? [{ placeId: prev.toPlaceId, name: prev.toPlaceName, offer: prev.offer }, ...rest] : rest;
}

/** «Te lo paso»: el vecino ya va con pase a otro comercio; un toque lo cambia a la alternativa. */
function PassGiven({
  firstName,
  pass,
  options,
  onChange,
}: {
  firstName: string;
  pass: MerchantPass;
  options: { placeId: string; name: string; offer?: string | null }[];
  onChange: (p: MerchantPass) => void;
}) {
  const change = useMerchantChangePass({ mutation: { onSuccess: onChange } });
  return (
    <div className="mb-6 rounded-2xl border border-confianza/40 bg-panel p-4 text-left">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-confianza">
        <Handshake size={16} /> Te lo paso
      </p>
      <p className="mt-1 text-lg font-black leading-snug">
        Le pasaste a {firstName} a {pass.toPlaceName}
      </p>
      <p className="text-sm text-ink/80">Le llega a su cuenta: {pass.offer}. Vale 7 días.</p>
      {options.map((o) => (
        <button
          key={o.placeId}
          onClick={() => change.mutate({ id: pass.id, data: { toPlaceId: o.placeId } })}
          disabled={change.isPending}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 py-2.5 text-sm font-bold disabled:opacity-60"
        >
          <ArrowRightLeft size={16} /> Mejor a {o.name}
        </button>
      ))}
      {change.isError && <p className="mt-2 text-xs text-alert">{errorMessage(change.error, "No se pudo cambiar.")}</p>}
    </div>
  );
}

function ConfirmVisit({ code, placeName, chamba }: { code: string; placeName: string; chamba: boolean }) {
  const noun = chamba ? "chamba" : "visita";
  const qc = useQueryClient();
  const lookup = useMerchantLookupMember(code, {
    query: { queryKey: getMerchantLookupMemberQueryKey(code), retry: false, staleTime: 0 },
  });
  const [done, setDone] = useState<VisitResult | null>(null);
  const record = useMerchantRecordVisit({
    mutation: {
      onSuccess: (r) => {
        setDone(r);
        void qc.invalidateQueries({ queryKey: getGetMerchantMeQueryKey() });
      },
    },
  });

  if (done) {
    return (
      <Shell>
        <div className="text-center">
          <div className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full bg-confianza text-space">
            <Check size={44} strokeWidth={3} />
          </div>
          {done.duplicate ? (
            <>
              <h1 className="mb-2 text-2xl font-black">Ya estaba registrada</h1>
              <p className="mb-6 text-ink/80">La {noun} de {done.firstName} ya se contó hace poco. No se suma dos veces.</p>
            </>
          ) : (
            <>
              <h1 className="mb-2 text-2xl font-black">Visita registrada de {done.firstName}</h1>
              <p className="mb-4 text-ink/80">
                {chamba
                  ? done.visitsHere === 1
                    ? "Es la primera chamba que te registra."
                    : `Lleva ${done.visitsHere} chambas contigo.`
                  : done.visitsHere === 1
                    ? `Es su primera visita a ${placeName}.`
                    : `Lleva ${done.visitsHere} visitas en ${placeName}.`}
              </p>
              {done.welcomeApplied && done.welcomeOffer && (
                <p className="mb-4 flex items-center justify-center gap-2 rounded-2xl bg-[#E6C882]/15 p-4 text-lg font-black text-[#E6C882]">
                  <Gift size={22} className="shrink-0" /> <span>Aplica: {done.welcomeOffer}</span>
                </p>
              )}
              {done.referredBy && (
                <p className="mb-4 text-sm font-bold text-confianza">Llegó de parte de {done.referredBy}.</p>
              )}
              {done.pass && (
                <PassGiven
                  firstName={done.firstName}
                  pass={done.pass}
                  options={done.passOptions}
                  onChange={(pass) => setDone({ ...done, pass, passOptions: swapOption(done, pass) })}
                />
              )}
            </>
          )}
          <Link href="/comercio" className="inline-flex rounded-2xl bg-primary px-5 py-3 font-black text-space">
            Listo, escanear otro
          </Link>
        </div>
      </Shell>
    );
  }

  if (lookup.isLoading) return <Shell><p className="text-center text-muted">Buscando credencial…</p></Shell>;
  if (lookup.isError || !lookup.data) {
    return (
      <Shell>
        <div className="text-center">
          <h1 className="mb-2 text-2xl font-black">Credencial no válida</h1>
          <p className="mb-6 text-ink/80">{errorMessage(lookup.error, "Revisa el código e inténtalo de nuevo.")}</p>
          <Link href="/comercio" className="text-sm text-muted underline">Volver</Link>
        </div>
      </Shell>
    );
  }

  const m = lookup.data;
  return (
    <Shell>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-confianza">{placeName}</p>
      <h1 className="mb-1 text-3xl font-black">{m.firstName}</h1>
      <p className="mb-5 text-ink/80">
        {chamba
          ? m.visitsHere === 0
            ? "Primera chamba con este vecino."
            : `Ya le has hecho ${m.visitsHere} ${m.visitsHere === 1 ? "chamba" : "chambas"}.`
          : m.visitsHere === 0
            ? "Primera visita a tu comercio."
            : `Ha venido ${m.visitsHere} ${m.visitsHere === 1 ? "vez" : "veces"}.`}
      </p>
      {m.referredBy && (
        <p className="mb-3 flex items-center gap-2 rounded-2xl bg-confianza/15 p-3 font-bold text-confianza">
          <Handshake size={20} className="shrink-0" /> <span>Viene de parte de {m.referredBy}</span>
        </p>
      )}
      {m.welcomeOffer && (
        <p className="mb-5 flex items-center gap-2 rounded-2xl bg-[#E6C882]/15 p-4 font-black text-[#E6C882]">
          <Gift size={20} className="shrink-0" /> <span>Al confirmar, aplica: {m.welcomeOffer}</span>
        </p>
      )}
      {m.recentlyRecorded && (
        <p className="mb-5 rounded-2xl bg-panel p-3 text-sm text-muted">
          Ya registraste una {noun} de {m.firstName} hace menos de 2 horas; no se sumará otra.
        </p>
      )}
      {record.isError && <p className="mb-3 text-sm text-alert">{errorMessage(record.error, "No se pudo registrar. Inténtalo de nuevo.")}</p>}
      <button
        onClick={() => record.mutate({ data: { code } })}
        disabled={record.isPending}
        className="w-full rounded-2xl bg-confianza py-4 text-lg font-black text-space active:scale-[0.98] disabled:opacity-60"
      >
        {record.isPending ? "Registrando…" : chamba ? "Registrar chamba" : "Confirmar visita"}
      </button>
      <Link href="/comercio" className="mt-4 block text-center text-sm text-muted">
        Cancelar
      </Link>
    </Shell>
  );
}

/** «Presume tu negocio»: el link sale con tu foto de portada en WhatsApp, Facebook e Instagram. */
function ShareOwn({ slug, name, welcome, hasCover }: { slug: string; name: string; welcome: string | null; hasCover: boolean }) {
  const { data: profile } = useMerchantGetProfile({ query: { queryKey: getMerchantGetProfileQueryKey() } });
  return (
    <div className="mb-4 rounded-3xl border border-confianza/30 bg-panel p-4">
      <p className="font-black">Presume tu negocio</p>
      <p className="mb-3 text-xs text-muted">
        {hasCover
          ? "Mándalo a tus clientes o súbelo a tus estados: el link sale con tu foto de portada y lo que cuentas de ti."
          : "Mándalo a tus clientes o súbelo a tus estados. Sube una foto abajo para que el link salga con tu portada."}
      </p>
      <ShareButton
        big
        from="negocio"
        slug={slug}
        name={name}
        teaser={profile?.description}
        welcome={welcome}
        delivers={profile?.delivers}
        label="Compartir mi negocio"
      />
      <p className="mt-2 break-all text-center font-mono text-[11px] text-muted">
        {window.location.host}
        {import.meta.env.BASE_URL}e/{slug}
      </p>
    </div>
  );
}

/**
 * Arriba del modo comercio cuando también hay cuenta de vecino en este teléfono:
 * el interruptor Mi cuenta ⇄ Mi negocio, cambiar de negocio y, si eres Mike, salir de uno ajeno.
 */
function OwnerBar({ placeId, placeName }: { placeId: string; placeName: string }) {
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey(), retry: false, staleTime: 5 * 60_000 } });
  const mine = useMyBusinesses(!!me.data);
  const logout = useMerchantLogout({
    mutation: {
      onSuccess: () => {
        qc.removeQueries({ queryKey: getGetMerchantMeQueryKey() });
        navigate("/");
      },
    },
  });
  if (!me.data) return null;
  const list = mine.data ?? [];
  const isMine = list.some((b) => b.id === placeId && b.mine);
  const admin = me.data.role === "admin";
  const canSwitch = admin || list.filter((b) => b.mine).length > 1;
  return (
    <>
      <ModeSwitch active="comercio" placeName={placeName} />
      {(canSwitch || (admin && !isMine)) && (
        <div className="-mt-3 mb-4 flex flex-wrap items-center justify-end gap-3 text-xs">
          {admin && !isMine && (
            <>
              <span className="mr-auto text-muted">Lo ves como soporte.</span>
              <button type="button" onClick={() => logout.mutate()} disabled={logout.isPending} className="font-bold text-alert">
                Salir de este negocio
              </button>
            </>
          )}
          {canSwitch && (
            <Link href="/comercio?elegir=1" className="font-bold text-confianza">
              Cambiar de negocio
            </Link>
          )}
        </div>
      )}
    </>
  );
}
