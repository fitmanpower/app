"use client";
// Una grabación de pantalla dentro de un documento de Sistemas (bloque Vídeo con /grabaciones-pantalla/<id>).
import Link from "next/link";
import { useEffect, useState } from "react";
import { enlacesVideo, leerPantalla, posters, type Pantalla } from "./datos";
import { Reproductor } from "./Reproductor";

export const idDePantalla = (url: string) => /\/grabaciones-pantalla\/([0-9a-f-]{36})/i.exec(url ?? "")?.[1] ?? null;

export function VideoEnDoc({ id }: { id: string }) {
  const [p, setP] = useState<Pantalla | null | undefined>(undefined);
  const [partes, setPartes] = useState<string[] | null>(null);
  const [poster, setPoster] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    leerPantalla(id).then((x) => {
      if (!vivo) return;
      setP(x);
      if (x) {
        enlacesVideo(x).then((u) => { if (vivo) setPartes(u); }, () => { if (vivo) setPartes([]); });
        posters([x]).then((m) => { if (vivo) setPoster(m[x.id] ?? null); }, () => {});
      }
    }, () => { if (vivo) setP(null); });
    return () => { vivo = false; };
  }, [id]);
  if (p === null) return <p className="m">🎬 Grabación de pantalla no encontrada (o sin acceso).</p>;
  return (
    <div className="pan-en-doc">
      <Reproductor partes={p ? partes : null} mime={p?.video?.mime} duracion={p?.duracion_s} recortes={p?.recortes ?? []} poster={poster} compacto />
      <div className="pan-pie"><span className="m">🎬 {p?.titulo ?? "Cargando…"}</span><Link href={`/grabaciones-pantalla/${id}`}>Abrir con transcripción →</Link></div>
    </div>
  );
}
