"use client";
// Editor de documentos por bloques (como Notion): Intro crea un bloque nuevo, «/» abre el menú de bloques,
// atajos de Markdown al empezar a escribir («# », «- », «1. », «[] », «> », «---»), Tab sangra las listas,
// arrastrar ⋮⋮ para ordenar, y al seleccionar texto sale la barra de formato (negrita, cursiva, subrayado, tachado, enlace).
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { supabase } from "@/lib/supabase";
import { EditorRico } from "@/formularios/vistas/EditorRico";
import { EnLinea, Rico, lineaDeHtml, lineaHtml } from "@/formularios/rico";
import { bloque, esDeTexto, incrustar, TIPOS_BLOQUE, type Bloque, type TipoBloque } from "./bloques";
import { idDePantalla, VideoEnDoc } from "@/pantallas/VideoEnDoc";

export type DocEnlazable = { id: string; titulo: string; icono?: string | null; ico: string };
type Donde = "ini" | "fin" | { desdeFin: number };
type Foco = { id: string; donde: Donde; n: number } | null;
type Menu = { id: string; q: string; sel: number } | null;

const ICONOS_AVISO = ["💡", "⚠️", "✅", "❗", "🎯", "📌", "ℹ️", "🔥", "⏱"];
const COLORES: NonNullable<Bloque["color"]>[] = ["y", "b", "g", "r", "gris"];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// ─────────────────────────────── cursor

function caretEn(el: HTMLElement, lado: "ini" | "fin"): boolean {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !sel.isCollapsed) return false;
  const r = sel.getRangeAt(0).cloneRange();
  const t = document.createRange();
  t.selectNodeContents(el);
  if (lado === "ini") t.setEnd(r.startContainer, r.startOffset); else t.setStart(r.endContainer, r.endOffset);
  return t.toString().length === 0 && !(lado === "fin" ? t.cloneContents().querySelector("br") : null);
}
function ponerCaret(el: HTMLElement, donde: Donde) {
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  if (donde === "ini" || donde === "fin") { r.selectNodeContents(el); r.collapse(donde === "ini"); }
  else {
    // A tantos caracteres del final (al juntar dos bloques, el cursor queda en la unión).
    let falta = Math.max(0, (el.textContent ?? "").length - donde.desdeFin);
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n: Node | null = w.nextNode(), puesto = false;
    while (n) {
      const l = (n.textContent ?? "").length;
      if (falta <= l) { r.setStart(n, falta); r.collapse(true); puesto = true; break; }
      falta -= l; n = w.nextNode();
    }
    if (!puesto) { r.selectNodeContents(el); r.collapse(false); }
  }
  sel.removeAllRanges();
  sel.addRange(r);
}

// ─────────────────────────────── texto editable de un bloque

function Editable({ valor, onCambio, onTecla, placeholder, foco, onFocoHecho, className }: {
  valor: string; onCambio: (v: string, crudo: string) => void; onTecla: (e: KeyboardEvent<HTMLDivElement>, el: HTMLDivElement) => void;
  placeholder?: string; foco: Foco; onFocoHecho: () => void; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const ultimo = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!ref.current || valor === ultimo.current) return;
    ref.current.innerHTML = lineaHtml(valor);
    ultimo.current = valor;
  }, [valor]);
  useLayoutEffect(() => {
    if (!foco || !ref.current) return;
    ponerCaret(ref.current, foco.donde);
    onFocoHecho();
  }, [foco, onFocoHecho]);
  return (
    <div ref={ref} className={"sis-b-txt" + (className ? " " + className : "")} contentEditable suppressContentEditableWarning role="textbox"
      data-ph={placeholder ?? ""}
      onInput={() => { const el = ref.current!; const v = lineaDeHtml(el); ultimo.current = v; onCambio(v, (el.textContent ?? "").replace(/\u00a0/g, " ")); }}
      onKeyDown={(e) => onTecla(e, ref.current!)}
      onPaste={(e) => {
        // Pegar sin el formato de fuera. Si se pegan varias líneas, cada una va a su bloque (lo hace el padre con onTecla «pegar»).
        e.preventDefault();
        const t = e.clipboardData.getData("text/plain").replace(/\r/g, "");
        if (t.includes("\n")) { (e as unknown as { pegado?: string }).pegado = t; onTecla(e as unknown as KeyboardEvent<HTMLDivElement>, ref.current!); return; }
        document.execCommand("insertText", false, t);
      }} />
  );
}

