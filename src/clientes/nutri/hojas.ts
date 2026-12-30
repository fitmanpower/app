// Cuántas hojas A4 ocupa cada comida del menú impreso.
/** Alto útil de la hoja en px (A4 menos márgenes, con holgura porque cada navegador pone los suyos). */
export const ALTO = (262 * 96) / 25.4;
/** Letra más pequeña que se admite para que quepa en una hoja, y la que se usa si ni así cabe y hay que pasar a otra. */
export const MINIMO = 0.7, PARTIDA = 0.9;

/** La letra más grande con la que cabe en una hoja, o null si no cabe ni con la mínima. `alto`: lo que ocupa con cada tamaño. */
export function escalaQueCabe(alto: (escala: number) => number, max = ALTO): number | null {
  for (let e = 100; e >= MINIMO * 100; e -= 2) if (alto(e / 100) <= max) return e / 100;
  return null;
}

/** Reparte las opciones en hojas sin partir ninguna. */
export function repartirHojas(cabecera: number, opciones: [number, number][], max = ALTO): number[][] {
  const hojas: number[][] = [];
  let y = Infinity;
  for (const [d, h] of opciones) {
    if (y + h > max) { hojas.push([]); y = cabecera; }
    hojas[hojas.length - 1].push(d);
    y += h;
  }
  return hojas;
}
