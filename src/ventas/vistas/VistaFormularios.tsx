"use client";
// Formularios de reserva (tipo Typeform: una pregunta por pantalla). Las reglas van dentro del propio formulario:
// en cada respuesta se marca si hace que la persona NO cualifique, y abajo se elige qué pasa entonces.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { borrarFormulario, guardarFormulario, leerFormularios } from "../datos";
import { idPregunta, type AccionNoCualifica, type Formulario, type Pregunta, type TipoPregunta } from "../logica";

const TIPOS: { k: TipoPregunta; t: string }[] = [
  { k: "opcion", t: "Elegir una opción" }, { k: "multiple", t: "Elegir varias" }, { k: "texto", t: "Texto corto" },
  { k: "largo", t: "Texto largo" }, { k: "email", t: "Email" }, { k: "telefono", t: "Teléfono" }, { k: "oculto", t: "Oculto (dato del enlace)" },
];
const ACCIONES: { k: AccionNoCualifica; t: string; d: string }[] = [
  { k: "avisar", t: "Mantener la cita y avisar en Slack", d: "La cita queda «pendiente de setteo» y el setter recibe un aviso con los motivos." },
  { k: "cancelar", t: "Cancelar la cita", d: "La cita se guarda como cancelada y se avisa en Slack." },
  { k: "bloquear", t: "No dejar reservar", d: "No se le enseñan horas: ve un mensaje y un botón de WhatsApp." },
];
const BASE: Pregunta[] = [
  { id: "nombre", tipo: "texto", titulo: "¿Cómo te llamas?", obligatoria: true, campo: "nombre" },
  { id: "email", tipo: "email", titulo: "¿Cuál es tu email?", obligatoria: true, campo: "email" },
  { id: "telefono", tipo: "telefono", titulo: "¿Tu teléfono de WhatsApp?", obligatoria: true, campo: "telefono" },
];

