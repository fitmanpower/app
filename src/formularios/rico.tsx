// Texto con formato de los formularios. Se guarda como texto plano con marcas sencillas
// (así no se guarda HTML y el texto sigue leyéndose bien en cualquier sitio):
//   **negrita**  *cursiva*  __subrayado__  ~~tachado~~  [texto](https://enlace)
//   «- » al principio de la línea = viñeta · «1. » = lista numerada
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
  | { t: "ul" | "ol"; items: Nodo[][] };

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
    const ul = /^\s*[-•]\s+(.*)$/.exec(linea), ol = /^\s*\d+[.)]\s+(.*)$/.exec(linea);
    const ult = out[out.length - 1];
    if (ul || ol) {
      const t = ul ? "ul" : "ol", h = enLinea((ul ?? ol)![1]);
      if (ult && ult.t === t) ult.items.push(h); else out.push({ t, items: [h] });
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
const ALIN_CSS: Record<Alin, string | undefined> = { izq: undefined, centro: "center", derecha: "right", justificar: "justify" };

/** Muestra un texto con formato. */
export function Rico({ texto, className }: { texto: string; className?: string }) {
  return (
    <div className={"rico" + (className ? " " + className : "")}>
      {bloques(texto).map((b, i) => b.t === "vacio" ? <div key={i} className="rico-hueco" />
        : b.t === "p" ? <p key={i} style={b.alin === "izq" ? undefined : { textAlign: ALIN_CSS[b.alin] as "center" }}>{nodosReact(b.h, i + ":")}</p>
        : b.t === "ul" ? <ul key={i}>{b.items.map((h, j) => <li key={j}>{nodosReact(h, `${i}:${j}:`)}</li>)}</ul>
        : <ol key={i}>{b.items.map((h, j) => <li key={j}>{nodosReact(h, `${i}:${j}:`)}</li>)}</ol>)}
    </div>
  );
}

/** El mismo texto sin marcas (para vistas previas de enlaces, listados, etc.). */
export function plano(texto: string): string {
  const n = (ns: Nodo[]): string => ns.map((x) => x.t === "txt" ? x.v : n(x.h)).join("");
  return bloques(texto).map((b) => b.t === "vacio" ? "" : b.t === "p" ? n(b.h) : b.items.map((h) => "• " + n(h)).join("\n")).join("\n");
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

/** Marcas → HTML para cargar en el cuadro editable. */
export function aHtml(texto: string): string {
  return bloques(texto).map((b) => b.t === "vacio" ? "<div><br></div>"
    : b.t === "p" ? `<div${b.alin === "izq" ? "" : ` style="text-align:${ALIN_CSS[b.alin]}"`}>${nodosHtml(b.h) || "<br>"}</div>`
    : `<${b.t}>${b.items.map((h) => `<li>${nodosHtml(h) || "<br>"}</li>`).join("")}</${b.t}>`).join("");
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
    const t = actual.replace(/ /g, " ").replace(/\s+$/, "");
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
    if (tag === "A" && /^(https?:|mailto:)/.test(el.getAttribute("href") ?? "") && dentro.trim()) s = `[${dentro.trim()}](${el.getAttribute("href")})`;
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
  const recorrer = (padre: Node) => {
    for (const n of Array.from(padre.childNodes)) {
      if (n.nodeType === 1) {
        const el = n as HTMLElement;
        if (el.tagName === "UL" || el.tagName === "OL") {
          cerrar();
          let k = 0;
          for (const li of Array.from(el.children)) {
            if (li.tagName !== "LI") continue;
            const t = Array.from(li.childNodes).map(enLin).join("").replace(/\n+/g, " ").replace(/ /g, " ").trim();
            lineas.push((el.tagName === "UL" ? "- " : `${++k}. `) + t);
          }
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
