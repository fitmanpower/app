import type { Metadata } from "next";
import { Suspense } from "react";
import { PaginaBienvenida } from "@/productos/onboarding/PaginaBienvenida";
import "@/productos/contratos/contratos.css";
import "@/productos/onboarding/onboarding.css";

export const metadata: Metadata = { title: "Tus primeros pasos · FitManPower", robots: { index: false }, referrer: "strict-origin" }; // YouTube no reproduce sin saber desde qué web; solo ve el dominio, no el enlace.

async function Contenido({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PaginaBienvenida token={token} />;
}
export default function Pagina({ params }: { params: Promise<{ token: string }> }) {
  return <Suspense fallback={<div className="cf"><main>Cargando…</main></div>}><Contenido params={params} /></Suspense>;
}
