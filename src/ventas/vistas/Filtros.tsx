"use client";
// Filtros comunes de Calendario, Lista y Pipeline: origen (grupo del calendario), closer y estado de la llamada.
// Vacío = todos. En el calendario el filtro de estado también tiene «Bloqueo» (ocupado en Google o día cerrado).
import { useState } from "react";
import { ESTADOS_ELEGIBLES, FUENTES_AGENDA, type Agenda, type Cita, type Persona } from "../logica";
import { FiltroMulti } from "./FiltroMulti";

export type ValorFiltros = { origen: string[]; quien: string[]; estado: string[] };
export const BLOQUEO = "bloqueo";

export function useFiltros() {
  const [f, setF] = useState<ValorFiltros>({ origen: [], quien: [], estado: [] });
  return [f, setF] as const;
}

/** ¿La llamada pasa los filtros elegidos? */
export const pasaFiltros = (f: ValorFiltros, c: Cita, agendas: Agenda[]) =>
  (!f.quien.length || f.quien.includes(c.equipo_id ?? ""))
  && (!f.origen.length || f.origen.includes(agendas.find((a) => a.id === c.agenda_id)?.fuente ?? "otra"))
  && (!f.estado.length || f.estado.includes(c.estado));

/** ¿Se enseñan los bloqueos? Sí si no se filtra por estado o si se ha marcado «Bloqueo». */
export const verBloqueos = (f: ValorFiltros) => !f.estado.length || f.estado.includes(BLOQUEO);

export function Filtros({ f, setF, agendas, equipo, conBloqueo = false, estados }: {
  f: ValorFiltros; setF: (f: ValorFiltros) => void; agendas: Agenda[]; equipo: Persona[]; conBloqueo?: boolean; estados?: string[];
}) {
  const opEstados = [
    ...ESTADOS_ELEGIBLES.filter((e) => !estados || estados.includes(e.k)).map((e) => ({ k: e.k, t: e.t, color: e.color })),
    ...(conBloqueo ? [{ k: BLOQUEO, t: "Bloqueo", color: "#98a2b3" }] : []),
  ];
  return (
    <div className="gc-filtros">
      <FiltroMulti todos="Todos los orígenes" etiqueta="Filtrar por origen" valor={f.origen} onCambio={(origen) => setF({ ...f, origen })}
        opciones={FUENTES_AGENDA.filter((x) => agendas.some((a) => a.fuente === x.k)).map((x) => ({ k: x.k, t: x.t.replace(/ \(.*\)$/, "") }))} />
      <FiltroMulti todos="Todos los closers" etiqueta="Filtrar por closer" valor={f.quien} onCambio={(quien) => setF({ ...f, quien })}
        opciones={equipo.filter((p) => p.roles.includes("closer")).map((p) => ({ k: p.id, t: p.nombre }))} />
      <FiltroMulti todos="Todos los estados" etiqueta="Filtrar por estado" valor={f.estado} onCambio={(estado) => setF({ ...f, estado })} opciones={opEstados} />
    </div>
  );
}
