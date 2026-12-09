// Estructura común de las pestañas de marketing: cabecera con pestañas y estado compartido.
import { MarketingProvider } from "@/marketing/Contexto";
import { Cabecera } from "@/marketing/componentes/Cabecera";
import "@/marketing/contenido.css";

export default function LayoutMarketing({ children }: { children: React.ReactNode }) {
  return (
    <MarketingProvider>
      <Cabecera />
      <main>{children}</main>
    </MarketingProvider>
  );
}
