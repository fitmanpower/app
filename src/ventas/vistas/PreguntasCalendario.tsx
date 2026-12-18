"use client";
// Preguntas del formulario del calendario, editadas aquí mismo (sin salir del calendario), como el editor del principio:
// cada pregunta con sus opciones y, en cada opción, a qué resultado lleva (Cualifica, Requiere setteo o No cualifica).
// En las preguntas de escribir (p. ej. la profesión) se puede dejar que decida la IA con un criterio.
// Lo avanzado (saltos, condiciones, pantallas, recordatorios…) sigue en el apartado Formularios.
import { useState } from "react";
import { guardarFormulario, leerFormulario, publicar, type Formulario as Frm } from "@/formularios/datos";
import { esPantalla, nombreTipo, nuevaPregunta, nid, type Contenido, type Efecto, type Opcion, type Pregunta, type TipoPregunta } from "@/formularios/motor";

const TIPOS_AQUI: { k: TipoPregunta; t: string }[] = [
  { k: "unica", t: "Elegir una" }, { k: "multiple", t: "Elegir varias" }, { k: "desplegable", t: "Desplegable" }, { k: "sino", t: "Sí / No" },
  { k: "corta", t: "Texto corto" }, { k: "larga", t: "Texto largo" }, { k: "numero", t: "Número" }, { k: "email", t: "Email" }, { k: "telefono", t: "Teléfono" }, { k: "fecha", t: "Fecha" },
];
const CON_OPCIONES: TipoPregunta[] = ["unica", "multiple", "desplegable", "sino"];
const CON_IA: TipoPregunta[] = ["corta", "larga", "numero"];
type Res = "cualifica" | "setteo" | "no";
const RES: { k: Res; t: string }[] = [{ k: "cualifica", t: "✓ Cualifica" }, { k: "setteo", t: "◐ Requiere setteo" }, { k: "no", t: "✕ No cualifica" }];
const resDe = (o: Opcion): Res => (o.efecto === "eliminar" ? "no" : o.efecto === "setteo" ? "setteo" : "cualifica");
const efectoDe = (r: Res, o: Opcion): Partial<Opcion> =>
  r === "no" ? { efecto: "eliminar" as Efecto, puntos: undefined } : r === "setteo" ? { efecto: "setteo" as Efecto, puntos: undefined }
    : { efecto: o.puntos ? ((o.puntos > 0 ? "sumar" : "restar") as Efecto) : undefined };

