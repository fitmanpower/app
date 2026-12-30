// Motor de recetas: cuántas raciones aporta una receta, cómo se adaptan sus cantidades a las raciones
// de una comida, platos de cuchara, rangos por alimento y qué recetas puede tomar cada clienta.
// Portado de la app de recetas (adapt, serve, recFit, recExcluded) con los rangos de Carlos.

import datosRangos from './rangos.json' with { type: 'json' }
import { normalizar, type TipoAlimento, type Unidad } from './clasificar.ts'

export type Grupo = 'P' | 'C' | 'G'
export type PCG = Record<Grupo, number>
export type Comida = 'desayuno' | 'media' | 'comida' | 'merienda' | 'cena'
export type Dieta = 'todo' | 'vegetariana' | 'vegana'
export const GRUPOS: Grupo[] = ['P', 'C', 'G']

export type ComidaReceta = 'desayuno' | 'snack' | 'comida' | 'cena'

export interface AlimentoReceta {
  id: string
  nombre: string
  unidad: Unidad
  tipo: TipoAlimento
  /** Cantidad que hace 1 ración (de cada grupo en el que cuenta); null en los libres. */
  racion: number | null
  casera: string
}

export interface Ingrediente {
  alimento: AlimentoReceta
  /** Para 1 ración de receta (en las de cuchara, para 1 de las «personas» de la olla). */
  cantidad: number
}

export interface Receta {
  id: string
  nombre: string
  comida: ComidaReceta
  categoria: string
  cuchara: boolean
  personas: number
  etiquetas: string[]
  peso_racion: number | null
  ingredientes: Ingrediente[]
}

const CERO = (): PCG => ({ P: 0, C: 0, G: 0 })
const grupos = (t: TipoAlimento): Grupo[] => (t === 'V' ? [] : ([...t] as Grupo[]))

/** Qué recetas sirven para cada comida del día (las primeras, mejor). */
export const RECETAS_PARA: Record<Comida, ComidaReceta[]> = {
  desayuno: ['desayuno'],
  media: ['snack', 'desayuno'],
  merienda: ['snack', 'desayuno'],
  comida: ['comida', 'cena'],
  cena: ['cena', 'comida'],
}

// ===== Raciones =====

/** Raciones de cada grupo en el que cuenta el alimento: cantidad ÷ ración. Los libres no cuentan. */
export function racionesDe(alimento: AlimentoReceta, cantidad: number): number {
  return alimento.racion && alimento.tipo !== 'V' ? cantidad / alimento.racion : 0
}

/** Por debajo de esto (en la receta original) un ingrediente es una pizca: dar sabor o decorar. */
export const UMBRAL_PIZCA = 0.2

/**
 * Pizca: ajo, especias, un chorrito de vino o de leche, 3 g de sésamo para decorar…
 * Se queda con la cantidad de la receta (aunque esté fuera de rango) y no cuenta raciones.
 * Los huevos nunca: van siempre en unidades enteras.
 */
export function esPizca({ alimento, cantidad }: Ingrediente): boolean {
  return alimento.tipo !== 'V' && !!alimento.racion && cantidad / alimento.racion < UMBRAL_PIZCA && !vaPorUnidades(alimento)
}

/** Raciones P·C·G que suman los ingredientes (las pizcas y los libres no cuentan). */
export function aporte(ingredientes: (Ingrediente & { pizca?: boolean })[]): PCG {
  const total = CERO()
  for (const i of ingredientes) {
    if (i.pizca ?? esPizca(i)) continue
    const { alimento, cantidad } = i
    const n = racionesDe(alimento, cantidad)
    for (const g of grupos(alimento.tipo)) total[g] += n
  }
  return total
}

export const totalRaciones = (r: PCG) => r.P + r.C + r.G

/** Cuánto se aleja lo conseguido del objetivo (suma de diferencias en raciones). */
export function desajuste(objetivo: PCG, conseguido: PCG): number {
  return GRUPOS.reduce((s, g) => s + Math.abs(conseguido[g] - objetivo[g]), 0)
}

/** Cada grupo a menos de 0,3 raciones del objetivo. */
export function cuadra(objetivo: PCG, conseguido: PCG): boolean {
  return GRUPOS.every((g) => Math.abs(conseguido[g] - objetivo[g]) < 0.3)
}

/** Snacks (raciones libres): la receta escalada entera hasta ese total, con sus proporciones. */
export function objetivoSnack(receta: Pick<Receta, 'ingredientes'>, raciones: number): PCG {
  const base = aporte(receta.ingredientes)
  const total = totalRaciones(base)
  if (!total) return CERO()
  return { P: (base.P * raciones) / total, C: (base.C * raciones) / total, G: (base.G * raciones) / total }
}

// ===== Adaptar a unas raciones =====

