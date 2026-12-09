"use client";
// Diálogos del módulo: ficha de pieza, vista del reel y lead magnet.
import { useEffect, useMemo, useRef, useState } from "react";
import { nuevoId, useMarketing, type Preset } from "../Contexto";
import { guardarListas } from "../datos/config";
import {
  ETIQUETA, FORMATOS, LUGARES, NUM, PERSONAS, agregar, claveCta, ctasDe, diaLibre, fMedia, fmt, hoy, https, luz, pct, peldano, publicadas,
  titulo, unaCada, veredicto, type CampoNum,
} from "../logica/contenido";
import type { Pieza } from "../tipos";
import { FilaLM, Idea, Portada, PuntoVeredicto, estiloIdea, urlMedia } from "./Piezas";

export function Dialogos() {
  const { dialogo, abrir } = useMarketing();
  if (!dialogo) return null;
  const cerrar = () => abrir(null);
  if (dialogo.tipo === "ficha") return <Ficha key={dialogo.id ?? "nueva" + (dialogo.fecha ?? "")} id={dialogo.id} fecha={dialogo.fecha} preset={dialogo.preset} onCerrar={cerrar} />;
  if (dialogo.tipo === "ver") return <Ver key={dialogo.id} id={dialogo.id} onCerrar={cerrar} />;
  return <DialogoLM key={dialogo.clave} clave={dialogo.clave} onCerrar={cerrar} />;
}

/** <dialog> modal que se abre al montarse y avisa al cerrarse (Esc o botón). */
function Modal({ onCerrar, children, ...props }: { onCerrar: () => void; children: React.ReactNode } & React.DialogHTMLAttributes<HTMLDialogElement>) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return <dialog ref={ref} onClose={onCerrar} {...props}>{children}</dialog>;
}

/* ---------- ficha de pieza ---------- */
type Form = Record<"titulo" | "tema" | "fecha" | "estado" | "cta" | "formato" | "estilo" | "lugar" | "guion" | "link_materiales" | "link_testimonio" | "link_video", string>
  & { quien: string[] } & Record<CampoNum, string>;

function aForm(p: Partial<Pieza>): Form {
  const f = {
    titulo: p.titulo ?? "", tema: p.tema ?? "", fecha: p.fecha ?? "", estado: p.estado ?? "", cta: p.cta ? p.cta.trim().toUpperCase() : "",
    formato: p.formato ?? "", estilo: p.estilo ?? "", lugar: p.lugar ?? "", guion: p.guion ?? "",
    link_materiales: p.link_materiales ?? "", link_testimonio: p.link_testimonio ?? "", link_video: p.link_video ?? "", quien: p.quien ?? [],
  } as Form;
  for (const k of NUM) f[k] = p[k] == null ? "" : String(p[k]);
  return f;
}
const aNumero = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

