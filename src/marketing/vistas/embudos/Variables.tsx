"use client";
// Variables del embudo (🔁 Recurrencia) desde cualquier sitio donde se escribe: verlas, meterlas en el texto, cambiarlas y crear otras.
//   <ConVariables> envuelve un editor y añade una barra «🔤 Variables» que escribe en el campo donde estaba el cursor.
//   <ListaVariables> y <EditarVar> son las mismas piezas que usa la pestaña Recurrencia.
import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketing } from "../../Contexto";
import { claveVar, esAutomatica, formasFecha, guardarVar, leerEmbudosLanz, leerEntorno, moverTexto, verTexto, aMadrid, rango, type Alcance, type Entorno, type LanzDe, type Lanzamiento, type VarLanz } from "../../embudos/lanzamientos";
import "./variables.css";

type Campo = HTMLInputElement | HTMLTextAreaElement | HTMLElement;
const esTexto = (x: EventTarget | null): x is Campo => x instanceof HTMLTextAreaElement || (x instanceof HTMLInputElement && ["text", "url", "search"].includes(x.type)) || (x instanceof HTMLElement && x.isContentEditable);
/** Escribe donde estaba el cursor, avisando a React como si se hubiera tecleado. */
function meter(el: Campo, t: string, rangoEd: Range | null) {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const i = el.selectionStart ?? el.value.length, f = el.selectionEnd ?? i;
    const pon = Object.getOwnPropertyDescriptor(el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype, "value")!.set!;
    pon.call(el, el.value.slice(0, i) + t + el.value.slice(f));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus(); el.setSelectionRange(i + t.length, i + t.length);
  } else {
    el.focus();
    if (rangoEd) { const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(rangoEd); }
    document.execCommand("insertText", false, t);
  }
}

