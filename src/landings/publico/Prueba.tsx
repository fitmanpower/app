"use client";
// Vista previa del borrador (solo con sesión del equipo): /p/<slug>?prueba=1
import { useEffect, useState } from "react";
import { leerPaginaPorSlug } from "../datos";
import type { Landing } from "../modelo";
import { Render, urlFuente } from "../Render";
import { Cliente } from "./Cliente";

export function Prueba({ slug }: { slug: string }) {
  const [l, setL] = useState<Landing | null | false>(null);
  useEffect(() => { leerPaginaPorSlug(slug).then((p) => setL(p?.borrador ?? false), () => setL(false)); }, [slug]);
  if (l === null) return <div className="lp-no">Cargando el borrador…</div>;
  if (!l) return <div className="lp-no"><b>No se puede ver este borrador.</b><span>Entra en la app con tu cuenta del equipo y vuelve a abrir el enlace.</span></div>;
  return (
    <div className="lp-publica">
      <link rel="stylesheet" href={urlFuente(l.ajustes.fuente)} />
      <div className="lp-aviso-prueba">Vista previa del borrador · la gente ve la versión publicada</div>
      <Render landing={l} />
      <Cliente slug={slug} ajustes={l.ajustes} prueba />
    </div>
  );
}
