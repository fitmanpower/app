// Datos de Configuración → Orígenes de Instagram: ajustes (mkt_empresas.perfil_cfg.origenes), cifras por origen,
// ejemplos de conversaciones y recarga para reclasificar con las reglas nuevas.
import { supabase } from "@/lib/supabase";
import { usarOrigenes, type OrigenesCfg } from "../logica/origenes";
import { fallo } from "./sesion";

let cache: { eid: string; p: Promise<OrigenesCfg> } | null = null;

/** Ajustes de orígenes de la empresa (se leen una vez y se reutilizan). */
export function leerOrigenes(empresaId: string, fresco = false): Promise<OrigenesCfg> {
  if (!fresco && cache?.eid === empresaId) return cache.p;
  const p = Promise.resolve(supabase().from("mkt_empresas").select("perfil_cfg").eq("id", empresaId).maybeSingle())
    .then(({ data, error }) => { fallo(error); const c = ((data?.perfil_cfg ?? {}) as { origenes?: OrigenesCfg }).origenes ?? {}; usarOrigenes(c); return c; });
  cache = { eid: empresaId, p };
  p.catch(() => { if (cache?.p === p) cache = null; });
  return p;
}

export async function guardarOrigenes(empresaId: string, cfg: OrigenesCfg) {
  const { error } = await supabase().rpc("mkt_guardar_origenes", { eid: empresaId, cfg });
  fallo(error);
  cache = { eid: empresaId, p: Promise.resolve(cfg) };
  usarOrigenes(cfg);
}

export type ResumenOrigen = { fuente: string; contactos: number; conversaciones: number; propuestas: number; agendas: number; ventas: number };
export async function resumenOrigenes(empresaId: string, desde: Date): Promise<ResumenOrigen[]> {
  const { data, error } = await supabase().rpc("mkt_origenes_resumen", { eid: empresaId, desde: desde.toISOString() });
  fallo(error);
  return ((data ?? []) as ResumenOrigen[]).map((r) => ({ ...r, contactos: +r.contactos, conversaciones: +r.conversaciones, propuestas: +r.propuestas, agendas: +r.agendas, ventas: +r.ventas }));
}

export type ResumenNivel = { captacion: string | null; subsistema: string | null; contactos: number; conversaciones: number; propuestas: number; enlaces: number; agendas: number; ventas: number };
/** Cifras por sistema de captación y subsistema (niveles 1 y 2). */
export async function resumenNiveles(empresaId: string, desde: Date): Promise<ResumenNivel[]> {
  const { data, error } = await supabase().rpc("mkt_origenes_resumen2", { eid: empresaId, desde: desde.toISOString() });
  fallo(error);
  return ((data ?? []) as ResumenNivel[]).map((r) => ({ ...r, contactos: +r.contactos, conversaciones: +r.conversaciones, propuestas: +r.propuestas, enlaces: +r.enlaces, agendas: +r.agendas, ventas: +r.ventas }));
}

export type EjemploOrigen = { conv_id: string; usuario: string | null; subtipo: string; motivo: string | null; primer_at: string; respuesta_at: string | null };
/** Últimas conversaciones de un origen, para comprobar que se clasifican bien. */
export async function ejemplosOrigen(empresaId: string, fuente: string, n = 12, col: "fuente" | "subsistema" | "captacion" = "fuente"): Promise<EjemploOrigen[]> {
  const { data, error } = await supabase().from("mkt_leads").select("conv_id,usuario,subtipo,motivo,primer_at,respuesta_at")
    .eq("empresa_id", empresaId).is("excluido", null).eq(col, fuente).order("primer_at", { ascending: false }).limit(n);
  fallo(error);
  return (data ?? []) as EjemploOrigen[];
}

/** Vuelve a clasificar las conversaciones de los últimos días. Si ya hay una recarga, devuelve desde cuándo. */
export async function reclasificar(empresaId: string, dias: number): Promise<string | null> {
  const { data, error } = await supabase().rpc("mkt_reclasificar_origenes", { eid: empresaId, dias });
  fallo(error);
  return (data as string | null) ?? null;
}
export async function estadoRecarga(empresaId: string): Promise<{ hist_desde: string | null; ultima_sync: string | null } | null> {
  const { data, error } = await supabase().rpc("mkt_reclasificar_estado", { eid: empresaId });
  fallo(error);
  return ((data ?? []) as { hist_desde: string | null; ultima_sync: string | null }[])[0] ?? null;
}
