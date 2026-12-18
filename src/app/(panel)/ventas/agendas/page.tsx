import "@/formularios/vistas/panel.css";
import "@/formularios/publico/publico.css";
import { Pestanas } from "@/ventas/vistas/Pestanas";
import { VistaAgendas } from "@/ventas/vistas/VistaAgendas";

export default function Pagina() {
  return <main><Pestanas /><VistaAgendas /></main>;
}
