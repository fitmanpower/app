// Texto con formato de los formularios. Se guarda como texto plano con marcas sencillas
// (así no se guarda HTML y el texto sigue leyéndose bien en cualquier sitio):
//   **negrita**  *cursiva*  __subrayado__  ~~tachado~~  [texto](https://enlace)
//   «- » al principio de la línea = viñeta · «1. » = lista numerada · 2 espacios delante por cada subnivel
//   «[centro] », «[derecha] », «[justificar] » al principio de la línea = alineación
// Una línea vacía separa párrafos. Los textos antiguos (sin marcas) se ven igual que antes.
import type { ReactNode } from "react";

export type Alin = "izq" | "centro" | "derecha" | "justificar";
export type Nodo =
  | { t: "txt"; v: string }
  | { t: "b" | "i" | "u" | "s"; h: Nodo[] }
  | { t: "a"; url: string; h: Nodo[] };
export type Bloque =
  | { t: "p"; alin: Alin; h: Nodo[] }
  | { t: "vacio" }
  | { t: "lista"; items: Item[] };
export type Item = { tipo: "ul" | "ol"; n: number; h: Nodo[] };
type Rama = { tipo: "ul" | "ol"; h: Nodo[]; hijos: Rama[] };

/** Elementos de lista con su nivel → árbol (cada subnivel cuelga del elemento anterior). */
function arbol(items: Item[]): Rama[] {
  const raiz: Rama[] = [];
  const pila: { n: number; hijos: Rama[] }[] = [{ n: -1, hijos: raiz }];
  for (const it of items) {
    while (pila.length > 1 && pila[pila.length - 1].n >= it.n) pila.pop();
    const r: Rama = { tipo: it.tipo, h: it.h, hijos: [] };
    pila[pila.length - 1].hijos.push(r);
    pila.push({ n: it.n, hijos: r.hijos });
  }
  return raiz;
}
/** Ramas seguidas del mismo tipo van en la misma lista. */
function trozos(rs: Rama[]): { tipo: "ul" | "ol"; rs: Rama[] }[] {
  const out: { tipo: "ul" | "ol"; rs: Rama[] }[] = [];
  for (const r of rs) { const u = out[out.length - 1]; if (u && u.tipo === r.tipo) u.rs.push(r); else out.push({ tipo: r.tipo, rs: [r] }); }
  return out;
}

const MARCAS: [string, "b" | "u" | "s" | "i"][] = [["**", "b"], ["__", "u"], ["~~", "s"], ["*", "i"]];
const ALIN_RE = /^\[(centro|derecha|justificar)\]\s?/;

/** Texto de una línea → nodos (negrita, cursiva, subrayado, tachado, enlaces). */
export function enLinea(s: string): Nodo[] {
  const out: Nodo[] = [];
  let buf = "", i = 0;
  const vaciar = () => { if (buf) { out.push({ t: "txt", v: buf }); buf = ""; } };
  while (i < s.length) {
    if (s[i] === "[") {
      const m = /^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/.exec(s.slice(i));
      if (m) { vaciar(); out.push({ t: "a", url: m[2], h: enLinea(m[1]) }); i += m[0].length; continue; }
    }
    // Enlace suelto (https://… o www.…): también se puede clicar.
    if ((s[i] === "h" || s[i] === "w") && (i === 0 || /[\s(«"']/.test(s[i - 1]))) {
      const m = /^(?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:!?)\]]/i.exec(s.slice(i));
      if (m) { vaciar(); out.push({ t: "a", url: /^https?:/i.test(m[0]) ? m[0] : "https://" + m[0], h: [{ t: "txt", v: m[0] }] }); i += m[0].length; continue; }
    }
    // Negrita y cursiva a la vez: ***texto***
    const bi = /^\*{3}([^\s*](?:[^*]*[^\s*])?)\*{3}/.exec(s.slice(i));
    if (bi) { vaciar(); out.push({ t: "b", h: [{ t: "i", h: enLinea(bi[1]) }] }); i += bi[0].length; continue; }
    let hecho = false;
    for (const [mk, t] of MARCAS) {
      if (!s.startsWith(mk, i)) continue;
      if (mk === "*" && s[i + 1] === "*") continue;
      const fin = s.indexOf(mk, i + mk.length);
      // Sin cierre, vacío o con espacio pegado a la marca: no es formato (p. ej. «5 * 3»).
      if (fin <= i + mk.length || /\s/.test(s[i + mk.length]) || /\s/.test(s[fin - 1])) continue;
      vaciar();
      out.push({ t, h: enLinea(s.slice(i + mk.length, fin)) });
      i = fin + mk.length; hecho = true; break;
    }
    if (hecho) continue;
    buf += s[i++];
  }
  vaciar();
  return out;
}

/** Texto completo → bloques (párrafos alineados, listas, huecos). */
export function bloques(texto: string): Bloque[] {
  const out: Bloque[] = [];
  for (const linea of (texto ?? "").replace(/\r/g, "").split("\n")) {
    const ul = /^(\s*)[-•]\s+(.*)$/.exec(linea), ol = /^(\s*)\d+[.)]\s+(.*)$/.exec(linea);
    const ult = out[out.length - 1];
    if (ul || ol) {
      const m = (ul ?? ol)!, it: Item = { tipo: ul ? "ul" : "ol", n: Math.min(6, Math.floor(m[1].replace(/\t/g, "  ").length / 2)), h: enLinea(m[2]) };
      if (ult && ult.t === "lista") ult.items.push(it); else out.push({ t: "lista", items: [it] });
      continue;
    }
    if (!linea.trim()) { out.push({ t: "vacio" }); continue; }
    const a = ALIN_RE.exec(linea);
    out.push({ t: "p", alin: (a?.[1] as Alin) ?? "izq", h: enLinea(a ? linea.slice(a[0].length) : linea) });
  }
  while (out.length && out[out.length - 1].t === "vacio") out.pop();
  return out;
}

