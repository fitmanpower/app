import type { Metadata } from "next";
import { PantallaPublica } from "@/pantallas/Publica";
import "@/marketing/contenido.css";
import "@/crm/crm.css";
import "@/pantallas/pantallas.css";

// Grabación de pantalla compartida con enlace público (se ve sin entrar en la app).
export const metadata: Metadata = { title: "Vídeo · FitManPower", robots: { index: false } };

export default async function Pagina({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PantallaPublica token={token} />;
}
