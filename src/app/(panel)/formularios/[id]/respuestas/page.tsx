import { VistaRespuestas } from "@/formularios/vistas/VistaRespuestas";
import "@/formularios/vistas/panel.css";

export default async function PaginaRespuestas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main><VistaRespuestas id={id} /></main>;
}
