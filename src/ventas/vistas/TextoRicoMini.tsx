"use client";
// Caja de texto con formato pequeña (negrita, cursiva, subrayado, tachado, lista y enlace) para textos cortos
// que ve el lead, p. ej. en la página de confirmación. Guarda HTML limpio (textoRico).
import { useEffect, useRef } from "react";
import { htmlDe, limpiarHtml, soloTexto, textoAHtml } from "../textoRico";

const BOTONES: { c: string; t: React.ReactNode; title: string }[] = [
  { c: "bold", t: <b>B</b>, title: "Negrita" },
  { c: "italic", t: <i>I</i>, title: "Cursiva" },
  { c: "underline", t: <u>U</u>, title: "Subrayado" },
  { c: "strikeThrough", t: <s>S</s>, title: "Tachado" },
  { c: "insertUnorderedList", t: "•", title: "Lista" },
];

export function TextoRicoMini({ valor, onCambio, editor, vacio }: { valor: string; onCambio: (html: string) => void; editor: boolean; vacio?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const ultimo = useRef<string | null>(null);
  useEffect(() => {
    if (!ref.current || valor === ultimo.current) return;
    ref.current.innerHTML = htmlDe(valor);
    ultimo.current = valor;
  }, [valor]);
  const avisar = () => {
    if (!ref.current) return;
    const limpio = limpiarHtml(ref.current.innerHTML);
    const html = soloTexto(limpio) ? limpio : "";
    ultimo.current = html;
    onCambio(html);
  };
  const orden = (c: string, v?: string) => { ref.current?.focus(); document.execCommand(c, false, v); avisar(); };
  return (
    <div className="trm">
      {editor && <div className="trm-barra">
        {BOTONES.map((b) => <button key={b.c} type="button" title={b.title} aria-label={b.title} onMouseDown={(e) => e.preventDefault()} onClick={() => orden(b.c)}>{b.t}</button>)}
        <button type="button" title="Enlace" aria-label="Enlace" onMouseDown={(e) => e.preventDefault()} onClick={() => {
          const u = window.prompt("Dirección del enlace", "https://");
          if (u && /^(https?:|mailto:|tel:)/i.test(u.trim())) orden("createLink", u.trim());
        }}>🔗</button>
        <button type="button" title="Quitar formato" aria-label="Quitar formato" onMouseDown={(e) => e.preventDefault()} onClick={() => orden("removeFormat")}>⌫</button>
      </div>}
      <div ref={ref} className="trm-caja rico" contentEditable={editor} suppressContentEditableWarning data-vacio={vacio ?? ""}
        onInput={avisar} onBlur={avisar}
        onPaste={(e) => {
          e.preventDefault();
          const html = e.clipboardData.getData("text/html");
          document.execCommand("insertHTML", false, html ? limpiarHtml(html) : textoAHtml(e.clipboardData.getData("text/plain")));
          avisar();
        }} />
    </div>
  );
}
