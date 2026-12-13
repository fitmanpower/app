"use client";
// Logros (insignias) y preguntas de formularios: reglas compartidas por la ficha, la librería y la app de la clienta.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { addD, daysBetween, num, today } from "./base";
import { isEx, repsN, type Dom } from "./dominio";

export const ACOND: Record<string, [string, string, string]> = {
  workouts: ["Entrenos completados", "Completar un número de entrenos", "entrenos"],
  weight: ["Alcanzar un peso objetivo en un ejercicio", "Levantar un peso objetivo en un ejercicio concreto", "kg"],
  reps: ["Total de repeticiones", "Acumular un número total de repeticiones de un ejercicio", "repeticiones"],
  streak: ["Racha de actividad", "Días seguidos completando alguna tarea", "días"],
  bodyweight: ["Peso corporal", "Bajar o subir de peso corporal", "kg"],
  time: ["Tiempo contigo", "Días desde el alta del cliente", "días"],
  subscription: ["Suscripción activa", "Meses pagados de una suscripción", "meses"],
  compliance: ["Cumplimiento", "Porcentaje de tareas completadas en 30 días", "%"],
  habits: ["Hábitos cumplidos", "Completar un número de hábitos o cardios", "hábitos"],
};
export const ACH_BASE: any[] = ([
  ["hitos", "Primer entreno", "workouts", 1], ["hitos", "10 entrenos", "workouts", 10], ["hitos", "25 entrenos", "workouts", 25], ["hitos", "50 entrenos", "workouts", 50],
  ["hitos", "Un mes juntos", "time", 30], ["hitos", "Seis meses juntos", "time", 180], ["hitos", "Un año juntos", "time", 365], ["trofeos", "Racha de 7 días", "streak", 7],
  ["trofeos", "Racha de 30 días", "streak", 30], ["trofeos", "1.000 repeticiones", "reps", 1000], ["trofeos", "Primeros 3 kg menos", "bodyweight", 3, "down"],
  ["cumplimiento", "Cumplimiento del 80 %", "compliance", 80], ["cumplimiento", "Cumplimiento perfecto", "compliance", 100], ["cumplimiento", "20 hábitos cumplidos", "habits", 20],
] as any[]).map(([cat, name, cond, goal, dir], i) => ({ id: "a" + i, cat, name, cond, goal, dir: dir || "down", dur: "unlimited", base: true }));
export const ACAT: Record<string, [string, string]> = { custom: ["Logros personalizados", "trophy"], trofeos: ["Trofeos", "trophy"], hitos: ["Hitos", "flag"], cumplimiento: ["Cumplimiento", "check"] };

export function logros(d: Dom) {
  const achList = () => [...ACH_BASE, ...d.arr("achievements")];
  const achCond = (x: any) => {
    const c = ACOND[x.cond];
    if (!c) return "";
    const e = x.ex ? " en " + d.exName(x.ex) : "";
    const sing: Record<string, string> = { entrenos: "entreno", días: "día", repeticiones: "repetición", meses: "mes", hábitos: "hábito" };
    return x.cond === "bodyweight" ? `${x.dir === "up" ? "Subir" : "Bajar"} ${x.goal} kg de peso corporal`
      : x.cond === "compliance" ? `${x.goal} % de cumplimiento`
        : x.cond === "weight" ? `Levantar ${x.goal} kg${e}`
          : `${Number(x.goal).toLocaleString("es-ES")} ${+x.goal === 1 ? sing[c[2]] || c[2] : c[2]}${e}`;
  };
  const achState = (x: any, c: any) => {
    const from = x.dur === "range" ? x.from || "0000" : x.dur === "assign" ? c.start || "0000" : "0000";
    const to = x.dur === "range" ? x.to || "9999" : x.dur === "assign" ? addD(c.start || today(), +x.days || 30) : "9999";
    const ts = d.tasksOf(c.id).filter((t) => t.done && t.date >= from && t.date <= to);
    const g = +x.goal || 1;
    let v = 0;
    if (x.cond === "workouts") v = ts.filter((t) => t.type === "workout").length;
    if (x.cond === "habits") v = ts.filter((t) => t.type === "habito").length;
    if (x.cond === "weight") ts.forEach((t) => (t.items || []).forEach((it: any, i: number) => { if (isEx(it) && (!x.ex || it.ex === x.ex)) v = Math.max(v, num(t.loads?.[i]) ?? num(it.load) ?? 0); }));
    if (x.cond === "reps") ts.forEach((t) => (t.items || []).forEach((it: any) => { if (isEx(it) && (!x.ex || it.ex === x.ex)) v += (num(it.sets) || 0) * repsN(it.reps); }));
    if (x.cond === "streak") {
      const ds = [...new Set(ts.map((t) => t.date as string))].sort();
      let run = 0, best = 0, prev = "";
      ds.forEach((y) => { run = prev && addD(prev, 1) === y ? run + 1 : 1; best = Math.max(best, run); prev = y; });
      v = best;
    }
    if (x.cond === "bodyweight") {
      const ms = (c.metrics || []).filter((m: any) => m.date >= from && m.date <= to).sort((a: any, b: any) => (a.date < b.date ? -1 : 1));
      if (ms.length > 1) { const df = ms[ms.length - 1].weight - ms[0].weight; v = x.dir === "up" ? df : -df; }
    }
    if (x.cond === "time") v = c.start ? daysBetween(c.start, today()) : 0;
    if (x.cond === "subscription") v = new Set(d.arr("payments").filter((p) => p.clientId === c.id && p.paid && d.arr("products").find((pr) => pr.id === p.productId)?.kind === "suscripcion").map((p) => p.date.slice(0, 7))).size;
    if (x.cond === "compliance") v = d.compliance(c.id) || 0;
    return { ok: v >= g, p: Math.max(0, Math.min(1, v / g)), v };
  };
  return { achList, achCond, achState };
}

/** Una pregunta de formulario como campo (para rellenarlo el entrenador o la clienta). */
export function Pregunta({ q, i }: { q: any; i: number }) {
  const t = q.type || "long", n = "a" + i, L = q.q + (q.req ? " *" : "");
  if (t === "short") return <label>{L}<input name={n} required={q.req} /></label>;
  if (t === "number") return <label>{L}<input name={n} type="number" step="any" required={q.req} /></label>;
  if (t === "single" || t === "yesno" || t === "scale" || t === "multi") {
    const o: string[] = t === "yesno" ? ["Sí", "No"] : t === "scale" ? ["1", "2", "3", "4", "5"] : q.opts || [];
    return (
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>{L}</legend>
        <div className="row">{o.map((x) => (
          <label key={x} style={{ display: "flex", gap: 6, alignItems: "center", fontWeight: 500 }}>
            <input type={t === "multi" ? "checkbox" : "radio"} name={n} value={x} required={t !== "multi" && q.req} style={{ width: 18, minHeight: 18 }} />{x}
          </label>
        ))}</div>
      </fieldset>
    );
  }
  if (t === "file") return <label>{L} <small>enlace al archivo</small><input name={n} type="url" placeholder="https://" required={q.req} /></label>;
  return <label>{L}<textarea name={n} required={q.req} /></label>;
}
