"use client";
// El email tal como llega, para escribir directamente encima. Los textos se editan en su sitio; botones, imágenes y vídeos, en el panel.
import { useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { claro, encima, esTarjeta, FUENTES, pintor, TAMANOS, type Bloque, type Estilo, type Marca } from "../email";
import { deMuestra } from "../plantillas";
import { Icono, type NombreIcono } from "./Icono";
import { aEditable, aFichas, deEditable, limpiarPegado } from "./texto";

export const TIPOS: { t: Exclude<Bloque["t"], "estilo">; n: string; i: NombreIcono }[] = [
  { t: "titulo", n: "Título", i: "titulo" }, { t: "texto", n: "Texto", i: "texto" }, { t: "boton", n: "Botón", i: "boton" }, { t: "imagen", n: "Imagen", i: "imagen" },
  { t: "lado", n: "Imagen y texto", i: "lado" }, { t: "video", n: "Vídeo", i: "video" }, { t: "destacado", n: "Destacado", i: "destacado" }, { t: "testimonio", n: "Testimonio", i: "testimonio" },
  { t: "redes", n: "Redes", i: "redes" }, { t: "linea", n: "Separador", i: "linea" }, { t: "espacio", n: "Espacio", i: "espacio" },
];
export const nombreDe = (t: Bloque["t"]) => TIPOS.find((x) => x.t === t)?.n ?? "";

/** Texto que se escribe dentro del email. Solo se repinta si el valor llega de fuera (deshacer, plantilla…): si no, se perdería el cursor. */
export function Editable({ valor, una, pista, etiqueta, alCambiar, alElegir }: { valor: string; una?: boolean; pista: string; etiqueta: string; alCambiar: (t: string) => void; alElegir: (ficha: HTMLElement | null) => void }) {
  const ref = useRef<HTMLDivElement>(null), ultimo = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!; if (valor === ultimo.current) return;
    const dentro = document.activeElement === el; el.innerHTML = aEditable(valor, una); ultimo.current = valor;
    if (dentro) { const s = window.getSelection(); s?.selectAllChildren(el); s?.collapseToEnd(); }
  }, [valor, una]);
  const leer = () => { const el = ref.current!; aFichas(el); const t = deEditable(el, una); ultimo.current = t; alCambiar(t); };
  return <div ref={ref} className="ee-edit" contentEditable suppressContentEditableWarning role="textbox" aria-multiline={!una} aria-label={etiqueta} data-una={una || undefined} data-vacio={valor.trim() ? undefined : pista} spellCheck
    onInput={leer} onKeyDown={(e) => { if (una && e.key === "Enter") e.preventDefault(); }}
    onClick={(e) => { const f = (e.target as HTMLElement).closest<HTMLElement>("[data-var]"); alElegir(f); if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }}
    onPaste={(e) => {
      e.preventDefault(); const h = e.clipboardData.getData("text/html"), t = h ? limpiarPegado(h) : e.clipboardData.getData("text/plain").replace(/\r/g, "");
      if (una || !t.includes("\n")) document.execCommand("insertHTML", false, aEditable(t.replace(/\s*\n\s*/g, " "), true)); else document.execCommand("insertHTML", false, aEditable(t));
    }} />;
}

/** Hueco para una imagen: se pulsa o se suelta el archivo encima. */
export function Subir({ subir, children }: { subir: (f: File) => Promise<void>; children: ReactNode }) {
  const [oc, setOc] = useState(false), [sobre, setSobre] = useState(false);
  const va = async (f?: File) => { if (!f) return; setOc(true); await subir(f); setOc(false); };
  return <label className={"ee-subir" + (sobre ? " sobre" : "")} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setSobre(true); } }} onDragLeave={() => setSobre(false)} onDrop={(e) => { setSobre(false); if (e.dataTransfer.files[0]) { e.preventDefault(); e.stopPropagation(); void va(e.dataTransfer.files[0]); } }}>
    <input type="file" aria-label="Subir imagen" accept="image/png,image/jpeg,image/gif" disabled={oc} onChange={(e) => { void va(e.target.files?.[0]); e.target.value = ""; }} />{oc ? "Subiendo…" : children}</label>;
}

