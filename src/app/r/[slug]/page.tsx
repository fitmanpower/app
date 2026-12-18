import type { Metadata } from "next";
import { Suspense } from "react";
import { Reserva } from "@/ventas/Reserva";
import "@/ventas/reserva.css";
import "@/formularios/publico/publico.css";

export const metadata: Metadata = {
  title: "Reserva tu llamada · FitManPower", description: "Elige el día y la hora de tu llamada con el equipo de FitManPower.", robots: { index: false },
  openGraph: { title: "Reserva tu llamada · FitManPower", description: "Elige el día y la hora de tu llamada con el equipo de FitManPower.", siteName: "FitManPower", images: [{ url: "/og-fitmanpower.png", width: 1200, height: 630 }] },
};

async function Contenido({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Reserva slug={slug} />;
}

export default function PaginaReserva({ params }: { params: Promise<{ slug: string }> }) {
  return <Suspense fallback={<div className="center">Cargando…</div>}><Contenido params={params} /></Suspense>;
}
