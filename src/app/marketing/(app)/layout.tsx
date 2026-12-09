// Estructura común de las pestañas de marketing: cabecera con pestañas, estado compartido y diálogos.
import { MarketingProvider } from "@/marketing/Contexto";
import { Cabecera } from "@/marketing/componentes/Cabecera";
import { Dialogos } from "@/marketing/componentes/Dialogos";
import "@/marketing/contenido.css";

export default function LayoutMarketing({ children }: { children: React.ReactNode }) {
  return (
    <MarketingProvider>
      <Cabecera />
      <main>{children}</main>
      <Dialogos />
    </MarketingProvider>
  );
}
