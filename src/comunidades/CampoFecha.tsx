"use client";
import { useState } from "react";
import { aCampo, deCampo } from "./horas";

/** Fecha y hora en hora de España, aunque el ordenador esté en otra zona. Guarda el instante. */
export function CampoFecha({ at, onAt, ...resto }: { at?: string | null; onAt: (at: string | null) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange">) {
  // Lo escrito se respeta mientras valga lo mismo que «at» (p. ej. con el año a medias); si «at» cambia desde fuera, manda «at».
  const [txt, setTxt] = useState(() => aCampo(at));
  return <input {...resto} type="datetime-local" value={aCampo(at) === aCampo(deCampo(txt)) ? txt : aCampo(at)}
    onChange={(e) => { setTxt(e.target.value); onAt(deCampo(e.target.value)); }} />;
}
