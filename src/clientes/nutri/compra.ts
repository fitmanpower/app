// Lista de la compra de un menú: lo de toda la semana sumado por alimento. La usan la app de la clienta y el menú impreso.
/* eslint-disable @typescript-eslint/no-explicit-any */
import M from "./motor";
import { deDespensa, familia, libresDePasos, redondearCompra } from "./familias";

export const GRUPOS: [string, string][] = [["P", "Proteínas"], ["C", "Hidratos"], ["G", "Grasas"], ["V", "Verduras y libres"], ["D", "De despensa"]];
export type LineaCompra = { key: string; name: string; g: string; q: string };

type Suma = { name: string; g: string; tipos: Set<string>; gr: number; ml: number; ud: number; one: string; many: string; poco: boolean };

export function listaCompra(week: any[], meals: string[]): LineaCompra[] {
  // Se suma por alimento, no por nombre: «Pechuga de pollo» y «Pechuga de pollo (cruda)» son una sola línea.
  const agg = new Map<string, Suma>();
  const de = (nombre: string, g: string) => {
    const f = familia(nombre), key = f.nombre.toLowerCase();
    let a = agg.get(key);
    if (!a) agg.set(key, (a = { name: f.nombre, g: deDespensa(nombre) ? "D" : g, tipos: new Set(), gr: 0, ml: 0, ud: 0, one: "", many: "", poco: true }));
    if (f.tipo) a.tipos.add(f.tipo);
    return a;
  };
  const veg = new Set<string>();
  (week || []).forEach((day: any) => meals.forEach((meal) => {
    const r = day?.[meal]; if (!r) return;
    r.items.forEach(([id, q0]: [string, number], i: number) => {
      const f = M.byId(id); if (!f) return;
      // De los guisos se cocina la olla entera
      const q = r.cuchara && i < r.cuchara.n ? (q0 / r.cuchara.factor) * r.cuchara.personas : q0;
      const m = (f.pizca && M.byId(id.replace("*", ""))?.m) || f.m;
      const g = m.includes("P") ? "P" : m.includes("C") ? "C" : f.libre && !m ? "V" : "G";
      const a = de(f.n, g);
      if (!f.pizca) a.poco = false;
      if (f.u) { a.ud += f.u * q; a.one = f.one; a.many = f.many; }
      // Los huevos se compran por unidades; las claras, en gramos.
      else if (f.pu && a.name === "Huevos") { a.ud += Math.max(1, Math.round((f.g * q) / f.pu)); a.one = "huevo"; a.many = "huevos"; }
      else if (f.ml) a.ml += f.g * q;
      else a.gr += f.g * q;
    });
    [...(r.veg || []), ...libresDePasos(r.steps)].forEach((x: string) => veg.add(x));
  }));
  veg.forEach((x) => { const n = x.charAt(0).toUpperCase() + x.slice(1); if (!agg.has(familia(n).nombre.toLowerCase())) de(n, "V"); });
  return [...agg].map(([key, a]) => {
    // La lista de la compra va siempre en cantidades, aunque su menú sea «sin cantidades».
    if (a.gr && a.ml) { a.ml += a.gr; a.gr = 0; }
    const u = a.one === "huevo" ? Math.ceil(a.ud) : Math.ceil(a.ud * 2) / 2, peso = a.gr + a.ml;
    const q = !u && !peso ? "al gusto" : [u ? `${M.fmt(u)} ${u === 1 ? a.one : a.many}` : "", !peso ? "" : a.poco && peso < 30 ? "un poco" : redondearCompra(peso) + (a.ml ? " ml" : " g")].filter(Boolean).join(" + ");
    const tipos = [...a.tipos].sort();
    return { key, name: a.name + (tipos.length ? ` (${tipos.join(", ")})` : ""), g: a.g, q };
  }).sort((x, y) => x.name.localeCompare(y.name, "es"));
}
