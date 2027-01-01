// Cómo queda un mensaje de la campaña al enviarse. Funciones puras para poder probarlas con `node --test`.

export type Trozo = { t: string; /** Variable sin valor: se enviaría vacía o sin cambiar. */ falta?: true; enlace?: true; estilo?: "b" | "i" | "s" };

const VAR = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;
/** Igual que «rellenar» en mkt-comunidades: la clave tal cual y, si no está, en minúsculas. */
const valor = (vars: Record<string, string>, k: string) => vars[k] ?? vars[k.toLowerCase()];

/** Variables que usa un texto y que están vacías o no existen. */
export function faltan(textos: (string | null | undefined)[], vars: Record<string, string>): string[] {
  return [...new Set(textos.flatMap((t) => [...(t ?? "").matchAll(VAR)].map((m) => m[1]).filter((k) => !valor(vars, k)?.trim())))];
}

/** El texto con sus variables puestas, partido en lo que se pinta distinto: *negrita*, _cursiva_, ~tachado~, enlaces y variables que faltan. */
export function trozos(texto: string, vars: Record<string, string>): Trozo[] {
  // Las que faltan van marcadas con caracteres de uso privado, para que el formato no las parta.
  const lleno = texto.replace(VAR, (_m, k: string) => { const v = valor(vars, k); return v?.trim() ? v : `\uE000${k}\uE001`; });
  const out: Trozo[] = [];
  const llano = (s: string, estilo?: Trozo["estilo"]) => {
    for (const x of s.split(/(\uE000[^\uE001]*\uE001)/)) if (x) out.push({ ...(x[0] === "\uE000" ? { t: x.slice(1, -1), falta: true as const } : { t: x }), ...(estilo ? { estilo } : {}) });
  };
  // Los enlaces, aparte: sus guiones bajos no son cursiva. Los signos del final son del texto, no del enlace.
  for (const p of lleno.split(/(https?:\/\/[^\s<>"')\uE000]*[^\s<>"')\uE000.,;:!?*~])/g)) {
    if (/^https?:\/\/./.test(p)) { out.push({ t: p, enlace: true }); continue; }
    // Lo que coincide queda en las posiciones impares.
    for (const [i, x] of p.split(/(\*[^*\s](?:[^*\n]*[^*\s])?\*|(?<![\w{])_[^_\s](?:[^_\n]*[^_\s])?_(?!\w)|~[^~\s](?:[^~\n]*[^~\s])?~)/g).entries()) {
      const e = i % 2 ? ({ "*": "b", _: "i", "~": "s" } as const)[x[0] as "*"] : undefined;
      llano(e ? x.slice(1, -1) : x, e);
    }
  }
  return out;
}
