import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { leerPublico } from "@/marketing/leadmagnets/publico/api";
import { PaginaLM } from "@/marketing/leadmagnets/publico/PaginaLM";
import "@/marketing/leadmagnets/publico/lm.css";

// Lead magnet público (se abre sin iniciar sesión). ?prueba=1 con sesión del equipo = vista previa, sin publicar ni contar.
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lm = await leerPublico((await params).slug).catch(() => null);
  const titulo = lm?.nombre ? `${lm.nombre} · FitManPower` : "FitManPower", texto = lm?.promesa || "FitManPower";
  return {
    title: titulo, description: texto, robots: { index: false },
    openGraph: { title: titulo, description: texto, siteName: "FitManPower", type: "website", images: [{ url: "/og-fitmanpower-2.png", width: 1200, height: 630 }] },
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

async function Contenido({ params, searchParams }: Props) {
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  return <PaginaLM slug={slug} lm={await leerPublico(slug).catch(() => null)} prueba={q.prueba === "1"} vivo={q.vivo === "1"} />;
}

export default function PaginaLeadMagnet(props: Props) {
  return <Suspense fallback={<div className="center">Cargando…</div>}><Contenido {...props} /></Suspense>;
}
