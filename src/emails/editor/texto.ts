// Texto de un bloque ⇄ cuadro editable. Las marcas (**negrita**…) son las de los formularios; aquí se añaden las variables,
// que en el editor se ven como una ficha («Nombre») y se guardan como {{nombre|amiga}}.
import { aHtml, deHtml, lineaDeHtml, lineaHtml } from "@/formularios/rico";
import { VARIABLES, VARIABLES_EVENTO } from "../email";

const VAR = /\{\{\s*([a-z0-9_]+)\s*(?:\|([^}]*))?\}\}/i, FALSA = "https://variable.invalid/", CERO = /\u200b/g;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const NOMBRES: Record<string, string> = { ...Object.fromEntries([...VARIABLES, ...VARIABLES_EVENTO].map((v) => [v.k, v.t])), nombre: "Nombre" };
export const nombreVar = (k: string) => NOMBRES[k.toLowerCase()] ?? k.replace(/_/g, " ");
/** Un enlace que es una variable ({{enlace_evento}}) no es una dirección válida para el navegador: dentro del editor se disfraza. */
export const urlEditor = (u: string) => { const m = VAR.exec(u.trim()); return m && m[0] === u.trim() ? FALSA + m[1] : u.trim(); };
export const urlReal = (u: string) => (u.startsWith(FALSA) ? `{{${u.slice(FALSA.length)}}}` : u);

const ficha = (dentro: string, k: string) => `<span class="ee-var" contenteditable="false" data-var="${dentro}">${esc(nombreVar(k))}</span>\u200b`;
export function aEditable(texto: string, una = false): string {
  const t = texto.replace(/\]\(\{\{\s*([a-z0-9_]+)\s*\}\}\)/gi, `](${FALSA}$1)`);
  return (una ? lineaHtml(t) : aHtml(t)).replace(new RegExp(VAR, "gi"), (m, k: string) => ficha(m.slice(2, -2).trim(), k));
}
export function deEditable(raiz: Element, una = false): string {
  const c = raiz.cloneNode(true) as Element;
  c.querySelectorAll("[data-var]").forEach((x) => x.replaceWith(`{{${x.getAttribute("data-var")}}}`));
  const t = (una ? lineaDeHtml(c).replace(/\n+/g, " ") : deHtml(c)).replace(CERO, "");
  return t.replace(new RegExp(`\\]\\(${FALSA}([a-z0-9_]+)\\)`, "gi"), "]({{$1}})");
}
/** Lo pegado de otra web o de Word: solo se queda el formato que sabemos guardar. */
export function limpiarPegado(html: string): string {
  const d = new DOMParser().parseFromString(html, "text/html");
  d.querySelectorAll("style,script,meta,title,img,button,svg").forEach((x) => x.remove());
  d.querySelectorAll<HTMLElement>("b,strong").forEach((x) => { if (/^(normal|400)$/.test(x.style.fontWeight)) x.replaceWith(...x.childNodes); });   // Google Docs lo envuelve todo así
  return deHtml(d.body);
}
/** Si se acaba de escribir o meter {{algo}}, lo cambia por su ficha y deja el cursor detrás. */
export function aFichas(raiz: Element) {
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), hay: Text[] = [];
  while (w.nextNode()) if (VAR.test(w.currentNode.textContent ?? "") && !w.currentNode.parentElement?.closest("[data-var]")) hay.push(w.currentNode as Text);
  for (const n of hay) {
    const m = VAR.exec(n.data)!, resto = n.splitText(m.index); resto.deleteData(0, m[0].length);
    const s = document.createElement("span"); s.className = "ee-var"; s.contentEditable = "false"; s.dataset.var = m[0].slice(2, -2).trim(); s.textContent = nombreVar(m[1]);
    if (!resto.data.startsWith("\u200b")) resto.insertData(0, "\u200b");
    resto.before(s);
    window.getSelection()?.collapse(resto, 1);
  }
}
