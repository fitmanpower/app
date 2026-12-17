"use client";
// Llamadas › Automatizaciones (admin): reglas «cuando pase esto en la llamada → haz esto».
// Se lanzan solas cuando la IA termina de analizar cada llamada (función mkt-grabaciones, auto.ts).
// Cada regla: tipos de llamada a los que aplica + condiciones (todas deben cumplirse) + acciones en orden.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { ESTADOS_ELEGIBLES } from "@/ventas/logica";
import { CabeceraLlamadas } from "./Cabecera";
import { borrarAutomatizacion, guardarAutomatizacion, leerAutomatizaciones, leerTipos, type AccionAuto, type Automatizacion, type CondAuto, type TipoLlamada } from "@/crm/grabaciones";

const OPS: { k: string; t: string; sinValor?: boolean }[] = [
  { k: "es", t: "es" }, { k: "no_es", t: "no es" }, { k: "contiene", t: "contiene" }, { k: "no_contiene", t: "no contiene" },
  { k: "mayor", t: "es ≥" }, { k: "menor", t: "es ≤" }, { k: "lleno", t: "tiene algo", sinValor: true }, { k: "vacio", t: "está vacío", sinValor: true },
];
const ACCIONES: { k: string; t: string; ayuda: string }[] = [
  { k: "nota_crm", t: "📝 Nota en el CRM", ayuda: "Añade una nota interna a la persona (se ve en su ficha y en Conversaciones)." },
  { k: "informe_crm", t: "📄 Informe con IA en el CRM", ayuda: "La IA escribe un informe con tus instrucciones y lo guarda como nota y en la grabación." },
  { k: "campo_crm", t: "✏️ Rellenar el CRM", ayuda: "Cambia un dato de la persona: importe de venta, etiqueta, notas, seguimiento, coach o closer." },
  { k: "estado_llamada", t: "📅 Cambiar el estado de la llamada", ayuda: "Marca la llamada del calendario como realizada, cerrada, no asiste…" },
  { k: "alta_cliente", t: "🎉 Dar de alta como clienta", ayuda: "Crea la clienta en el Planificador con los datos del CRM (si no existía) y las une." },
  { k: "slack", t: "💬 Aviso en Slack", ayuda: "Manda un mensaje a Slack (dirección de webhook de Slack, o la conexión «slack»)." },
  { k: "webhook", t: "🔗 Enviar a otra herramienta (webhook)", ayuda: "Manda todos los datos de la llamada a una dirección https:// (Make, Zapier, n8n…)." },
];
const CAMPOS_CRM = [
  { k: "importe", t: "Importe de la venta (€)" }, { k: "etiqueta", t: "Añadir etiqueta" }, { k: "notas", t: "Añadir a las notas" },
  { k: "seguimiento", t: "Programar seguimiento" }, { k: "coach", t: "Coach" }, { k: "closer", t: "Closer" },
];
const VARS = "{resumen} {nota} {resultado} {siguientes} {objeciones} {puntuacion} {tipo} {equipo} {con} {fecha} {enlace} {metrica:id}";

/** Campos que se pueden mirar: fijos + métricas y puntos a comprobar de los tipos elegidos. */
function camposDe(tipos: TipoLlamada[], elegidos: string[]) {
  const base: { k: string; t: string; valores?: string[] }[] = [
    { k: "ia", t: "🤖 Pregunta a la IA (sí/no)" },
    { k: "resultado", t: "Resultado (texto)" },
    { k: "resumen", t: "Resumen (texto)" },
    { k: "temperatura", t: "Temperatura", valores: ["caliente", "templado", "frio"] },
    { k: "puntuacion", t: "Puntuación (%)" },
    { k: "con", t: "Con quién", valores: ["lead", "clienta", "equipo"] },
    { k: "duracion", t: "Duración (minutos)" },
  ];
  const usados = tipos.filter((t) => !elegidos.length || elegidos.includes(t.clave));
  for (const t of usados) {
    for (const m of t.metricas) base.push({ k: "metrica:" + m.id, t: `📊 ${m.nombre || "Métrica"} (${t.nombre})`, valores: m.tipo === "si_no" ? ["si", "no"] : m.tipo === "opcion" ? m.opciones : undefined });
    for (const c of t.comprobar) base.push({ k: "comprobar:" + c.id, t: `☑️ ${c.texto || "Punto"} (${t.nombre})`, valores: ["si", "no"] });
  }
  return base;
}

