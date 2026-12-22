import type { Metadata } from "next";
import { Suspense } from "react";
import { PantallaPublica } from "@/pantallas/Publica";
import "@/marketing/contenido.css";
import "@/crm/crm.css";
import "@/pantallas/pantallas.css";

// Grabación de pantalla compartida con enlace público (se ve sin entrar en la app).
export const metadata: Metadata = { title: "Vídeo · FitManPower", robots: { index: false } };

async function Contenido({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PantallaPublica token={token} />;
}

export default function Pagina({ params }: { params: Promise<{ token: string }> }) {
  return <Suspense fallback={<div className="pan-publica">Cargando…</div>}><Contenido params={params} /></Suspense>;
}
