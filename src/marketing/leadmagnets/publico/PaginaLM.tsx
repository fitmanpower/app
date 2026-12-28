"use client";
// Página pública /lm/<slug>. ?prueba=1 con sesión del equipo enseña lo guardado aunque no esté publicado, y no cuenta en las métricas.
import { useCallback, useEffect, useMemo, useState } from "react";
import { normalizar, type LMPublico } from "../motor";
import { Medida } from "./Medida";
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

function Contenido({ lm: crudo, prueba, alFallar }: { lm: LMPublico; prueba: boolean; alFallar?: (m: string) => void }) {
  const lm = useMemo(() => ({ ...crudo, config: normalizar(crudo.config, crudo.tipo) }), [crudo]);
  return lm.tipo === "medida" ? <Medida lm={lm} prueba={prueba} alFallar={alFallar} /> : <PorTipo lm={lm} tipo={lm.tipo} prueba={prueba} />;
}
function PorTipo({ lm, tipo, prueba }: { lm: LMPublico; tipo: Exclude<LMPublico["tipo"], "medida">; prueba: boolean }) {
  const ses = useSesionLM(lm, prueba), n = lm.config.preguntas.length, Tipo = RENDERERS[tipo];
  return <Marco avance={n ? ses.paso / n : undefined} prueba={prueba}><Tipo lm={lm} ses={ses} /></Marco>;
}

/** Dentro del panel: enseña lo que se está editando, sin guardar. Solo atiende a la propia app. */
export type Vivo = { lmVivo: LMPublico };
function EnVivo() {
  const [lm, setLm] = useState<LMPublico | null>(null);
  const alFallar = useCallback((m: string) => window.parent.postMessage({ lmFallo: m }, window.location.origin), []);
  useEffect(() => {
    const oir = (e: MessageEvent) => { if (e.origin === window.location.origin && e.source === window.parent && (e.data as Vivo)?.lmVivo) setLm((e.data as Vivo).lmVivo); };
    window.addEventListener("message", oir);
    window.parent.postMessage({ lmListo: true }, window.location.origin);
    return () => window.removeEventListener("message", oir);
  }, []);
  return lm ? <Contenido lm={lm} prueba alFallar={alFallar} /> : <Marco><p className="lmp-intro">Cargando…</p></Marco>;
}

export function PaginaLM({ slug, lm, prueba, vivo }: { slug: string; lm: LMPublico | null; prueba: boolean; vivo?: boolean }) {
  return vivo ? <EnVivo /> : <Pagina slug={slug} lm={lm} prueba={prueba} />;
}
function Pagina({ slug, lm, prueba }: { slug: string; lm: LMPublico | null; prueba: boolean }) {
  const [borrador, setBorrador] = useState<LMPublico | null | "cargando">(prueba ? "cargando" : null);
  useEffect(() => { if (prueba) import("../datos").then((m) => m.leerParaPrueba(slug)).then(setBorrador, () => setBorrador(null)); }, [prueba, slug]);
  if (borrador === "cargando") return <Marco><p className="lmp-intro">Cargando…</p></Marco>;
  // Sin sesión, ?prueba=1 es la página normal: se ve lo publicado y cuenta.
  const ver = borrador ?? lm;
  if (!ver || (ver.tipo === "medida" ? !ver.html : !RENDERERS[ver.tipo])) return <Marco><h1>Esta página no está disponible</h1><p className="lmp-intro">Puede que el enlace haya cambiado. Escríbenos por Instagram y te lo pasamos.</p></Marco>;
  return <Contenido lm={ver} prueba={!!borrador} />;
}
