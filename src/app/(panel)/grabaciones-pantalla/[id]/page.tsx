import { Suspense } from "react";
import { DetallePantalla } from "@/pantallas/Detalle";

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DetallePantalla id={id} />;
}

export default function Pagina({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div className="pan-pag">Cargando…</div>}><Contenido params={params} /></Suspense>;
}