/**
 * Factor por ingrediente para acercarse lo más posible al objetivo cambiando lo mínimo la receta.
 * Los ingredientes se agrupan por tipo (todos los «C» suben o bajan juntos…); los libres no se tocan.
 * Cada factor entre 0 (0,25 en los mixtos) y 3, con un pequeño empuje hacia 1 para no deformar la receta.
 */
export function adaptar(ingredientes: Ingrediente[], objetivo: PCG): { factores: number[]; conseguido: PCG } {
  const bloques = new Map<TipoAlimento, number[]>()
  ingredientes.forEach((ing, i) => {
    const { alimento } = ing
    if (alimento.tipo === 'V' || !alimento.racion || esPizca(ing)) return
    bloques.set(alimento.tipo, [...(bloques.get(alimento.tipo) ?? []), i])
  })
  const tipos = [...bloques.keys()]
  const aportes = tipos.map((t) => aporte(bloques.get(t)!.map((i) => ingredientes[i])))
  const x = tipos.map(() => 1)
  const minimo = tipos.map((t) => (t.length === 1 ? 0 : 0.25))
  const lambda = 0.08

  for (let vuelta = 0; vuelta < 120; vuelta++) {
    for (let j = 0; j < tipos.length; j++) {
      let a2 = 0
      let ar = 0
      for (const g of GRUPOS) {
        let resto = 0
        tipos.forEach((_, i) => {
          if (i !== j) resto += aportes[i][g] * x[i]
        })
        a2 += aportes[j][g] ** 2
        ar += aportes[j][g] * (objetivo[g] - resto)
      }
      x[j] = Math.min(3, Math.max(minimo[j], (ar + lambda) / (a2 + lambda)))
    }
  }

  const factores = ingredientes.map(() => 1)
  tipos.forEach((t, i) => bloques.get(t)!.forEach((idx) => (factores[idx] = x[i])))
  const conseguido = CERO()
  tipos.forEach((_, i) => GRUPOS.forEach((g) => (conseguido[g] += aportes[i][g] * x[i])))
  return { factores, conseguido }
}

/**
 * Platos de cuchara: se cocina la olla entera y se sirve la parte que le toca.
 * Factor = el grupo que antes se llena (sin pasarse), entre 0,3 y 2,5 raciones de receta.
 */
export function servir(receta: Pick<Receta, 'ingredientes' | 'peso_racion'>, objetivo: PCG): { factor: number; conseguido: PCG; gramos: number | null } {
  const base = aporte(receta.ingredientes)
  let f = Infinity
  for (const g of GRUPOS) if (base[g] >= 0.3 && objetivo[g] > 0) f = Math.min(f, objetivo[g] / base[g])
  if (!Number.isFinite(f)) f = 1
  f = Math.max(0.3, Math.min(2.5, f))
  return {
    factor: f,
    conseguido: { P: base.P * f, C: base.C * f, G: base.G * f },
    gramos: receta.peso_racion ? redondear(receta.peso_racion * f, 'g') : null,
  }
}

const conseguidoPara = (receta: Receta, objetivo: PCG) => (receta.cuchara ? servir(receta, objetivo).conseguido : adaptar(receta.ingredientes, objetivo).conseguido)

/**
 * Vegetarianas y veganas: el tipo de ración se puede adaptar si se mantiene el total de la comida
 * (la proteína vegetal casi siempre trae hidrato o grasa).
 */
export const tipoFlexible = (dieta: Dieta) => dieta !== 'todo'

/** Raciones redondeadas a cuartos sin cambiar el total (la diferencia va al grupo mayor). */
export function aCuartos(r: PCG, total: number): PCG {
  const q: PCG = { P: Math.round(r.P * 4) / 4, C: Math.round(r.C * 4) / 4, G: Math.round(r.G * 4) / 4 }
  const mayor = GRUPOS.reduce((a, g) => (q[g] > q[a] ? g : a), 'P' as Grupo)
  q[mayor] = Math.max(0, Math.round((q[mayor] + total - totalRaciones(q)) * 4) / 4)
  return q
}

/**
 * El reparto más parecido al de la comida que esta receta puede cumplir, con el mismo total:
 * lo que la receta consigue acercándose al objetivo, escalado al total de raciones.
 */
export function objetivoFlexible(receta: Receta, objetivo: PCG, total = totalRaciones(objetivo)): PCG {
  const c = receta.cuchara ? aporte(receta.ingredientes) : conseguidoPara(receta, objetivo)
  return escalar(c, total, objetivo)
}

function escalar(c: PCG, total: number, siNada: PCG): PCG {
  const t = totalRaciones(c)
  if (!t || !total) return siNada
  return aCuartos({ P: (c.P * total) / t, C: (c.C * total) / t, G: (c.G * total) / t }, total)
}

