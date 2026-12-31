// Panel de closers (Prellamadas): llamadas de venta con su estado, resultado, follow-up, cierre y datos del alta.
// Todo vive en la cita de Calendarios (mkt_citas); se guarda con la rpc mkt_closer_guardar, que deja al closer cambiar sus llamadas.
import type { PagoMedida } from "@/productos/logica";
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import type { Agenda, Persona } from "@/ventas/logica";
import { tipoCita } from "@/ventas/tipos";
import type { Resumen, Analisis } from "@/crm/grabaciones";

/** Estados que cierran la llamada (se eligen en el paso guiado o en el aviso de llamadas sin resultado). */
export type Resultado = "cerrada" | "reserva" | "en_fup" | "no_cerrada" | "no_asiste" | "realizada_no_cualifica" | "pendiente_reagenda" | "devolucion" | "no_cualifica_pre" | "cancelada";
export type NotaCloser = { t: string; quien?: string | null; texto: string };
export type LlamadaCloser = {
  id: string; empresa_id: string; agenda_id: string | null; equipo_id: string | null; persona_id: string | null;
  inicio: string; fin: string; estado: string; created_at: string;
  nombre: string | null; email: string | null; telefono: string | null; instagram: string | null; setter: string | null; enlace: string | null;
  meet_url: string | null; atribucion: Record<string, string> | null;
  resultado: Resultado | null; resultado_motivo: string | null; resultado_at: string | null; fup_at: string | null; freno: string | null;
  notas_closer: NotaCloser[]; oferta_id: string | null; pago_metodo: string | null; contratado: number | null; recolectado: number | null;
  comision: number | null; inicio_programa: string | null; coach: string | null; pago_ok: boolean; grupo_wa: boolean; notas_coach: string | null;
  /** Tipo de lead (lista configurable): para elegir a quién invitar en cada repesca o lanzamiento. */ tipo_lead?: string | null;
  /** Forma de pago elegida (mkt_oferta_formas) y número de cuotas. */ forma_id?: string | null; cuotas?: number | null; /** Pagos acordados solo para esta venta. */ pagos_medida?: PagoMedida[] | null;
  /** Tiempo extra de programa regalado o pactado al cerrar (p. ej. «+2 semanas»). */ tiempo_extra?: string | null;
};
export type Oferta = { id: string; empresa_id: string; nombre: string; precio: number | null; comision_pct: number; activa: boolean; orden: number };
export type FivoCita = { id: string; cita_id: string; estado: string; resumen: Resumen | null; analisis: Analisis | null; inicio: string | null; duracion_s: number | null; es_equipo?: boolean | null; mkt_llamada_tipos?: { clave: string } | null };
export type Visibles = { admin: boolean; yo: string[]; ids: string[] };

const CAMPOS = "id,empresa_id,agenda_id,equipo_id,persona_id,inicio,fin,estado,created_at,nombre,email,telefono,instagram,setter,enlace,meet_url,atribucion," +
  "resultado,resultado_motivo,resultado_at,fup_at,freno,notas_closer,oferta_id,pago_metodo,contratado,recolectado,comision,inicio_programa,coach,pago_ok,grupo_wa,notas_coach";
/** Con el tipo de lead (si la base de datos aún no lo tiene, se lee sin él). */
let conTipo = true, tipoProbado = false, conExtra = true, extraProbado = false, conForma = true, formaProbada = false, conMedida = true, medidaProbada = false;

/** Qué closers ve quien ha entrado: los suyos y los de su gente a cargo (admin: todos). */
export async function leerVisibles(eid: string): Promise<Visibles> {
  const { data, error } = await supabase().rpc("mkt_closer_visibles", { eid });
  fallo(error);
  const v = (data ?? {}) as Partial<Visibles>;
  return { admin: !!v.admin, yo: v.yo ?? [], ids: v.ids ?? [] };
}

