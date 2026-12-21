// Apartado Anuncios: lectura (tablas mkt_anuncios*, funciones SQL) y acciones en Meta (función mkt-anuncios).
import { supabase } from "@/lib/supabase";
import { fallo } from "../datos/sesion";
import type { Anuncio, Meta, Resultado } from "./logica";

export async function leerAnuncios(eid: string): Promise<Anuncio[]> {
  const out: Anuncio[] = [];
  for (let i = 0; i < 20; i++) {
    const { data, error } = await supabase().from("mkt_anuncios").select("*").eq("empresa_id", eid).order("ad_id").range(i * 1000, i * 1000 + 999);
    fallo(error);
    out.push(...((data ?? []) as Anuncio[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

const n = (v: unknown) => Number(v) || 0;
export async function leerMeta(eid: string, desde: string, hasta: string): Promise<Map<string, Meta>> {
  const { data, error } = await supabase().rpc("mkt_anuncios_meta", { eid, desde, hasta });
  fallo(error);
  return new Map((data ?? []).map((r: Record<string, unknown>) => [String(r.ad_id), {
    gasto: n(r.gasto), impresiones: n(r.impresiones), alcance: n(r.alcance), clics: n(r.clics), visitas_landing: n(r.visitas_landing),
    registros_meta: n(r.registros_meta), seguidores: n(r.seguidores), conversaciones: n(r.conversaciones), dias: n(r.dias),
  }]));
}
/** Registros, agendas, llamadas, ventas e importe de cada creatividad (por su nombre). */
export async function leerResultados(eid: string, desde: string, hasta: string): Promise<Map<string, Resultado>> {
  const { data, error } = await supabase().rpc("mkt_anuncios_resultados", { eid, desde, hasta });
  fallo(error);
  return new Map((data ?? []).map((r: Record<string, unknown>) => [String(r.clave), {
    leads: n(r.leads), agendas: n(r.agendas), realizadas: n(r.realizadas), ventas: n(r.ventas), importe: n(r.importe),
  }]));
}
export type PersonaAnuncio = { id: string; nombre: string | null; etapa: string | null; primer_at: string | null; llamada_at: string | null; venta_at: string | null; importe: number | null };
export async function personasDe(eid: string, nombre: string): Promise<PersonaAnuncio[]> {
  const { data, error } = await supabase().rpc("mkt_anuncio_personas", { eid, nombre });
  fallo(error);
  return (data ?? []) as PersonaAnuncio[];
}

/** Cambia a mano el embudo, el destino (Instagram), el ángulo o la nota de unos anuncios. */
export async function guardarAnuncios(eid: string, ids: string[], c: Partial<Pick<Anuncio, "embudo_id" | "destino" | "angulo" | "nota">>) {
  const { error } = await supabase().from("mkt_anuncios").update(c).eq("empresa_id", eid).in("ad_id", ids);
  fallo(error);
}

/** Pide a Meta los anuncios y las cifras de los últimos días (o de N días). */
export async function actualizar(eid: string, dias?: number) {
  const { error } = await supabase().rpc("mkt_anuncios_lanzar", { eid, dias: dias ?? null });
  fallo(error);
}

/** Acciones en Meta: encender/apagar, presupuesto, duplicar, renombrar. */
export async function accionMeta(a: "estado" | "presupuesto" | "duplicar" | "renombrar", body: Record<string, unknown>) {
  const { data, error } = await supabase().functions.invoke(`mkt-anuncios?accion=${a}`, { body });
  if (error) {
    let m = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) m = j.error; } catch { /* sin cuerpo */ }
    throw new Error(m);
  }
  if (data?.error) throw new Error(data.error);
  return data as { ok: true; copia?: string };
}
