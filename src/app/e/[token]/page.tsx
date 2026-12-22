import type { Metadata } from "next";
import { Suspense } from "react";
import { PantallaIncrustada } from "@/pantallas/Publica";
import "@/pantallas/pantallas.css";

// Solo el reproductor de una grabación con enlace público, para meterlo en un iframe (landings, webs, Notion…). ?auto=1 empieza solo y sin sonido.
export const metadata: Metadata = { title: "Vídeo · FitManPower", robots: { index: false } };

async function Contenido({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ token }, q] = await Promise.all([params, searchParams]);
  return <PantallaIncrustada token={token} auto={q.auto === "1"} />;
}

export default function Pagina(props: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={null}><Contenido {...props} /></Suspense>;
}
