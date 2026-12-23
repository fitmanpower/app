"use client";
// Botón para entrar a la videollamada de una llamada agendada (tablas) y franja con la llamada y su botón (arriba del chat).
import { nombreReunion, sePuedeEntrar, type Reunion } from "../reunion";

const cuando = (d: string) => new Date(d).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function EnlaceReunion({ cita }: { cita: Reunion | null | undefined }) {
  if (!cita?.meet_url || !sePuedeEntrar(cita)) return null;
  return <a className="vr-entrar" href={cita.meet_url} target="_blank" rel="noopener noreferrer" title={`Abrir la videollamada del ${cuando(cita.inicio)}`}>🎥 Entrar a {nombreReunion(cita.meet_url)} ↗</a>;
}

export function FranjaReunion({ cita }: { cita: Reunion | null | undefined }) {
  if (!cita || !sePuedeEntrar(cita)) return null;
  return <div className="vr-franja"><span>Llamada: <b>{cuando(cita.inicio)}</b></span><EnlaceReunion cita={cita} /></div>;
}
