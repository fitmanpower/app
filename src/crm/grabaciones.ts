// Grabaciones de las llamadas: tipos, lectura (protegida por RLS) y llamadas a la función mkt-grabaciones.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";

export type Linea = { s: number; q: string; t: string };
export type Criterio = { id: string; nombre: string; max: number; que?: string };
export type Comprobar = { id: string; texto: string };
export type Metrica = { id: string; nombre: string; tipo: "numero" | "si_no" | "texto" | "opcion"; opciones?: string[]; que?: string };
export type TipoLlamada = {
  id: string; empresa_id: string; clave: string; nombre: string; color: string; descripcion: string | null; analisis: string | null;
  criterios: Criterio[]; comprobar: Comprobar[]; metricas: Metrica[]; orden: number; activo: boolean;
  /** Scorecard de Sistemas: si está, la puntuación usa sus criterios (y no los propios del tipo). */
  scorecard_id?: string | null;
};
export type Resumen = {
  resumen?: string; puntos?: string[]; objeciones?: string[]; siguientes?: string[]; resultado?: string; temperatura?: "caliente" | "templado" | "frio" | null;
  nota?: string; momentos?: { s: number; t: string }[]; error?: string; reintentar?: boolean; informes?: Record<string, string>;
};
export type Analisis = {
  tipo_id: string; total: number; max: number; at: string; modelo?: string;
  criterios: { id: string; nombre: string; max: number; puntos: number; porque: string }[];
  comprobar: { id: string; texto: string; ok: boolean | null; s: number | null; evidencia: string }[];
  metricas: Record<string, string | number | boolean | null>;
};
export type EstadoGrab = "programada" | "esperando" | "lista" | "sin_grabacion" | "error";
export type Grabacion = {
  id: string; empresa_id: string; cita_id: string | null; persona_id: string | null; equipo_id: string | null; proveedor: "meet" | "zoom" | "extension"; codigo: string | null; url: string | null;
  estado: EstadoGrab; activacion: { ok?: boolean; motivo?: string; at?: string }; motivo: string | null; titulo: string | null;
  tipo_id: string | null; equipo_ids: string[]; cliente_id: string | null; semana: number | null; es_equipo: boolean; grupo_id: string | null; invitados: { email: string; nombre?: string | null }[];
  inicio: string | null; fin: string | null; duracion_s: number | null; video: { tipo: string; ver?: string | null } | null;
  participantes: { nombre: string }[]; transcripcion: Linea[]; resumen: Resumen | null; analisis: Analisis | null; resumen_modelo: string | null; created_at: string;
  automatizaciones?: HechoAuto[];
};
export const PROVEEDOR: Record<string, string> = { meet: "Google Meet", zoom: "Zoom", extension: "Extensión de Chrome" };
/** Lo que se lee para la lista (sin la transcripción, que pesa). */
export type GrabacionFila = Omit<Grabacion, "transcripcion"> & { mkt_personas?: { nombre: string | null; instagram: string | null } | null; trozo?: string };

export const ESTADOS_GRAB: Record<EstadoGrab, { t: string; c: string }> = {
  programada: { t: "Programada", c: "#257de0" },
  esperando: { t: "Preparando", c: "#0e9fb5" },
  lista: { t: "Grabada", c: "#1d8a4b" },
  sin_grabacion: { t: "Sin grabar", c: "#d93025" },
  error: { t: "Error", c: "#8a8a8a" },
};
export const TEMPERATURA: Record<string, { t: string; c: string }> = { caliente: { t: "🔥 Caliente", c: "#d93025" }, templado: { t: "🌤 Templado", c: "#f47230" }, frio: { t: "❄️ Frío", c: "#257de0" } };

