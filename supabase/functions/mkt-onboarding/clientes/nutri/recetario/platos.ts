// Del recetario al menú: elige las recetas que mejor encajan con las raciones de cada comida, las adapta y las deja
// como un plato del menú (con sus ingredientes en raciones). El plato guarda lo justo de la receta (`rx`) para poder
// rehacerlo si cambian las raciones, sin tener que cargar el recetario.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { deDespensa, familia, libresDePasos } from "../familias.ts";
import M from "../motor.ts";
import { normalizar, type TipoAlimento, type Unidad } from "./clasificar.ts";
import { nombreConCambio, pasosConCambio, pasosDe } from "./preparacion.ts";
import {
  adaptarReceta, aptaDieta, cuadra, encaje, esPizca, GRUPOS, objetivoSnack, RECETAS_PARA, redondear, textoAporte, totalRaciones,
  type AlimentoReceta, type Comida, type ComidaReceta, type Dieta, type Grupo, type Ingrediente, type PCG, type Receta,
} from "./recetas.ts";

export type { Comida, Dieta, PCG, Receta };
/** Receta tal como está guardada. `in`: [id del alimento, cantidad para 1 ración]. */
export interface FilaReceta { id: string; n: string; co: string; ca?: string | null; cu?: number; r?: number; ti?: number | null; et?: string[]; pr?: number | null; in: [string, number][]; st: string[] }
export interface RecetaMenu extends Receta { minutos: number | null; pasos: string[] }
export type Opciones = { excl?: string[]; dieta?: Dieta };
/** Todo lo que un plato no puede llevar: lo que no come y lo que deja fuera su dieta. Es lo que hay que pasar al motor como `excl`. */
export const vetaDe = (n: Opciones): string[] => [...(n.excl || []), ...(n.dieta && n.dieta !== "todo" ? ["dieta " + n.dieta] : [])];
const dietaEn = (excl: string[]): Dieta => (excl.includes("dieta vegana") || (excl.includes("sin carne") && excl.includes("sin lacteo")) ? "vegana" : excl.some((x) => x === "dieta vegetariana" || x === "sin carne") ? "vegetariana" : "todo");
type Item = [string, number];
type Rx = { id: string; co: ComidaReceta; in: Item[]; cu: number; pr: number | null; obj?: PCG };

export const esSnack = (m: string) => m === "media" || m === "merienda";
const COMPLETAR = "Para completar: ";

/** Alimento del motor (los de siempre o los del recetario) como lo necesita el motor de recetas. */
function alimento(id: string): AlimentoReceta | null {
  const f = M.byId(id);
  if (!f) return null;
  const unidad: Unidad = f.u ? "ud" : f.ml ? "ml" : "g";
  return { id, nombre: f.n, unidad, tipo: (f.m || "V") as TipoAlimento, racion: f.libre ? null : f.u || f.g, casera: f.casa || "" };
}
const ingredientes = (xs: Item[]): Ingrediente[] | null => {
  const out = xs.map(([id, cantidad]) => ({ alimento: alimento(id)!, cantidad }));
  return out.every((x) => x.alimento) ? out : null;
};

/** Las recetas guardadas, listas para usar. Se deja fuera la que lleve un alimento que no conocemos. */
export function leerRecetas(filas: FilaReceta[]): RecetaMenu[] {
  return filas.flatMap((x) => {
    const ing = ingredientes(x.in);
    if (!ing) return [];
    return [{ id: x.id, nombre: x.n, comida: x.co.toLowerCase() as ComidaReceta, categoria: x.ca || "", cuchara: !!x.cu, personas: x.r || 1, etiquetas: x.et || [], peso_racion: x.pr || null, ingredientes: ing, minutos: x.ti || null, pasos: x.st || [] }];
  });
}

// Con qué se completa un guiso que se queda corto (se cocina aparte), por orden de preferencia.
const COMPLEMENTOS: Record<Grupo, string[]> = { P: ["pollo", "pavo", "merluza", "claras", "tofu"], C: ["pani", "tortitas", "patata"], G: ["aceite", "aguacate"] };
const COMPLEMENTOS_VEG: Record<Dieta, string[] | null> = { todo: null, vegetariana: ["claras", "soja", "tofu"], vegana: ["soja", "tofu"] };