export function PreguntasCalendario({ f, editor, aviso, onGuardado }: { f: Frm; editor: boolean; aviso: (t: string) => void; onGuardado: () => void }) {
  const [b, setB] = useState<Contenido>(f.borrador);
  const [cambios, setCambios] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const ps = b.preguntas;
  const poner = (preguntas: Pregunta[]) => { setB({ ...b, preguntas }); setCambios(true); };
  const cambiar = (id: string, c: Partial<Pregunta>) => poner(ps.map((p) => (p.id === id ? { ...p, ...c } : p)));
  const mover = (i: number, d: number) => { const n = [...ps]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); poner(n); };
  const opc = (p: Pregunta, k: number, c: Partial<Opcion>) => cambiar(p.id, { opciones: (p.opciones ?? []).map((o, m) => (m === k ? { ...o, ...c } : o)) });
  const cambiarTipo = (p: Pregunta, tipo: TipoPregunta) => {
    const base = nuevaPregunta(tipo);
    const opciones = CON_OPCIONES.includes(tipo) ? (tipo !== "sino" && p.tipo !== "sino" && p.opciones?.length ? p.opciones : base.opciones) : undefined;
    cambiar(p.id, { tipo, opciones, cfg: { ...(p.cfg ?? {}), ...(CON_IA.includes(tipo) ? {} : { ia: undefined }) } });
  };
  const guardar = async () => {
    setGuardando(true);
    try {
      // Se lee de nuevo y solo se cambian las preguntas: así no pisa lo guardado en «Si lo deja a medias» (recordatorios).
      const ya = await leerFormulario(f.id);
      const borrador = ya ? { ...ya.borrador, preguntas: b.preguntas } : b;
      await guardarFormulario(f.id, { borrador });
      await publicar(f.id, borrador);
      if (!(ya ?? f).publicado || !(ya ?? f).activo) await guardarFormulario(f.id, { activo: true });
      setCambios(false); onGuardado();
      aviso("Preguntas guardadas y publicadas: ya las ven los leads.");
    } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
    setGuardando(false);
  };
  let n = 0;

  return (
    <div className="gpc">
      <p className="meta">📱 Nombre, email y teléfono se piden siempre en su propio paso: no hace falta ponerlos aquí.</p>
      <div className="ven-preguntas">
        {ps.map((p, i) => {
          if (esPantalla(p)) return (
            <div key={p.id} className="ven-preg gpc-pant"><span className="meta">Pantalla de texto: «{p.titulo || "sin título"}» (se edita en Formularios)</span></div>
          );
          const propia = TIPOS_AQUI.some((t) => t.k === p.tipo);
          const logica = !!(p.mostrarSi?.c?.length || p.saltos?.length || p.reglas?.length || p.opciones?.some((o) => o.si?.c?.length));
          return (
            <div key={p.id} className="ven-preg">
              <div className="ven-preg-top">
                <span className="ven-num">{++n}</span>
                <input type="text" className="ven-preg-t" value={p.titulo} disabled={!editor} placeholder="Escribe la pregunta" onChange={(e) => cambiar(p.id, { titulo: e.target.value })} />
                {editor && <>
                  <button className="btn ghost" type="button" disabled={i === 0} onClick={() => mover(i, -1)} title="Subir">↑</button>
                  <button className="btn ghost" type="button" disabled={i === ps.length - 1} onClick={() => mover(i, 1)} title="Bajar">↓</button>
                  <button className="btn ghost" type="button" onClick={() => poner(ps.filter((q) => q.id !== p.id))} title="Quitar">✕</button>
                </>}
              </div>
              <div className="formrow" style={{ margin: "6px 0" }}>
                <label>Tipo{propia
                  ? <select value={p.tipo} disabled={!editor} onChange={(e) => cambiarTipo(p, e.target.value as TipoPregunta)}>{TIPOS_AQUI.map((t) => <option key={t.k} value={t.k}>{t.t}</option>)}</select>
                  : <input type="text" value={nombreTipo(p.tipo) + " (avanzado)"} disabled />}</label>
                <label className="ck" style={{ flexDirection: "row" }}><input type="checkbox" checked={!!p.obligatoria} disabled={!editor} onChange={(e) => cambiar(p.id, { obligatoria: e.target.checked })} /> Obligatoria</label>
                <label style={{ flex: 1 }}>Texto de ayuda<input type="text" value={p.ayuda ?? ""} disabled={!editor} placeholder="Opcional" onChange={(e) => cambiar(p.id, { ayuda: e.target.value || undefined })} /></label>
              </div>
              {logica && <p className="meta gpc-logica">🔀 Tiene lógica avanzada (saltos o condiciones): se respeta; se cambia en Formularios.</p>}

              {CON_OPCIONES.includes(p.tipo) && (
                <div className="ven-ops">
                  {(p.opciones ?? []).map((o, k) => {
                    const r = resDe(o);
                    return (
                      <div key={o.id} className={"ven-op gpc-op " + r}>
                        <input type="text" value={o.t} disabled={!editor || p.tipo === "sino"} placeholder={`Opción ${k + 1}`} onChange={(e) => opc(p, k, { t: e.target.value })} />
                        <select className={"gpc-res " + r} value={r} disabled={!editor} onChange={(e) => opc(p, k, efectoDe(e.target.value as Res, o))} title="Qué pasa si elige esta respuesta">
                          {RES.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}
                        </select>
                        {r === "cualifica" && <input type="number" className="gpc-pts" value={o.puntos ?? ""} disabled={!editor} placeholder="pts" title="Puntos (opcional): sirven para la nota del lead y el reparto «mejor que la media»"
                          onChange={(e) => { const v = e.target.value === "" ? undefined : Number(e.target.value); opc(p, k, { puntos: v ? Math.abs(v) : undefined, efecto: v ? (v > 0 ? "sumar" : "restar") : undefined }); }} />}
                        {editor && p.tipo !== "sino" && <button className="btn ghost" type="button" onClick={() => cambiar(p.id, { opciones: (p.opciones ?? []).filter((_, m) => m !== k) })}>✕</button>}
                      </div>
                    );
                  })}
                  {editor && p.tipo !== "sino" && <button className="btn ghost" type="button" onClick={() => cambiar(p.id, { opciones: [...(p.opciones ?? []), { id: nid("o"), t: "" }] })}>+ Opción</button>}
                </div>
              )}

              {CON_IA.includes(p.tipo) && (
                <div className="gpc-ia">
                  <label className="ck" style={{ flexDirection: "row" }}>
                    <input type="checkbox" checked={!!p.cfg?.ia} disabled={!editor} onChange={(e) => cambiar(p.id, { cfg: { ...(p.cfg ?? {}), ia: e.target.checked ? { criterio: "" } : undefined } })} />
                    🤖 Que la IA lea su respuesta y decida si cualifica
                  </label>
                  {p.cfg?.ia && <>
                    <textarea rows={3} value={p.cfg.ia.criterio} disabled={!editor} onChange={(e) => cambiar(p.id, { cfg: { ...(p.cfg ?? {}), ia: { ...p.cfg?.ia, criterio: e.target.value } } })}
                      placeholder="Ej.: Cualifica si trabaja por cuenta ajena o es autónomo con ingresos. Requiere setteo si no queda claro a qué se dedica. No cualifica si es estudiante o está en paro." />
                    <label className="ck" style={{ flexDirection: "row" }}>
                      <input type="checkbox" checked={!!p.cfg.ia.conversacion} disabled={!editor} onChange={(e) => cambiar(p.id, { cfg: { ...(p.cfg ?? {}), ia: { criterio: p.cfg?.ia?.criterio ?? "", conversacion: e.target.checked || undefined } } })} />
                      Tener en cuenta también lo que ha hablado antes con nosotros (Instagram o WhatsApp)
                    </label>
                    <small className="meta">Al enviar, la IA lo lee y elige Cualifica, Requiere setteo o No cualifica, con el motivo (sale en el aviso y en la ficha). Si duda o falla, queda en «Requiere setteo». La conversación solo se encuentra si ya tenemos su teléfono o email (datos de contacto antes de las preguntas).</small>
                  </>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {editor && (
        <div className="bar gpc-bar">
          <button className="btn" type="button" onClick={() => poner([...ps, { ...nuevaPregunta("unica"), obligatoria: true }])}>+ Pregunta de elegir</button>
          <button className="btn" type="button" onClick={() => poner([...ps, { ...nuevaPregunta("corta"), obligatoria: true }])}>+ Pregunta de escribir</button>
          <span className="sp" />
          <button className="btn primary" type="button" disabled={!cambios || guardando} onClick={guardar}>{guardando ? "Guardando…" : cambios ? "Guardar y publicar" : "Guardado"}</button>
        </div>
      )}
      <p className="meta">¿Algo más avanzado (saltos, pantallas, tareas automáticas)? <a href={`/formularios/${f.id}`} target="_blank" rel="noreferrer">Ábrelo en Formularios ↗</a></p>
    </div>
  );
}
