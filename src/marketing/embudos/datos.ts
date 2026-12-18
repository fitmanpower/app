// Lectura y guardado de embudos, ediciones y conexiones (Supabase, protegido por RLS).
import { supabase } from "@/lib/supabase";
import { fallo } from "../datos/sesion";
import type { Edicion, Embudo, Metrica } from "./logica";
import type { PasoId } from "./cuellosBotella";

export type Conexion = { herramienta: string; estado: string; detalle: string; updated_at: string };

export async function leerEmbudos(empresaId: string): Promise<Embudo[]> {
  const { data, error } = await supabase().from("mkt_embudos").select("*").eq("empresa_id", empresaId).order("orden").order("created_at");
  fallo(error);
  return (data ?? []) as Embudo[];
}

export async function leerEmbudo(id: string): Promise<{ embudo: Embudo | null; ediciones: Edicion[] }> {
  const sb = supabase();
  const [{ data: e, error: e1 }, { data: eds, error: e2 }] = await Promise.all([
    sb.from("mkt_embudos").select("*").eq("id", id).maybeSingle(),
    sb.from("mkt_embudo_ediciones").select("*").eq("embudo_id", id).order("fecha_clave", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false }),
  ]);
  fallo(e1); fallo(e2);
  return { embudo: (e as Embudo) ?? null, ediciones: (eds ?? []) as Edicion[] };
}

/** Número de ediciones por embudo, para la lista. */
export async function contarEdiciones(empresaId: string): Promise<Map<string, { n: number; ultima: string | null }>> {
  const { data, error } = await supabase().from("mkt_embudo_ediciones").select("embudo_id,fecha_clave").eq("empresa_id", empresaId);
  fallo(error);
  const m = new Map<string, { n: number; ultima: string | null }>();
  for (const r of data ?? []) {
    const x = m.get(r.embudo_id) ?? { n: 0, ultima: null };
    x.n++;
    if (r.fecha_clave && (!x.ultima || r.fecha_clave > x.ultima)) x.ultima = r.fecha_clave;
    m.set(r.embudo_id, x);
  }
  return m;
}

export async function crearEmbudo(empresaId: string, e: { nombre: string; descripcion: string; edicion_nombre: string; fecha_clave_nombre: string; metricas: Metrica[]; orden: number; cfg?: Embudo["cfg"] }) {
  const { data, error } = await supabase().from("mkt_embudos").insert({ empresa_id: empresaId, ...e }).select("id").single();
  fallo(error);
  return data!.id as string;
}

export async function guardarEmbudo(id: string, cambios: Partial<Omit<Embudo, "id" | "empresa_id">>) {
  const { error } = await supabase().from("mkt_embudos").update(cambios).eq("id", id);
  fallo(error);
}

export async function borrarEmbudo(id: string) {
  const { error } = await supabase().from("mkt_embudos").delete().eq("id", id);
  fallo(error);
}

export async function crearEdicion(e: Pick<Edicion, "embudo_id" | "empresa_id" | "nombre" | "inicio" | "fin" | "fecha_clave">) {
  const { data, error } = await supabase().from("mkt_embudo_ediciones").insert(e).select("*").single();
  fallo(error);
  return data as Edicion;
}

export async function guardarEdicion(id: string, cambios: Partial<Omit<Edicion, "id" | "embudo_id" | "empresa_id">>) {
  const { error } = await supabase().from("mkt_embudo_ediciones").update({ ...cambios, updated_at: new Date().toISOString() }).eq("id", id);
  fallo(error);
}

export async function borrarEdicion(id: string) {
  const { error } = await supabase().from("mkt_embudo_ediciones").delete().eq("id", id);
  fallo(error);
}

/** Pide a la función de conexiones que actualice ya (una edición o todas). */
export async function actualizarAuto(empresaId: string, edicion?: string) {
  const { error } = await supabase().rpc("mkt_embudo_lanzar", { eid: empresaId, edicion: edicion ?? null });
  fallo(error);
}

/** Campañas de Sendflow leídas al conectar (para elegir la de cada edición). */
export async function leerCampanasSendflow(empresaId: string): Promise<{ id: string; name: string; archived?: boolean }[]> {
  const { data } = await supabase().from("mkt_conexiones").select("cfg").eq("empresa_id", empresaId).eq("herramienta", "sendflow").maybeSingle();
  return ((data?.cfg as { campanas?: { id: string; name: string; archived?: boolean }[] } | null)?.campanas) ?? [];
}

export async function leerConexiones(empresaId: string): Promise<Conexion[]> {
  const { data, error } = await supabase().from("mkt_conexiones").select("herramienta,estado,detalle,updated_at").eq("empresa_id", empresaId);
  fallo(error);
  return (data ?? []) as Conexion[];
}

// ───────────── Cuellos de botella: plan de acción y objetivos por paso ─────────────
export type EstadoAccion = "pendiente" | "en_curso" | "hecha" | "descartada";
export type AccionEmbudo = {
  id?: string; edicion_id: string | null; accion: string; paso: PasoId | null; responsable: string | null;
  fecha: string | null; estado: EstadoAccion; resultado: string | null; notas: string | null; orden: number;
};
const CAMPOS_ACCION = "id,edicion_id,accion,paso,responsable,fecha,estado,resultado,notas,orden";

export async function leerAcciones(embudoId: string): Promise<AccionEmbudo[]> {
  const { data, error } = await supabase().from("mkt_embudo_acciones").select(CAMPOS_ACCION).eq("embudo_id", embudoId).order("orden").order("created_at");
  fallo(error);
  return (data ?? []) as AccionEmbudo[];
}

/** Crea (sin id) o cambia una acción; devuelve la acción guardada. */
export async function guardarAccion(empresaId: string, embudoId: string, a: AccionEmbudo): Promise<AccionEmbudo> {
  const fila = { ...a, empresa_id: empresaId, embudo_id: embudoId, updated_at: new Date().toISOString() };
  const q = a.id
    ? supabase().from("mkt_embudo_acciones").update(fila).eq("id", a.id)
    : supabase().from("mkt_embudo_acciones").insert(fila);
  const { data, error } = await q.select(CAMPOS_ACCION).single();
  fallo(error);
  return data as AccionEmbudo;
}

export async function borrarAccion(id: string) {
  const { error } = await supabase().from("mkt_embudo_acciones").delete().eq("id", id);
  fallo(error);
}

export async function leerObjetivos(embudoId: string): Promise<Partial<Record<PasoId, number>>> {
  const { data, error } = await supabase().from("mkt_embudo_objetivos").select("paso,objetivo").eq("embudo_id", embudoId);
  fallo(error);
  return Object.fromEntries((data ?? []).map((r) => [r.paso, Number(r.objetivo)]));
}

/** Objetivo de un paso (null = quitarlo y volver a usar la media). */
export async function guardarObjetivo(empresaId: string, embudoId: string, paso: PasoId, objetivo: number | null) {
  const t = supabase().from("mkt_embudo_objetivos");
  const { error } = objetivo == null
    ? await t.delete().eq("embudo_id", embudoId).eq("paso", paso)
    : await t.upsert({ empresa_id: empresaId, embudo_id: embudoId, paso, objetivo, updated_at: new Date().toISOString() }, { onConflict: "embudo_id,paso" });
  fallo(error);
}
