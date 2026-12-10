import { redirect } from "next/navigation";

// Las stories están dentro de Contenidos (botón «Stories»).
export default function PaginaStories() {
  redirect("/marketing/contenidos");
}
