/* eslint-disable @typescript-eslint/no-explicit-any */
// Lo que se crea para una clienta sin nadie delante: tareas de su programa, sus datos iniciales y su primer menú.
// Lógica pura: la usan la ficha y la función mkt-onboarding, que lleva una copia (npm run copiar-onboarding).
import { addD, today, TT } from "./base.ts";
import type { Doc } from "./modelo.ts";
import { conEvaluacion, meses, nutriDe, type Nutri } from "./nutri/estado.ts";
import M from "./nutri/motor.ts";

const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

// ===== Programas =====
export function progWeeks(p: any): any[] {
  if (p.plan && p.plan.length) return p.plan;
  const off = [0, 2, 4, 1, 3, 5, 6];
  const wk = [...Array(Math.max(1, +p.weeks || 1))].map(() => ({ days: [[], [], [], [], [], [], []] as any[][] }));
  wk.forEach((w) => (p.days || []).forEach((d: any, i: number) => w.days[off[i % 7]].push({ id: crypto.randomUUID(), type: "workout", title: d.name, items: clon(d.items || []) })));
  return wk;
}
type Libreria = { programs: Record<string, any>; plans: Record<string, any> };
/** Todas las tareas de un programa (y de los que le siguen) desde ese día, y lo que cambia en su ficha. */
export function tareasDePrograma(S: Libreria, p: any, cid: string, start: string, depth = 0): { tareas: Doc[]; ficha: { nutritionId?: string; archiveOn?: string } } {
  const W = progWeeks(p), tareas: Doc[] = [], ficha: { nutritionId?: string; archiveOn?: string } = {};
  W.forEach((w, wi) => w.days.forEach((d: any[], di: number) => d.forEach((t: any) => {
    // Se copian todos los datos de la tarea del programa (vídeo, documento, formulario, texto…).
    const title = t.type === "nutri" ? S.plans[t.planId]?.name || "Plan nutricional" : t.title || TT[t.type]?.[0];
    const o: any = { ...clon(t), id: crypto.randomUUID(), clientId: cid, type: t.type, date: addD(start, wi * 7 + di), title, programId: p.id, programName: p.name + " · semana " + (wi + 1) };
    if (t.type === "workout") { o.items = clon(t.items || []); o.wtype = t.wtype || "standard"; o.text = t.text || ""; o.wid = t.wid || ""; }
    if (t.type === "nutri") ficha.nutritionId = ficha.nutritionId || t.planId;
    if (t.type === "cardio") o.text = t.text || "";
    if (t.type === "recordatorio") { o.text = t.text || ""; o.time = t.time || ""; }
    tareas.push(o);
  })));
  const end = addD(start, W.length * 7), nx = p.nextProgram && S.programs[p.nextProgram], sigue = nx && depth < 4;
  if (p.archiveEnd && !sigue) ficha.archiveOn = end;
  if (sigue) {
    const r = tareasDePrograma(S, p.archiveEnd ? { ...nx, archiveEnd: true } : nx, cid, end, depth + 1);
    tareas.push(...r.tareas); Object.assign(ficha, r.ficha);
  }
  return { tareas, ficha };
}

// ===== Evaluación inicial =====
/** En el alta, sus datos iniciales pasan a su ficha (solo lo que aún esté vacío) y el peso, a su primera medida. */
export function datosIniciales(c: any, a: Record<string, any>, hoy = today()) {
  const v = (x: any) => (x == null ? "" : String(x).trim());
  const num = (x: any) => { const f = parseFloat(v(x).replace(",", ".")); return Number.isFinite(f) && f > 0 ? f : null; };
  const d: any = { ...c };
  const pon = (campo: string, val: any) => { if (val != null && val !== "" && (d[campo] == null || d[campo] === "")) d[campo] = val; };
  pon("name", v(a.nombre)); pon("email", v(a.email)); pon("phone", v(a.tel));
  pon("sex", a.sexo === "Femenino" ? "m" : a.sexo === "Masculino" ? "h" : "");
  pon("birth", v(a.nac)); pon("age", num(a.edad)); pon("height", num(a.altura));
  pon("goal", v(a.objetivo)); pon("allergies", v(a.alergia));
  const peso = num(a.peso);
  if (peso && !(c.metrics || []).length) d.metrics = [{ date: hoy, weight: peso }];
  return d;
}

// ===== Primer menú =====
/** Menú 1 desde su evaluación: calcula sus raciones y arma la semana (con una plantilla o con el generador). null = faltan peso, altura o edad. */
export function menuInicial(c: any, plantilla: Doc | null, publicar: boolean, inicio: string): { nutri: Nutri; menu: Doc } | null {
  const n0 = nutriDe(c);
  if (!n0.eval) return null;
  const k: any = M.calc({ eval: n0.eval, pasos: n0.pasos, deficit: n0.deficit });
  if (k.sinPeso) return null;
  // Si el equipo ya le había puesto comidas y raciones, se respetan.
  const x: any = { meals: [...n0.meals], rac: clon(n0.rac), eval: n0.eval };
  if (!x.meals.length) M.applyEval(x, k.rac);
  const nutri: Nutri = { ...n0, meals: x.meals, rac: x.rac, inicio: n0.inicio || inicio.slice(0, 7) + "-01" };
  let week: any[];
  if (plantilla?.week?.length) {
    week = clon(plantilla.week);
    // Un plato de la plantilla con algo que no come se cambia por otro.
    const vale = (r: any) => !!r && !(r.items || []).some(([id]: [string, number]) => { const f = M.byId(id); return f && M.excluido(f, nutri.excl); });
    week.forEach((day: any) => {
      nutri.meals.forEach((m) => { if (vale(day[m])) { day[m].items = M.scaleTo(day[m].items, nutri.rac[m]); day[m].mod = false; } else day[m] = M.generar(m, nutri.rac[m], { excl: nutri.excl }); });
      Object.keys(day).forEach((m) => { if (!nutri.meals.includes(m)) delete day[m]; });
    });
  } else week = M.semana({ ...nutri, eval: nutri.eval }, "auto");
  return { nutri, menu: { id: crypto.randomUUID(), clientId: c.id, n: 1, mes: meses(nutri)[0].mes, status: publicar ? "publicado" : "borrador", meals: nutri.meals, week, changes: [] } };
}
export { conEvaluacion, nutriDe };
