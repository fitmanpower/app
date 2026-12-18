// Estructura común del panel: menú lateral (Marketing, Configuración…), estado compartido, diálogos y el asistente de IA.
import { MarketingProvider } from "@/marketing/Contexto";
import { Lateral } from "@/marketing/componentes/Lateral";
import { Dialogos } from "@/marketing/componentes/Dialogos";
import { AsistenteProvider } from "@/asistente/Contexto";
import { PanelAsistente } from "@/asistente/Panel";
import "@/marketing/contenido.css";
import "@/ventas/ventas.css";

export default function LayoutPanel({ children }: { children: React.ReactNode }) {
  return (
    <MarketingProvider>
      <AsistenteProvider>
        <div className="shell">
          <Lateral />
          <div className="area">{children}</div>
        </div>
        <Dialogos />
        <PanelAsistente />
      </AsistenteProvider>
    </MarketingProvider>
  );
}