function montar(rec: Receta, rac: PCG, meal: string, { excl = [], dieta = "todo" }: Opciones) {
  const total = totalRaciones(rac), snack = esSnack(meal);
  const a = adaptarReceta(rec, snack ? objetivoSnack(rec, total) : rac, !snack && dieta !== "todo");
  const f = a.cuchara?.factor ?? 1, tot = { ...a.conseguido };
  const items: Item[] = rec.ingredientes.map((ing, i) => {
    const l = a.lineas[i], q = a.cuchara ? ing.cantidad * f : l.cantidad;
    if (ing.alimento.tipo === "V" || !ing.alimento.racion) return [ing.alimento.id, q];
    return l.pizca ? [ing.alimento.id + "*", q] : [ing.alimento.id, q / ing.alimento.racion];
  });
  const extra: AlimentoReceta[] = [];
  let ok = a.cuadra;
  if (a.cuchara && !ok) {
    for (const g of GRUPOS) {
      const falta = Math.round((a.objetivo[g] - tot[g]) * 4) / 4;
      if (falta < 0.25) continue;
      const al = (g === "P" && COMPLEMENTOS_VEG[dieta] || COMPLEMENTOS[g]).map((id) => M.byId(id)).filter((x) => x && x.m === g && !M.excluido(x, excl) && !items.some(([id]) => id === x.id)).map((x) => alimento(x.id)!)[0];
      if (!al) continue;
      const n = redondear(falta * al.racion!, al.unidad) / al.racion!;
      items.push([al.id, n]); extra.push(al); tot[g] += n;
    }
    ok = cuadra(a.objetivo, tot);
  }
  return {
    items, extra, ok, objetivo: a.objetivo, tipoAdaptado: a.tipoAdaptado,
    revisar: ok ? [] : a.cuchara ? ["Con su parte del guiso no cuadran todos los grupos: completa el plato o elige otra receta."] : a.revisar,
    cuchara: a.cuchara ? { personas: rec.personas, factor: f, gramos: a.cuchara.gramos, total: rec.peso_racion ? Math.round((rec.peso_racion * rec.personas) / 10) * 10 : null, n: rec.ingredientes.length, aporte: textoAporte(rec) } : null,
  };
}

const pasosExtra = (extra: AlimentoReceta[]) => extra.map((x) => { const p = pasosDe(x.nombre); const s = p.antes || p.servir; return COMPLETAR + s.charAt(0).toLowerCase() + s.slice(1); });

function vestir(base: any, rx: Rx, rec: Receta, rac: PCG, meal: string, op: Opciones) {
  const m = montar(rec, rac, meal, op);
  const x = { ...base, items: m.items, steps: [...(base.steps || []).filter((s: string) => !s.startsWith(COMPLETAR)), ...pasosExtra(m.extra)], rx: { ...rx, obj: m.objetivo } };
  delete x.cuchara; delete x.revisar; delete x.tipoAdaptado;
  if (m.cuchara) x.cuchara = m.cuchara;
  if (m.revisar.length) x.revisar = m.revisar;
  if (m.tipoAdaptado) x.tipoAdaptado = true;
  return x;
}

/** Sin las aclaraciones para otras versiones de la receta: «(las de pescado y gambas, 5 minutos)» sobra en unas brochetas de tofu. */
const pasosDieta = (pasos: string[], dieta?: Dieta) => { const veta = M.alVetos(vetaDe({ dieta })); return veta.length ? pasos.map((s) => s.replace(/\s*\([^()]*\)/g, (p) => (M.vetoTxt(p, veta, []).length ? "" : p))) : pasos; };

/** La receta como plato de esa comida, con las cantidades de la clienta. */
export function hacerPlato(rec: RecetaMenu, meal: string, rac: PCG, op: Opciones = {}): any {
  const rx: Rx = { id: rec.id, co: rec.comida, in: rec.ingredientes.map((i) => [i.alimento.id, i.cantidad]), cu: rec.cuchara ? rec.personas : 0, pr: rec.peso_racion };
  return vestir({ name: rec.nombre, time: (rec.minutos || 15) + " min", veg: [], steps: pasosDieta(rec.pasos, op.dieta), sabor: "", src: "recetario", mod: false }, rx, rec, rac, meal, op);
}

