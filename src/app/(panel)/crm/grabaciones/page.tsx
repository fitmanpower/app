import { redirect } from "next/navigation";

// Las grabaciones tienen ahora su propio apartado en el menú: Llamadas.
export default function Pagina() { redirect("/llamadas"); }
