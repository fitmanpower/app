// Cambios sobre una landing (sin tocar la original): añadir, mover, duplicar y borrar bloques y secciones.
import { conIdsNuevos, nuevaColumna, nuevaSeccion, type Bloque, type Columna, type Landing, type Seccion } from "./modelo";

const copia = (l: Landing): Landing => ({ ...l, secciones: l.secciones.map((s) => ({ ...s, columnas: s.columnas.map((c) => ({ ...c, bloques: [...c.bloques] })) })) });

export function donde(l: Landing, bid: string): { s: number; c: number; b: number } | null {
  for (let s = 0; s < l.secciones.length; s++) for (let c = 0; c < l.secciones[s].columnas.length; c++) {
    const b = l.secciones[s].columnas[c].bloques.findIndex((x) => x.id === bid);
    if (b >= 0) return { s, c, b };
  }
  return null;
}
export function columnaDe(l: Landing, cid: string): { s: number; c: number } | null {
  for (let s = 0; s < l.secciones.length; s++) { const c = l.secciones[s].columnas.findIndex((x) => x.id === cid); if (c >= 0) return { s, c }; }
  return null;
}
export const bloqueDe = (l: Landing, bid: string): Bloque | null => { const d = donde(l, bid); return d ? l.secciones[d.s].columnas[d.c].bloques[d.b] : null; };
export const seccionDeBloque = (l: Landing, bid: string): Seccion | null => { const d = donde(l, bid); return d ? l.secciones[d.s] : null; };

export function cambiarBloque(l: Landing, bid: string, cambio: Partial<Bloque>): Landing {
  const d = donde(l, bid); if (!d) return l;
  const n = copia(l), col = n.secciones[d.s].columnas[d.c];
  col.bloques[d.b] = { ...col.bloques[d.b], ...cambio } as Bloque;
  return n;
}
export function cambiarSeccion(l: Landing, sid: string, cambio: Partial<Seccion>): Landing {
  return { ...l, secciones: l.secciones.map((s) => (s.id === sid ? { ...s, ...cambio } : s)) };
}
export function cambiarColumna(l: Landing, cid: string, cambio: Partial<Columna>): Landing {
  return { ...l, secciones: l.secciones.map((s) => ({ ...s, columnas: s.columnas.map((c) => (c.id === cid ? { ...c, ...cambio } : c)) })) };
}

/** Pone un bloque en una columna, en la posición i (al final si no se dice). Si el bloque ya estaba en la página, lo mueve. */
export function ponerBloque(l: Landing, b: Bloque, cid: string, i?: number): Landing {
  let n = copia(l);
  const antes = donde(n, b.id);
  if (antes) {
    n.secciones[antes.s].columnas[antes.c].bloques.splice(antes.b, 1);
    const dc = columnaDe(n, cid);
    if (dc && dc.s === antes.s && dc.c === antes.c && i != null && i > antes.b) i--;
  }
  const dc = columnaDe(n, cid);
  if (!dc) return l;
  const bl = n.secciones[dc.s].columnas[dc.c].bloques;
  bl.splice(i == null ? bl.length : Math.max(0, Math.min(i, bl.length)), 0, b);
  n = { ...n };
  return n;
}

/** Dónde va un bloque nuevo al pulsarlo (sin arrastrar): después del elegido, o al final de la sección elegida o de la última. */
export function anadirBloque(l: Landing, b: Bloque, sel: { t: string; id: string } | null): Landing {
  if (sel?.t === "b") { const d = donde(l, sel.id); if (d) return ponerBloque(l, b, l.secciones[d.s].columnas[d.c].id, d.b + 1); }
  if (sel?.t === "c") return ponerBloque(l, b, sel.id);
  const s = (sel?.t === "s" && l.secciones.find((x) => x.id === sel.id)) || l.secciones.at(-1);
  if (!s) return { ...l, secciones: [nuevaSeccion("Sección 1", 1, [b])] };
  return ponerBloque(l, b, s.columnas[0].id);
}

export function moverBloque(l: Landing, bid: string, paso: -1 | 1): Landing {
  const d = donde(l, bid); if (!d) return l;
  const n = copia(l), bl = n.secciones[d.s].columnas[d.c].bloques, j = d.b + paso;
  if (j >= 0 && j < bl.length) { [bl[d.b], bl[j]] = [bl[j], bl[d.b]]; return n; }
  // Al llegar al borde, pasa a la sección de arriba o de abajo.
  const s2 = d.s + paso;
  if (s2 < 0 || s2 >= n.secciones.length) return l;
  const [b] = bl.splice(d.b, 1);
  const c2 = n.secciones[s2].columnas[Math.min(d.c, n.secciones[s2].columnas.length - 1)];
  if (paso < 0) c2.bloques.push(b); else c2.bloques.unshift(b);
  return n;
}
export function duplicarBloque(l: Landing, bid: string): { l: Landing; id: string } {
  const d = donde(l, bid); if (!d) return { l, id: bid };
  const n = copia(l), bl = n.secciones[d.s].columnas[d.c].bloques, nuevo = conIdsNuevos(bl[d.b]);
  bl.splice(d.b + 1, 0, nuevo);
  return { l: n, id: nuevo.id };
}
export function borrarBloque(l: Landing, bid: string): Landing {
  const d = donde(l, bid); if (!d) return l;
  const n = copia(l); n.secciones[d.s].columnas[d.c].bloques.splice(d.b, 1);
  return n;
}

export function anadirSeccion(l: Landing, s: Seccion, despuesDe?: string): Landing {
  const i = despuesDe ? l.secciones.findIndex((x) => x.id === despuesDe) : -1;
  const secciones = [...l.secciones];
  secciones.splice(i >= 0 ? i + 1 : secciones.length, 0, s);
  return { ...l, secciones };
}
export function moverSeccion(l: Landing, sid: string, paso: -1 | 1): Landing {
  const i = l.secciones.findIndex((x) => x.id === sid), j = i + paso;
  if (i < 0 || j < 0 || j >= l.secciones.length) return l;
  const secciones = [...l.secciones];
  [secciones[i], secciones[j]] = [secciones[j], secciones[i]];
  return { ...l, secciones };
}
export function duplicarSeccion(l: Landing, sid: string): { l: Landing; id: string } {
  const s = l.secciones.find((x) => x.id === sid); if (!s) return { l, id: sid };
  const nueva = { ...conIdsNuevos(s), nombre: `${s.nombre} (copia)` };
  return { l: anadirSeccion(l, nueva, sid), id: nueva.id };
}
export const borrarSeccion = (l: Landing, sid: string): Landing => ({ ...l, secciones: l.secciones.filter((x) => x.id !== sid) });

/** Cambia el número de columnas; si se quitan, sus bloques pasan a la última que queda. */
export function columnas(l: Landing, sid: string, n: number): Landing {
  return { ...l, secciones: l.secciones.map((s) => {
    if (s.id !== sid || n < 1 || n === s.columnas.length) return s;
    if (n > s.columnas.length) return { ...s, columnas: [...s.columnas.map((c) => ({ ...c, ancho: undefined })), ...Array.from({ length: n - s.columnas.length }, () => nuevaColumna())] };
    const quedan = s.columnas.slice(0, n).map((c) => ({ ...c, ancho: undefined, bloques: [...c.bloques] }));
    s.columnas.slice(n).forEach((c) => quedan[n - 1].bloques.push(...c.bloques));
    return { ...s, columnas: quedan };
  }) };
}
