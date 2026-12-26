"use client";
// Editor del texto de una plantilla: se escribe como en un documento y las variables son fichas amarillas. Se guarda con las marcas de rico-texto.
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { limpiarPegado } from "@/emails/editor/texto";
import { aHtml, deHtml } from "@/formularios/rico";
import { nombreVar } from "./contrato";

const ahora = () => Date.now();
const CERO = /\u200b/g, VAR = /\{\{\s*([a-z0-9_]+)\s*\}\}/i;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ficha = (k: string) => `<span class="ct-var" contenteditable="false" data-var="${k}">${esc(nombreVar(k))}</span>\u200b`;
const aEditable = (t: string) => aHtml(t).replace(new RegExp(VAR, "gi"), (_, k: string) => ficha(k.toLowerCase()));
function deEditable(raiz: Element): string {
  const c = raiz.cloneNode(true) as Element;
  c.querySelectorAll("[data-var]").forEach((x) => x.replaceWith(`{{${x.getAttribute("data-var")}}}`));
  return deHtml(c).replace(CERO, "").replace(/\n{3,}/g, "\n\n");
}
const BOTONES: { cmd: string; t: string; titulo: string; estado?: boolean }[] = [
  { cmd: "titulo", t: "Título", titulo: "Título centrado en negrita" }, { cmd: "bold", t: "B", titulo: "Negrita (Ctrl+B)", estado: true }, { cmd: "italic", t: "I", titulo: "Cursiva (Ctrl+I)", estado: true }, { cmd: "underline", t: "U", titulo: "Subrayado (Ctrl+U)", estado: true },
  { cmd: "insertUnorderedList", t: "• Lista", titulo: "Lista con puntos", estado: true }, { cmd: "insertOrderedList", t: "1. Lista", titulo: "Lista numerada", estado: true },
  { cmd: "justifyLeft", t: "Izquierda", titulo: "Alinear a la izquierda" }, { cmd: "justifyCenter", t: "Centro", titulo: "Centrar", estado: true }, { cmd: "justifyFull", t: "Justificar", titulo: "Justificar", estado: true }, { cmd: "undo", t: "↶", titulo: "Deshacer (Ctrl+Z)" }, { cmd: "redo", t: "↷", titulo: "Rehacer" },
];
export type EditorRef = { meter: (k: string) => void };

