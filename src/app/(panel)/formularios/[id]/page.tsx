import { Editor } from "@/formularios/vistas/Editor";
import "@/formularios/vistas/panel.css";
import "@/formularios/publico/publico.css";

export default async function PaginaEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main className="frm-main"><Editor id={id} /></main>;
}