// ─────────────────────────────── barra de formato al seleccionar

function BarraFormato({ raiz }: { raiz: React.RefObject<HTMLDivElement | null> }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const f = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount || !raiz.current) { setPos(null); return; }
      const n = sel.anchorNode;
      const el = (n?.nodeType === 1 ? (n as Element) : n?.parentElement)?.closest(".sis-b-txt");
      if (!el || !raiz.current.contains(el)) { setPos(null); return; }
      const r = sel.getRangeAt(0).getBoundingClientRect(), base = raiz.current.getBoundingClientRect();
      setPos({ x: r.left - base.left + r.width / 2, y: r.top - base.top });
    };
    document.addEventListener("selectionchange", f);
    return () => document.removeEventListener("selectionchange", f);
  }, [raiz]);
  if (!pos) return null;
  const cmd = (c: string) => {
    if (c === "link") {
      const url = window.prompt("Dirección del enlace (https://…)", "https://");
      if (!url || !/^(https?:\/\/|mailto:)\S+$/.test(url.trim())) return;
      document.execCommand("createLink", false, url.trim());
    } else document.execCommand(c);
  };
  return (
    <div className="sis-barra-f" style={{ left: pos.x, top: pos.y }} onMouseDown={(e) => e.preventDefault()}>
      <button type="button" onClick={() => cmd("bold")} title="Negrita (Ctrl+B)"><b>B</b></button>
      <button type="button" onClick={() => cmd("italic")} title="Cursiva (Ctrl+I)"><i>I</i></button>
      <button type="button" onClick={() => cmd("underline")} title="Subrayado (Ctrl+U)"><u>U</u></button>
      <button type="button" onClick={() => cmd("strikeThrough")} title="Tachado"><s>S</s></button>
      <button type="button" onClick={() => cmd("link")} title="Enlace">🔗</button>
      <button type="button" onClick={() => { document.execCommand("removeFormat"); document.execCommand("unlink"); }} title="Quitar formato">✕</button>
    </div>
  );
}

// ─────────────────────────────── editor