const nodosReact = (ns: Nodo[], k = ""): ReactNode[] => ns.map((n, i) => {
  const key = k + i;
  switch (n.t) {
    case "txt": return n.v;
    case "b": return <strong key={key}>{nodosReact(n.h, key)}</strong>;
    case "i": return <em key={key}>{nodosReact(n.h, key)}</em>;
    case "u": return <u key={key}>{nodosReact(n.h, key)}</u>;
    case "s": return <s key={key}>{nodosReact(n.h, key)}</s>;
    case "a": return <a key={key} href={n.url} target="_blank" rel="noopener noreferrer">{nodosReact(n.h, key)}</a>;
  }
});
const listaReact = (rs: Rama[], k: string): ReactNode[] => trozos(rs).map((g, i) => {
  const lis = g.rs.map((r, j) => <li key={j}>{nodosReact(r.h, `${k}${i}.${j}:`)}{r.hijos.length > 0 && listaReact(r.hijos, `${k}${i}.${j}/`)}</li>);
  return g.tipo === "ul" ? <ul key={k + i}>{lis}</ul> : <ol key={k + i}>{lis}</ol>;
});
const ALIN_CSS: Record<Alin, string | undefined> = { izq: undefined, centro: "center", derecha: "right", justificar: "justify" };

/** Muestra un texto con formato. */
export function Rico({ texto, className }: { texto: string; className?: string }) {
  return (
    <div className={"rico" + (className ? " " + className : "")}>
      {bloques(texto).map((b, i) => b.t === "vacio" ? <div key={i} className="rico-hueco" />
        : b.t === "p" ? <p key={i} style={b.alin === "izq" ? undefined : { textAlign: ALIN_CSS[b.alin] as "center" }}>{nodosReact(b.h, i + ":")}</p>
        : <div key={i}>{listaReact(arbol(b.items), i + ":")}</div>)}
    </div>
  );
}

/** El mismo texto sin marcas (para vistas previas de enlaces, listados, etc.). */
export function plano(texto: string): string {
  const n = (ns: Nodo[]): string => ns.map((x) => x.t === "txt" ? x.v : n(x.h)).join("");
  return bloques(texto).map((b) => b.t === "vacio" ? "" : b.t === "p" ? n(b.h) : b.items.map((it) => "  ".repeat(it.n) + "• " + n(it.h)).join("\n")).join("\n");
}

// ——— Conversión para el editor (HTML del cuadro editable ⇄ marcas) ———

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const nodosHtml = (ns: Nodo[]): string => ns.map((n) => {
  switch (n.t) {
    case "txt": return esc(n.v);
    case "b": return `<b>${nodosHtml(n.h)}</b>`;
    case "i": return `<i>${nodosHtml(n.h)}</i>`;
    case "u": return `<u>${nodosHtml(n.h)}</u>`;
    case "s": return `<s>${nodosHtml(n.h)}</s>`;
    case "a": return `<a href="${esc(n.url)}">${nodosHtml(n.h)}</a>`;
  }
}).join("");

const listaHtml = (rs: Rama[]): string => trozos(rs).map((g) =>
  `<${g.tipo}>${g.rs.map((r) => `<li>${nodosHtml(r.h) || "<br>"}${r.hijos.length ? listaHtml(r.hijos) : ""}</li>`).join("")}</${g.tipo}>`).join("");

/** Marcas → HTML para cargar en el cuadro editable. */
export function aHtml(texto: string): string {
  return bloques(texto).map((b) => b.t === "vacio" ? "<div><br></div>"
    : b.t === "p" ? `<div${b.alin === "izq" ? "" : ` style="text-align:${ALIN_CSS[b.alin]}"`}>${nodosHtml(b.h) || "<br>"}</div>`
    : listaHtml(arbol(b.items))).join("");
}

const BLOQUE = new Set(["DIV", "P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE"]);
function alinDe(el: Element): Alin {
  const v = ((el as HTMLElement).style?.textAlign || el.getAttribute("align") || "").toLowerCase();
  return v === "center" ? "centro" : v === "right" || v === "end" ? "derecha" : v === "justify" ? "justificar" : "izq";
}

