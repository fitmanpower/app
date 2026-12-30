// Lista de la compra de un menú: lo de toda la semana sumado por alimento. La usan la app de la clienta y el menú impreso.
/* eslint-disable @typescript-eslint/no-explicit-any */
import M from "./motor";

export const GRUPOS: [string, string][] = [["P", "Proteínas"], ["C", "Hidratos"], ["G", "Grasas"], ["V", "Verduras y libres"]];
export type LineaCompra = { key: string; name: string; g: string; q: string };

export function listaCompra(week: any[], meals: string[]): LineaCompra[] {
  // Se suma por nombre (la base tiene el mismo alimento en varias marcas): gramos o unidades de cada uno.
  const agg: Record<string, { name: string; g: string; q: string; cant: number; u: any; f?: any; poco?: boolean }> = {};
  const veg = new Set<string>();
  (week || []).forEach((day: any) => meals.forEach((meal) => {
    const r = day?.[meal]; if (!r) return;
    r.items.forEach(([id, q0]: [string, number], i: number) => {
      const f = M.byId(id); if (!f) return;
      // De los guisos se cocina la olla entera
      const q = r.cuchara && i < r.cuchara.n ? (q0 / r.cuchara.factor) * r.cuchara.personas : q0;
      const key = f.n.toLowerCase() + (f.u ? "|u" : f.ml ? "|ml" : "");
      const g = f.m.includes("P") ? "P" : f.m.includes("C") ? "C" : f.libre ? "V" : "G";
      const a = (agg[key] ||= { name: f.n, g, q: "", cant: 0, u: f.u ? f : null, f, poco: true });
      if (!f.pizca) { a.poco = false; a.g = g; }
      if (!a.f?.pu && f.pu) a.f = f;
      a.cant += f.u ? f.u * q : f.g * q;
    });
    (r.veg || []).forEach((x: string) => veg.add(x));
  }));
  Object.values(agg).forEach((a) => {
    // La lista de la compra va siempre en cantidades, aunque su menú sea «sin cantidades».
    if (a.u) { const u = Math.round(a.cant * 2) / 2; a.q = M.fmt(u) + " " + (u === 1 ? a.u.one : a.u.many); }
    else if (a.poco && a.cant < 30) a.q = "un poco";
    else if (a.f?.pu) a.q = M.amt(a.f, a.cant / a.f.g);
    else a.q = Math.round(a.cant) + (a.f?.ml ? " ml" : " g");
  });
  veg.forEach((x) => { agg["veg_" + x] = { name: x.charAt(0).toUpperCase() + x.slice(1), g: "V", q: "", cant: 0, u: null }; });
  return Object.entries(agg).map(([key, a]) => ({ key, name: a.name, g: a.g, q: a.q })).sort((x, y) => x.name.localeCompare(y.name, "es"));
}
