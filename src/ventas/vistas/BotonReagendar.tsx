"use client";
// Botón «Reagendar» de las listas de Calendarios: lo ve quien puede mover esa llamada (quien edita Calendarios, su closer o el responsable).
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerVisibles, type Visibles } from "@/closer/datos";
import { REAGENDABLES, type Cita } from "../logica";

export function usePuedeReagendar() {
  const { sesion, edita } = useMarketing(), editor = edita("calendarios");
  const [vis, setVis] = useState<Visibles | null>(null);
  useEffect(() => { leerVisibles(sesion.empresaId).then(setVis, () => {}); }, [sesion.empresaId]);
  return (c: Pick<Cita, "estado" | "equipo_id">) => REAGENDABLES.includes(c.estado) && (editor || !!vis?.admin || (!!c.equipo_id && !!vis?.ids.includes(c.equipo_id)));
}

export const BotonReagendar = ({ onClick, className = "btn mini" }: { onClick: () => void; className?: string }) =>
  <button type="button" className={className} onClick={onClick} title="Ponerle otra hora o mandarle el enlace para que elija">📅 Reagendar</button>;
