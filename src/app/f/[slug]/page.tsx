import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { AvisarAltura } from "@/landings/publico/AvisarAltura";
import { Publico } from "@/formularios/publico/Publico";
import "@/formularios/publico/publico.css";
import { plano } from "@/formularios/rico";

// Formulario público (se abre sin iniciar sesión). ?prueba=1 con sesión de editor = probar el borrador sin publicarlo.
// Título y descripción del enlace (lo que sale al compartirlo por WhatsApp): el nombre del formulario y su bienvenida.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  let titulo = "FitManPower", texto = "Formulario de FitManPower";
  try {
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-formularios?accion=info`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug }),
      signal: AbortSignal.timeout(3000), next: { revalidate: 300 },
    });
    const j = await r.json();
    const bienvenida = j?.contenido?.preguntas?.find((p: { tipo: string }) => p.tipo === "bienvenida");
    if (r.ok && j?.nombre) {
      titulo = `${bienvenida?.titulo || j.nombre} · FitManPower`;
      if (bienvenida?.ayuda) texto = plano(String(bienvenida.ayuda)).replace(/\s+/g, " ").slice(0, 180);
    }
  } catch { /* sin datos: título genérico */ }
  return {
    title: titulo, description: texto, robots: { index: false },
    openGraph: { title: titulo, description: texto, siteName: "FitManPower", type: "website", images: [{ url: "/og-fitmanpower-2.png", width: 1200, height: 630 }] },
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

async function Contenido({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  return <><Publico slug={slug} prueba={q.prueba === "1"} /><AvisarAltura /></>;
}

export default function PaginaFormulario(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<div className="center">Cargando…</div>}><Contenido {...props} /></Suspense>;
}
