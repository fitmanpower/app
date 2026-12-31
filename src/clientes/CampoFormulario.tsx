"use client";
// Elegir el formulario de una tarea y ver sus preguntas ahí mismo, sin salir del editor.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import type { Kit } from "./kit";
import { Sel } from "./ui";

const TIPOS: Record<string, string> = { short: "Respuesta corta", long: "Respuesta larga", single: "Opción única", multi: "Opción múltiple", number: "Número", scale: "Del 1 al 5", yesno: "Sí / No", file: "Archivo" };

/** Desplegable con las preguntas de un formulario, solo para leerlas. */
export function PreguntasFormulario({ fm }: { fm: any }) {
  const qs: any[] = fm?.questions || [];
  if (!fm) return null;
  if (!qs.length) return <p className="note">Este formulario aún no tiene preguntas.</p>;
  return (
    <details className="fpreg">
      <summary>{qs.length === 1 ? "Ver la pregunta" : `Ver las ${qs.length} preguntas`}</summary>
      <ol>{qs.map((q, i) => (
        <li key={i}>{q.q}{q.req && " *"}
          <small>{TIPOS[q.type || "long"]}{(q.type === "single" || q.type === "multi") && q.opts?.length ? ": " + q.opts.filter(Boolean).join(" · ") : ""}</small></li>
      ))}</ol>
    </details>
  );
}

export function CampoFormulario({ k, id }: { k: Kit; id?: string }) {
  const fs = k.d.arr("forms");
  const [fid, setFid] = useState(id && k.S.forms[id] ? id : "");
  if (!fs.length) return <p className="note">Crea primero un formulario en Librería › Formularios.</p>;
  return <>
    <Sel n="formId" l="Formulario" v={fid} onChange={setFid} req opts={[["", "Elige un formulario…"], ...fs.map((x) => [x.id, x.name] as [string, string])]} />
    <PreguntasFormulario key={fid} fm={k.S.forms[fid]} />
  </>;
}

/** Título al guardar: si era el nombre del formulario anterior y se cambia de formulario, pasa a ser el del nuevo. */
export function tituloFormulario(k: Kit, titulo: string, antes: string | undefined, ahora: string): string {
  const nuevo = k.S.forms[ahora]?.name || "Formulario";
  const t = titulo.trim();
  return !t || (antes !== ahora && t === k.S.forms[antes || ""]?.name) ? nuevo : t;
}
