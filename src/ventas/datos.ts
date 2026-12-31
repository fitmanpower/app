// Lectura y guardado de la Agenda de Ventas (Supabase, protegido por RLS).
import type { Funcion } from "@/configuracion/permisos";
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import type { Agenda, Cita, Formulario, Persona } from "./logica";
import { fichaDeUsuario } from "./ficha-usuario";
import type { ReglasAtrib } from "./atribucion";
import type { GrabCita, Grabs } from "./tipos";

export const FN_AGENDA = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-agenda`;

export async function leerEquipo(eid: string): Promise<Persona[]> {
  const { data, error } = await supabase().from("mkt_equipo").select("*").eq("empresa_id", eid).order("orden").order("nombre");
  fallo(error);
  return (data ?? []) as Persona[];
}
export async function guardarPersona(p: Partial<Persona> & { empresa_id: string }) {
  const { id, token_google: _t, ...resto } = p;
  void _t;
  const q = id ? supabase().from("mkt_equipo").update(resto).eq("id", id) : supabase().from("mkt_equipo").insert(resto);
  const { error } = await q;
  fallo(error);
}
/** Al dar acceso en Usuarios, su ficha del equipo (nombre y qué hace), para poder elegirla en calendarios y como coach de una clienta. */
export async function guardarFichaUsuario(eid: string, u: { email: string; nombre: string; funcion: Funcion | null }) {
  const f = fichaDeUsuario(await leerEquipo(eid), u);
  if (f) await guardarPersona({ ...f, empresa_id: eid });
}
export async function borrarPersona(id: string) {
  const { error } = await supabase().from("mkt_equipo").delete().eq("id", id);
  fallo(error);
}

export async function leerFormularios(eid: string): Promise<Formulario[]> {
  const { data, error } = await supabase().from("mkt_formularios").select("*").eq("empresa_id", eid).order("created_at");
  fallo(error);
  return (data ?? []) as Formulario[];
}
export async function guardarFormulario(f: Partial<Formulario> & { empresa_id: string }): Promise<string> {
  const { id, ...resto } = f;
  if (id) {
    const { error } = await supabase().from("mkt_formularios").update({ ...resto, updated_at: new Date().toISOString() }).eq("id", id);
    fallo(error);
    return id;
  }
  const { data, error } = await supabase().from("mkt_formularios").insert(resto).select("id").single();
  fallo(error);
  return (data as { id: string }).id;
}
export async function borrarFormulario(id: string) {
  const { error } = await supabase().from("mkt_formularios").delete().eq("id", id);
  fallo(error);
}

export async function leerAgendas(eid: string): Promise<Agenda[]> {
  const { data, error } = await supabase().from("mkt_agendas").select("*").eq("empresa_id", eid).order("orden").order("created_at");
  fallo(error);
  return (data ?? []) as Agenda[];
}
export async function guardarAgenda(a: Partial<Agenda> & { empresa_id: string }): Promise<string> {
  const { id, ...resto } = a;
  if (id) {
    const { error } = await supabase().from("mkt_agendas").update({ ...resto, updated_at: new Date().toISOString() }).eq("id", id);
    fallo(error);
    return id;
  }
  const { data, error } = await supabase().from("mkt_agendas").insert(resto).select("id").single();
  fallo(error);
  return (data as { id: string }).id;
}
export async function borrarAgenda(id: string) {
  const { error } = await supabase().from("mkt_agendas").delete().eq("id", id);
  fallo(error);
}

export async function leerCitas(eid: string, desde: string, hasta: string): Promise<Cita[]> {
  const { data, error } = await supabase().from("mkt_citas").select("*").eq("empresa_id", eid).gte("inicio", desde).lt("inicio", hasta).order("inicio");
  fallo(error);
  return (data ?? []) as Cita[];
}
export async function cambiarCita(id: string, cambios: Partial<Cita>) {
  const { data, error } = await supabase().from("mkt_citas").update({ ...cambios, updated_at: new Date().toISOString() }).eq("id", id).select("empresa_id").single();
  fallo(error);
  // El color de la llamada en el Google Calendar del closer sigue al estado.
  if (cambios.estado && data) supabase().functions.invoke("mkt-conexiones?accion=cita", { body: { empresa: (data as { empresa_id: string }).empresa_id, cita: id } }).catch(() => {});
}

/** Horas libres de un closer para mover una llamada (próximas 2 semanas, sin antelación mínima). */
export async function huecosParaMover(eid: string, cita: string, equipo_id: string): Promise<string[]> {
  const { data, error } = await supabase().functions.invoke("mkt-agenda?accion=panel_huecos", { body: { empresa: eid, cita, equipo_id } });
  if (error || (data as { error?: string })?.error) throw new Error((data as { error?: string })?.error ?? (await errorDe(error)));
  return (data as { huecos: string[] }).huecos ?? [];
}
/** Cambia la hora y/o el closer de una llamada (mueve el evento de Google y avisa al lead si cambia la hora). */
export async function moverCita(eid: string, cita: string, cambio: { inicio: string; equipo_id: string; fuera?: boolean; motivo?: string }) {
  const { data, error } = await supabase().functions.invoke("mkt-agenda?accion=panel_mover", { body: { empresa: eid, cita, ...cambio } });
  if (error || (data as { error?: string })?.error) throw new Error((data as { error?: string })?.error ?? (await errorDe(error)));
  return data as { inicio: string; fin: string; equipo_id: string };
}
export type NuevaLlamada = { equipo_id?: string; slug?: string; inicio: string; duracion_min: number; agenda?: string | null; enlace?: string | null; tipo?: string | null;
  nombre?: string; email?: string; telefono?: string; instagram?: string; persona_id?: string | null; nota?: string; avisar?: boolean };
/** Añade una llamada a mano (cualquier día y hora): crea el evento en el Google del closer o coach con Meet/Zoom y la grabación automática. */
export async function crearLlamada(eid: string, x: NuevaLlamada) {
  const { data, error } = await supabase().functions.invoke("mkt-agenda?accion=panel_crear", { body: { empresa: eid, ...x } });
  if (error || (data as { error?: string })?.error) throw new Error((data as { error?: string })?.error ?? (await errorDe(error)));
  return data as { id: string; meet_url: string | null; sin_google: boolean; closer?: string };
}
/** Personas del CRM que encajan con un texto (nombre, email, teléfono o @instagram). */
export async function buscarPersonas(eid: string, q: string) {
  const t = q.trim().replace(/[%,()]/g, " ").trim();
  if (t.length < 2) return [];
  const { data, error } = await supabase().from("mkt_personas").select("id,nombre,email,telefono,instagram,etapa").eq("empresa_id", eid)
    .or(`nombre.ilike.%${t}%,email.ilike.%${t}%,telefono.ilike.%${t}%,instagram.ilike.%${t}%`).order("ultimo_at", { ascending: false, nullsFirst: false }).limit(8);
  fallo(error);
  return (data ?? []) as { id: string; nombre: string | null; email: string | null; telefono: string | null; instagram: string | null; etapa: string | null }[];
}
/** Grabación de una llamada del calendario (si la hay). */
export async function grabacionDeCita(cita: string) {
  const { data } = await supabase().from("mkt_grabaciones").select("id,estado,activacion,motivo,resumen,analisis,duracion_s").eq("cita_id", cita).maybeSingle();
  return data as { id: string; estado: string; activacion: { ok?: boolean; motivo?: string } | null; motivo: string | null; duracion_s: number | null;
    /** Lo que sacó la IA de la grabación. */ resumen: { resumen?: string; resultado?: string; temperatura?: string; objeciones?: string[]; siguientes?: string[]; nota?: string; error?: string } | null;
    analisis: { total?: number; max?: number } | null } | null;
}
/** Grabación (y tipo de llamada) de varias llamadas del calendario; si hay más de una, la que ya está lista. */
export async function leerGrabsCitas(citas: string[]): Promise<Grabs> {
  const m: Grabs = new Map();
  for (let i = 0; i < citas.length; i += 150) {
    const { data, error } = await supabase().from("mkt_grabaciones").select("id,cita_id,estado,es_equipo,mkt_llamada_tipos(clave)").in("cita_id", citas.slice(i, i + 150));
    fallo(error);
    for (const g of (data ?? []) as unknown as GrabCita[]) if (!m.has(g.cita_id) || g.estado === "lista") m.set(g.cita_id, g);
  }
  return m;
}
export type Revision = {
  dias: { fecha: string; horas: import("./logica").HuecoRevisado[] }[]; closers: { id: string; nombre: string }[]; avisos: string[]; zona: string;
  reglas: { duracion_min: number; intervalo_min: number; antelacion_h: number; ventana_dias: number; por_hueco: number };
};
/** «Revisar calendario»: horas de los próximos días, libres o con el motivo de que no se ofrezcan. */
export async function revisarCalendario(eid: string, agenda: string, enlace: string | null, dias = 7, desde?: string): Promise<Revision> {
  const { data, error } = await supabase().functions.invoke("mkt-agenda?accion=revisar", { body: { empresa: eid, agenda, enlace, dias, desde } });
  if (error || (data as { error?: string })?.error) throw new Error((data as { error?: string })?.error ?? (await errorDe(error)));
  return data as Revision;
}
/** Texto del error de una función (el cuerpo trae el motivo). */
async function errorDe(e: unknown) {
  const ctx = (e as { context?: Response })?.context;
  try { const j = ctx ? await ctx.json() : null; if (j?.error) return String(j.error); } catch { /* sin cuerpo */ }
  return (e as Error)?.message ?? "Error";
}
export async function leerCita(id: string): Promise<Cita> {
  const { data, error } = await supabase().from("mkt_citas").select("*").eq("id", id).single();
  fallo(error);
  return data as Cita;
}

/** Enlace para que un closer conecte su Google Calendar (no necesita cuenta en la app). */
export const enlaceGoogle = (p: Persona) => `${typeof window !== "undefined" ? window.location.origin : ""}/g/${p.token_google}`;

// ── Reglas de atribución (mkt_atribucion_reglas) ──
export type ReglasGuardadas = { id: string; empresa_id: string; nombre: string; cfg: Partial<ReglasAtrib> };
export async function leerReglasAtrib(eid: string): Promise<ReglasGuardadas[]> {
  const { data, error } = await supabase().from("mkt_atribucion_reglas").select("id,empresa_id,nombre,cfg").eq("empresa_id", eid).order("created_at");
  if (error) throw error;
  return (data ?? []) as ReglasGuardadas[];
}
export async function guardarReglasAtrib(eid: string, x: { id?: string; nombre: string; cfg: ReglasAtrib }): Promise<string> {
  if (x.id) {
    const { error } = await supabase().from("mkt_atribucion_reglas").update({ nombre: x.nombre, cfg: x.cfg, updated_at: new Date().toISOString() }).eq("id", x.id);
    if (error) throw error;
    return x.id;
  }
  const { data, error } = await supabase().from("mkt_atribucion_reglas").insert({ empresa_id: eid, nombre: x.nombre, cfg: x.cfg }).select("id").single();
  if (error) throw error;
  return data.id as string;
}
export async function borrarReglasAtrib(id: string) {
  const { error } = await supabase().from("mkt_atribucion_reglas").delete().eq("id", id);
  if (error) throw error;
}
