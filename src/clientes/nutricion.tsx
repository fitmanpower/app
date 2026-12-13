"use client";
// Nutrición: alimentos base, macros de planes y la vista de un plan nutricional.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { num } from "./base";
import type { Datos } from "./datos";
import { Icono } from "./ui";

export const FOOD_BASE: any[] = ([
  ["Pechuga de pollo", 110, 23, 0, 1.5, 0], ["Pechuga de pavo en lonchas", 104, 19, 1.5, 2, 0], ["Ternera magra", 131, 21, 0, 5, 0], ["Salmón", 208, 20, 0, 13, 0],
  ["Atún al natural (lata)", 110, 25, 0, 1, 0], ["Merluza", 86, 17, 0, 2, 0], ["Huevo", 143, 12.6, 0.7, 9.5, 0, "ud", 60], ["Claras de huevo", 52, 11, 0.7, 0.2, 0],
  ["Leche semidesnatada", 46, 3.2, 4.7, 1.6, 0, "ml"], ["Leche entera", 65, 3.1, 4.7, 3.6, 0, "ml"], ["Bebida de soja", 39, 3.3, 2.5, 1.8, 0.6, "ml"],
  ["Yogur griego natural", 115, 6, 4, 9, 0], ["Queso fresco batido 0 %", 46, 8, 3.5, 0.2, 0], ["Queso curado", 390, 25, 1, 32, 0], ["Arroz blanco (crudo)", 354, 7, 78, 0.6, 1.3],
  ["Arroz integral (crudo)", 350, 7.5, 72, 2.7, 3.5], ["Pasta (cruda)", 357, 12, 72, 1.5, 3], ["Copos de avena", 372, 13.5, 58.7, 7, 10], ["Pan integral", 247, 13, 41, 3.4, 7],
  ["Pan de centeno", 228, 6, 46, 1.2, 6], ["Tortitas de arroz", 387, 8, 81, 2.8, 4.2, "ud", 8], ["Patata", 77, 2, 17, 0.1, 2.2], ["Boniato", 86, 1.6, 20, 0.1, 3],
  ["Garbanzos cocidos", 139, 7.2, 18, 2.6, 7.6], ["Lentejas cocidas", 116, 9, 20, 0.4, 7.9], ["Plátano", 89, 1.1, 22.8, 0.3, 2.6, "ud", 120], ["Manzana", 52, 0.3, 14, 0.2, 2.4, "ud", 180],
  ["Naranja", 47, 0.9, 12, 0.1, 2.4, "ud", 150], ["Frutos rojos", 50, 0.7, 12, 0.3, 4], ["Brócoli", 34, 2.8, 7, 0.4, 2.6], ["Espinacas", 23, 2.9, 3.6, 0.4, 2.2], ["Tomate", 18, 0.9, 3.9, 0.2, 1.2],
  ["Lechuga", 15, 1.4, 2.9, 0.2, 1.3], ["Calabacín", 17, 1.2, 3.1, 0.3, 1], ["Aguacate", 160, 2, 8.5, 14.7, 6.7], ["Aceite de oliva virgen extra", 884, 0, 0, 100, 0, "ml"],
  ["Nueces", 654, 15, 14, 65, 6.7], ["Almendras", 579, 21, 22, 50, 12.5], ["Crema de cacahuete", 588, 25, 20, 50, 6], ["Chocolate negro 85 %", 600, 10, 20, 46, 11],
  ["Hummus", 166, 8, 14, 9.6, 6], ["Miel", 304, 0.3, 82, 0, 0.2], ["Proteína de suero", 380, 78, 6, 5, 0, "g", 0, "suplemento"], ["Creatina monohidrato", 0, 0, 0, 0, 0, "g", 0, "suplemento"],
  ["Cafeína", 0, 0, 0, 0, 0, "g", 0, "suplemento"],
] as any[]).map(([name, kcal, p, c, f, fib, unit, udg, kind], i) => ({ id: "f" + i, name, kcal, p, c, f, fib, unit: unit || "g", udg: udg || 0, kind: kind || "generico", base: true }));
export const FK: [string, string][] = [["especifico", "Específico"], ["generico", "Genérico"], ["suplemento", "Suplemento"], ["mio", "Creados por mí"]];
export const WD = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export const r1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString("es-ES");
export type Mac = { kcal: number; p: number; c: number; f: number; fib: number };
export const Z: Mac = { kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
export const addM = (a: Mac, b: Mac): Mac => ({ kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f, fib: a.fib + b.fib });

export function macros(k: any) {
  const bmr = k.sex === "m" ? 10 * k.weight + 6.25 * k.height - 5 * k.age - 161 : 10 * k.weight + 6.25 * k.height - 5 * k.age + 5;
  const tdee = Math.round(bmr * k.act);
  const kcal = Math.round((tdee * (1 + k.goal)) / 10) * 10;
  const p = Math.round(k.prot * k.weight), f = Math.round((kcal * 0.27) / 9), c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  return { kcal, p, f, c, tdee, bmr: Math.round(bmr) };
}

export function nut(S: Datos) {
  const allFoods = () => [...FOOD_BASE, ...Object.values(S.foods)];
  const foodById = (id: string) => allFoods().find((f) => f.id === id);
  const foodMac = (it: any): Mac => {
    const f = foodById(it.fid);
    if (!f) return Z;
    const g = ((num(it.qty) || 0) * (f.unit === "ud" ? f.udg || 100 : 1)) / 100;
    return { kcal: f.kcal * g, p: f.p * g, c: f.c * g, f: f.f * g, fib: (f.fib || 0) * g };
  };
  const recMac = (rr: any): Mac => {
    const r = S.recipes[rr.rid];
    const k = num(rr.rations) || 1;
    return r ? { kcal: (+r.kcal || 0) * k, p: (+r.p || 0) * k, c: (+r.c || 0) * k, f: (+r.f || 0) * k, fib: (+r.fib || 0) * k } : Z;
  };
  const mealMac = (m: any) => [...(m.foods || []).map(foodMac), ...(m.recipes || []).map(recMac)].reduce(addM, Z);
  const planDays = (p: any): any[] => (p.days && p.days.length ? p.days : [{ name: "Día", meals: p.meals || [] }]);
  const hasFoods = (p: any) => planDays(p).some((d) => d.meals.some((m: any) => (m.foods || []).length || (m.recipes || []).length));
  const planMac = (p: any): Mac => {
    if (!hasFoods(p)) return { kcal: +p.kcal || 0, p: +p.p || 0, c: +p.c || 0, f: +p.f || 0, fib: 0 };
    const ds = planDays(p).map((d) => d.meals.map(mealMac).reduce(addM, Z));
    const t = ds.reduce(addM, Z);
    const n = ds.length;
    return { kcal: t.kcal / n, p: t.p / n, c: t.c / n, f: t.f / n, fib: t.fib / n };
  };
  const textoPlan = (p: any) => {
    const m = planMac(p);
    const u = (it: any) => { const f = foodById(it.fid); return f?.unit === "ud" ? "ud" : f?.unit || "g"; };
    return `${p.name}\n${Math.round(m.kcal)} kcal · P ${Math.round(m.p)} g · C ${Math.round(m.c)} g · G ${Math.round(m.f)} g\n` +
      planDays(p).map((d) => (planDays(p).length > 1 ? `\n== ${d.name} ==` : "") + d.meals.map((ml: any) => `\n${ml.name}:\n` + [
        ...(ml.foods || []).map((it: any) => `- ${it.qty} ${u(it)} ${foodById(it.fid)?.name || ""}`),
        ...(ml.recipes || []).map((r: any) => `- ${S.recipes[r.rid]?.name || ""} (${r.rations || 1} rac.)`), ml.text || "",
      ].filter(Boolean).join("\n")).join("\n")).join("\n");
  };
  const listaCompra = (p: any) => {
    const tot: Record<string, number> = {};
    const extra = new Set<string>();
    planDays(p).forEach((d) => d.meals.forEach((m: any) => {
      (m.foods || []).forEach((it: any) => { const f = foodById(it.fid); if (f) tot[f.id] = (tot[f.id] || 0) + (num(it.qty) || 0); });
      (m.recipes || []).forEach((r: any) => (S.recipes[r.rid]?.ingredients || "").split("\n").map((x: string) => x.trim()).filter(Boolean).forEach((x: string) => extra.add(x)));
      if (!(m.foods || []).length && m.text) m.text.split(/[\n,+]/).map((x: string) => x.replace(/\(.*?\)/g, "").trim()).filter((x: string) => x.length > 2).forEach((x: string) => extra.add(x));
    }));
    return { alimentos: Object.entries(tot).map(([id, q]) => ({ f: foodById(id), q })), extra: [...extra] };
  };
  return { allFoods, foodById, foodMac, recMac, mealMac, planDays, hasFoods, planMac, textoPlan, listaCompra };
}
export type Nut = ReturnType<typeof nut>;

export function MacroBarras({ r }: { r: { p: number; c: number; f: number } }) {
  const t = Math.max(1, r.p * 4 + r.c * 4 + r.f * 9);
  return <>{([["Proteína", r.p, 4], ["Carbohidratos", r.c, 4], ["Grasas", r.f, 9]] as [string, number, number][]).map(([l, g, k]) => (
    <div key={l} className="bar" style={{ gridTemplateColumns: "minmax(0,8em) minmax(0,1fr) 60px" }}><span>{l}</span><div><i style={{ width: ((g * k) / t) * 100 + "%" }} /></div><b>{g} g</b></div>
  ))}</>;
}

export function MacroFila({ m, target }: { m: Mac; target?: any }) {
  const kc = Math.max(1, m.p * 4 + m.c * 4 + m.f * 9);
  const pc = (g: number, k: number) => Math.round(((g * k) / kc) * 100);
  return (
    <div className="macro" style={{ margin: "12px 0" }}>
      <div><b>{Math.round(m.kcal)} kcal</b><span className="muted">Total calorías{target?.kcal ? " · objetivo " + target.kcal : ""}</span></div>
      <div><b><span className="mdot" style={{ background: "#121212" }} />{Math.round(m.p)} g <small className="muted">({pc(m.p, 4)} %)</small></b><span className="muted">Proteínas</span></div>
      <div><b><span className="mdot" style={{ background: "var(--y)" }} />{Math.round(m.c)} g <small className="muted">({pc(m.c, 4)} %)</small></b><span className="muted">Carbohidratos</span></div>
      <div><b><span className="mdot" style={{ background: "#8c8c8c" }} />{Math.round(m.f)} g <small className="muted">({pc(m.f, 9)} %)</small></b><span className="muted">Grasas</span></div>
      <div><b>{r1(m.fib)} g</b><span className="muted">Fibra</span></div>
    </div>
  );
}

export function TablaComida({ m, N, S }: { m: any; N: Nut; S: Datos }) {
  const fs = m.foods || [], rs = m.recipes || [];
  if (!fs.length && !rs.length) return m.text ? <div style={{ whiteSpace: "pre-wrap" }}>{m.text}</div> : <p className="muted">Sin alimentos.</p>;
  const t = N.mealMac(m);
  return (
    <>
      <div className="scroll"><table className="ftab">
        <thead><tr><th>Cantidad</th><th>Alimento</th><th>Calorías (kcal)</th><th>Proteínas (g)</th><th>Carbs (g)</th><th>Grasas (g)</th><th>Fibra (g)</th></tr></thead>
        <tbody>
          {fs.map((it: any, i: number) => { const f = N.foodById(it.fid), x = N.foodMac(it); return (
            <tr key={"f" + i}><td>{it.qty} {f?.unit === "ud" ? "ud" : f?.unit || "g"}</td><td>{f?.name || "Alimento eliminado"}</td><td>{Math.round(x.kcal)}</td><td>{Math.round(x.p)}</td><td>{Math.round(x.c)}</td><td>{Math.round(x.f)}</td><td>{r1(x.fib)}</td></tr>); })}
          {rs.map((rr: any, i: number) => { const r = S.recipes[rr.rid], x = N.recMac(rr); return (
            <tr key={"r" + i}><td>{rr.rations || 1} rac.</td><td><Icono k="food" style={{ width: 14, height: 14, verticalAlign: -2 }} /> {r?.name || "Receta eliminada"}</td><td>{Math.round(x.kcal)}</td><td>{Math.round(x.p)}</td><td>{Math.round(x.c)}</td><td>{Math.round(x.f)}</td><td>{r1(x.fib)}</td></tr>); })}
        </tbody>
        <tfoot><tr><td colSpan={2}>Total comida</td><td>{Math.round(t.kcal)} kcal</td><td>{Math.round(t.p)}</td><td>{Math.round(t.c)}</td><td>{Math.round(t.f)}</td><td>{r1(t.fib)}</td></tr></tfoot>
      </table></div>
      {m.text && <p className="muted" style={{ whiteSpace: "pre-wrap", margin: "6px 0 0" }}>{m.text}</p>}
    </>
  );
}

export function PlanVista({ p, S, acciones }: { p: any; S: Datos; acciones?: React.ReactNode }) {
  const N = nut(S);
  const ds = N.planDays(p);
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div><h2 style={{ margin: 0 }}>{p.name}</h2><span className="pill">{p.ptype === "semanal" ? "Semanal" : "Diario"}</span></div>
        <div className="row">{acciones}</div>
      </div>
      {p.desc && <p className="muted">{p.desc}</p>}
      <h3 style={{ margin: "14px 0 0" }}>Calorías y macros{ds.length > 1 && <> <small className="muted">(media diaria)</small></>}</h3>
      <MacroFila m={N.planMac(p)} target={p.target} />
      <h3>Planificación de comidas</h3>
      {ds.map((d, i) => (
        <div key={i}>
          {ds.length > 1 && <h3 style={{ background: "var(--soft)", borderRadius: 8, padding: "6px 10px" }}>{d.name}</h3>}
          {d.meals.map((m: any, j: number) => <div key={j} style={{ padding: "10px 0", borderTop: "1px solid var(--line)" }}><b>{m.name}</b><TablaComida m={m} N={N} S={S} /></div>)}
        </div>
      ))}
    </div>
  );
}
