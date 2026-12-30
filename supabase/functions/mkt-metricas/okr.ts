// Métricas › Servicio › OKR, por coach: entrenos completados en la app (de quien aún no la usa, el seguimiento semanal de la app anterior),
// pesos de las dos y vídeos de los grupos de Soporte (solo lectura).
// Sin dependencias de Deno: se prueba con node.
import type { Fila } from "./hojas.ts";

// Se guarda cuántas clientas hay en cada caso (días que entrenan, días con vídeo, kilos por semana), no el porcentaje:
// así el equipo puede cambiar las condiciones y el objetivo de cada OKR sin volver a leer nada.
//   okr_dias_<e>        clientas que entrenaron e días                       dim sem:<lunes> y sem:<lunes>|coach:<nombre>
//   okr_marca_<e>_<v>   … y el coach marcó vídeo v días
//   okr_soporte_<e>_<v> … y mandaron vídeo a su grupo v días (solo si se encuentra su grupo)
//   okr_kg_<d>          clientas que pierden d décimas de kilo por semana    dim mes y mes|coach:<nombre>
//   okr_3meses          clientas que llevan 3 meses o más en el programa     (las que cuentan para el OKR de fuerza)
export type Clienta = { id: number; coach_id: string | null; name: string | null; surname: string | null; phone: string | null; no_gym: boolean | null; status: string | null; start_date: string | null };
export type Semana = { client_id: number; week_start: string; train_apuntado: boolean | null; weight: number | null } & Record<string, unknown>;
export type Ficha = { id: string; nombre: string | null; telefono: string | null; extra: { anterior?: unknown; sinEntreno?: unknown; demo?: unknown } | null; coach_id?: string | null; estado?: string | null; alta?: string | null };
/** Entreno del calendario de la app. `app` = lo completó la clienta desde su app. */
export type Tarea = { cliente_id: string; fecha: string | null; hecha: boolean | null; app: string | null };
export type Mensaje = { contacto: string; autor_tel: string | null; at: string; adjunto: string | null };
export type Grupo = { jid: string; nombre: string | null };
const DIAS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** Desde esta semana los coaches marcan si han apuntado los entrenos; antes no se distingue «no entrena» de «sin apuntar». */
export const DESDE_ENTRENOS = "2026-11-09";
const DIA = 86400000;
export const dia = (s: string) => Math.floor(Date.parse(s.slice(0, 10) + "T00:00:00Z") / DIA);
export const iso = (n: number) => new Date(n * DIA).toISOString().slice(0, 10);
/** Lunes de la última semana terminada (de lunes a domingo). */
export const ultimaSemana = (hoy: string) => { const n = dia(hoy); return iso(n - ((n + 3) % 7) - 7); };
/** Último mes terminado, «2026-11». */
export const ultimoMesCerrado = (hoy: string) => iso(dia(hoy.slice(0, 7) + "-01") - 1).slice(0, 7);
const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const tel9 = (s: string | null) => { const d = String(s ?? "").replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
/** Día de España: un vídeo de las 23:30 del martes es del martes. */
const MADRID = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" });
const diaMadrid = (at: string) => MADRID.format(new Date(at));

/** «laura leon» → «Laura Leon». */
export const nombreCoach = (s: string) => s.replace(/\s+/g, " ").trim().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

/** Clientas que no entrenan con el equipo. Manda lo que diga su ficha; si la ficha no dice nada, la marca de la app anterior. */
export function noEntrenan(clientas: Clienta[], fichas: Ficha[]): Set<number> {
  const deFicha = enlazar(clientas, fichas), out = new Set<number>();
  for (const c of clientas) {
    const x = deFicha.get(c.id)?.extra?.sinEntreno;
    if (typeof x === "boolean" ? x : c.no_gym === true) out.add(c.id);
  }
  return out;
}
/** Ficha de cada clienta de la app anterior: por su id, por el teléfono o por el nombre completo, si solo lo tiene una en cada lado. */
export function enlazar(clientas: Clienta[], fichas: Ficha[]): Map<number, Ficha> {
  const porId = new Map(fichas.filter((f) => f.extra?.anterior != null).map((f) => [Number(f.extra!.anterior), f]));
  const unicos = <T>(xs: T[], t: (x: T) => string) => { const m = new Map<string, T | null>(); for (const x of xs) { const k = t(x); if (k) m.set(k, m.has(k) ? null : x); } return m; };
  const f9 = unicos(fichas, (f) => tel9(f.telefono)), c9 = unicos(clientas, (c) => tel9(c.phone));
  const nombre = (c: Clienta) => largo(plano([c.name, c.surname].filter(Boolean).join(" "))), largo = (n: string) => (n.includes(" ") ? n : "");
  const fn = unicos(fichas, (f) => largo(plano(f.nombre ?? ""))), cn = unicos(clientas, nombre);
  const out = new Map<number, Ficha>();
  for (const c of clientas) {
    const k = tel9(c.phone), f = porId.get(c.id) ?? (k && c9.get(k) ? f9.get(k) : null) ?? (cn.get(nombre(c)) ? fn.get(nombre(c)) : null);
    if (f) out.set(c.id, f);
  }
  return out;
}

/** Días de la semana en que cada clienta mandó algún vídeo a su grupo de Soporte. Sin entrada = no se encuentra su grupo. */
export function videosSoporte(clientas: Clienta[], fichas: Ficha[], grupos: Grupo[], mensajes: Mensaje[], semana: string): Map<number, number> {
  const autores = new Map<string, Set<string>>(), dias = new Map<string, Set<string>>(), vivos = new Set<string>();
  for (const m of mensajes) { const t = tel9(m.autor_tel); if (t) { if (!autores.has(t)) autores.set(t, new Set()); autores.get(t)!.add(m.contacto); } }
  // Quien escribe en 6 grupos o más es del equipo: sus vídeos son correcciones, no entrenos.
  const equipo = (t: string) => (autores.get(t)?.size ?? 0) >= 6;
  const ini = dia(semana);
  for (const m of mensajes) {
    vivos.add(m.contacto);
    if (!/\|video\//.test(m.adjunto ?? "") || equipo(tel9(m.autor_tel))) continue;
    const d = diaMadrid(m.at), n = dia(d);
    if (n < ini || n >= ini + 7) continue;
    if (!dias.has(m.contacto)) dias.set(m.contacto, new Set());
    dias.get(m.contacto)!.add(d);
  }
  const nombres = grupos.map((g) => [g.jid, plano(g.nombre ?? "").replace(/^(seguimiento|seg) /, "")] as const);
  const deFicha = enlazar(clientas, fichas), veces = new Map<string, number>();
  const suyos = new Map<number, Set<string>>();
  for (const c of clientas) {
    const gs = new Set<string>();
    for (const t of new Set([tel9(c.phone), tel9(deFicha.get(c.id)?.telefono ?? null)])) if (t && !equipo(t)) for (const g of autores.get(t) ?? []) gs.add(g);
    const n = plano([c.name, c.surname].filter(Boolean).join(" "));
    const largo = (a: string, b: string) => a.length > 8 && b.startsWith(a + " ");
    if (n) for (const [jid, g] of nombres) if (g && (g === n || largo(g, n) || largo(n, g))) gs.add(jid);
    suyos.set(c.id, gs);
    for (const g of gs) veces.set(g, (veces.get(g) ?? 0) + 1);
  }
  const out = new Map<number, number>();
  for (const [id, gs] of suyos) {
    // Los grupos comunes (los que salen para varias clientas) no son su grupo de Soporte.
    const suyo = [...gs].filter((g) => vivos.has(g) && (veces.get(g) ?? 0) <= 2);
    if (suyo.length) out.set(id, new Set(suyo.flatMap((g) => [...(dias.get(g) ?? [])])).size);
  }
  return out;
}

/** Peso apuntado en la app (por la clienta o su coach). */
export type Medida = { cliente_id: string; fecha: string | null; peso: number | null };
/** Los pesos de antes de este lunes que hay en las fichas son una copia de la app anterior. */
export const DESDE_PESOS = "2026-12-28";
type DeApp = { ids: number[]; desde: string; dias: Map<string, Set<number>>; previstas: Set<string>; activa: boolean };
const lunes = (f: string) => { const n = dia(f); return iso(n - ((n + 3) % 7)); };
/** Pesos apuntados en la app, como filas semanales. Si esa semana ya hay peso en la app anterior, manda ese: una clienta, un peso por semana. */
export function pesosDeLaApp(b: { clientas: Clienta[]; fichas: Ficha[] }, semanas: Semana[], medidas: Medida[]): Semana[] {
  const deFicha = new Map<string, number>(), hay = new Set(semanas.filter((x) => Number(x.weight) > 0).map((x) => x.client_id + x.week_start)), out = new Map<string, Semana>();
  for (const [id, f] of enlazar(b.clientas, b.fichas)) if (!deFicha.has(f.id) || b.clientas.find((c) => c.id === id)?.status === "activo") deFicha.set(f.id, id);
  for (const m of [...medidas].sort((a, c) => String(a.fecha).localeCompare(String(c.fecha)))) {
    const id = deFicha.get(m.cliente_id);
    if (id == null || !m.fecha || m.fecha < DESDE_PESOS || !(Number(m.peso) > 0)) continue;
    const s = lunes(m.fecha);
    if (!hay.has(id + s)) out.set(id + s, { client_id: id, week_start: s, train_apuntado: false, weight: Number(m.peso) });
  }
  return [...out.values()];
}
/** Clientas que ya entrenan con la app: desde la semana de su primer entreno completado en ella, sus días salen de ahí.
 *  Las que no estaban en la app anterior y entrenan o se pesan en esta se añaden (con id negativo). El coach es el de su ficha; si no tiene, el de la app anterior. */
export function pasarALaApp(b: { clientas: Clienta[]; fichas: Ficha[]; coaches: Map<string, string> }, tareas: Tarea[], equipo: { id: string; nombre: string | null }[], medidas: Medida[] = []) {
  const suyas = new Map<string, Tarea[]>(), app = new Map<number, DeApp>(), deFicha = new Map<string, Clienta[]>();
  for (const t of tareas) if (t.fecha) suyas.set(t.cliente_id, [...(suyas.get(t.cliente_id) ?? []), t]);
  for (const [id, f] of enlazar(b.clientas, b.fichas)) deFicha.set(f.id, [...(deFicha.get(f.id) ?? []), b.clientas.find((c) => c.id === id)!]);
  let clientas = b.clientas, fichas = b.fichas;
  const coaches = new Map(b.coaches), nombres = [...new Set(b.coaches.values())];
  // El mismo coach puede estar como «Cristian Diana» en un sitio y «Cristian Diana Sotos» en el otro.
  for (const e of equipo) if (e.nombre) {
    const n = plano(e.nombre), iguales = nombres.filter((x) => plano(x) === n), cortos = nombres.filter((x) => plano(x).startsWith(n + " ") || n.startsWith(plano(x) + " "));
    coaches.set("eq:" + e.id, iguales[0] ?? (cortos.length === 1 ? cortos[0] : nombreCoach(e.nombre)));
  }
  let nueva = 0;
  const pesan = new Set(medidas.filter((m) => m.fecha && m.fecha >= DESDE_PESOS && Number(m.peso) > 0).map((m) => m.cliente_id));
  for (const f of b.fichas) {
    const ts = suyas.get(f.id) ?? [], primera = ts.filter((t) => t.hecha && t.app === "true").map((t) => t.fecha!).sort()[0];
    if ((!primera && !pesan.has(f.id)) || String(f.extra?.demo) === "true") continue;
    const dias = new Map<string, Set<number>>(), previstas = new Set<string>();
    for (const t of ts) {
      const l = lunes(t.fecha!);
      previstas.add(l);
      if (t.hecha) dias.set(l, (dias.get(l) ?? new Set()).add(dia(t.fecha!) - dia(l)));
    }
    const viejas = [...(deFicha.get(f.id) ?? [])].sort((a, c) => Number(c.status === "activo") - Number(a.status === "activo") || c.id - a.id), coach = f.coach_id ? "eq:" + f.coach_id : null;
    let ids = viejas.map((c) => c.id);
    if (!ids.length) {
      ids = [--nueva];
      clientas = [...clientas, { id: nueva, coach_id: coach, name: f.nombre, surname: null, phone: f.telefono, no_gym: false, status: f.estado ?? null, start_date: f.alta ?? null }];
      fichas = fichas.map((x) => (x.id === f.id ? { ...x, extra: { ...x.extra, anterior: nueva } } : x));
    } else if (coach && coaches.has(coach)) clientas = clientas.map((c) => (c.id === ids[0] ? { ...c, coach_id: coach } : c));
    if (primera) app.set(ids[0], { ids, desde: lunes(primera), dias, previstas, activa: !["pausado", "archivado"].includes(f.estado ?? "") });
  }
  return { clientas, fichas, coaches, app };
}
/** Las filas de una semana, una por clienta. De quien ya usa la app no cuenta lo que marca el coach en la anterior;
 *  la semana en que empieza se juntan los días de las dos, y el día que está en ambas cuenta una vez. */
export function mezclar(semanas: Semana[], app: Map<number, DeApp>, semana: string): Semana[] {
  const suya = semanas.filter((x) => x.week_start === semana), usan = [...app].filter(([, a]) => a.desde <= semana), quitar = new Set(usan.flatMap(([, a]) => a.ids));
  const out = suya.filter((x) => !quitar.has(x.client_id));
  for (const [id, a] of usan) {
    const viejas = suya.filter((x) => a.ids.includes(x.client_id)), primera = a.desde === semana, hechos = a.dias.get(semana);
    const de = (t: string) => DIAS.map((d) => viejas.some((x) => x[`${d}_${t}`] === true));
    const entrena = de("train").map((x, i) => (primera && x) || !!hechos?.has(i)), video = de("video");
    // Sin entrenos hechos solo cuenta si los tenía puestos esa semana y no está de baja o en pausa.
    const cuenta = entrena.some(Boolean) || (a.activa && a.previstas.has(semana)) || (primera && viejas.some((x) => x.train_apuntado));
    out.push({ client_id: id, week_start: semana, train_apuntado: cuenta, weight: null, ...Object.fromEntries(DIAS.flatMap((d, i) => [[d + "_train", entrena[i]], [d + "_video", video[i]]])) });
  }
  return out;
}

type Base = { clientas: Clienta[]; coaches: Map<string, string>; fuera: Set<number> };
const fila = (metrica: string, f: string, dim: string): Fila => ({ panel: "servicio", fuente: "okr", metrica, anio: Number(f.slice(0, 4)), mes: Number(f.slice(5, 7)), dim, valor: 0 });
class Cuenta {
  m = new Map<string, Fila>();
  add(k: string, f: string, base: string, coach?: string) {
    for (const dim of [base, ...(coach ? [`${base}|coach:${coach}`] : [])]) {
      const id = `${k}|${f.slice(0, 7)}|${dim}`;
      if (!this.m.has(id)) this.m.set(id, fila(k, f, dim));
      this.m.get(id)!.valor! += 1;
    }
  }
}

/** Una semana terminada: días de entreno y de vídeo de cada clienta que entrena con el equipo y tiene los entrenos apuntados. */
export function okrSemana(b: Base, semanas: Semana[], semana: string, soporte: Map<number, number> | null): Fila[] {
  const out = new Cuenta(), porId = new Map(b.clientas.map((c) => [c.id, c]));
  for (const x of semanas) {
    if (x.week_start !== semana || b.fuera.has(x.client_id)) continue;
    const n = (t: string) => DIAS.filter((d) => x[`${d}_${t}`] === true).length, e = n("train");
    if (!x.train_apuntado && !e) continue;
    const coach = b.coaches.get(porId.get(x.client_id)?.coach_id ?? ""), dim = "sem:" + semana;
    out.add(`okr_dias_${e}`, semana, dim, coach);
    if (!e) continue;
    out.add(`okr_marca_${e}_${n("video")}`, semana, dim, coach);
    const v = soporte?.get(x.client_id);
    if (v != null) out.add(`okr_soporte_${e}_${v}`, semana, dim, coach);
  }
  return [...out.m.values()];
}

/** Un mes terminado: kilos por semana entre el último peso del mes y el de unas 4 semanas antes. Solo con los dos pesos. */
export function okrPeso(b: Base, semanas: Semana[], mes: string): Fila[] {
  const out = new Cuenta(), porId = new Map(b.clientas.map((c) => [c.id, c])), ini = dia(mes + "-01"), fin = dia(iso(ini + 32).slice(0, 7) + "-01");
  const pesos = new Map<number, [number, number][]>();
  for (const x of semanas) { const p = Number(x.weight), w = dia(x.week_start); if (p > 0 && w < fin && w >= fin - 60) pesos.set(x.client_id, [...(pesos.get(x.client_id) ?? []), [w, p]]); }
  for (const [id, xs] of pesos) {
    xs.sort((a, c) => a[0] - c[0]);
    const [w2, p2] = xs[xs.length - 1];
    if (w2 < fin - 21) continue;
    const antes = xs.filter(([w]) => w2 - w >= 21 && w2 - w <= 35).sort((a, c) => Math.abs(w2 - a[0] - 28) - Math.abs(w2 - c[0] - 28))[0];
    if (!antes) continue;
    const porSemana = (antes[1] - p2) / ((w2 - antes[0]) / 7);
    out.add(`okr_kg_${Math.floor(porSemana * 10 + 1e-6)}`, mes + "-01", "mes", b.coaches.get(porId.get(id)?.coach_id ?? ""));
  }
  return [...out.m.values()];
}

/** Clientas activas que entrenan con el equipo y a final de mes llevan 3 meses o más (13 semanas desde su semana 0, la de Renovaciones). */
export function okrTresMeses(b: Base, semana0: Map<number, string>, mes: string): Fila[] {
  const out = new Cuenta(), fin = dia(iso(dia(mes + "-01") + 32).slice(0, 7) + "-01");
  for (const c of b.clientas) {
    if (c.status !== "activo" || b.fuera.has(c.id)) continue;
    // Sin semana 0 ajustada, la de Renovaciones: la semana anterior al lunes de su fecha de inicio.
    const s0 = semana0.has(c.id) ? dia(semana0.get(c.id)!) : c.start_date ? dia(c.start_date) - ((dia(c.start_date) + 3) % 7) - 7 : null;
    if (s0 != null && s0 + 91 <= fin) out.add("okr_3meses", mes + "-01", "mes", b.coaches.get(c.coach_id ?? ""));
  }
  return [...out.m.values()];
}
