// Quién ha contestado la evaluación inicial y qué onboardings la llevan. Cada uno ve solo lo que su puesto ya puede ver (RLS); aquí no se leen las respuestas.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { leerOnboardings, leerPlantillas } from "@/productos/onboarding/datos";

export type EvaluacionHecha = { nombre: string; at: string; href: string; /** En su ficha; si no, en su onboarding. */ ficha: boolean };
const fichas = (eid: string) => supabase().from("mkt_cl_clientes").select("id,nombre,at:extra->nutri->eval->>at").eq("empresa_id", eid).not("extra->nutri->eval->>at", "is", null);

export async function leerEvaluaciones(eid: string): Promise<{ hechas: EvaluacionHecha[]; usos: { id: string; nombre: string; activo: boolean }[] }> {
  const [f, os, ps] = await Promise.all([fichas(eid), leerOnboardings(eid), leerPlantillas(eid)]); fallo(f.error);
  const suyas = (f.data ?? []) as unknown as { id: string; nombre: string; at: string }[];
  // Quien la contestó desde un enlace sin tener aún ficha se lee en su onboarding.
  const pend = os.filter((o) => o.estado !== "anulado").flatMap((o) => { const p = o.contenido.pasos.find((x) => x.tipo === "evaluacion" && o.pasos[x.id]?.por === "cliente"); return p ? [{ o, at: o.pasos[p.id]!.at }] : []; });
  const personas = [...new Set(pend.map((x) => x.o.persona_id).filter((x): x is string => !!x))], conFicha = new Set<string>();
  if (personas.length) { const { data, error } = await supabase().from("mkt_personas").select("id,cliente_id").in("id", personas.slice(0, 300)); fallo(error); for (const p of data ?? []) if (suyas.some((x) => x.id === p.cliente_id)) conFicha.add(p.id); }
  return {
    hechas: [...suyas.map((x) => ({ nombre: x.nombre, at: x.at, href: `/clientes/ficha/${x.id}/nutricion`, ficha: true })),
      ...pend.filter((x) => !x.o.persona_id || !conFicha.has(x.o.persona_id)).map((x) => ({ nombre: x.o.cliente_nombre, at: x.at, href: `/productos/onboarding/clientes?ver=${x.o.id}`, ficha: false }))].sort((x, y) => (x.at < y.at ? 1 : -1)),
    usos: ps.filter((p) => p.contenido.pasos.some((x) => x.tipo === "evaluacion")).map((p) => ({ id: p.id, nombre: p.nombre, activo: p.activa })),
  };
}
/** Cuántas hay en las fichas, para la tarjeta de Formularios. */
export async function contarEvaluaciones(eid: string): Promise<number> { return (await leerEvaluaciones(eid)).hechas.length; }
