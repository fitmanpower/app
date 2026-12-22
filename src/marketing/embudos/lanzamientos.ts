// Lanzamientos: cada edición de un embudo con sus fechas (clases, cierre…) y sus variables.
// El cálculo está en SQL (20270102_mkt_lanzamientos.sql y 20270105_mkt_recurrencia.sql) y de ahí llega a comunidades, emails y calendarios.
import { supabase } from "@/lib/supabase";
import { fallo } from "../datos/sesion";
import type { Edicion, Embudo } from "./logica";

export type TipoFecha = "directo" | "grabado" | "fecha";
export type FechaLanz = { k: string; nombre: string; at: string; tipo: TipoFecha; min?: number; url?: string; url_de?: "mano" | "youtube"; titulo?: string; desc?: string };
export type ConfigLanz = { auto?: boolean; cada?: number; delante?: number; error?: string | null };
export type Lanzamiento = Edicion & { fechas: FechaLanz[]; variables: Record<string, string>; codigo: string };
export type EmbudoLanz = Embudo & { variables: Record<string, string>; lanz: ConfigLanz; codigo: string };
export type Unidos = {
  comunidades: { id: string; nombre: string; edicion_id: string | null; auto: { grupo?: { auto_crear?: boolean } } | null; estado: string }[];
  secuencias: { id: string; nombre: string; embudo_id: string | null; estado: string }[];
  agendas: { id: string; nombre: string; embudo_id: string | null }[];
};
export type Vista = { fechas: { n: string; de: string; a: string }[]; textos: { n: string; de: string; a: string; donde: string }[] };

const sb = () => supabase();
export const esClase = (f: Pick<FechaLanz, "tipo">) => f.tipo !== "fecha";
/** ¿Está ya la base de datos preparada? (unos minutos al publicar, no) */
export const listo = (e: Partial<EmbudoLanz>) => !!e.codigo && !!e.variables;
export const conFechas = (e: Partial<Lanzamiento>): e is Lanzamiento => Array.isArray(e.fechas) && e.fechas.length > 0;
/** Clases primero; si no hay, cualquier fecha. Igual que mkt_lanz_primera. */
export function rango(e: Lanzamiento): { desde: number; hasta: number } | null {
  const t = (e.fechas.some(esClase) ? e.fechas.filter(esClase) : e.fechas).map((f) => Date.parse(f.at)).filter((x) => !isNaN(x));
  return t.length ? { desde: Math.min(...t), hasta: Math.max(...t) } : null;
}
export type EstadoLanz = "captando" | "clases" | "proximo" | "terminado" | "sin_fechas";
/** Un lanzamiento está en clases desde la primera hasta que acaba la última; antes, captando si ya se ha abierto el registro. */
export function estadoLanz(e: Lanzamiento, ahora: number): EstadoLanz {
  const r = rango(e);
  if (!r) return "sin_fechas";
  if (ahora >= r.desde) return ahora > r.hasta + 2 * 3600e3 ? "terminado" : "clases";
  return e.inicio && Date.parse(aIso(`${e.inicio}T${(e.inicio_hora ?? "00:00").slice(0, 5)}`)) > ahora ? "proximo" : "captando";
}

