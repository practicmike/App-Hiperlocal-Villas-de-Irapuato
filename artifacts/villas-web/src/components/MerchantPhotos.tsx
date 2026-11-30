/**
 * Fotos del negocio desde su link: el negocio sube, borra y elige su portada.
 */
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useMerchantGetPhotos,
  getMerchantGetPhotosQueryKey,
  merchantDeletePhoto,
  merchantSetCoverPhoto,
  getGetUniverseQueryKey,
} from "@workspace/api-client-react";
import { ImagePlus, Images, Trash2 } from "lucide-react";
import { shrinkPhoto, uploadPhoto } from "@/lib/photo";

export function MerchantPhotos() {
  const qc = useQueryClient();
  const { data } = useMerchantGetPhotos({ query: { queryKey: getMerchantGetPhotosQueryKey() } });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  if (!data) return null;
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: getMerchantGetPhotosQueryKey() });
    void qc.invalidateQueries({ queryKey: getGetUniverseQueryKey() });
  };
  const full = data.photos.length >= data.max;

  const upload = async (f: File) => {
    setBusy(true);
    setErr(null);
    try {
      await uploadPhoto("/api/merchant/photos", await shrinkPhoto(f));
      refresh();
    } catch (e) {
      setErr((e as Error).message || "No se pudo subir la foto.");
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  };

  return (
    <div className="rounded-3xl border border-white/10 bg-panel p-4">
      <p className="flex items-center gap-2 font-black">
        <Images size={18} className="text-[#6eb5ff]" /> Fotos de tu negocio
      </p>
      <p className="mb-3 text-xs text-muted">La primera es tu portada: es la que ven los vecinos en tu tarjeta.</p>
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      <div className="grid grid-cols-3 gap-2">
        {data.photos.map((p, i) => (
          <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl bg-space-2">
            <img src={`${base}${p.url}`} alt="" className="h-full w-full object-cover" />
            {i === 0 ? (
              <span className="absolute left-1 top-1 rounded-full bg-[#E6C882] px-2 py-0.5 text-[10px] font-black text-space">Portada</span>
            ) : (
              <button
                type="button"
                onClick={() => void merchantSetCoverPhoto(p.id).then(refresh)}
                className="absolute left-1 top-1 whitespace-nowrap rounded-full bg-space/85 px-2 py-1 text-[10px] font-bold"
              >
                Hacer portada
              </button>
            )}
            <button
              type="button"
              onClick={() => void merchantDeletePhoto(p.id).then(refresh)}
              className="absolute bottom-1 right-1 rounded-full bg-space/80 p-1.5 text-alert"
              aria-label="Borrar foto"
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {!full && (
          <button
            type="button"
            disabled={busy}
            onClick={() => file.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/25 text-xs text-muted disabled:opacity-50"
          >
            <ImagePlus size={20} />
            {busy ? "Subiendo…" : "Subir foto"}
          </button>
        )}
      </div>
      {full && <p className="mt-2 text-xs text-muted">Ya tienes {data.max}. Borra una para subir otra.</p>}
      {err && <p className="mt-2 text-sm text-alert">{err}</p>}
    </div>
  );
}
