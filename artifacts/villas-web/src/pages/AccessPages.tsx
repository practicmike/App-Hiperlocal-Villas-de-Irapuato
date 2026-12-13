import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useRequestAccess,
  useLoginWithKey,
  useGetCreator,
  getGetCreatorQueryKey,
  useGetCommunity,
  useRequestBusiness,
  getGetMeQueryKey,
  type Creator,
} from "@workspace/api-client-react";
import { Home, KeyRound, MessageCircle, Store } from "lucide-react";
import { CreatorAvatar } from "@/components/CreatorSheet";
import { whatsappLink } from "@/lib/constellations";
import { LegalConsent, LegalLinks } from "@/pages/LegalPages";

export const errorMessage = (err: unknown, fallback: string) => {
  const data = (err as { data?: { message?: string } } | null)?.data;
  return data?.message ?? fallback;
};

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-full overflow-x-hidden overflow-y-auto">
      <div className="sky" aria-hidden />
      <main className="relative mx-auto flex min-h-full max-w-md flex-col justify-center px-6 py-12">{children}</main>
    </div>
  );
}

/**
 * Para quien aún no entra (/unirme, a veces con ?de=<vecino que invita>).
 * Primero elige: vivo en Villas, o tengo un negocio u oficio. Nada da acceso
 * directo: el creador conoce a cada quien y aprueba.
 */
export function LandingPage({ creator }: { creator: Creator }) {
  const firstName = creator.name.split(" ")[0] ?? creator.name;
  // Llegó por invitación de un vecino: se guarda para que el creador lo vea al aprobar.
  const [invitedBy] = useState(() => new URLSearchParams(window.location.search).get("de"));
  const community = useGetCommunity(invitedBy ? { de: invitedBy } : undefined, {
    query: { queryKey: ["community-invite", invitedBy], staleTime: 5 * 60_000 },
  });
  const inviter = community.data?.inviterName ?? null;
  const [mode, setMode] = useState<"vecino" | "negocio" | "inmuebles" | null>(null);
  const [done, setDone] = useState<null | { name: string; business: boolean; resident: boolean; realEstate?: boolean }>(null);

  if (done) {
    const first = done.name.split(" ")[0];
    return (
      <Shell>
        <h1 className="mb-3 text-3xl font-black">¡Listo, {first}!</h1>
        <p className="mb-6 text-ink/90">
          {done.realEstate
            ? `${firstName} te va a buscar para conocer tus propiedades y darlas de alta en «Tu lugar en Villas», donde los vecinos buscan casa, local o terreno.${done.resident ? " También te manda tu llave de vecino." : ""}`
            : done.business
            ? done.resident
              ? `${firstName} te va a buscar para conocer tu negocio. Cuando lo publique, te manda tu link de comercio (para que tú subas fotos, horario y catálogo) y tu llave de vecino.`
              : `${firstName} te va a buscar para conocer tu negocio. Cuando lo publique, te manda tu link de comercio: desde ahí subes fotos, horario y catálogo.`
            : `${firstName} te va a buscar para conocerte. En cuanto te dé de alta, te manda por WhatsApp tu llave para entrar.`}
        </p>
        <Link href="/" className="block rounded-2xl bg-primary py-3.5 text-center font-black text-space">
          Mientras, ver la guía
        </Link>
      </Shell>
    );
  }

  return (
    <Shell>
      <p className="mb-2 text-sm font-bold uppercase tracking-wide text-primary">OrbiTú Villas</p>
      {inviter && (
        <p className="mb-4 self-start rounded-full border border-[#50e3c2]/40 bg-[#50e3c2]/10 px-3 py-1 text-sm">
          <b className="text-[#50e3c2]">{inviter}</b> te invitó
        </p>
      )}
      <h1 className="mb-4 text-4xl font-black leading-tight">
        La guía de confianza, hecha por los vecinos.
      </h1>
      <p className="mb-8 text-ink/85">
        Casas, oficios y comercios de Villas que un vecino recomienda.
        {community.data && community.data.residents >= 25 && <> Ya somos {community.data.residents} vecinos.</>}
      </p>

      <div className="mb-8 flex items-center gap-4 rounded-2xl border border-white/10 bg-panel/70 p-4">
        <CreatorAvatar creator={creator} onClick={() => {}} />
        <p className="text-sm text-ink/90">
          <b>{creator.name}</b> hizo esta app y conoce en persona a cada vecino y negocio que entra.
        </p>
      </div>

      <h2 className="mb-3 text-lg font-black">¿Cómo quieres entrar?</h2>
      <div className="mb-5 space-y-2">
        <Choice
          active={mode === "vecino"}
          color="#6eb5ff"
          icon={<Home size={22} />}
          title="Vivo en Villas"
          text="Para usar la guía como vecino"
          onClick={() => setMode("vecino")}
        />
        <Choice
          active={mode === "negocio"}
          color="#50e3c2"
          icon={<Store size={22} />}
          title="Tengo un negocio u oficio"
          text="Para que los vecinos te encuentren"
          onClick={() => setMode("negocio")}
        />
        <Choice
          active={mode === "inmuebles"}
          color="#E6C882"
          icon={<KeyRound size={22} />}
          title="Ofrezco casas, locales o terrenos"
          text="En renta o venta, dentro de Villas"
          onClick={() => setMode("inmuebles")}
        />
      </div>

      {mode === "vecino" && (
        <ResidentForm
          firstName={firstName}
          invitedBy={invitedBy}
          onDone={(name) => setDone({ name, business: false, resident: true })}
        />
      )}
      {(mode === "negocio" || mode === "inmuebles") && (
        <BusinessForm
          key={mode}
          realEstate={mode === "inmuebles"}
          firstName={firstName}
          invitedBy={invitedBy}
          onDone={(name, resident, realEstate) => setDone({ name, business: true, resident, realEstate })}
        />
      )}

      <Link href="/vivir" className="mt-6 block rounded-2xl border border-casas/50 p-4 text-center text-sm">
        ¿Buscas casa en Villas? <b className="text-casas">Velas aquí</b>
      </Link>
      <Link href="/" className="mt-4 block text-center text-sm font-bold text-primary underline underline-offset-4">
        Primero quiero ver la guía
      </Link>
      <LegalLinks className="mt-8" />
    </Shell>
  );
}

