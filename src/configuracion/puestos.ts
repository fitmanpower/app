// Puestos de la empresa en la base de datos (mkt_puestos). Qué significa cada permiso: permisos.ts.
import { supabase } from "@/lib/supabase";
import { PUESTOS, type Funcion, type Nivel, type Puesto } from "./permisos";

type FilaPuesto = { id: string; clave: string; nombre: string; nivel: Nivel; apartados: string[]; edita: string[]; funcion: Funcion | null; revisa: boolean; orden: number };
const COLS = "id,clave,nombre,nivel,apartados,edita,funcion,revisa,orden";
const dePuesto = (f: FilaPuesto): Puesto => ({ id: f.id, k: f.clave, t: f.nombre, nivel: f.nivel, apartados: f.apartados ?? [], edita: f.edita ?? [], funcion: f.funcion, revisa: f.revisa, orden: f.orden });
/** Puestos de la empresa (si aún no hay ninguno guardado, los de partida). */
export async function leerPuestos(eid: string): Promise<Puesto[]> {
  const { data, error } = await supabase().from("mkt_puestos").select(COLS).eq("empresa_id", eid).order("orden");
  if (error || !data?.length) return PUESTOS;
  return (data as FilaPuesto[]).map(dePuesto);
}
export async function guardarPuesto(eid: string, p: Puesto): Promise<Puesto> {
  const fila = { empresa_id: eid, clave: p.k, nombre: p.t.trim() || "Puesto", nivel: p.nivel, apartados: p.apartados, edita: p.edita, funcion: p.funcion, revisa: p.revisa, orden: p.orden ?? 0 };
  const { data, error } = p.id
    ? await supabase().from("mkt_puestos").update(fila).eq("id", p.id).select(COLS).single()
    : await supabase().from("mkt_puestos").insert(fila).select(COLS).single();
  if (error) throw new Error(error.message);
  return dePuesto(data as FilaPuesto);
}
export async function borrarPuesto(id: string) {
  const { error } = await supabase().from("mkt_puestos").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
/** Números de WhatsApp de la empresa a los que da acceso un puesto (los demás se le quitan). */
export async function guardarNumerosPuesto(eid: string, puesto: string, numeros: string[]) {
  const { error } = await supabase().rpc("mkt_puesto_numeros", { eid, p_puesto: puesto, p_numeros: numeros });
  if (error) throw new Error(error.message);
}
