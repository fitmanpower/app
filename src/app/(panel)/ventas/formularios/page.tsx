import { redirect } from "next/navigation";

// Los formularios se configuran dentro de cada calendario (Configuración › Calendarios › Formulario).
export default function Pagina() {
  redirect("/ventas/agendas");
}
