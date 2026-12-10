import { Suspense } from "react";
import { VistaConexiones } from "@/marketing/vistas/configuracion/VistaConexiones";

export default function PaginaConexiones() {
  return (
    <main>
      <Suspense fallback={<div className="empty">Cargando…</div>}>
        <VistaConexiones />
      </Suspense>
    </main>
  );
}
