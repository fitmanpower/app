"use client";
// Editor de un onboarding: 1. grupo de WhatsApp, 2. los pasos del cliente en su enlace, 3. qué ocurre al acabar. Al lado, cómo lo ve el cliente.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { useNumerosWa } from "@/formularios/vistas/RecordatoriosEditor";
import { SECCIONES_EV } from "@/clientes/nutri/estado";
import { useProductos } from "../Contexto";
import { SubMenu, useEdita } from "./Comun";
import { guardarPlantilla, leerGuias, leerListas, leerPlantillas, type Guia, type LeidoCliente, type Listas, type Plantilla, type PreguntaCond } from "./datos";
import { EJEMPLO, EMPIEZA, nid, rellenar, revisar, ROLES, TIPOS_ACCION, TIPOS_PASO, VARIABLES, video, type Accion, type CfgGrupo, type Contenido, type Paso, type Pose, type TipoPaso } from "./onboarding";
import { Recorrido } from "./Recorrido";

const mover = <T,>(xs: T[], i: number, a: number) => { const y = [...xs]; const [x] = y.splice(i, 1); y.splice(i + a, 0, x); return y; };
const EV: PreguntaCond[] = SECCIONES_EV.flatMap((s) => s.preguntas).filter((q) => q.opciones?.length).map((q) => ({ id: q.id, t: q.texto, opciones: q.opciones.map((o: string) => ({ v: o, t: o })) }));

/** Texto con variables: se ponen pulsándolas. */
function ConVariables({ t, v, on, filas = 3, extra }: { t: string; v: string; on: (v: string) => void; filas?: number; extra?: { k: string; t: string }[] }) {
  return <label className="cl-ancho">{t}<textarea rows={filas} value={v} onChange={(e) => on(e.target.value)} />
    <span className="ob-vars">{[...VARIABLES, ...(extra ?? [])].filter((x) => x.k !== "nombre_completo").map((x) => <button key={x.k} type="button" className="ct-var" onClick={(e) => { e.preventDefault(); const ta = e.currentTarget.closest("label")!.querySelector("textarea")!, i = ta.selectionStart ?? v.length; on(v.slice(0, i) + `{{${x.k}}}` + v.slice(ta.selectionEnd ?? i)); }}>{x.t}</button>)}</span></label>;
}
type Edita<T> = { v: T; on: (x: Partial<T>) => void };

