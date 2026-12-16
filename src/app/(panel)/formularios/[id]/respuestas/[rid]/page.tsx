import { FichaRespuesta } from "@/formularios/vistas/FichaRespuesta";
import "@/formularios/vistas/panel.css";

export default async function PaginaRespuesta({ params }: { params: Promise<{ id: string; rid: string }> }) {
  const { id, rid } = await params;
  return <main><FichaRespuesta id={id} rid={rid} /></main>;
}