/** El mismo plato con las raciones de ahora: se vuelve a adaptar desde las cantidades de la receta. */
export function rehacer(r: any, rac: PCG, meal: string, excl?: string[], dieta?: Dieta): any {
  const rx: Rx = r.rx, ing = ingredientes(rx.in);
  if (!ing) return r;
  const rec: Receta = { id: rx.id, nombre: r.name, comida: rx.co, categoria: "", cuchara: !!rx.cu, personas: rx.cu || 1, etiquetas: [], peso_racion: rx.pr, ingredientes: ing };
  return vestir(r, rx, rec, rac, meal, { excl, dieta });
}

/** ¿Suma lo que toca? En los snacks (raciones libres) y si se adaptó el tipo de ración, cuenta el total. */
export function cuadraPlato(r: any, rac: PCG): boolean {
  const obj: PCG | undefined = r?.rx?.obj || r?.obj;
  return M.fits(r.items, rac) || (M.mismoTotal(obj, rac) && M.fits(r.items, obj));
}

/** Cambia un ingrediente (posición i) por otro u otros con las mismas raciones: cantidades, nombre y preparación. */
export function cambiar(r: any, i: number, nuevos: Item[]): any {
  const x = { ...r, items: r.items.slice(), rx: { ...r.rx, in: r.rx.in.slice() } };
  const de = M.byId(r.items[i][0]), otros = (i < r.rx.in.length ? r.items.slice(0, r.rx.in.length) : r.items).map(([id]: Item) => M.byId(id)?.n).filter(Boolean), a = nuevos.map(([id]) => M.byId(id));
  x.items.splice(i, 1, ...nuevos);
  if (i < r.rx.in.length) {
    const [id0, q0] = r.rx.in[i], al0 = alimento(id0)!, base = al0.racion ? q0 / al0.racion : 0;
    x.rx.in.splice(i, 1, ...a.map((f) => [f.id, base * (f.u || f.g)] as Item));
    if (x.cuchara) x.cuchara = { ...x.cuchara, n: x.cuchara.n + nuevos.length - 1 };
  }
  x.name = nombreConCambio(r.name, de.n, a[0].n);
  x.steps = pasosConCambio(r.steps || [], de.n, a.map((f) => f.n), otros);
  return x;
}

// El huevo que liga una masa, un rebozado o una mezcla no se puede cambiar por otra proteína.
const LIGA = /\b(masa|bat[ea]|bátel[oa]s?|bati(r|d[oa]s?)|tritura|rebo[zc]\w*|empan\w*)\b|m[eé]zcla[^.]*(huevo|clara)/i;

/** El plato sin lo que no puede o no quiere comer, o null si la receta no se entiende sin ese alimento. */
export function sinVetados(r: any, rac: PCG, excl: string[], meal: string): any {
  let x = r;
  const cambios: string[] = [], v = M.vetos(r, excl);
  for (const id of v.items.map((i: number) => r.items[i][0]) as string[]) {
    const f = M.byId(id), i = x.items.findIndex(([y]: Item) => y === id);
    if (f.libre) {
      const enPot = i < x.rx.in.length;
      x = { ...x, items: x.items.filter((_: Item, j: number) => j !== i), rx: { ...x.rx, in: x.rx.in.filter((_: Item, j: number) => j !== i) }, cuchara: x.cuchara && { ...x.cuchara, n: x.cuchara.n - (enPot ? 1 : 0) } };
      if (!x.cuchara) delete x.cuchara;
      cambios.push("Sin " + f.t);
      continue;
    }
    if (M.sinEsencia(r.name, f, excl) || (/huevo|clara/i.test(f.n) && LIGA.test((r.steps || []).join(" ")))) return null;
    const n = x.items[i][1];
    let nuevos = [M.sustituto(f, f.m, meal, x.items, excl)].filter(Boolean);
    if (!nuevos.length && f.m.length > 1) {
      const acc = x.items.slice();
      for (const k of f.m) { const g = M.sustituto(f, k, meal, acc, excl); if (!g) return null; acc.push([g.id, n]); nuevos.push(g); }
    }
    nuevos = nuevos.filter(Boolean);
    if (!nuevos.length) return null;
    x = cambiar(x, i, nuevos.map((g: any) => [g.id, n]));
    cambios.push(M.cap1(f.t) + " → " + nuevos.map((g: any) => (g.alt ? g.n.toLowerCase() : g.t)).join(" y "));
  }
  x = M.limpiar(rehacer(x, rac, meal, excl, dietaEn(excl)), excl);
  x.adaptado = cambios.length ? cambios : ["Preparación sin " + v.txt.join(", ")];
  return x;
}

