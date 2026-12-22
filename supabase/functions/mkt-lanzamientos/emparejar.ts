// Qué directo del canal es de cada clase: el que está programado más cerca de su hora (hasta 3 h). Sin dependencias, para poder probarlo.
export type Clase = { ed: string; k: string; at: string; url: string };
export type Directo = { id: string; at: string; titulo: string };
const MARGEN = 3 * 3600e3;

/** url null = el directo que tenía ya no está en el canal a esa hora. Las clases sin cambios posibles no salen. */
export function emparejar(clases: Clase[], directos: Directo[], ahora: number): { clase: Clase; url: string | null }[] {
  const pares = clases.flatMap((c, i) => directos.map((d, j) => ({ i, j, dif: Math.abs(Date.parse(c.at) - Date.parse(d.at)) }))).filter((p) => p.dif <= MARGEN).sort((a, b) => a.dif - b.dif);
  const de = new Map<number, string>(), usados = new Set<number>();
  for (const p of pares) if (!de.has(p.i) && !usados.has(p.j)) { de.set(p.i, `https://www.youtube.com/watch?v=${directos[p.j].id}`); usados.add(p.j); }
  return clases.flatMap<{ clase: Clase; url: string | null }>((clase, i) => {
    const url = de.get(i);
    if (url) return [{ clase, url }];
    // Al terminar, el directo deja de salir en la lista: solo se quita el enlace si la clase aún no ha empezado.
    return clase.url && Date.parse(clase.at) > ahora + 15 * 60e3 ? [{ clase, url: null }] : [];
  });
}
