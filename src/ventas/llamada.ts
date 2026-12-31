// Una llamada con todo: lo de Calendarios y lo del closer (las dos cosas son la misma fila de mkt_citas).
import { supabase } from "@/lib/supabase";
import type { LlamadaCloser } from "@/closer/datos";
import type { Cita } from "./logica";

export type Llamada = Cita & LlamadaCloser;

export async function leerLlamada(id: string): Promise<Llamada> {
  const { data, error } = await supabase().from("mkt_citas").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  const x = data as Llamada;
  return { ...x, notas_closer: Array.isArray(x.notas_closer) ? x.notas_closer : [], respuestas: Array.isArray(x.respuestas) ? x.respuestas : [], motivos: x.motivos ?? [] };
}