/** Llamadas de venta (calendarios de tipo «leads») desde una fecha (o todas con historico), con las de follow-up abierto aunque sean antiguas. */
export async function leerLlamadasCloser(eid: string, agendasVenta: string[], desde: string | null): Promise<LlamadaCloser[]> {
  const sb = supabase();
  // También las sueltas (creadas a mano sin calendario): abajo se quedan solo las de venta, igual que en Calendarios.
  const cuales = agendasVenta.length ? `agenda_id.in.(${agendasVenta.join(",")}),agenda_id.is.null` : "agenda_id.is.null";
  const base = () => sb.from("mkt_citas").select(CAMPOS + (conTipo ? ",tipo_lead" : "") + (conExtra ? ",tiempo_extra" : "") + (conForma ? ",forma_id,cuotas" : "") + (conMedida ? ",pagos_medida" : "")).eq("empresa_id", eid).or(cuales);
  if (!tipoProbado) {
    const { error } = await sb.from("mkt_citas").select("tipo_lead").limit(1);
    conTipo = !error; tipoProbado = !error;
  }
  if (!extraProbado) {
    const { error } = await sb.from("mkt_citas").select("tiempo_extra").limit(1);
    conExtra = !error; extraProbado = !error;
  }
  if (!formaProbada) {
    const { error } = await sb.from("mkt_citas").select("forma_id,cuotas").limit(1);
    conForma = !error; formaProbada = !error;
  }
  if (!medidaProbada) {
    const { error } = await sb.from("mkt_citas").select("pagos_medida").limit(1);
    conMedida = !error; medidaProbada = !error;
  }
  const [a, b] = await Promise.all([
    (desde ? base().gte("inicio", desde) : base()).order("inicio", { ascending: false }).limit(5000),
    // Follow-ups y reservas siguen vivos aunque la llamada sea antigua.
    desde ? base().lt("inicio", desde).or("estado.in.(en_fup,reserva),and(estado.eq.cerrada,pago_ok.eq.false)").limit(2000) : Promise.resolve({ data: [], error: null }),
  ]);
  fallo(a.error); fallo(b.error);
  const m = new Map<string, LlamadaCloser>();
  for (const x of [...(a.data ?? []), ...(b.data ?? [])] as unknown as LlamadaCloser[]) m.set(x.id, { ...x, notas_closer: Array.isArray(x.notas_closer) ? x.notas_closer : [] });
  const sueltas = [...m.values()].filter((x) => !x.agenda_id).map((x) => x.id);
  if (sueltas.length) {
    const tipos = await leerFivo(sueltas).catch(() => new Map<string, FivoCita>());
    for (const id of sueltas) if (tipoCita({ agenda_id: null }, [], tipos.get(id)) !== "leads") m.delete(id);
  }
  return [...m.values()];
}

export async function guardarLlamada(id: string, cambios: Record<string, unknown>): Promise<LlamadaCloser> {
  const { data, error } = await supabase().rpc("mkt_closer_guardar", { p_id: id, p: cambios });
  fallo(error);
  const x = data as LlamadaCloser;
  window.dispatchEvent(new Event("fmp-compras")); // los programas de la ficha se releen
  // El color de la llamada en el Google Calendar del closer sigue al estado.
  if ("estado" in cambios) supabase().functions.invoke("mkt-conexiones?accion=cita", { body: { empresa: x.empresa_id, cita: id } }).catch(() => {});
  return { ...x, notas_closer: Array.isArray(x.notas_closer) ? x.notas_closer : [] };
}