export function Automatizaciones() {
  const { sesion, admin, aviso } = useMarketing();
  const [reglas, setReglas] = useState<Automatizacion[] | null>(null);
  const [tipos, setTipos] = useState<TipoLlamada[]>([]);
  const [abierta, setAbierta] = useState<string | null>(null);
  useEffect(() => {
    leerAutomatizaciones(sesion.empresaId).then(setReglas, (e) => aviso(e.message));
    leerTipos(sesion.empresaId).then(setTipos, () => {});
  }, [sesion.empresaId, aviso]);

  if (!admin) return <p className="crm-vacio">Solo un administrador puede cambiar las automatizaciones.</p>;
  if (!reglas) return <p className="crm-vacio">Cargando…</p>;

  const nueva = async (base?: Partial<Automatizacion>) => {
    try {
      const r = await guardarAutomatizacion({ empresa_id: sesion.empresaId, nombre: "Nueva automatización", activo: false, tipos: [], cuando: [], hacer: [{ tipo: "nota_crm" }], orden: reglas.length + 1, ...base });
      setReglas([...reglas, r]); setAbierta(r.id);
    } catch (e) { aviso((e as Error).message); }
  };

  return (
    <div className="gr-tipos">
      <CabeceraLlamadas />
      <p className="crm-pronto">Cuando la IA termina de analizar una llamada, cada automatización activa mira si encaja (tipo de llamada y condiciones) y hace sus acciones. Cada una se hace una sola vez por llamada. En la página de cada grabación ves qué se hizo y puedes relanzarlas.</p>
      {reglas.map((r) => (
        <section key={r.id} className="crm-sec">
          <h2 style={{ cursor: "pointer" }} onClick={() => setAbierta(abierta === r.id ? null : r.id)}>
            ⚡ {r.nombre}
            {!r.activo && <span className="m"> · pausada</span>}
            <span className="sp" />
            <span className="m" style={{ fontWeight: 500 }}>{r.tipos.length ? r.tipos.map((k) => tipos.find((t) => t.clave === k)?.nombre ?? k).join(", ") : "Todas las llamadas"} · {r.cuando.length} condiciones · {r.hacer.length} acciones</span>
            <span aria-hidden>{abierta === r.id ? "▴" : "▾"}</span>
          </h2>
          {abierta === r.id && <Editor r={r} tipos={tipos} onGuardada={(x) => setReglas(reglas.map((y) => (y.id === x.id ? x : y)))} onBorrada={() => { setAbierta(null); setReglas(reglas.filter((y) => y.id !== r.id)); }} />}
        </section>
      ))}
      {!reglas.length && <p className="crm-vacio">Aún no hay ninguna. Empieza con un ejemplo o crea una desde cero.</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn" onClick={() => nueva()}>+ Nueva automatización</button>
        <button className="btn ghost" onClick={() => nueva({ nombre: "Venta cerrada → alta y CRM", tipos: tipos.some((t) => t.clave === "venta") ? ["venta"] : [],
          cuando: [{ campo: "ia", op: "si", valor: "¿La persona ha confirmado que compra o que paga el programa en esta llamada?" }],
          hacer: [{ tipo: "estado_llamada", valor: "cerrada" }, { tipo: "alta_cliente" }, { tipo: "nota_crm", texto: "🎉 Venta cerrada ({fecha})\n{resultado}\n{enlace}" }] })}>Ejemplo: venta cerrada</button>
        <button className="btn ghost" onClick={() => nueva({ nombre: "Informe de cada llamada", tipos: [], cuando: [{ campo: "con", op: "no_es", valor: "equipo" }],
          hacer: [{ tipo: "informe_crm", titulo: "Informe de la llamada", texto: "Situación de la persona, lo que quiere conseguir, objeciones, acuerdos y siguientes pasos con fecha." }] })}>Ejemplo: informe en el CRM</button>
      </div>
    </div>
  );
}

function Editor({ r, tipos, onGuardada, onBorrada }: { r: Automatizacion; tipos: TipoLlamada[]; onGuardada: (x: Automatizacion) => void; onBorrada: () => void }) {
  const { aviso } = useMarketing();
  const [x, setX] = useState(r);
  const [guardando, setGuardando] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const cambios = JSON.stringify(x) !== JSON.stringify(r);
  const set = (p: Partial<Automatizacion>) => setX({ ...x, ...p });
  const setCond = (i: number, p: Partial<CondAuto>) => set({ cuando: x.cuando.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const setAcc = (i: number, p: Partial<AccionAuto>) => set({ hacer: x.hacer.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const mover = (i: number, d: number) => { const h = [...x.hacer]; const j = i + d; if (j < 0 || j >= h.length) return; [h[i], h[j]] = [h[j], h[i]]; set({ hacer: h }); };
  const campos = camposDe(tipos, x.tipos);
  const guardar = async () => {
    setGuardando(true);
    try { const { id, empresa_id, nombre, activo, tipos: tp, cuando, hacer, orden } = x; const g = await guardarAutomatizacion({ id, empresa_id, nombre, activo, tipos: tp, cuando, hacer, orden }); onGuardada(g); setX(g); aviso("Guardada"); }
    catch (e) { aviso((e as Error).message); }
    finally { setGuardando(false); }
  };

  return (
    <div className="gr-ed">
      <div className="gr-ed-fila">
        <input value={x.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Nombre" className="gr-ancho" />
        <label className="gr-ck"><input type="checkbox" checked={x.activo} onChange={(e) => set({ activo: e.target.checked })} />Activa</label>
      </div>

      <h3>En qué llamadas <span className="m">(ninguno marcado = todas)</span></h3>
      <div className="au-chips">
        {tipos.map((t) => {
          const on = x.tipos.includes(t.clave);
          return <button key={t.id} className={"au-chip" + (on ? " on" : "")} style={on ? { background: t.color, borderColor: t.color } : undefined}
            onClick={() => set({ tipos: on ? x.tipos.filter((k) => k !== t.clave) : [...x.tipos, t.clave] })}>{t.nombre}</button>;
        })}
      </div>

      <h3>Cuando… <span className="m">(se tienen que cumplir todas; sin condiciones = siempre)</span></h3>
      {x.cuando.map((c, i) => {
        const def = campos.find((k) => k.k === c.campo);
        const op = OPS.find((o) => o.k === c.op);
        return (
          <div key={i} className="gr-ed-item">
            <select value={c.campo} onChange={(e) => setCond(i, e.target.value === "ia" ? { campo: "ia", op: "si", valor: "" } : { campo: e.target.value, op: c.campo === "ia" ? "es" : c.op, valor: "" })}>
              {!def && <option value={c.campo}>{c.campo}</option>}
              {campos.map((k) => <option key={k.k} value={k.k}>{k.t}</option>)}
            </select>
            {c.campo === "ia" ? <>
              <input value={c.valor ?? ""} className="gr-ancho" placeholder="Ej.: ¿Ha dicho que necesita consultarlo con su pareja?" onChange={(e) => setCond(i, { valor: e.target.value })} />
              <select value={c.op} onChange={(e) => setCond(i, { op: e.target.value })}><option value="si">→ la IA dice que sí</option><option value="no">→ la IA dice que no</option></select>
            </> : <>
              <select value={c.op} onChange={(e) => setCond(i, { op: e.target.value })}>{OPS.map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}</select>
              {!op?.sinValor && (def?.valores?.length
                ? <select value={c.valor ?? ""} onChange={(e) => setCond(i, { valor: e.target.value })}><option value="">—</option>{def.valores.map((v) => <option key={v} value={v}>{v}</option>)}</select>
                : <input value={c.valor ?? ""} placeholder="valor" onChange={(e) => setCond(i, { valor: e.target.value })} />)}
            </>}
            <button className="btn ghost mini" onClick={() => set({ cuando: x.cuando.filter((_, j) => j !== i) })} aria-label="Quitar">✕</button>
          </div>
        );
      })}
      <button className="crm-mas" onClick={() => set({ cuando: [...x.cuando, { campo: "ia", op: "si", valor: "" }] })}>+ Añadir condición</button>

      <h3>Entonces… <span className="m">(en este orden)</span></h3>
      {x.hacer.map((a, i) => {
        const def = ACCIONES.find((k) => k.k === a.tipo);
        return (
          <div key={i} className="au-accion">
            <div className="gr-ed-item">
              <select value={a.tipo} onChange={(e) => setAcc(i, { tipo: e.target.value, valor: "", texto: "", campo: e.target.value === "campo_crm" ? "etiqueta" : undefined })}>
                {ACCIONES.map((k) => <option key={k.k} value={k.k}>{k.t}</option>)}
              </select>
              <span className="sp" />
              <button className="btn ghost mini" disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir">↑</button>
              <button className="btn ghost mini" disabled={i === x.hacer.length - 1} onClick={() => mover(i, 1)} aria-label="Bajar">↓</button>
              <button className="btn ghost mini" onClick={() => set({ hacer: x.hacer.filter((_, j) => j !== i) })} aria-label="Quitar">✕</button>
            </div>
            {def && <p className="m au-ayuda">{def.ayuda}</p>}
            <CamposAccion a={a} set={(p) => setAcc(i, p)} />
          </div>
        );
      })}
      <button className="crm-mas" onClick={() => set({ hacer: [...x.hacer, { tipo: "nota_crm" }] })}>+ Añadir acción</button>
      <p className="m au-ayuda">En los textos puedes usar: {VARS}</p>

      <div className="gr-ed-pie">
        <button className="btn primary" disabled={!cambios || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar"}</button>
        {cambios && <span className="m">Cambios sin guardar</span>}
        <span className="sp" />
        {borrar ? <>
          <span className="m">¿Borrar esta automatización?</span>
          <button className="btn danger" onClick={async () => { try { await borrarAutomatizacion(r.id); onBorrada(); } catch (e) { aviso((e as Error).message); } }}>Sí, borrar</button>
          <button className="btn ghost" onClick={() => setBorrar(false)}>No</button>
        </> : <button className="btn ghost danger" onClick={() => setBorrar(true)}>Borrar</button>}
      </div>
    </div>
  );
}

function CamposAccion({ a, set }: { a: AccionAuto; set: (p: Partial<AccionAuto>) => void }) {
  const texto = (ph: string) => <textarea className="au-texto" rows={3} value={a.texto ?? ""} placeholder={ph} onChange={(e) => set({ texto: e.target.value })} />;
  switch (a.tipo) {
    case "estado_llamada":
      return <div className="gr-ed-item"><span className="m">Nuevo estado:</span>
        <select value={a.valor ?? ""} onChange={(e) => set({ valor: e.target.value })}><option value="">—</option>{ESTADOS_ELEGIBLES.map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}</select></div>;
    case "nota_crm": return texto("📞 {tipo} ({fecha}) · {resultado}\n{nota}\n{enlace}");
    case "slack": return <>{texto("📞 {tipo} · {con} · {equipo}\n{resultado}\n{enlace}")}<input className="gr-ancho" value={a.url ?? ""} placeholder="https://hooks.slack.com/… (vacío = conexión «slack»)" onChange={(e) => set({ url: e.target.value })} /></>;
    case "informe_crm":
      return <><input className="gr-ancho" value={a.titulo ?? ""} placeholder="Título del informe" onChange={(e) => set({ titulo: e.target.value })} />{texto("Qué debe incluir el informe")}</>;
    case "campo_crm":
      return <div className="gr-ed-item">
        <select value={a.campo ?? "etiqueta"} onChange={(e) => set({ campo: e.target.value })}>{CAMPOS_CRM.map((c) => <option key={c.k} value={c.k}>{c.t}</option>)}</select>
        {a.campo === "seguimiento" && <><span className="m">en</span><input type="number" min={1} max={60} style={{ width: 60 }} value={a.dias ?? 2} onChange={(e) => set({ dias: Number(e.target.value) })} /><span className="m">días ·</span></>}
        <input className="gr-ancho" value={a.valor ?? ""} onChange={(e) => set({ valor: e.target.value })}
          placeholder={a.campo === "importe" ? "Ej.: 1597 o {metrica:importe}" : a.campo === "seguimiento" ? "Qué hacer (vacío = 1er siguiente paso)" : a.campo === "coach" || a.campo === "closer" ? "Nombre (vacío = quien hizo la llamada)" : "Texto"} />
      </div>;
    case "alta_cliente":
      return <div className="gr-ed-item"><span className="m">Cuota (opcional):</span><input value={a.valor ?? ""} placeholder="Ej.: 1597 o {metrica:importe}" onChange={(e) => set({ valor: e.target.value })} /></div>;
    case "webhook":
      return <input className="gr-ancho" value={a.url ?? ""} placeholder="https://…" onChange={(e) => set({ url: e.target.value })} />;
    default: return null;
  }
}