type Mandos = {
  sel: string | null; elegir: (id: string | null) => void; cambiar: (id: string, x: object, junta?: string) => void; mover: (id: string, d: number) => void; duplicar: (id: string) => void; quitar: (id: string) => void;
  /** Pone un bloque nuevo, o cambia uno de sitio, en esa posición. */ soltar: (que: string, en: number) => void; subir: (id: string, campo: "url" | "portada" | "foto", f: File) => Promise<void>; verDiseno: () => void; verAjustes: () => void; ficha: (f: HTMLElement | null) => void;
};
const D = { nombre: "Ana", email: "ana@ejemplo.com" };

export function Lienzo({ bloques, estilo, marca, m }: { bloques: Bloque[]; estilo: Estilo; marca: Marca; m: Mandos }) {
  const [menu, setMenu] = useState<number | null>(null), [linea, setLinea] = useState<number | null>(null), papel = useRef<HTMLDivElement>(null);
  const p = pintor(estilo, D), tarjeta = esTarjeta(estilo), letra = { fontFamily: FUENTES[estilo.fuente ?? "moderna"] }, suave = encima(p.fondo) === "#ffffff" ? "#d0d0d0" : "#6b6b6b";
  const lado = { izq: "left", centro: "center", der: "right" } as const;
  const sitio = (e: DragEvent) => { const xs = [...papel.current!.querySelectorAll<HTMLElement>("[data-b]")]; const i = xs.findIndex((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }); return i < 0 ? xs.length : i; };

  const dentro = (b: Bloque) => {
    const ed = (campo: string, valor: string, pista: string, una = false) => <Editable valor={valor} una={una} pista={pista} etiqueta={campo === "autor" ? "Quién lo dice" : nombreDe(b.t)} alCambiar={(t) => m.cambiar(b.id, { [campo]: t }, b.id + campo)} alElegir={m.ficha} />;
    const foto = (texto: string) => <Subir subir={(f) => m.subir(b.id, "url", f)}><Icono n="imagen" s={26} /><b>{texto}</b><small>JPG, PNG o GIF de menos de 2 MB</small></Subir>;
    if (b.t === "titulo") return <div style={{ ...letra, fontSize: TAMANOS[b.tam ?? "m"], lineHeight: 1.25, fontWeight: "bold", color: "#111", textAlign: lado[b.alin ?? "izq"] }}>{ed("texto", b.texto, "Escribe un título", true)}</div>;
    if (b.t === "texto") return ed("texto", b.texto, "Escribe aquí…");
    if (b.t === "destacado") return <div style={{ background: claro(p.color), borderLeft: `4px solid ${p.color}`, borderRadius: "0 8px 8px 0", padding: "18px 20px" }}>{ed("texto", b.texto, "Lo importante, en una frase")}</div>;
    if (b.t === "testimonio") return <div style={{ border: "1px solid #e3e3e3", borderRadius: 12, padding: "20px 22px" }}><div style={{ color: p.color, lineHeight: 1, marginBottom: 10 }}>★★★★★</div>{ed("texto", b.texto, "Lo que dice, con sus palabras")}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 14, fontSize: 14, fontWeight: "bold", color: "#111" }}>{b.foto && <img src={b.foto} alt="" style={{ width: 44, height: 44, borderRadius: 22, objectFit: "cover" }} />}<div style={{ flex: 1 }}>{ed("autor", b.autor, "Nombre y edad", true)}</div></div></div>;
    if (b.t === "lado") {
      // eslint-disable-next-line @next/next/no-img-element
      const i = <div className="ee-lado-i">{b.url ? <img src={b.url} alt={b.alt} style={{ width: "100%", borderRadius: 8, display: "block" }} /> : foto("Subir")}</div>, t = <div style={{ flex: 1 }}>{ed("texto", b.texto, "Texto al lado de la imagen")}</div>;
      return <div className="ee-lado">{b.der ? <>{t}{i}</> : <>{i}{t}</>}</div>;
    }
    if (b.t === "imagen" && !b.url) return foto("Sube una imagen o suéltala aquí");
    const x = p.bloque(deMuestra(b));
    return x ? <div className="ee-fijo" dangerouslySetInnerHTML={{ __html: x.html }} /> : null;
  };

  const anadir = (i: number) => <div className={"ee-entre" + (menu === i ? " ab" : "") + (linea === i ? " aqui" : "")}>
    <button type="button" aria-label="Añadir un bloque aquí" aria-expanded={menu === i} onClick={(e) => { e.stopPropagation(); setMenu(menu === i ? null : i); }}><Icono n={menu === i ? "cerrar" : "mas"} s={15} /></button>
    {menu === i && <div className="ee-menu"><Paleta elegir={(t) => { m.soltar(t, i); setMenu(null); }} /></div>}
  </div>;
  return <div className={"ee-hoja" + (tarjeta ? " tarjeta" : "")} style={{ background: p.fondo }} onClick={(e) => { if (e.target === e.currentTarget) m.elegir(null); }}
    onDragOver={(e) => { if (e.dataTransfer.types.includes("text/ee")) { e.preventDefault(); setLinea(sitio(e)); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setLinea(null); }}
    onDrop={(e) => { const q = e.dataTransfer.getData("text/ee"); setLinea(null); if (q) { e.preventDefault(); m.soltar(q, sitio(e)); } }}>
    <div className="ee-papel" ref={papel} style={{ ...letra, borderRadius: tarjeta ? 12 : 0 }}>
      {estilo.franja && <div style={{ background: p.color, height: 6, borderRadius: tarjeta ? "12px 12px 0 0" : 0 }} />}
      <div className="ee-papel-d">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {estilo.logo && <button type="button" className="ee-logo" style={{ textAlign: lado[estilo.logoAlin ?? "centro"] }} title="Cambiar el logo" onClick={m.verDiseno}><img src={estilo.logo} alt="Logo" style={{ width: estilo.logoAncho ?? 120 }} /></button>}
        {anadir(0)}
        {bloques.map((b, i) => <div key={b.id}>
          <div data-b={b.id} className={"ee-b" + (m.sel === b.id ? " sel" : "") + (b.t === "linea" ? " fino" : "")} onClick={() => m.elegir(b.id)} onFocus={() => { if (m.sel !== b.id) m.elegir(b.id); }}>
            <div className="ee-b-barra" onClick={(e) => e.stopPropagation()}>
              <span className="ee-asa" draggable title="Arrastra para cambiarlo de sitio" onDragStart={(e) => { e.dataTransfer.setData("text/ee", "#" + b.id); e.dataTransfer.effectAllowed = "move"; const el = (e.currentTarget as HTMLElement).closest<HTMLElement>("[data-b]"); if (el) e.dataTransfer.setDragImage(el, 20, 10); }}><Icono n="agarrar" s={15} />{nombreDe(b.t)}</span>
              <button type="button" className="ee-solo-movil" aria-label="Ajustes del bloque" onClick={m.verAjustes}><Icono n="ajustes" s={16} /></button>
              <button type="button" aria-label="Subir" title="Subir" disabled={!i} onClick={() => m.mover(b.id, -1)}><Icono n="subir" s={16} /></button>
              <button type="button" aria-label="Bajar" title="Bajar" disabled={i === bloques.length - 1} onClick={() => m.mover(b.id, 1)}><Icono n="bajar" s={16} /></button>
              <button type="button" aria-label="Duplicar" title="Duplicar" onClick={() => m.duplicar(b.id)}><Icono n="duplicar" s={16} /></button>
              <button type="button" aria-label="Quitar" title="Quitar" onClick={() => m.quitar(b.id)}><Icono n="borrar" s={16} /></button>
            </div>
            {dentro(b)}
          </div>{anadir(i + 1)}</div>)}
      </div>
      {!tarjeta && <Pie marca={marca} color={suave} />}
    </div>
    {tarjeta && <Pie marca={marca} color={suave} centro letra={letra} />}
  </div>;
}
const Pie = ({ marca, color, centro, letra }: { marca: Marca; color: string; centro?: boolean; letra?: object }) => <div className={"ee-pie" + (centro ? " c" : "")} style={{ color, ...letra }} title="Este pie sale solo: la ley obliga a poner quién escribe y cómo darse de baja.">{marca.remitente} · {marca.direccion}<br />Recibes este email porque te apuntaste con ana@ejemplo.com.<br /><u>Darme de baja</u></div>;

export const Paleta = ({ elegir }: { elegir: (t: string) => void }) => <div className="ee-paleta">{TIPOS.map((x) => <button key={x.t} type="button" draggable onDragStart={(e) => { e.dataTransfer.setData("text/ee", x.t); e.dataTransfer.effectAllowed = "copyMove"; }} onClick={(e) => { e.stopPropagation(); elegir(x.t); }}><Icono n={x.i} s={20} />{x.n}</button>)}</div>;
