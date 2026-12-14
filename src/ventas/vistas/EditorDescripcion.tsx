"use client";
// Página de reserva editada «en directo»: aviso arriba, logo, color principal y descripción
// se cambian sobre una copia de la página tal como la verá el lead.
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { COLOR_MARCA, LOGO_ANCHO, anchoLogo, type Apariencia } from "../logica";
import { esColor, htmlDe, limpiarHtml, soloTexto, textoAHtml } from "../textoRico";

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
const COLORES_TEXTO = ["#1d2433", "#667085", "#d92d20", "#f79009", "#f9b900", "#12b76a", "#0b63c5", "#7a5af8"];
const COLORES_MARCA = ["#f9b900", "#f79009", "#d92d20", "#e04f9e", "#7a5af8", "#0b63c5", "#0e9384", "#12b76a", "#1d2433"];
const FONDOS_AVISO = ["#fff7dd", "#fee4e2", "#d1fadf", "#d1e9ff", "#f4ebff", "#f2f4f7"];

function Boton({ t, title, on, activo }: { t: React.ReactNode; title: string; on: () => void; activo?: boolean }) {
  return <button type="button" title={title} aria-label={title} className={activo ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={on}>{t}</button>;
}
function Muestras({ colores, valor, onElegir, titulo }: { colores: string[]; valor?: string; onElegir: (c: string) => void; titulo: string }) {
  return (
    <span className="ed-muestras" role="group" aria-label={titulo}>
      {colores.map((c) => <button type="button" key={c} title={c} aria-label={c} className={valor?.toLowerCase() === c ? "on" : ""} style={{ background: c }} onMouseDown={(e) => e.preventDefault()} onClick={() => onElegir(c)} />)}
      <label className="ed-otro" title="Otro color"><input type="color" value={esColor(valor) && valor!.startsWith("#") && valor!.length === 7 ? valor : "#000000"} onChange={(e) => onElegir(e.target.value)} />+</label>
    </span>
  );
}

/** Caja de texto con formato. Avisa a la página de cuál tiene el foco (la barra actúa sobre esa). */
function Caja({ valor, onCambio, editor, vacio, clase, onFoco, estilo }: {
  estilo?: React.CSSProperties; valor: string; onCambio: (html: string) => void; editor: boolean; vacio: string; clase: string; onFoco: (el: HTMLDivElement) => void;
}) {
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
  const atajos = (e: React.KeyboardEvent) => {
    if (e.key !== " ") return;
    const sel = window.getSelection(); const nodo = sel?.anchorNode;
    if (!sel || !nodo || nodo.nodeType !== Node.TEXT_NODE) return;
    const antes = (nodo.textContent ?? "").slice(0, sel.anchorOffset);
    const c = antes === "-" || antes === "*" ? "insertUnorderedList" : antes === "1." ? "insertOrderedList" : null;
    if (!c) return;
    e.preventDefault();
    nodo.textContent = (nodo.textContent ?? "").slice(sel.anchorOffset);
    document.execCommand(c); avisar();
  };
  return (
    <div ref={ref} style={estilo} className={clase + " rico"} contentEditable={editor} suppressContentEditableWarning data-vacio={vacio}
      onFocus={() => ref.current && onFoco(ref.current)} onInput={avisar} onKeyDown={atajos} onBlur={avisar}
      onPaste={(e) => {
        e.preventDefault();
        const html = e.clipboardData.getData("text/html");
        document.execCommand("insertHTML", false, html ? limpiarHtml(html) : textoAHtml(e.clipboardData.getData("text/plain")));
        avisar();
      }} />
  );
}

export function EditorDescripcion({ valor, onCambio, apariencia, onApariencia, editor, duracion, slug, empresa, agenda }: {
  valor: string; onCambio: (html: string) => void; apariencia: Apariencia; onApariencia: (a: Apariencia) => void;
  editor: boolean; duracion: number; slug: string; empresa: string; agenda: string;
}) {
  const activa = useRef<HTMLDivElement | null>(null);
  const [marcas, setMarcas] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<"" | "color" | "enlace">("");
  const [url, setUrl] = useState("https://");
  const rango = useRef<Range | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const archivo = useRef<HTMLInputElement>(null);
  const ap = apariencia;
  const acento = esColor(ap.color) ? ap.color! : COLOR_MARCA;
  const setAp = (c: Partial<Apariencia>) => onApariencia({ ...ap, ...c });

  useEffect(() => {
    const leer = () => {
      const sel = window.getSelection();
      if (!activa.current || !sel?.anchorNode || !activa.current.contains(sel.anchorNode)) return;
      try {
        const b = String(document.queryCommandValue("formatBlock")).toLowerCase();
        setMarcas({ bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"), underline: document.queryCommandState("underline"),
          ul: document.queryCommandState("insertUnorderedList"), ol: document.queryCommandState("insertOrderedList"), h2: b === "h2", h3: b === "h3" });
      } catch { /* navegador antiguo */ }
    };
    document.addEventListener("selectionchange", leer);
    return () => document.removeEventListener("selectionchange", leer);
  }, []);

  const guardarSeleccion = () => {
    const sel = window.getSelection();
    rango.current = sel && sel.rangeCount && activa.current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
  };
  const volverSeleccion = () => {
    activa.current?.focus();
    const sel = window.getSelection();
    if (rango.current && sel) { sel.removeAllRanges(); sel.addRange(rango.current); }
  };
  const cmd = (c: string, v?: string) => {
    if (!activa.current) return;
    activa.current.focus();
    try { document.execCommand("styleWithCSS", false, "true"); } catch { /* */ }
    document.execCommand(c, false, v);
    activa.current.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const bloque = (t: "h2" | "h3" | "p") => cmd("formatBlock", `<${t}>`);
  const ponerColor = (c: string) => { volverSeleccion(); cmd("foreColor", c); setMenu(""); };
  const ponerEnlace = (quitar = false) => {
    volverSeleccion();
    const u = url.trim();
    if (quitar) cmd("unlink");
    else if (/^(https?:\/\/.+|mailto:.+|tel:.+)$/i.test(u)) {
      const sel = window.getSelection();
      if (sel?.isCollapsed) cmd("insertHTML", `<a href="${u.replace(/"/g, "%22")}">${u.replace(/[&<>]/g, "")}</a>&nbsp;`);
      else cmd("createLink", u);
    }
    setMenu("");
  };
  const subirLogo = async (f: File) => {
    setError("");
    if (!/^image\//.test(f.type) || f.size > 2_000_000) { setError("Usa una imagen (PNG, JPG, SVG o WebP) de menos de 2 MB."); return; }
    setSubiendo(true);
    const ext = (f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
    const ruta = `agendas/${empresa}/${agenda || "nuevo"}-${Date.now()}.${ext}`;
    const { error: e } = await supabase().storage.from("mkt-portadas").upload(ruta, f, { upsert: false, contentType: f.type });
    setSubiendo(false);
    if (e) { setError("No se pudo subir: " + e.message); return; }
    setAp({ logo: supabase().storage.from("mkt-portadas").getPublicUrl(ruta).data.publicUrl });
  };

  const dur = duracion >= 60 && duracion % 60 === 0 ? `${duracion / 60} h` : duracion > 60 ? `${Math.floor(duracion / 60)} h ${duracion % 60} min` : `${duracion} min`;
  const foco = (el: HTMLDivElement) => { activa.current = el; };

  return (
    <div className="ed-desc">
      <div className="ed-desc-cab">
        <span>Página de reserva <small>· así la verá el lead; escribe y cambia todo directamente encima</small></span>
        {slug && <a href={`/r/${slug}`} target="_blank" rel="noreferrer">Abrir la página real ↗</a>}
      </div>
      {editor && (
        <div className="ed-barra">
          <Boton t="Título" title="Título grande" activo={marcas.h2} on={() => bloque(marcas.h2 ? "p" : "h2")} />
          <Boton t="Subtítulo" title="Subtítulo" activo={marcas.h3} on={() => bloque(marcas.h3 ? "p" : "h3")} />
          <i />
          <Boton t={<b>B</b>} title="Negrita (Ctrl+B)" activo={marcas.bold} on={() => cmd("bold")} />
          <Boton t={<i>I</i>} title="Cursiva (Ctrl+I)" activo={marcas.italic} on={() => cmd("italic")} />
          <Boton t={<u>U</u>} title="Subrayado (Ctrl+U)" activo={marcas.underline} on={() => cmd("underline")} />
          <Boton t={<span className="ed-a">A</span>} title="Color del texto marcado" activo={menu === "color"} on={() => { guardarSeleccion(); setMenu(menu === "color" ? "" : "color"); }} />
          <i />
          <Boton t="• Lista" title="Lista con puntos (escribe - y espacio)" activo={marcas.ul} on={() => cmd("insertUnorderedList")} />
          <Boton t="1. Lista" title="Lista numerada (escribe 1. y espacio)" activo={marcas.ol} on={() => cmd("insertOrderedList")} />
          <i />
          <Boton t="🔗 Enlace" title="Poner o cambiar un enlace en el texto marcado" activo={menu === "enlace"} on={() => {
            guardarSeleccion();
            const n = window.getSelection()?.anchorNode;
            setUrl((n instanceof Element ? n : n?.parentElement)?.closest("a")?.getAttribute("href") ?? "https://");
            setMenu(menu === "enlace" ? "" : "enlace");
          }} />
          <Boton t="Quitar formato" title="Quitar negrita, color… del texto marcado" on={() => { cmd("removeFormat"); bloque("p"); }} />
        </div>
      )}
      {menu === "color" && <div className="ed-sub"><span>Color del texto:</span><Muestras titulo="Color del texto" colores={COLORES_TEXTO} onElegir={ponerColor} /></div>}
      {menu === "enlace" && (
        <div className="ed-sub">
          <input autoFocus type="url" value={url} placeholder="https://…" onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ponerEnlace(); } if (e.key === "Escape") setMenu(""); }} />
          <button type="button" className="btn primario" onClick={() => ponerEnlace()}>Poner</button>
          <button type="button" className="btn" onClick={() => ponerEnlace(true)}>Quitar enlace</button>
          <button type="button" className="btn" onClick={() => setMenu("")}>Cancelar</button>
        </div>
      )}

      <div className={"ed-lienzo" + (editor ? "" : " sola")} style={{ "--acento": acento } as React.CSSProperties}>
        {ap.aviso !== undefined ? (
          <div className="ed-aviso-z">
            <Caja clase="ed-aviso" estilo={{ background: esColor(ap.aviso_fondo) ? ap.aviso_fondo : "#fff7dd" }} valor={ap.aviso} onCambio={(h) => setAp({ aviso: h })} editor={editor} onFoco={foco}
              vacio="Aviso arriba: un título, un disclaimer, «Lee esto antes de reservar»…" />
            {editor && <div className="ed-aviso-op">
              <span>Fondo:</span><Muestras titulo="Fondo del aviso" colores={FONDOS_AVISO} valor={ap.aviso_fondo ?? "#fff7dd"} onElegir={(c) => setAp({ aviso_fondo: c })} />
              <button type="button" className="ed-link" onClick={() => { const n = { ...ap }; delete n.aviso; delete n.aviso_fondo; onApariencia(n); }}>Quitar aviso</button>
            </div>}
          </div>
        ) : editor && <button type="button" className="ed-mas" onClick={() => setAp({ aviso: "" })}>+ Añadir un aviso o título arriba de la página</button>}

        <div className="ed-vista">
          <div className="ed-izq">
            <div className="ed-logo-z">
              <div className="ed-logo-caja" style={{ width: anchoLogo(ap.logo_ancho) }}>
                <img className="ed-logo" src={ap.logo || LOGO} alt="" />
                {editor && <span className="ed-logo-tir" title="Arrastra para cambiar el tamaño" onPointerDown={(e) => {
                  e.preventDefault();
                  const x0 = e.clientX, w0 = anchoLogo(ap.logo_ancho), el = e.currentTarget;
                  el.setPointerCapture(e.pointerId);
                  const mover = (ev: PointerEvent) => setAp({ logo_ancho: anchoLogo(w0 + ev.clientX - x0) });
                  const soltar = () => { el.removeEventListener("pointermove", mover); el.removeEventListener("pointerup", soltar); };
                  el.addEventListener("pointermove", mover); el.addEventListener("pointerup", soltar);
                }} />}
              </div>
              {editor && <label className="ed-logo-tam">Tamaño
                <input type="range" min={LOGO_ANCHO.min} max={LOGO_ANCHO.max} value={anchoLogo(ap.logo_ancho)} onChange={(e) => setAp({ logo_ancho: Number(e.target.value) })} />
                <span>{anchoLogo(ap.logo_ancho)} px</span></label>}
              {editor && <div className="ed-logo-op">
                <button type="button" className="ed-link" disabled={subiendo} onClick={() => archivo.current?.click()}>{subiendo ? "Subiendo…" : "Cambiar logo"}</button>
                {ap.logo && <button type="button" className="ed-link" onClick={() => { const n = { ...ap }; delete n.logo; onApariencia(n); }}>Usar el de FitManPower</button>}
                <input ref={archivo} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void subirLogo(f); }} />
              </div>}
            </div>
            <div className="ed-det"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg><span>{dur}</span></div>
            <div className="ed-det"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg><span>Día y hora que elija</span></div>
            <Caja clase="ed-texto" valor={valor} onCambio={onCambio} editor={editor} onFoco={foco}
              vacio="Escribe aquí lo que verá el lead: qué va a pasar en la llamada, cómo prepararse…" />
          </div>
          <div className="ed-der">
            <b>Seleccione la Fecha &amp; Hora</b>
            <div className="ed-mini">
              {Array.from({ length: 14 }, (_, i) => <span key={i} className={i === 4 ? "on" : i % 3 ? "" : "off"}>{i + 10}</span>)}
            </div>
            <div className="ed-horas"><span>10:00</span><span className="on">11:30</span><span>13:00</span></div>
            {editor && <div className="ed-color"><span>Color principal:</span><Muestras titulo="Color principal" colores={COLORES_MARCA} valor={acento} onElegir={(c) => setAp({ color: c })} /></div>}
          </div>
        </div>
      </div>
      {error && <p className="ed-error">{error}</p>}
    </div>
  );
}
