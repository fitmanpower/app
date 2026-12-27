import type { Metadata } from "next";
import { infoEnlace } from "@/pantallas/infoEnlace";
import { Suspense } from "react";
import { PantallaPublica } from "@/pantallas/Publica";
import "@/marketing/contenido.css";
import "@/crm/crm.css";
import "@/pantallas/pantallas.css";

// Grabación de pantalla compartida con enlace público (se ve sin entrar en la app).
// Vista previa del enlace (WhatsApp…): título del vídeo, quién lo grabó y su miniatura.
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const i = await infoEnlace(token);
  const dur = i?.duracion_s ? ` · ${Math.floor(i.duracion_s / 60)}:${String(Math.round(i.duracion_s % 60)).padStart(2, "0")}` : "";
  const titulo = i?.titulo ? `▶ ${i.titulo}` : "Vídeo · FitManPower";
  const texto = (i?.descripcion || i?.resumen || (i?.autor ? `Vídeo de ${i.autor}` : "Vídeo de FitManPower")).replace(/\s+/g, " ").slice(0, 180) + dur;
  const imagen = i?.poster ? { url: `/v/${token}/miniatura`, width: 1200, height: 675, alt: i.titulo } : { url: "/og-fitmanpower-2.png", width: 1200, height: 630 };
  return {
    title: titulo, description: texto, robots: { index: false },
    openGraph: { title: titulo, description: texto, siteName: "FitManPower", type: "video.other", url: `/v/${token}`, images: [imagen] },
    twitter: { card: "summary_large_image", title: titulo, description: texto, images: [imagen.url] },
  };
}

async function Contenido({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PantallaPublica token={token} />;
}

export default function Pagina({ params }: { params: Promise<{ token: string }> }) {
  return <Suspense fallback={<div className="pan-publica">Cargando…</div>}><Contenido params={params} /></Suspense>;
}