const ATAJOS: [RegExp, TipoBloque, Partial<Bloque>?][] = [
  [/^###\s/, "h3"], [/^##\s/, "h2"], [/^#\s/, "h1"], [/^[-*•]\s/, "ul"], [/^1[.)]\s/, "ol"],
  [/^\[x\]\s/i, "todo", { ok: true }], [/^\[\s?\]\s/, "todo"], [/^>\s/, "cita"], [/^!\s/, "aviso"], [/^>>\s/, "toggle"],
];

export function EditorBloques({ valor, onChange, soloLectura, empresaId, docs }: {
  valor: Bloque[]; onChange: (b: Bloque[]) => void; soloLectura?: boolean; empresaId: string; docs: DocEnlazable[];
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const actual = useRef(valor);
  useLayoutEffect(() => { actual.current = valor; }, [valor]);
  const [foco, setFoco] = useState<Foco>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [opc, setOpc] = useState<string | null>(null);
  const [arrastra, setArrastra] = useState<string | null>(null);
  const [destino, setDestino] = useState<{ id: string; antes: boolean } | null>(null);
  const contador = useRef(0);
  const enfocar = (id: string, donde: Donde) => setFoco({ id, donde, n: ++contador.current });
  const focoHecho = useMemo(() => () => setFoco(null), []);

  if (soloLectura) return <VerBloques bloques={valor} docs={docs} />;

  const poner = (bs: Bloque[]) => { actual.current = bs; onChange(bs); };
  const idx = (id: string) => actual.current.findIndex((b) => b.id === id);
  const cambiar = (id: string, x: Partial<Bloque>) => poner(actual.current.map((b) => (b.id === id ? { ...b, ...x } : b)));
  const insertarTras = (id: string | null, nuevos: Bloque[], donde: Donde = "ini") => {
    const bs = [...actual.current], i = id ? idx(id) : bs.length - 1;
    bs.splice(i + 1, 0, ...nuevos);
    poner(bs);
    const ult = nuevos[nuevos.length - 1];
    if (esDeTexto(ult.t)) enfocar(ult.id, donde);
  };
  const quitar = (id: string, enfocarAnterior = true) => {
    const i = idx(id), bs = actual.current.filter((b) => b.id !== id);
    poner(bs);
    if (enfocarAnterior) { const ant = [...bs.slice(0, i)].reverse().find((b) => esDeTexto(b.t)); if (ant) enfocar(ant.id, "fin"); }
  };
  const mover = (id: string, a: string, antes: boolean) => {
    if (id === a) return;
    const b = actual.current.find((x) => x.id === id);
    if (!b) return;
    const bs = actual.current.filter((x) => x.id !== id);
    const j = bs.findIndex((x) => x.id === a);
    bs.splice(antes ? j : j + 1, 0, b);
    poner(bs);
  };
  const convertir = (id: string, t: TipoBloque) => {
    const b = actual.current.find((x) => x.id === id);
    if (!b) return;
    const extra: Partial<Bloque> = t === "aviso" ? { ico: b.ico ?? "💡", color: b.color ?? "y" } : t === "toggle" ? { cuerpo: b.cuerpo ?? "" } : {};
    const texto = esDeTexto(t) || t === "codigo" ? b.x : "";
    cambiar(id, { t, x: texto, ...extra });
    if (t === "sep") insertarTras(id, [bloque("p")]);
    else if (esDeTexto(t)) enfocar(id, "fin");
  };

  const opciones = menu ? TIPOS_BLOQUE.filter((o) => !menu.q || norm(o.nombre + " " + o.claves).includes(norm(menu.q))) : [];
  const elegir = (t: TipoBloque) => { if (!menu) return; const id = menu.id; setMenu(null); cambiar(id, { x: "" }); convertir(id, t); };

  const tecla = (b: Bloque) => (e: KeyboardEvent<HTMLDivElement>, el: HTMLDivElement) => {
    const pegado = (e as unknown as { pegado?: string }).pegado;
    if (pegado !== undefined) {
      // Varias líneas pegadas: la primera se queda aquí y el resto, cada una en un bloque (los «- » y «1. » se respetan).
      const ls = pegado.split("\n");
      document.execCommand("insertText", false, ls[0]);
      const nuevos = ls.slice(1).filter((l, i, a) => l.trim() || i < a.length - 1).map((l) => {
        const at = ATAJOS.find(([re]) => re.test(l));
        return at ? bloque(at[1], l.replace(at[0], ""), at[2]) : bloque("p", l);
      });
      if (nuevos.length) setTimeout(() => insertarTras(b.id, nuevos, "fin"), 0);
      return;
    }
    if (menu && menu.id === b.id) {
      if (e.key === "ArrowDown") { e.preventDefault(); setMenu({ ...menu, sel: Math.min(opciones.length - 1, menu.sel + 1) }); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setMenu({ ...menu, sel: Math.max(0, menu.sel - 1) }); return; }
      if (e.key === "Enter") { e.preventDefault(); const o = opciones[menu.sel]; if (o) elegir(o.t); else setMenu(null); return; }
      if (e.key === "Escape") { e.preventDefault(); setMenu(null); return; }
    }
    const lista = b.t === "ul" || b.t === "ol" || b.t === "todo";
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const vacio = !(el.textContent ?? "").trim();
      // Intro en un elemento de lista vacío: se sale de la lista.
      if (vacio && (lista || b.t === "cita" || b.t === "aviso")) {
        if (lista && (b.n ?? 0) > 0) cambiar(b.id, { n: (b.n ?? 0) - 1 });
        else { cambiar(b.id, { t: "p", n: 0 }); enfocar(b.id, "ini"); }
        return;
      }
      // Lo que hay detrás del cursor pasa al bloque nuevo.
      const sel = window.getSelection();
      let resto = "";
      if (sel && sel.rangeCount) {
        const r = sel.getRangeAt(0);
        r.deleteContents();
        const cola = document.createRange();
        cola.selectNodeContents(el);
        cola.setStart(r.endContainer, r.endOffset);
        const tmp = document.createElement("div");
        tmp.appendChild(cola.extractContents());
        resto = lineaDeHtml(tmp);
      }
      const queda = lineaDeHtml(el);
      const sigue: TipoBloque = lista ? b.t : "p";
      const nuevo = bloque(sigue, resto, lista ? { n: b.n ?? 0 } : {});
      const bs = actual.current.map((x) => (x.id === b.id ? { ...x, x: queda } : x));
      bs.splice(idx(b.id) + 1, 0, nuevo);
      poner(bs);
      enfocar(nuevo.id, "ini");
      return;
    }
    if (e.key === "Backspace" && caretEn(el, "ini")) {
      const vacio = !(el.textContent ?? "").length;
      if (b.t !== "p") {
        e.preventDefault();
        if (lista && (b.n ?? 0) > 0) cambiar(b.id, { n: (b.n ?? 0) - 1 });
        else { cambiar(b.id, { t: "p", n: 0 }); enfocar(b.id, "ini"); }
        return;
      }
      const i = idx(b.id);
      const ant = i > 0 ? actual.current[i - 1] : null;
      if (!ant) return;
      e.preventDefault();
      if (!esDeTexto(ant.t)) { if (vacio) quitar(b.id, false); else quitar(ant.id, false); if (vacio) enfocar(b.id, "ini"); return; }
      // Se junta con el bloque de arriba y el cursor queda en la unión.
      const largo = (el.textContent ?? "").length;
      const texto = lineaDeHtml(el);
      poner(actual.current.filter((x) => x.id !== b.id).map((x) => (x.id === ant.id ? { ...x, x: x.x + texto } : x)));
      enfocar(ant.id, { desdeFin: largo });
      return;
    }
    if (e.key === "ArrowUp" && caretEn(el, "ini")) {
      const ant = [...actual.current.slice(0, idx(b.id))].reverse().find((x) => esDeTexto(x.t));
      if (ant) { e.preventDefault(); enfocar(ant.id, "fin"); }
      return;
    }
    if (e.key === "ArrowDown" && caretEn(el, "fin")) {
      const sig = actual.current.slice(idx(b.id) + 1).find((x) => esDeTexto(x.t));
      if (sig) { e.preventDefault(); enfocar(sig.id, "ini"); }
      return;
    }
    if (e.key === "Tab" && lista) {
      e.preventDefault();
      cambiar(b.id, { n: Math.max(0, Math.min(4, (b.n ?? 0) + (e.shiftKey ? -1 : 1))) });
    }
  };

  const escrito = (b: Bloque) => (v: string, crudo: string) => {
    // «/» al empezar un bloque: menú de bloques.
    if (crudo.startsWith("/") && crudo.length <= 24 && !crudo.includes(" ")) setMenu({ id: b.id, q: crudo.slice(1), sel: 0 });
    else if (menu?.id === b.id) setMenu(null);
    if (b.t === "p") {
      if (/^---$/.test(crudo)) { cambiar(b.id, { t: "sep", x: "" }); insertarTras(b.id, [bloque("p")]); return; }
      const at = ATAJOS.find(([re]) => re.test(crudo));
      if (at) {
        const largo = at[0].exec(crudo)![0].length;
        const resto = v.slice(Math.min(largo, v.length)).replace(/^\s/, "");
        const extra: Partial<Bloque> = at[1] === "aviso" ? { ico: "💡", color: "y" } : at[1] === "toggle" ? { cuerpo: "" } : {};
        cambiar(b.id, { t: at[1], x: resto, ...extra, ...(at[2] ?? {}) });
        enfocar(b.id, resto ? "ini" : "fin");
        return;
      }
    }
    cambiar(b.id, { x: v });
  };

  // Numeración de las listas numeradas (por nivel, se reinicia al cortarse la lista).
  const numeros = new Map<string, number>();
  {
    const cont: number[] = [];
    for (const b of valor) {
      if (b.t !== "ol") { if (b.t !== "ul" && b.t !== "todo") cont.length = 0; continue; }
      const n = b.n ?? 0;
      cont.length = n + 1;
      cont[n] = (cont[n] ?? 0) + 1;
      numeros.set(b.id, cont[n]);
    }
  }

  const fila = (b: Bloque) => {
    const f = foco?.id === b.id ? foco : null;
    const ed = (ph: string, cls?: string) => (
      <Editable valor={b.x} onCambio={escrito(b)} onTecla={tecla(b)} foco={f} onFocoHecho={focoHecho} placeholder={ph} className={cls} />
    );
    switch (b.t) {
      case "h1": return ed("Título 1", "h1");
      case "h2": return ed("Título 2", "h2");
      case "h3": return ed("Título 3", "h3");
      case "ul": return <div className="sis-b-li"><span className="m">•</span>{ed("Lista")}</div>;
      case "ol": return <div className="sis-b-li"><span className="m">{numeros.get(b.id) ?? 1}.</span>{ed("Lista")}</div>;
      case "todo": return (
        <div className={"sis-b-li todo" + (b.ok ? " ok" : "")}>
          <input type="checkbox" checked={!!b.ok} onChange={(e) => cambiar(b.id, { ok: e.target.checked })} aria-label="Hecho" />{ed("Tarea")}
        </div>
      );
      case "cita": return <div className="sis-b-cita">{ed("Cita o frase literal")}</div>;
      case "aviso": return (
        <div className={"sis-b-aviso c-" + (b.color ?? "y")}>
          <button type="button" className="ico" title="Cambiar icono" onClick={() => cambiar(b.id, { ico: ICONOS_AVISO[(ICONOS_AVISO.indexOf(b.ico ?? "💡") + 1) % ICONOS_AVISO.length] })}>{b.ico ?? "💡"}</button>
          {ed("Aviso")}
        </div>
      );
      case "toggle": return <Desplegable b={b} ed={ed("Desplegable")} onCuerpo={(c) => cambiar(b.id, { cuerpo: c })} />;
      case "codigo": return (
        <textarea className="sis-b-code" value={b.x} rows={Math.max(2, b.x.split("\n").length)} placeholder="Texto tal cual (un mensaje, una plantilla…)"
          onChange={(e) => cambiar(b.id, { x: e.target.value })} spellCheck={false} />
      );
      case "sep": return <hr className="sis-b-sep" />;
      case "img": return <BloqueImagen b={b} empresaId={empresaId} onCambio={(x) => cambiar(b.id, x)} />;
      case "video": return <BloqueVideo b={b} onCambio={(x) => cambiar(b.id, x)} />;
      case "enlace": return <BloqueEnlace b={b} onCambio={(x) => cambiar(b.id, x)} />;
      case "doc": return <BloqueDoc b={b} docs={docs} onCambio={(x) => cambiar(b.id, x)} />;
      default: return ed("Escribe, o pulsa «/» para insertar un bloque");
    }
  };

  const ultimo = valor[valor.length - 1];
  return (
    <div className="sis-bloques ed" ref={raiz}>
      <BarraFormato raiz={raiz} />
      {valor.map((b) => (
        <div key={b.id} className={"sis-b" + (arrastra === b.id ? " arr" : "") + (destino?.id === b.id ? (destino.antes ? " d-antes" : " d-despues") : "")}
          style={{ paddingLeft: (b.n ?? 0) * 24 }}
          onDragOver={(e) => { if (!arrastra) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setDestino({ id: b.id, antes: e.clientY < r.top + r.height / 2 }); }}
          onDrop={(e) => { e.preventDefault(); if (arrastra && destino) mover(arrastra, destino.id, destino.antes); setArrastra(null); setDestino(null); }}>
          <div className="sis-b-asa">
            <button type="button" className="mas" title="Añadir bloque debajo" onClick={() => { const n = bloque("p", "/"); insertarTras(b.id, [n], "fin"); setMenu({ id: n.id, q: "", sel: 0 }); }}>+</button>
            <button type="button" className="mover" title="Arrastra para mover · clic para opciones" draggable
              onDragStart={(e) => { setArrastra(b.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.id); }}
              onDragEnd={() => { setArrastra(null); setDestino(null); }}
              onClick={() => setOpc(opc === b.id ? null : b.id)}>⋮⋮</button>
            {opc === b.id && (
              <div className="sis-b-opc" onMouseLeave={() => setOpc(null)}>
                <b>Convertir en</b>
                <div className="tipos">
                  {TIPOS_BLOQUE.filter((o) => esDeTexto(o.t) || o.t === "codigo").map((o) => (
                    <button key={o.t} type="button" className={b.t === o.t ? "on" : ""} onClick={() => { setOpc(null); convertir(b.id, o.t); }}><span>{o.ico}</span>{o.nombre}</button>
                  ))}
                </div>
                {b.t === "aviso" && <div className="colores">{COLORES.map((c) => <button key={c} type="button" className={"c-" + c + (b.color === c ? " on" : "")} aria-label={"Color " + c} onClick={() => cambiar(b.id, { color: c })} />)}</div>}
                <button type="button" onClick={() => { setOpc(null); insertarTras(b.id, [{ ...b, id: bloque().id }]); }}>⧉ Duplicar</button>
                <button type="button" onClick={() => { setOpc(null); const i = idx(b.id); if (i > 0) mover(b.id, actual.current[i - 1].id, true); }}>↑ Subir</button>
                <button type="button" onClick={() => { setOpc(null); const i = idx(b.id); if (i < actual.current.length - 1) mover(b.id, actual.current[i + 1].id, false); }}>↓ Bajar</button>
                <button type="button" className="rojo" onClick={() => { setOpc(null); quitar(b.id); }}>✕ Borrar</button>
              </div>
            )}
          </div>
          <div className="sis-b-cont">
            {fila(b)}
            {menu?.id === b.id && (
              <div className="sis-b-menu" role="listbox">
                {!opciones.length && <p className="sis-mut">Ningún bloque se llama así.</p>}
                {opciones.map((o, i) => (
                  <button key={o.t} type="button" role="option" aria-selected={i === menu.sel} className={i === menu.sel ? "on" : ""}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(o.t)}>
                    <span className="i">{o.ico}</span><span><b>{o.nombre}</b><small>{o.d}</small></span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
      <div className="sis-b-fin" onClick={() => {
        if (ultimo && ultimo.t === "p" && !ultimo.x) enfocar(ultimo.id, "fin");
        else insertarTras(null, [bloque("p")]);
      }}>{!valor.length ? "Escribe aquí. Pulsa «/» para insertar títulos, listas, tareas, avisos, imágenes, vídeos…" : ""}</div>
    </div>
  );
}

// ─────────────────────────────── bloques especiales

function Desplegable({ b, ed, onCuerpo }: { b: Bloque; ed: React.ReactNode; onCuerpo: (c: string) => void }) {
  const [abierto, setAbierto] = useState(true);
  return (
    <div className="sis-b-tog">
      <div className="cab"><button type="button" className={"fl" + (abierto ? " on" : "")} onClick={() => setAbierto(!abierto)} aria-label={abierto ? "Cerrar" : "Abrir"}>▸</button>{ed}</div>
      {abierto && <div className="cuerpo"><EditorRico value={b.cuerpo ?? ""} onChange={onCuerpo} filas={2} placeholder="Lo que se ve al abrirlo" /></div>}
    </div>
  );
}

function BloqueImagen({ b, empresaId, onCambio }: { b: Bloque; empresaId: string; onCambio: (x: Partial<Bloque>) => void }) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const subir = async (f: File) => {
    if (!f.type.startsWith("image/")) { setError("Tiene que ser una imagen"); return; }
    if (f.size > 10 * 1024 * 1024) { setError("Máximo 10 MB"); return; }
    setSubiendo(true); setError("");
    const ext = (f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
    const ruta = `sistemas/${empresaId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error: e } = await supabase().storage.from("mkt-portadas").upload(ruta, f, { upsert: false, contentType: f.type });
    setSubiendo(false);
    if (e) { setError("No se pudo subir: " + e.message); return; }
    onCambio({ url: supabase().storage.from("mkt-portadas").getPublicUrl(ruta).data.publicUrl });
  };
  if (!b.url) return (
    <div className="sis-b-vacio" onPaste={(e) => { const f = Array.from(e.clipboardData.files)[0]; if (f) { e.preventDefault(); void subir(f); } }}>
      🖼 <label className="btn mini">{subiendo ? "Subiendo…" : "Subir imagen"}<input type="file" accept="image/*" hidden disabled={subiendo} onChange={(e) => { const f = e.target.files?.[0]; if (f) void subir(f); }} /></label>
      <span className="sis-mut">o pega una dirección:</span>
      <input type="url" placeholder="https://…" onKeyDown={(e) => { if (e.key === "Enter") { const v = e.currentTarget.value.trim(); if (/^https?:\/\//.test(v)) onCambio({ url: v }); } }} />
      {error && <span className="sis-aviso">{error}</span>}
    </div>
  );
  return (
    <figure className="sis-b-img">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b.url} alt={b.x || ""} />
      <figcaption><input type="text" value={b.x} placeholder="Pie de foto (opcional)" onChange={(e) => onCambio({ x: e.target.value })} />
        <button type="button" className="btn ghost mini" onClick={() => onCambio({ url: "" })}>Cambiar</button></figcaption>
    </figure>
  );
}

function BloqueVideo({ b, onCambio }: { b: Bloque; onCambio: (x: Partial<Bloque>) => void }) {
  if (!b.url) return (
    <div className="sis-b-vacio">▶ <input type="url" placeholder="Pega el enlace de YouTube, Loom, Vimeo, Google Drive o de una grabación de pantalla de la app y pulsa Intro" style={{ flex: 1 }}
      onKeyDown={(e) => { if (e.key === "Enter") { const v = e.currentTarget.value.trim(); if (/^https?:\/\//.test(v) || idDePantalla(v)) onCambio({ url: v }); } }} /></div>
  );
  return <div><Video url={b.url} /><button type="button" className="btn ghost mini" onClick={() => onCambio({ url: "" })}>Cambiar vídeo</button></div>;
}
function Video({ url }: { url: string }) {
  const propia = idDePantalla(url);
  if (propia) return <VideoEnDoc id={propia} />;
  const src = incrustar(url);
  return src
    ? <div className="sis-b-video"><iframe src={src} title="Vídeo" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen /></div>
    : <a className="sis-b-link" href={url} target="_blank" rel="noopener noreferrer">▶ {url}</a>;
}

function BloqueEnlace({ b, onCambio }: { b: Bloque; onCambio: (x: Partial<Bloque>) => void }) {
  return (
    <div className="sis-b-enl">
      <span>🔗</span>
      <input type="text" value={b.x} placeholder="Texto del enlace" onChange={(e) => onCambio({ x: e.target.value })} />
      <input type="url" value={b.url ?? ""} placeholder="https://…" onChange={(e) => onCambio({ url: e.target.value })} />
      {b.url && /^https?:\/\//.test(b.url) && <a href={b.url} target="_blank" rel="noopener noreferrer" className="btn ghost mini">Abrir</a>}
    </div>
  );
}

function BloqueDoc({ b, docs, onCambio }: { b: Bloque; docs: DocEnlazable[]; onCambio: (x: Partial<Bloque>) => void }) {
  const d = docs.find((x) => x.id === b.ref);
  return (
    <div className="sis-b-enl">
      <span>📄</span>
      <select value={b.ref ?? ""} onChange={(e) => { const x = docs.find((y) => y.id === e.target.value); onCambio({ ref: e.target.value || undefined, x: x?.titulo ?? "" }); }}>
        <option value="">Elige un documento…</option>
        {docs.map((x) => <option key={x.id} value={x.id}>{x.icono || x.ico} {x.titulo}</option>)}
      </select>
      {d && <Link href={`/sistemas/${d.id}`} className="btn ghost mini">Abrir</Link>}
    </div>
  );
}

// ─────────────────────────────── solo lectura

export function VerBloques({ bloques, docs }: { bloques: Bloque[]; docs: DocEnlazable[] }) {
  if (!bloques.length) return <p className="sis-mut">Aún está vacío.</p>;
  const cont: number[] = [];
  return (
    <div className="sis-bloques ver">
      {bloques.map((b) => {
        let num = 0;
        if (b.t === "ol") { const n = b.n ?? 0; cont.length = n + 1; cont[n] = (cont[n] ?? 0) + 1; num = cont[n]; }
        else if (b.t !== "ul" && b.t !== "todo") cont.length = 0;
        const t = <EnLinea texto={b.x} />;
        const pad = { paddingLeft: (b.n ?? 0) * 24 };
        switch (b.t) {
          case "h1": return <h1 key={b.id} className="sis-b-txt h1">{t}</h1>;
          case "h2": return <h2 key={b.id} className="sis-b-txt h2">{t}</h2>;
          case "h3": return <h3 key={b.id} className="sis-b-txt h3">{t}</h3>;
          case "ul": return <div key={b.id} className="sis-b-li" style={pad}><span className="m">•</span><div className="sis-b-txt">{t}</div></div>;
          case "ol": return <div key={b.id} className="sis-b-li" style={pad}><span className="m">{num}.</span><div className="sis-b-txt">{t}</div></div>;
          case "todo": return <div key={b.id} className={"sis-b-li todo" + (b.ok ? " ok" : "")} style={pad}><input type="checkbox" checked={!!b.ok} readOnly disabled /><div className="sis-b-txt">{t}</div></div>;
          case "cita": return <blockquote key={b.id} className="sis-b-cita"><div className="sis-b-txt">{t}</div></blockquote>;
          case "aviso": return <div key={b.id} className={"sis-b-aviso c-" + (b.color ?? "y")}><span className="ico">{b.ico ?? "💡"}</span><div className="sis-b-txt">{t}</div></div>;
          case "toggle": return <details key={b.id} className="sis-b-tog"><summary className="sis-b-txt">{t}</summary><div className="cuerpo"><Rico texto={b.cuerpo ?? ""} /></div></details>;
          case "codigo": return <pre key={b.id} className="sis-b-code">{b.x}</pre>;
          case "sep": return <hr key={b.id} className="sis-b-sep" />;
          // eslint-disable-next-line @next/next/no-img-element
          case "img": return b.url ? <figure key={b.id} className="sis-b-img"><img src={b.url} alt={b.x || ""} />{b.x && <figcaption>{b.x}</figcaption>}</figure> : null;
          case "video": return b.url ? <Video key={b.id} url={b.url} /> : null;
          case "enlace": return b.url ? <a key={b.id} className="sis-b-link" href={b.url} target="_blank" rel="noopener noreferrer">🔗 {b.x || b.url}</a> : null;
          case "doc": { const d = docs.find((x) => x.id === b.ref); return b.ref ? <Link key={b.id} className="sis-b-link" href={`/sistemas/${b.ref}`}>{d?.icono || d?.ico || "📄"} {d?.titulo ?? b.x ?? "Documento"}</Link> : null; }
          default: return <p key={b.id} className="sis-b-txt">{t}</p>;
        }
      })}
    </div>
  );
}
