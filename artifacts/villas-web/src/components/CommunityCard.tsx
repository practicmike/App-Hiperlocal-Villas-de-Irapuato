import { useGetCommunity, getGetCommunityQueryKey, type Me } from "@workspace/api-client-react";
import { MessageCircle } from "lucide-react";

const NEGOCIOS = "#50e3c2";

/** Link para pedir entrar; `de` deja registrado quién invitó (Mike lo ve al aprobar). */
export const inviteLink = (meId: string) =>
  `${window.location.origin}${import.meta.env.BASE_URL}unirme?de=${encodeURIComponent(meId)}`;

export function inviteMessage(meName: string, creatorFirstName: string, link: string, residents: number, places: number) {
  const first = meName.trim().split(/\s+/)[0] ?? meName;
  const somos =
    residents > 1
      ? `Ya somos ${residents} vecinos y hay ${places} ${places === 1 ? "negocio" : "negocios"} de confianza. `
      : "";
  return (
    `¡Hola! Soy ${first}. Te invito a OrbiTú, la app de Villas donde los vecinos nos recomendamos ` +
    `negocios y oficios de confianza y nos avisamos de lo que pasa en la colonia. ${somos}` +
    `${creatorFirstName}, el que la hizo, conoce en persona a cada quien que entra.\n\n` +
    `Pide tu acceso aquí. Si tienes negocio u oficio, ahí mismo lo registras 👇\n${link}`
  );
}

/** Metas de vecinos: el anillo se llena hacia la siguiente. */
const GOALS = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
export const nextGoal = (n: number) => GOALS.find((g) => g > n) ?? Math.ceil((n + 1) / 10000) * 10000;

/** Anillo que se llena con los vecinos que ya somos, rumbo a la siguiente meta. */
function Ring({ residents, goal }: { residents: number; goal: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const len = Math.min(residents / goal, 1) * c;
  return (
    <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0 -rotate-90" aria-hidden>
      <defs>
        <linearGradient id="ring-vecinos" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6eb5ff" />
          <stop offset="100%" stopColor="#c38cf3" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
      {len > 0 && (
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="url(#ring-vecinos)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${Math.max(len, 0.1)} ${c}`}
          className="ring-grow"
        />
      )}
    </svg>
  );
}

/** «Ya somos…»: cuántos estamos en OrbiTú y un botón para invitar a alguien más. */
export function CommunityCard({ me, creatorFirstName }: { me: Me; creatorFirstName: string }) {
  const community = useGetCommunity(undefined, {
    query: { queryKey: getGetCommunityQueryKey(), staleTime: 5 * 60_000 },
  });
  const data = community.data;
  if (!data) return null;
  const { residents, places, newThisWeek } = data;
  const goal = nextGoal(residents);
  const missing = goal - residents;
  const link = inviteLink(me.id);
  const wa = `https://wa.me/?text=${encodeURIComponent(inviteMessage(me.name, creatorFirstName, link, residents, places))}`;

  return (
    <div className="mb-5 rounded-3xl border border-white/10 bg-space-2 p-4">
      <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.2em] text-muted">Villas en OrbiTú</p>
      <div className="flex items-center gap-4">
        <div className="relative">
          <Ring residents={residents} goal={goal} />
          <div className="absolute inset-0 grid place-items-center text-center">
            <span>
              <span className="block text-2xl font-black leading-none">{residents}</span>
              <span className="block text-[10px] text-muted">{residents === 1 ? "vecino" : "vecinos"}</span>
            </span>
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-2 text-sm">
          <li>
            <span className="block text-xs text-muted">Siguiente meta</span>
            <span>
              <b className="text-base">{goal} vecinos</b>
              <span className="text-muted"> · faltan {missing}</span>
            </span>
          </li>
          <li className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: NEGOCIOS }} />
            <span>
              <b className="text-base">{places}</b> {places === 1 ? "negocio u oficio" : "negocios y oficios"}
            </span>
          </li>
          {newThisWeek > 0 && (
            <li className="text-xs text-muted">
              +{newThisWeek} {newThisWeek === 1 ? "vecino llegó" : "vecinos llegaron"} esta semana
            </li>
          )}
        </ul>
      </div>
      <p className="mt-4 text-sm text-ink/90">
        Entre más seamos, mejor nos recomendamos. ¿A quién de Villas te gustaría ver aquí?
      </p>
      <a
        href={wa}
        target="_blank"
        rel="noreferrer"
        className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] font-black text-space"
      >
        <MessageCircle size={18} /> Invitar a alguien por WhatsApp
      </a>
    </div>
  );
}
