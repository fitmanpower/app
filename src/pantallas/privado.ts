// Difuminar lo privado mientras se graba (solo dentro de la app; en otras ventanas o programas no se puede).
// No toca la página (React la sigue pintando igual): pone encima cajas con desenfoque donde hay teléfonos, emails, IBAN o DNI,
// en los campos que los contienen, en lo marcado con data-privado y en lo que se oculte a mano con Alt + clic.
const TEL = /(?:\+|00)?\d[\d\s().-]{7,}\d/;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const IBAN = /\b[A-Z]{2}\d{2}(?:\s?[\dA-Z]{4}){4,7}\b/;
const DNI = /\b\d{8}[A-HJ-NP-TV-Z]\b|\b[XYZ]\d{7}[A-HJ-NP-TV-Z]\b/;
const PATRONES = [EMAIL, IBAN, DNI, TEL];
const esPrivado = (s: string) => {
  if (PATRONES.slice(0, 3).some((r) => r.test(s))) return true;
  // Teléfono: al menos 9 cifras seguidas o separadas (no fechas, horas ni importes cortos).
  const m = TEL.exec(s);
  return !!m && m[0].replace(/\D/g, "").length >= 9 && !/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(m[0].trim());
};

let capa: HTMLDivElement | null = null, obs: MutationObserver | null = null, pend = 0, aMano: Element[] = [];
const IGNORAR = "script,style,noscript,.pan-barra,.pan-opc,.pan-burbuja,.pan-privado-capa";

function rects(): DOMRect[] {
  const out: DOMRect[] = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.nodeValue ?? "";
    if (t.length < 6 || !/[\d@]/.test(t)) continue;
    const el = n.parentElement;
    if (!el || el.closest(IGNORAR)) continue;
    for (const re of PATRONES) {
      const g = new RegExp(re.source, "g");
      for (let m = g.exec(t); m; m = g.exec(t)) {
        if (!esPrivado(m[0])) continue;
        r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        for (const x of Array.from(r.getClientRects())) out.push(x);
      }
    }
  }
  document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input,textarea").forEach((i) => {
    if (i.closest(IGNORAR) || i.type === "hidden") return;
    if (esPrivado(i.value ?? "") || i.type === "tel" || i.type === "email" || /tel|phone|email|iban|dni/i.test(i.name + " " + i.autocomplete)) out.push(i.getBoundingClientRect());
  });
  document.querySelectorAll("[data-privado]").forEach((e) => out.push(e.getBoundingClientRect()));
  aMano = aMano.filter((e) => e.isConnected);
  aMano.forEach((e) => out.push(e.getBoundingClientRect()));
  return out.filter((x) => x.width > 0 && x.height > 0 && x.bottom > 0 && x.top < innerHeight && x.right > 0 && x.left < innerWidth);
}

function pintar() {
  pend = 0;
  if (!capa) return;
  const rs = rects();
  while (capa.children.length > rs.length) capa.lastChild!.remove();
  rs.forEach((x, i) => {
    const d = (capa!.children[i] as HTMLDivElement) ?? capa!.appendChild(document.createElement("div"));
    d.style.cssText = `left:${x.left - 3}px;top:${x.top - 2}px;width:${x.width + 6}px;height:${x.height + 4}px`;
  });
}
const pedir = () => { if (!pend) pend = window.setTimeout(() => requestAnimationFrame(pintar), 120); };
// Al desplazar, en el mismo fotograma (si no, se verían los datos un instante).
let raf = 0;
const yaMismo = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; pintar(); }); };

function altClic(e: MouseEvent) {
  if (!e.altKey) return;
  const el = e.target as Element | null;
  if (!el || el.closest(IGNORAR)) return;
  e.preventDefault(); e.stopPropagation();
  const i = aMano.indexOf(el);
  if (i >= 0) aMano.splice(i, 1); else aMano.push(el);
  pintar();
}

export function activarPrivado() {
  if (capa) return;
  capa = document.createElement("div");
  capa.className = "pan-privado-capa";
  capa.setAttribute("aria-hidden", "true");
  document.body.appendChild(capa);
  obs = new MutationObserver((ms) => { if (ms.some((m) => !(m.target instanceof Element && m.target.closest(".pan-privado-capa")))) pedir(); });
  obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["value", "class", "style", "hidden", "open"] });
  addEventListener("scroll", yaMismo, true);
  addEventListener("resize", yaMismo);
  addEventListener("input", pedir, true);
  addEventListener("click", altClic, true);
  pintar();
}
export function desactivarPrivado() {
  obs?.disconnect(); obs = null;
  removeEventListener("scroll", yaMismo, true);
  removeEventListener("resize", yaMismo);
  cancelAnimationFrame(raf); raf = 0;
  removeEventListener("input", pedir, true);
  removeEventListener("click", altClic, true);
  if (pend) clearTimeout(pend);
  pend = 0; aMano = [];
  capa?.remove(); capa = null;
}
