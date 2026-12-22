"use client";
// Lanzamientos de un embudo: fechas y variables que usan a la vez las comunidades, los emails y los calendarios.
// Se mueven todos de una vez y el siguiente se puede crear solo, para que uno capte mientras otro da las clases.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "../../Contexto";
import {
  aIso, aMadrid, buscarDirectos, captacion, clasesNuevas, claveVar, conFechas, crearLanzamiento, cuando, esClase, estadoLanz, guardarComunes, guardarLanzamiento, leerUnidos, listo, llevaFecha, mover, rango,
  siguiente, sumarDias, textoAgente, unir, varsDe, vista, type EmbudoLanz, type EstadoLanz, type FechaLanz, type Lanzamiento, type TipoFecha, type Unidos, type Vista,
} from "../../embudos/lanzamientos";
import type { Edicion, Embudo } from "../../embudos/logica";
import "./lanzamientos.css";

const ESTADOS: Record<EstadoLanz, { t: string; c: string }> = {
  captando: { t: "🧲 Captando", c: "good" }, clases: { t: "🎓 En clases", c: "warn" }, proximo: { t: "⏳ Próximo", c: "" }, terminado: { t: "Terminado", c: "" }, sin_fechas: { t: "Sin fechas de clases", c: "" },
};
const TIPOS: { k: TipoFecha; t: string }[] = [{ k: "directo", t: "🔴 Clase en directo" }, { k: "grabado", t: "🎬 Clase grabada" }, { k: "fecha", t: "📅 Otra fecha (cierre, oferta…)" }];
const DIA = 864e5;
const urlMal = (u?: string) => !!u?.trim() && !/^https:\/\/[^\s"'<>]+$/i.test(u.trim());

export function Lanzamientos({ emb, eds, recargar }: { emb: Embudo; eds: Edicion[]; recargar: () => Promise<void> }) {
  const { editor, aviso } = useMarketing();
  const b = emb as EmbudoLanz, ls = eds as Lanzamiento[];
  const [ahora] = useState(() => Date.now());
  const [unidos, setUnidos] = useState<Unidos | null>(null);
  const [nuevo, setNuevo] = useState(false), [buscando, setBuscando] = useState(false);
  const hay = listo(b);
  const leer = useCallback(() => leerUnidos(emb.empresa_id).then(setUnidos, (e) => aviso((e as Error).message)), [emb.empresa_id, aviso]);
  useEffect(() => { if (hay) void leer(); }, [hay, leer]);
  const todo = useCallback(async () => { await Promise.all([recargar(), leer()]); }, [recargar, leer]);
  const orden = useMemo(() => ls.map((e) => ({ e, r: conFechas(e) ? rango(e) : null, st: conFechas(e) ? estadoLanz(e, ahora) : "sin_fechas" as EstadoLanz }))
    .sort((x, y) => (x.r?.desde ?? 0) - (y.r?.desde ?? 0)), [ls, ahora]);
  if (!hay) return <div className="empty">Esta parte se está preparando. Vuelve a entrar en unos minutos.</div>;

  const vivos = orden.filter((x) => x.r && x.st !== "terminado"), viejos = orden.filter((x) => !vivos.includes(x)).reverse();
  const buscar = async () => {
    setBuscando(true);
    try { const r = await buscarDirectos(emb.empresa_id); if (r.error) throw new Error(r.error); await recargar(); aviso(r.encontradas ? `Encontrados ${r.encontradas} directos en YouTube` : "Aún no hay ningún directo programado a la hora de tus clases"); }
    catch (e) { aviso("No se pudo mirar YouTube: " + (e as Error).message); }
    setBuscando(false);
  };
  return <div className="lz">
    <div className="lz-fila">
      <p style={{ flex: "1 1 320px" }}>Pon aquí las fechas y las variables de cada lanzamiento. Las usan a la vez <b>comunidades, emails y calendarios</b>.</p>
      {editor && <><button type="button" className="btn" disabled={buscando} onClick={buscar}>{buscando ? "Buscando…" : "🔎 Buscar directos en YouTube"}</button><button type="button" className="btn primary" onClick={() => setNuevo(true)}>+ Nuevo lanzamiento</button></>}
    </div>
    <Automatico key={JSON.stringify(b.lanz)} b={b} hayFechas={vivos.length > 0 || viejos.some((x) => x.r)} recargar={recargar} />
    {!vivos.length && <div className="empty">No hay ningún lanzamiento próximo con fechas.{editor ? " Crea uno: solo te pide el día y la hora de la primera clase." : ""}</div>}
    {vivos.map(({ e, st }, i) => <Tarjeta key={e.id + JSON.stringify([e.nombre, e.fechas, e.variables, e.inicio, e.fin, b.variables])} b={b} e={e} st={st} ahora={ahora} unidos={unidos} abierta={i === 0} recargar={todo} />)}
    <Comunes key={JSON.stringify(b.variables)} b={b} recargar={recargar} />
    {unidos && <UnidosEmbudo b={b} u={unidos} recargar={leer} />}
    {viejos.length > 0 && <details><summary className="lz-fila" style={{ cursor: "pointer", minHeight: 40 }}><b>Anteriores y sin fechas ({viejos.length})</b></summary>
      <div className="lz" style={{ marginTop: 10 }}>{viejos.map(({ e, st }) => <Tarjeta key={e.id + JSON.stringify([e.nombre, e.fechas, e.variables, b.variables])} b={b} e={e} st={st} ahora={ahora} unidos={unidos} abierta={false} recargar={todo} />)}</div></details>}
    {nuevo && <Nuevo b={b} cerrar={() => setNuevo(false)} recargar={todo} />}
  </div>;
}

function Dialogo({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return <dialog ref={ref} className="lz-dlg" onClose={cerrar} aria-label={titulo}><h2>{titulo}</h2>{children}</dialog>;
}

function Nuevo({ b, cerrar, recargar }: { b: EmbudoLanz; cerrar: () => void; recargar: () => Promise<void> }) {
  const { aviso } = useMarketing();
  const [at, setAt] = useState(() => sumarDias(aMadrid(new Date().toISOString()).slice(0, 10), 10) + "T19:00"), [n, setN] = useState(3), [nombre, setNombre] = useState(""), [oc, setOc] = useState(false);
  const fechas = at && n >= 1 && n <= 10 ? clasesNuevas(at, n) : [];
  const crear = async () => {
    setOc(true);
    try { await crearLanzamiento(b, { nombre: nombre.trim() || `${b.edicion_nombre} ${new Date(aIso(at)).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short" })}`, fechas, ...captacion(at) }); await recargar(); aviso("Lanzamiento creado"); cerrar(); }
    catch (e) { aviso((e as Error).message); setOc(false); }
  };
  return <Dialogo titulo="Nuevo lanzamiento" cerrar={cerrar}>
    <label>Día y hora de la primera clase (hora de España)<input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></label>
    <label>Número de clases<input className="corto" type="number" min={1} max={10} value={n} onChange={(e) => setN(Math.round(+e.target.value))} /></label>
    <label>Nombre (opcional)<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={`${b.edicion_nombre} 14 ene`} /></label>
    {fechas.length > 0 && <><p>Se crean así y luego puedes cambiarlas:</p><ul>{fechas.map((f) => <li key={f.k}><b>{f.nombre}</b> · {cuando(f.at)}</li>)}<li>Capta los 7 días anteriores, hasta que empieza la primera clase.</li></ul></>}
    <div className="lz-fila"><span className="sp" style={{ flex: 1 }} /><button type="button" className="btn ghost" onClick={cerrar}>Cancelar</button><button type="button" className="btn primary" disabled={!fechas.length || oc} onClick={crear}>Crear</button></div>
  </Dialogo>;
}

function Automatico({ b, hayFechas, recargar }: { b: EmbudoLanz; hayFechas: boolean; recargar: () => Promise<void> }) {
  const { editor, aviso } = useMarketing();
  const l = b.lanz ?? {};
  const [cada, setCada] = useState(l.cada ?? 7), [delante, setDelante] = useState(l.delante ?? 2);
  const guardar = async (auto: boolean) => {
    if (cada < 1 || cada > 60 || delante < 1 || delante > 4) { aviso("Elige entre 1 y 60 días, y de 1 a 4 preparados."); return; }
    try { await guardarComunes(b.id, { lanz: { ...l, auto, cada, delante, error: null } }); await recargar(); aviso(auto ? "Los siguientes se crearán solos" : "Ya no se crean solos"); } catch (e) { aviso((e as Error).message); }
  };
  return <div className="lz-caja">
    <label className="ch"><input type="checkbox" checked={!!l.auto} disabled={!editor || (!l.auto && !hayFechas)} onChange={(e) => void guardar(e.target.checked)} /><b>🔁 Crear solo el siguiente lanzamiento</b></label>
    <div className="lz-fila" style={{ marginTop: 8 }}>
      <label>Uno cada (días)<input className="corto" type="number" min={1} max={60} value={cada} disabled={!editor} onChange={(e) => setCada(Math.round(+e.target.value))} /></label>
      <label>Preparados por delante<input className="corto" type="number" min={1} max={4} value={delante} disabled={!editor} onChange={(e) => setDelante(Math.round(+e.target.value))} /></label>
      {l.auto && (cada !== (l.cada ?? 7) || delante !== (l.delante ?? 2)) && <button type="button" className="btn primary" onClick={() => void guardar(true)}>Guardar</button>}
    </div>
    <p>Copia el último con sus comunidades y mueve todas las fechas, también las escritas. Los directos nuevos hay que crearlos en StreamYard.</p>
    {l.error && <div className="lz-aviso">⚠️ El último intento falló: {l.error}</div>}
  </div>;
}

function Tarjeta({ b, e, st, ahora, unidos, abierta, recargar }: { b: EmbudoLanz; e: Lanzamiento; st: EstadoLanz; ahora: number; unidos: Unidos | null; abierta: boolean; recargar: () => Promise<void> }) {
  const { editor, aviso } = useMarketing();
  const [ver, setVer] = useState(abierta), [editar, setEditar] = useState(false), [dlg, setDlg] = useState<"mover" | "siguiente" | null>(null);
  const [vars, setVars] = useState<Record<string, string> | null>(null);
  const con = conFechas(e);
  useEffect(() => { if (!ver || !con) return; let vivo = true; varsDe(e.id).then((x) => { if (vivo) setVars(x); }, () => undefined); return () => { vivo = false; }; }, [ver, con, e.id]);
  const copiar = (t: string, q: string) => navigator.clipboard.writeText(t).then(() => aviso(q + " copiado"), () => aviso(t));
  const suyas = unidos?.comunidades.filter((c) => c.edicion_id === e.id) ?? [];
  const fs = con ? [...e.fechas].sort((x, y) => Date.parse(x.at) - Date.parse(y.at)) : [];
  return <section className={"lz-tarj" + (st === "captando" || st === "clases" ? " vivo" : "")}>
    <button type="button" className="lz-cab" aria-expanded={ver} onClick={() => setVer(!ver)}><b>{e.nombre}</b><span className={"pill " + ESTADOS[st].c}>{ESTADOS[st].t}</span><span className="sp" /><span aria-hidden>{ver ? "▲" : "▼"}</span></button>
    {con && <div className="lz-dias">
      {e.inicio && e.fin && <div className="lz-dia"><small>🧲 Captación</small><b>{dia(e.inicio)} → {dia(e.fin)}</b></div>}
      {fs.map((f) => <div key={f.k} className="lz-dia"><small>{f.nombre}</small><b>{cuando(f.at)}</b><Enlace f={f} ahora={ahora} /></div>)}
    </div>}
    {ver && <>
      {editor && !editar && <div className="lz-fila" style={{ marginTop: 12 }}>
        <button type="button" className="btn" onClick={() => setEditar(true)}>{con ? "✏️ Editar fechas y variables" : "+ Poner las fechas de las clases"}</button>
        {con && <><button type="button" className="btn" onClick={() => setDlg("mover")}>↔️ Mover todo</button><button type="button" className="btn" onClick={() => setDlg("siguiente")}>⏭️ Crear el siguiente</button></>}
        {fs.some((f) => f.tipo === "directo" && Date.parse(f.at) > ahora) && <button type="button" className="btn" onClick={() => void copiar(textoAgente(b, e, vars ?? {}), "Texto para tu agente")}>🤖 Copiar datos para StreamYard</button>}
      </div>}
      {editar && <Editor b={b} e={e} cerrar={() => setEditar(false)} recargar={recargar} />}
      {con && !editar && <>
        <div className="lz-sec"><h3>Variables (pulsa para copiar)</h3>
          {!vars ? <p>Cargando…</p> : <div className="lz-chips">{Object.entries(vars).filter(([k]) => !/^(enlace|evento)_/.test(k) || k in e.variables || k in b.variables).sort(([x], [y]) => Number(!(x in e.variables || x in b.variables)) - Number(!(y in e.variables || y in b.variables)) || x.localeCompare(y)).map(([k, v]) => <button key={k} type="button" title={v} onClick={() => void copiar(`{{${k}}}`, `{{${k}}}`)}><code>{`{{${k}}}`}</code><span>{v || "vacía"}</span></button>)}</div>}</div>
        {vars && fs.some((f) => vars["evento_" + f.k]) && <div className="lz-sec"><h3>Enlaces de cada clase</h3><p>No cambian nunca: dentro llevan siempre al directo que toque.</p>
          {fs.filter((f) => vars["evento_" + f.k]).map((f) => <div key={f.k} className="lz-fila" style={{ margin: "6px 0" }}><b style={{ minWidth: 90, fontSize: 13 }}>{f.nombre}</b>
            <span className="lz-chips">{vars["enlace_" + f.k] && <button type="button" onClick={() => void copiar(`{{enlace_${f.k}}}`, `{{enlace_${f.k}}}`)}>▶️ <code>{`{{enlace_${f.k}}}`}</code></button>}
              <button type="button" onClick={() => void copiar(`{{evento_${f.k}}}`, `{{evento_${f.k}}}`)}>📅 <code>{`{{evento_${f.k}}}`}</code></button>
              {vars["enlace_" + f.k] && <button type="button" title="Vale para todos los lanzamientos: abre la clase del que toque" onClick={() => void copiar(vars["enlace_" + f.k].replace(`/${e.codigo}/`, `/${b.codigo}/`), "Enlace")}>🔗 Copiar enlace fijo</button>}</span></div>)}
          <p>📅 abre Google Calendar (o el calendario del iPhone) con la clase puesta y su enlace en la descripción.</p></div>}
        <div className="lz-sec"><h3>Comunidades de WhatsApp de este lanzamiento</h3>
          {suyas.map((c) => <div key={c.id} className="lz-fila" style={{ margin: "6px 0" }}><Link href="/comunidades">💬 {c.nombre}</Link>{editor && <button type="button" className="btn ghost small" onClick={async () => { if (!window.confirm(`¿Separar «${c.nombre}» de este lanzamiento? Se queda con las fechas y los textos de ahora.`)) return; try { await unir("comunidades", c.id, null); await recargar(); } catch (x) { aviso((x as Error).message); } }}>Separar</button>}
            {!c.auto?.grupo?.auto_crear && st !== "terminado" && <span className="lz-aviso">Sus grupos no se crean solos: actívalo en sus ⚙ Ajustes o créalos a mano.</span>}</div>)}
          {!suyas.length && unidos && <p>Ninguna todavía.</p>}
          {editor && unidos && unidos.comunidades.some((c) => !c.edicion_id) && <select aria-label="Unir una comunidad" value="" style={{ maxWidth: 340 }} onChange={async (x) => {
            const c = unidos.comunidades.find((y) => y.id === x.target.value);
            if (!c || !window.confirm(`Las fechas de las clases y las variables de «${c.nombre}» saldrán de este lanzamiento, y sus mensajes programados se moverán con ellas. Lo que ya tenga con otro valor se respeta. ¿Unirla?`)) return;
            try { await unir("comunidades", c.id, e.id); await recargar(); aviso("Unida al lanzamiento"); } catch (y) { aviso((y as Error).message); }
          }}><option value="">+ Unir una comunidad…</option>{unidos.comunidades.filter((c) => !c.edicion_id).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>}</div>
      </>}
    </>}
    {dlg && con && <Mover b={b} e={e} modo={dlg} cerrar={() => setDlg(null)} recargar={recargar} />}
  </section>;
}
const dia = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });

function Enlace({ f, ahora }: { f: FechaLanz; ahora: number }) {
  if (!esClase(f)) return null;
  if (f.url) return <small className="g">{f.tipo === "grabado" ? "🎬 Vídeo puesto" : f.url_de === "youtube" ? "✓ Directo encontrado" : "✓ Enlace puesto"}</small>;
  const t = Date.parse(f.at);
  if (t < ahora) return <small>Sin enlace</small>;
  return <small className={t - ahora < DIA ? "r" : undefined}>{f.tipo === "grabado" ? "Falta el enlace del vídeo" : "Falta crearlo en StreamYard"}</small>;
}

type Fila = { k: string; v: string };
const filas = (v: Record<string, string>): Fila[] => Object.entries(v ?? {}).map(([k, x]) => ({ k, v: String(x) }));
/** Pasa las filas a variables; devuelve el fallo si dos se llaman igual o pisan una automática. */
function deFilas(fs: Fila[], fechas: { k: string }[]): { v: Record<string, string>; mal?: string } {
  const v: Record<string, string> = {}, auto = new Set(["lanzamiento", "campana", "n", ...fechas.flatMap((f) => ["fecha_", "dia_", "hora_", "evento_"].map((p) => p + f.k))]);
  for (const f of fs) { const k = claveVar(f.k); if (!k) { if (f.v.trim()) return { v, mal: "Hay una variable sin nombre." }; continue; } if (auto.has(k)) return { v, mal: `«${k}» ya existe sola; pon otro nombre.` }; if (k in v) return { v, mal: `Hay dos variables «${k}».` }; v[k] = f.v.trim(); }
  return { v };
}
function EditorVars({ fs, set, ejemplo }: { fs: Fila[]; set: (f: Fila[]) => void; ejemplo: string }) {
  const uno = (i: number, x: Partial<Fila>) => set(fs.map((f, j) => (j === i ? { ...f, ...x } : f)));
  return <>{fs.map((f, i) => <div key={i} className="lz-var"><input aria-label="Nombre de la variable" value={f.k} placeholder="nombre" onChange={(e) => uno(i, { k: e.target.value })} onBlur={() => uno(i, { k: claveVar(f.k) })} />
    <textarea aria-label={`Valor de ${f.k}`} rows={Math.min(5, f.v.split("\n").length)} value={f.v} placeholder={ejemplo} onChange={(e) => uno(i, { v: e.target.value })} /><button type="button" className="btn ghost" aria-label="Quitar variable" onClick={() => set(fs.filter((_, j) => j !== i))}>✕</button></div>)}
    <div><button type="button" className="btn small" onClick={() => set([...fs, { k: "", v: "" }])}>+ Variable</button></div></>;
}

function Editor({ b, e, cerrar, recargar }: { b: EmbudoLanz; e: Lanzamiento; cerrar: () => void; recargar: () => Promise<void> }) {
  const { aviso } = useMarketing();
  const ini = { inicio: e.inicio ?? "", fin: e.fin ?? "", ih: (e.inicio_hora ?? "").slice(0, 5), fh: (e.fin_hora ?? "").slice(0, 5) };
  const [nombre, setNombre] = useState(e.nombre), [cap, setCap] = useState(ini), [oc, setOc] = useState(false);
  const [fs, setFs] = useState<(FechaLanz & { local: string })[]>(() => (conFechas(e) ? e.fechas : [{ k: "", nombre: "Clase 1", at: "", tipo: "directo" as const, min: 90 }]).map((f) => ({ ...f, local: f.at ? aMadrid(f.at) : "" })));
  const [vs, setVs] = useState<Fila[]>(() => filas(e.variables));
  const uno = (i: number, x: Partial<FechaLanz & { local: string }>) => setFs(fs.map((f, j) => (j === i ? { ...f, ...x } : f)));
  const otra = () => { const u = fs.at(-1); setFs([...fs, { k: "", nombre: `Clase ${fs.filter(esClase).length + 1}`, at: "", local: u?.local ? sumarDias(u.local, 1) : "", tipo: "directo", min: 90 }]); };
  const guardar = async () => {
    const usadas = new Set(fs.map((f) => f.k).filter(Boolean));
    const fechas = fs.map(({ local, ...f }) => {
      let k = f.k; if (!k) { const base = claveVar(f.nombre) || "fecha"; k = base; for (let i = 2; usadas.has(k); i++) k = `${base}_${i}`; usadas.add(k); }
      // Si la hora no se ha tocado, se queda la que había al segundo.
      return { ...f, k, nombre: f.nombre.trim() || k, at: f.at && aMadrid(f.at) === local ? f.at : local ? aIso(local) : "", url: f.url?.trim() || undefined, url_de: f.url?.trim() ? f.url_de ?? "mano" : undefined };
    });
    if (fechas.some((f) => !f.at)) { aviso("Falta el día y la hora de alguna fecha."); return; }
    if (fechas.some((f) => urlMal(f.url))) { aviso("Los enlaces tienen que empezar por https://"); return; }
    const { v, mal } = deFilas(vs, fechas); if (mal) { aviso(mal); return; }
    if (cap.inicio && cap.fin && cap.inicio > cap.fin) { aviso("La captación acaba antes de empezar."); return; }
    setOc(true);
    try { await guardarLanzamiento(e.id, { nombre: nombre.trim() || e.nombre, fechas, variables: v, inicio: cap.inicio || null, fin: cap.fin || null, inicio_hora: cap.ih || null, fin_hora: cap.fh || null }); aviso("Guardado: ya está en comunidades, emails y calendarios"); cerrar(); await recargar(); }
    catch (x) { aviso((x as Error).message); setOc(false); }
  };
  return <div className="lz-sec lz-ed">
    <label>Nombre<input value={nombre} onChange={(x) => setNombre(x.target.value)} /></label>
    <div className="lz-fecha"><b>🧲 Captación</b><div className="campos">
      <label>Desde<input type="date" value={cap.inicio} onChange={(x) => setCap({ ...cap, inicio: x.target.value })} /></label><label>A las<input type="time" value={cap.ih} onChange={(x) => setCap({ ...cap, ih: x.target.value })} /></label>
      <label>Hasta<input type="date" value={cap.fin} onChange={(x) => setCap({ ...cap, fin: x.target.value })} /></label><label>A las<input type="time" value={cap.fh} onChange={(x) => setCap({ ...cap, fh: x.target.value })} /></label></div></div>
    {fs.map((f, i) => <div key={i} className="lz-fecha">
      <div className="campos">
        <label>Nombre<input value={f.nombre} onChange={(x) => uno(i, { nombre: x.target.value })} /></label>
        <label>Día y hora (España)<input type="datetime-local" value={f.local} onChange={(x) => uno(i, { local: x.target.value })} /></label>
        <label>Qué es<select value={f.tipo} onChange={(x) => uno(i, { tipo: x.target.value as TipoFecha })}>{TIPOS.map((t) => <option key={t.k} value={t.k}>{t.t}</option>)}</select></label>
        {esClase(f) && <label>Dura (minutos)<input type="number" min={5} max={600} value={f.min ?? 90} onChange={(x) => uno(i, { min: Math.min(600, Math.max(5, Math.round(+x.target.value) || 90)) })} /></label>}
      </div>
      {f.tipo === "grabado" && <label>Enlace del vídeo<input type="url" placeholder="https://youtu.be/…" value={f.url ?? ""} onChange={(x) => uno(i, { url: x.target.value, url_de: "mano" })} /></label>}
      <details><summary style={{ cursor: "pointer", fontSize: 13, minHeight: 32 }}>Título, descripción{f.tipo === "directo" ? " y enlace a mano" : ""}</summary><div className="lz-ed">
        <label>Título del directo y del evento de calendario<input value={f.titulo ?? ""} placeholder={`${f.nombre} · ${b.nombre}`} onChange={(x) => uno(i, { titulo: x.target.value })} /></label>
        <label>Descripción (el enlace de la clase se añade solo)<textarea rows={3} value={f.desc ?? ""} onChange={(x) => uno(i, { desc: x.target.value })} /></label>
        {f.tipo !== "grabado" && <label>{f.tipo === "directo" ? "Enlace (vacío = la app lo busca en YouTube)" : "Enlace (opcional)"}<input type="url" placeholder="https://…" value={f.url ?? ""} onChange={(x) => uno(i, { url: x.target.value, url_de: "mano" })} /></label>}
      </div></details>
      <div className="lz-fila"><span className="meta">{f.k ? `{{fecha_${f.k}}} · {{hora_${f.k}}}` : ""}</span><span className="sp" /><button type="button" className="btn ghost small danger" onClick={() => { if (!f.k || window.confirm(`¿Quitar «${f.nombre}»? Los mensajes que dependen de esa fecha se quedarán sin hora.`)) setFs(fs.filter((_, j) => j !== i)); }}>Quitar</button></div>
    </div>)}
    <div><button type="button" className="btn" onClick={otra}>+ Fecha</button></div>
    <div className="lz-ed"><h3>Variables de este lanzamiento</h3><p>Si llevan una fecha escrita («jueves 14 de enero»), al mover o copiar el lanzamiento se cambia con el mismo formato.</p><EditorVars fs={vs} set={setVs} ejemplo="Del lunes 11 al jueves 14 de enero" /></div>
    <div className="lz-fila"><button type="button" className="btn primary" disabled={oc} onClick={guardar}>{oc ? "Guardando…" : "Guardar"}</button><button type="button" className="btn ghost" onClick={cerrar}>Cancelar</button></div>
  </div>;
}

function Mover({ b, e, modo, cerrar, recargar }: { b: EmbudoLanz; e: Lanzamiento; modo: "mover" | "siguiente"; cerrar: () => void; recargar: () => Promise<void> }) {
  const { aviso } = useMarketing();
  const sig = modo === "siguiente", primera = aMadrid(new Date(rango(e)!.desde).toISOString()).slice(0, 10);
  const [d, setD] = useState(() => sumarDias(primera, sig ? b.lanz?.cada ?? 7 : 7)), [nombre, setNombre] = useState(""), [v, setV] = useState<{ dias: number; v: Vista } | null>(null), [oc, setOc] = useState(false);
  const dias = d ? Math.round((Date.parse(d) - Date.parse(primera)) / DIA) : 0;
  const mal = !d ? "Elige un día." : !dias ? "Es el mismo día." : sig && dias < 1 ? "Tiene que ser después de este." : Math.abs(dias) > 400 ? "Está demasiado lejos." : null;
  useEffect(() => { if (mal) return; let vivo = true; const t = setTimeout(() => vista(e.id, dias).then((x) => { if (vivo) setV({ dias, v: x }); }, (x) => aviso((x as Error).message)), 250); return () => { vivo = false; clearTimeout(t); }; }, [dias, mal, e.id, aviso]);
  const hacer = async () => {
    setOc(true);
    try { if (sig) await siguiente(e.id, dias, nombre); else await mover(e.id, dias); await recargar(); aviso(sig ? "Lanzamiento creado" : "Todo movido"); cerrar(); } catch (x) { aviso((x as Error).message); setOc(false); }
  };
  const p = v && v.dias === dias && !mal ? v.v : null;
  return <Dialogo titulo={sig ? "Crear el siguiente lanzamiento" : `Mover «${e.nombre}»`} cerrar={cerrar}>
    <label>Nuevo día de la primera clase<input type="date" value={d} onChange={(x) => setD(x.target.value)} /></label>
    {sig && <label>Nombre (opcional)<input value={nombre} onChange={(x) => setNombre(x.target.value)} placeholder="Se pone solo" /></label>}
    {mal ? <p>{mal}</p> : <p>{sig ? `Se copia ${dias} días después, con sus comunidades.` : `Todo se mueve ${Math.abs(dias)} días ${dias > 0 ? "más tarde" : "antes"}: clases, captación, mensajes y emails pendientes.`} Las horas no cambian.</p>}
    {!mal && !p && <p>Calculando…</p>}
    {p && <ul>{p.fechas.map((x, i) => <li key={"f" + i}><b>{x.n}</b><s>{x.de}</s>{x.a}</li>)}
      {p.textos.map((x, i) => <li key={"t" + i}><b>✍️ {x.n}</b> <span className="meta">{x.donde}</span><s>{x.de}</s>{x.a}</li>)}</ul>}
    {!sig && e.fechas.some((f) => f.tipo === "directo" && f.url) && <p className="lz-aviso">Cambia también la fecha de los directos en StreamYard: la app los vuelve a encontrar por su hora.</p>}
    <div className="lz-fila"><span style={{ flex: 1 }} /><button type="button" className="btn ghost" onClick={cerrar}>Cancelar</button><button type="button" className="btn primary" disabled={!p || oc} onClick={hacer}>{oc ? "Un momento…" : sig ? "Crear" : "Mover todo"}</button></div>
  </Dialogo>;
}

function Comunes({ b, recargar }: { b: EmbudoLanz; recargar: () => Promise<void> }) {
  const { editor, aviso } = useMarketing();
  const [fs, setFs] = useState<Fila[]>(() => filas(b.variables)), [oc, setOc] = useState(false);
  const cambia = JSON.stringify(fs) !== JSON.stringify(filas(b.variables));
  const guardar = async () => {
    const { v, mal } = deFilas(fs, []); if (mal) { aviso(mal); return; }
    setOc(true);
    try {
      const con: string[] = []; for (const [k, x] of Object.entries(v)) if (x !== b.variables[k] && await llevaFecha(x)) con.push(k);
      if (con.length && !window.confirm(`${con.map((k) => `«${k}»`).join(", ")} lleva${con.length > 1 ? "n" : ""} una fecha escrita. Aquí no se mueve, porque vale para todos los lanzamientos. Para que se mueva, ponla en las variables del lanzamiento. ¿Guardar así?`)) { setOc(false); return; }
      await guardarComunes(b.id, { variables: v }); await recargar(); aviso("Variables guardadas");
    } catch (e) { aviso((e as Error).message); setOc(false); }
  };
  return <div className="lz-caja lz-ed"><h2>🔤 Variables iguales en todos los lanzamientos</h2><p>El precio, el enlace de compra, el nombre del reto… Si un lanzamiento tiene otra con el mismo nombre, manda la suya.</p>
    {editor ? <EditorVars fs={fs} set={setFs} ejemplo="https://… o el texto que quieras" /> : <div className="lz-chips">{fs.map((f) => <button key={f.k} type="button"><code>{`{{${f.k}}}`}</code><span>{f.v}</span></button>)}</div>}
    {cambia && <div><button type="button" className="btn primary" disabled={oc} onClick={guardar}>Guardar variables</button></div>}</div>;
}

function UnidosEmbudo({ b, u, recargar }: { b: EmbudoLanz; u: Unidos; recargar: () => Promise<void> }) {
  const { editor, aviso } = useMarketing();
  const poner = async (tipo: "secuencias" | "agendas", id: string, si: boolean) => {
    if (tipo === "secuencias" && !window.confirm(si ? "Las fechas de esta secuencia saldrán de los lanzamientos de este embudo, en lugar de las que tenga escritas. ¿Unirla?" : "Se quedará con las fechas de ahora, pero ya no se moverá con el embudo. ¿Separarla?")) return;
    try { await unir(tipo, id, si ? b.id : null); await recargar(); } catch (e) { aviso((e as Error).message); }
  };
  const lista = (tipo: "secuencias" | "agendas", vacio: string, ruta: (id: string) => string) => {
    const l = u[tipo].filter((x) => !x.embudo_id || x.embudo_id === b.id);
    return l.length ? l.map((x) => <div key={x.id} className="lz-fila"><label className="ch"><input type="checkbox" checked={x.embudo_id === b.id} disabled={!editor} onChange={(e) => void poner(tipo, x.id, e.target.checked)} />{x.nombre}</label><Link className="meta" href={ruta(x.id)}>Abrir</Link></div>) : <p>{vacio}</p>;
  };
  return <div className="lz-caja lz-ed"><h2>🔗 Qué usa estas fechas y variables</h2>
    <h3>✉️ Secuencias de email</h3>{lista("secuencias", "Aún no hay ninguna secuencia.", (id) => `/emails/secuencias/${id}`)}
    <h3>📆 Calendarios de llamadas</h3>{lista("agendas", "Aún no hay ningún calendario.", () => "/ventas/agendas")}
    <p>Las comunidades se unen dentro de cada lanzamiento, porque cada uno tiene la suya.</p></div>;
}
