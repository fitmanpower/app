"use client";
// Detalles básicos › Atribución: qué reglas decide si una reserva es de la IA o de un setter (y cuánto cobra).
// Las reglas se guardan aparte (mkt_atribucion_reglas) para que varios calendarios compartan las mismas;
// la primera vez se crean «General» y «Webinar» con las reglas de comisión del 16/12/2026.
import { useEffect, useState } from "react";
import { borrarReglasAtrib, guardarReglasAtrib, leerReglasAtrib, type ReglasGuardadas } from "../datos";
import { reglasCompletas, REGLAS_GENERAL, REGLAS_WEBINAR, type ReglasAtrib } from "../atribucion";

export function ReglasAtribucion({ empresa, valor, onCambio, editor, setters, aviso }: {
  empresa: string; valor: string | null | undefined; onCambio: (id: string | null) => void; editor: boolean; setters: string[]; aviso: (t: string) => void;
}) {
  const [lista, setLista] = useState<ReglasGuardadas[] | null>(null);
  const [editando, setEditando] = useState<{ id?: string; nombre: string; cfg: ReglasAtrib } | null>(null);
  const leer = () => leerReglasAtrib(empresa).then(setLista).catch((e) => { setLista([]); aviso("No se pudieron leer las reglas: " + (e as Error).message); });
  useEffect(() => { leer(); }, [empresa]); // eslint-disable-line react-hooks/exhaustive-deps

  const crearBase = async () => {
    try {
      const g = await guardarReglasAtrib(empresa, { nombre: REGLAS_GENERAL.nombre, cfg: REGLAS_GENERAL });
      await guardarReglasAtrib(empresa, { nombre: REGLAS_WEBINAR.nombre, cfg: { ...REGLAS_WEBINAR, setters } });
      await leer(); if (!valor) onCambio(g);
      aviso("Creadas las reglas General y Webinar con tus reglas de comisión. Revísalas.");
    } catch (e) { aviso("No se pudieron crear: " + (e as Error).message); }
  };
  const guardar = async () => {
    if (!editando) return;
    try {
      const id = await guardarReglasAtrib(empresa, { ...editando, cfg: { ...editando.cfg, nombre: editando.nombre } });
      await leer(); if (!editando.id && !valor) onCambio(id);
      setEditando(null); aviso("Reglas guardadas");
    } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
  };
  const borrar = async () => {
    if (!editando?.id || !confirm(`¿Borrar las reglas «${editando.nombre}»? Los calendarios que las usen se quedan sin atribución automática.`)) return;
    try { await borrarReglasAtrib(editando.id); if (valor === editando.id) onCambio(null); await leer(); setEditando(null); }
    catch (e) { aviso("No se pudo borrar: " + (e as Error).message); }
  };
  const actual = lista?.find((r) => r.id === valor);

  return <div className="gat">
    <p className="ge-lbl">Criterios de atribución</p>
    {lista && !lista.length ? <>
      <p className="ge-sub-t">Deciden si la reserva la consiguió la IA o un setter, mirando quién escribió en la conversación antes de reservar, y cuánto cobra cada uno.</p>
      {editor && <button type="button" className="gl-nuevo" onClick={crearBase}>+ Crear las reglas (General y Webinar)</button>}
    </> : <>
      <div className="gat-fila">
        <select value={valor ?? ""} disabled={!editor || !lista} onChange={(e) => onCambio(e.target.value || null)}>
          <option value="">— Elige unas reglas —</option>
          {(lista ?? []).map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
        </select>
        {editor && actual && <button type="button" className="btn ghost" onClick={() => setEditando({ id: actual.id, nombre: actual.nombre, cfg: reglasCompletas(actual.cfg) })}>Editar reglas</button>}
        {editor && <button type="button" className="btn ghost" onClick={() => setEditando({ nombre: "Nuevas reglas", cfg: reglasCompletas({ ...REGLAS_GENERAL, setters }) })}>+ Nuevas</button>}
      </div>
      {actual && <Resumen r={reglasCompletas(actual.cfg)} />}
      <small className="gat-nota">Las mismas reglas valen para todos los calendarios que las elijan. Si cambias unas reglas, cambian en todos.</small>
    </>}

    {editando && <div className="gat-capa" onClick={(e) => e.target === e.currentTarget && setEditando(null)}>
      <div className="gat-ventana">
        <h3>Reglas de atribución</h3>
        <EditorReglas x={editando} set={setEditando} setters={setters} />
        <div className="gat-pie">
          {editando.id && <button type="button" className="btn ghost gat-borrar" onClick={borrar}>Borrar</button>}
          <span className="sp" />
          <button type="button" className="btn ghost" onClick={() => setEditando(null)}>Cancelar</button>
          <button type="button" className="gl-nuevo" onClick={guardar}>Guardar reglas</button>
        </div>
      </div>
    </div>}
  </div>;
}

const eur = (n: number) => `${n} €`;
function Resumen({ r }: { r: ReglasAtrib }) {
  return <ul className="gat-res">
    <li><b>Humano</b> si un setter escribió más que cerrar la agenda: {eur(r.importes.humano_uno)} (si fueron los dos, {eur(r.importes.humano_varios)} cada uno).</li>
    <li><b>IA</b> si ningún setter hizo más que cerrar: {eur(r.importes.ia)} {r.reparto_ia === "todos" ? "repartidos entre todos los setters" : "al dueño del prompt de esa conversación"}.</li>
    <li>No cuentan: {[!r.cuentan.grupo && "mensajes de grupo", !r.cuentan.automaticos && "mensajes automáticos o programados", "la IA", "solo cerrar la agenda"].filter(Boolean).join(", ")}.</li>
  </ul>;
}

type Ed = { id?: string; nombre: string; cfg: ReglasAtrib };
function EditorReglas({ x, set, setters }: { x: Ed; set: (v: Ed) => void; setters: string[] }) {
  const c = x.cfg;
  const cfg = (p: Partial<ReglasAtrib>) => set({ ...x, cfg: { ...c, ...p } });
  const n = (v: string) => Math.max(0, Number(v) || 0);
  return <div className="gat-ed">
    <label className="ge-campo">Nombre<input type="text" value={x.nombre} onChange={(e) => set({ ...x, nombre: e.target.value })} /></label>

    <p className="ge-lbl">1 · Qué cuenta como participar</p>
    <p className="ge-sub-t">Se miran los mensajes que mandamos al lead en los {c.ventana_dias} días antes de reservar. Un setter participa si escribió algo más que cerrar la agenda: preguntar, cualificar, responder una objeción o proponer la llamada. La IA nunca cuenta como setter, aunque empiece la conversación.</p>
    <label className="ge-campo">Días que se miran antes de la reserva<input type="number" min={1} value={c.ventana_dias} onChange={(e) => cfg({ ventana_dias: n(e.target.value) || 30 })} /></label>
    <label className="nl-check"><input type="checkbox" checked={c.cuentan.grupo} onChange={(e) => cfg({ cuentan: { ...c.cuentan, grupo: e.target.checked } })} /> Cuentan los mensajes de grupo (p. ej. el grupo de WhatsApp del webinar)</label>
    <label className="nl-check"><input type="checkbox" checked={c.cuentan.automaticos} onChange={(e) => cfg({ cuentan: { ...c.cuentan, automaticos: e.target.checked } })} /> Cuentan los mensajes automáticos o programados</label>

    <p className="ge-lbl">2 · Qué es «solo cerrar la agenda»</p>
    <p className="ge-sub-t">Un mensaje corto que manda el enlace, ofrece horas o confirma la cita. Si tiene otra pregunta (que no sea de horas o días), ya no es solo cerrar.</p>
    <label className="nl-check"><input type="checkbox" checked={c.cierre.enlace} onChange={(e) => cfg({ cierre: { ...c.cierre, enlace: e.target.checked } })} /> Mandar un enlace es cerrar</label>
    <label className="ge-campo">Frases de cierre (una por línea)<textarea rows={5} value={c.cierre.frases.join("\n")} onChange={(e) => cfg({ cierre: { ...c.cierre, frases: e.target.value.split("\n") } })} /></label>
    <label className="ge-campo">Un mensaje más largo de estos caracteres nunca es solo cerrar<input type="number" min={20} value={c.cierre.max_caracteres} onChange={(e) => cfg({ cierre: { ...c.cierre, max_caracteres: n(e.target.value) || 280 } })} /></label>

    <p className="ge-lbl">3 · Cuánto cobra cada uno (por venta)</p>
    <div className="ge-2">
      <label className="ge-campo">Humano, 1 setter<input type="number" min={0} value={c.importes.humano_uno} onChange={(e) => cfg({ importes: { ...c.importes, humano_uno: n(e.target.value) } })} /></label>
      <label className="ge-campo">Humano, 2 setters (cada uno)<input type="number" min={0} value={c.importes.humano_varios} onChange={(e) => cfg({ importes: { ...c.importes, humano_varios: n(e.target.value) } })} /></label>
    </div>
    <div className="ge-2">
      <label className="ge-campo">Reserva de IA<input type="number" min={0} value={c.importes.ia} onChange={(e) => cfg({ importes: { ...c.importes, ia: n(e.target.value) } })} /></label>
      <label className="ge-campo">Redondear a múltiplos de<input type="number" min={0} value={c.redondeo} onChange={(e) => cfg({ redondeo: n(e.target.value) })} /></label>
    </div>
    <div className="ge-radios">
      <label><input type="radio" checked={c.reparto_ia === "dueno_prompt"} onChange={() => cfg({ reparto_ia: "dueno_prompt" })} /> La IA cobra para el dueño del prompt de esa conversación</label>
      <label><input type="radio" checked={c.reparto_ia === "todos"} onChange={() => cfg({ reparto_ia: "todos" })} /> La IA se reparte a partes iguales entre todos los setters (webinar)</label>
    </div>
    {c.reparto_ia === "dueno_prompt" ? <>
      <p className="ge-sub-t">Dueño de cada prompt de IA:</p>
      {c.prompts.map((p, i) => <div className="gat-fila" key={i}>
        <input type="text" value={p.nombre} placeholder="Prompt (p. ej. CLD)" onChange={(e) => cfg({ prompts: c.prompts.map((q, j) => j === i ? { ...q, nombre: e.target.value } : q) })} />
        <select value={p.setter} onChange={(e) => cfg({ prompts: c.prompts.map((q, j) => j === i ? { ...q, setter: e.target.value } : q) })}>
          <option value="">— Setter —</option>
          {[...new Set([...setters, p.setter].filter(Boolean))].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button type="button" className="btn ghost" onClick={() => cfg({ prompts: c.prompts.filter((_, j) => j !== i) })}>✕</button>
      </div>)}
      <button type="button" className="btn ghost" onClick={() => cfg({ prompts: [...c.prompts, { nombre: "", setter: "" }] })}>+ Prompt</button>
    </> : <>
      <p className="ge-sub-t">Setters entre los que se reparte:</p>
      <div className="ge-radios">{[...new Set([...setters, ...c.setters])].map((s) => <label key={s}><input type="checkbox" checked={c.setters.includes(s)} onChange={(e) => cfg({ setters: e.target.checked ? [...c.setters, s] : c.setters.filter((y) => y !== s) })} /> {s}</label>)}</div>
    </>}
  </div>;
}