/** Crear o cambiar una variable: su texto (con las fechas escritas de la forma que se quiera) y si es igual en todos los lanzamientos. */
export function EditarVar({ en, v, hecho, cerrar }: { en: Entorno; v: VarLanz | null; hecho: (clave: string | null) => void | Promise<void>; cerrar: () => void }) {
  const { aviso } = useMarketing();
  const [k, setK] = useState(v?.k ?? ""), [t, setT] = useState(v?.v ?? ""), [al, setAl] = useState<"todos" | "cada">(v?.alcance ?? "cada"), [oc, setOc] = useState(false);
  const [sig, setSig] = useState<{ de: string; t: string } | null>(null);
  const caja = useRef<HTMLTextAreaElement>(null);
  const clave = v?.k ?? claveVar(k), dias = en.siguientes[0]?.dias ?? 7;
  const repetida = !v && en.propias.some((x) => x.k === clave), auto = !v && !!clave && esAutomatica(clave, en.fechas);
  useEffect(() => {
    if (al !== "cada" || !t.trim()) return; let vivo = true;
    const r = en.fechas.length ? rango({ fechas: en.fechas } as Lanzamiento) : null, ref = aMadrid(new Date(r?.desde ?? Date.now()).toISOString()).slice(0, 10);
    const h = setTimeout(() => moverTexto(t, dias, ref).then((x) => { if (vivo) setSig({ de: t, t: x }); }, () => undefined), 350);
    return () => { vivo = false; clearTimeout(h); };
  }, [t, al, dias, en.fechas]);
  const guardar = async (a: Alcance) => {
    if (a === "borrar" && !window.confirm(`¿Quitar «${clave}»? Donde esté escrita se quedará {{${clave}}} sin cambiar.`)) return;
    setOc(true);
    try { await guardarVar(en.ed, clave, t.trim(), a); await hecho(a === "borrar" ? null : clave); aviso(a === "borrar" ? "Variable quitada" : "Variable guardada"); cerrar(); }
    catch (e) { aviso((e as Error).message); setOc(false); }
  };
  const mal = !clave ? "Ponle un nombre." : auto ? `«${clave}» ya existe sola: ponle otro nombre.` : repetida ? `Ya hay una variable «${clave}».` : null;
  const lleva = /\{\{/.test(t), mueve = sig?.de === t && sig.t !== t;
  return <div className="va-ed" data-sinvar>
    {v ? <b><code>{`{{${v.k}}}`}</code></b> : <label>Nombre<input value={k} autoFocus placeholder="fechas_reto, precio, enlace_compra…" onChange={(e) => setK(e.target.value)} onBlur={() => setK(claveVar(k))} /></label>}
    <label>Texto<textarea ref={caja} rows={Math.min(6, Math.max(2, t.split("\n").length))} value={t} placeholder="Del lunes 11 al jueves 14 de enero" onChange={(e) => setT(e.target.value)} /></label>
    {en.fechas.length > 0 && <Fechas en={en} meter={(x) => { if (caja.current) meter(caja.current, x, null); }} />}
    {lleva && <p className="va-ve">Se lee: <b>{verTexto(t, en.vars)}</b></p>}
    <div className="va-al" role="radiogroup" aria-label="Dónde vale">
      <button type="button" role="radio" aria-checked={al === "cada"} onClick={() => setAl("cada")}><b>🔁 Cambia en cada lanzamiento</b><small>Las fechas que escribas se mueven solas, dichas igual.</small></button>
      <button type="button" role="radio" aria-checked={al === "todos"} onClick={() => setAl("todos")}><b>📌 Igual en todos</b><small>Un precio, el enlace de compra…</small></button>
    </div>
    {al === "cada" && t.trim() && (mueve || lleva) && <p className="va-ve">{dias === 7 ? "La semana siguiente" : `${dias} días después`}: <b>{mueve ? verTexto(sig!.t, en.vars) : "las fechas cambian solas"}</b></p>}
    {al === "todos" && lleva && <p className="va-ve">Las fechas de dentro sí cambian con cada lanzamiento.</p>}
    {mal && (k || t) && <p className="va-mal">{mal}</p>}
    <div className="va-pie">
      <button type="button" className="btn primary" disabled={!!mal || oc} onClick={() => void guardar(al)}>{oc ? "Guardando…" : al === "cada" && en.siguientes.length ? "Guardar en este y los siguientes" : "Guardar"}</button>
      {al === "cada" && v?.alcance === "cada" && en.siguientes.length > 0 && <button type="button" className="btn" disabled={oc} onClick={() => void guardar("este")}>Solo en este</button>}
      <button type="button" className="btn ghost" onClick={cerrar}>Cancelar</button>
      {v && <button type="button" className="btn ghost danger" disabled={oc} onClick={() => void guardar("borrar")}>Quitar</button>}
    </div>
  </div>;
}

/** Cada fecha del lanzamiento, dicha de todas las formas: al pulsar una se escribe así. */
function Fechas({ en, meter }: { en: Entorno; meter: (t: string) => void }) {
  const [k, setK] = useState(en.fechas[0]?.k ?? "");
  const f = en.fechas.find((x) => x.k === k) ?? en.fechas[0];
  if (!f) return null;
  const p = en.fechas[0], u = en.fechas.filter((x) => x.tipo !== "fecha").at(-1) ?? en.fechas.at(-1)!;
  const tramo = `del {{dia_${p.k}}} {{num_${p.k}}} al {{fecha_${u.k}}}`;
  const formas = [...formasFecha(f.k, en.vars), ...(p.k !== u.k && `num_${p.k}` in en.vars ? [{ t: tramo, ve: verTexto(tramo, en.vars), q: "De la primera a la última clase" }] : [])];
  return <div className="va-fechas"><span className="va-t">📅 Fechas, dichas como quieras</span>
    <div className="va-tabs" role="tablist">{en.fechas.map((x) => <button key={x.k} type="button" role="tab" aria-selected={x.k === f.k} onClick={() => setK(x.k)}>{x.nombre}</button>)}</div>
    <div className="va-chips">{formas.map((x) => <button key={x.t} type="button" title={x.q} onMouseDown={(e) => e.preventDefault()} onClick={() => meter(x.t)}>{x.ve}</button>)}</div></div>;
}

export function ListaVariables({ en, editor, pulsar, cambiada, extra }: { en: Entorno; editor: boolean; /** Al pulsar una variable (o una forma de decir una fecha). */ pulsar: (t: string) => void; cambiada: (clave: string | null) => void | Promise<void>; /** Otras del sitio donde se escribe, que no son del embudo. */ extra?: { k: string; v: string }[] }) {
  const [ed, setEd] = useState<string | null>(null);   // clave que se cambia; "" = nueva
  const v = en.propias.find((x) => x.k === ed) ?? null;
  if (ed !== null) return <EditarVar key={ed} en={en} v={v} hecho={cambiada} cerrar={() => setEd(null)} />;
  return <div className="va-lista">
    <Fechas en={en} meter={pulsar} />
    <div className="va-propias">
      {en.propias.map((x) => { const aqui = extra?.find((y) => y.k === x.k); return <div key={x.k} className="va-una"><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pulsar(`{{${x.k}}}`)}><code>{x.alcance === "todos" ? "📌" : "🔁"} {x.k}</code><span>{(aqui ? aqui.v : x.ve) || "vacía"}</span>{aqui && <small>Aquí tiene otro valor propio</small>}</button>
        {editor && <button type="button" className="va-lapiz" aria-label={`Cambiar ${x.k}`} onClick={() => setEd(x.k)}>✏️</button>}</div>; })}
      {(extra ?? []).filter((x) => !en.propias.some((y) => y.k === x.k)).map((x) => <div key={x.k} className="va-una"><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pulsar(`{{${x.k}}}`)}><code>{x.k}</code><span>{x.v || "vacía"}</span></button></div>)}
      {editor && <button type="button" className="btn va-mas" onClick={() => setEd("")}>+ Nueva variable</button>}
    </div>
    {en.propias.length > 0 && <p className="va-ley">🔁 cambia en cada lanzamiento · 📌 igual en todos</p>}
  </div>;
}

