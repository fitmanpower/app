import type { Metadata } from "next";
import { Suspense } from "react";
import { ConectarGoogle } from "@/ventas/ConectarGoogle";
import "@/ventas/reserva.css";

export const metadata: Metadata = { title: "Conectar Google Calendar · FitManPower", robots: { index: false } };

async function Contenido({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ConectarGoogle token={token} />;
}

export default function PaginaConectarGoogle({ params }: { params: Promise<{ token: string }> }) {
  return <Suspense fallback={<div className="center">Cargando…</div>}><Contenido params={params} /></Suspense>;
}
