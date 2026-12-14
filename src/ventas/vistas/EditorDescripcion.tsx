"use client";
// Descripción del calendario: se edita directamente sobre una copia del panel izquierdo
// de la página de reserva (logo, duración, fecha), con barra de formato.
import { useEffect, useRef, useState } from "react";
import { htmlDe, limpiarHtml, soloTexto, textoAHtml } from "../textoRico";

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;

function Boton({ t, title, on, activo }: { t: React.ReactNode; title: string; on: () => void; activo?: boolean }) {
  return <button type="button" title={title} aria-label={title} className={activo ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={on}>{t}</button>;
}

export function EditorDescripcion({ valor, onCambio, editor, duracion, slug }: {
  valor: string; onCambio: (html: string) => void; editor: boolean; duracion: number; slug: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const ultimo = useRef<string>("");
  const [marcas, setMarcas] = useState<Record<string, boolean>>({});
  const [enlace, setEnlace] = useState<{ url: string; rango: Range | null } | null>(null);

  // Pinta el valor cuando cambia desde fuera (abrir otro calendario); mientras escribes manda la caja.
  useEffect(() => {
    if (!caja.current || valor === ultimo.current) return;
    const html = htmlDe(valor);
    caja.current.innerHTML = html;
    ultimo.current = valor;
  }, [valor]);

  const avisar = () => {
    if (!caja.current) return;
    const limpio = limpiarHtml(caja.current.innerHTML);
    const html = soloTexto(limpio) ? limpio : "";
    ultimo.current = html;
    onCambio(html);
  };
  const leerMarcas = () => {
    try {
      setMarcas({ bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"), underline: document.queryCommandState("underline"),
        ul: document.queryCommandState("insertUnorderedList"), ol: document.queryCommandState("insertOrderedList") });
    } catch { /* navegador antiguo */ }
  };
  const cmd = (c: string, v?: string) => { caja.current?.focus(); document.execCommand(c, false, v); avisar(); leerMarcas(); };

  const pedirEnlace = () => {
    const sel = window.getSelection();
    const rango = sel && sel.rangeCount && caja.current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    const a = (sel?.anchorNode instanceof Element ? sel.anchorNode : sel?.anchorNode?.parentElement)?.closest("a");
    setEnlace({ url: a?.getAttribute("href") ?? "https://", rango });
  };
  const ponerEnlace = (quitar = false) => {
    if (!enlace) return;
    const url = enlace.url.trim();
    caja.current?.focus();
    const sel = window.getSelection();
    if (enlace.rango && sel) { sel.removeAllRanges(); sel.addRange(enlace.rango); }
    if (quitar) cmd("unlink");
    else if (/^(https?:\/\/.+|mailto:.+|tel:.+)$/i.test(url)) {
      if (sel && sel.isCollapsed) cmd("insertHTML", `<a href="${url.replace(/"/g, "%22")}">${url.replace(/[&<>]/g, "")}</a>&nbsp;`);
      else cmd("createLink", url);
    }
    setEnlace(null);
  };

  // Atajos: «- » lista, «1. » lista numerada.
  const atajos = (e: React.KeyboardEvent) => {
    if (e.key !== " ") return;
    const sel = window.getSelection(); const nodo = sel?.anchorNode;
    if (!sel || !nodo || nodo.nodeType !== Node.TEXT_NODE) return;
    const antes = (nodo.textContent ?? "").slice(0, sel.anchorOffset);
    const c = antes === "-" || antes === "*" ? "insertUnorderedList" : antes === "1." ? "insertOrderedList" : null;
    if (!c) return;
    e.preventDefault();
    nodo.textContent = (nodo.textContent ?? "").slice(sel.anchorOffset);
    cmd(c);
  };

  const dur = duracion >= 60 && duracion % 60 === 0 ? `${duracion / 60} h` : duracion > 60 ? `${Math.floor(duracion / 60)} h ${duracion % 60} min` : `${duracion} min`;

  return (
    <div className="ed-desc">
      <div className="ed-desc-cab">
        <span>Descripción <small>· así la verá el lead; escribe directamente encima</small></span>
        {slug && <a href={`/r/${slug}`} target="_blank" rel="noreferrer">Abrir la página real ↗</a>}
      </div>
      {editor && (
        <div className="ed-barra">
          <Boton t={<b>B</b>} title="Negrita (Ctrl+B)" activo={marcas.bold} on={() => cmd("bold")} />
          <Boton t={<i>I</i>} title="Cursiva (Ctrl+I)" activo={marcas.italic} on={() => cmd("italic")} />
          <Boton t={<u>U</u>} title="Subrayado (Ctrl+U)" activo={marcas.underline} on={() => cmd("underline")} />
          <i />
          <Boton t="• Lista" title="Lista con puntos (escribe - y espacio)" activo={marcas.ul} on={() => cmd("insertUnorderedList")} />
          <Boton t="1. Lista" title="Lista numerada (escribe 1. y espacio)" activo={marcas.ol} on={() => cmd("insertOrderedList")} />
          <i />
          <Boton t="🔗 Enlace" title="Poner o cambiar un enlace en el texto marcado" on={pedirEnlace} />
          <Boton t="Quitar formato" title="Quitar negrita, cursiva… del texto marcado" on={() => cmd("removeFormat")} />
        </div>
      )}
      {enlace && (
        <div className="ed-enlace">
          <input autoFocus type="url" value={enlace.url} placeholder="https://…" onChange={(e) => setEnlace({ ...enlace, url: e.target.value })}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ponerEnlace(); } if (e.key === "Escape") setEnlace(null); }} />
          <button type="button" className="btn primario" onClick={() => ponerEnlace()}>Poner</button>
          <button type="button" className="btn" onClick={() => ponerEnlace(true)}>Quitar enlace</button>
          <button type="button" className="btn" onClick={() => setEnlace(null)}>Cancelar</button>
        </div>
      )}
      <div className={"ed-vista" + (editor ? "" : " sola")}>
        <div className="ed-izq">
          <img className="ed-logo" src={LOGO} alt="" />
          <div className="ed-det"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg><span>{dur}</span></div>
          <div className="ed-det"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg><span>Día y hora que elija</span></div>
          <div ref={caja} className="ed-texto rico" contentEditable={editor} suppressContentEditableWarning
            data-vacio="Escribe aquí lo que verá el lead: qué va a pasar en la llamada, cómo prepararse…"
            onInput={avisar} onKeyUp={leerMarcas} onMouseUp={leerMarcas} onKeyDown={atajos}
            onPaste={(e) => {
              e.preventDefault();
              const html = e.clipboardData.getData("text/html");
              document.execCommand("insertHTML", false, html ? limpiarHtml(html) : textoAHtml(e.clipboardData.getData("text/plain")));
              avisar();
            }} />
        </div>
        <div className="ed-der" aria-hidden><b>Seleccione la Fecha &amp; Hora</b><div className="ed-cal" /></div>
      </div>
    </div>
  );
}