/** Hora de Madrid ↔ instante. */
export function aMadrid(iso: string): string { return new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).replace(" ", "T").slice(0, 16); }
export function aIso(local: string): string {
  const base = Date.parse(local + ":00Z"); let t = base;
  for (let i = 0; i < 2; i++) t = base - (Date.parse(aMadrid(new Date(t).toISOString()) + ":00Z") - t);
  return new Date(t).toISOString();
}
export function sumarDias(local: string, dias: number): string { const [d, h] = local.split("T"); return new Date(Date.parse(d + "T00:00:00Z") + dias * 864e5).toISOString().slice(0, 10) + (h ? "T" + h : ""); }
export const cuando = (iso: string) => new Date(iso).toLocaleString("es-ES", { timeZone: "Europe/Madrid", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const claveVar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);

/** Fechas de un lanzamiento nuevo: tantas clases como se pidan, un día detrás de otro a la misma hora. */
export function clasesNuevas(primera: string, n: number): FechaLanz[] {
  return Array.from({ length: n }, (_, i) => ({ k: `clase_${i + 1}`, nombre: `Clase ${i + 1}`, at: aIso(sumarDias(primera, i)), tipo: "directo" as const, min: 90 }));
}
/** Registro: los 7 días anteriores a la primera clase, hasta que empieza. */
export function captacion(primera: string, dias = 7) { const [d, h] = primera.split("T"); return { inicio: sumarDias(d, -dias), fin: d, inicio_hora: h, fin_hora: h }; }

/** Cómo queda un texto con fechas escritas al llevarlo «dias» días más tarde. */
export async function moverTexto(t: string, dias: number, ref: string): Promise<string> {
  if (!/\d/.test(t)) return t;
  const { data } = await sb().rpc("mkt_lanz_probar", { t, dias, ref });
  return typeof data === "string" ? data : t;
}
export async function crearLanzamiento(b: EmbudoLanz, e: { nombre: string; fechas: FechaLanz[]; inicio: string; fin: string; inicio_hora: string; fin_hora: string }) {
  const { error } = await sb().from("mkt_embudo_ediciones").insert({ embudo_id: b.id, empresa_id: b.empresa_id, ...e }); fallo(error);
}
export async function guardarLanzamiento(id: string, c: Partial<Pick<Lanzamiento, "nombre" | "fechas" | "variables" | "inicio" | "fin" | "inicio_hora" | "fin_hora">>) {
  const { data, error } = await sb().from("mkt_embudo_ediciones").update({ ...c, updated_at: new Date().toISOString() }).eq("id", id).select("id"); fallo(error);
  if (!data?.length) throw new Error("No tienes permiso para cambiar este lanzamiento.");
}
export async function guardarComunes(id: string, c: Partial<Pick<EmbudoLanz, "variables" | "lanz">>) {
  const { data, error } = await sb().from("mkt_embudos").update(c).eq("id", id).select("id"); fallo(error);
  if (!data?.length) throw new Error("No tienes permiso para cambiar este embudo.");
}
export async function siguiente(ed: string, dias: number, nombre: string): Promise<string> { const { data, error } = await sb().rpc("mkt_lanz_crear", { ed, dias, nuevo_nombre: nombre.trim() || null }); fallo(error); return data as string; }
export async function mover(ed: string, dias: number) { const { error } = await sb().rpc("mkt_lanz_mover", { ed, dias }); fallo(error); }
export async function vista(ed: string, dias: number): Promise<Vista> { const { data, error } = await sb().rpc("mkt_lanz_vista", { ed, dias }); fallo(error); return data as Vista; }
export async function varsDe(ed: string): Promise<Record<string, string>> { const { data, error } = await sb().rpc("mkt_lanz_vars", { ed }); fallo(error); return (data ?? {}) as Record<string, string>; }

export async function leerUnidos(eid: string): Promise<Unidos> {
  const [c, s, a] = await Promise.all([
    sb().from("mkt_com_campanas").select("id,nombre,edicion_id,auto,estado").eq("empresa_id", eid).neq("estado", "archivada").order("created_at", { ascending: false }),
    sb().from("mkt_em_secuencias").select("id,nombre,embudo_id,estado").eq("empresa_id", eid).neq("estado", "archivada").order("created_at", { ascending: false }),
    sb().from("mkt_agendas").select("id,nombre,embudo_id").eq("empresa_id", eid).order("orden"),
  ]);
  fallo(c.error); fallo(s.error); fallo(a.error);
  return { comunidades: (c.data ?? []) as Unidos["comunidades"], secuencias: (s.data ?? []) as Unidos["secuencias"], agendas: (a.data ?? []) as Unidos["agendas"] };
}
export async function unir(tipo: keyof Unidos, id: string, a: string | null) {
  const [tabla, campo] = { comunidades: ["mkt_com_campanas", "edicion_id"], secuencias: ["mkt_em_secuencias", "embudo_id"], agendas: ["mkt_agendas", "embudo_id"] }[tipo];
  let cambios: Record<string, unknown> = { [campo]: a };
  // Con sus fechas clave en el mismo cambio, los envíos ya programados que dependen de ellas se recolocan (mkt_com_recolocar).
  if (tipo === "comunidades") { const { data, error } = await sb().from(tabla).select("hitos").eq("id", id).single(); fallo(error); cambios = { ...cambios, hitos: data!.hitos }; }
  const { data, error } = await sb().from(tabla).update(cambios).eq("id", id).select("id"); fallo(error);
  if (!data?.length) throw new Error("No tienes permiso para cambiarlo.");
}
export async function buscarDirectos(empresa: string): Promise<{ encontradas?: number; cambios?: number; error?: string }> {
  const { data, error } = await sb().functions.invoke("mkt-lanzamientos?accion=buscar", { body: { empresa } });
  if (error) { const r = await (error as { context?: Response }).context?.json?.().catch(() => null); throw new Error(r?.error ?? error.message); }
  return data;
}

/** Embudos con lanzamientos, para elegir uno desde emails y calendarios. */
export async function leerEmbudosLanz(eid: string): Promise<{ id: string; nombre: string }[]> {
  const { data, error } = await sb().from("mkt_embudos").select("id,nombre").eq("empresa_id", eid).eq("archivado", false).order("orden"); fallo(error);
  return (data ?? []) as { id: string; nombre: string }[];
}
/** Lanzamientos de cualquier embudo que aún no han acabado, para unir una comunidad. */
export async function leerLanzProximos(eid: string): Promise<{ id: string; nombre: string; embudo: string; primera: string }[]> {
  const [b, e] = await Promise.all([sb().from("mkt_embudos").select("id,nombre").eq("empresa_id", eid).eq("archivado", false), sb().from("mkt_embudo_ediciones").select("*").eq("empresa_id", eid)]);
  fallo(b.error); fallo(e.error);
  const ahora = Date.now();
  return ((e.data ?? []) as Lanzamiento[]).filter(conFechas).flatMap((x) => { const r = rango(x), emb = (b.data ?? []).find((y) => y.id === x.embudo_id); return r && emb && estadoLanz(x, ahora) !== "terminado" ? [{ id: x.id, nombre: x.nombre, embudo: emb.nombre as string, primera: new Date(r.desde).toISOString() }] : []; })
    .sort((x, y) => x.primera.localeCompare(y.primera));
}
export type LanzDe = "capta" | "clases";
/** El lanzamiento que toca ahora: «capta» = el próximo; «clases» = el que ya ha empezado (hasta 30 días después). Si no hay, el más cercano. Igual que mkt_lanz_landing. */
export function elegirLanz<T extends { fechas: FechaLanz[] }>(xs: T[], modo: LanzDe, ahora: number): T | null {
  const l = xs.filter((e) => conFechas(e as Partial<Lanzamiento>)).map((e) => ({ e, p: rango(e as unknown as Lanzamiento)?.desde ?? 0 })).sort((a, b) => a.p - b.p);
  const prox = l.find((y) => y.p > ahora), ult = l.filter((y) => y.p <= ahora).at(-1);
  return (modo === "clases" && ult && ult.p > ahora - 30 * 864e5 ? ult : prox ?? ult)?.e ?? null;
}
/** Fechas y variables del lanzamiento que toca ahora. */
export async function lanzActual(embudo: string, modo: LanzDe = "capta"): Promise<{ id: string; nombre: string; fechas: FechaLanz[]; vars: Record<string, string> } | null> {
  const { data, error } = await sb().from("mkt_embudo_ediciones").select("id,nombre,fechas").eq("embudo_id", embudo); fallo(error);
  const x = elegirLanz((data ?? []) as Lanzamiento[], modo, Date.now());
  return x ? { id: x.id, nombre: x.nombre, fechas: x.fechas, vars: await varsDe(x.id) } : null;
}

/** Lo mismo en el formato que usan las landings (conLanzamiento). */
export async function datosLanz(embudo: string, modo?: LanzDe) {
  const l = await lanzActual(embudo, modo), r = l && rango(l as unknown as Lanzamiento);
  return l ? { vars: l.vars, fechas: Object.fromEntries(l.fechas.map((f) => [f.k, f.at])), primera: r ? new Date(r.desde).toISOString() : null, lista: l.fechas, nombre: l.nombre } : null;
}

// ── Variables desde cualquier editor ────────────────────────────────────────────────────────────────────────────────
/** todos = igual en todos los lanzamientos · cada = este y los siguientes, moviendo sus fechas · este = solo este · borrar. */
export type Alcance = "todos" | "cada" | "este" | "borrar";
export type VarLanz = { k: string; /** Lo escrito (puede llevar otras variables dentro). */ v: string; /** Cómo se lee. */ ve: string; alcance: "todos" | "cada" };
/** Todo lo que hace falta para poner y cambiar variables de un lanzamiento. */
export type Entorno = { ed: string; nombre: string; embudo: string; embudoNombre: string; fechas: FechaLanz[]; vars: Record<string, string>; propias: VarLanz[]; /** Lanzamientos posteriores ya creados. */ siguientes: { id: string; dias: number }[] };
export async function leerEntorno(de: { edicion?: string | null; embudo?: string | null; modo?: LanzDe }): Promise<Entorno | null> {
  let emb = de.embudo;
  if (de.edicion) { const { data, error } = await sb().from("mkt_embudo_ediciones").select("embudo_id").eq("id", de.edicion).maybeSingle(); fallo(error); emb = data?.embudo_id; }
  if (!emb) return null;
  const [b, es] = await Promise.all([sb().from("mkt_embudos").select("id,nombre,variables").eq("id", emb).maybeSingle(), sb().from("mkt_embudo_ediciones").select("id,nombre,fechas,variables").eq("embudo_id", emb)]);
  fallo(b.error); fallo(es.error);
  const xs = (es.data ?? []) as Lanzamiento[], e = de.edicion ? xs.find((x) => x.id === de.edicion) : elegirLanz(xs, de.modo ?? "capta", Date.now());
  if (!b.data || !e) return null;
  return entornoDe({ id: b.data.id, nombre: b.data.nombre, variables: b.data.variables ?? {} }, e, xs, await varsDe(e.id));
}
export function entornoDe(b: Pick<EmbudoLanz, "id" | "nombre" | "variables">, e: Lanzamiento, todos: Lanzamiento[], vars: Record<string, string>): Entorno {
  const dia = (x: Lanzamiento) => { const r = conFechas(x) ? rango(x) : null; return r ? Date.parse(aMadrid(new Date(r.desde).toISOString()).slice(0, 10)) : NaN; }, d0 = dia(e);
  const todas = { ...b.variables, ...e.variables };
  return { ed: e.id, nombre: e.nombre, embudo: b.id, embudoNombre: b.nombre, fechas: [...(e.fechas ?? [])].sort((x, y) => Date.parse(x.at) - Date.parse(y.at)), vars,
    propias: Object.entries(todas).map(([k, v]) => ({ k, v: String(v), ve: vars[k] ?? String(v), alcance: k in e.variables ? "cada" as const : "todos" as const })).sort((x, y) => x.k.localeCompare(y.k)),
    siguientes: todos.filter((x) => x.id !== e.id && dia(x) > d0).map((x) => ({ id: x.id, dias: Math.round((dia(x) - d0) / 864e5) })).sort((x, y) => x.dias - y.dias) };
}
export async function guardarVar(ed: string, clave: string, valor: string, alcance: Alcance) { const { error } = await sb().rpc("mkt_lanz_var", { ed, clave, valor, alcance }); fallo(error); }

/** Formas de decir una fecha. Se insertan como variables, así que al mover la clase cambian solas. */
export function formasFecha(k: string, vars: Record<string, string>): { t: string; ve: string; q: string }[] {
  const f = [
    { t: `{{fecha_${k}}}`, q: "Día y mes" }, { t: `{{dia_${k}}} {{num_${k}}}`, q: "Día" }, { t: `{{num_${k}}} de {{mes_${k}}}`, q: "Sin día de la semana" }, { t: `{{corta_${k}}}`, q: "Corta" },
    { t: `{{dia_${k}}}`, q: "Solo el día de la semana" }, { t: `{{hora_${k}}}`, q: "Hora" }, { t: `{{enlace_${k}}}`, q: "Enlace de la clase" }, { t: `{{evento_${k}}}`, q: "Añadir al calendario" },
  ];
  return f.filter((x) => [...x.t.matchAll(/\{\{(\w+)\}\}/g)].every((m) => m[1] in vars)).map((x) => ({ ...x, ve: /^\{\{enlace_/.test(x.t) ? "▶️ enlace" : /^\{\{evento_/.test(x.t) ? "📅 al calendario" : verTexto(x.t, vars) }));
}
export const verTexto = (t: string, vars: Record<string, string>) => t.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (m, k: string) => vars[k.toLowerCase()] ?? m);
/** ¿Esa clave ya la pone sola el lanzamiento? */
export const esAutomatica = (k: string, fechas: { k: string }[]) => ["lanzamiento", "campana", "n", "nombre", "email"].includes(k) || fechas.some((f) => ["fecha_", "dia_", "num_", "mes_", "corta_", "hora_", "evento_"].some((p) => p + f.k === k));

/** Los datos de cada directo, listos para pegárselos a quien (o al agente que) los crea en StreamYard. */
export function textoAgente(b: EmbudoLanz, e: Lanzamiento, vars: Record<string, string>): string {
  const x = (t: string) => verTexto(t, vars);
  const d = e.fechas.filter((f) => f.tipo === "directo").sort((p, q) => Date.parse(p.at) - Date.parse(q.at));
  return [`Crea en StreamYard estos ${d.length} directos programados, con destino nuestro canal de YouTube.`, "Hora de España (Europe/Madrid). Visibilidad: oculto (no listado). No cambies la fecha ni la hora: la app encuentra cada directo por su hora.", "",
    ...d.flatMap((f, i) => [`${i + 1}. ${f.nombre}`, `   Título: ${x(f.titulo?.trim() || `${f.nombre} · ${b.nombre}`)}`, `   Fecha y hora: ${new Date(f.at).toLocaleString("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })} (${aMadrid(f.at)})`,
      `   Duración aproximada: ${f.min ?? 90} min`, ...(f.desc?.trim() ? ["   Descripción:", ...x(f.desc).split("\n").map((l) => "   " + l)] : []), ""])].join("\n").trim();
}
