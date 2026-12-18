"use client";
// Cuadro de texto con barra de formato (negrita, cursiva, subrayado, tachado, viñetas, numeración,
// alineación y enlaces). Se ve como queda y guarda el texto con marcas sencillas (ver ../rico.tsx).
import { useEffect, useRef, useState } from "react";
import { aHtml, deHtml } from "../rico";

type Props = { value: string; onChange: (v: string) => void; filas?: number; placeholder?: string };

const BOTONES: { cmd: string; t: string; titulo: string; estado?: boolean }[] = [
  { cmd: "bold", t: "B", titulo: "Negrita (Ctrl+B)", estado: true },
  { cmd: "italic", t: "I", titulo: "Cursiva (Ctrl+I)", estado: true },
  { cmd: "underline", t: "U", titulo: "Subrayado (Ctrl+U)", estado: true },
  { cmd: "strikeThrough", t: "S", titulo: "Tachado", estado: true },
  { cmd: "|", t: "", titulo: "" },
  { cmd: "insertUnorderedList", t: "•", titulo: "Viñetas", estado: true },
  { cmd: "insertOrderedList", t: "1.", titulo: "Lista numerada", estado: true },
  { cmd: "outdent", t: "⇤", titulo: "Subir un nivel (Mayús+Tab)" },
  { cmd: "indent", t: "⇥", titulo: "Bajar un nivel / sublista (Tab)" },
  { cmd: "|", t: "", titulo: "" },
  { cmd: "justifyLeft", t: "izq", titulo: "Alinear a la izquierda", estado: true },
  { cmd: "justifyCenter", t: "centro", titulo: "Centrar", estado: true },
  { cmd: "justifyRight", t: "der", titulo: "Alinear a la derecha", estado: true },
  { cmd: "justifyFull", t: "just", titulo: "Justificar", estado: true },
  { cmd: "|", t: "", titulo: "" },
  { cmd: "link", t: "🔗", titulo: "Enlace" },
  { cmd: "removeFormat", t: "✕", titulo: "Quitar formato" },
];

function Icono({ k }: { k: string }) {
  const l = (y: number, x1: number, x2: number) => <line x1={x1} y1={y} x2={x2} y2={y} />;
  const svg = (h: React.ReactNode) => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">{h}</svg>;
  if (k === "izq") return svg(<>{l(3, 2, 14)}{l(6.5, 2, 10)}{l(10, 2, 14)}{l(13.5, 2, 9)}</>);
  if (k === "centro") return svg(<>{l(3, 2, 14)}{l(6.5, 4, 12)}{l(10, 2, 14)}{l(13.5, 5, 11)}</>);
  if (k === "der") return svg(<>{l(3, 2, 14)}{l(6.5, 6, 14)}{l(10, 2, 14)}{l(13.5, 7, 14)}</>);
  if (k === "just") return svg(<>{l(3, 2, 14)}{l(6.5, 2, 14)}{l(10, 2, 14)}{l(13.5, 2, 14)}</>);
  return <>{k}</>;
}

export function EditorRico({ value, onChange, filas = 3, placeholder }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const ultimo = useRef<string | null>(null);
  const [activos, setActivos] = useState<Set<string>>(new Set());

  // Carga el texto guardado (y cuando cambia desde fuera, p. ej. al cambiar de pregunta).
  useEffect(() => {
    if (!ref.current || value === ultimo.current) return;
    ref.current.innerHTML = aHtml(value ?? "");
    ultimo.current = value;
  }, [value]);

  const guardar = () => {
    if (!ref.current) return;
    const v = deHtml(ref.current);
    ultimo.current = v;
    if (v !== value) onChange(v);
  };
  const leerEstado = () => {
    const s = new Set<string>();
    for (const b of BOTONES) if (b.estado) try { if (document.queryCommandState(b.cmd)) s.add(b.cmd); } catch { /* sin soporte */ }
    setActivos(s);
  };
  useEffect(() => {
    const f = () => { if (ref.current && document.activeElement === ref.current) leerEstado(); };
    document.addEventListener("selectionchange", f);
    return () => document.removeEventListener("selectionchange", f);
  }, []);

  const aplicar = (cmd: string) => {
    ref.current?.focus();
    if (cmd === "link") {
      const url = window.prompt("Dirección del enlace (https://…)", "https://");
      if (!url || !/^(https?:\/\/|mailto:)\S+$/.test(url.trim())) return;
      const sel = window.getSelection();
      if (sel && sel.isCollapsed) document.execCommand("insertHTML", false, `<a href="${url.trim().replace(/"/g, "%22")}">${url.trim().replace(/</g, "&lt;")}</a>`);
      else document.execCommand("createLink", false, url.trim());
    } else if (cmd === "removeFormat") {
      document.execCommand("removeFormat");
      document.execCommand("unlink");
    } else document.execCommand(cmd);
    guardar(); leerEstado();
  };

  return (
    <div className="frm-rico">
      <div className="frm-rico-barra" role="toolbar" aria-label="Formato del texto">
        {BOTONES.map((b, i) => b.cmd === "|" ? <span key={i} className="frm-rico-sep" /> : (
          <button key={b.cmd} type="button" title={b.titulo} aria-label={b.titulo} aria-pressed={b.estado ? activos.has(b.cmd) : undefined}
            className={"frm-rico-b b-" + b.cmd + (activos.has(b.cmd) ? " on" : "")}
            onMouseDown={(e) => e.preventDefault()} onClick={() => aplicar(b.cmd)}><Icono k={b.t} /></button>
        ))}
      </div>
      <div ref={ref} className="frm-rico-area" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true"
        data-placeholder={placeholder ?? ""} style={{ minHeight: `${Math.max(2, filas) * 1.5 + 1}em` }}
        onInput={guardar} onBlur={guardar} onKeyUp={leerEstado} onMouseUp={leerEstado}
        onKeyDown={(e) => {
          // Tab dentro de una lista = subnivel; Mayús+Tab = vuelve al nivel de arriba.
          if (e.key !== "Tab") return;
          const n = window.getSelection()?.anchorNode;
          const li = (n?.nodeType === 1 ? (n as Element) : n?.parentElement)?.closest("li");
          if (!li || !ref.current?.contains(li)) return;
          e.preventDefault();
          document.execCommand(e.shiftKey ? "outdent" : "indent");
          guardar();
        }}
        onPaste={(e) => {
          // Al pegar se quita el formato de fuera (Word, webs…) para no meter estilos raros.
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }} />
    </div>
  );
}
