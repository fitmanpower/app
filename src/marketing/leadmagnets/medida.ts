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

export type SalidaMedida = { respuesta: string; ficha: Record<string, unknown>; html: string; cambios: Cambio[]; cortada: boolean };
/** Lee lo que devuelve el agente. Va con etiquetas y no en JSON: metida dentro de un JSON, una página entera hace que Gemini se quede en bucle. */
export function leerSalida(t: string): SalidaMedida {
  // Quita el salto de línea de cada extremo y, si las pone, las ``` de código; el resto de espacios cuenta (los trozos tienen que ser exactos).
  const limpio = (x: string) => x.replace(/^\r?\n/, "").replace(/\r?\n[ \t]*$/, "").replace(/^\s*```\w*\r?\n/, "").replace(/\r?\n```\s*$/, "");
  // La página se busca hasta su última etiqueta de cierre, y lo demás, fuera de ella.
  const a = t.indexOf("<lm-pagina>"), b = t.lastIndexOf("</lm-pagina>"), html = a >= 0 && b > a ? limpio(t.slice(a + 11, b)) : "", resto = html ? t.slice(0, a) + t.slice(b + 12) : t;
  const una = (k: string) => resto.match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`))?.[1] ?? "";
  let ficha: Record<string, unknown> = {};
  try { const j = JSON.parse(limpio(una("lm-ficha")) || "{}"); if (j && typeof j === "object" && !Array.isArray(j)) ficha = j; } catch { /* sin ficha: se queda la que había */ }
  const cambios = [...resto.matchAll(/<lm-buscar>([\s\S]*?)<\/lm-buscar>\s*<lm-poner>([\s\S]*?)<\/lm-poner>/g)].map((m) => ({ buscar: limpio(m[1]), cambiar: limpio(m[2]) }));
  const abre = (k: string) => t.split(`<${k}>`).length - 1;
  return { respuesta: una("lm-respuesta").trim(), ficha, html, cambios, cortada: (a >= 0 && !html) || abre("lm-buscar") !== cambios.length };
}
