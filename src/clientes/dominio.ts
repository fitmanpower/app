// Reglas del módulo Clientes sobre los datos cargados (cumplimiento, estado del plan, volumen…).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { addD, BASE, daysBetween, HAB_BASE, num, today } from "./base";
import type { Datos } from "./datos";

export const isEx = (it: any) => !it.kind || it.kind === "ex";
export const exCount = (items: any[]) => (items || []).filter(isEx).length;
export const repsN = (r: any) => num(String(r).split(/[^0-9.,]/)[0]) || 0;
export const vOk = (v: any) => !v.archived && v.used < v.total && (!v.until || v.until >= today());
export const parts = (s: any): string[] => s.participants || (s.clientId ? [s.clientId] : []);
export const cardioTxt = (t: any) =>
  [t.dist != null && t.dist !== "" ? String(t.dist).replace(".", ",") + " km" : "", t.mins ? t.mins + " min" : ""].filter(Boolean).join(" · ");
export const pace = (r: any) => { const s = Math.round((r.mins * 60) / r.dist); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
export const RST: [string, string, string][] = [["completed", "Completado", "ok"], ["partial", "Parcialmente completado", "y"], ["missed", "No realizado", "bad"]];

export function dom(S: Datos) {
  const arr = (c: keyof Datos) => Object.values(S[c]) as any[];
  const cname = (id: string) => S.clients[id]?.name || "Cliente eliminado";
  const stOf = (s: any) => S.stypes[s.stypeId];
  const sesName = (s: any) => stOf(s)?.name || s.type || "Sesión";
  const sesColor = (s: any) => stOf(s)?.color || "#121212";
  // Un ejercicio propio con «of» = id de base lo personaliza (p. ej. su vídeo) sin cambiar su id.
  const propios = () => arr("exercises").filter((e) => e.kind !== "habito");
  // Los 40 ejercicios de serie empiezan ocultos (Carlos usa su propia librería); se pueden volver a mostrar.
  // «oculto»: ejercicio quitado de la librería; sigue existiendo para los workouts que ya lo usan.
  const exTodos = () => {
    const ps = propios(), cambios = new Map(ps.filter((e) => e.of).map((e) => [e.of, e]));
    return [...BASE.map((b) => { const c = cambios.get(b.id); return c ? { ...b, oculto: true, ...c, id: b.id, base: true, own: c.id } : { ...b, oculto: true }; }), ...ps.filter((e) => !e.of)];
  };
  const allEx = (conOcultos = false) => exTodos().filter((e) => conOcultos || !e.oculto);
  const allHab = () => [...HAB_BASE, ...arr("exercises").filter((e) => e.kind === "habito")];
  const exById = (id: string) => allEx(true).find((e) => e.id === id);
  const exName = (id: string) => exById(id)?.name || "Ejercicio";
  const tasksOf = (id: string) => arr("tasks").filter((t) => t.clientId === id);
  const compliance = (id: string, days = 30) => {
    const t = today(), from = addD(t, -days);
    const ts = tasksOf(id).filter((x) => x.date >= from && x.date <= t);
    return ts.length ? Math.round((ts.filter((x) => x.done).length / ts.length) * 100) : null;
  };
  const lastAct = (id: string) => tasksOf(id).filter((t) => t.done && t.doneAt).map((t) => t.doneAt).sort().pop() || "";
  const lastTask = (id: string) => tasksOf(id).map((t) => t.date).sort().pop() || "";
  const lastPay = (id: string) => arr("payments").filter((p) => p.clientId === id && p.paid).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const volumeOf = (t: any) => {
    if (t.type !== "workout" || !t.done) return [];
    return (t.items || []).map((it: any, i: number) => {
      if (!isEx(it)) return null;
      const kg = num(t.loads?.[i]) ?? num(it.load) ?? 0;
      return { ex: it.ex, muscle: exById(it.ex)?.muscle || "Otro", kg, vol: (num(it.sets) || 0) * repsN(it.reps) * kg };
    }).filter(Boolean) as { ex: string; muscle: string; kg: number; vol: number }[];
  };
  const planState = (c: any): [string, string] => {
    const v = arr("vouchers").filter((x) => x.clientId === c.id && vOk(x));
    const lp = lastPay(c.id);
    const pend = arr("payments").some((p) => p.clientId === c.id && !p.paid);
    return pend ? ["Pago pendiente", "bad"] : lp && daysBetween(lp.date, today()) <= 35 ? ["Al día", "ok"] : v.length ? ["Bono activo", "ok"] : ["Sin plan", ""];
  };
  const CFG = () => ({ cancelHours: 24, recovery: false, recoveryDays: 30, bookAhead: 7, viewAhead: 0, initialFormId: "", welcome: "", welcomeVideo: "", altaVideo: "https://youtu.be/HATddnR_1g0", altaFrase: true, altaClaves: "hoy, empieza, mi, gran, transformación", appLogo: "", appName: "Fitmanpower", ...(S.settings.app || {}) });
  const tagNames = () => [...new Set([...arr("tags").map((t) => t.name), ...arr("clients").flatMap((c) => c.tags || [])])].sort();
  const tagRec = (n: string) => arr("tags").find((t) => t.name === n);
  const clientOpts = (): [string, string][] => arr("clients").filter((c) => c.status !== "archivado").sort((a, b) => a.name.localeCompare(b.name)).map((c) => [c.id, c.name]);
  return { arr, cname, stOf, sesName, sesColor, allEx, allHab, exById, exName, tasksOf, compliance, lastAct, lastTask, lastPay, volumeOf, planState, CFG, tagNames, tagRec, clientOpts };
}
export type Dom = ReturnType<typeof dom>;
