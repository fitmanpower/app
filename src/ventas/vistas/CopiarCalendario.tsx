"use client";
// «Copiar de otro calendario»: en cada apartado de la configuración se trae lo de otro calendario
// (formulario, personal, reglas, confirmación, automatizaciones, píxeles…) o todo de golpe.
// Se copia en pantalla: no se guarda hasta «Guardar cambios», y se puede deshacer.
import { useState } from "react";
import { crearFormulario, guardarFormulario, leerFormularios, publicar } from "@/formularios/datos";
import type { Agenda, Apariencia } from "../logica";

/** Lo que copia cada apartado. Nunca: nombre, URL, activo ni enlaces de reserva (son de cada calendario). */
const CAMPOS: Record<string, (keyof Agenda)[]> = {
  basicos: ["descripcion", "tipo", "tipo_llamada", "setter", "atribucion_id", "frm_preseleccion_id", "fuente"],
  cualifica: ["frm_id", "formulario_id", "pasos", "prellamada"],
  personal: ["miembros", "reparto", "reparto_cfg", "modo", "titulo_evento"],
  reglas: ["duracion_min", "intervalo_min", "por_hueco", "ventana_dias", "antelacion_h", "dia_extra", "margen_antes_min", "margen_despues_min", "solo_dias_disponibles"],
  formulario: ["gracias", "prellamada"],
  notificaciones: ["notificaciones", "flujos", "recordatorios"],
  pixeles: ["pixeles"],
};
export const NOMBRE_APARTADO: Record<string, string> = {
  basicos: "los detalles básicos", cualifica: "el formulario", personal: "el personal y el reparto", reglas: "las reglas de reserva",
  formulario: "la página de confirmación", notificaciones: "las automatizaciones y avisos", pixeles: "los píxeles",
};
export const sePuedeCopiar = (sec: string) => sec in CAMPOS;

// La apariencia se reparte: logo, color y aviso van con «Detalles básicos»; diseño y datos de contacto, con «Formulario».
const AP_FORM: (keyof Apariencia)[] = ["diseno_form", "contacto"];
function mezclarApariencia(destino: Apariencia | null | undefined, origen: Apariencia | null | undefined, parte: "basicos" | "cualifica"): Apariencia {
  const d: Apariencia = { ...(destino ?? {}) }, o = origen ?? {};
  const claves = parte === "cualifica" ? AP_FORM : (["logo", "logo_ancho", "color", "aviso", "aviso_fondo"] as (keyof Apariencia)[]);
  for (const k of claves) { if (o[k] === undefined) delete d[k]; else (d as Record<string, unknown>)[k] = structuredClone(o[k]); }
  return d;
}

/**
 * Formulario: si el del otro calendario es suyo propio, se hace una copia para este (o se pasa como borrador
 * al que ya tiene este calendario). Si es uno compartido del apartado Formularios, se usa el mismo.
 */
async function copiarFormulario(x: Agenda, de: Agenda): Promise<{ frm_id: string | null; nota: string }> {
  if (!de.frm_id) return { frm_id: null, nota: "" };
  const forms = await leerFormularios(x.empresa_id);
  const src = forms.find((f) => f.id === de.frm_id);
  if (!src) return { frm_id: de.frm_id, nota: "" };
  if (src.agenda_id !== de.id) return { frm_id: src.id, nota: ` Usa el mismo formulario («${src.nombre}»): es compartido, los cambios valen para los dos.` };
  const contenido = structuredClone(src.publicado ?? src.borrador);
  const propio = forms.find((f) => f.agenda_id === x.id);
  if (propio) {
    await guardarFormulario(propio.id, { borrador: contenido, estados: src.estados });
    return { frm_id: propio.id, nota: " Las preguntas se han copiado como borrador en el formulario de este calendario: publícalo en «Formulario» para que lo vea el lead." };
  }
  const id = await crearFormulario(x.empresa_id, { nombre: `Formulario · ${x.nombre}`, tipo: src.tipo, contenido, estados: src.estados, agenda_id: x.id });
  if (src.publicado) await publicar(id, contenido);
  return { frm_id: id, nota: " Se ha hecho una copia de su formulario solo para este calendario." };
}

/** Devuelve el calendario con lo de «de» copiado (solo ese apartado o todo) y una nota para el aviso. */
export async function copiarDe(x: Agenda, de: Agenda, sec: string | "todo"): Promise<{ x: Agenda; nota: string }> {
  const secs = sec === "todo" ? Object.keys(CAMPOS) : [sec];
  const n: Agenda = { ...x };
  for (const s of secs) for (const k of CAMPOS[s] ?? []) (n as Record<string, unknown>)[k] = structuredClone(de[k] ?? null);
  if (secs.includes("basicos")) n.apariencia = mezclarApariencia(n.apariencia, de.apariencia, "basicos");
  let nota = "";
  if (secs.includes("cualifica")) {
    n.apariencia = mezclarApariencia(n.apariencia, de.apariencia, "cualifica");
    const f = await copiarFormulario(x, de);
    n.frm_id = f.frm_id; nota = f.nota;
  }
  return { x: n, nota };
}

/** Botón y selector «Copiar de otro calendario» que va arriba de cada apartado. */
export function CopiarDeOtro({ sec, otras, onCopiar }: { sec: string; otras: Agenda[]; onCopiar: (de: Agenda, todo: boolean) => Promise<void> }) {
  const [abierto, setAbierto] = useState(false);
  const [de, setDe] = useState("");
  const [todo, setTodo] = useState(false);
  const [copiando, setCopiando] = useState(false);
  if (!otras.length) return null;
  if (!abierto) return <div className="cp-fila"><button type="button" className="btn ghost cp-btn" onClick={() => setAbierto(true)}>⧉ Copiar de otro calendario</button></div>;
  const elegida = otras.find((o) => o.id === de);
  return (
    <div className="cp-caja">
      <label className="ge-campo">Copiar de
        <select value={de} onChange={(e) => setDe(e.target.value)}>
          <option value="">— Elige un calendario —</option>
          {otras.map((o) => <option key={o.id} value={o.id}>{o.nombre}{o.activo ? "" : " (desactivado)"}</option>)}
        </select></label>
      <div className="ge-radios">
        <label><input type="radio" checked={!todo} onChange={() => setTodo(false)} /> Solo {NOMBRE_APARTADO[sec]}</label>
        <label><input type="radio" checked={todo} onChange={() => setTodo(true)} /> Todo (menos el nombre, la URL y los enlaces de reserva)</label>
      </div>
      <p className="meta">Se cambia aquí en pantalla: revísalo y pulsa «Guardar cambios». Si no te convence, «Deshacer».</p>
      <div className="cp-acc">
        <button type="button" className="gl-nuevo" disabled={!elegida || copiando} onClick={async () => {
          if (!elegida) return;
          setCopiando(true);
          try { await onCopiar(elegida, todo); } finally { setCopiando(false); }
        }}>{copiando ? "Copiando…" : "Copiar"}</button>
        <button type="button" className="btn ghost" onClick={() => setAbierto(false)}>Cancelar</button>
      </div>
    </div>
  );
}