function Choice({
  active,
  color,
  icon,
  title,
  text,
  onClick,
}: {
  active: boolean;
  color: string;
  icon: React.ReactNode;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition"
      style={{ borderColor: active ? color : "rgba(255,255,255,0.12)", background: active ? `${color}1a` : "transparent" }}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ color, background: `${color}1f` }}>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block font-black leading-tight">{title}</span>
        <span className="mt-0.5 block text-xs text-muted">{text}</span>
      </span>
    </button>
  );
}

function ResidentForm({
  firstName,
  invitedBy,
  onDone,
}: {
  firstName: string;
  invitedBy: string | null;
  onDone: (name: string) => void;
}) {
  const request = useRequestAccess({ mutation: { onSuccess: () => onDone(form.name) } });
  const [form, setForm] = useState({ name: "", phone: "", zone: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        request.mutate({ data: { name: form.name, phone: form.phone, zone: form.zone || null, invitedBy } });
      }}
    >
      <Field label="Tu nombre" value={form.name} onChange={set("name")} autoComplete="name" required minLength={2} maxLength={80} />
      <Field label="Tu WhatsApp (10 dígitos)" value={form.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" required />
      <Field label="Privada o sección (opcional)" value={form.zone} onChange={set("zone")} maxLength={80} />
      <p className="text-xs text-muted">Tu WhatsApp solo lo ve {firstName}, para contactarte y darte de alta.</p>
      {request.isError && <p className="text-sm text-alert">{errorMessage(request.error, "No se pudo enviar. Intenta otra vez.")}</p>}
      <button disabled={request.isPending} className="w-full rounded-2xl bg-primary py-3.5 font-black text-space disabled:opacity-50">
        {request.isPending ? "Enviando…" : "Enviar"}
      </button>
      <LegalConsent />
    </form>
  );
}