export function VistaFormularios() {
  const { sesion, editor, aviso } = useMarketing();
  const [lista, setLista] = useState<Formulario[] | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const leer = () => leerFormularios(sesion.empresaId).then(setLista, (e) => aviso("No se pudieron leer: " + e.message));
  useEffect(() => { leer(); }, [sesion.empresaId]); // eslint-disable-line react-hooks/exhaustive-deps

  const crear = async () => {
    try {
      const id = await guardarFormulario({ empresa_id: sesion.empresaId, nombre: "Formulario nuevo", preguntas: BASE, ajustes: { si_no_cualifica: "avisar" } });
      await leer(); setAbierto(id);
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
  };

  if (!lista) return <div className="empty">Cargando formularios…</div>;
  const f = lista.find((x) => x.id === abierto);
  if (f) return <EditorFormulario key={f.id} f={f} editor={editor} aviso={aviso} onCerrar={() => { setAbierto(null); leer(); }} />;
  return (
    <>
      <h2>Formularios</h2>
      <p className="sub">Las preguntas que responde el lead antes de elegir hora. En cada respuesta puedes marcar «no cualifica» y decidir qué pasa: sin flujos aparte.</p>
      <div className="ven-lista">
        {lista.map((x) => {
          const reglas = x.preguntas.reduce((n, p) => n + (p.opciones?.filter((o) => o.no_cualifica).length ?? 0), 0);
          return (
            <button key={x.id} type="button" className="con-card ven-click" onClick={() => setAbierto(x.id)}>
              <h3>{x.nombre}</h3>
              <span className="meta">{x.preguntas.filter((p) => p.tipo !== "oculto").length} preguntas · {reglas} respuestas que no cualifican</span>
            </button>
          );
        })}
        {!lista.length && <div className="empty">Aún no hay formularios.</div>}
      </div>
      {editor && <div className="bar"><button className="btn primary" type="button" onClick={crear}>+ Nuevo formulario</button></div>}
    </>
  );
}

/** Editor del formulario. «incrustado» = dentro del editor de un calendario (sin volver ni borrar). */
export function EditorFormulario({ f, editor, aviso, onCerrar, incrustado }: { f: Formulario; editor: boolean; aviso: (t: string) => void; onCerrar: () => void; incrustado?: boolean }) {
  const [nombre, setNombre] = useState(f.nombre);
  const [ps, setPs] = useState<Pregunta[]>(f.preguntas);
  const [aj, setAj] = useState(f.ajustes ?? {});
  const [seguro, setSeguro] = useState(false);
  const [cambios, setCambios] = useState(false);
  const cambiar = (i: number, c: Partial<Pregunta>) => { setPs(ps.map((p, j) => (j === i ? { ...p, ...c } : p))); setCambios(true); };
  const mover = (i: number, d: number) => { const n = [...ps]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); setPs(n); setCambios(true); };
  const guardar = async () => {
    try { await guardarFormulario({ id: f.id, empresa_id: f.empresa_id, nombre: nombre.trim() || f.nombre, preguntas: ps, ajustes: aj }); setCambios(false); aviso("Formulario guardado"); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
  };

  return (
    <>
      {!incrustado && <div className="bar"><button className="btn ghost" type="button" onClick={() => { if (!cambios || confirm("Hay cambios sin guardar. ¿Salir igualmente?")) onCerrar(); }}>← Formularios</button></div>}
      {incrustado && <p className="meta">📱 El teléfono siempre se pide y es obligatorio, aunque no esté en la lista.</p>}
      <input className={incrustado ? "ven-titulo ven-titulo-p" : "ven-titulo"} type="text" value={nombre} disabled={!editor} onChange={(e) => { setNombre(e.target.value); setCambios(true); }} />
      <div className="ven-preguntas">
        {ps.map((p, i) => (
          <div key={p.id} className="ven-preg">
            <div className="ven-preg-top">
              <span className="ven-num">{p.tipo === "oculto" ? "👁‍🗨" : i + 1}</span>
              <input type="text" className="ven-preg-t" value={p.titulo} disabled={!editor} placeholder="Escribe la pregunta" onChange={(e) => cambiar(i, { titulo: e.target.value })} />
              {editor && <>
                <button className="btn ghost" type="button" disabled={i === 0} onClick={() => mover(i, -1)} title="Subir">↑</button>
                <button className="btn ghost" type="button" disabled={i === ps.length - 1} onClick={() => mover(i, 1)} title="Bajar">↓</button>
                <button className="btn ghost" type="button" onClick={() => { setPs(ps.filter((_, j) => j !== i)); setCambios(true); }} title="Quitar">✕</button>
              </>}
            </div>
            <div className="formrow" style={{ margin: "6px 0" }}>
              <label>Tipo<select value={p.tipo} disabled={!editor} onChange={(e) => cambiar(i, { tipo: e.target.value as TipoPregunta, opciones: ["opcion", "multiple"].includes(e.target.value) ? p.opciones ?? [{ t: "" }] : undefined })}>
                {TIPOS.map((t) => <option key={t.k} value={t.k}>{t.t}</option>)}</select></label>
              {p.tipo === "oculto"
                ? <label>Se lee del enlace (parámetro)<input type="text" value={p.param ?? ""} disabled={!editor} placeholder="utm_campaign" onChange={(e) => cambiar(i, { param: e.target.value.trim() })} /></label>
                : <label className="ck" style={{ flexDirection: "row" }}><input type="checkbox" checked={!!p.obligatoria} disabled={!editor} onChange={(e) => cambiar(i, { obligatoria: e.target.checked })} /> Obligatoria</label>}
              <label>Guardar como<select value={p.campo ?? ""} disabled={!editor} onChange={(e) => cambiar(i, { campo: (e.target.value || undefined) as Pregunta["campo"] })}>
                <option value="">Respuesta</option><option value="nombre">Nombre</option><option value="email">Email</option><option value="telefono">Teléfono</option><option value="instagram">Instagram</option></select></label>
              <label>Nombre corto<input type="text" value={p.corto ?? ""} disabled={!editor} placeholder="Ej.: Salud" onChange={(e) => cambiar(i, { corto: e.target.value })} /></label>
            </div>
            {(p.tipo === "opcion" || p.tipo === "multiple") && (
              <div className="ven-ops">
                {(p.opciones ?? []).map((o, k) => (
                  <div key={k} className={"ven-op" + (o.no_cualifica ? " no" : "")}>
                    <input type="text" value={o.t} disabled={!editor} placeholder={`Opción ${k + 1}`} onChange={(e) => cambiar(i, { opciones: p.opciones!.map((x, m) => (m === k ? { ...x, t: e.target.value } : x)) })} />
                    <button type="button" className={"ven-regla" + (o.no_cualifica ? " on" : "")} disabled={!editor} title="Marcar si esta respuesta hace que no cualifique"
                      onClick={() => cambiar(i, { opciones: p.opciones!.map((x, m) => (m === k ? { ...x, no_cualifica: !x.no_cualifica } : x)) })}>
                      {o.no_cualifica ? "✕ No cualifica" : "✓ Cualifica"}
                    </button>
                    {editor && <button className="btn ghost" type="button" onClick={() => cambiar(i, { opciones: p.opciones!.filter((_, m) => m !== k) })}>✕</button>}
                  </div>
                ))}
                {editor && <button className="btn ghost" type="button" onClick={() => cambiar(i, { opciones: [...(p.opciones ?? []), { t: "" }] })}>+ Opción</button>}
              </div>
            )}
          </div>
        ))}
      </div>
      {editor && (
        <div className="bar">
          <button className="btn" type="button" onClick={() => { setPs([...ps, { id: idPregunta(), tipo: "opcion", titulo: "", obligatoria: true, opciones: [{ t: "" }, { t: "" }] }]); setCambios(true); }}>+ Pregunta</button>
          <button className="btn" type="button" onClick={() => { setPs([...ps, { id: idPregunta(), tipo: "oculto", titulo: "Dato oculto", param: "" }]); setCambios(true); }}>+ Dato oculto del enlace</button>
        </div>
      )}
      <section className="con-card" style={{ margin: "14px 0" }}>
        <h3>Si alguien no cualifica…</h3>
        {ACCIONES.map((a) => (
          <label key={a.k} className="ck ven-accion"><input type="radio" name="accion" checked={(aj.si_no_cualifica ?? "avisar") === a.k} disabled={!editor}
            onChange={() => { setAj({ ...aj, si_no_cualifica: a.k }); setCambios(true); }} /> <span><b>{a.t}</b><br />{a.d}</span></label>
        ))}
        {aj.si_no_cualifica === "bloquear" && (
          <div className="formrow">
            <label style={{ flex: 1 }}>Mensaje que verá<input type="text" value={aj.mensaje_bloqueo ?? ""} disabled={!editor} placeholder="Ahora mismo no podemos ofrecerte una llamada…" onChange={(e) => { setAj({ ...aj, mensaje_bloqueo: e.target.value }); setCambios(true); }} /></label>
          </div>
        )}
        <div className="formrow">
          <label style={{ flex: 1 }}>WhatsApp para dudas (número con prefijo)<input type="text" value={aj.whatsapp ?? ""} disabled={!editor} placeholder="+34 600 000 000" onChange={(e) => { setAj({ ...aj, whatsapp: e.target.value }); setCambios(true); }} /></label>
        </div>
      </section>
      {editor && (
        <div className="bar ven-guardar">
          <button className="btn primary" type="button" disabled={!cambios} onClick={guardar}>{cambios ? (incrustado ? "Guardar formulario" : "Guardar cambios") : "Guardado"}</button>
          <span className="sp" />
          {incrustado ? null : !seguro ? <button className="btn danger" type="button" onClick={() => setSeguro(true)}>Borrar formulario</button>
            : <button className="btn danger" type="button" onClick={async () => { try { await borrarFormulario(f.id); onCerrar(); } catch (e) { aviso("No se pudo borrar: " + (e as Error).message); } }}>Sí, borrarlo</button>}
        </div>
      )}
    </>
  );
}
