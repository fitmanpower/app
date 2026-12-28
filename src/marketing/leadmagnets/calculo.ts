// Fórmulas de las calculadoras: el mismo motor que las métricas de los embudos (+ − × ÷ y paréntesis sobre los ids de las preguntas).
import { calcular, fmt, validarFormula, type Metrica } from "../embudos/logica";
import type { Config, Respuestas } from "./motor";

const metrica = (k: string, f?: string) => ({ k, n: k, g: "", origen: f ? "formula" : "manual", fmt: "num", ...(f ? { f } : {}) }) as Metrica;

/** Resultado de cada fórmula, ya escrito para meterlo en una frase. */
export function calculos(c: Config, r: Respuestas): Record<string, string> {
  if (!c.calculos?.length) return {};
  const datos = c.preguntas.filter((q) => q.tipo === "numero");
  const valores = Object.fromEntries(datos.map((q) => [q.id, Number((r[q.id] ?? "").replace(",", ".")) || 0]));
  const v = calcular([...datos.map((q) => metrica(q.id)), ...c.calculos.map((k) => metrica(k.id, k.f))], { valores, valores_auto: {} });
  return Object.fromEntries(c.calculos.map((k) => [k.id, fmt(v.get(k.id)?.v ?? null, "num")]));
}
export const errorFormula = (c: Config, id: string, f: string) =>
  validarFormula(f, [...c.preguntas.filter((q) => q.tipo === "numero").map((q) => q.id), ...(c.calculos ?? []).map((k) => k.id)], id);
