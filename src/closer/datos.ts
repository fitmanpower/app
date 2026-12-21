// Panel de closers (Prellamadas): llamadas de venta con su estado, resultado, follow-up, cierre y datos del alta.
// Todo vive en la cita de Calendarios (mkt_citas); se guarda con la rpc mkt_closer_guardar, que deja al closer cambiar sus llamadas.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import type { Agenda, Persona } from "@/ventas/logica";
import type { Resumen, Analisis } from "@/crm/grabaciones";

export type Resultado = "sin_cerrar" | "en_fup" | "reserva" | "cerrada" | "no_entra";
export type NotaCloser = { t: string; quien?: string | null; texto: string };
export type LlamadaCloser = {
  id: string; empresa_id: string; agenda_id: string | null; equipo_id: string | null; persona_id: string | null;
  inicio: string; fin: string; estado: string; created_at: string;
  nombre: string | null; email: string | null; telefono: string | null; instagram: string | null; setter: string | null; enlace: string | null;
  meet_url: string | null; atribucion: Record<string, string> | null;
  resultado: Resultado | null; resultado_motivo: string | null; resultado_at: string | null; fup_at: string | null; freno: string | null;
  notas_closer: NotaCloser[]; oferta_id: string | null; pago_metodo: string | null; contratado: number | null; recolectado: number | null;
  comision: number | null; inicio_programa: string | null; coach: string | null; pago_ok: boolean; grupo_wa: boolean; notas_coach: string | null;
};
export type Oferta = { id: string; empresa_id: string; nombre: string; precio: number | null; comision_pct: number; activa: boolean; orden: number };
export type FivoCita = { id: string; cita_id: string; estado: string; resumen: Resumen | null; analisis: Analisis | null; inicio: string | null; duracion_s: number | null };
export type Visibles = { admin: boolean; yo: string[]; ids: string[] };

const CAMPOS = "id,empresa_id,agenda_id,equipo_id,persona_id,inicio,fin,estado,created_at,nombre,email,telefono,instagram,setter,enlace,meet_url,atribucion," +
  "resultado,resultado_motivo,resultado_at,fup_at,freno,notas_closer,oferta_id,pago_metodo,contratado,recolectado,comision,inicio_programa,coach,pago_ok,grupo_wa,notas_coach";

/** Qué closers ve quien ha entrado: los suyos y los de su gente a cargo (admin: todos). */
export async function leerVisibles(eid: string): Promise<Visibles> {
  const { data, error } = await supabase().rpc("mkt_closer_visibles", { eid });
  fallo(error);
  const v = (data ?? {}) as Partial<Visibles>;
  return { admin: !!v.admin, yo: v.yo ?? [], ids: v.ids ?? [] };
}

/** Llamadas de venta (calendarios de tipo «leads») desde una fecha (o todas con historico), con las de follow-up abierto aunque sean antiguas. */
export async function leerLlamadasCloser(eid: string, agendasVenta: string[], desde: string | null): Promise<LlamadaCloser[]> {
  if (!agendasVenta.length) return [];
  const sb = supabase();
  const base = () => sb.from("mkt_citas").select(CAMPOS).eq("empresa_id", eid).in("agenda_id", agendasVenta);
  const [a, b] = await Promise.all([
    (desde ? base().gte("inicio", desde) : base()).order("inicio", { ascending: false }).limit(5000),
    // Follow-ups y reservas siguen vivos aunque la llamada sea antigua.
    desde ? base().lt("inicio", desde).or("resultado.in.(en_fup,reserva),and(resultado.eq.cerrada,pago_ok.eq.false)").limit(2000) : Promise.resolve({ data: [], error: null }),
  ]);
  fallo(a.error); fallo(b.error);
  const m = new Map<string, LlamadaCloser>();
  for (const x of [...(a.data ?? []), ...(b.data ?? [])] as unknown as LlamadaCloser[]) m.set(x.id, { ...x, notas_closer: Array.isArray(x.notas_closer) ? x.notas_closer : [] });
  return [...m.values()];
}

export async function guardarLlamada(id: string, cambios: Record<string, unknown>): Promise<LlamadaCloser> {
  const { data, error } = await supabase().rpc("mkt_closer_guardar", { p_id: id, p: cambios });
  fallo(error);
  const x = data as LlamadaCloser;
  // El color de la llamada en el Google Calendar del closer sigue al estado.
  if ("estado" in cambios) supabase().functions.invoke("mkt-conexiones?accion=cita", { body: { empresa: x.empresa_id, cita: id } }).catch(() => {});
  return { ...x, notas_closer: Array.isArray(x.notas_closer) ? x.notas_closer : [] };
}

export async function leerOfertas(eid: string): Promise<Oferta[]> {
  const { data, error } = await supabase().from("mkt_ofertas").select("*").eq("empresa_id", eid).order("orden").order("nombre");
  fallo(error);
  return (data ?? []) as Oferta[];
}
export async function guardarOferta(o: Partial<Oferta> & { empresa_id: string }) {
  const { error } = o.id ? await supabase().from("mkt_ofertas").update(o).eq("id", o.id) : await supabase().from("mkt_ofertas").insert(o);
  fallo(error);
}
export async function borrarOferta(id: string) {
  const { error } = await supabase().from("mkt_ofertas").delete().eq("id", id);
  fallo(error);
}
/** Responsable de cada persona del equipo (gente a cargo). */
export async function guardarResponsable(equipoId: string, responsable: string | null) {
  const { error } = await supabase().from("mkt_equipo").update({ responsable_id: responsable }).eq("id", equipoId);
  fallo(error);
}

/** Resumen de las grabaciones (nuestro «Fivo») de estas llamadas. */
export async function leerFivo(citas: string[]): Promise<Map<string, FivoCita>> {
  const m = new Map<string, FivoCita>();
  for (let i = 0; i < citas.length; i += 200) {
    const { data, error } = await supabase().from("mkt_grabaciones").select("id,cita_id,estado,resumen,analisis,inicio,duracion_s").in("cita_id", citas.slice(i, i + 200));
    fallo(error);
    for (const g of (data ?? []) as FivoCita[]) if (!m.has(g.cita_id) || g.estado === "lista") m.set(g.cita_id, g);
  }
  return m;
}

/** Inicio de la última edición del webinar (Embudos) que ya ha empezado. */
export async function inicioWebinar(eid: string): Promise<{ desde: string; nombre: string } | null> {
  const { data: emb } = await supabase().from("mkt_embudos").select("id,nombre").eq("empresa_id", eid).ilike("nombre", "%webinar%");
  const ids = (emb ?? []).map((e: { id: string }) => e.id);
  if (!ids.length) return null;
  const hoy = new Date().toISOString().slice(0, 10);
  const { data } = await supabase().from("mkt_embudo_ediciones").select("nombre,inicio").in("embudo_id", ids).lte("inicio", hoy).order("inicio", { ascending: false }).limit(1);
  const e = data?.[0] as { nombre: string; inicio: string } | undefined;
  return e?.inicio ? { desde: e.inicio + "T00:00:00", nombre: e.nombre } : null;
}

export type { Agenda, Persona };