// ===== Elegir recetas =====
export interface Candidata { receta: RecetaMenu; ajuste: number; cuadra: boolean }

/** Todo lo que delata un veto en una receta. Lactosa y gluten, además, por sus etiquetas. */
function apta(rec: RecetaMenu, op: Opciones): boolean {
  if (!aptaDieta(rec, op.dieta || "todo")) return false;
  const excl = (op.excl || []).map(normalizar);
  if (!excl.length) return true;
  if (excl.some((t) => /lactosa|lacteo|^leche$/.test(t)) && !rec.etiquetas.includes("Sin lactosa")) return false;
  if (excl.some((t) => /gluten|trigo|celiac/.test(t)) && !rec.etiquetas.includes("Sin gluten")) return false;
  return !M.vetos({ name: rec.nombre, items: rec.ingredientes.map((i) => [i.alimento.id, 1]), veg: [], steps: rec.pasos }, op.excl).hay;
}

/** Recetas para esa comida: primero las que cuadran con sus raciones y, dentro, las que mejor encajan. */
export function recetasPara(recetas: RecetaMenu[], meal: string, rac: PCG, op: Opciones = {}): Candidata[] {
  const tipos = RECETAS_PARA[meal as Comida], total = totalRaciones(rac), flex = !esSnack(meal) && !!op.dieta && op.dieta !== "todo";
  const out: Candidata[] = [];
  for (const receta of recetas) {
    if (!tipos.includes(receta.comida) || !receta.ingredientes.some((i) => i.alimento.tipo !== "V" && !esPizca(i)) || !apta(receta, op)) continue;
    const obj = esSnack(meal) ? objetivoSnack(receta, total) : rac;
    out.push({ receta, ajuste: encaje(receta, obj, flex) + (receta.comida === tipos[0] ? 0 : 0.5), cuadra: montar(receta, rac, meal, op).ok });
  }
  return out.sort((a, b) => Number(b.cuadra) - Number(a.cuadra) || a.ajuste - b.ajuste);
}

/** n recetas distintas entre las que cuadran, con tipos de plato variados. */
function elegir(cands: Candidata[], n: number, usadas: Set<string>): RecetaMenu[] {
  const lista = cands.filter((x) => !usadas.has(x.receta.id)), buenas = lista.filter((x) => x.cuadra);
  // Primero las de esa comida; una comida en la cena, solo si no hay bastantes cenas
  const propias = buenas.filter((x) => x.receta.comida === cands[0]?.receta.comida);
  const bolsa = (propias.length >= n ? propias : buenas.length >= n ? buenas : lista.slice(0, Math.max(n * 3, 20))).map((x) => x.receta);
  for (let i = bolsa.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bolsa[i], bolsa[j]] = [bolsa[j], bolsa[i]]; }
  const vistas = new Set<string>(), nombres = new Set<string>();
  const unicas = bolsa.filter((r) => !nombres.has(r.nombre) && !!nombres.add(r.nombre));
  const primero = unicas.filter((r) => !vistas.has(r.categoria) && !!vistas.add(r.categoria));
  return [...primero, ...unicas.filter((r) => !primero.includes(r))].slice(0, n);
}

/** Lo que hay que comprar para una receta, sin contar la despensa ni las pizcas. */
const compraDe = (r: RecetaMenu) => new Set([...r.ingredientes.filter((i) => !esPizca(i)).map((i) => i.alimento.nombre), ...libresDePasos(r.pasos)].filter((x) => !deDespensa(x)).map((x) => familia(x).nombre));
const principal = (r: RecetaMenu) => { const i = r.ingredientes.find((x) => x.alimento.tipo.includes("P") && !esPizca(x)); return i ? familia(i.alimento.nombre).nombre : ""; };

/**
 * n recetas que cuadran y aprovechan lo que ya se compra para el resto de la semana, para que la lista de la compra sea corta.
 * Dentro de una misma comida se evita repetir el tipo de plato y el alimento principal. `compra` se va llenando.
 */
