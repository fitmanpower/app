import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { createClient } from "@supabase/supabase-js";
import { normalizar, type Landing } from "@/landings/modelo";
import { Render, urlFuente } from "@/landings/Render";
import { Cliente } from "@/landings/publico/Cliente";
import { Prueba } from "@/landings/publico/Prueba";
import "@/landings/pagina.css";

// Landing pública: team.fitmanpower.com/p/<slug>. Se pinta en el servidor (rápida y visible para Google y Meta).
// ?prueba=1 con sesión del equipo = ver el borrador sin publicarlo.
async function leer(slug: string): Promise<{ nombre: string; contenido: Landing } | null> {
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return null;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data } = await sb.rpc("mkt_lan_publica", { s: slug });
  if (!data || typeof data !== "object") return null;
  const d = data as { nombre: string; contenido: unknown };
  return { nombre: d.nombre, contenido: normalizar(d.contenido) };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await leer(slug).catch(() => null);
  if (!p) return { title: "FitManPower", robots: { index: false } };
  const a = p.contenido.ajustes, titulo = a.titulo || p.nombre;
  return {
    title: titulo, description: a.descripcion || undefined, robots: { index: !!a.indexar },
    openGraph: { title: titulo, description: a.descripcion || undefined, siteName: "FitManPower", type: "website", images: a.imagen ? [{ url: a.imagen }] : [{ url: "/og-fitmanpower.png", width: 1200, height: 630 }] },
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function Contenido({ params, searchParams }: Props) {
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  if (q.prueba === "1") return <Prueba slug={slug} />;
  const p = await leer(slug);
  if (!p) return <div className="lp-no"><b>Esta página no existe o ya no está disponible.</b></div>;
  const consulta = new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : v != null ? [[k, v]] : []))).toString();
  return (
    <div className="lp-publica">
      <link rel="stylesheet" href={urlFuente(p.contenido.ajustes.fuente)} />
      <Render landing={p.contenido} consulta={consulta} />
      <Cliente slug={slug} ajustes={p.contenido.ajustes} prueba={false} />
    </div>
  );
}

export default function PaginaLanding(props: Props) {
  return <Suspense fallback={<div className="lp-no">Cargando…</div>}><Contenido {...props} /></Suspense>;
}
