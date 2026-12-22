import { VistaSala } from "@/salas/vistas/VistaSala";
import "@/formularios/vistas/panel.css";
import "@/landings/vistas/editor.css";
import "@/salas/sala.css";
import "@/salas/vistas/panel.css";

export default async function PaginaSala({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main><VistaSala id={id} /></main>;
}
