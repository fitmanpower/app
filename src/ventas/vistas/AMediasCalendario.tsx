"use client";
// «Si lo deja a medias», dentro de la pestaña Formulario del calendario: qué se le manda a quien empieza la reserva
// (deja sus datos) y no termina. Son los recordatorios del formulario elegido, editados aquí sin salir del calendario.
// Al guardar se lee el formulario de nuevo y solo se cambian los recordatorios (no pisa las preguntas) y se publica.
import { useState } from "react";
import { guardarFormulario, leerFormulario, publicar, type Formulario as Frm } from "@/formularios/datos";
import type { Recordatorio } from "@/formularios/motor";
import { RecordatoriosEditor, useNumerosWa } from "@/formularios/vistas/RecordatoriosEditor";

export function AMediasCalendario({ f, editor, aviso, onGuardado }: { f: Frm; editor: boolean; aviso: (t: string) => void; onGuardado: () => void }) {
  const [rs, setRs] = useState<Recordatorio[]>(f.borrador.recordatorios ?? []);
  const [cambios, setCambios] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const numeros = useNumerosWa(f.empresa_id);
  const guardar = async () => {
    setGuardando(true);
    try {
      const ya = await leerFormulario(f.id);
      if (!ya) throw new Error("El formulario ya no existe");
      const borrador = { ...ya.borrador, recordatorios: rs };
      await guardarFormulario(f.id, { borrador });
      await publicar(f.id, borrador);
      if (!ya.publicado || !ya.activo) await guardarFormulario(f.id, { activo: true });
      setCambios(false); onGuardado();
      aviso("Guardado y publicado: ya se aplica a quien lo deje a medias desde ahora.");
    } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
    setGuardando(false);
  };
  return (
    <div className="gpc gam">
      <p className="meta">Si alguien deja sus datos y no termina (no responde las preguntas o no elige hora), pasado el tiempo que elijas se le manda un mensaje con un enlace para seguir justo donde lo dejó y reservar. Puedes poner varios (p. ej. un WhatsApp a la hora y otro al día siguiente). Se manda una vez por persona, solo a quien lo deje a medias a partir de ahora, y queda como nota interna en su conversación.</p>
      <RecordatoriosEditor rs={rs} poner={(x) => { setRs(x); setCambios(true); }} numeros={numeros} editor={editor} calendario />
      {editor && <div className="gpc-pie">
        <button className="btn primary" type="button" disabled={!cambios || guardando} onClick={guardar}>{guardando ? "Guardando…" : cambios ? "Guardar y publicar" : "Guardado"}</button>
      </div>}
    </div>
  );
}
