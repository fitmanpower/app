import { Suspense } from "react";
import { DetallePantalla } from "@/pantallas/Detalle";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense fallback={<div className="pan-pag">Cargando…</div>}><DetallePantalla id={id} /></Suspense>;
}
