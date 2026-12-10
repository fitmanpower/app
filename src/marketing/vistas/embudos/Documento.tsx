"use client";
// Documento completo de una edición (qué cambió, aprendizajes, guiones…). Editor sencillo tipo Notion:
// títulos, listas, tareas, citas, enlaces y separadores. Se guarda solo mientras escribes.
import { useEffect, useRef, useState } from "react";
import type { Edicion } from "../../embudos/logica";

const PERMITIDAS = new Set(["H1", "H2", "H3", "P", "DIV", "BR", "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "UL", "OL", "LI", "BLOCKQUOTE", "A", "HR", "SPAN", "INPUT", "LABEL"]);

/** Deja solo etiquetas de texto seguras (sin scripts, estilos ni atributos raros). */
export function limpiarHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const raiz = doc.body.firstElementChild as HTMLElement;
  const recorrer = (n: Element) => {
    for (const h of [...n.children]) {
      if (!PERMITIDAS.has(h.tagName)) { recorrer(h); h.replaceWith(...h.childNodes); continue; }
      if (h.tagName === "INPUT" && (h as HTMLInputElement).type !== "checkbox") { h.remove(); continue; }
      for (const a of [...h.attributes]) {
        const ok = (h.tagName === "A" && a.name === "href" && /^(https?:|mailto:)/i.test(a.value)) || (h.tagName === "INPUT" && (a.name === "type" || a.name === "checked")) || (h.tagName === "LI" && a.name === "class" && /^(tarea|hecha)$/.test(a.value)) || (h.tagName === "UL" && a.name === "class" && a.value === "tareas");
        if (!ok) h.removeAttribute(a.name);
      }
      if (h.tagName === "A") { h.setAttribute("target", "_blank"); h.setAttribute("rel", "noopener noreferrer"); }
      recorrer(h);
    }
  };
  recorrer(raiz);
  return raiz.innerHTML;
}

export const textoDe = (html: string) => {
  const d = new DOMParser().parseFromString(html.replace(/<\/(p|h\d|li|div|blockquote)>/g, "$&\n"), "text/html");
  return (d.body.textContent ?? "").replace(/\n{2,}/g, "\n").trim();
};

const aHtml = (txt: string) => txt.split("\n").map((l) => `<p>${l.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!) || "<br>"}</p>`).join("");

function Boton({ t, title, on }: { t: string; title: string; on: () => void }) {
  return <button type="button" title={title} onMouseDown={(e) => e.preventDefault()} onClick={on}>{t}</button>;
}

export default function Documento({ ed, editor, onCambiar, onCerrar }: {
  ed: Edicion; editor: boolean; onCambiar: (id: string, c: Partial<Edicion>) => Promise<void>; onCerrar: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const ultimo = useRef<string>("");
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [estado, setEstado] = useState<"" | "escribiendo" | "guardando" | "guardado">("");

  useEffect(() => {
    const inicial = limpiarHtml(ed.doc ?? (ed.notas ? aHtml(ed.notas) : ""));
    ultimo.current = inicial;
    if (caja.current) caja.current.innerHTML = inicial;
    try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch { /* navegador antiguo */ }
    if (editor) caja.current?.focus();
    // Solo al abrir: después manda lo que hay en el editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const guardar = async () => {
    if (temporizador.current) { clearTimeout(temporizador.current); temporizador.current = null; }
    if (!caja.current || !editor) return;
    const html = limpiarHtml(caja.current.innerHTML);
    if (html === ultimo.current) { setEstado((e) => (e === "escribiendo" ? "guardado" : e)); return; }
    ultimo.current = html;
    setEstado("guardando");
    await onCambiar(ed.id, { doc: html, notas: textoDe(html).slice(0, 500) });
    setEstado("guardado");
  };
  const alEscribir = () => {
    setEstado("escribiendo");
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(guardar, 1200);
  };
  const cerrar = async () => { await guardar(); onCerrar(); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") void cerrar(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const cmd = (c: string, v?: string) => { caja.current?.focus(); document.execCommand(c, false, v); alEscribir(); };
  const bloque = (t: string) => cmd("formatBlock", `<${t}>`);
  const enlace = () => {
    const url = window.prompt("Pega el enlace (https://…)");
    if (url && /^(https?:|mailto:)/i.test(url.trim())) cmd("createLink", url.trim());
  };
  const tareas = () => {
    cmd("insertHTML", `<ul class="tareas"><li class="tarea"><input type="checkbox">&nbsp;</li></ul>`);
  };

  // Atajos al escribir: «# » título, «## » subtítulo, «- » lista, «1. » numerada, «[] » tarea, «> » cita, «---» línea.
  const atajos = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      const sel = window.getSelection(); const nodo = sel?.anchorNode;
      const li = (nodo instanceof Element ? nodo : nodo?.parentElement)?.closest("li.tarea, li.hecha");
      if (li && !(li.textContent ?? "").trim()) { e.preventDefault(); cmd("insertParagraph"); return; }
      if (li && sel) {
        e.preventDefault();
        const nuevo = document.createElement("li"); nuevo.className = "tarea";
        const cb = document.createElement("input"); cb.type = "checkbox";
        const txt = document.createTextNode("\u00a0");
        nuevo.append(cb, txt); li.after(nuevo);
        const r = document.createRange(); r.setStart(txt, 1); r.collapse(true);
        sel.removeAllRanges(); sel.addRange(r);
        alEscribir(); return;
      }
    }
    if (e.key !== " " && e.key !== "-") return;
    const sel = window.getSelection(); const nodo = sel?.anchorNode;
    if (!sel || !nodo || nodo.nodeType !== Node.TEXT_NODE) return;
    const antes = (nodo.textContent ?? "").slice(0, sel.anchorOffset) + e.key;
    const reglas: [string, () => void][] = [
      ["# ", () => bloque("h1")], ["## ", () => bloque("h2")], ["### ", () => bloque("h3")],
      ["- ", () => cmd("insertUnorderedList")], ["* ", () => cmd("insertUnorderedList")], ["1. ", () => cmd("insertOrderedList")],
      ["[] ", tareas], ["> ", () => bloque("blockquote")], ["---", () => cmd("insertHorizontalRule")],
    ];
    const r = reglas.find(([p]) => antes === p);
    if (!r) return;
    e.preventDefault();
    nodo.textContent = (nodo.textContent ?? "").slice(sel.anchorOffset);
    r[1]();
  };
  const alPulsar = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t instanceof HTMLInputElement && t.type === "checkbox") {
      if (!editor) { e.preventDefault(); return; }
      const li = t.closest("li");
      if (t.checked) t.setAttribute("checked", ""); else t.removeAttribute("checked");
      li?.setAttribute("class", t.checked ? "hecha" : "tarea");
      alEscribir();
    }
  };

  return (
    <div className="doc-ovl" role="dialog" aria-label={`Documento de ${ed.nombre}`} onMouseDown={(e) => { if (e.target === e.currentTarget) void cerrar(); }}>
      <div className="doc-hoja">
        <header className="doc-cab">
          <span className="doc-tit">📄 {ed.nombre}</span>
          <span className="meta">{estado === "guardando" ? "Guardando…" : estado === "guardado" ? "Guardado ✓" : estado === "escribiendo" ? "…" : editor ? "Se guarda solo" : "Solo lectura"}</span>
          <span className="sp" />
          <button className="btn" type="button" onClick={() => void cerrar()}>Cerrar</button>
        </header>
        {editor && (
          <div className="doc-barra">
            <Boton t="Título" title="Título (escribe # y espacio)" on={() => bloque("h1")} />
            <Boton t="Subtítulo" title="Subtítulo (## y espacio)" on={() => bloque("h2")} />
            <Boton t="Texto" title="Texto normal" on={() => bloque("p")} />
            <i />
            <Boton t="B" title="Negrita (Ctrl+B)" on={() => cmd("bold")} />
            <Boton t="I" title="Cursiva (Ctrl+I)" on={() => cmd("italic")} />
            <Boton t="S" title="Tachado" on={() => cmd("strikeThrough")} />
            <i />
            <Boton t="• Lista" title="Lista (- y espacio)" on={() => cmd("insertUnorderedList")} />
            <Boton t="1. Lista" title="Lista numerada (1. y espacio)" on={() => cmd("insertOrderedList")} />
            <Boton t="☑ Tareas" title="Lista de tareas ([] y espacio)" on={tareas} />
            <Boton t="❝ Cita" title="Cita (> y espacio)" on={() => bloque("blockquote")} />
            <Boton t="🔗" title="Enlace" on={enlace} />
            <Boton t="―" title="Línea separadora (---)" on={() => cmd("insertHorizontalRule")} />
            <i />
            <Boton t="↶" title="Deshacer (Ctrl+Z)" on={() => cmd("undo")} />
          </div>
        )}
        <div ref={caja} className="doc-cuerpo" contentEditable={editor} suppressContentEditableWarning
          data-vacio={editor ? "Escribe aquí: qué cambió en esta edición, qué aprendiste, guiones, ideas… Usa # para títulos, - para listas y [] para tareas." : "Sin documento."}
          onInput={alEscribir} onBlur={() => void guardar()} onKeyDown={atajos} onClick={alPulsar}
          onPaste={(e) => {
            e.preventDefault();
            const html = e.clipboardData.getData("text/html");
            const txt = e.clipboardData.getData("text/plain");
            document.execCommand("insertHTML", false, html ? limpiarHtml(html) : aHtml(txt));
            alEscribir();
          }} />
      </div>
    </div>
  );
}