/** HTML del cuadro editable → marcas (solo lo que sabemos guardar; el resto se queda en texto). */
export function deHtml(raiz: Element): string {
  const lineas: string[] = [];
  let actual = "", alin: Alin = "izq", abierta = false;
  const cerrar = () => {
    if (!abierta) return;
    const t = actual.replace(/\u00a0/g, " ").replace(/\s+$/, "");
    lineas.push(t ? (alin === "izq" ? "" : `[${alin}] `) + t : "");
    actual = ""; abierta = false; alin = "izq";
  };
  const envolver = (mk: string, dentro: string) => {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(dentro)!;
    return m[2] ? `${m[1]}${mk}${m[2]}${mk}${m[3]}` : dentro;
  };
  const enLin = (n: Node): string => {
    if (n.nodeType === 3) return (n.textContent ?? "").replace(/\n/g, " ");
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement, tag = el.tagName;
    if (tag === "BR") return "\n";
    const dentro = Array.from(el.childNodes).map(enLin).join("");
    const st = el.style;
    let s = dentro;
    if (tag === "A" && /^(https?:|mailto:)/.test(el.getAttribute("href") ?? "") && dentro.trim()) {
      const h = el.getAttribute("href")!, d = dentro.trim();
      // Enlace suelto: se queda como texto (se vuelve a detectar al mostrarlo).
      s = d === h || "https://" + d === h ? d : `[${d}](${h})`;
    }
    if (tag === "S" || tag === "STRIKE" || tag === "DEL" || /line-through/.test(st?.textDecoration ?? "")) s = envolver("~~", s);
    if (tag === "U" || /underline/.test(st?.textDecoration ?? "")) s = envolver("__", s);
    if (tag === "I" || tag === "EM" || st?.fontStyle === "italic") s = envolver("*", s);
    if (tag === "B" || tag === "STRONG" || st?.fontWeight === "bold" || Number(st?.fontWeight) >= 600) s = envolver("**", s);
    return s;
  };
  const anadir = (s: string) => {
    const partes = s.split("\n");
    partes.forEach((p, i) => { if (i > 0) { abierta = true; cerrar(); abierta = true; } actual += p; if (p) abierta = true; });
  };
  // Listas con subniveles: <li> con <ul>/<ol> dentro, o <ul> metido directamente en otro (así lo hace Chrome al sangrar).
  const lista = (el: Element, nivel: number) => {
    let k = 0;
    for (const c of Array.from(el.children)) {
      if (c.tagName === "UL" || c.tagName === "OL") { lista(c, nivel + 1); continue; }
      if (c.tagName !== "LI") continue;
      const propios = Array.from(c.childNodes).filter((x) => !(x.nodeType === 1 && ["UL", "OL"].includes((x as Element).tagName)));
      const t = propios.map(enLin).join("").replace(/\n+/g, " ").replace(/\u00a0/g, " ").trim();
      lineas.push("  ".repeat(Math.min(nivel, 6)) + (el.tagName === "UL" ? "- " : `${++k}. `) + t);
      for (const x of Array.from(c.children)) if (x.tagName === "UL" || x.tagName === "OL") lista(x, nivel + 1);
    }
  };
  const recorrer = (padre: Node) => {
    for (const n of Array.from(padre.childNodes)) {
      if (n.nodeType === 1) {
        const el = n as HTMLElement;
        if (el.tagName === "UL" || el.tagName === "OL") {
          cerrar();
          lista(el, 0);
          continue;
        }
        if (BLOQUE.has(el.tagName)) {
          cerrar();
          const a = alinDe(el);
          const hijosBloque = Array.from(el.children).some((c) => BLOQUE.has(c.tagName) || c.tagName === "UL" || c.tagName === "OL");
          if (hijosBloque) { recorrer(el); cerrar(); continue; }
          abierta = true; alin = a;
          const s = Array.from(el.childNodes).map(enLin).join("");
          // Un <div> con solo <br> es una línea vacía.
          anadir(s === "\n" ? "" : s.replace(/\n$/, ""));
          if (s.includes("\n") && s !== "\n") { /* líneas internas ya cerradas */ }
          cerrar();
          continue;
        }
      }
      anadir(enLin(n));
    }
  };
  recorrer(raiz);
  cerrar();
  while (lineas.length && !lineas[lineas.length - 1].trim()) lineas.pop();
  return lineas.join("\n");
}

// ——— Una sola línea con formato (bloques de los documentos de Sistemas) ———

/** Texto de un bloque (puede tener saltos de línea con Mayús+Intro) → HTML del cuadro editable. Aquí «- » o «1. » no son listas. */
export function lineaHtml(texto: string): string {
  return (texto ?? "").split("\n").map((l) => nodosHtml(enLinea(l))).join("<br>");
}
/** HTML del cuadro editable de un bloque → texto con marcas (las líneas se juntan con saltos). */
export function lineaDeHtml(raiz: Element): string {
  return deHtml(raiz).replace(/^\[(centro|derecha|justificar)\] /gm, "");
}
/** Muestra el texto de un bloque con su formato. */
export function EnLinea({ texto }: { texto: string }) {
  const ls = (texto ?? "").split("\n");
  return <>{ls.map((l, i) => <span key={i}>{i > 0 && <br />}{nodosReact(enLinea(l), i + ":")}</span>)}</>;
}
