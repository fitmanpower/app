// Páginas a medida (tipo «medida»): comprobaciones sobre el HTML y los cambios que pide el agente. Funciones puras, sin importar nada:
// la función mkt-ia-lead-magnet lleva una copia (npm run copiar-lead-magnets).

export const MAX_HTML = 600000;

/** Código de un artefacto de React (JSX): no se puede enseñar tal cual, el agente lo pasa a HTML. */
export const esReact = (t: string) => !/<(!doctype|html|body)\b/i.test(t) && (/^\s*import\s[^\n]*from\s+["']/m.test(t) || /\bexport\s+default\b/.test(t) || /\bclassName=/.test(t) && !/<script\b/i.test(t));
/** ¿La página ya dice qué se contesta? Si no, solo se miden visitas, botones y campos. */
export const midePreguntas = (h: string) => /data-lm-pregunta|LM\.responder/.test(h);

/** Lo que puede leer alguien: sin estilos, etiquetas ni imágenes incrustadas (los textos de dentro del código sí cuentan). */
export const textoDeHtml = (h: string) => h.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/data:[\w/+.-]+;base64,[\w+/=]+/g, " ").replace(/<\/?[a-z][^>]*>/gi, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

export function avisosMedida(h: string, revisarCopy: (t: string) => string[]): string[] {
  if (!h.trim()) return [];
  const out: string[] = revisarCopy(textoDeHtml(h));
  if (/window\.(claude|storage)\b|\bclaude\.complete\b/.test(h)) out.push("usa funciones que solo existen dentro de Claude: pide al agente que las quite");
  if (/<input[^>]+type=["']?(email|tel|password)/i.test(h)) out.push("pide email, teléfono o contraseña");
  if (!/wa\.me|LM\.whatsapp|data-lm=["']?whatsapp|api\.whatsapp/i.test(h)) out.push("no tiene botón de WhatsApp");
  if (/location(\.href)?\s*=\s*["'`]https:\/\/(wa\.me|api\.whatsapp)/i.test(h)) out.push("abre WhatsApp de una forma que aquí no funciona: pide al agente que use el botón de WhatsApp de la app");
  return out;
}

/** Las imágenes incrustadas ocupan mucho y a la IA no le sirven: se cambian por una marca y se vuelven a poner al final. */
export function sinImagenes(h: string): { html: string; poner: (t: string) => string } {
  const fotos: string[] = [];
  const html = h.replace(/data:[\w/+.-]+;base64,[\w+/=]{400,}/g, (x) => { let i = fotos.indexOf(x); if (i < 0) i = fotos.push(x) - 1; return `IMAGEN_INCRUSTADA_${i}_`; });
  return { html, poner: (t) => t.replace(/IMAGEN_INCRUSTADA_(\d+)_/g, (m, i) => fotos[Number(i)] ?? m) };
}

export type Cambio = { buscar: string; cambiar: string };
/** Aplica los cambios en orden. Cada «buscar» tiene que estar una sola vez; los que no, se devuelven en «mal» y no se aplica nada. */
export function aplicarCambios(h: string, cs: Cambio[]): { html: string; mal: string[] } {
  let html = h; const mal: string[] = [];
  for (const c of cs) {
    const i = c.buscar ? html.indexOf(c.buscar) : -1;
    if (i < 0) mal.push(`No está: ${c.buscar.slice(0, 200)}`);
    else if (html.indexOf(c.buscar, i + 1) >= 0) mal.push(`Está más de una vez: ${c.buscar.slice(0, 200)}`);
    else html = html.slice(0, i) + c.cambiar + html.slice(i + c.buscar.length);
  }
  return mal.length ? { html: h, mal } : { html, mal };
}
