// Instagram es un embudo especial: tiene sus propias pestañas (Hoy, Planificar, Perfil, Contenidos).
import { Cabecera } from "@/marketing/componentes/Cabecera";

export default function LayoutInstagram({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Cabecera />
      <main>{children}</main>
    </>
  );
}
