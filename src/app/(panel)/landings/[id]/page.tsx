import { Editor } from "@/landings/vistas/Editor";
import "@/formularios/vistas/panel.css";
import "@/landings/vistas/editor.css";
import { CSS_LANDING } from "@/landings/estilos";

export default async function PaginaEditorLanding({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main className="lpe-main"><style dangerouslySetInnerHTML={{ __html: CSS_LANDING }} /><Editor id={id} /></main>;
}
