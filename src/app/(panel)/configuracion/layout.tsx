// Configuración es un solo apartado del menú; sus partes van en pestañas.
import { PestanasConfiguracion } from "@/configuracion/Pestanas";

export default function LayoutConfiguracion({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PestanasConfiguracion />
      {children}
    </>
  );
}
