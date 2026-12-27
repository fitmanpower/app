"use client";
// Editor de un onboarding: 1. qué se hace al empezar, 2. los pasos del cliente en su enlace, 3. qué se hace después. Lo que se hace solo son acciones en el orden que se quiera. Al lado, cómo lo ve el cliente.
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { useNumerosWa } from "@/formularios/vistas/RecordatoriosEditor";
import { SECCIONES_EV } from "@/clientes/nutri/estado";
import { useProductos } from "../Contexto";
import { SubMenu, useEdita } from "./Comun";
import { useAsistente } from "@/asistente/Contexto";
import { Dibujo, DIBUJOS } from "./Dibujo";
import { LOGO, pantallaOnboarding } from "./asistenteOnb";
import { buscarEjercicios, conFotos, fotoCuadrada, guardarPlantilla, leerGuias, leerListas, leerPlantillas, subirImagen, subirMedia, type Guia, type LeidoCliente, type Listas, type Plantilla, type PreguntaCond } from "./datos";
import { accionNueva, CUANDO, EJEMPLO, EMPIEZA, cuenta, grupoDe, mandaEnlace, MEDIAS, nid, rellenar, resumenAccion, revisar, sinOcultos, ROLES, TIPOS_ACCION, TIPOS_PASO, VAR_EQUIPO, VARIABLES, video, type Accion, type CfgGrupo, type Contenido, type Cuando, type FotoGrupo, type Media, type Paso, type Pieza, type Pose, type Regla, type TipoPaso } from "./onboarding";
import { Recorrido } from "./Recorrido";

const mover = <T,>(xs: T[], i: number, a: number) => { const y = [...xs]; const [x] = y.splice(i, 1); y.splice(i + a, 0, x); return y; };
const EV: PreguntaCond[] = SECCIONES_EV.flatMap((s) => s.preguntas).filter((q) => q.opciones?.length).map((q) => ({ id: q.id, t: q.texto, opciones: q.opciones.map((o: string) => ({ v: o, t: o })) }));

/** Texto con variables: se ponen pulsándolas. */
function ConVariables({ t, v, on, filas = 3, extra }: { t: string; v: string; on: (v: string) => void; filas?: number; extra?: readonly { k: string; t: string }[] }) {
  return <label className="cl-ancho">{t}<textarea rows={filas} value={v} onChange={(e) => on(e.target.value)} />
    <span className="ob-vars">{[...VARIABLES, ...(extra ?? [])].map((x) => <button key={x.k} type="button" className="ct-var" onClick={(e) => { e.preventDefault(); const ta = e.currentTarget.closest("label")!.querySelector("textarea")!, i = ta.selectionStart ?? v.length; on(v.slice(0, i) + `{{${x.k}}}` + v.slice(ta.selectionEnd ?? i)); }}>{x.t}</button>)}</span></label>;
}
type Edita<T> = { v: T; on: (x: Partial<T>) => void };

type Numeros = { id: string; nombre: string }[];
/** Desde qué número sale. */
function Desde({ t, v, on, numeros, de }: { t: string; v: string; on: (v: string) => void; numeros: Numeros; /** Qué es «el de siempre». */ de?: string }) {
  return <label>{t}<select value={v} onChange={(e) => on(e.target.value)}>{de && <option value="">{de}</option>}<option value="empresa">El número principal de la empresa</option><option value="coach">El de su coach (si lo tiene conectado)</option><option value="closer">El del closer de la venta (si lo tiene conectado)</option>{numeros.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}</select></label>;
}

