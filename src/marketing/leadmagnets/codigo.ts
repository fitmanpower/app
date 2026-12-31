// El código de una página, para editarlo a mano: las fotos y archivos que lleva dentro (cientos de miles de letras) se enseñan como [[archivo-1]] y vuelven a su sitio al guardar.
const LARGO = /[A-Za-z0-9+/]{2000,}={0,2}/g, MARCA = /\[\[archivo-(\d+)\]\]/g;

export function plegar(html: string): { codigo: string; archivos: string[] } {
  if (html.includes("[[archivo-")) return { codigo: html, archivos: [] };
  const archivos: string[] = [];
  return { codigo: html.replace(LARGO, (x) => { const i = archivos.indexOf(x); return `[[archivo-${i < 0 ? archivos.push(x) : i + 1}]]`; }), archivos };
}
/** falta = una marca que no es de esta página (código copiado de otra). */
export function desplegar(codigo: string, archivos: string[]): { html: string; falta: string } {
  if (!archivos.length) return { html: codigo, falta: "" };
  let falta = "";
  const html = codigo.replace(MARCA, (m, n: string) => archivos[Number(n) - 1] ?? ((falta ||= m), m));
  return { html, falta };
}
