// Estructura común del panel: menú lateral (Marketing, Configuración…), estado compartido y diálogos.
import { MarketingProvider } from "@/marketing/Contexto";
import { Lateral } from "@/marketing/componentes/Lateral";
import { Dialogos } from "@/marketing/componentes/Dialogos";
import "@/marketing/contenido.css";
import "@/ventas/ventas.css";

export default function LayoutPanel({ children }: { children: React.ReactNode }) {
  return (
    <MarketingProvider>
      <div className="shell">
        <Lateral />
        <div className="area">{children}</div>
      </div>
      <Dialogos />
    </MarketingProvider>
  );
}
