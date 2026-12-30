// Criterio oficial de FITMANPOWER (30-dic): en qué grupo cuenta un alimento y cuánto es 1 ración.

export type TipoAlimento = 'P' | 'C' | 'G' | 'PC' | 'PG' | 'CG' | 'PCG' | 'V'
export type Unidad = 'g' | 'ml' | 'ud'

/** Minúsculas, sin tildes y con un solo espacio entre palabras. */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** 1 ración = 100 kcal de cada grupo en el que cuenta. En unidades, de media en media; en g o ml, entero por debajo de 20 y de 5 en 5 desde ahí. */
export function racionCalculada(tipo: TipoAlimento, unidad: Unidad, cantidadRef: number, kcal: number): number | null {
  if (tipo === 'V' || !(kcal > 0)) return null
  const bruta = (cantidadRef * 100 * tipo.length) / kcal
  if (unidad === 'ud') return Math.max(0.5, Math.round(bruta * 2) / 2)
  return bruta < 20 ? Math.max(1, Math.round(bruta)) : Math.round(bruta / 5) * 5
}

const LEGUMBRE = /\b(garbanzos?|lentejas?|alubias?|judias? (secas?|pintas?|blancas?|negras?)|frijoles|altramu(z|ces)|azukis?)\b/
const ALCOHOL = /\b(cervezas?|vinos?|sidras?|cava|champan|vermut|licor(es)?|ron|ginebra|whisky|vodka)\b/
const SIN_ALCOHOL = /\b(sin alcohol|0,0|vinagre)\b/
const MINIMO = { P: 30, C: 23, G: 23 }

/**
 * Alimento nuevo (el que añade la clienta o uno sin tipo): reglas 1 a 4, en ese orden. Macros por 100 g o ml, o por unidad.
 * Los que ya están en la base NO pasan por aquí: se respeta el tipo de la nutricionista. null si no hay datos.
 */
export function clasificar(
  a: { nombre?: string; esVerdura?: boolean; proteinas: number; hidratos: number; grasas: number },
  unidad: Unidad,
): { tipo: TipoAlimento; racion: number | null; kcal: number } | null {
  const k = { P: a.proteinas * 4, C: a.hidratos * 4, G: a.grasas * 9 }
  const kcal = k.P + k.C + k.G
  if (a.esVerdura) return { tipo: 'V', racion: null, kcal }
  if (!(kcal > 0)) return null
  const con = (tipo: TipoAlimento) => ({ tipo, racion: racionCalculada(tipo, unidad, unidad === 'ud' ? 1 : 100, kcal), kcal })
  const n = normalizar(a.nombre || '')
  if (LEGUMBRE.test(n)) return con('PC')
  if (ALCOHOL.test(n) && !SIN_ALCOHOL.test(n)) return con('C')
  if (unidad !== 'ud' && kcal < 20) return con('V')
  const grupos = ['P', 'C', 'G'] as const
  const pct = (g: 'P' | 'C' | 'G') => (100 * k[g]) / kcal
  const solo = grupos.find((g) => pct(g) >= 67)
  if (solo) return con(solo)
  return con((grupos.filter((g) => pct(g) >= MINIMO[g]).join('') || grupos.reduce((x, y) => (k[x] >= k[y] ? x : y))) as TipoAlimento)
}
