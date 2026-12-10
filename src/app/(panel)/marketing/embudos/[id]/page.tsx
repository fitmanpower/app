import { Suspense } from "react";
import { VistaEmbudo } from "@/marketing/vistas/embudos/VistaEmbudo";

export default async function PaginaEmbudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main>
      <Suspense fallback={<div className="empty">Cargando…</div>}>
        <VistaEmbudo id={id} />
      </Suspense>
    </main>
  );
}
