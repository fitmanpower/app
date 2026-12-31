import type { Metadata, Viewport } from "next";
import { cache, Suspense } from "react";
import { leerPublico } from "@/marketing/leadmagnets/publico/api";
import { PaginaLM } from "@/marketing/leadmagnets/publico/PaginaLM";
import "@/marketing/leadmagnets/publico/lm.css";

// Lead magnet público (se abre sin iniciar sesión). ?prueba=1 con sesión del equipo = vista previa, sin publicar ni guardar.
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const leer = cache((slug: string) => leerPublico(slug).catch(() => null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const titulo = (await leer((await params).slug))?.nombre || "FitManPower";
  return {
    title: titulo, robots: { index: false },
    openGraph: { title: titulo, siteName: "FitManPower", type: "website", images: [{ url: "/og-fitmanpower-2.png", width: 1200, height: 630 }] },
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

async function Contenido({ params, searchParams }: Props) {
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  return <PaginaLM slug={slug} pagina={await leer(slug)} prueba={q.prueba === "1"} />;
}
export default function PaginaLeadMagnet(props: Props) {
  return <Suspense fallback={<div className="center">Cargando…</div>}><Contenido {...props} /></Suspense>;
}
