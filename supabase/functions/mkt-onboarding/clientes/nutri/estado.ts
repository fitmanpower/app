// Estado de Nutrición de cada clienta: sus comidas y raciones, su evaluación inicial y sus Menú 1…6.
// Los ajustes viven en la ficha de la clienta (clients.nutri) y cada menú es una fila de mkt_cl_menus.
/* eslint-disable @typescript-eslint/no-explicit-any */
// deno-lint-ignore no-explicit-any
type Datos = Record<string, any>;
import type { Doc } from "../modelo.ts";
import M from "./motor.ts";
import { cerrar, seccionesDe } from "./cuestionario.ts";
import { cambiar, cuadraPlato, vetaDe, type Dieta } from "./recetario/platos.ts";

export type Rac = { P: number; C: number; G: number };
export type Nutri = {
  meals: string[]; rac: Record<string, Rac>; excl?: string[]; noQty?: boolean; pasos?: number | null; deficit?: "std" | "alt";
  eval?: { a: Record<string, any>; secs?: any[]; at?: string } | null; inicio?: string | null; done?: Record<string, number>;
  compra?: Record<string, Record<string, boolean>>; dieta?: Dieta;
};

export { SECCIONES_EV } from "./cuestionario.ts";
export const R0 = (): Record<string, Rac> => Object.fromEntries(M.ALLM.map((m: string) => [m, { P: 0, C: 0, G: 0 }]));
export const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Vegetariana o vegana, si lo cuenta en su evaluación. El equipo puede cambiarlo en «Comidas y raciones». */
export function dietaDe(a?: Record<string, any>): Dieta {
  const t = M.norm([a?.noQuiere, a?.alergia, a?.dietas].filter((x) => typeof x === "string").join(" · "));
  return /\b(soy|dieta|alimentacion)( \w+)? vegan[ao]\b/.test(t) ? "vegana" : /\b(soy|dieta|alimentacion)( \w+)? (ovolacto)?vegetarian[ao]\b/.test(t) ? "vegetariana" : "todo";
}

/** Ajustes de nutrición de una clienta, con valores por defecto. */
export function nutriDe(c: any): Nutri {
  const n = (c && c.nutri) || {};
  const rac = R0();
  for (const [m, r] of Object.entries(n.rac || {})) rac[m] = { ...rac[m], ...(r as Rac) };
  const ev = n.eval || null;
  return {
    meals: n.meals || [], rac, noQty: n.noQty ?? (ev ? !!M.flags(ev.a).atracones : false), pasos: n.pasos ?? null, deficit: n.deficit || "std", eval: ev, inicio: n.inicio || null, done: n.done || {}, compra: n.compra || {}, dieta: n.dieta || dietaDe(ev?.a),
    // Lo que no quiere comer y sus intolerancias se sacan de la evaluación la primera vez.
    excl: n.excl ?? (ev ? M.exclFrom(ev.a) : []),
  };
}

