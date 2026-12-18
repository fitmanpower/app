"use client";
// Detalles básicos › Atribución: a quién se atribuye cada reserva (un setter, una IA concreta o repartida entre
// varios setters). Las comisiones van aparte, en el equipo. Las reglas se guardan aparte (mkt_atribucion_reglas)
// para que varios calendarios compartan las mismas; la primera vez se crean «General» y «Webinar».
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
      aviso("Creadas las reglas General y Webinar. Revísalas.");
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
      <p className="ge-sub-t">Deciden a quién se atribuye cada reserva (un setter, una IA o repartida entre varios setters) mirando quién escribió en la conversación antes de reservar.</p>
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

function Resumen({ r }: { r: ReglasAtrib }) {
  return <ul className="gat-res">
    <li><b>A un setter</b> si escribió al menos {r.participa.min_mensajes} mensaje(s) que no sean solo proponer o cerrar la llamada{r.participa.antes_propuesta ? ", antes de que se hiciera la propuesta" : ""}.</li>
    <li><b>Si participan varios:</b> {r.varios === "repartida" ? "repartida entre ellos" : "al que más escribió"}.</li>
    <li><b>Si no participa ningún setter:</b> {r.sin_setter === "ia" ? "a la IA que llevó la conversación" : `repartida entre ${r.setters.length ? r.setters.join(", ") : "los setters que elijas"}`}.</li>
    <li>No cuentan: {[!r.cuentan.grupo && "mensajes de grupo", !r.cuentan.automaticos && "mensajes automáticos o programados"].filter(Boolean).join(", ") || "nada excluido"}.</li>
  </ul>;
}

type Ed = { id?: string; nombre: string; cfg: ReglasAtrib };
function EditorReglas({ x, set, setters }: { x: Ed; set: (v: Ed) => void; setters: string[] }) {
  const c = x.cfg;
  const cfg = (p: Partial<ReglasAtrib>) => set({ ...x, cfg: { ...c, ...p } });
  const n = (v: string) => Math.max(0, Number(v) || 0);
  return <div className="gat-ed">
    <label className="ge-campo">Nombre<input type="text" value={x.nombre} onChange={(e) => set({ ...x, nombre: e.target.value })} /></label>

    <p className="ge-lbl">1 · Cuándo es de un setter</p>
    <div className="ge-frase">
      <b>Si un setter escribió al menos</b>
      <input type="number" min={1} value={c.participa.min_mensajes} onChange={(e) => cfg({ participa: { ...c.participa, min_mensajes: Math.max(1, n(e.target.value)) } })} />
      <b>mensaje(s) que no sean solo proponer o cerrar la llamada</b>
    </div>
    <label className="nl-check"><input type="checkbox" checked={c.participa.antes_propuesta} onChange={(e) => cfg({ participa: { ...c.participa, antes_propuesta: e.target.checked } })} /> Solo cuenta lo que escribió ANTES de que se hiciera la propuesta (si entra cuando la propuesta ya está hecha, no es suya)</label>
    <p className="ge-sub-t">Se miran los mensajes de los últimos <input type="number" className="gat-mini" min={1} value={c.ventana_dias} onChange={(e) => cfg({ ventana_dias: n(e.target.value) || 30 })} /> días antes de reservar. Solo se sabe quién escribió si el setter escribe desde la app.</p>

    <p className="ge-lbl">2 · Si participan varios setters</p>
    <div className="ge-radios">
      <label><input type="radio" checked={c.varios === "repartida"} onChange={() => cfg({ varios: "repartida" })} /> Repartida entre los que participaron</label>
      <label><input type="radio" checked={c.varios === "el_que_mas"} onChange={() => cfg({ varios: "el_que_mas" })} /> Para el que más escribió</label>
    </div>

    <p className="ge-lbl">3 · Si no participa ningún setter</p>
    <div className="ge-radios">
      <label><input type="radio" checked={c.sin_setter === "ia"} onChange={() => cfg({ sin_setter: "ia" })} /> Para la IA que llevó la conversación (cuando haya varias IA o una por cuenta, se ve cuál)</label>
      <label><input type="radio" checked={c.sin_setter === "repartida"} onChange={() => cfg({ sin_setter: "repartida" })} /> Repartida entre estos setters (p. ej. webinar)</label>
    </div>
    {c.sin_setter === "repartida" && <div className="ge-radios">{[...new Set([...setters, ...c.setters])].map((s) => <label key={s}><input type="checkbox" checked={c.setters.includes(s)} onChange={(e) => cfg({ setters: e.target.checked ? [...c.setters, s] : c.setters.filter((y) => y !== s) })} /> {s}</label>)}</div>}

    <details className="gat-avz">
      <summary>Más opciones</summary>
      <label className="nl-check"><input type="checkbox" checked={c.cuentan.grupo} onChange={(e) => cfg({ cuentan: { ...c.cuentan, grupo: e.target.checked } })} /> Cuentan los mensajes de grupo (p. ej. el grupo de WhatsApp del webinar)</label>
      <label className="nl-check"><input type="checkbox" checked={c.cuentan.automaticos} onChange={(e) => cfg({ cuentan: { ...c.cuentan, automaticos: e.target.checked } })} /> Cuentan los mensajes automáticos o programados</label>
      <p className="ge-sub-t">«Solo proponer o cerrar» = un mensaje corto que manda el enlace, ofrece horas o confirma. Si lleva otra pregunta (que no sea de horas o días), sí cuenta.</p>
      <label className="nl-check"><input type="checkbox" checked={c.cierre.enlace} onChange={(e) => cfg({ cierre: { ...c.cierre, enlace: e.target.checked } })} /> Mandar un enlace es proponer</label>
      <label className="ge-campo">Frases de propuesta o cierre (una por línea)<textarea rows={4} value={c.cierre.frases.join("\n")} onChange={(e) => cfg({ cierre: { ...c.cierre, frases: e.target.value.split("\n") } })} /></label>
      <label className="ge-campo">Un mensaje de más de estos caracteres siempre cuenta<input type="number" min={20} value={c.cierre.max_caracteres} onChange={(e) => cfg({ cierre: { ...c.cierre, max_caracteres: n(e.target.value) || 280 } })} /></label>
    </details>
  </div>;
}
