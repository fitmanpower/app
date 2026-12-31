// El menú se enseña por comidas (desayunos, comidas, cenas…) con sus 7 opciones para elegir, no por días.
// Por dentro sigue siendo week[opción][comida].

/** Nombre del grupo de cada comida. */
export const GRUPO: Record<string, string> = { desayuno: "Desayunos", media: "Media mañana", comida: "Comidas", merienda: "Meriendas", cena: "Cenas" };

/** Opciones de una comida que tienen plato (posición en la semana). */
export const opcionesDe = (week: Record<string, unknown>[] | undefined, m: string) => (week || []).map((_, d) => d).filter((d) => week![d]?.[m]);

type Hechas = Record<string, number> | undefined;
const clave = (mn: number, fecha: string, m: string) => `${mn}|${fecha}|${m}`;

/** Qué opción (0 a 6) ha marcado ese día para esa comida; null si ninguna. */
export function elegida(done: Hechas, mn: number, fecha: string, m: string): number | null {
  const x = done?.[clave(mn, fecha, m)];
  return x ? x - 1 : null;
}

/** Marca la opción que ha comido ese día (una por comida; la misma opción se puede repetir otro día). Si ya estaba, la quita. */
export function marcarOpcion(done: Hechas, mn: number, fecha: string, m: string, d: number): Record<string, number> {
  const x = { ...(done || {}) }, key = clave(mn, fecha, m);
  if (x[key] === d + 1) delete x[key]; else x[key] = d + 1;
  return x;
}

/** Comidas marcadas de lunes a domingo de la semana de `hoy`. */
export function hechasSemana(done: Hechas, mn: number, hoy: string): number {
  const [y, m, d] = hoy.split("-").map(Number), dia = new Date(Date.UTC(y, m - 1, d));
  const lunes = dia.getTime() - ((dia.getUTCDay() + 6) % 7) * 864e5;
  const fechas = new Set(Array.from({ length: 7 }, (_, i) => new Date(lunes + i * 864e5).toISOString().slice(0, 10)));
  return Object.keys(done || {}).filter((key) => { const [n, f] = key.split("|"); return +n === mn && fechas.has(f); }).length;
}
