import { EditorLM } from "@/marketing/leadmagnets/vistas/EditorLM";
import "@/marketing/leadmagnets/vistas/panel.css";

export default async function PaginaEditorLeadMagnet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main><EditorLM id={decodeURIComponent(id)} /></main>;
}