const EMOJIS = ["💪", "🔥", "🏆", "🥗", "🏋️", "🚀", "⭐", "❤️"], FONDOS = ["#f9b900", "#ef4444", "#f97316", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899", "#111827", "#e5e7eb", "#ffffff"];
const Redonda = ({ f }: { f?: FotoGrupo }) => <span className="ob-foto" style={f?.emoji || f?.logo ? { background: f.fondo ?? FONDOS[0] } : undefined}>{f?.emoji ? f.emoji : f?.logo
  // eslint-disable-next-line @next/next/no-img-element
  ? <img className="logo" src={f.logo} alt="" /> : f?.url
  // eslint-disable-next-line @next/next/no-img-element
  ? <img src={f.url} alt="" /> : "👥"}</span>;
const Fondos = ({ v, on, de }: { v?: string; on: (c: string) => void; de: string }) => <span className="ob-fondos" role="group" aria-label={`Color de fondo ${de}`}>{FONDOS.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={c} aria-pressed={v === c} onClick={() => on(c)} />)}<input type="color" aria-label="Otro color" value={v ?? FONDOS[0]} onChange={(e) => on(e.target.value)} /></span>;
/** Foto del grupo: una para todos o distinta según el coach. Imagen, o emoji sobre un color. */
function EdFoto({ v, on, li, eid }: { v: CfgGrupo["foto"]; on: (x: CfgGrupo["foto"]) => void; li: Listas; eid: string }) {
  const { aviso } = useMarketing(), f = v ?? { modo: "no" as const }, una = f.una, [yendo, setYendo] = useState<string | null>(null), ult = useRef({ f, on });
  // La foto tarda en subir: se guarda con lo último que haya.
  useEffect(() => { ult.current = { f, on }; });
  const ponUna = (x: FotoGrupo) => on({ ...f, una: x, ...((x.emoji || x.logo) && (una?.emoji || una?.logo) ? { coach: Object.fromEntries(Object.entries(f.coach ?? {}).map(([k, y]) => [k, y.emoji === una.emoji && y.logo === una.logo ? { emoji: x.emoji, logo: x.logo, fondo: y.fondo } : y])) } : {}) });
  const subir = async (k: string | null, x: File | undefined) => { if (!x) return; setYendo(k ?? "una"); try { const url = await subirImagen(eid, await fotoCuadrada(x)), u = ult.current; u.on(k ? { ...u.f, coach: { ...u.f.coach, [k]: { url } } } : { ...u.f, una: { url } }); } catch (e) { aviso((e as Error).message); } setYendo(null); };
  const boton = (k: string | null, t: string) => <label className="btn mini">{yendo === (k ?? "una") ? "Subiendo…" : t}<input type="file" accept="image/*" hidden disabled={!!yendo} onChange={(e) => { void subir(k, e.target.files?.[0]); e.target.value = ""; }} /></label>;
  const modo = (m: "no" | "una" | "coach") => on({ ...f, modo: m, una: una ?? { emoji: EMOJIS[0], fondo: FONDOS[0] }, ...(m === "coach" && !Object.keys(f.coach ?? {}).length && (una?.emoji || una?.logo || !una) ? { coach: Object.fromEntries(li.equipo.map((e, i) => [e.id, { ...(una?.logo ? { logo: una.logo } : { emoji: una?.emoji ?? EMOJIS[0] }), fondo: FONDOS[(i + 1) % FONDOS.length] }])) } : {}) });
  return <div className="cl-ancho ob-fotos"><span className="cl-lbl">Foto del grupo</span><div className="cl-pagos" role="radiogroup" aria-label="Foto del grupo">{([["no", "Sin foto"], ["una", "La misma para todos"], ["coach", "Distinta según el coach"]] as const).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={f.modo === k} onClick={() => modo(k)}>{t}</button>)}</div>
    {f.modo !== "no" && <><div className="ob-fotofila"><Redonda f={una} /><div>
        <div className="ob-emojis">{EMOJIS.map((e) => <button key={e} type="button" aria-label={`Emoji ${e}`} aria-pressed={una?.emoji === e} onClick={() => ponUna({ emoji: e, fondo: una?.fondo ?? FONDOS[0] })}>{e}</button>)}<input value={una?.emoji && !EMOJIS.includes(una.emoji) ? una.emoji : ""} placeholder="Otro" aria-label="Otro emoji" onChange={(e) => { const s = [...new Intl.Segmenter("es", { granularity: "grapheme" }).segment(e.target.value.trim())].at(-1)?.segment; if (s) ponUna({ emoji: s, fondo: una?.fondo ?? FONDOS[0] }); }} /><button type="button" className="btn mini" aria-pressed={!!una?.logo} onClick={() => ponUna({ logo: una?.logo ?? LOGO, fondo: una?.fondo ?? "#ffffff" })}>Logo</button>{boton(null, "Subir imagen")}</div>
        {(una?.emoji || una?.logo) && <Fondos v={una.fondo} de="general" on={(fondo) => ponUna({ emoji: una.emoji, logo: una.logo, fondo })} />}{una?.logo && <label className="fc-link">Usar otro logo (PNG sin fondo)<input type="file" accept="image/png,image/webp,image/svg+xml" hidden onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) void subirImagen(eid, x).then((logo) => { const u = ult.current; u.on({ ...u.f, una: { logo, fondo: u.f.una?.fondo } }); }, (y) => aviso((y as Error).message)); }} /></label>}{f.modo === "coach" && <small className="pr-nota">Esta es la de los coaches que no tengan la suya.</small>}</div></div>
      {f.modo === "coach" && <ul className="ob-coaches">{li.equipo.map((e) => { const x = f.coach?.[e.id], pon = (y: FotoGrupo | null) => { const c = { ...f.coach }; if (y) c[e.id] = y; else delete c[e.id]; on({ ...f, coach: c }); }, base = x?.emoji || x?.logo ? { emoji: x.emoji, logo: x.logo } : una?.logo ? { logo: una.logo } : { emoji: una?.emoji ?? EMOJIS[0] }; return <li key={e.id}><Redonda f={x ?? una} /><div><b>{e.nombre}</b>{!x && <small> · la general</small>}<Fondos v={x?.emoji || x?.logo ? x.fondo : undefined} de={`de ${e.nombre}`} on={(fondo) => pon({ ...base, fondo })} /></div><span className="pr-acc">{boton(e.id, "Imagen")}{x && <button type="button" className="btn mini ghost" aria-label={`Quitar la foto de ${e.nombre}`} onClick={() => pon(null)}>✕</button>}</span></li>; })}</ul>}
      <p className="pr-nota">Se pone al crear el grupo. Si se sigue con el de la prellamada, se queda la que tuviera.</p></>}</div>;
}

