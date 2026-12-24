"use client";
// Barra de formato del editor: actúa sobre el texto donde está el cursor.
import { useEffect, useRef, useState } from "react";
import { VARIABLES, VARIABLES_EVENTO, urlOk } from "../email";
import { Icono, type NombreIcono } from "./Icono";
import { urlEditor, urlReal } from "./texto";

const enEditor = () => { const s = window.getSelection(), n = s?.anchorNode, el = (n instanceof Element ? n : n?.parentElement)?.closest<HTMLElement>(".ee-edit"); return el && s?.rangeCount ? { el, r: s.getRangeAt(0) } : null; };

export function Formato({ sec, vars, ficha, soltarFicha }: { sec: boolean; vars?: Record<string, string>; ficha: HTMLElement | null; soltarFicha: () => void }) {
  const [on, setOn] = useState<Record<string, boolean>>({}), [abre, setAbre] = useState<"enlace" | "vars" | null>(null), [url, setUrl] = useState("");
  const guardada = useRef<{ el: HTMLElement; r: Range } | null>(null), activa = !!on.si;
  useEffect(() => {
    const f = () => {
      const x = enEditor(); if (!x) { if (!(document.activeElement as HTMLElement | null)?.closest(".ee-formato")) setOn({}); return; }
      guardada.current = { el: x.el, r: x.r.cloneRange() };
      const q = (c: string) => { try { return document.queryCommandState(c); } catch { return false; } };
      setOn({ si: true, una: !!x.el.dataset.una, bold: q("bold"), italic: q("italic"), underline: q("underline"), insertUnorderedList: q("insertUnorderedList"), insertOrderedList: q("insertOrderedList"), justifyCenter: q("justifyCenter") });
    };
    document.addEventListener("selectionchange", f); return () => document.removeEventListener("selectionchange", f);
  }, []);
  const volver = () => { const g = guardada.current; if (!g?.el.isConnected) return false; g.el.focus(); const s = window.getSelection()!; s.removeAllRanges(); s.addRange(g.r); return true; };
  const orden = (c: string, v?: string) => { if (enEditor() || volver()) document.execCommand(c, false, v); };
  const enlaceAqui = () => { const n = guardada.current?.r.startContainer; return (n instanceof Element ? n : n?.parentElement)?.closest("a") ?? null; };
  const abrirEnlace = () => { if (abre === "enlace") { setAbre(null); return; } setUrl(urlReal(enlaceAqui()?.getAttribute("href") ?? "")); setAbre("enlace"); };
  const buena = urlOk(url) || /^\{\{\s*[a-z0-9_]+\s*\}\}$/i.test(url.trim()) || /^mailto:\S+@\S+$/i.test(url.trim());
  const ponerEnlace = () => {
    if (!buena || !volver()) return; const u = urlEditor(url), a = enlaceAqui(), s = window.getSelection()!;
    if (a) s.selectAllChildren(a);
    if (s.isCollapsed) { document.execCommand("insertHTML", false, `<a href="${u.replace(/"/g, "&quot;")}">pulsa aquí</a>&nbsp;`); } else document.execCommand("createLink", false, u);
    setAbre(null);
  };
  const meter = (t: string) => { if (volver()) document.execCommand("insertText", false, t); setAbre(null); };
  const b = (c: string, n: string, dentro: React.ReactNode, no = false) => <button type="button" aria-label={n} title={n} aria-pressed={!!on[c]} disabled={!activa || no} onMouseDown={(e) => e.preventDefault()} onClick={() => orden(c === "justifyCenter" && on[c] ? "justifyLeft" : c)}>{dentro}</button>;
  const ico = (n: NombreIcono) => <Icono n={n} s={17} />, clave = ficha?.dataset.var ?? "", [k, alt = ""] = clave.split("|"), enlaces = Object.entries(vars ?? {}).filter(([, v]) => /^https:\/\//.test(v)).map(([x]) => x);
  return <div className="ee-formato" data-sinvar>
    <div className="ee-fmt" role="toolbar" aria-label="Formato">
      {b("bold", "Negrita", <b>B</b>)}{b("italic", "Cursiva", <i>I</i>)}{b("underline", "Subrayado", <u>U</u>)}<i className="sep" />
      {b("insertUnorderedList", "Lista", ico("vinetas"), on.una)}{b("insertOrderedList", "Lista numerada", ico("numeros"), on.una)}{b("justifyCenter", "Centrar", ico("centro"), on.una)}<i className="sep" />
      <button type="button" aria-label="Enlace" title="Enlace" aria-expanded={abre === "enlace"} disabled={!activa} onMouseDown={(e) => e.preventDefault()} onClick={abrirEnlace}>{ico("enlace")}</button>
      <button type="button" className="ancho" aria-expanded={abre === "vars"} disabled={!activa} onMouseDown={(e) => e.preventDefault()} onClick={() => setAbre(abre === "vars" ? null : "vars")}>{ico("persona")}Personalizar</button>
    </div>
    {abre === "vars" && activa && <div className="ee-pop"><small>Cambia solo para cada persona</small>{[...VARIABLES, ...(sec ? VARIABLES_EVENTO : [])].map((v) => <button key={v.k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => meter(v.k === "nombre" ? "{{nombre|qué tal}}" : `{{${v.k}}}`)}>{v.t}</button>)}</div>}
    {abre === "enlace" && <form className="ee-pop" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); ponerEnlace(); }}><label className="ee-campo"><span>Enlace</span><input type="text" autoFocus value={url} placeholder="https://…" onChange={(e) => setUrl(e.target.value)} /></label>
      {(sec || enlaces.length > 0) && <label className="ee-campo"><span>O uno que cambia solo</span><select value="" onChange={(e) => { if (e.target.value) setUrl(`{{${e.target.value}}}`); }}><option value="">Elegir…</option>{sec && <option value="enlace_evento">Enlace del evento</option>}{enlaces.map((x) => <option key={x} value={x}>{x.replace(/_/g, " ")}</option>)}</select></label>}
      <div className="ee-pop-pie"><button type="submit" className="btn primary mini" disabled={!buena}>Poner enlace</button><button type="button" className="btn ghost mini" onClick={() => { if (volver()) { const a = enlaceAqui(); if (a) window.getSelection()!.selectAllChildren(a); document.execCommand("unlink"); } setAbre(null); }}>Quitar</button></div></form>}
    {ficha?.isConnected && !abre && <div className="ee-pop" key={"f"}><b>{ficha.textContent}</b>
      {k === "nombre" && <label className="ee-campo"><span>Si no sabemos el nombre, pon</span><input type="text" defaultValue={alt} placeholder="qué tal" onChange={(e) => { const x = e.target.value.replace(/[{}|]/g, ""); ficha.setAttribute("data-var", x.trim() ? `nombre|${x.trim()}` : "nombre"); ficha.dispatchEvent(new Event("input", { bubbles: true })); }} /></label>}
      <div className="ee-pop-pie"><button type="button" className="btn mini" onClick={soltarFicha}>Listo</button><button type="button" className="btn ghost danger mini" onClick={() => { const e = ficha.closest(".ee-edit"); ficha.remove(); e?.dispatchEvent(new Event("input", { bubbles: true })); soltarFicha(); }}>Quitar</button></div></div>}
  </div>;
}
