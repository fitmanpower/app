import { redirect } from "next/navigation";

// Las conexiones están en Configuración.
export default function PaginaConexionesAntigua() {
  redirect("/configuracion/conexiones");
}