const GIROS = ["Comida y bebidas", "Tienda", "Servicio u oficio", "Salud", "Belleza", "Mascotas", "Educación", "Arte", "Otro"];
const REAL_ESTATE = "Bienes raíces";
const WHERE: Array<{ id: "dentro" | "fuera" | "servicio"; label: string }> = [
  { id: "dentro", label: "En Villas" },
  { id: "fuera", label: "Fuera de Villas" },
  { id: "servicio", label: "Voy a domicilio" },
];

function BusinessForm({
  realEstate,
  firstName,
  invitedBy,
  onDone,
}: {
  firstName: string;
  invitedBy: string | null;
  realEstate: boolean;
  onDone: (name: string, resident: boolean, realEstate: boolean) => void;
}) {
  const [f, setF] = useState({
    contactName: "",
    business: "",
    giro: "",
    where: "" as "" | "dentro" | "fuera" | "servicio",
    story: "",
    whatsapp: "",
    livesInVillas: false,
    samePhone: true,
    phone: "",
    zone: "",
  });
  const send = useRequestBusiness({ mutation: { onSuccess: () => onDone(f.contactName, f.livesInVillas, realEstate) } });
  const set = (k: "contactName" | "business" | "whatsapp" | "phone" | "zone") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));
  const [missing, setMissing] = useState<string | null>(null);

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!f.giro && !realEstate) return setMissing("Elige a qué se dedica tu negocio.");
        if (!f.where && !realEstate) return setMissing("Dinos dónde está tu negocio.");
        setMissing(null);
        send.mutate({
          data: {
            contactName: f.contactName,
            business: f.business,
            giro: realEstate ? REAL_ESTATE : f.giro,
            where: realEstate ? "dentro" : f.where || "dentro",
            story: f.story,
            whatsapp: f.whatsapp,
            livesInVillas: f.livesInVillas,
            phone: f.livesInVillas && !f.samePhone ? f.phone : null,
            zone: f.livesInVillas ? f.zone || null : null,
            invitedBy,
          },
        });
      }}
    >
      <Field label="Tu nombre" value={f.contactName} onChange={set("contactName")} autoComplete="name" required minLength={2} maxLength={80} />
      <Field label={realEstate ? "Nombre comercial o inmobiliaria" : "Nombre del negocio"} value={f.business} onChange={set("business")} required minLength={2} maxLength={80} />
      {!realEstate && (
        <div>
          <span className="mb-1.5 block text-xs font-bold text-muted">¿A qué se dedica?</span>
          <div className="flex flex-wrap gap-2">
            {GIROS.map((g) => (
              <Pill key={g} active={f.giro === g} onClick={() => setF((x) => ({ ...x, giro: g }))}>
                {g}
              </Pill>
            ))}
          </div>
        </div>
      )}
      {!realEstate && (
        <div>
          <span className="mb-1.5 block text-xs font-bold text-muted">¿Dónde está?</span>
          <div className="flex flex-wrap gap-2">
            {WHERE.map((w) => (
              <Pill key={w.id} active={f.where === w.id} onClick={() => setF((x) => ({ ...x, where: w.id }))}>
                {w.label}
              </Pill>
            ))}
          </div>
        </div>
      )}
      <label className="block">
        <span className="mb-1 block text-xs font-bold text-muted">
          {realEstate ? "¿Qué propiedades tienes? (opcional)" : "¿Qué ofreces? (opcional)"}
        </span>
        <textarea
          value={f.story}
          onChange={(e) => setF((x) => ({ ...x, story: e.target.value }))}
          maxLength={600}
          rows={3}
          placeholder={
            realEstate
              ? "Ej. Dos casas en renta en Villas y un terreno en venta."
              : "Ej. Pays caseros por rebanada o entero, pedidos con un día de anticipación."
          }
          className="w-full rounded-xl border border-white/15 bg-space-2 px-4 py-3 text-[15px] outline-none focus:border-primary"
        />
      </label>
      <Field label={realEstate ? "Tu WhatsApp para propiedades (10 dígitos)" : "WhatsApp del negocio (10 dígitos)"} value={f.whatsapp} onChange={set("whatsapp")} inputMode="tel" autoComplete="tel" required />

      <label className="flex items-start gap-3 rounded-2xl border border-white/10 p-3 text-sm">
        <input
          type="checkbox"
          checked={f.livesInVillas}
          onChange={(e) => setF((x) => ({ ...x, livesInVillas: e.target.checked }))}
          className="mt-0.5 h-5 w-5 accent-[#6eb5ff]"
        />
        <span>
          <b>También vivo en Villas</b>
          <span className="block text-xs text-muted">Y quiero mi cuenta de vecino para usar la guía.</span>
        </span>
      </label>
      {f.livesInVillas && (
        <div className="space-y-3 rounded-2xl border border-[#6eb5ff]/30 p-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.samePhone}
              onChange={(e) => setF((x) => ({ ...x, samePhone: e.target.checked }))}
              className="h-5 w-5 accent-[#6eb5ff]"
            />
            Mi WhatsApp personal es el mismo de arriba
          </label>
          {!f.samePhone && (
            <Field label="Tu WhatsApp personal (10 dígitos)" value={f.phone} onChange={set("phone")} inputMode="tel" required />
          )}
          <Field label="Privada o sección (opcional)" value={f.zone} onChange={set("zone")} maxLength={80} />
        </div>
      )}

      <p className="text-xs text-muted">
        {realEstate
          ? `Nada se publica hasta que ${firstName} conozca tus propiedades y las dé de alta en «Tu lugar en Villas».`
          : `Tu negocio no se publica hasta que ${firstName} lo conozca. Después te manda tu link para que tú subas fotos, horario y catálogo.`}
      </p>
      {(missing || send.isError) && (
        <p className="text-sm text-alert">{missing ?? errorMessage(send.error, "No se pudo enviar. Intenta otra vez.")}</p>
      )}
      <button disabled={send.isPending} className={`w-full rounded-2xl py-3.5 font-black text-space disabled:opacity-50 ${realEstate ? "bg-[#E6C882]" : "bg-[#50e3c2]"}`}>
        {send.isPending ? "Enviando…" : "Enviar"}
      </button>
      <LegalConsent />
    </form>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1.5 text-sm ${active ? "border-[#50e3c2] bg-[#50e3c2]/15 font-bold text-[#50e3c2]" : "border-white/15 text-ink/85"}`}
    >
      {children}
    </button>
  );
}

function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-muted">{label}</span>
      <input
        {...props}
        className="w-full rounded-xl border border-white/15 bg-space-2 px-4 py-3 text-[15px] outline-none focus:border-primary"
      />
    </label>
  );
}

/** /llave/:token — el link que el creador envía por WhatsApp. */
export function KeyLoginPage({ token }: { token: string }) {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const login = useLoginWithKey({
    mutation: {
      onSuccess: (me) => {
        qc.setQueryData(getGetMeQueryKey(), me);
        // Quita la llave de la barra de direcciones y del historial.
        navigate("/", { replace: true });
      },
    },
  });
  const creator = useGetCreator({ query: { queryKey: getGetCreatorQueryKey(), staleTime: Infinity } });
  const creatorFirst = creator.data?.name.split(" ")[0] ?? "el creador";
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    login.mutate({ data: { token } });
  }, [login, token]);

  return (
    <Shell>
      <div className="text-center">
        <KeyRound className="mx-auto mb-4 text-primary" size={40} />
        {login.isError ? (
          <>
            <h1 className="mb-2 text-2xl font-black">Este acceso ya no abre</h1>
            <p className="mb-6 text-ink/80">
              {errorMessage(login.error, `Pídele uno nuevo a ${creatorFirst}.`)}
            </p>
            {creator.data?.whatsapp && (
              <a
                href={whatsappLink(creator.data.whatsapp, `Hola ${creatorFirst}, mi acceso a OrbiTú Villas ya no abre. ¿Me das uno nuevo?`)}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-4 inline-flex items-center gap-2 rounded-2xl bg-primary px-5 py-3 font-black text-space"
              >
                <MessageCircle size={18} /> Pedir acceso nuevo a {creatorFirst}
              </a>
            )}
            <a href="/" className="block text-sm text-muted underline">Ir al inicio</a>
          </>
        ) : (
          <h1 className="text-2xl font-black">Abriendo OrbiTú Villas…</h1>
        )}
      </div>
    </Shell>
  );
}
