// Convierte en HTML los elementos de React de Render.tsx (que no usa hooks ni estado), sin react-dom/server:
// Next no deja usarlo en una ruta y además así es más rápido. Solo cubre lo que necesita una landing.
import { Fragment, isValidElement, type ReactNode } from "react";

const VACIOS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
// Propiedades de estilo que van sin «px» cuando son números (lista de React).
const SIN_PX = new Set(["animationIterationCount", "aspectRatio", "borderImageOutset", "borderImageSlice", "borderImageWidth", "boxFlex", "boxFlexGroup",
  "boxOrdinalGroup", "columnCount", "columns", "flex", "flexGrow", "flexPositive", "flexShrink", "flexNegative", "flexOrder", "gridArea", "gridRow",
  "gridRowEnd", "gridRowSpan", "gridRowStart", "gridColumn", "gridColumnEnd", "gridColumnSpan", "gridColumnStart", "fontWeight", "lineClamp", "lineHeight",
  "opacity", "order", "orphans", "scale", "tabSize", "widows", "zIndex", "zoom", "fillOpacity", "floodOpacity", "stopOpacity", "strokeDasharray",
  "strokeDashoffset", "strokeMiterlimit", "strokeOpacity", "strokeWidth"]);
const NOMBRES: Record<string, string> = { className: "class", htmlFor: "for", acceptCharset: "accept-charset", httpEquiv: "http-equiv" };
// Atributos que React escribe como "true"/"false" en vez de quitarlos.
const SI_NO = new Set(["draggable", "spellCheck", "contentEditable"]);
const FUERA = new Set(["children", "key", "ref", "dangerouslySetInnerHTML", "suppressHydrationWarning", "suppressContentEditableWarning", "defaultValue", "defaultChecked"]);

export const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" })[c]!);

function estilo(o: Record<string, unknown>): string {
  let out = "";
  for (const k in o) {
    const v = o[k];
    if (v == null || v === "" || typeof v === "boolean") continue;
    const nombre = k.startsWith("--") ? k : k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()).replace(/^ms-/, "-ms-");
    const valor = typeof v === "number" && v !== 0 && !k.startsWith("--") && !SIN_PX.has(k) ? v + "px" : String(v);
    out += (out ? ";" : "") + nombre + ":" + valor.trim();
  }
  return out;
}

function atributos(props: Record<string, unknown>): string {
  let out = "";
  for (const k in props) {
    if (FUERA.has(k)) continue;
    const v = props[k];
    if (v == null || typeof v === "function" || typeof v === "symbol") continue;
    if (/^on[A-Z]/.test(k)) continue;
    const nombre = NOMBRES[k] ?? k;
    if (k === "style") { if (typeof v === "object") { const s = estilo(v as Record<string, unknown>); if (s) out += ` style="${escapar(s)}"`; } continue; }
    if (typeof v === "boolean") {
      if (SI_NO.has(k) || k.startsWith("data-") || k.startsWith("aria-")) out += ` ${nombre}="${v}"`;
      else if (v) out += ` ${nombre}=""`;
      continue;
    }
    out += ` ${nombre}="${escapar(String(v))}"`;
  }
  return out;
}

export function aHtml(n: ReactNode): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string") return escapar(n);
  if (typeof n === "number" || typeof n === "bigint") return String(n);
  if (Array.isArray(n)) { let s = ""; for (const x of n) s += aHtml(x); return s; }
  if (typeof n === "object" && Symbol.iterator in n) { let s = ""; for (const x of n as Iterable<ReactNode>) s += aHtml(x); return s; }
  if (!isValidElement(n)) return "";
  const { type } = n;
  const props = (n.props ?? {}) as Record<string, unknown> & { children?: ReactNode; dangerouslySetInnerHTML?: { __html: string } };
  if (type === Fragment) return aHtml(props.children);
  if (typeof type === "function") return aHtml((type as (p: unknown) => ReactNode)(props));
  if (typeof type !== "string") throw new Error("Elemento no admitido en la landing");
  const dentro = props.dangerouslySetInnerHTML ? props.dangerouslySetInnerHTML.__html : aHtml(props.children);
  return `<${type}${atributos(props)}>` + (VACIOS.has(type) ? "" : dentro + `</${type}>`);
}
