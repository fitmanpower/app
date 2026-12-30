// Cuántas hojas A4 ocupa cada día del menú impreso.
/** Alto útil de la hoja en px (A4 menos márgenes, con holgura porque cada navegador pone los suyos). */
export const ALTO = (262 * 96) / 25.4;
/** Letra más pequeña que se admite para que un día quepa en una hoja; si ni así, pasa a dos. */
const MINIMO = 0.8;

export type HojaDia = { escala: number; platos: string[] };

/** Reparte los platos de un día en hojas según lo que ocupa cada uno. */
export function repartirHojas(cabecera: number, platos: [string, number][], alto = ALTO): HojaDia[] {
  const total = cabecera + platos.reduce((a, [, h]) => a + h, 0);
  if (total <= alto) return [{ escala: 1, platos: platos.map(([m]) => m) }];
  if (total * MINIMO <= alto) return [{ escala: Math.floor((alto / total) * 100) / 100, platos: platos.map(([m]) => m) }];
  const hojas: HojaDia[] = [];
  let y = Infinity;
  for (const [m, h] of platos) {
    if (y + h > alto) { hojas.push({ escala: 1, platos: [] }); y = cabecera; }
    hojas[hojas.length - 1].platos.push(m);
    y += h;
  }
  return hojas;
}