type Origen = { /** Lanzamiento fijo (comunidades). */ edicion?: string | null; /** Embudo: se usa el lanzamiento que toque (emails, calendarios, landings). */ embudo?: string | null; modo?: LanzDe };
/** Envuelve un editor y le pone abajo la barra de variables. */
export function ConVariables({ edicion, embudo, modo, extra, alElegir, elegir, alCambiar, children }: Origen & {
  extra?: { k: string; v: string }[];
  /** Si aún no hay embudo: qué hacer al elegir uno. Sin esto, se explica con «elegir». */
  alElegir?: (embudo: string) => void; elegir?: React.ReactNode;
  /** Tras cambiar una variable, con los valores nuevos. */
  alCambiar?: (vars: Record<string, string>) => void; children: React.ReactNode;
}) {
  const { sesion, editor, aviso } = useMarketing();
  const [abierto, setAbierto] = useState(false), [en, setEn] = useState<{ de: string; e: Entorno | null } | null>(null), [embs, setEmbs] = useState<{ id: string; nombre: string }[] | null>(null);
  const ult = useRef<Campo | null>(null), sel = useRef<Range | null>(null), raiz = useRef<HTMLDivElement>(null);
  const de = [edicion, embudo, modo].join("|"), hay = !!(edicion || embudo), listo = en?.de === de;
  const leer = useCallback(async () => ({ de: [edicion, embudo, modo].join("|"), e: await leerEntorno({ edicion, embudo, modo }) }), [edicion, embudo, modo]);
  useEffect(() => { if (abierto && hay && !listo) leer().then(setEn).catch((e) => aviso((e as Error).message)); }, [abierto, hay, listo, leer, aviso]);
  useEffect(() => { if (abierto && !hay && alElegir && !embs) leerEmbudosLanz(sesion.empresaId).then(setEmbs, () => setEmbs([])); }, [abierto, hay, alElegir, embs, sesion.empresaId]);
  const recordar = () => { const s = window.getSelection(); if (ult.current?.isContentEditable && s?.rangeCount && ult.current.contains(s.anchorNode)) sel.current = s.getRangeAt(0).cloneRange(); };
  const pulsar = (t: string) => {
    const el = ult.current;
    if (el?.isConnected && !(el as HTMLInputElement).disabled) meter(el, t, sel.current);
    else navigator.clipboard.writeText(t).then(() => aviso("Copiada. Pulsa antes en un texto para que se escriba sola."), () => aviso(t));
  };
  if (!editor) return <>{children}</>;
  return <div className="va" ref={raiz} onFocusCapture={(e) => { if (esTexto(e.target) && !e.target.closest("[data-sinvar]")) { ult.current = e.target; sel.current = null; } }} onBlurCapture={recordar} onKeyUpCapture={recordar} onMouseUpCapture={recordar}>
    {children}
    <div className={"va-barra" + (abierto ? " ab" : "")} data-sinvar>
      <button type="button" className="va-abrir" aria-expanded={abierto} onMouseDown={(e) => e.preventDefault()} onClick={() => setAbierto(!abierto)}><b>🔤 Variables</b><span>{listo && en!.e ? en!.e.nombre : "Fechas, enlaces y textos que cambian solos"}</span><i aria-hidden>{abierto ? "▼" : "▲"}</i></button>
      {abierto && <div className="va-panel">
        {!hay ? <>
          {alElegir ? <label>¿De qué embudo salen las fechas y variables?<select value="" onChange={(e) => { if (e.target.value) alElegir(e.target.value); }}><option value="">{embs ? "Elige un embudo…" : "Cargando…"}</option>{(embs ?? []).map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}</select></label> : elegir}
          {!!extra?.length && <div className="va-propias">{extra.map((x) => <div key={x.k} className="va-una"><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pulsar(`{{${x.k}}}`)}><code>{x.k}</code><span>{x.v || "vacía"}</span></button></div>)}</div>}
        </> : !listo ? <p className="va-ley">Cargando…</p>
          : !en!.e ? <p className="va-ley">Ese embudo aún no tiene ningún lanzamiento con fechas. {embudo && <a href={`/marketing/embudos/${embudo}?ver=recurrencia`}>Crear el primero en 🔁 Recurrencia</a>}</p>
          : <ListaVariables en={en!.e} editor={editor} extra={extra} pulsar={pulsar} cambiada={async () => { const x = await leer(); setEn(x); if (x.e) alCambiar?.(x.e.vars); }} />}
      </div>}
    </div>
  </div>;
}
