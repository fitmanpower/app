import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Publico } from "@/formularios/publico/Publico";
import "@/formularios/publico/publico.css";

// Formulario público (se abre sin iniciar sesión). ?prueba=1 con sesión de editor = probar el borrador sin publicarlo.
export const metadata: Metadata = { title: "FitManPower", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

async function Contenido({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  return <Publico slug={slug} prueba={q.prueba === "1"} />;
}

export default function PaginaFormulario(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<div className="center">Cargando…</div>}><Contenido {...props} /></Suspense>;
}