export const mmss = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
export const duracion = (s: number | null) => (s ? (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`) : "—");

const COLS = "id,empresa_id,cita_id,persona_id,equipo_id,proveedor,codigo,url,estado,activacion,motivo,titulo,tipo_id,equipo_ids,cliente_id,semana,es_equipo,grupo_id,invitados,inicio,fin,duracion_s,video,participantes,resumen,analisis,resumen_modelo,created_at,mkt_personas(nombre,instagram)";
export const POR_PAGINA_GRAB = 50;
export type FiltroGrab = { q?: string; tipo?: string; equipo?: string; estado?: string; periodo?: "proximas" | "7" | "30" | "90" | "todas"; pagina?: number };

export async function leerGrabaciones(eid: string, f: FiltroGrab): Promise<{ filas: GrabacionFila[]; total: number }> {
  const sb = supabase();
  // Con texto se busca en todo lo dicho y en el resumen; se enseña el trozo donde aparece.
  let ids: string[] | null = null, trozos: Record<string, string> = {};
  const q = (f.q ?? "").trim();
  if (q) {
    const { data, error } = await sb.rpc("mkt_buscar_grabaciones", { eid, q, lim: 200 });
    fallo(error);
    const r = (data ?? []) as { id: string; trozo: string }[];
    ids = r.map((x) => x.id);
    trozos = Object.fromEntries(r.map((x) => [x.id, x.trozo]));
    if (!ids.length) return { filas: [], total: 0 };
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- encadenar filtros desborda los tipos de supabase-js
  let c: any = sb.from("mkt_grabaciones").select(COLS, { count: "exact" }).eq("empresa_id", eid);
  if (ids) c = c.in("id", ids);
  if (f.tipo === "_sin") c = c.is("tipo_id", null); else if (f.tipo) c = c.eq("tipo_id", f.tipo);
  if (f.equipo) c = c.contains("equipo_ids", [f.equipo]);
  if (f.estado) c = c.eq("estado", f.estado);
  const ahora = new Date().toISOString();
  if (f.periodo === "proximas") c = c.gte("fin", ahora);
  else if (f.periodo && f.periodo !== "todas") c = c.gte("inicio", new Date(Date.now() - Number(f.periodo) * 864e5).toISOString()).lte("inicio", ahora);
  const p = f.pagina ?? 0;
  const { data, error, count } = await c.order("inicio", { ascending: f.periodo === "proximas", nullsFirst: false }).range(p * POR_PAGINA_GRAB, p * POR_PAGINA_GRAB + POR_PAGINA_GRAB - 1);
  fallo(error);
  return { filas: ((data ?? []) as unknown as GrabacionFila[]).map((x) => ({ ...x, trozo: trozos[x.id] })), total: count ?? 0 };
}
export async function leerGrabacion(id: string): Promise<(Grabacion & { mkt_personas?: { nombre: string | null; instagram: string | null } | null }) | null> {
  const { data, error } = await supabase().from("mkt_grabaciones").select("*, mkt_personas(nombre,instagram)").eq("id", id).maybeSingle();
  fallo(error);
  return data;
}
export async function grabacionesDePersona(pid: string): Promise<GrabacionFila[]> {
  const { data, error } = await supabase().from("mkt_grabaciones").select(COLS).eq("persona_id", pid).neq("estado", "programada").order("inicio", { ascending: false });
  fallo(error);
  return (data ?? []) as unknown as GrabacionFila[];
}
export async function guardarGrabacion(id: string, cambios: Partial<Pick<Grabacion, "tipo_id" | "persona_id" | "equipo_id" | "equipo_ids" | "es_equipo" | "grupo_id" | "cliente_id" | "semana">>) {
  const { error } = await supabase().from("mkt_grabaciones").update(cambios).eq("id", id);
  fallo(error);
}

export async function leerTipos(eid: string): Promise<TipoLlamada[]> {
  const { data, error } = await supabase().from("mkt_llamada_tipos").select("*").eq("empresa_id", eid).order("orden");
  fallo(error);
  return (data ?? []) as TipoLlamada[];
}
export async function guardarTipo(t: Partial<TipoLlamada> & { empresa_id: string }) {
  const fila = { ...t, updated_at: new Date().toISOString() };
  const { data, error } = t.id
    ? await supabase().from("mkt_llamada_tipos").update(fila).eq("id", t.id).select("*").single()
    : await supabase().from("mkt_llamada_tipos").insert(fila).select("*").single();
  fallo(error);
  return data as TipoLlamada;
}
export async function borrarTipo(id: string) {
  const { error } = await supabase().from("mkt_llamada_tipos").delete().eq("id", id);
  fallo(error);
}

/** Equipo de personas (Configuración › Usuarios). emails = sus miembros; miembros (ids de mkt_equipo) lo calcula la base de datos. */
export type GrupoEquipo = { id: string; empresa_id: string; nombre: string; color: string; emails: string[]; miembros: string[]; orden: number };
export async function leerGrupos(eid: string): Promise<GrupoEquipo[]> {
  const { data, error } = await supabase().from("mkt_grupos_equipo").select("*").eq("empresa_id", eid).order("orden");
  fallo(error);
  return (data ?? []) as GrupoEquipo[];
}
export async function guardarGrupo(g: Partial<GrupoEquipo> & { empresa_id: string }) {
  const { data, error } = g.id
    ? await supabase().from("mkt_grupos_equipo").update(g).eq("id", g.id).select("*").single()
    : await supabase().from("mkt_grupos_equipo").insert(g).select("*").single();
  fallo(error);
  return data as GrupoEquipo;
}
export async function borrarGrupo(id: string) {
  const { error } = await supabase().from("mkt_grupos_equipo").delete().eq("id", id);
  fallo(error);
}

/** Automatizaciones (Llamadas › Automatizaciones): cuando acaba de analizarse una llamada, si encaja, hace sus acciones. */
export type CondAuto = { campo: string; op: string; valor?: string };
export type AccionAuto = { tipo: string; valor?: string; texto?: string; campo?: string; url?: string; dias?: number; titulo?: string };
export type Automatizacion = { id: string; empresa_id: string; nombre: string; activo: boolean; tipos: string[]; cuando: CondAuto[]; hacer: AccionAuto[]; orden: number };
export type HechoAuto = { id: string; nombre: string; at: string; ok: boolean; cumple: boolean; acciones: { tipo: string; ok: boolean; detalle?: string }[] };
export async function leerAutomatizaciones(eid: string): Promise<Automatizacion[]> {
  const { data, error } = await supabase().from("mkt_llamada_automatizaciones").select("*").eq("empresa_id", eid).order("orden");
  fallo(error);
  return (data ?? []) as Automatizacion[];
}
export async function guardarAutomatizacion(a: Partial<Automatizacion> & { empresa_id: string }) {
  const fila = { ...a, updated_at: new Date().toISOString() };
  const { data, error } = a.id
    ? await supabase().from("mkt_llamada_automatizaciones").update(fila).eq("id", a.id).select("*").single()
    : await supabase().from("mkt_llamada_automatizaciones").insert(fila).select("*").single();
  fallo(error);
  return data as Automatizacion;
}
export async function borrarAutomatizacion(id: string) {
  const { error } = await supabase().from("mkt_llamada_automatizaciones").delete().eq("id", id);
  fallo(error);
}

/** Llama a la función de grabaciones (con la sesión). */
export async function fnGrab<T>(accion: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().functions.invoke(`mkt-grabaciones?accion=${accion}`, { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
    throw new Error(msg);
  }
  return data as T;
}
