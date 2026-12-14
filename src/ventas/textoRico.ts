// Texto con formato (negrita, cursiva, subrayado, listas y enlaces) para textos que ve el lead.
// Se guarda como HTML pequeño y siempre se limpia antes de mostrarlo: solo estas etiquetas y,
// en los enlaces, solo href http(s)/mailto/tel. Los textos antiguos (sin etiquetas) siguen funcionando.

const PERMITIDAS = new Set(["P", "DIV", "BR", "B", "STRONG", "I", "EM", "U", "S", "UL", "OL", "LI", "A", "H2", "H3", "SPAN", "FONT"]);
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*[\d.]+\s*)?\))$/i;
/** ¿Es un color CSS sencillo (#hex o rgb)? */
export const esColor = (c: string | null | undefined) => !!c && COLOR.test(c.trim());

const escapar = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** ¿Tiene etiquetas? Si no, es texto plano de antes. */
export const esHtml = (t: string | null | undefined) => /<\/?(p|div|br|b|strong|i|em|u|s|ul|ol|li|a|h2|h3|span|font)\b/i.test(t ?? "");

/** Texto plano → HTML (cada línea, un párrafo). */
export const textoAHtml = (t: string) => t.split("\n").map((l) => `<p>${escapar(l) || "<br>"}</p>`).join("");

/** Deja solo etiquetas de texto seguras. Necesita navegador (DOMParser). */
export function limpiarHtml(html: string): string {
  if (typeof DOMParser === "undefined") return escapar(html.replace(/<[^>]*>/g, " "));
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const raiz = doc.body.firstElementChild as HTMLElement;
  const recorrer = (n: Element) => {
    for (const h of [...n.children]) {
      if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|NOSCRIPT|TITLE|META|LINK)$/.test(h.tagName)) { h.remove(); continue; }
      if (!PERMITIDAS.has(h.tagName)) { recorrer(h); h.replaceWith(...h.childNodes); continue; }
      // Color de texto: solo «color» en <span> (un <font color> se convierte en <span>).
      const color = h.tagName === "FONT" ? h.getAttribute("color") : (h as HTMLElement).style?.color;
      const fondo = (h as HTMLElement).style?.backgroundColor;
      if (h.tagName === "SPAN" || h.tagName === "FONT") {
        recorrer(h);
        const st = [esColor(color) ? `color:${color}` : "", esColor(fondo) ? `background-color:${fondo}` : ""].filter(Boolean).join(";");
        if (!st) { h.replaceWith(...h.childNodes); continue; }
        const sp = doc.createElement("span"); sp.setAttribute("style", st); sp.append(...h.childNodes); h.replaceWith(sp);
        continue;
      }
      for (const a of [...h.attributes]) {
        const ok = h.tagName === "A" && a.name === "href" && /^(https?:|mailto:|tel:)/i.test(a.value.trim());
        if (!ok) h.removeAttribute(a.name);
      }
      if (h.tagName === "A") {
        if (!h.getAttribute("href")) { h.replaceWith(...h.childNodes); continue; }
        h.setAttribute("target", "_blank"); h.setAttribute("rel", "noopener noreferrer");
      }
      recorrer(h);
    }
  };
  recorrer(raiz);
  // Párrafos vacíos que deja el editor (los de una línea en blanco llevan <br> y se quedan).
  for (const v of [...raiz.querySelectorAll("p, div")]) if (!v.childNodes.length) v.remove();
  return raiz.innerHTML;
}

/** HTML listo para pintar, venga en texto plano o con formato. */
export const htmlDe = (t: string | null | undefined) => (!t ? "" : esHtml(t) ? limpiarHtml(t) : textoAHtml(t));

/** Solo el texto (para buscar si está vacío, resúmenes…). */
export const soloTexto = (t: string | null | undefined) => (t ?? "").replace(/<\/(p|div|li|h2|h3)>|<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