/** Qué tal encaja la receta con el objetivo (menos es mejor). Con tipo flexible, cuenta también adaptar el tipo de ración. */
export function encaje(receta: Receta, objetivo: PCG, flexible = false): number {
  const exacto = desajuste(objetivo, conseguidoPara(receta, objetivo))
  if (!flexible) return exacto
  const otro = objetivoFlexible(receta, objetivo)
  const c = conseguidoPara(receta, otro)
  // Las que menos cambian su reparto, primero
  return Math.min(exacto, desajuste(otro, c) + Math.abs(totalRaciones(c) - totalRaciones(objetivo)) + 0.1 + 0.25 * desajuste(objetivo, otro))
}

// ===== Rangos y redondeo =====

interface Rango {
  grupo: string
  patron: RegExp
  min: number
  max: number
  unidad: 'g' | 'ml' | 'ud'
}

const RANGOS: Rango[] = datosRangos.rangos.map((r) => ({
  grupo: r.grupo,
  // Al principio de palabra: «piña» sí, «espinacas» no
  patron: new RegExp(`\\b(?:${r.patron.replace(/^\^/, '')})`),
  min: r.min,
  max: r.max,
  unidad: (r as { unidad?: string }).unidad === 'ud' ? 'ud' : (r as { unidad?: string }).unidad === 'ml' ? 'ml' : 'g',
}))

/** Rango de cantidad de un alimento según la tabla de Carlos (el primero que encaja), o null. */
export function rangoDe(nombre: string): Rango | null {
  const n = normalizar(nombre)
  return RANGOS.find((r) => r.patron.test(n)) ?? null
}

