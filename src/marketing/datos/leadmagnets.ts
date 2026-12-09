// Lead magnets (tabla mkt_lead_magnets): qué recibe quien escribe cada palabra clave.
import { supabase } from "@/lib/supabase";
import type { LeadMagnet } from "../tipos";
import { LM_ESTADOS, https, idLM } from "../logica/contenido";
import { fallo } from "./sesion";

export async function leerLMs(empresaId: string): Promise<LeadMagnet[]> {
  const { data, error } = await supabase().from("mkt_lead_magnets").select("id,cta,estado,nombre,link").eq("empresa_id", empresaId);
  fallo(error);
  return (data ?? []).map((f) => ({ id: String(f.id), cta: f.cta ?? "", estado: f.estado ?? "", nombre: f.nombre ?? "", link: f.link ?? "" }));
}

export async function guardarLM(empresaId: string, actual: LeadMagnet | null, clave: string, cambios: Partial<LeadMagnet>) {
  const d = { cta: clave, estado: "", nombre: "", link: "", ...(actual ?? {}), ...cambios };
  const fila = {
    empresa_id: empresaId, id: idLM(clave), cta: clave,
    estado: (LM_ESTADOS as readonly string[]).includes(d.estado.trim()) ? d.estado.trim() : "",
    nombre: d.nombre.trim(), link: https(d.link), actualizado: new Date().toISOString(),
  };
  const { error } = await supabase().from("mkt_lead_magnets").upsert(fila);
  fallo(error);
}

export function suscribirLMs(empresaId: string, alCambiar: () => void) {
  const sb = supabase();
  const canal = sb.channel(`mkt_lm-${empresaId}-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "mkt_lead_magnets", filter: `empresa_id=eq.${empresaId}` }, () => alCambiar())
    .subscribe();
  return () => { sb.removeChannel(canal); };
}
