// Configuración de la empresa: pasos del proceso, listas editables y plantilla semanal.
import { supabase } from "@/lib/supabase";
import type { Estado, Listas } from "../tipos";
import type { Plan } from "../logica/contenido";
import { fallo } from "./sesion";

/** renombres: { "nombre viejo": "nombre nuevo" } para mover las piezas al paso renombrado. */
export async function guardarEstados(empresaId: string, nuevos: Estado[], renombres: Record<string, string>) {
  const { error } = await supabase().rpc("mkt_guardar_estados", { eid: empresaId, nuevos, renombres });
  fallo(error);
}

/** renombres: { ideas: {viejo: nuevo}, estilos: {...}, ctas: {...} } para cambiar las piezas. */
export async function guardarListas(empresaId: string, nuevas: Listas, renombres: Record<string, Record<string, string>>) {
  const { error } = await supabase().rpc("mkt_guardar_listas", { eid: empresaId, nuevas, renombres });
  fallo(error);
}

export async function guardarPlan(empresaId: string, plan: Plan) {
  const { error } = await supabase().rpc("mkt_guardar_plan", { eid: empresaId, plan });
  fallo(error);
}