/** Gramos de 1 unidad según la medida casera («1 huevo L sin cáscara 60 g» → 60). */
export function gramosPorUnidad(casera: string): number | null {
  const m = /^1\s+[^\d]*?(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i.exec(casera.trim())
  return m ? Number(m[1].replace(',', '.')) : null
}

/** Huevos, claras y yemas: siempre en unidades enteras. Devuelve cuánto es 1 unidad (1 si ya se mide en unidades). Las claras de bote van en gramos. */
export function vaPorUnidades(alimento: Pick<AlimentoReceta, 'nombre' | 'casera' | 'unidad'>): number | null {
  if (!/\b(huevos?|claras?|yemas?)\b/.test(normalizar(alimento.nombre))) return null
  return alimento.unidad === 'ud' ? 1 : gramosPorUnidad(alimento.casera)
}

/** Redondeo para la cocina: medias por debajo de 5, enteros hasta 50 y de 5 en 5 a partir de ahí. */
export function redondear(cantidad: number, unidad: Unidad): number {
  if (unidad === 'ud') return Math.max(0.5, Math.round(cantidad * 2) / 2)
  if (cantidad < 5) return Math.max(0.5, Math.round(cantidad * 2) / 2)
  if (cantidad < 50) return Math.round(cantidad)
  return Math.round(cantidad / 5) * 5
}

export interface LineaAdaptada {
  alimento: AlimentoReceta
  /** Cantidad final (redondeada) para 1 ración de receta adaptada. */
  cantidad: number
  /** Unidades enteras si va por unidades (huevos). */
  unidades: number | null
  raciones: number
  /** Pizca para dar sabor o decorar: cantidad de la receta y no cuenta raciones. */
  pizca: boolean
  /** Motivo si la cantidad se ha tenido que limitar por su rango. */
  limitado: string | null
}

export interface RecetaAdaptada {
  lineas: LineaAdaptada[]
  conseguido: PCG
  cuadra: boolean
  /** Para el entrenador: qué no termina de cuadrar. */
  revisar: string[]
  /** Platos de cuchara: cuántas raciones de receta se sirve y cuántos gramos de guiso. */
  cuchara: { factor: number; gramos: number | null } | null
  /** Raciones a las que se ha adaptado (las de la comida o, si se ha adaptado el tipo, otras con el mismo total). */
  objetivo: PCG
  /** Se ha cambiado el tipo de ración manteniendo el total (solo vegetarianas y veganas). */
  tipoAdaptado: boolean
}

/**
 * Cantidades de la receta para un objetivo de raciones.
 * Los rangos solo impiden que el ajuste saque un alimento de su rango: si la receta original ya
 * lleva menos o más, esa cantidad se respeta. Las pizcas no se tocan ni cuentan.
 */
export function adaptarReceta(receta: Receta, objetivo: PCG, flexible = false): RecetaAdaptada {
  const exacta = adaptarExacta(receta, objetivo)
  if (!flexible || exacta.cuadra) return exacta
  // Se parte de lo que la receta consigue de verdad (con sus rangos) y se escala al total; se afina hasta 3 veces
  const total = totalRaciones(objetivo)
  let actual = exacta
  for (let i = 0; i < 3; i++) {
    const otro = escalar(actual.conseguido, total, objetivo)
    actual = adaptarExacta(receta, otro)
    if (actual.cuadra && Math.abs(totalRaciones(actual.conseguido) - total) < 0.3) return { ...actual, tipoAdaptado: true }
  }
  return exacta
}

function adaptarExacta(receta: Receta, objetivo: PCG): RecetaAdaptada {
  if (receta.cuchara) {
    const s = servir(receta, objetivo)
    const lineas = receta.ingredientes.map((ing) => linea(ing.alimento, ing.cantidad * receta.personas, ing.cantidad * receta.personas, null, esPizca(ing)))
    const revisar = cuadra(objetivo, s.conseguido) ? [] : ['Con su ración de guiso no cuadran todos los grupos: completa el plato o elige otra receta.']
    return { lineas, conseguido: s.conseguido, cuadra: !revisar.length, revisar, cuchara: { factor: s.factor, gramos: s.gramos }, objetivo, tipoAdaptado: false }
  }

  const { factores } = adaptar(receta.ingredientes, objetivo)
  const lineas = receta.ingredientes.map((ing, i) => {
    const { alimento, cantidad } = ing
    if (esPizca(ing)) return linea(alimento, cantidad, cantidad, null, true)
    let deseada = cantidad * factores[i]
    let limitado: string | null = null
    const rango = alimento.tipo === 'V' ? null : rangoDe(alimento.nombre)
    if (rango && rango.unidad !== 'ud' && factores[i] !== 1) {
      const min = Math.min(rango.min, cantidad)
      const max = Math.max(rango.max, cantidad)
      if (deseada > max) [deseada, limitado] = [max, `${rango.grupo}: máximo ${max} ${alimento.unidad}`]
      else if (deseada < min) [deseada, limitado] = [min, `${rango.grupo}: mínimo ${min} ${alimento.unidad}`]
    }
    return linea(alimento, deseada, cantidad, limitado, false)
  })
  const conseguido = aporte(lineas)
  const ok = cuadra(objetivo, conseguido)
  const revisar = ok ? [] : [...lineas.filter((l) => l.limitado).map((l) => `${l.alimento.nombre}: ${l.limitado}`), 'Las raciones no cuadran del todo con esta receta.']
  return { lineas, conseguido, cuadra: ok, revisar, cuchara: null, objetivo, tipoAdaptado: false }
}

function linea(alimento: AlimentoReceta, deseada: number, original: number, limitado: string | null, pizca: boolean): LineaAdaptada {
  if (pizca) return { alimento, cantidad: redondear(original, alimento.unidad), unidades: null, raciones: 0, pizca, limitado: null }
  const porUnidad = vaPorUnidades(alimento)
  let cantidad: number
  let unidades: number | null = null
  if (porUnidad) {
    // Huevos enteros: entre 1 y 3 (o los que ya traiga la receta); claras y yemas sin tope
    const n = normalizar(alimento.nombre)
    const rango = rangoDe(alimento.nombre)
    const esHuevo = rango?.unidad === 'ud' && /\bhuevo/.test(n) && !/\b(clara|yema)/.test(n)
    const maxUds = esHuevo ? Math.max(rango.max, Math.round(original / porUnidad)) : Infinity
    unidades = Math.min(maxUds, Math.max(1, Math.round(deseada / porUnidad)))
    if (unidades === maxUds && deseada / porUnidad > maxUds + 0.5) limitado = `Huevos: máximo ${maxUds}`
    cantidad = unidades * porUnidad
  } else {
    cantidad = redondear(deseada, alimento.unidad)
  }
  return { alimento, cantidad, unidades, raciones: racionesDe(alimento, cantidad), pizca, limitado }
}

/** Dieta de la clienta, por las etiquetas de la receta. Lo que no quiere comer lo mira `vetos` en motor.ts. */
export function aptaDieta(receta: Pick<Receta, 'etiquetas'>, dieta: Dieta): boolean {
  const et = receta.etiquetas
  if (dieta === 'vegana') return et.includes('Vegana')
  if (dieta === 'vegetariana') return et.includes('Vegetariana') || et.includes('Vegana')
  return true
}

/** Lo que aporta 1 ración de un plato de cuchara, calculado desde los datos: «1,1 P + 1,6 C + 0,7 G». */
export function textoAporte(receta: Pick<Receta, 'ingredientes'>): string {
  const a = aporte(receta.ingredientes)
  return GRUPOS.map((g) => [g, Math.round(a[g] * 10) / 10] as const).filter(([, n]) => n > 0).map(([g, n]) => `${String(n).replace('.', ',')} ${g}`).join(' + ')
}