function EdGrupo({ v: g, on, li, numeros }: Edita<CfgGrupo> & { li: Listas; numeros: { id: string; nombre: string }[] }) {
  const marca = (k: string, si: boolean) => on({ miembros: ROLES.map((r) => r.k).filter((r) => (r === k ? si : g.miembros.includes(r))), admins: si ? g.admins : g.admins.filter((a) => a !== k) });
  const admin = (k: string, si: boolean) => on({ admins: [...g.admins.filter((a) => a !== k), ...(si ? [k] : [])] });
  return <section className="pr-caja ob-sec"><header><h2>1. Grupo de WhatsApp</h2><label className="cl-check"><input type="checkbox" checked={g.activo} onChange={(e) => on({ activo: e.target.checked })} /> Crear grupo</label></header>
    {!g.activo ? <p className="pr-nota">Sin grupo: el cliente recibe solo su enlace.</p> : <>
      <div className="cl-campos">
        <label>Quién lo crea<select value={g.desde} onChange={(e) => on({ desde: e.target.value })}><option value="empresa">El número principal de la empresa</option><option value="coach">Su coach (si tiene su número conectado)</option><option value="closer">El closer de la venta (si tiene su número conectado)</option>{numeros.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}</select></label>
        <label>Nombre del grupo<input value={g.nombre} onChange={(e) => on({ nombre: e.target.value })} /></label>
        <label className="cl-check cl-ancho"><input type="checkbox" checked={g.aprovechar} onChange={(e) => on({ aprovechar: e.target.checked })} /> Si en la prellamada ya se creó un grupo con esa persona, seguir con ese y añadir a quien falte</label>
      </div>
      <table className="pr-tabla ob-quien"><thead><tr><th>Quién está en el grupo</th><th>Dentro</th><th>Administrador</th><th /></tr></thead><tbody>
        {ROLES.map((r) => <tr key={r.k}><td>{r.t}</td><td><input type="checkbox" aria-label={`${r.t}: dentro`} checked={g.miembros.includes(r.k)} disabled={r.k === "cliente"} onChange={(e) => marca(r.k, e.target.checked)} /></td><td>{r.k !== "cliente" && <input type="checkbox" aria-label={`${r.t}: administrador`} checked={g.admins.includes(r.k)} disabled={!g.miembros.includes(r.k)} onChange={(e) => admin(r.k, e.target.checked)} />}</td><td /></tr>)}
        {g.fijos.map((f) => { const pon = (x: Partial<typeof f>) => on({ fijos: g.fijos.map((y) => (y.id === f.id ? { ...y, ...x } : y)) }), e = li.equipo.find((x) => x.id === f.equipo); return <tr key={f.id}><td><div className="ob-fijo"><input value={f.t} placeholder="Puesto: head coach…" aria-label="Puesto" onChange={(x) => pon({ t: x.target.value })} />
          <select value={f.equipo ?? ""} aria-label="Persona" onChange={(x) => pon({ equipo: x.target.value || null })}><option value="">Otro teléfono…</option>{li.equipo.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
          {!f.equipo ? <input type="tel" value={f.tel ?? ""} placeholder="Su teléfono" aria-label="Teléfono" onChange={(x) => pon({ tel: x.target.value })} /> : e && !e.telefono && <small className="rojo">Sin teléfono en el equipo</small>}</div></td><td>✓</td>
          <td><input type="checkbox" aria-label={`${f.t}: administrador`} checked={g.admins.includes(f.id)} onChange={(x) => admin(f.id, x.target.checked)} /></td><td><button type="button" className="btn mini ghost" aria-label={`Quitar ${f.t}`} onClick={() => on({ fijos: g.fijos.filter((y) => y.id !== f.id), admins: g.admins.filter((a) => a !== f.id) })}>✕</button></td></tr>; })}
      </tbody></table>
      <button type="button" className="fc-link" onClick={() => on({ fijos: [...g.fijos, { id: nid(), t: g.fijos.length ? "" : "Head coach", equipo: null }] })}>＋ Añadir a otra persona fija</button>
      <p className="pr-nota">Quien lo crea siempre es administrador.</p>
      <div className="cl-campos"><ConVariables t="Primer mensaje en el grupo (sale cuando el cliente ya está dentro)" v={g.mensaje} on={(x) => on({ mensaje: x })} />
        <details className="cl-ancho ob-mas"><summary>Si WhatsApp no deja añadirle</summary><p className="pr-nota">Le llega este mensaje por privado con el enlace para entrar. En el grupo no se escribe nada hasta que entre.</p><ConVariables t="Mensaje por privado" v={g.invitacion} on={(x) => on({ invitacion: x })} extra={[{ k: "enlace_grupo", t: "Enlace del grupo" }]} /></details>
        <details className="cl-ancho ob-mas"><summary>Descripción del grupo</summary><label><textarea rows={2} aria-label="Descripción del grupo" value={g.descripcion ?? ""} onChange={(e) => on({ descripcion: e.target.value })} /></label></details></div></>}
  </section>;
}

const POSES: { k: Pose | ""; t: string }[] = [{ k: "", t: "Archivo cualquiera" }, { k: "frente", t: "Foto de frente (a su progreso)" }, { k: "perfil", t: "Foto de perfil (a su progreso)" }, { k: "espalda", t: "Foto de espaldas (a su progreso)" }];
function EdPaso({ v: p, on, li, gs }: Edita<Paso> & { li: Listas; gs: Guia[] }) {
  const pz = p.piezas ?? [];
  return <div className="cl-campos">
    <label className="cl-ancho">Título<input value={p.titulo} onChange={(e) => on({ titulo: e.target.value })} /></label>
    <label className="cl-ancho">Texto<textarea rows={p.tipo === "texto" ? 4 : 2} value={p.texto ?? ""} onChange={(e) => on({ texto: e.target.value })} placeholder={p.tipo === "texto" ? "Lo que tiene que leer o hacer" : "Opcional"} /></label>
    {p.tipo === "formulario" && <label className="cl-ancho">Formulario<select value={p.formulario ?? ""} onChange={(e) => on({ formulario: e.target.value || null })}><option value="">— Elige —</option>{li.formularios.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}</select>
      <small className="pr-nota">Salen los que están publicados. <Link href="/formularios" target="_blank">Crear uno</Link></small></label>}
    {p.tipo === "evaluacion" && <p className="cl-ancho pr-nota">Las mismas preguntas del alta en la app. Van a su ficha de Clientes, en Nutrición; el closer no las ve.</p>}
    {p.tipo === "contrato" && <p className="cl-ancho pr-nota">Usa el contrato vinculado al producto. Se prepara solo al cerrar la venta.</p>}
    {p.tipo === "archivos" && <div className="cl-ancho"><span className="cl-lbl">Qué tiene que subir</span>{pz.map((k, i) => { const pon = (x: Partial<typeof k>) => on({ piezas: pz.map((y, j) => (j === i ? { ...y, ...x } : y)) }); return <div key={k.id} className="ob-pieza"><input value={k.t} aria-label="Qué subir" placeholder="Analítica, informe…" onChange={(e) => pon({ t: e.target.value })} />
      <select value={k.pose ?? ""} aria-label="Tipo" onChange={(e) => pon({ pose: (e.target.value || null) as Pose | null })}>{POSES.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select><label className="cl-check"><input type="checkbox" checked={!!k.opcional} onChange={(e) => pon({ opcional: e.target.checked })} /> Opcional</label><button type="button" className="btn mini ghost" aria-label="Quitar" onClick={() => on({ piezas: pz.filter((_, j) => j !== i) })}>✕</button></div>; })}
      <button type="button" className="fc-link" onClick={() => on({ piezas: [...pz, { id: nid(), t: "" }] })}>＋ Otro archivo o foto</button></div>}
    {p.tipo === "video" && <><label className="cl-ancho">Enlace del vídeo<input type="url" value={p.url ?? ""} placeholder="YouTube, Vimeo, Drive o una grabación de pantalla" onChange={(e) => on({ url: e.target.value.trim() })} /></label>
      {video(p.url)?.tipo === "youtube" || video(p.url)?.tipo === "archivo" ? <label className="cl-check cl-ancho"><input type="checkbox" checked={!!p.entero} onChange={(e) => on({ entero: e.target.checked })} /> Tiene que verlo hasta el final para seguir</label> : p.url ? <p className="cl-ancho pr-nota">{video(p.url) ? "Con este tipo de vídeo no se puede saber si lo ha visto entero: marca él que lo ha visto." : "Este enlace se abre en otra pestaña."}</p> : null}</>}
    {p.tipo === "guia" && <label className="cl-ancho">Explicación<select value={p.guia ?? ""} onChange={(e) => on({ guia: e.target.value || null })}><option value="">— Elige —</option>{gs.map((g) => <option key={g.id} value={g.id}>{g.nombre}{g.pantallas.length ? "" : " (vacía)"}</option>)}</select><small className="pr-nota">Se hacen en <Link href="/productos/onboarding/guias" target="_blank">Explicaciones gráficas</Link>.</small></label>}
    <label className="cl-check cl-ancho"><input type="checkbox" checked={!!p.opcional} onChange={(e) => on({ opcional: e.target.checked })} /> Opcional: puede acabar sin hacerlo</label>
  </div>;
}

function EdAccion({ v: a, on, c, li }: Edita<Accion> & { c: Contenido; li: Listas }) {
  const pon = (x: object) => on(x as Partial<Accion>);
  const fuentes = c.pasos.flatMap((p) => (p.tipo === "evaluacion" ? [{ p, qs: EV }] : p.tipo === "formulario" ? [{ p, qs: li.formularios.find((f) => f.id === p.formulario)?.preguntas ?? [] }] : [])).filter((f) => f.qs.length);
  const f = fuentes.find((x) => x.p.id === a.si?.paso), q = f?.qs.find((x) => x.id === a.si?.pregunta);
  return <div className="cl-campos">
    {a.tipo === "menu" && <><label>Con qué<select value={a.plantilla ?? ""} onChange={(e) => pon({ plantilla: e.target.value || null })}><option value="">Generado desde cero</option>{li.menus.map((m) => <option key={m.id} value={m.id}>Plantilla: {m.nombre}</option>)}</select></label>
      <label>Cómo sale<select value={a.publicar ? "1" : ""} onChange={(e) => pon({ publicar: !!e.target.value })}><option value="">En borrador: el coach lo revisa y lo publica</option><option value="1">Publicado directamente</option></select></label></>}
    {a.tipo === "programa" && <><label>Programa<select value={a.programa ?? ""} onChange={(e) => pon({ programa: e.target.value || null })}><option value="">— Elige —</option>{li.programas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></label><label>Empieza<select value={a.empieza} onChange={(e) => pon({ empieza: e.target.value })}>{EMPIEZA.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select></label></>}
    {a.tipo === "seguimiento" && <label>Llamadas<select value={a.cada} onChange={(e) => pon({ cada: Number(e.target.value) })}>{[4, 5, 6].map((n) => <option key={n} value={n}>Cada {n} semanas</option>)}</select></label>}
    {a.tipo === "mensaje" && <><label>Dónde<select value={a.a} onChange={(e) => pon({ a: e.target.value })}><option value="grupo">En su grupo</option><option value="cliente">Por privado</option></select></label><ConVariables t="Mensaje" v={a.texto} on={(x) => pon({ texto: x })} /></>}
    {a.tipo === "aviso" && <><label>A quién<select value={a.para} onChange={(e) => pon({ para: e.target.value })}><option value="coach">Su coach</option><option value="closer">El closer</option><option value="otro">Otro email</option></select></label>{a.para === "otro" && <label>Email<input type="email" value={a.email ?? ""} onChange={(e) => pon({ email: e.target.value })} /></label>}<ConVariables t="Texto" v={a.texto} on={(x) => pon({ texto: x })} filas={2} /></>}
    {!!fuentes.length && (!a.si ? <button type="button" className="fc-link cl-ancho ob-izq" onClick={() => pon({ si: { paso: fuentes[0].p.id, pregunta: "", valor: "" } })}>＋ Solo si respondió algo concreto</button> : <div className="cl-ancho ob-si"><span className="cl-lbl">Solo si respondió</span>
      {fuentes.length > 1 && <select aria-label="De qué paso" value={a.si.paso} onChange={(e) => pon({ si: { paso: e.target.value, pregunta: "", valor: "" } })}>{fuentes.map((x) => <option key={x.p.id} value={x.p.id}>{x.p.titulo}</option>)}</select>}
      <select aria-label="Pregunta" value={a.si.pregunta} onChange={(e) => pon({ si: { ...a.si!, pregunta: e.target.value, valor: "" } })}><option value="">— Pregunta —</option>{f?.qs.map((x) => <option key={x.id} value={x.id}>{x.t.slice(0, 90)}</option>)}</select>
      <select aria-label="Respuesta" value={a.si.valor} onChange={(e) => pon({ si: { ...a.si!, valor: e.target.value } })}><option value="">— Respuesta —</option>{q?.opciones.map((x) => <option key={x.v} value={x.v}>{x.t.slice(0, 90)}</option>)}</select>
      <button type="button" className="fc-link" onClick={() => pon({ si: null })}>Quitar</button></div>)}
  </div>;
}

/** Lo que vería el cliente, con datos de ejemplo. */
function previa(c: Contenido, gs: Guia[]): LeidoCliente {
  const r = (t?: string) => rellenar(t ?? "", EJEMPLO);
  return { estado: "en_curso", titulo: r(c.bienvenida.titulo), texto: r(c.bienvenida.texto), fin: { titulo: r(c.fin.titulo), texto: r(c.fin.texto) }, app: c.app, grupo: null, datos: { nombre: "", email: "", tel: "" },
    pasos: c.pasos.map((p) => ({ id: p.id, tipo: p.tipo, titulo: r(p.titulo) || "Sin título", texto: r(p.texto), opcional: !!p.opcional, hecho: false, abierto: true, url: p.url, entero: false, pantallas: gs.find((g) => g.id === p.guia)?.pantallas, piezas: (p.piezas ?? []).map((k) => ({ id: k.id, t: k.t, opcional: !!k.opcional, foto: !!k.pose, archivos: [] })) })) };
}
const NUEVA: Record<Accion["tipo"], () => Accion> = {
  menu: () => ({ id: nid(), tipo: "menu", plantilla: null, publicar: false }), programa: () => ({ id: nid(), tipo: "programa", programa: null, empieza: "inicio" }), seguimiento: () => ({ id: nid(), tipo: "seguimiento", cada: 4 }),
  mensaje: () => ({ id: nid(), tipo: "mensaje", a: "grupo", texto: "¡Genial, {{nombre}}! Ya tenemos todo lo que necesitamos. {{coach}} te escribe por aquí con los siguientes pasos. 💪" }), aviso: () => ({ id: nid(), tipo: "aviso", para: "coach", texto: "{{nombre_completo}} ha terminado sus primeros pasos de {{programa}}. Ya puedes revisar su menú y su entrenamiento." }) };

export function VistaEditor({ id }: { id: string }) {
  const { eid, productos } = useProductos(), { aviso } = useMarketing(), edita = useEdita(), numeros = useNumerosWa(eid);
  const [p, setP] = useState<Plantilla | null | undefined>(undefined), [todas, setTodas] = useState<Plantilla[]>([]), [gs, setGs] = useState<Guia[]>([]), [li, setLi] = useState<Listas>({ formularios: [], programas: [], menus: [], equipo: [] });
  const [guardada, setGuardada] = useState(""), [abre, setAbre] = useState<string | null>(null), [mas, setMas] = useState<"paso" | "accion" | null>(null), [ver, setVer] = useState(false), [yendo, setYendo] = useState(false);
  const clave = (x: Plantilla) => JSON.stringify([x.nombre, x.productos, x.contenido, x.activa]);
  useEffect(() => { Promise.all([leerPlantillas(eid), leerGuias(eid), leerListas(eid)]).then(([ps, g, l]) => { const x = ps.find((y) => y.id === id) ?? null; setTodas(ps); setGs(g); setLi(l); if (x) setGuardada(clave(x)); setP(x); }, (e) => { aviso("No se pudo cargar: " + (e as Error).message); setP(null); }); }, [eid, id, aviso]);
  const cambiada = !!p && clave(p) !== guardada;
  useEffect(() => { if (!cambiada) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", f); return () => window.removeEventListener("beforeunload", f); }, [cambiada]);
  const falta = useMemo(() => (p ? revisar(p.contenido, { formularios: li.formularios.map((f) => f.id), guias: gs.filter((g) => g.pantallas.length).map((g) => g.id), numeros: numeros.length || undefined }) : []), [p, li, gs, numeros]);
  if (!edita) return <><SubMenu /><div className="empty">Los onboardings los cambia quien lleva los productos.</div></>;
  const atras = <Link href="/productos/onboarding" className="pr-volver" onClick={(e) => { if (cambiada && !window.confirm("Hay cambios sin guardar. ¿Salir sin guardarlos?")) e.preventDefault(); }}>‹ Onboardings</Link>;
  if (p === undefined) return <>{atras}<div className="empty">Cargando…</div></>;
  if (!p) return <>{atras}<div className="empty">Ese onboarding ya no existe.</div></>;
  const c = p.contenido, pon = (x: Partial<Contenido>) => setP({ ...p, contenido: { ...c, ...x } });
  const paso = (i: number, x: Partial<Paso>) => pon({ pasos: c.pasos.map((y, j) => (j === i ? { ...y, ...x } : y)) }), accion = (i: number, x: Partial<Accion>) => pon({ acciones: c.acciones.map((y, j) => (j === i ? ({ ...y, ...x } as Accion) : y)) });
  const guardar = async (activa = p.activa) => {
    if (!p.nombre.trim()) return aviso("Ponle nombre.");
    if (activa && falta.length) return aviso("Antes de activarlo: " + falta[0]);
    const n = { ...p, nombre: p.nombre.trim(), activa }; setYendo(true);
    try { await guardarPlantilla({ id: p.id, empresa_id: eid, nombre: n.nombre, productos: n.productos, contenido: n.contenido, activa }); setP(n); setGuardada(clave(n)); aviso(activa === p.activa ? "Guardado. Los clientes que ya lo han empezado siguen igual." : activa ? "Activo: sale al cerrar la venta de sus productos." : "Desactivado: ya no sale solo."); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
    setYendo(false);
  };
  const meter = (k: TipoPaso) => { const t = TIPOS_PASO.find((x) => x.k === k)!, n: Paso = { id: nid(), tipo: k, titulo: t.titulo, ...(k === "archivos" ? { piezas: [{ id: nid(), t: "" }] } : {}) }; pon({ pasos: [...c.pasos, n] }); setAbre(n.id); setMas(null); };
  const orden = (xs: { id: string }[], i: number, fn: (a: number) => void, quitar: () => void) => <span className="ob-orden"><button type="button" aria-label="Subir" disabled={!i} onClick={() => fn(-1)}>↑</button><button type="button" aria-label="Bajar" disabled={i === xs.length - 1} onClick={() => fn(1)}>↓</button><button type="button" aria-label="Quitar" onClick={quitar}>✕</button></span>;
  return <>
    {atras}
    <div className="pr-cab ct-cab-ed"><input className="ct-nombre" value={p.nombre} onChange={(e) => setP({ ...p, nombre: e.target.value })} aria-label="Nombre del onboarding" />
      <div className="pr-acc"><button type="button" className="btn ob-ver" aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? "Seguir editando" : "Ver como cliente"}</button><button type="button" className="btn" disabled={yendo} onClick={() => void guardar(!p.activa)}>{p.activa ? "Desactivar" : "Activar"}</button>
        <button type="button" className="btn primary" disabled={yendo || !cambiada} onClick={() => void guardar()}>{yendo ? "Guardando…" : cambiada ? "Guardar" : "Guardado"}</button></div></div>
    <div className={"ob-editor" + (ver ? " ver" : "")}>
      <div className="ob-col">
        <section className="pr-caja ob-sec"><header><h2>¿Para qué productos?</h2><span className={"pr-chip" + (p.activa ? " verde" : "")}>{p.activa ? "Activo" : "Sin activar"}</span></header><p className="pr-nota">{p.activa ? "Empieza al cerrar la venta de estos productos." : "Al activarlo, empieza al cerrar la venta de estos productos. Sin activar se puede empezar a mano."}</p>
          <div className="ob-prods">{productos.filter((x) => x.tipo !== "reserva" && (x.activo || p.productos.includes(x.id))).map((x) => { const otra = todas.find((y) => y.id !== p.id && y.activa && y.productos.includes(x.id)); return <label key={x.id} className="ct-check"><input type="checkbox" checked={p.productos.includes(x.id)} onChange={(e) => setP({ ...p, productos: [...p.productos.filter((y) => y !== x.id), ...(e.target.checked ? [x.id] : [])] })} /><span>{x.nombre}{otra && <small className="pr-nota"> · también tiene «{otra.nombre}»: al vender se elige</small>}</span></label>; })}</div>
          {!!falta.length && <details className="ob-falta"><summary>{falta.length === 1 ? "Falta 1 cosa para activarlo" : `Faltan ${falta.length} cosas para activarlo`}</summary><ul>{falta.map((x) => <li key={x}>{x}</li>)}</ul></details>}</section>
        <EdGrupo v={c.grupo} on={(x) => pon({ grupo: { ...c.grupo, ...x } })} li={li} numeros={numeros} />
        <section className="pr-caja ob-sec"><header><h2>2. Sus pasos, en un enlace</h2></header>
          <details className="ob-mas"><summary>Bienvenida, envío y app</summary><div className="cl-campos">
            <label className="cl-ancho">Título<input value={c.bienvenida.titulo} onChange={(e) => pon({ bienvenida: { ...c.bienvenida, titulo: e.target.value } })} /></label><ConVariables t="Texto" v={c.bienvenida.texto} on={(x) => pon({ bienvenida: { ...c.bienvenida, texto: x } })} />
            <label className="cl-check cl-ancho"><input type="checkbox" checked={c.email} onChange={(e) => pon({ email: e.target.checked })} /> Mandarle el enlace también por email al empezar</label><label className="cl-check cl-ancho"><input type="checkbox" checked={c.orden} onChange={(e) => pon({ orden: e.target.checked })} /> Tiene que hacer los pasos en orden</label>
            <p className="cl-ancho pr-nota">Cuando tengáis la app, pon aquí sus enlaces y saldrá «Descarga la app» en la página del cliente.</p><label>App para iPhone<input type="url" value={c.app.ios} placeholder="https://apps.apple.com/…" onChange={(e) => pon({ app: { ...c.app, ios: e.target.value.trim() } })} /></label><label>App para Android<input type="url" value={c.app.android} placeholder="https://play.google.com/…" onChange={(e) => pon({ app: { ...c.app, android: e.target.value.trim() } })} /></label></div></details>
          <ol className="ob-lista">{c.pasos.map((x, i) => { const t = TIPOS_PASO.find((y) => y.k === x.tipo)!, on = abre === x.id; return <li key={x.id}><div className="ob-fila"><button type="button" aria-expanded={on} onClick={() => setAbre(on ? null : x.id)}><i aria-hidden="true">{t.i}</i><span><b>{x.titulo || "Sin título"}</b><small>{t.t}{x.opcional && " · opcional"}</small></span></button>{orden(c.pasos, i, (a) => pon({ pasos: mover(c.pasos, i, a) }), () => pon({ pasos: c.pasos.filter((y) => y.id !== x.id) }))}</div>{on && <EdPaso v={x} on={(y) => paso(i, y)} li={li} gs={gs} />}</li>; })}</ol>
          {mas === "paso" ? <div className="ob-elige">{TIPOS_PASO.map((t) => <button key={t.k} type="button" onClick={() => meter(t.k)}><i aria-hidden="true">{t.i}</i><span><b>{t.t}</b><small>{t.d}</small></span></button>)}</div> : <button type="button" className="btn" onClick={() => setMas("paso")}>＋ Paso</button>}</section>
        <section className="pr-caja ob-sec"><header><h2>3. Cuando acabe</h2></header><p className="pr-nota">Ocurre solo, en cuanto termina el último paso obligatorio.</p>
          <ol className="ob-lista">{c.acciones.map((x, i) => { const t = TIPOS_ACCION.find((y) => y.k === x.tipo)!, on = abre === x.id; return <li key={x.id}><div className="ob-fila"><button type="button" aria-expanded={on} onClick={() => setAbre(on ? null : x.id)}><i aria-hidden="true">{t.i}</i><span><b>{t.t}</b><small>{x.tipo === "menu" ? x.publicar ? "Publicado directamente" : "En borrador, para revisarlo" : x.tipo === "programa" ? li.programas.find((y) => y.id === x.programa)?.nombre ?? "Elige el programa" : x.tipo === "seguimiento" ? `Cada ${x.cada} semanas` : x.tipo === "mensaje" ? x.a === "grupo" ? "En su grupo" : "Por privado" : x.para === "otro" ? x.email || "Pon el email" : x.para === "coach" ? "A su coach" : "Al closer"}{x.si && " · con condición"}</small></span></button>{orden(c.acciones, i, (a) => pon({ acciones: mover(c.acciones, i, a) }), () => pon({ acciones: c.acciones.filter((y) => y.id !== x.id) }))}</div>{on && <EdAccion v={x} on={(y) => accion(i, y)} c={c} li={li} />}</li>; })}</ol>
          {mas === "accion" ? <div className="ob-elige">{TIPOS_ACCION.map((t) => <button key={t.k} type="button" onClick={() => { const n = NUEVA[t.k](); pon({ acciones: [...c.acciones, n] }); setAbre(n.id); setMas(null); }}><i aria-hidden="true">{t.i}</i><span><b>{t.t}</b><small>{t.d}</small></span></button>)}</div> : <button type="button" className="btn" onClick={() => setMas("accion")}>＋ Acción</button>}
          <details className="ob-mas"><summary>Lo que lee el cliente al acabar</summary><div className="cl-campos"><label className="cl-ancho">Título<input value={c.fin.titulo} onChange={(e) => pon({ fin: { ...c.fin, titulo: e.target.value } })} /></label><ConVariables t="Texto" v={c.fin.texto} on={(x) => pon({ fin: { ...c.fin, texto: x } })} /></div></details></section>
      </div>
      <aside className="ob-previa" aria-label="Así lo ve el cliente"><p className="pr-nota">Así lo ve el cliente</p><div className="ob-movil"><div className="cf ob"><main><Recorrido d={previa(c, gs)} al={null} clave="previa" /></main></div></div></aside>
    </div>
  </>;
}
