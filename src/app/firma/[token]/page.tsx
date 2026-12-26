import type { Metadata } from "next";
import { Suspense } from "react";
import { PaginaFirma } from "@/productos/contratos/PaginaFirma";
import "@/productos/contratos/contratos.css";

export const metadata: Metadata = { title: "Tu contrato · FitManPower", robots: { index: false }, referrer: "no-referrer" };

async function Contenido({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PaginaFirma token={token} />;
}
export default function Pagina({ params }: { params: Promise<{ token: string }> }) {
  return <Suspense fallback={<div className="cf"><main>Cargando…</main></div>}><Contenido params={params} /></Suspense>;
}
