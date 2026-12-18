// Sistemas del negocio: SOPs, playbooks y scorecards (tabla mkt_sistemas) y evaluaciones humanas con una scorecard (mkt_sis_evaluaciones).
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";

export type TipoSistema = "sop" | "playbook" | "scorecard";
export const TIPOS_SISTEMA: Record<TipoSistema, { t: string; plural: string; ico: string; d: string }> = {
  sop: { t: "SOP", plural: "SOPs", ico: "📋", d: "Procedimiento paso a paso: cómo se hace una tarea, siempre igual." },
  playbook: { t: "Playbook", plural: "Playbooks", ico: "📘", d: "Guía de un puesto o situación: guiones, objeciones, ejemplos y criterios." },
  scorecard: { t: "Scorecard", plural: "Scorecards", ico: "🎯", d: "Criterios con puntos para evaluar candidatos, llamadas o trabajadores (IA + persona)." },
};

export type CriterioSc = { id: string; nombre: string; max: number; que?: string };
export type DatosScorecard = { instrucciones?: string; criterios: CriterioSc[] };
export type UsoScorecard = "contratacion" | "llamadas" | "trabajadores";
export const USOS: Record<UsoScorecard, string> = { contratacion: "Contratación (formularios)", llamadas: "Llamadas grabadas", trabajadores: "Evaluar trabajadores" };

export type Sistema = {
  id: string; empresa_id: string; tipo: TipoSistema; titulo: string; area: string | null; descripcion: string | null; contenido: string | null;
  scorecard: DatosScorecard; usos: UsoScorecard[]; puestos: string[]; archivado: boolean; orden: number; created_at: string; updated_at: string;
};

const arreglar = (s: Sistema): Sistema => ({ ...s, scorecard: { instrucciones: s.scorecard?.instrucciones ?? "", criterios: Array.isArray(s.scorecard?.criterios) ? s.scorecard.criterios : [] }, usos: s.usos ?? [], puestos: s.puestos ?? [] });

export async function leerSistemas(eid: string, tipo?: TipoSistema): Promise<Sistema[]> {
  let q = supabase().from("mkt_sistemas").select("*").eq("empresa_id", eid);
  if (tipo) q = q.eq("tipo", tipo);
  const { data, error } = await q.order("orden").order("titulo");
  fallo(error);
  return ((data ?? []) as Sistema[]).map(arreglar);
}
export async function leerSistema(id: string): Promise<Sistema | null> {
  const { data, error } = await supabase().from("mkt_sistemas").select("*").eq("id", id).maybeSingle();
  fallo(error);
  return data ? arreglar(data as Sistema) : null;
}
export async function guardarSistema(s: Partial<Sistema> & { empresa_id: string }): Promise<Sistema> {
  const { id, created_at: _c, ...resto } = s;
  const fila = { ...resto, updated_at: new Date().toISOString() };
  const { data, error } = id
    ? await supabase().from("mkt_sistemas").update(fila).eq("id", id).select("*").single()
    : await supabase().from("mkt_sistemas").insert(fila).select("*").single();
  fallo(error);
  return arreglar(data as Sistema);
}
export async function borrarSistema(id: string) {
  const { error } = await supabase().from("mkt_sistemas").delete().eq("id", id);
  fallo(error);
}

/** Dónde se usa una scorecard: formularios (por su borrador o publicado) y tipos de llamada. */
export async function usosDeScorecard(eid: string, id: string): Promise<{ formularios: { id: string; nombre: string }[]; tipos: { id: string; nombre: string }[] }> {
  const sb = supabase();
  const [{ data: fs }, { data: ts }] = await Promise.all([
    sb.from("mkt_frm_formularios").select("id,nombre,borrador,publicado").eq("empresa_id", eid),
    sb.from("mkt_llamada_tipos").select("id,nombre").eq("empresa_id", eid).eq("scorecard_id", id),
  ]);
  const usa = (c: unknown) => (c as { scorecard?: { sistemaId?: string } } | null)?.scorecard?.sistemaId === id;
  return {
    formularios: ((fs ?? []) as { id: string; nombre: string; borrador: unknown; publicado: unknown }[]).filter((f) => usa(f.borrador) || usa(f.publicado)).map((f) => ({ id: f.id, nombre: f.nombre })),
    tipos: (ts ?? []) as { id: string; nombre: string }[],
  };
}

// ─────────────────────────────── evaluación humana

export type OrigenEval = "formulario" | "llamada" | "trabajador";
export type NotaCriterio = { puntos: number | null; nota?: string };
export type EvalHumana = {
  id?: string; empresa_id: string; scorecard_id: string | null; origen: OrigenEval; ref_id: string; periodo: string;
  criterios: Record<string, NotaCriterio>; nota: string | null; total: number | null; max: number | null;
  evaluador: string | null; updated_at?: string;
};

export async function leerEvaluacion(origen: OrigenEval, ref: string, periodo = ""): Promise<EvalHumana | null> {
  const { data, error } = await supabase().from("mkt_sis_evaluaciones").select("*").eq("origen", origen).eq("ref_id", ref).eq("periodo", periodo).maybeSingle();
  fallo(error);
  return (data as EvalHumana) ?? null;
}
/** Evaluaciones humanas de varias cosas a la vez (para las listas): ref_id → evaluación. */
export async function leerEvaluaciones(origen: OrigenEval, refs: string[]): Promise<Record<string, EvalHumana>> {
  if (!refs.length) return {};
  const out: Record<string, EvalHumana> = {};
  for (let i = 0; i < refs.length; i += 150) {
    const { data, error } = await supabase().from("mkt_sis_evaluaciones").select("*").eq("origen", origen).in("ref_id", refs.slice(i, i + 150));
    fallo(error);
    for (const e of (data ?? []) as EvalHumana[]) if (!e.periodo) out[e.ref_id] = e;
  }
  return out;
}
export async function leerEvaluacionesTrabajadores(eid: string, scorecard: string): Promise<EvalHumana[]> {
  const { data, error } = await supabase().from("mkt_sis_evaluaciones").select("*").eq("empresa_id", eid).eq("origen", "trabajador").eq("scorecard_id", scorecard).order("updated_at", { ascending: false });
  fallo(error);
  return (data ?? []) as EvalHumana[];
}
export async function guardarEvaluacion(e: EvalHumana): Promise<EvalHumana> {
  const { id: _i, updated_at: _u, ...fila } = e;
  const { data, error } = await supabase().from("mkt_sis_evaluaciones")
    .upsert({ ...fila, updated_at: new Date().toISOString() }, { onConflict: "origen,ref_id,periodo" }).select("*").single();
  fallo(error);
  return data as EvalHumana;
}
export async function borrarEvaluacion(id: string) {
  const { error } = await supabase().from("mkt_sis_evaluaciones").delete().eq("id", id);
  fallo(error);
}

/** Total y máximo de una evaluación humana (solo cuenta los criterios puntuados; el máximo es el de todos). */
export function totalHumano(criterios: CriterioSc[], notas: Record<string, NotaCriterio>) {
  let total = 0, puntuados = 0;
  for (const k of criterios) { const p = notas[k.id]?.puntos; if (typeof p === "number" && Number.isFinite(p)) { total += p; puntuados++; } }
  return { total: Math.round(total * 10) / 10, max: criterios.reduce((s, k) => s + k.max, 0), puntuados };
}

export const nuevoIdCriterio = () => "k_" + Math.random().toString(36).slice(2, 8);