/** Los 6 menús de la clienta: Menú 1 es el mes en que empieza, y cada mes se desbloquea uno nuevo. */
export function meses(n: Nutri) {
  const ini = n.inicio || hoyISO().slice(0, 7) + "-01";
  const [y, m] = ini.split("-").map(Number);
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(y, m - 1 + i, 1);
    return { n: i + 1, mes: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`, nombre: MESES[d.getMonth()], anio: d.getFullYear() };
  });
}
export type Mes = ReturnType<typeof meses>[number];

const numMes = (iso: string) => +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1;
/** Meses que se pueden elegir para el Menú 1: de 5 meses atrás a 2 más adelante, y el que ya tenga. */
export function mesesInicio(n: Nutri, hoy = hoyISO()) {
  const a = numMes(hoy), ya = numMes(meses(n)[0].mes), xs = Array.from({ length: 8 }, (_, i) => a - 5 + i);
  return (xs.includes(ya) ? xs : [...xs, ya].sort((x, y) => x - y)).map((x) => ({ mes: `${Math.floor(x / 12)}-${String((x % 12) + 1).padStart(2, "0")}-01`, txt: `${MESES[x % 12]} ${Math.floor(x / 12)}` }));
}
/**
 * Cambia el mes del Menú 1. El menú que ya tenga se queda en su mes y cambia de número (con sus comidas hechas y su compra).
 * null = no se puede: tiene varios menús, o el suyo quedaría fuera de los seis meses.
 */
export function moverInicio(n: Nutri, menus: Record<number, Doc>, inicio: string): { nutri: Nutri; menu: Doc | null; salto: number } | null {
  const suyos = Object.values(menus), salto = numMes(meses(n)[0].mes) - numMes(inicio);
  if (suyos.length > 1) return null;
  const mo = suyos[0], a = mo ? mo.n + salto : 1;
  if (a < 1 || a > 6) return null;
  const nutri: Nutri = { ...n, inicio };
  if (!mo) return { nutri, menu: null, salto };
  nutri.done = Object.fromEntries(Object.entries(n.done || {}).filter(([key]) => key.startsWith(mo.n + "|")).map(([key, x]) => [a + key.slice(key.indexOf("|")), x]));
  nutri.compra = n.compra?.[mo.n] ? { [a]: n.compra[mo.n] } : {};
  return { nutri, menu: { ...mo, n: a, mes: meses(nutri)[a - 1].mes }, salto };
}

export function menusDe(S: Datos, cid: string): Record<number, Doc> {
  const out: Record<number, Doc> = {};
  for (const m of Object.values<Doc>(S.menus || {})) if (m.clientId === cid && m.n) { M.registrarDe(m.week); out[m.n] = m; }
  return out;
}

export const desbloqueado = (mo: Doc | undefined, ms: Mes, hoy = hoyISO()) => !!mo && mo.status !== "borrador" && hoy >= ms.mes;

export function estadoTxt(menus: Record<number, Doc>, ms: Mes[], n: number, hoy = hoyISO()) {
  const mo = menus[n], m = ms[n - 1];
  if (!mo) return "Sin crear";
  if (mo.status === "borrador") return "Borrador";
  if (hoy < m.mes) return "Programado para el 1 de " + m.nombre.toLowerCase();
  return ms.some((x) => x.mes > m.mes && desbloqueado(menus[x.n], x, hoy)) ? "Mes anterior" : "Activo";
}

/** El menú que toca preparar: el primero que aún no ha empezado (o el último). */
export const siguiente = (ms: Mes[], hoy = hoyISO()) => ms.find((m) => m.mes > hoy) || ms[ms.length - 1];
export const actual = (ms: Mes[], hoy = hoyISO()) => [...ms].reverse().find((m) => m.mes <= hoy) || ms[0];

export function racDia(n: Nutri): Rac {
  const t = { P: 0, C: 0, G: 0 };
  n.meals.forEach((m) => (["P", "C", "G"] as const).forEach((k) => (t[k] += n.rac[m]?.[k] || 0)));
  return t;
}

/** ¿Cuadran todos los platos de la semana con sus raciones? */
export const todoCuadra = (week: any[], n: Nutri) => week.every((day) => n.meals.every((m) => day[m] && cuadraPlato(day[m], n.rac[m])));

/** Cambia un ingrediente de un plato por su equivalencia (uno o dos alimentos), y rehace nombre y preparación. */
export function cambiarIngrediente(r: any, i: number, items: [string, number][], excl?: string[]) {
  if (r.rx) return M.limpiar(cambiar(r, i, items), excl);
  const x = clon(r);
  const [oid] = x.items[i];
  x.items.splice(i, 1, ...items);
  x.items = M.clampRange(x.items);
  M.afterSwap(x, oid, items.map((it) => it[0]));
  return M.limpiar(x, excl);
}

/** Lo que lleva el menú y la clienta no puede o no quiere comer, plato a plato. */
export function vetadosDe(week: any[], n: Nutri): { d: number; m: string; name: string; txt: string[] }[] {
  const veta = vetaDe(n);
  if (!veta.length) return [];
  return week.flatMap((day, d) => n.meals.flatMap((m) => { const v = day[m] ? M.vetos(day[m], veta) : null; return v?.hay ? [{ d, m, name: day[m].name, txt: v.txt }] : []; }));
}

/** El plato sin lo que no puede o no quiere comer: cambia ingrediente, nombre y preparación. */
export const platoPara = (r: any, m: string, n: Nutri, day?: any) => (r && vetaDe(n).length ? M.sinVetados(r, n.rac[m], vetaDe(n), m, new Set(Object.keys(day || {}).filter((x) => x !== m).map((x) => day[x]?.name))) : r);

/** Texto «Pechuga de pollo 135 g» de un ingrediente. */
export const ingTxt = (id: string, n: number) => { const f = M.byId(id); return f ? f.n + " " + M.amt(f, n) : id; };

/** Reajusta a las raciones nuevas los platos de los menús en borrador. */
export function reescalarBorradores(menus: Record<number, Doc>, n: Nutri, put: (d: Doc) => void, solo?: string) {
  Object.values(menus).forEach((mo) => {
    if (mo.status !== "borrador") return;
    const week = clon(mo.week || []);
    week.forEach((day: any) => n.meals.forEach((m) => { if ((!solo || solo === m) && day[m]) day[m] = day[m].rx || day[m].obj ? M.aRaciones(day[m], n.rac[m], vetaDe(n), m, n.dieta) : { ...day[m], items: M.scaleTo(day[m].items, n.rac[m]) }; }));
    put({ ...mo, week, meals: n.meals });
  });
}

/** Guarda la evaluación como la manda la clienta (o la rellena el entrenador). */
export function conEvaluacion(n: Nutri, dadas: Record<string, any>): Nutri {
  const a = cerrar(dadas), secs = seccionesDe(a);
  return { ...n, eval: { a, secs, at: hoyISO() }, excl: M.exclFrom(a), noQty: M.flags(a).atracones };
}

export { clon, cuadraPlato, vetaDe };

/** Recetas guardadas desde el generador (van en la librería de recetas, marcadas con «nutri»). */
export function guardadas(S: Datos): any[] {
  return Object.values(S.recipes || {}).filter((r: any) => r.nutri).map((r: any) => (M.registrarDe(r.nutri), {
    id: r.id, name: r.name, meal: r.nutri.meal, time: r.nutri.time || "", items: r.nutri.items || [], veg: r.nutri.veg || [],
    steps: r.nutri.steps || [], al: r.nutri.al, sabor: r.nutri.sabor || "", src: r.nutri.manual ? "Creada por el equipo" : "Guardada del generador",
  }));
}