export function EditorTexto({ value, onChange, ref }: { value: string; onChange: (v: string) => void; ref?: Ref<EditorRef> }) {
  const historia = useRef<{ v: string[]; i: number; cuando: number }>({ v: [], i: -1, cuando: 0 });
  const caja = useRef<HTMLDivElement>(null), ultimo = useRef<string | null>(null), rango = useRef<Range | null>(null);
  const [activos, setActivos] = useState<Set<string>>(new Set());
  useEffect(() => { if (caja.current && value !== ultimo.current) { caja.current.innerHTML = aEditable(value); ultimo.current = value; rango.current = null; historia.current = { v: [value], i: 0, cuando: 0 }; } }, [value]);
  useEffect(() => {
    const f = () => {
      const s = window.getSelection();
      if (!s?.rangeCount || !caja.current?.contains(s.anchorNode)) return;
      rango.current = s.getRangeAt(0).cloneRange();
      setActivos(new Set(BOTONES.filter((b) => b.estado).map((b) => b.cmd).filter((c) => { try { return document.queryCommandState(c); } catch { return false; } })));
    };
    document.addEventListener("selectionchange", f); return () => document.removeEventListener("selectionchange", f);
  }, []);
  const guardar = () => { if (!caja.current) return; const v = deEditable(caja.current); if (v !== ultimo.current) { ultimo.current = v; apuntar(v); onChange(v); } };
  // Deshacer propio: el del navegador se pierde al meter fichas o pegar. Lo tecleado seguido cuenta como un paso.
  const apuntar = (v: string) => {
    const h = historia.current, seguido = ahora() - h.cuando < 700 && h.i > 0 && h.i === h.v.length - 1;
    h.v = [...h.v.slice(0, seguido ? h.i : h.i + 1), v].slice(-200); h.i = h.v.length - 1; h.cuando = ahora();
  };
  const mover = (d: -1 | 1) => {
    const h = historia.current, v = h.v[h.i + d]; if (v === undefined || !caja.current) return;
    const antes = [...caja.current.children].map((x) => x.outerHTML);
    h.i += d; h.cuando = 0; ultimo.current = v; caja.current.innerHTML = aEditable(v); onChange(v);
    const hijos = [...caja.current.children], donde = hijos.find((x, i) => x.outerHTML !== antes[i]) ?? hijos.at(-1), s = window.getSelection();
    caja.current.focus(); if (donde && s) { s.selectAllChildren(donde); s.collapseToEnd(); }
  };
  /** Vuelve a donde estaba el cursor (o al final si aún no se ha entrado). */
  const enfocar = () => {
    caja.current?.focus(); const s = window.getSelection(); if (!s || !caja.current) return;
    if (rango.current && caja.current.contains(rango.current.startContainer)) { s.removeAllRanges(); s.addRange(rango.current); } else { s.selectAllChildren(caja.current); s.collapseToEnd(); }
  };
  const orden = (cmd: string) => {
    if (cmd === "undo" || cmd === "redo") return mover(cmd === "undo" ? -1 : 1);
    enfocar();
    if (cmd === "titulo") { const s = window.getSelection(); if (s?.isCollapsed) { s.modify("move", "backward", "lineboundary"); s.modify("extend", "forward", "lineboundary"); } document.execCommand("justifyCenter"); if (!document.queryCommandState("bold")) document.execCommand("bold"); }
    else document.execCommand(cmd);
    guardar();
  };
  // Se escribe y onInput la vuelve ficha: metida directamente al final de una línea, Chrome la saca a otra.
  useImperativeHandle(ref, () => ({ meter: (k) => { enfocar(); document.execCommand("insertText", false, `{{${k}}}`); } }));
  /** Deja {{precio}}, escrito a mano o metido desde el panel, como ficha y el cursor detrás. */
  const fichas = () => {
    const s = window.getSelection(), n = s?.anchorNode; if (n?.nodeType !== 3) return;
    const m = VAR.exec(n.textContent ?? ""); if (!m) return;
    const resto = (n as Text).splitText(m.index); resto.deleteData(0, m[0].length); if (!resto.data.startsWith("\u200b")) resto.insertData(0, "\u200b");
    const x = document.createElement("template"); x.innerHTML = ficha(m[1].toLowerCase()); resto.before(x.content.firstElementChild!); s!.collapse(resto, 1);
  };
  /** Varios párrafos pegados: cada uno queda suelto, sin heredar la alineación del párrafo donde estaba el cursor. */
  const pegar = (t: string) => {
    const s = window.getSelection(), raiz = caja.current; if (!s?.rangeCount || !raiz) return;
    const r = s.getRangeAt(0), x = document.createElement("template"); x.innerHTML = aEditable(t); const ultimoNodo = x.content.lastChild!;
    const todo = r.toString().trim() === (raiz.textContent ?? "").trim();
    if (todo) raiz.replaceChildren(x.content);
    else {
      r.deleteContents();
      let b: Node | null = r.startContainer; while (b && b.parentNode !== raiz) b = b === raiz ? null : b.parentNode;
      if (!b) raiz.insertBefore(x.content, raiz.childNodes[r.startOffset] ?? null);
      else {
        r.setEndAfter(b); const resto = r.extractContents();
        (b as ChildNode).after(x.content, resto.textContent?.replace(CERO, "").trim() ? resto : "");
        if (!b.textContent?.replace(CERO, "").trim()) (b as ChildNode).remove();
      }
    }
    s.selectAllChildren(ultimoNodo); s.collapseToEnd(); guardar();
  };
  return (
    <div className="ct-editor">
      <div className="ct-barra" role="toolbar" aria-label="Formato">{BOTONES.map((b) => <button key={b.cmd} type="button" title={b.titulo} aria-label={b.titulo} aria-pressed={b.estado ? activos.has(b.cmd) : undefined} className={"b-" + b.cmd} onMouseDown={(e) => e.preventDefault()} onClick={() => orden(b.cmd)}>{b.t}</button>)}</div>
      <div ref={caja} className="ct-doc rico ct-area" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Texto del contrato"
        onInput={() => { fichas(); guardar(); }} onBlur={guardar}
        onKeyDown={(e) => { const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === "z" || k === "y")) { e.preventDefault(); mover(k === "y" || e.shiftKey ? 1 : -1); } }}
        onPaste={(e) => {
          e.preventDefault();
          const html = e.clipboardData.getData("text/html"), t = html ? limpiarPegado(html) : e.clipboardData.getData("text/plain");
          if (t.includes("\n")) pegar(t); else document.execCommand("insertText", false, (html ? new DOMParser().parseFromString(html, "text/html").body.textContent ?? "" : t).replace(/\s+/g, " "));
        }} />
    </div>
  );
}