function EdGrupo({ v: g, on, li, numeros, eid }: Edita<CfgGrupo> & { li: Listas; numeros: Numeros; eid: string }) {
  const marca = (k: string, si: boolean) => on({ miembros: ROLES.map((r) => r.k).filter((r) => (r === k ? si : g.miembros.includes(r))), admins: si ? g.admins : g.admins.filter((a) => a !== k) });
  const admin = (k: string, si: boolean) => on({ admins: [...g.admins.filter((a) => a !== k), ...(si ? [k] : [])] });
  return <><div className="cl-campos">
        <Desde t="Quién lo crea" v={g.desde} on={(desde) => on({ desde })} numeros={numeros} />
        <label>Nombre del grupo<input value={g.nombre} onChange={(e) => on({ nombre: e.target.value })} /></label>
        <label className="cl-check cl-ancho"><input type="checkbox" checked={g.aprovechar} onChange={(e) => on({ aprovechar: e.target.checked })} /> Si en la prellamada ya se creó un grupo con esa persona, seguir con ese y añadir a quien falte</label>
        <EdFoto v={g.foto} on={(foto) => on({ foto })} li={li} eid={eid} />
      </div>
      <table className="pr-tabla ob-quien"><thead><tr><th>Quién está en el grupo</th><th>Dentro</th><th>Administrador</th><th /></tr></thead><tbody>
        {ROLES.map((r) => <tr key={r.k}><td>{r.t}</td><td><input type="checkbox" aria-label={`${r.t}: dentro`} checked={g.miembros.includes(r.k)} disabled={r.k === "cliente"} onChange={(e) => marca(r.k, e.target.checked)} /></td><td>{r.k !== "cliente" && <input type="checkbox" aria-label={`${r.t}: administrador`} checked={g.admins.includes(r.k)} disabled={!g.miembros.includes(r.k)} onChange={(e) => admin(r.k, e.target.checked)} />}</td><td /></tr>)}
        {g.fijos.map((f) => { const pon = (x: Partial<typeof f>) => on({ fijos: g.fijos.map((y) => (y.id === f.id ? { ...y, ...x } : y)) }), e = li.equipo.find((x) => x.id === f.equipo); return <tr key={f.id}><td><div className="ob-fijo"><input value={f.t} placeholder="Puesto: head coach…" aria-label="Puesto" onChange={(x) => pon({ t: x.target.value })} />
          <select value={f.equipo ?? ""} aria-label="Persona" onChange={(x) => pon({ equipo: x.target.value || null })}><option value="">Otro teléfono…</option>{li.equipo.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
          {!f.equipo ? <input type="tel" value={f.tel ?? ""} placeholder="Su teléfono" aria-label="Teléfono" onChange={(x) => pon({ tel: x.target.value })} /> : e && !e.telefono && <small className="rojo">Sin teléfono en el equipo</small>}</div></td><td>✓</td>
          <td><input type="checkbox" aria-label={`${f.t}: administrador`} checked={g.admins.includes(f.id)} onChange={(x) => admin(f.id, x.target.checked)} /></td><td><button type="button" className="btn mini ghost" aria-label={`Quitar ${f.t}`} onClick={() => on({ fijos: g.fijos.filter((y) => y.id !== f.id), admins: g.admins.filter((a) => a !== f.id) })}>✕</button></td></tr>; })}
      </tbody></table>
      <button type="button" className="fc-link" onClick={() => on({ fijos: [...g.fijos, { id: nid(), t: g.fijos.length ? "" : "Head coach", equipo: null }] })}>＋ Añadir a otra persona fija</button>
      <p className="pr-nota">Quien lo crea siempre es administrador. Si un mensaje al grupo sale desde otro número, ese también entra.</p>
      <div className="cl-campos">
        <details className="cl-ancho ob-mas"><summary>Si WhatsApp no deja añadirle</summary><p className="pr-nota">Le llega este mensaje por privado con el enlace para entrar. En el grupo no se escribe nada hasta que entre.</p><ConVariables t="Mensaje por privado" v={g.invitacion} on={(x) => on({ invitacion: x })} extra={[{ k: "enlace_grupo", t: "Enlace del grupo" }]} /></details>
        <details className="cl-ancho ob-mas"><summary>Descripción del grupo</summary><label><textarea rows={2} aria-label="Descripción del grupo" value={g.descripcion ?? ""} onChange={(e) => on({ descripcion: e.target.value })} /></label></details></div></>;
}

/** Elegir y subir un archivo. Lo que tarda en subir no pisa lo que se cambie mientras. */
function Subir({ t, acepta, solo, eid, on }: { t: string; acepta: string; solo?: Media["tipo"]; eid: string; on: (m: Media) => void }) {
  const { aviso } = useMarketing(), [yendo, setYendo] = useState(false), ult = useRef(on); useEffect(() => { ult.current = on; });
  const ir = async (f?: File) => { if (!f) return; setYendo(true); try { ult.current(await subirMedia(eid, f, solo)); } catch (e) { aviso((e as Error).message); } setYendo(false); };
  return <label className="btn mini" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void ir(e.dataTransfer.files[0]); }}>{yendo ? "Subiendo…" : t}<input type="file" accept={acepta} hidden disabled={yendo} onChange={(e) => { void ir(e.target.files?.[0]); e.target.value = ""; }} /></label>;
}
/** Vídeo subido aquí o con su enlace. */
function EdVideo({ v, on, eid, t = "Vídeo" }: { v?: string; on: (url: string) => void; eid: string; t?: string }) {
  const x = video(v), subido = !!v?.includes("/mkt-portadas/");
  return <div className="cl-ancho ob-edv"><span className="cl-lbl">{t}</span>{subido && <video src={v + "#t=0.1"} controls preload="metadata" playsInline />}
    <div className="ob-pieza">{!subido && <input type="url" value={v ?? ""} aria-label={`${t}: enlace`} placeholder="Pega un enlace de YouTube, Vimeo o Drive" onChange={(e) => on(e.target.value.trim())} />}<Subir t={subido ? "Cambiar vídeo" : "Subir vídeo"} acepta="video/*" solo="video" eid={eid} on={(m) => on(m.url)} />{subido && <button type="button" className="btn mini ghost" onClick={() => on("")}>Quitar</button>}</div>
    {!!v && !x && <small className="pr-nota">Este enlace se abre en otra pestaña.</small>}{/\.mov$/i.test(v ?? "") && <small className="pr-nota">Es un .mov: algunos Android no lo abren. Mejor en MP4.</small>}</div>;
}
/** Los ejercicios del test, con su vídeo: subido, con enlace o de la librería de Clientes. */
function EdEjercicios({ v: ks, on, eid }: { v: Pieza[]; on: (x: Pieza[]) => void; eid: string }) {
  const { aviso } = useMarketing(), [busca, setBusca] = useState<string | null>(null), [hay, setHay] = useState<{ id: string; nombre: string; video: string }[]>([]);
  useEffect(() => { if (busca === null) return; const i = setTimeout(() => { buscarEjercicios(eid, busca).then(setHay, (e) => aviso((e as Error).message)); }, 250); return () => clearTimeout(i); }, [busca, eid, aviso]);
  // Los de ejemplo sin tocar se van rellenando antes de añadir otro.
  const meter = (x: { nombre: string; video: string }) => { const i = ks.findIndex((k) => !k.url && /^(Ejercicio \d+)?$/.test(k.t.trim())), n = { t: x.nombre, url: x.video }; on(i >= 0 ? ks.map((k, j) => (j === i ? { ...k, ...n } : k)) : [...ks, { id: nid(), video: true, ...n }]); };
  return <div className="cl-ancho ob-ejs"><span className="cl-lbl">Ejercicios, en orden</span>{ks.map((k, i) => { const pon = (x: Partial<Pieza>) => on(ks.map((y) => (y.id === k.id ? { ...y, ...x } : y))); return <fieldset key={k.id}><legend className="sr">{k.t || `Ejercicio ${i + 1}`}</legend>
      <div className="ob-pieza"><b className="og-num">{i + 1}</b><input value={k.t} aria-label={`Ejercicio ${i + 1}: nombre`} placeholder="Sentadilla, plancha…" onChange={(e) => pon({ t: e.target.value })} /><label className="cl-check"><input type="checkbox" checked={!!k.opcional} onChange={(e) => pon({ opcional: e.target.checked })} /> Opcional</label><Orden i={i} n={ks.length} mueve={(a) => on(mover(ks, i, a))} quita={() => on(ks.filter((y) => y.id !== k.id))} /></div>
      <EdVideo t="Vídeo de cómo se hace" v={k.url} on={(url) => pon({ url })} eid={eid} /><div className="ob-pieza"><input value={k.texto ?? ""} aria-label={`Ejercicio ${i + 1}: en qué fijarse`} placeholder="En qué se tiene que fijar (opcional)" onChange={(e) => pon({ texto: e.target.value })} /></div></fieldset>; })}
    <div className="pr-acc"><button type="button" className="btn mini" onClick={() => on([...ks, { id: nid(), t: "", video: true }])}>＋ Ejercicio</button><button type="button" className="btn mini" aria-expanded={busca !== null} onClick={() => setBusca(busca === null ? "" : null)}>＋ De tu librería de ejercicios</button></div>
    {busca !== null && <div className="ob-libreria"><input type="search" value={busca} autoFocus placeholder="Busca un ejercicio" aria-label="Buscar en la librería" onChange={(e) => setBusca(e.target.value)} />{hay.map((x) => <button key={x.id} type="button" className="fc-link" onClick={() => meter(x)}>＋ {x.nombre}</button>)}{!hay.length && <small className="pr-nota">No hay ninguno con ese nombre y vídeo.</small>}</div>}</div>;
}
const POSES: { k: Pose | "" | "video"; t: string }[] = [{ k: "", t: "Archivo cualquiera" }, { k: "video", t: "Vídeo (se puede grabar aquí)" }, { k: "frente", t: "Foto de frente (a su progreso)" }, { k: "perfil", t: "Foto de perfil (a su progreso)" }, { k: "espalda", t: "Foto de espaldas (a su progreso)" }];
function EdPaso({ v: p, on, li, gs, eid, pideIA }: Edita<Paso> & { li: Listas; gs: Guia[]; eid: string; pideIA: (t: string) => void }) {
  const pz = p.piezas ?? [];
  return <div className="cl-campos">
    <label className="cl-ancho">Título<input value={p.titulo} onChange={(e) => on({ titulo: e.target.value })} /></label>
    <label className="cl-ancho">Texto<textarea rows={p.tipo === "texto" || p.tipo === "confirmar" ? 4 : 2} value={p.texto ?? ""} onChange={(e) => on({ texto: e.target.value })} placeholder={p.tipo === "texto" ? "Lo que tiene que leer o hacer" : "Opcional"} /></label>
    {p.tipo === "formulario" && <label className="cl-ancho">Formulario<select value={p.formulario ?? ""} onChange={(e) => on({ formulario: e.target.value || null })}><option value="">— Elige —</option>{li.formularios.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}</select>
      <small className="pr-nota">Salen los que están publicados. <Link href="/formularios" target="_blank">Crear uno</Link></small></label>}
    {p.tipo === "evaluacion" && <p className="cl-ancho pr-nota">Las mismas preguntas del alta en la app. Van a su ficha de Clientes, en Nutrición; el closer no las ve.</p>}
    {p.tipo === "contrato" && <p className="cl-ancho pr-nota">Usa el contrato vinculado al producto. Se prepara solo al cerrar la venta.</p>}
    {p.tipo === "archivos" && <div className="cl-ancho"><span className="cl-lbl">Qué tiene que subir</span>{pz.map((k, i) => { const pon = (x: Partial<typeof k>) => on({ piezas: pz.map((y, j) => (j === i ? { ...y, ...x } : y)) }); return <div key={k.id} className="ob-pieza"><input value={k.t} aria-label="Qué subir" placeholder="Analítica, informe…" onChange={(e) => pon({ t: e.target.value })} />
      <select value={k.video ? "video" : k.pose ?? ""} aria-label="Tipo" onChange={(e) => pon(e.target.value === "video" ? { video: true, pose: null } : { video: undefined, pose: (e.target.value || null) as Pose | null })}>{POSES.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select><label className="cl-check"><input type="checkbox" checked={!!k.opcional} onChange={(e) => pon({ opcional: e.target.checked })} /> Opcional</label><button type="button" className="btn mini ghost" aria-label="Quitar" onClick={() => on({ piezas: pz.filter((_, j) => j !== i) })}>✕</button>{k.video && <EdVideo t="Vídeo de ejemplo (opcional)" v={k.url} on={(url) => pon({ url })} eid={eid} />}</div>; })}
      <button type="button" className="fc-link" onClick={() => on({ piezas: [...pz, { id: nid(), t: "" }] })}>＋ Otro archivo o foto</button></div>}
    {p.tipo === "ejercicios" && <EdEjercicios v={pz} on={(piezas) => on({ piezas })} eid={eid} />}
    {p.tipo === "intermedio" && <><div className="cl-ancho"><span className="cl-lbl">Imagen (opcional)</span><div className="ob-pieza">{p.imagen?.dibujo ? <span className="og-mini"><Dibujo k={p.imagen.dibujo} /></span> : p.imagen?.url ? <span className="og-mini">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={p.imagen.url} alt="" /></span> : null}
        <select aria-label="Dibujo" value={p.imagen?.dibujo ?? ""} onChange={(e) => on({ imagen: e.target.value ? { dibujo: e.target.value } : null })}><option value="">Sin dibujo</option>{DIBUJOS.map((d) => <option key={d.k} value={d.k}>{d.t}</option>)}</select><Subir t="Subir imagen" acepta="image/*" solo="imagen" eid={eid} on={(m) => on({ imagen: { url: m.url } })} />{p.imagen?.url && <button type="button" className="btn mini ghost" onClick={() => on({ imagen: null })}>Quitar</button>}</div></div>
      <EdVideo t="Vídeo (opcional)" v={p.url} on={(url) => on({ url })} eid={eid} /><label>Texto del botón<input value={p.boton ?? ""} placeholder="Vamos" onChange={(e) => on({ boton: e.target.value })} /></label></>}
    {p.tipo === "video" && <><EdVideo v={p.url} on={(url) => on({ url })} eid={eid} />
      {video(p.url)?.tipo === "youtube" || video(p.url)?.tipo === "archivo" ? <label className="cl-check cl-ancho"><input type="checkbox" checked={!!p.entero} onChange={(e) => on({ entero: e.target.checked })} /> Tiene que verlo hasta el final para seguir</label> : p.url ? <p className="cl-ancho pr-nota">{video(p.url) ? "Con este tipo de vídeo no se puede saber si lo ha visto entero: marca él que lo ha visto." : "Este enlace se abre en otra pestaña."}</p> : null}</>}
    {p.tipo === "guia" && <label className="cl-ancho">Explicación<select value={p.guia ?? ""} onChange={(e) => on({ guia: e.target.value || null })}><option value="">— Elige —</option>{gs.map((g) => <option key={g.id} value={g.id}>{g.nombre}{g.pantallas.length ? "" : " (vacía)"}</option>)}</select><small className="pr-nota">Se hacen en <Link href="/productos/onboarding/guias" target="_blank">Explicaciones gráficas</Link>.</small><button type="button" className="fc-link ob-izq" onClick={(e) => { e.preventDefault(); pideIA(`Crea una explicación gráfica para el paso «${p.titulo}» y ponla en ese paso. Antes pregúntame lo que necesites saber.`); }}>✨ Crearla con la IA</button></label>}
    {p.tipo === "cita" && <label className="cl-ancho">Calendario<select value={p.agenda ?? ""} onChange={(e) => on({ agenda: e.target.value || null })}><option value="">— Elige —</option>{li.agendas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select><small className="pr-nota">Se abre con sus datos ya puestos y se marca solo al reservar.</small></label>}
    {p.tipo === "grupo" && <p className="cl-ancho pr-nota">Le sale el botón para entrar. Se marca solo cuando está dentro; si se empieza sin grupo, este paso se da por hecho.</p>}
    {p.tipo === "app" && <p className="cl-ancho pr-nota">Usa los enlaces de iPhone y Android que pongas arriba, en «Bienvenida y app».</p>}
    {p.tipo === "enlace" && <><label className="cl-ancho">Dirección<input type="url" value={p.url ?? ""} placeholder="https://…" onChange={(e) => on({ url: e.target.value.trim() })} /></label><label>Texto del botón<input value={p.boton ?? ""} placeholder="Abrir" onChange={(e) => on({ boton: e.target.value })} /></label></>}
    {p.tipo === "confirmar" && <label className="cl-ancho">Texto de la casilla<input value={p.boton ?? ""} placeholder="Lo he leído y estoy de acuerdo" onChange={(e) => on({ boton: e.target.value })} /></label>}
    <label className="cl-check cl-ancho"><input type="checkbox" checked={!!p.opcional} onChange={(e) => on({ opcional: e.target.checked })} /> Opcional: puede acabar sin hacerlo</label>
    <label className="cl-check cl-ancho"><input type="checkbox" checked={!!p.oculto} onChange={(e) => on({ oculto: e.target.checked })} /> Oculto por ahora: lo dejas preparado y el cliente no lo ve</label>
  </div>;
}

function EdAccion({ v: a, on, c, li, numeros, eid }: Edita<Accion> & { c: Contenido; li: Listas; numeros: Numeros; eid: string }) {
  const pon = (x: object) => on(x as Partial<Accion>);
  const fuentes = c.pasos.flatMap((p) => (p.tipo === "evaluacion" ? [{ p, qs: EV }] : p.tipo === "formulario" ? [{ p, qs: li.formularios.find((f) => f.id === p.formulario)?.preguntas ?? [] }] : [])).filter((f) => f.qs.length);
  const f = fuentes.find((x) => x.p.id === a.si?.paso), q = f?.qs.find((x) => x.id === a.si?.pregunta);
  const envia = a.tipo === "mensaje" || a.tipo === "email", alCliente = envia && (a.a === "cliente" || a.a === "grupo"), quien = envia && a.a === "equipo" ? li.equipo.find((x) => x.id === a.equipo) : undefined;
  const persona = envia && (a.a === "equipo" ? <label>Persona<select value={a.equipo ?? ""} onChange={(e) => pon({ equipo: e.target.value || null })}><option value="">— Elige —</option>{li.equipo.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>{quien && !(a.tipo === "email" ? quien.email : quien.telefono) && <small className="rojo">{a.tipo === "email" ? "Sin email en el equipo" : "Sin teléfono en el equipo"}</small>}</label>
    : a.a === "otro" ? a.tipo === "email" ? <label>Email<input type="email" value={a.email ?? ""} onChange={(e) => pon({ email: e.target.value })} /></label> : <label>Teléfono<input type="tel" value={a.tel ?? ""} onChange={(e) => pon({ tel: e.target.value })} /></label> : null);
  const respuestas = envia && !alCliente && !!c.pasos.some((p) => p.tipo === "evaluacion" || p.tipo === "formulario") && <label className="cl-check cl-ancho"><input type="checkbox" checked={!!a.respuestas} onChange={(e) => pon({ respuestas: e.target.checked })} /> Añadir lo que ha respondido{a.a === "closer" && " (sin la evaluación inicial, que es de salud)"}</label>;
  return <div className="cl-campos">
    {a.tipo === "menu" && <><label>Con qué<select value={a.plantilla ?? ""} onChange={(e) => pon({ plantilla: e.target.value || null })}><option value="">Generado desde cero</option>{li.menus.map((m) => <option key={m.id} value={m.id}>Plantilla: {m.nombre}</option>)}</select></label>
      <label>Cómo sale<select value={a.publicar ? "1" : ""} onChange={(e) => pon({ publicar: !!e.target.value })}><option value="">En borrador: el coach lo revisa y lo publica</option><option value="1">Publicado directamente</option></select></label></>}
    {a.tipo === "programa" && <><label>Programa<select value={a.programa ?? ""} onChange={(e) => pon({ programa: e.target.value || null })}><option value="">— Elige —</option>{li.programas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></label><label>Empieza<select value={a.empieza} onChange={(e) => pon({ empieza: e.target.value })}>{EMPIEZA.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select></label></>}
    {a.tipo === "seguimiento" && <label>Llamadas<select value={a.cada} onChange={(e) => pon({ cada: Number(e.target.value) })}>{[4, 5, 6].map((n) => <option key={n} value={n}>Cada {n} semanas</option>)}</select></label>}
    {a.tipo === "grupo" && <div className="cl-ancho"><EdGrupo v={a} on={pon} li={li} numeros={numeros} eid={eid} /></div>}
    {a.tipo === "mensaje" && <><label>A quién<select value={a.a} onChange={(e) => pon({ a: e.target.value })}>{(grupoDe(c) || a.a === "grupo") && <option value="grupo">Al grupo del cliente</option>}<option value="cliente">Al cliente, por privado</option><option value="coach">A su coach</option><option value="closer">Al closer de la venta</option><option value="equipo">A alguien del equipo</option><option value="otro">A otro teléfono</option></select></label>{persona}
      <Desde t="Desde qué número" v={a.desde} on={(desde) => pon({ desde })} numeros={numeros} de={grupoDe(c) ? "El que lleva el grupo" : undefined} />
      <ConVariables t="Mensaje" v={a.texto} on={(x) => pon({ texto: x })} extra={alCliente ? grupoDe(c) ? [{ k: "enlace_grupo", t: "Enlace del grupo" }] : [] : VAR_EQUIPO} /><div className="cl-ancho"><span className="cl-lbl">Archivo (opcional)</span>{a.media ? <div className="ob-pieza"><i aria-hidden="true">{MEDIAS.find((m) => m.k === a.media!.tipo)?.i}</i>{a.media.url ? <a href={a.media.url} target="_blank" rel="noreferrer">{a.media.nombre || "Ver el archivo"}</a> : <span className="rojo">Falta subir {MEDIAS.find((m) => m.k === a.media!.tipo)?.un}</span>}<Subir t={a.media.url ? "Cambiar" : "Subir"} acepta="video/*,image/*,audio/*,application/pdf" eid={eid} on={(media) => pon({ media })} /><button type="button" className="btn mini ghost" onClick={() => pon({ media: null })}>Quitar</button></div>
        : <div className="ob-pieza"><Subir t="＋ Vídeo, foto, audio o PDF" acepta="video/*,image/*,audio/*,application/pdf" eid={eid} on={(media) => pon({ media })} /></div>}<small className="pr-nota">{a.media?.tipo === "audio" ? "Llega como una nota de voz." : "Hasta 50 MB. Los vídeos, mejor en MP4: así se ven en todos los móviles."}</small></div>
      {a.a === "grupo" && <p className="cl-ancho pr-nota">Si el cliente aún no ha entrado, espera a que entre. Si se empieza sin grupo, le llega por privado.</p>}{respuestas}</>}
    {a.tipo === "email" && <><label>A quién<select value={a.a} onChange={(e) => pon({ a: e.target.value })}><option value="cliente">Al cliente</option><option value="coach">A su coach</option><option value="closer">Al closer de la venta</option><option value="equipo">A alguien del equipo</option><option value="otro">A otro email</option></select></label>{persona}
      <label className="cl-ancho">Asunto<input value={a.asunto} onChange={(e) => pon({ asunto: e.target.value })} /></label><ConVariables t="Texto" v={a.texto} on={(x) => pon({ texto: x })} /><p className="cl-ancho pr-nota">{alCliente ? "Lleva un botón a sus pasos." : "Lleva un botón para verlo en la app."}</p>{respuestas}</>}
    {a.tipo === "esperar" && <div className="cl-ancho ob-pieza"><input type="number" min={1} max={365} aria-label="Cuánto" value={a.n || ""} onChange={(e) => pon({ n: Math.min(365, Math.max(0, Math.round(Number(e.target.value)))) })} /><select aria-label="Unidad" value={a.u} onChange={(e) => pon({ u: e.target.value })}><option value="minutos">minutos</option><option value="horas">horas</option><option value="dias">días</option></select><small className="pr-nota">Después sigue con lo de abajo (se mira cada 5 minutos). Tras horas o días, solo entre las 9 y las 21 h.</small></div>}
    {a.tipo === "etiqueta" && <label className="cl-ancho">Etiqueta<input value={a.valor} maxLength={60} placeholder="Onboarding hecho" onChange={(e) => pon({ valor: e.target.value })} /></label>}
    {a.tipo === "webhook" && <label className="cl-ancho">Dirección (webhook)<input type="url" value={a.url} placeholder="https://…" onChange={(e) => pon({ url: e.target.value.trim() })} /><small className="pr-nota">Recibe su nombre, email, teléfono, programa, coach y por dónde va. Nunca sus respuestas ni sus fotos.</small></label>}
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
    pasos: sinOcultos(c).pasos.map((p) => ({ id: p.id, tipo: p.tipo, titulo: r(p.titulo) || "Sin título", texto: r(p.texto), opcional: !!p.opcional, hecho: false, abierto: true, url: p.url, boton: r(p.boton), entero: false, pantallas: gs.find((g) => g.id === p.guia)?.pantallas, piezas: (p.piezas ?? []).map((k) => ({ id: k.id, t: k.t, opcional: !!k.opcional, foto: !!k.pose, video: p.tipo === "ejercicios" || !!k.video, url: k.url, texto: r(k.texto), archivos: [] })), imagen: p.imagen })) };
}

type Mas = { de: string } | null;
const Orden = ({ i, n, mueve, quita }: { i: number; n: number; mueve: (a: number) => void; quita: () => void }) => <span className="ob-orden"><button type="button" aria-label="Subir" disabled={!i} onClick={() => mueve(-1)}>↑</button><button type="button" aria-label="Bajar" disabled={i === n - 1} onClick={() => mueve(1)}>↓</button><button type="button" aria-label="Quitar" onClick={quita}>✕</button></span>;
/** Para meter algo entre dos que ya están. */
const Entre = ({ abierto, on, que, children }: { abierto: boolean; on: () => void; que: string; children: React.ReactNode }) => <li className="ob-entre"><button type="button" aria-expanded={abierto} aria-label={`Añadir ${que} aquí en medio`} title="Añadir aquí en medio" onClick={on}>{abierto ? "✕" : "＋"}</button>{abierto && children}</li>;
/** Una regla: cuándo, y lo que se hace, en orden. */
function EdRegla({ r, on, quita, c, li, numeros, eid, abre, setAbre, mas, setMas }: { r: Regla; on: (x: Regla) => void; quita: () => void; c: Contenido; li: Listas; numeros: Numeros; eid: string; abre: string | null; setAbre: (x: string | null) => void; mas: Mas; setMas: (x: Mas) => void }) {
  const q = r.cuando, t = CUANDO.find((x) => x.k === q.t)!, haz = (h: Accion[]) => on({ ...r, haz: h }), nombre = (k: "equipo" | "programas" | "menus", id: string) => li[k].find((x) => x.id === id)?.nombre;
  const hayGrupo = !!grupoDe(c), meter = (k: Accion["tipo"], i = r.haz.length) => { const n = accionNueva(k, hayGrupo ? "grupo" : "privado"); haz(r.haz.toSpliced(i, 0, n)); setAbre(n.id); setMas(null); };
  const elige = (i: number) => <div className="ob-elige">{TIPOS_ACCION.filter((y) => y.k !== "grupo" || !hayGrupo).map((y) => <button key={y.k} type="button" onClick={() => meter(y.k, i)}><i aria-hidden="true">{y.i}</i><span><b>{y.t}</b><small>{y.d}</small></span></button>)}</div>;
  return <div className="ob-regla"><header><i aria-hidden="true">{t.i}</i><b>{t.t}</b>
      {q.t === "paso" && <select aria-label="Qué paso" value={q.paso} onChange={(e) => on({ ...r, cuando: { t: "paso", paso: e.target.value } })}><option value="">— Elige el paso —</option>{c.pasos.map((p) => <option key={p.id} value={p.id}>{p.titulo || "Sin título"}</option>)}</select>}
      {q.t === "parado" && <span className="ob-parado">lleva <input type="number" min={1} max={60} aria-label="Días sin avanzar" value={q.dias || ""} onChange={(e) => on({ ...r, cuando: { ...q, dias: Math.min(60, Math.max(0, Math.round(Number(e.target.value)))) } })} /> {q.dias === 1 ? "día" : "días"} sin avanzar, hasta <input type="number" min={1} max={10} aria-label="Cuántas veces como mucho" value={q.veces || ""} onChange={(e) => on({ ...r, cuando: { ...q, veces: Math.min(10, Math.max(0, Math.round(Number(e.target.value)))) } })} /> {q.veces === 1 ? "vez" : "veces"}</span>}
      <button type="button" className="btn mini ghost" aria-label={`Quitar «${t.t}»`} onClick={() => { if (!r.haz.length || window.confirm(`¿Quitar «${t.t}» y todo lo que hace?`)) quita(); }}>✕</button></header>
    <ol className="ob-lista">{r.haz.map((a, i) => { const x = TIPOS_ACCION.find((y) => y.k === a.tipo)!, si = abre === a.id, texto = a.tipo === "mensaje" || (a.tipo === "email" && !a.asunto) ? a.texto : a.tipo === "email" ? a.asunto : a.tipo === "grupo" ? a.nombre : ""; return <Fragment key={a.id}>{i > 0 && <Entre abierto={mas?.de === `${r.id}:${i}`} on={() => setMas(mas?.de === `${r.id}:${i}` ? null : { de: `${r.id}:${i}` })} que="algo">{elige(i)}</Entre>}<li className={a.tipo === "esperar" ? "espera" : ""}><div className="ob-fila"><button type="button" aria-expanded={si} onClick={() => setAbre(si ? null : a.id)}><i aria-hidden="true">{x.i}</i><span><b>{resumenAccion(a, nombre)}</b>{(texto || a.si) && <small className="ob-corta">{a.si && "Con condición · "}{rellenar(texto, EJEMPLO).replace(/\s+/g, " ")}</small>}</span></button><Orden i={i} n={r.haz.length} mueve={(d) => haz(mover(r.haz, i, d))} quita={() => haz(r.haz.filter((y) => y.id !== a.id))} /></div>{si && <EdAccion v={a} on={(y) => haz(r.haz.map((z) => (z.id === a.id ? ({ ...z, ...y } as Accion) : z)))} c={c} li={li} numeros={numeros} eid={eid} />}</li></Fragment>; })}</ol>
    {mas?.de === r.id ? elige(r.haz.length) : <button type="button" className="fc-link ob-izq" onClick={() => setMas({ de: r.id })}>＋ Añadir qué se hace</button>}</div>;
}

export function VistaEditor({ id }: { id: string }) {
  const { eid, productos } = useProductos(), { aviso } = useMarketing(), edita = useEdita(), numeros = useNumerosWa(eid), { registrar, abrir } = useAsistente();
  const [p, setP] = useState<Plantilla | null | undefined>(undefined), [todas, setTodas] = useState<Plantilla[]>([]), [gs, setGs] = useState<Guia[]>([]), [li, setLi] = useState<Listas>({ agendas: [], formularios: [], programas: [], menus: [], equipo: [] });
  const [guardada, setGuardada] = useState(""), [abre, setAbre] = useState<string | null>(null), [mas, setMas] = useState<Mas>(null), [ver, setVer] = useState(false), [yendo, setYendo] = useState(false);
  const clave = (x: Plantilla) => JSON.stringify([x.nombre, x.productos, x.contenido, x.activa]);
  useEffect(() => { Promise.all([leerPlantillas(eid), leerGuias(eid), leerListas(eid)]).then(([ps, g, l]) => { const x = ps.find((y) => y.id === id) ?? null; setTodas(ps); setGs(g); setLi(l); if (x) setGuardada(clave(x)); setP(x); }, (e) => { aviso("No se pudo cargar: " + (e as Error).message); setP(null); }); }, [eid, id, aviso]);
  const cambiada = !!p && clave(p) !== guardada;
  useEffect(() => { if (!cambiada) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", f); return () => window.removeEventListener("beforeunload", f); }, [cambiada]);
  const falta = useMemo(() => (p ? revisar(p.contenido, { formularios: li.formularios.map((f) => f.id), guias: gs.filter((g) => g.pantallas.length).map((g) => g.id), agendas: li.agendas.map((a) => a.id), numeros: numeros.length || undefined }) : []), [p, li, gs, numeros]);
  // El asistente de IA puede cambiar todo lo que hay aquí. Nunca guarda ni activa: eso lo hace la persona.
  const pRef = useRef(p); useEffect(() => { pRef.current = p; });
  useEffect(() => { registrar(p && edita ? pantallaOnboarding({ eid, p: () => pRef.current ?? p, poner: setP, gs, li, numeros, aviso, recargarGuias: () => leerGuias(eid).then((g) => { setGs(g); return g; }) }) : null); });
  useEffect(() => () => registrar(null), [registrar]);
  if (!edita) return <><SubMenu /><div className="empty">Los onboardings los cambia quien lleva los productos.</div></>;
  const atras = <Link href="/productos/onboarding" className="pr-volver" onClick={(e) => { if (cambiada && !window.confirm("Hay cambios sin guardar. ¿Salir sin guardarlos?")) e.preventDefault(); }}>‹ Onboardings</Link>;
  if (p === undefined) return <>{atras}<div className="empty">Cargando…</div></>;
  if (!p) return <>{atras}<div className="empty">Ese onboarding ya no existe.</div></>;
  const c = p.contenido, pon = (x: Partial<Contenido>) => setP({ ...p, contenido: { ...c, ...x } });
  const paso = (i: number, x: Partial<Paso>) => pon({ pasos: c.pasos.map((y, j) => (j === i ? { ...y, ...x } : y)) });
  const guardar = async (activa = p.activa) => {
    if (!p.nombre.trim()) return aviso("Ponle nombre.");
    if (activa && falta.length) return aviso("Antes de activarlo: " + falta[0]);
    const n = { ...p, nombre: p.nombre.trim(), activa }; setYendo(true);
    try { n.contenido = await conFotos(eid, n.contenido); await guardarPlantilla({ id: p.id, empresa_id: eid, nombre: n.nombre, productos: n.productos, contenido: n.contenido, activa }); setP(n); setGuardada(clave(n)); aviso(activa === p.activa ? "Guardado. Los clientes que ya lo han empezado siguen igual." : activa ? "Activo: sale al cerrar la venta de sus productos." : "Desactivado: ya no sale solo."); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
    setYendo(false);
  };
  const meter = (k: TipoPaso, i = c.pasos.length) => { const t = TIPOS_PASO.find((x) => x.k === k)!, n: Paso = { id: nid(), tipo: k, titulo: t.titulo, ...(k === "archivos" ? { piezas: [{ id: nid(), t: "" }] } : k === "ejercicios" ? { piezas: [{ id: nid(), t: "", video: true }] } : {}) }; pon({ pasos: c.pasos.toSpliced(i, 0, n) }); setAbre(n.id); setMas(null); };
  const eligePaso = (i: number) => <div className="ob-elige">{TIPOS_PASO.map((t) => <button key={t.k} type="button" onClick={() => meter(t.k, i)}><i aria-hidden="true">{t.i}</i><span><b>{t.t}</b><small>{t.d}</small></span></button>)}</div>;
  // Las reglas del principio van antes de los pasos y las demás, después: es el orden en que ocurren.
  const AL_PRINCIPIO: Cuando["t"][] = ["empieza", "grupo"];
  const reglas = (antes: boolean) => { const de = antes ? "antes" : "despues", mias = c.flujo.filter((r) => AL_PRINCIPIO.includes(r.cuando.t) === antes), ops = CUANDO.filter((x) => AL_PRINCIPIO.includes(x.k) === antes && ((x.k !== "grupo" || grupoDe(c)) && (x.k === "paso" || x.k === "parado" || !mias.some((r) => r.cuando.t === x.k))));
    return <>{mias.map((r) => <EdRegla key={r.id} r={r} on={(x) => pon({ flujo: c.flujo.map((y) => (y.id === r.id ? x : y)) })} quita={() => pon({ flujo: c.flujo.filter((y) => y.id !== r.id) })} c={c} li={li} numeros={numeros} eid={eid} abre={abre} setAbre={setAbre} mas={mas} setMas={setMas} />)}
      {!!ops.length && (mas?.de === de ? <div className="ob-elige">{ops.map((x) => <button key={x.k} type="button" onClick={() => { const n: Regla = { id: nid(), cuando: x.k === "paso" ? { t: "paso", paso: "" } : x.k === "parado" ? { t: "parado", dias: 2, veces: 3 } : { t: x.k }, haz: x.k === "parado" ? [{ id: nid(), tipo: "mensaje", a: grupoDe(c) ? "grupo" : "cliente", desde: "", texto: "¡Hola, {{nombre}}! ¿Cómo vas? Te quedan algunos pasos para empezar. Sigue por aquí: {{enlace}}" }] : [] }; pon({ flujo: [...c.flujo, n] }); setMas(n.haz.length ? null : { de: n.id }); }}><i aria-hidden="true">{x.i}</i><span><b>{x.t}</b><small>{x.d}</small></span></button>)}</div> : <button type="button" className="btn" onClick={() => setMas({ de })}>＋ Cuando pase otra cosa</button>)}</>; };
  return <>
    {atras}
    <div className="pr-cab ct-cab-ed"><input className="ct-nombre" value={p.nombre} onChange={(e) => setP({ ...p, nombre: e.target.value })} aria-label="Nombre del onboarding" />
      <div className="pr-acc"><button type="button" className="btn" onClick={() => abrir()} title="Puede cambiar los pasos, los mensajes y hacer las explicaciones. Tú lo revisas y guardas.">✨ IA</button><button type="button" className="btn ob-ver" aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? "Seguir editando" : "Ver como cliente"}</button><button type="button" className="btn" disabled={yendo} onClick={() => void guardar(!p.activa)}>{p.activa ? "Desactivar" : "Activar"}</button>
        <button type="button" className="btn primary" disabled={yendo || !cambiada} onClick={() => void guardar()}>{yendo ? "Guardando…" : cambiada ? "Guardar" : "Guardado"}</button></div></div>
    <div className={"ob-editor" + (ver ? " ver" : "")}>
      <div className="ob-col">
        <section className="pr-caja ob-sec"><header><h2>¿Para qué productos?</h2><span className={"pr-chip" + (p.activa ? " verde" : "")}>{p.activa ? "Activo" : "Sin activar"}</span></header><p className="pr-nota">{p.activa ? "Empieza al cerrar la venta de estos productos." : "Al activarlo, empieza al cerrar la venta de estos productos. Sin activar se puede empezar a mano."}</p>
          <div className="ob-prods">{productos.filter((x) => x.tipo !== "reserva" && (x.activo || p.productos.includes(x.id))).map((x) => { const otra = todas.find((y) => y.id !== p.id && y.activa && y.productos.includes(x.id)); return <label key={x.id} className="ct-check"><input type="checkbox" checked={p.productos.includes(x.id)} onChange={(e) => setP({ ...p, productos: [...p.productos.filter((y) => y !== x.id), ...(e.target.checked ? [x.id] : [])] })} /><span>{x.nombre}{otra && <small className="pr-nota"> · también tiene «{otra.nombre}»: al vender se elige</small>}</span></label>; })}</div>
          {!!falta.length && <details className="ob-falta"><summary>{falta.length === 1 ? "Falta 1 cosa para activarlo" : `Faltan ${falta.length} cosas para activarlo`}</summary><ul>{falta.map((x) => <li key={x}>{x}</li>)}</ul></details>}</section>
        <section className="pr-caja ob-sec"><header><h2>1. Al empezar</h2></header><p className="pr-nota">Se hace solo, de arriba abajo. Cambia el orden con las flechas.</p>{reglas(true)}{!mandaEnlace(c) && <p className="cl-aviso">Nada le manda su enlace al cliente. Añade un WhatsApp o un email con «Enlace de sus pasos», o mándaselo tú.</p>}</section>
        <section className="pr-caja ob-sec"><header><h2>2. Sus pasos, en un enlace</h2></header>
          <details className="ob-mas"><summary>Bienvenida y app</summary><div className="cl-campos">
            <label className="cl-ancho">Título<input value={c.bienvenida.titulo} onChange={(e) => pon({ bienvenida: { ...c.bienvenida, titulo: e.target.value } })} /></label><ConVariables t="Texto" v={c.bienvenida.texto} on={(x) => pon({ bienvenida: { ...c.bienvenida, texto: x } })} />
            <label className="cl-check cl-ancho"><input type="checkbox" checked={c.orden} onChange={(e) => pon({ orden: e.target.checked })} /> Tiene que hacer los pasos en orden</label>
            <p className="cl-ancho pr-nota">Cuando tengáis la app, pon aquí sus enlaces y saldrá «Descarga la app» en la página del cliente.</p><label>App para iPhone<input type="url" value={c.app.ios} placeholder="https://apps.apple.com/…" onChange={(e) => pon({ app: { ...c.app, ios: e.target.value.trim() } })} /></label><label>App para Android<input type="url" value={c.app.android} placeholder="https://play.google.com/…" onChange={(e) => pon({ app: { ...c.app, android: e.target.value.trim() } })} /></label></div></details>
          <ol className="ob-lista">{c.pasos.map((x, i) => { const t = TIPOS_PASO.find((y) => y.k === x.tipo)!, on = abre === x.id, aqui = `pasos:${i}`; return <Fragment key={x.id}>{i > 0 && <Entre abierto={mas?.de === aqui} on={() => setMas(mas?.de === aqui ? null : { de: aqui })} que="un paso">{eligePaso(i)}</Entre>}<li className={x.oculto ? "oculto" : ""}><div className="ob-fila"><button type="button" aria-expanded={on} onClick={() => setAbre(on ? null : x.id)}><i aria-hidden="true">{t.i}</i><span><b>{x.titulo || "Sin título"}</b><small>{t.t}{x.opcional && " · opcional"}{x.oculto && " · oculto por ahora"}</small></span></button><Orden i={i} n={c.pasos.length} mueve={(a) => pon({ pasos: mover(c.pasos, i, a) })} quita={() => pon({ pasos: c.pasos.filter((y) => y.id !== x.id) })} /></div>{on && <EdPaso v={x} on={(y) => paso(i, y)} li={li} gs={gs} eid={eid} pideIA={abrir} />}</li></Fragment>; })}</ol>
          {mas?.de === "pasos" ? eligePaso(c.pasos.length) : <button type="button" className="btn" onClick={() => setMas({ de: "pasos" })}>＋ Paso</button>}</section>
        <section className="pr-caja ob-sec"><header><h2>3. Después</h2></header><p className="pr-nota">Quién se entera, qué recibe el cliente y qué se prepara, cuando termina un paso, cuando acaba o si se queda parado.</p>{reglas(false)}
          <details className="ob-mas"><summary>Lo que lee el cliente al acabar</summary><div className="cl-campos"><label className="cl-ancho">Título<input value={c.fin.titulo} onChange={(e) => pon({ fin: { ...c.fin, titulo: e.target.value } })} /></label><ConVariables t="Texto" v={c.fin.texto} on={(x) => pon({ fin: { ...c.fin, texto: x } })} /></div></details></section>
      </div>
      <aside className="ob-previa" aria-label="Así lo ve el cliente"><p className="pr-nota">Así lo ve el cliente</p><div className="ob-movil"><div className="cf ob"><main><Recorrido d={previa(c, gs)} al={null} clave="previa" /></main></div></div></aside>
    </div>
  </>;
}