function elegirCompartiendo(cands: Candidata[], n: number, usadas: Set<string>, compra: Set<string>): RecetaMenu[] {
  const lista = cands.filter((x) => !usadas.has(x.receta.id)), propias = lista.filter((x) => x.cuadra && x.receta.comida === cands[0]?.receta.comida);
  if (propias.length < n) { const rs = elegir(cands, n, usadas); rs.forEach((r) => compraDe(r).forEach((f) => compra.add(f))); return rs; }
  // Solo se mira una parte al azar: así cada menú sale distinto.
  const bolsa = propias.map((x) => ({ r: x.receta, compra: compraDe(x.receta), azar: Math.random() })).sort((a, b) => a.azar - b.azar).slice(0, Math.max(n * 5, Math.ceil(propias.length / 2)));
  const out: RecetaMenu[] = [], veces = (de: (r: RecetaMenu) => string, r: RecetaMenu) => out.filter((x) => de(x) && de(x) === de(r)).length;
  while (out.length < n) {
    let mejor: (typeof bolsa)[number] | null = null, menos = Infinity;
    for (const x of bolsa) {
      if (out.some((r) => r.nombre === x.r.nombre)) continue;
      const pega = [...x.compra].filter((f) => !compra.has(f)).length + 1.5 * veces(principal, x.r) + 0.5 * veces((r) => r.categoria, x.r) + x.azar;
      if (pega < menos) { menos = pega; mejor = x; }
    }
    if (!mejor) break;
    out.push(mejor.r);
    mejor.compra.forEach((f) => compra.add(f));
  }
  return out;
}

/** Una semana entera con las recetas del recetario, sin repetir ninguna. Si no hay bastantes, completa el generador. */
export function semanaRecetario(recetas: RecetaMenu[], c: { meals: string[]; rac: Record<string, PCG>; excl?: string[]; dieta?: Dieta }): any[] {
  const week: any[] = Array.from({ length: 7 }, () => ({})), usadas = new Set<string>(), op = { excl: c.excl, dieta: c.dieta }, compra = new Set<string>();
  for (const m of c.meals) {
    const rs = totalRaciones(c.rac[m]) > 0 ? elegirCompartiendo(recetasPara(recetas, m, c.rac[m], op), 7, usadas, compra) : [];
    for (let d = 0; d < 7; d++) {
      const r = rs[d];
      if (r) usadas.add(r.id);
      const p = r ? hacerPlato(r, m, c.rac[m], op) : M.generar(m, c.rac[m], { excl: vetaDe(c) });
      if (p) week[d][m] = p;
    }
  }
  return week;
}

/** Recetas ya cargadas en esta pantalla: si un plato no se puede adaptar, se cambia por otra receta. */
let cargadas: RecetaMenu[] = [];
export const usarRecetas = (rs: RecetaMenu[]) => { cargadas = rs; };
function otra(r: any, rac: PCG, excl: string[], meal: string, usados?: Set<string>): any {
  const op = { excl, dieta: dietaEn(excl) };
  const mejores = recetasPara(cargadas, meal, rac, op).filter((x) => x.cuadra && x.receta.nombre !== r.name && !usados?.has(x.receta.nombre)).slice(0, 15);
  return mejores.length ? hacerPlato(mejores[Math.floor(Math.random() * mejores.length)].receta, meal, rac, op) : null;
}

M.recetario = { rehacer, sinVetados, otra };

/** Una receta al azar entre las que mejor encajan en esa comida (para «Otra receta»). */
export function otraReceta(recetas: RecetaMenu[], meal: string, rac: PCG, op: Opciones, evitar: string[]): any {
  const r = elegir(recetasPara(recetas, meal, rac, op), 1, new Set(evitar))[0];
  return r ? hacerPlato(r, meal, rac, op) : null;
}

/** La receta con sus cantidades base, para verla en el recetario. */
export function platoBase(rec: RecetaMenu): any {
  const items = rec.ingredientes.map((i): Item => (i.alimento.tipo === "V" || !i.alimento.racion ? [i.alimento.id, i.cantidad] : esPizca(i) ? [i.alimento.id + "*", i.cantidad] : [i.alimento.id, i.cantidad / i.alimento.racion]));
  return {
    name: rec.nombre, time: (rec.minutos || 15) + " min", items, veg: [], steps: rec.pasos, sabor: "", src: "recetario",
    ...(rec.cuchara ? { cuchara: { personas: rec.personas, factor: 1, gramos: rec.peso_racion && redondear(rec.peso_racion, "g"), total: rec.peso_racion ? Math.round((rec.peso_racion * rec.personas) / 10) * 10 : null, n: items.length, aporte: textoAporte(rec) } } : {}),
  };
}
