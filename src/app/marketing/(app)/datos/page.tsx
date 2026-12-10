import { redirect } from "next/navigation";

// Pestaña antigua: su contenido está ahora en Contenidos.
export default function Antigua() {
  redirect("/marketing/contenidos");
}
