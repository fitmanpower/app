"use client";
// Página pública /lm/<slug>. ?prueba=1 con sesión del equipo enseña lo guardado aunque no esté publicado, y no cuenta en las métricas.
import { useEffect, useMemo, useState } from "react";
import { normalizar, type LMPublico } from "../motor";
import { RENDERERS } from "./renderers";
import { useSesionLM } from "./sesion";

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;

function Marco({ children, avance, prueba }: { children: React.ReactNode; avance?: number; prueba?: boolean }) {
  return (
    <div className="lmp">
      {avance != null && <div className="lmp-barra" aria-hidden><i style={{ width: `${avance * 100}%` }} /></div>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <header><img src={LOGO} alt="FitManPower" />{prueba && <span>Vista previa: no cuenta en las métricas</span>}</header>
      <main>{children}</main>
    </div>
  );
}

function Contenido({ lm: crudo, prueba }: { lm: LMPublico; prueba: boolean }) {
  const lm = useMemo(() => ({ ...crudo, config: normalizar(crudo.config, crudo.tipo) }), [crudo]);
  const ses = useSesionLM(lm, prueba), n = lm.config.preguntas.length, Tipo = RENDERERS[lm.tipo];
  return <Marco avance={n ? ses.paso / n : undefined} prueba={prueba}><Tipo lm={lm} ses={ses} /></Marco>;
}

export function PaginaLM({ slug, lm, prueba }: { slug: string; lm: LMPublico | null; prueba: boolean }) {
  const [borrador, setBorrador] = useState<LMPublico | null | "cargando">(prueba ? "cargando" : null);
  useEffect(() => { if (prueba) import("../datos").then((m) => m.leerParaPrueba(slug)).then(setBorrador, () => setBorrador(null)); }, [prueba, slug]);
  if (borrador === "cargando") return <Marco><p className="lmp-intro">Cargando…</p></Marco>;
  // Sin sesión, ?prueba=1 es la página normal: se ve lo publicado y cuenta.
  const ver = borrador ?? lm;
  if (!ver || !RENDERERS[ver.tipo]) return <Marco><h1>Esta página no está disponible</h1><p className="lmp-intro">Puede que el enlace haya cambiado. Escríbenos por Instagram y te lo pasamos.</p></Marco>;
  return <Contenido lm={ver} prueba={!!borrador} />;
}