export async function leerOfertas(eid: string): Promise<Oferta[]> {
  const { data, error } = await supabase().from("mkt_ofertas").select("*").eq("empresa_id", eid).order("orden").order("nombre");
  fallo(error);
  return (data ?? []) as Oferta[];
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
    const { data, error } = await supabase().from("mkt_grabaciones").select("id,cita_id,estado,resumen,analisis,inicio,duracion_s,es_equipo,mkt_llamada_tipos(clave)").in("cita_id", citas.slice(i, i + 200));
    fallo(error);
    for (const g of (data ?? []) as unknown as FivoCita[]) if (!m.has(g.cita_id) || g.estado === "lista") m.set(g.cita_id, g);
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

// ── Pedir revisión de una llamada hecha (le llega al head closer; si no hay, al primer administrador) ──
export type Revision = {
  id: string; empresa_id: string; cita_id: string; grabacion_id: string | null; equipo_id: string | null;
  pedido_por: string | null; pedido_nombre: string | null; motivo: string;
  para_user_id: string | null; para_email: string | null; para_nombre: string | null;
  estado: "pendiente" | "respondida"; respuesta: string | null; respuesta_pantalla_id: string | null; respuesta_feedback_id?: string | null;
  respondido_por: string | null; respondido_at: string | null; visto_at: string | null; created_at: string;
};
/** Revisiones de estas llamadas (la más reciente primero). */
export async function leerRevisiones(citaIds: string[]): Promise<Revision[]> {
  if (!citaIds.length) return [];
  const out: Revision[] = [];
  for (let i = 0; i < citaIds.length; i += 200) {
    const { data, error } = await supabase().from("mkt_revisiones").select("*").in("cita_id", citaIds.slice(i, i + 200)).order("created_at", { ascending: false });
    fallo(error);
    out.push(...((data ?? []) as Revision[]));
  }
  return out;
}
export async function pedirRevision(citaId: string, motivo: string): Promise<Revision> {
  const { data, error } = await supabase().rpc("mkt_pedir_revision", { p_cita: citaId, p_motivo: motivo });
  fallo(error);
  return data as Revision;
}
export async function responderRevision(id: string, respuesta: string): Promise<Revision> {
  const { data, error } = await supabase().rpc("mkt_responder_revision", { p_id: id, p_respuesta: respuesta });
  fallo(error);
  return data as Revision;
}
export async function revisionVista(id: string) { await supabase().rpc("mkt_revision_vista", { p_id: id }); }
/** Para el menú: revisiones que me toca hacer y respuestas a las mías sin ver. */
export async function avisoRevisiones(eid: string): Promise<{ por_revisar: number; respuestas: number }> {
  const { data } = await supabase().rpc("mkt_revisiones_aviso", { eid });
  const d = (data ?? {}) as { por_revisar?: number; respuestas?: number };
  return { por_revisar: Number(d.por_revisar ?? 0), respuestas: Number(d.respuestas ?? 0) };
}

// ── Repesca: volver a escribir a quien no cerró (p. ej. para invitarle a un lanzamiento según su tipo de lead) ──
/** lanzamientos: a qué lanzamiento o repesca va cada tipo de lead (p. ej. «No se ve para comprometerse» → «Programa corto»). */
export type RepescaCfg = { motivos: string[]; tipos: string[]; lanzamientos: Record<string, string> };
export type Repesca = {
  id: string; empresa_id: string; nombre: string; objetivo: string | null; mensaje: string | null;
  estados: string[]; motivos: string[]; tipos: string[]; meses_min: number; activa: boolean; created_at: string;
  embudo_id?: string | null; edicion_id?: string | null; paso_id?: string | null;
  metricas?: { total: number; escritos: number; responden: number; se_unen: number; compran?: number } | null;
};
export type MarcaRepesca = { repesca_id: string; cita_id: string; estado: "escrito" | "respondio" | "interesada" | "no_interesada" | "se_une" | "compra" | "descartada"; nota: string | null; por_nombre: string | null; at: string };

/** Motivos de no cierre y tipos de lead de la empresa (vacíos si aún no se han configurado). */
export async function leerRepescaCfg(eid: string): Promise<RepescaCfg> {
  const { data, error } = await supabase().from("mkt_empresas").select("repesca_cfg").eq("id", eid).maybeSingle();
  const c = (error ? null : (data as { repesca_cfg?: Partial<RepescaCfg> } | null)?.repesca_cfg) ?? {};
  return { motivos: Array.isArray(c.motivos) ? c.motivos : [], tipos: Array.isArray(c.tipos) ? c.tipos : [],
    lanzamientos: c.lanzamientos && typeof c.lanzamientos === "object" ? c.lanzamientos : {} };
}
export async function guardarRepescaCfg(eid: string, cfg: RepescaCfg) {
  const { error } = await supabase().rpc("mkt_repesca_cfg_guardar", { eid, cfg });
  fallo(error);
}
export async function leerRepescas(eid: string): Promise<Repesca[]> {
  const { data, error } = await supabase().from("mkt_repescas").select("*").eq("empresa_id", eid).order("created_at", { ascending: false });
  if (error) return [];
  return (data ?? []) as Repesca[];
}
export async function guardarRepesca(r: Partial<Repesca> & { empresa_id: string }): Promise<Repesca> {
  const q = r.id ? supabase().from("mkt_repescas").update(r).eq("id", r.id) : supabase().from("mkt_repescas").insert(r);
  const { data, error } = await q.select("*").single();
  fallo(error);
  return data as Repesca;
}
export async function borrarRepesca(id: string) {
  const { error } = await supabase().from("mkt_repescas").delete().eq("id", id);
  fallo(error);
}
export async function leerMarcas(repesca: string): Promise<MarcaRepesca[]> {
  const { data, error } = await supabase().from("mkt_repesca_marcas").select("*").eq("repesca_id", repesca);
  fallo(error);
  return (data ?? []) as MarcaRepesca[];
}
export async function marcarRepesca(repesca: string, cita: string, estado: MarcaRepesca["estado"] | "", nota?: string) {
  const { error } = await supabase().rpc("mkt_repesca_marcar", { p_repesca: repesca, p_cita: cita, p_estado: estado, p_nota: nota ?? null });
  fallo(error);
}
/** Primer mensaje nuestro a cada persona desde que se creó la repesca y su primera respuesta después. */
export async function leerMensajesRepesca(repesca: string, personas: string[]): Promise<Map<string, { escrito_at: string; respuesta_at: string | null }>> {
  const m = new Map<string, { escrito_at: string; respuesta_at: string | null }>();
  for (let i = 0; i < personas.length; i += 300) {
    const { data, error } = await supabase().rpc("mkt_repesca_mensajes", { p_repesca: repesca, p_personas: personas.slice(i, i + 300) });
    if (error) return m; // Aún sin la función: se usa el último mensaje de la conversación.
    for (const x of (data ?? []) as { persona_id: string; escrito_at: string; respuesta_at: string | null }[]) m.set(x.persona_id, x);
  }
  return m;
}

/** Embudos con sus ediciones, para asociar una repesca a un lanzamiento (embudo + fecha). */
export type EmbudoRep = { id: string; nombre: string; flujo: import("@/marketing/embudos/flujo").Flujo | null; ediciones: { id: string; nombre: string; fecha_clave: string | null }[] };
export async function leerEmbudosRepesca(eid: string): Promise<EmbudoRep[]> {
  const sb = supabase();
  const [{ data: es, error }, { data: ds }] = await Promise.all([
    sb.from("mkt_embudos").select("id,nombre,cfg,archivado").eq("empresa_id", eid).order("orden").order("created_at"),
    sb.from("mkt_embudo_ediciones").select("id,embudo_id,nombre,fecha_clave").eq("empresa_id", eid).order("fecha_clave", { ascending: false, nullsFirst: true }),
  ]);
  if (error) return [];
  return ((es ?? []) as { id: string; nombre: string; cfg: { flujo?: EmbudoRep["flujo"] } | null; archivado?: boolean | null }[])
    .filter((e) => !e.archivado)
    .map((e) => ({ id: e.id, nombre: e.nombre, flujo: e.cfg?.flujo ?? null,
      ediciones: ((ds ?? []) as { id: string; embudo_id: string; nombre: string; fecha_clave: string | null }[]).filter((d) => d.embudo_id === e.id) }));
}
export async function crearEdicionRepesca(eid: string, embudo: string, nombre: string, fecha: string) {
  const { data, error } = await supabase().from("mkt_embudo_ediciones").insert({ empresa_id: eid, embudo_id: embudo, nombre, fecha_clave: fecha || null }).select("id,nombre,fecha_clave").single();
  fallo(error);
  return data as { id: string; nombre: string; fecha_clave: string | null };
}
/** Guarda las métricas de la repesca y las suma en la edición del embudo (en las métricas de su pieza). */
export async function guardarMetricasRepesca(repesca: string, m: { total: number; escritos: number; responden: number; se_unen: number; compran: number }, claves: Record<string, string>) {
  const { error } = await supabase().rpc("mkt_repesca_metricas_guardar", { p_repesca: repesca, p_metricas: m, p_claves: claves });
  if (error && !/function|schema cache/i.test(error.message)) throw new Error(error.message);
}

/** Quién está en la comunidad de WhatsApp de la edición de la repesca (por persona o por los 9 últimos dígitos del teléfono). */
export type Unido = { entra_at: string | null; ya_estaba: boolean; sigue: boolean };
export type Unidos = { comunidad: boolean; porPersona: Map<string, Unido>; porTel: Map<string, Unido> };
export async function leerUnidosRepesca(r: { id: string; edicion_id?: string | null }, personas: string[], tels: string[]): Promise<Unidos> {
  const out: Unidos = { comunidad: false, porPersona: new Map(), porTel: new Map() };
  if (!r.edicion_id) return out;
  const { data: cs } = await supabase().from("mkt_com_campanas").select("id").eq("edicion_id", r.edicion_id).limit(1);
  out.comunidad = !!cs?.length;
  if (!out.comunidad || (!personas.length && !tels.length)) return out;
  const { data, error } = await supabase().rpc("mkt_repesca_unidos", { p_repesca: r.id, p_personas: personas, p_tels: tels });
  if (error) return out; // aún sin la función
  for (const x of (data ?? []) as ({ persona_id: string | null; tel9: string | null } & Unido)[]) {
    const u = { entra_at: x.entra_at, ya_estaba: x.ya_estaba, sigue: x.sigue };
    if (x.persona_id) out.porPersona.set(x.persona_id, u);
    if (x.tel9) out.porTel.set(x.tel9, u);
  }
  return out;
}
