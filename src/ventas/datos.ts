// Lectura y guardado de la Agenda de Ventas (Supabase, protegido por RLS).
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import type { Agenda, Cita, Formulario, Persona } from "./logica";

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

/** Enlace para que un closer conecte su Google Calendar (no necesita cuenta en la app). */
export const enlaceGoogle = (p: Persona) => `${typeof window !== "undefined" ? window.location.origin : ""}/g/${p.token_google}`;
