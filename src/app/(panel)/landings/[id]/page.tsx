import { Editor } from "@/landings/vistas/Editor";
import "@/formularios/vistas/panel.css";
import "@/landings/vistas/editor.css";
import "@/landings/pagina.css";

export default async function PaginaEditorLanding({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main className="lpe-main"><Editor id={id} /></main>;
}
