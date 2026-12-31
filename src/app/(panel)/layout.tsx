// Estructura común del panel: menú lateral (Marketing, Configuración…), estado compartido, diálogos, el asistente de IA y el grabador de pantalla.
import { Suspense } from "react";
import { MarketingProvider } from "@/marketing/Contexto";
import { Lateral } from "@/marketing/componentes/Lateral";
import { Dialogos } from "@/marketing/componentes/Dialogos";
import { AsistenteProvider } from "@/asistente/Contexto";
import { PanelAsistente } from "@/asistente/Panel";
import { GrabadorProvider } from "@/pantallas/Grabador";
import "@/marketing/contenido.css";
import "@/ventas/ventas.css";

export default function LayoutPanel({ children }: { children: React.ReactNode }) {
  return (
    // El estado compartido mira la ruta (qué se puede editar en cada pantalla), que no se sabe al compilar.
    <Suspense fallback={<div className="center">Cargando…</div>}><MarketingProvider>
      <AsistenteProvider>
        <GrabadorProvider>
          <div className="shell">
            <Lateral />
            <div className="area">{children}</div>
          </div>
          <Dialogos />
          <PanelAsistente />
        </GrabadorProvider>
      </AsistenteProvider>
    </MarketingProvider></Suspense>
  );
}