function Ficha({ id, fecha, preset, onCerrar }: { id: string | null; fecha?: string; preset?: Preset; onCerrar: () => void }) {
  const { P, L, piezas, lista, editor, sesion, guardar, borrar, abrir, actualizarSesion, aviso } = useMarketing();
  const actual = id ? piezas.get(id) : null;
  const [f, setF] = useState<Form>(() => aForm(actual ?? { fecha: fecha || hoy(), estado: P.pipe[0], formato: "Reel", ...(preset ?? {}) }));
  const [msg, setMsg] = useState(preset?._msg ?? "");
  const [guardando, setGuardando] = useState(false);
  const [seguro, setSeguro] = useState(false);
  const [nuevo, setNuevo] = useState<"ctas" | "estilos" | null>(null);
  const set = (c: Partial<Form>) => setF((x) => ({ ...x, ...c }));

  const nums = useMemo(() => Object.fromEntries(NUM.map((k) => [k, aNumero(f[k])])) as Record<CampoNum, number | null>, [f]);
  const s = agregar([nums]), base = useMemo(() => agregar(publicadas(lista)), [lista]), v = veredicto(s, base);
  const lugares = useMemo(() => [...new Set([...LUGARES, ...lista.map((p) => (p.lugar || "").trim()).filter(Boolean)])].sort(), [lista]);
  const ctas = ctasDe(L, lista), opCtas = f.cta && !ctas.includes(f.cta) ? [...ctas, f.cta] : ctas;
  const opEstilos = f.estilo && !L.estilos.includes(f.estilo) ? [...L.estilos, f.estilo] : L.estilos;

  async function anadirALista(kind: "ctas" | "estilos", val: string) {
    let x = val.trim();
    if (kind === "ctas") x = x.toUpperCase();
    setNuevo(null);
    if (!x) return;
    set(kind === "ctas" ? { cta: x } : { estilo: x });
    const cur = kind === "ctas" ? ctas : L.estilos;
    if (cur.includes(x)) return;
    const nl = { ...sesion.listas, [kind]: [...cur, x] };
    try { await guardarListas(sesion.empresaId, nl, {}); actualizarSesion({ listas: nl }); } catch (e) { aviso("No se pudo guardar la lista: " + (e as Error).message); }
  }

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!(f.titulo.trim() || f.tema) || !f.fecha) { setMsg("Falta el título o la fecha."); return; }
    const p: Partial<Pieza> & { id: string } = {
      id: id || nuevoId(), titulo: f.titulo.trim() || null, tema: f.tema || actual?.tema || null, fecha: f.fecha, estado: f.estado || P.pipe[0],
      cta: f.cta.trim().toUpperCase() || null, formato: f.formato || null, estilo: f.estilo || null, lugar: f.lugar.trim() || null, guion: f.guion || null,
      link_materiales: https(f.link_materiales) || null, link_testimonio: https(f.link_testimonio) || null, link_video: https(f.link_video) || null,
      quien: f.quien, fuente: "web", ...nums,
    };
    setGuardando(true); setMsg("Guardando…");
    try { await guardar(p); onCerrar(); } catch (e) { setMsg("No se guardó: " + (e as Error).message); setGuardando(false); }
  }
  async function eliminar() {
    if (!seguro) { setSeguro(true); return; }
    try { await borrar(id!); onCerrar(); } catch (e) { setMsg("No se borró: " + (e as Error).message); }
  }
  const variante = () => abrir({ tipo: "ficha", id: null, fecha: diaLibre(lista), preset: varianteDe(actual!) });

  const at = actual?.actualizado ? new Date(actual.actualizado) : null;
  const enlace = (k: "link_materiales" | "link_testimonio" | "link_video", t: string, ph: string) => (
    <label className="f">{t}<span className="lk">
      <input type="url" placeholder={ph} value={f[k]} onChange={(e) => set({ [k]: e.target.value })} />
      {https(f[k]) && <a target="_blank" rel="noopener" href={https(f[k])}>Abrir</a>}
    </span></label>
  );
  const selNuevo = (kind: "ctas" | "estilos", valor: string, ops: string[], campo: "cta" | "estilo") => (
    <span className="selnew">
      <select value={valor} onChange={(e) => (e.target.value === "__new__" ? setNuevo(kind) : set({ [campo]: e.target.value }))}>
        <option value="">—</option>
        {ops.map((o) => <option key={o}>{o}</option>)}
        {editor && <option value="__new__">+ {kind === "ctas" ? "Nuevo CTA" : "Nuevo estilo"}…</option>}
      </select>
      {nuevo === kind && (
        <input className="nw" autoFocus autoComplete="off" placeholder={kind === "ctas" ? "Nuevo CTA y pulsa Enter" : "Nuevo estilo y pulsa Enter"}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); anadirALista(kind, e.currentTarget.value); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setNuevo(null); } }}
          onBlur={(e) => anadirALista(kind, e.currentTarget.value)} />
      )}
    </span>
  );

  return (
    <Modal onCerrar={onCerrar} aria-labelledby="fTitulo">
      <form className="dlg" onSubmit={enviar}>
        <div className="dhd">
          <span className={"vd " + v.c}>{v.t}</span>
          <input id="fTitulo" type="text" autoFocus placeholder="Título del reel: de qué va" aria-label="Título del reel" value={f.titulo} onChange={(e) => set({ titulo: e.target.value })} />
          <button className="btn ghost" type="button" aria-label="Cerrar" onClick={onCerrar}>✕</button>
        </div>
        <div className="dbd">
          <div className="grid">
            <div className="f w3">Idea ganadora: el mensaje del vídeo
              <div className="ich">
                {L.ideas.map((k) => (
                  <label key={k} style={estiloIdea(L.ideas, k)}><input type="radio" name="tema" checked={f.tema === k} onChange={() => set({ tema: k })} /><i />{k}</label>
                ))}
              </div>
            </div>
            <label className="f">Fecha<input type="date" required value={f.fecha} onChange={(e) => set({ fecha: e.target.value })} /></label>
            <label className="f">Estado<select value={f.estado} onChange={(e) => set({ estado: e.target.value })}>{P.todos.map((e) => <option key={e}>{e}</option>)}</select></label>
            <label className="f">Formato<select value={f.formato} onChange={(e) => set({ formato: e.target.value })}><option value="">—</option>{FORMATOS.map((e) => <option key={e}>{e}</option>)}</select></label>
            <label className="f">Dónde se graba<input type="text" list="lugarList" autoComplete="off" placeholder="Casa, Cocina, Gimnasio…" value={f.lugar} onChange={(e) => set({ lugar: e.target.value })} /></label>
            <datalist id="lugarList">{lugares.map((l) => <option key={l} value={l} />)}</datalist>
            <label className="f">CTA (palabra clave){selNuevo("ctas", f.cta, opCtas, "cta")}</label>
            <label className="f">Estilo{selNuevo("estilos", f.estilo, opEstilos, "estilo")}</label>
            {claveCta(f.cta) && <div className="f w3">Lead magnet de esta palabra clave<FilaLM key={claveCta(f.cta)} clave={claveCta(f.cta)} /></div>}
            <div className="f w3">Quién aparece
              <div className="ppl">
                {[...new Set([...PERSONAS, ...f.quien])].map((q) => (
                  <label className="ck" key={q}><input type="checkbox" checked={f.quien.includes(q)} onChange={(e) => set({ quien: e.target.checked ? [...f.quien, q] : f.quien.filter((x) => x !== q) })} /> {q}</label>
                ))}
              </div>
            </div>
          </div>
          <fieldset><legend>Guion</legend>
            <textarea rows={7} style={{ fontFamily: "inherit", fontSize: 15 }} value={f.guion} onChange={(e) => set({ guion: e.target.value })} />
          </fieldset>
          <fieldset><legend>Enlaces</legend>
            <div className="grid">
              {enlace("link_materiales", "Materiales", "https://drive.google.com/…")}
              {enlace("link_testimonio", "Materiales del testimonio", "https://drive.google.com/…")}
              {enlace("link_video", "Vídeo publicado", "https://www.instagram.com/reel/…")}
            </div>
          </fieldset>
          <fieldset><legend>Portada y vídeo</legend>
            <p className="meta">Pronto: subir portada y vídeo del reel. De momento, usa el enlace de Drive o de Instagram.</p>
          </fieldset>
          <fieldset><legend>Métricas</legend>
            <div className="grid">
              {NUM.map((k) => <label key={k} className="f">{ETIQUETA[k]}<input type="number" min={0} step={1} inputMode="numeric" value={f[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>)}
            </div>
            <div className="calc">
              {([["Venta", s.fvV, base.fvV], ["Llamada", s.fvL, base.fvL], ["Respuesta al CTA", s.fvR, base.fvR]] as const).map(([t, n, b]) => (
                <span key={t}>{t} {s.fv ? <><b>{unaCada(n, s.fv)}</b> <span className="meta">(media {unaCada(b, base.fv)})</span></> : <b>—</b>}</span>
              ))}
              <span title="Ven más del X % del vídeo ÷ inician la reproducción">% impacto <b>{pct(s.impacto)}</b></span>
            </div>
          </fieldset>
          <p className="meta">
            {at && !isNaN(+at) && <>Última actualización: {at.toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" })}{actual?.fuente ? " · " + actual.fuente : ""}</>}
            {https(actual?.notion) && <> · <a href={https(actual?.notion)} target="_blank" rel="noopener">Ver en Notion</a></>}
            {actual?.tema && !L.ideas.includes(actual.tema) && <> · Idea guardada: «{actual.tema}» (elige una de la lista)</>}
          </p>
        </div>
        <div className="dft">
          {id && editor && <button className="btn danger" type="button" onClick={eliminar}>{seguro ? "¿Seguro? Pulsa otra vez" : "Eliminar"}</button>}
          {id && editor && <button className="btn" type="button" onClick={variante}>Hacer variante</button>}
          <span className="sp" />
          <span className="meta" aria-live="polite">{msg}</span>
          <button className="btn primary" type="submit" disabled={!editor || guardando}>Guardar</button>
        </div>
      </form>
    </Modal>
  );
}

export const varianteDe = (p: Pieza): Preset => ({
  titulo: (p.titulo || titulo(p)) + " (variante)", tema: p.tema, cta: p.cta, formato: p.formato, quien: p.quien, guion: p.guion, _msg: "Variante: cambia el gancho y guarda.",
});

/* ---------- vista del reel ---------- */
function Ver({ id, onCerrar }: { id: string; onCerrar: () => void }) {
  const { piezas, lista, abrir, L } = useMarketing();
  const p = piezas.get(id);
  const base = useMemo(() => agregar(publicadas(lista)), [lista]);
  if (!p) return null;
  const s = agregar([p]), v = veredicto(s, base), vid = urlMedia(p.video), img = urlMedia(p.portada), ig = https(p.link_video);
  const fila = (l: string, val: string, cls = "") => <tr key={l}><td>{l}</td><td className={"n " + cls}>{val}</td></tr>;
  const cada = (n: number, rate: number | null, b: number | null) => fila("· una cada", s.fv ? unaCada(n, s.fv) + " visualiz." : "—", n > 0 ? luz(rate, b) : "");
  return (
    <Modal onCerrar={onCerrar} aria-label="Vista del reel">
      <div className="pv">
        <div>
          <div className="media">{vid ? <video src={vid} controls playsInline preload="metadata" poster={img || undefined} /> : <Portada p={p} />}</div>
          {!vid && <p className="meta">{ig ? "Sin vídeo subido todavía." : "Sin vídeo ni enlace todavía."}</p>}
        </div>
        <div style={estiloIdea(L.ideas, p.tema)}>
          <Idea t={p.tema} /> <PuntoVeredicto v={v} />
          <h3>{titulo(p)}</h3>
          <p className="meta">{fMedia(p.fecha)} · {p.cta || "sin CTA"} · {p.estado}</p>
          <p className="meta" style={{ margin: "6px 0 0" }}><b>{peldano(s)}</b></p>
          <table><tbody>
            {fila("Ventas", fmt(p.ventas))}{cada(s.fvV, s.v10k, base.v10k)}
            {fila("Llamadas", fmt(p.llamadas))}{cada(s.fvL, s.l10k, base.l10k)}
            {fila("Respuestas al CTA", fmt(p.respuestas_cta))}{cada(s.fvR, s.r10k, base.r10k)}
            {fila("Conversaciones", fmt(p.conversaciones))}
            {fila("% impacto (gancho)", pct(s.impacto), luz(s.impacto, base.impacto))}
            {fila("Visualizaciones", fmt(p.visualizaciones))}{fila("Visitas", fmt(p.visitas))}{fila("Nuevos seguidores", fmt(p.seguidores))}
          </tbody></table>
          {p.guion && <><h4 style={{ margin: "14px 0 6px" }}>Guion</h4><div className="gn">{p.guion}</div></>}
          <div className="acts">
            {ig && <a className="btn" href={ig} target="_blank" rel="noopener">Abrir en Instagram</a>}
            <button className="btn" type="button" onClick={() => abrir({ tipo: "ficha", id: null, fecha: diaLibre(lista), preset: varianteDe(p) })}>Hacer variante</button>
            <button className="btn" type="button" onClick={() => abrir({ tipo: "ficha", id: p.id })}>Editar ficha</button>
            <button className="btn primary" type="button" onClick={onCerrar}>Cerrar</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- lead magnet ---------- */
function DialogoLM({ clave, onCerrar }: { clave: string; onCerrar: () => void }) {
  const [msg, setMsg] = useState("");
  return (
    <Modal onCerrar={onCerrar} aria-labelledby="lmTit">
      <div className="dlg">
        <div className="dhd">
          <div style={{ flex: 1 }}>
            <h3 id="lmTit" style={{ margin: 0, fontSize: 20 }}>Lead magnet de «{clave}»</h3>
            <p className="meta" style={{ margin: "2px 0 0" }}>Lo que recibe quien comenta o escribe la palabra clave.</p>
          </div>
          <button className="btn ghost" type="button" aria-label="Cerrar" onClick={onCerrar}>✕</button>
        </div>
        <div className="dbd"><FilaLM clave={clave} conUsos onGuardado={() => setMsg("Guardado.")} /></div>
        <div className="dft"><span className="meta" aria-live="polite">{msg}</span><span className="sp" /><button className="btn primary" type="button" onClick={onCerrar}>Listo</button></div>
      </div>
    </Modal>
  );
}
