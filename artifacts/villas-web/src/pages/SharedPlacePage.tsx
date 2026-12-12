/**
 * /e/<estrella>: el link que un comercio comparte en sus redes.
 * Quien no vive en Villas ve esa tarjeta completa (con WhatsApp) y una invitación
 * a conocer el universo; el resto sigue siendo para vecinos.
 */
import { useMemo } from "react";
import { Link } from "wouter";
import {
  useGetSharedPlace,
  getGetSharedPlaceQueryKey,
  useGetUniverse,
  type Creator,
  type Me,
} from "@workspace/api-client-react";
import { Card } from "@/components/PlaceSheet";
import { Compass, Home, MapPin, Search } from "lucide-react";
import { FALLBACK, byId, placeConstellations } from "@/lib/constellations";
import { Shell } from "@/pages/AccessPages";

export function SharedPlacePage({ slug, me, creator }: { slug: string; me: Me | null; creator: Creator }) {
  const { data: place, isLoading, isError } = useGetSharedPlace(slug, {
    query: { queryKey: getGetSharedPlaceQueryKey(slug), retry: false },
  });
  const { data: universe } = useGetUniverse();
  // ?de=vecino: lo compartió un vecino, no el negocio (la vista previa también lo dice).
  const fromNeighbor = new URLSearchParams(window.location.search).get("de") === "vecino";
  const cById = useMemo(() => byId(placeConstellations(universe?.constellations ?? [])), [universe]);

  if (isLoading) return <Shell><p className="text-center text-muted">Cargando…</p></Shell>;
  if (isError || !place) {
    return (
      <Shell>
        <div className="text-center">
          <h1 className="mb-2 text-2xl font-black">No encontramos ese lugar</h1>
          <p className="mb-6 text-ink/80">Quizá ya no está activa.</p>
          <Link href="/" className="inline-flex rounded-2xl bg-primary px-5 py-3 font-black text-space">Ir a OrbiTú Villas</Link>
        </div>
      </Shell>
    );
  }
  return (
    <div className="relative min-h-full overflow-x-hidden overflow-y-auto">
      <div className="sky" aria-hidden />
      <header className="pt-safe relative mx-auto flex max-w-xl items-center gap-3 px-5 pt-4">
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-2">
          <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="h-9 w-9 rounded-xl" />
          <span className="text-lg font-black">OrbiTú <span className="font-normal text-muted">Villas</span></span>
        </Link>
        {/* Siempre hay salida: el vecino vuelve a su inicio; quien no conoce OrbiTú, a conocerlo. */}
        <Link href="/" className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 text-sm font-bold">
          {me ? <><Home size={15} /> Mi inicio</> : <><Compass size={15} /> Explorar Villas</>}
        </Link>
      </header>
      <main className="pb-safe relative mx-auto max-w-xl px-5 py-5">
        {fromNeighbor && (
          <p className="mb-3 text-center text-sm font-bold text-confianza">Un vecino de Villas te lo recomienda</p>
        )}
        <div className="rounded-3xl border border-white/10 bg-panel/95 p-5 shadow-2xl">
          <Card
            place={place}
            searchId={null}
            match={null}
            info={cById.get(place.constellation) ?? FALLBACK}
            creatorName={creator.name}
            creatorWhatsapp={creator.whatsapp}
            meName={me?.name ?? ""}
            isAdmin={me?.role === "admin"}
          />
        </div>
        {me ? (
          // Vecino: de aquí al radar, con este lugar en el mapa y todo lo demás alrededor.
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Link href={`/?ver=${place.id}`} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-3 font-black text-space">
              <MapPin size={17} /> Verlo en el radar
            </Link>
            <Link href="/" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/15 px-3 font-bold">
              <Search size={17} /> Buscar algo más
            </Link>
          </div>
        ) : (
          <div className="mt-5 rounded-3xl border border-primary/40 bg-panel/80 p-5 text-center">
            <p className="mb-1 font-black">{place.name} es parte de OrbiTú Villas</p>
            <p className="mb-4 text-sm text-ink/80">
              La guía de Villas de Irapuato hecha por los vecinos: comercios, oficios y casas que alguien de aquí conoce en persona.{" "}
              {creator.name.split(" ")[0]} los visita uno por uno.
            </p>
            <div className="flex flex-col gap-2">
              <Link href="/" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-5 font-black text-space">
                <Compass size={18} /> Ver qué más hay en Villas
              </Link>
              <Link href="/unirme" className="flex min-h-12 items-center justify-center rounded-2xl border border-white/15 px-5 font-bold">
                Vivo en Villas, quiero entrar
              </Link>
              <Link href="/unirme" className="pt-1 text-sm text-muted underline">
                ¿Tienes negocio u oficio? Súmalo
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
