import type { Metadata } from "next";
import { Suspense } from "react";
import { GestionarCita } from "@/ventas/GestionarCita";
import "@/ventas/reserva.css";

export const metadata: Metadata = { title: "Tu llamada · FitManPower", robots: { index: false } };

async function Contenido({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <GestionarCita token={token} />;
}

export default function PaginaGestionarCita({ params }: { params: Promise<{ token: string }> }) {
  return <Suspense fallback={<div className="center">Cargando…</div>}><Contenido params={params} /></Suspense>;
}
