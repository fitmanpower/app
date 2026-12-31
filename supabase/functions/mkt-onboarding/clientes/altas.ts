/* eslint-disable @typescript-eslint/no-explicit-any */
// Lo que se crea para una clienta sin nadie delante: tareas de su programa, sus datos iniciales y su primer menú.
// Lógica pura: la usan la ficha y la función mkt-onboarding, que lleva una copia (npm run copiar-onboarding).
import { addD, mon, today, TT } from "./base.ts";
import type { Doc } from "./modelo.ts";
import { conEvaluacion, meses, nutriDe, vetaDe, type Nutri } from "./nutri/estado.ts";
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
/** El programa enlazado que viene después: sus tareas no se crean hasta el lunes de la semana anterior a su inicio. */
export type Siguiente = { programId: string; afterId: string; date: string; archiveEnd?: boolean };
export const apareceEl = (empieza: string) => addD(mon(empieza), -7);

/** Tareas de un programa desde ese día, lo que cambia en la ficha y el programa que queda apuntado para después. */
export function tareasDePrograma(S: Libreria, p: any, cid: string, start: string, hoy = today()): { tareas: Doc[]; ficha: { nutritionId?: string; archiveOn?: string }; siguiente: Siguiente | null } {
  const tareas: Doc[] = [], ficha: { nutritionId?: string; archiveOn?: string } = {};
  let archivar = !!p.archiveEnd;
  // Si el siguiente ya tendría que verse (programa muy corto o con inicio en el pasado), se pone también.
  for (let vuelta = 0; ; vuelta++) {
    const W = progWeeks(p);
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
    const end = addD(start, W.length * 7), nx = p.nextProgram && S.programs[p.nextProgram];
    if (!nx) { if (archivar) ficha.archiveOn = end; return { tareas, ficha, siguiente: null }; }
    archivar ||= !!nx.archiveEnd;
    if (apareceEl(end) > hoy || vuelta >= 20) return { tareas, ficha, siguiente: { programId: nx.id, afterId: p.id, date: end, ...(archivar ? { archiveEnd: true } : {}) } };
    p = nx; start = end;
  }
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
  const veta = vetaDe(nutri);
  let week: any[];
  if (plantilla?.week?.length) {
    week = clon(plantilla.week);
    M.registrarDe(week);
    week.forEach((day: any) => {
      nutri.meals.forEach((m) => { if (day[m]) day[m] = M.aRaciones(day[m], nutri.rac[m], veta, m, nutri.dieta); else day[m] = M.generar(m, nutri.rac[m], { excl: veta }); });
      Object.keys(day).forEach((m) => { if (!nutri.meals.includes(m)) delete day[m]; });
    });
    // En los platos de la plantilla con algo que no come se cambia ese ingrediente, el nombre y la preparación.
    M.semanaSinVetados(week, nutri.meals, nutri.rac, veta);
  } else week = M.semana({ ...nutri, excl: veta }, "auto");
  return { nutri, menu: { id: crypto.randomUUID(), clientId: c.id, n: 1, mes: meses(nutri)[0].mes, status: publicar ? "publicado" : "borrador", meals: nutri.meals, week: M.semanaConAl(week), changes: [] } };
}
export { conEvaluacion, nutriDe };
