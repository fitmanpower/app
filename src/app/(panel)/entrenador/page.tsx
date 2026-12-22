import { redirect } from "next/navigation";

// Oculto (Carlos, 22-dic): habrá un inicio común para todo el equipo que cambiará según el puesto. Las tareas del día y los
// avisos del entrenador siguen hechos en src/entrenador (VistaInicio y entrenador.css) para montarlos ahí.
export default function Pagina() { redirect("/"); }
