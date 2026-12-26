// Texto con formato de los formularios. Se guarda como texto plano con marcas sencillas
// (así no se guarda HTML y el texto sigue leyéndose bien en cualquier sitio):
//   **negrita**  *cursiva*  __subrayado__  ~~tachado~~  [texto](https://enlace)
//   «- » al principio de la línea = viñeta · «1. » = lista numerada · 2 espacios delante por cada subnivel
//   «[centro] », «[derecha] », «[justificar] » al principio de la línea = alineación
// Una línea vacía separa párrafos. Los textos antiguos (sin marcas) se ven igual que antes.
// Aquí solo se lee el texto (sin React): lo usa también la función mkt-contratos para hacer el PDF (npm run copiar-contratos).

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
