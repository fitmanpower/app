// Reparte las llamadas de un día que coinciden en hora en carriles, para que se vean una al lado de otra y no una encima de otra.
export type Tramo = { id: string; inicio: string; fin: string };
/** Por llamada: carril (0…n-1) y cuántos carriles tiene su grupo. minMin = minutos que ocupa como mínimo en pantalla. */
export function carriles(tramos: Tramo[], minMin = 25): Map<string, { c: number; n: number }> {
  const out = new Map<string, { c: number; n: number }>();
  const xs = tramos.map((t) => { const a = Date.parse(t.inicio); return { id: t.id, a, b: Math.max(Date.parse(t.fin), a + minMin * 60e3) }; }).sort((x, y) => x.a - y.a || y.b - x.b);
  let grupo: { id: string; c: number }[] = [], fines: number[] = [], hasta = -Infinity;
  const cerrar = () => { for (const g of grupo) out.set(g.id, { c: g.c, n: fines.length }); grupo = []; fines = []; };
  for (const x of xs) {
    if (x.a >= hasta) cerrar();
    const libre = fines.findIndex((f) => f <= x.a), c = libre < 0 ? fines.length : libre;
    fines[c] = x.b; grupo.push({ id: x.id, c });
    hasta = grupo.length === 1 ? x.b : Math.max(hasta, x.b);
  }
  cerrar();
  return out;
}
