// Lectura y guardado del CRM (Supabase, protegido por RLS).
import type { Funcion } from "@/configuracion/numeros-wa";
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import type { Cita } from "@/ventas/logica";
import type { ConvCrm, LeadMagnetHecho, LlamadaCrm, Mensaje, PersonaCrm, Via } from "./tipos";

export const POR_PAGINA = 50;
const limpio = (q: string) => q.replace(/[%,()*]/g, " ").trim();

export type FiltroPersonas = { q?: string; etapas?: string[]; canal?: string; captacion?: string; subsistema?: string; closer?: string; coach?: string; etiqueta?: string; /** Página de lead magnet que ha hecho. */ leadMagnet?: string; soloClientes?: boolean; orden?: "ultimo" | "primer" | "venta"; pagina?: number };
export async function leerPersonas(eid: string, f: FiltroPersonas): Promise<{ filas: PersonaCrm[]; total: number }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- la unión opcional cambia el tipo de la consulta
  let q: any = supabase().from("mkt_personas").select(f.leadMagnet ? "*, mkt_lm_visitas!inner(id)" : "*", { count: "estimated" }).eq("empresa_id", eid);
  if (f.leadMagnet) q = q.eq("mkt_lm_visitas.pagina_id", f.leadMagnet).not("mkt_lm_visitas.lead_at", "is", null);
  if (f.etiqueta) q = q.contains("etiquetas", [f.etiqueta]);
  const t = limpio(f.q ?? "");
  if (t) q = q.or(`nombre.ilike.%${t}%,instagram.ilike.%${t}%,email.ilike.%${t}%,telefono.ilike.%${t}%`);
  if (f.etapas?.length) q = q.in("etapa", f.etapas);
  if (f.soloClientes) q = q.eq("etapa", "cliente");
  if (f.canal) q = q.eq("canal", f.canal);
  if (f.captacion) q = q.eq("captacion", f.captacion);
  if (f.subsistema) q = q.eq("subsistema", f.subsistema);
  if (f.closer) q = q.eq("closer", f.closer);
  if (f.coach) q = q.eq("coach", f.coach);
  const col = f.orden === "primer" ? "primer_at" : f.orden === "venta" ? "venta_at" : "ultimo_at";
  const p = f.pagina ?? 0;
  const { data, error, count } = await q.order(col, { ascending: false, nullsFirst: false }).range(p * POR_PAGINA, p * POR_PAGINA + POR_PAGINA - 1);
  fallo(error);
  return { filas: (data ?? []) as PersonaCrm[], total: count ?? 0 };
}

/** Lead magnets de la empresa, para el filtro. Vacío si aún no existen. */
export async function leerLeadMagnets(eid: string): Promise<{ id: string; nombre: string; slug: string }[]> {
  const { data } = await supabase().from("mkt_lm_paginas").select("id,nombre,slug").eq("empresa_id", eid).order("nombre");
  return data ?? [];
}

export type FiltroSetting = { q?: string; paso?: string; fuente?: string; desde?: string; pagina?: number };
/** Conversaciones de Instagram con cada paso del setting (una fila por conversación). */
export async function leerSetting(eid: string, f: FiltroSetting): Promise<{ filas: ConvCrm[]; total: number }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- encadenar muchos filtros desborda los tipos de supabase-js
  let q: any = supabase().from("mkt_leads").select("*, mkt_personas(id,nombre,instagram,etapa,closer)", { count: "estimated" })
    .eq("empresa_id", eid).is("excluido", null).not("persona_id", "is", null);
  const t = limpio(f.q ?? "");
  if (t) q = q.ilike("usuario", `%${t}%`);
  if (f.fuente) q = q.eq("fuente", f.fuente);
  if (f.desde) q = q.gte("primer_at", f.desde);
  if (f.paso === "respuesta") q = q.not("respuesta_at", "is", null).is("propuesta_at", null);
  if (f.paso === "propuesta") q = q.not("propuesta_at", "is", null).is("enlace_at", null);
  if (f.paso === "enlace") q = q.not("enlace_at", "is", null).is("agenda_at", null).is("agenda_aviso_at", null);
  if (f.paso === "agenda") q = q.or("agenda_at.not.is.null,agenda_aviso_at.not.is.null");
  if (f.paso === "sin_respuesta") q = q.is("respuesta_at", null);
  const p = f.pagina ?? 0;
  const { data, error, count } = await q.order("ultimo_at", { ascending: false, nullsFirst: false }).range(p * POR_PAGINA, p * POR_PAGINA + POR_PAGINA - 1);
  fallo(error);
  return { filas: (data ?? []) as ConvCrm[], total: count ?? 0 };
}

export type FiltroLlamadas = { q?: string; closer?: string; estado?: string; periodo?: "proximas" | "30" | "90" | "todas"; pagina?: number };
export async function leerLlamadas(eid: string, f: FiltroLlamadas): Promise<{ filas: LlamadaCrm[]; total: number }> {
  let q = supabase().from("mkt_crm_llamadas").select("*", { count: "exact" }).eq("empresa_id", eid);
  const t = limpio(f.q ?? "");
  if (t) q = q.or(`nombre.ilike.%${t}%,instagram.ilike.%${t}%,email.ilike.%${t}%,telefono.ilike.%${t}%`);
  if (f.closer) q = q.eq("closer", f.closer);
  if (f.estado) q = q.eq("estado", f.estado);
  const ahora = new Date();
  if (f.periodo === "proximas") q = q.gte("llamada_at", new Date(ahora.getTime() - 3 * 3600e3).toISOString());
  else if (f.periodo === "30" || f.periodo === "90") q = q.gte("llamada_at", new Date(ahora.getTime() - Number(f.periodo) * 864e5).toISOString());
  const p = f.pagina ?? 0;
  const { data, error, count } = await q.order("llamada_at", { ascending: f.periodo === "proximas", nullsFirst: false }).range(p * POR_PAGINA, p * POR_PAGINA + POR_PAGINA - 1);
  fallo(error);
  return { filas: (data ?? []) as LlamadaCrm[], total: count ?? 0 };
}
/** Closers, coaches y estados que aparecen en el histórico (para los filtros). */
export async function leerValores(eid: string): Promise<{ closers: string[]; coaches: string[]; estados: string[] }> {
  const { data, error } = await supabase().from("mkt_crm_llamadas").select("closer,coach,estado").eq("empresa_id", eid).limit(5000);
  fallo(error);
  const u = (k: "closer" | "coach" | "estado") => [...new Set((data ?? []).map((x) => (x[k] as string | null)?.trim()).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "es"));
  return { closers: u("closer"), coaches: u("coach"), estados: u("estado") };
}

export async function leerPersona(id: string): Promise<PersonaCrm | null> {
  const { data, error } = await supabase().from("mkt_personas").select("*").eq("id", id).maybeSingle();
  fallo(error);
  return data as PersonaCrm | null;
}
export async function guardarPersona(id: string, cambios: Partial<Pick<PersonaCrm, "notas" | "cliente_id" | "etiquetas" | "nombre" | "email" | "telefono">>) {
  const { error } = await supabase().from("mkt_personas").update({ ...cambios, updated_at: new Date().toISOString() }).eq("id", id);
  fallo(error);
}

/** El setter marca a mano por dónde entró (manda sobre lo detectado; '' lo quita). Devuelve el origen que queda. */
export async function marcarOrigen(eid: string, pid: string, fuente: string): Promise<string | null> {
  const { data, error } = await supabase().rpc("mkt_persona_origen", { eid, pid, f: fuente || null });
  fallo(error);
  return (data as string | null) ?? null;
}

/** Fecha de seguimiento (follow-up) de una persona o grupo; null = hecho. */
export async function marcarSeguimiento(eid: string, destino: { persona?: string; grupo?: string }, at: string | null, nota: string) {
  const { error } = await supabase().rpc("mkt_seguimiento", { eid, pid: destino.persona ?? null, g: destino.grupo ?? null, at, nota });
  fallo(error);
}

export type Reel = { ig_media_id: string; permalink: string | null; portada: string | null; thumbnail_url: string | null; caption: string | null; publicado: string | null; tipo: string | null; idea: string | null; gancho: string | null; alcance: number | null };
export type Toque = { conv_id: string; ig_media_id: string; cta: string | null; via: string; at: string };
export type CitaCrm = Cita & { via?: { tipo: string; detalle: string | null; ref?: string | null; at?: string } | null };
export type TodoPersona = { convs: ConvCrm[]; llamadas: LlamadaCrm[]; citas: CitaCrm[]; toques: Toque[]; reels: Record<string, Reel>; vias: Via[]; leadMagnets: LeadMagnetHecho[];
  /** Lo que ha hecho el lead en la app (abre el enlace, deja datos, reserva…): las notas internas automáticas. */
  actividad?: { at: string; texto: string }[] };

/** Todo lo de una persona: conversaciones, llamadas (histórico y app), publicaciones por las que escribió. */
export async function leerTodoPersona(eid: string, pid: string, reelId?: string | null): Promise<TodoPersona> {
  const sb = supabase();
  const [c, l, ci, ac, lm] = await Promise.all([
    sb.from("mkt_leads").select("*").eq("persona_id", pid).order("primer_at"),
    sb.from("mkt_crm_llamadas").select("*").eq("persona_id", pid).order("llamada_at", { ascending: false, nullsFirst: false }),
    sb.from("mkt_citas").select("*").eq("persona_id", pid).order("inicio", { ascending: false }),
    sb.from("mkt_mensajes").select("at,texto").eq("persona_id", pid).eq("canal", "NOTA").eq("origen", "lead").is("borrado_at", null).order("at", { ascending: false }).limit(100),
    sb.from("mkt_lm_visitas").select("id,lead_at,respuestas,acepta,mkt_lm_paginas(nombre,slug,palabra)").eq("persona_id", pid).not("lead_at", "is", null).order("lead_at", { ascending: false }),
  ]);
  fallo(c.error); fallo(l.error); fallo(ci.error);
  const convs = (c.data ?? []) as ConvCrm[];
  let toques: Toque[] = [];
  if (convs.length) {
    const t = await sb.from("mkt_peticiones_t").select("conv_id,ig_media_id,cta,via,at").eq("empresa_id", eid).in("conv_id", convs.map((x) => x.conv_id)).order("at");
    fallo(t.error);
    toques = (t.data ?? []) as Toque[];
  }
  // Vías de contacto: si la función aún no existe en la base de datos, la ficha sigue sin ellas.
  const vr = await sb.rpc("mkt_crm_vias", { pid });
  const vias = (vr.error ? [] : vr.data ?? []) as Via[];
  const ids = [...new Set([...toques.map((x) => x.ig_media_id), ...vias.filter((v) => v.tipo === "reel" && v.ref).map((v) => v.ref!), ...(reelId ? [reelId] : [])])];
  return { convs, llamadas: (l.data ?? []) as LlamadaCrm[], citas: (ci.data ?? []) as CitaCrm[], toques, reels: await leerReels(eid, ids), vias, leadMagnets: ((lm.error ? [] : lm.data) ?? []) as unknown as LeadMagnetHecho[],
    actividad: ((ac.error ? [] : ac.data) ?? []) as { at: string; texto: string }[] };
}
export async function leerReels(eid: string, ids: string[]): Promise<Record<string, Reel>> {
  if (!ids.length) return {};
  const sb = supabase();
  const { data, error } = await sb.from("mkt_ig_media").select("ig_media_id,permalink,portada,thumbnail_url,caption,publicado,tipo,ia_idea,ia_gancho,alcance,pieza_id").eq("empresa_id", eid).in("ig_media_id", ids);
  fallo(error);
  const piezas = (data ?? []).map((m) => m.pieza_id).filter(Boolean) as string[];
  const ideas: Record<string, { tema: string | null; estilo: string | null }> = {};
  if (piezas.length) {
    const p = await sb.from("mkt_piezas").select("id,tema,estilo").eq("empresa_id", eid).in("id", piezas);
    for (const x of p.data ?? []) ideas[x.id] = x;
  }
  return Object.fromEntries((data ?? []).map((m) => [m.ig_media_id, {
    ig_media_id: m.ig_media_id, permalink: m.permalink, portada: m.portada, thumbnail_url: m.thumbnail_url, caption: m.caption, publicado: m.publicado, tipo: m.tipo,
    idea: ideas[m.pieza_id]?.tema || m.ia_idea || null, gancho: ideas[m.pieza_id]?.estilo || m.ia_gancho || null, alcance: m.alcance,
  }]));
}

/** Conversaciones de Instagram de la persona, leídas en directo (no se guardan). */
export async function leerConversaciones(eid: string, pid: string): Promise<{ conversaciones: { canal: string; conv_id: string; error?: string; mensajes: Mensaje[] }[]; cuenta: string | null }> {
  const { data, error } = await supabase().functions.invoke("mkt-crm?accion=conversacion", { body: { empresa: eid, persona: pid } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}

/** Ficha en Clientes con ese email (para enlazar la persona con su ficha de cliente). */
export async function buscarCliente(eid: string, email: string | null, nombre: string | null): Promise<{ id: string; nombre: string } | null> {
  if (!email && !nombre) return null;
  let q = supabase().from("mkt_cl_clientes").select("id,nombre").eq("empresa_id", eid).limit(1);
  q = email ? q.ilike("email", email) : q.ilike("nombre", nombre!);
  const { data } = await q;
  return (data?.[0] as { id: string; nombre: string }) ?? null;
}

/** Vuelve a enlazar conversaciones, llamadas y citas con su persona (lo hace solo cada hora). */
export async function actualizarCrm(eid: string) {
  const { data, error } = await supabase().rpc("mkt_crm_actualizar", { eid });
  fallo(error);
  return data as { conversaciones: number; llamadas: number; citas: number };
}
/** Nombre de la persona del equipo que ha entrado (para preseleccionar «mis llamadas»). */
export async function miNombre(eid: string, uid: string): Promise<string | null> {
  const { data } = await supabase().from("mkt_equipo").select("nombre").eq("empresa_id", eid).eq("user_id", uid).maybeSingle();
  return (data?.nombre as string) ?? null;
}

// ───── Bandeja (mensajes de Instagram guardados y en directo) ─────
export type FiltroBandeja = { q?: string; filtro?: "todas" | "sin_leer" | "sin_responder" | "instagram" | "whatsapp" | "seguimiento"; pagina?: number; etiqueta?: string };
export async function leerBandeja(eid: string, f: FiltroBandeja): Promise<PersonaCrm[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q: any = supabase().from("mkt_personas").select("*").eq("empresa_id", eid).not("msg_at", "is", null);
  const t = limpio(f.q ?? "");
  if (t) q = q.or(`nombre.ilike.%${t}%,instagram.ilike.%${t}%,telefono.ilike.%${t}%`);
  if (f.filtro === "instagram") q = q.not("ig_id", "is", null);
  if (f.filtro === "whatsapp") q = q.not("telefono", "is", null);
  if (f.filtro === "sin_leer") q = q.gt("sin_leer", 0);
  if (f.filtro === "sin_responder") q = q.eq("msg_nos", false);
  if (f.etiqueta) q = q.contains("etiquetas", [f.etiqueta]);
  if (f.filtro === "seguimiento") q = q.not("seguimiento_at", "is", null);
  const p = f.pagina ?? 0;
  const { data, error } = await (f.filtro === "seguimiento" ? q.order("seguimiento_at") : q.order("msg_at", { ascending: false, nullsFirst: false })).range(p * POR_PAGINA, p * POR_PAGINA + POR_PAGINA - 1);
  fallo(error);
  return (data ?? []) as PersonaCrm[];
}
/** Bandeja de Setting de quien no es administrador: Instagram y los chats de los números de setting a los que tiene acceso. */
export async function leerBandejaMia(eid: string, f: FiltroBandeja): Promise<PersonaCrm[]> {
  const { data, error } = await supabase().rpc("mkt_bandeja_mia", { eid, q: limpio(f.q ?? ""), filtro: f.filtro ?? "todas", etiqueta: f.etiqueta ?? "", pagina: f.pagina ?? 0 });
  fallo(error);
  return (data ?? []) as PersonaCrm[];
}
export type MensajeGuardado = Mensaje & { mid: string; origen?: string; enviado_por?: string | null; persona_id?: string | null; canal?: string; contacto?: string; autor?: string | null; autor_tel?: string | null; transcripcion?: string | null; anclado_at?: string | null; borrado_at?: string | null; numero?: string | null;
  /** Solo los nuestros: enviado (un check), entregado (dos grises) o leido (dos azules). Por la API oficial, además: enviando, fallido o revisar (no se sabe si salió). */
  estado?: "enviado" | "entregado" | "leido" | "enviando" | "fallido" | "revisar" | null; /** Motivo si falló o hay que revisarlo. */ error?: string | null;
  reacciones?: Record<string, { e: string; n?: string | null }> | null; cita?: { mid: string; texto: string; autor?: string | null; n?: string | null; nos?: boolean } | null;
  /** Solo en pantalla, mientras se envía (envios.ts): motivo si falló, imagen que se está subiendo y si ya ha llegado el guardado. */
  fallo?: string; previa?: string; llego?: boolean };
const CAMPOS_MSG = "mid,at,nos,texto,adjunto,story,origen,enviado_por,persona_id,canal,contacto,numero,autor,autor_tel,transcripcion,anclado_at,reacciones,cita,borrado_at,estado,error";
/** Nombre de cada usuario de la app (para poner quién escribió cada mensaje). Una vez por empresa. */
const nombresCache = new Map<string, Promise<Map<string, string>>>();
export function nombresEquipo(eid: string): Promise<Map<string, string>> {
  if (!nombresCache.has(eid)) nombresCache.set(eid, (async () => {
    const { data, error } = await supabase().rpc("mkt_nombres_equipo", { eid });
    if (error) { nombresCache.delete(eid); return new Map(); }
    return new Map(((data ?? []) as { user_id: string; nombre: string | null }[]).filter((x) => x.nombre).map((x) => [x.user_id, x.nombre!]));
  })());
  return nombresCache.get(eid)!;
}
/** Qué números de WhatsApp entran en cada apartado, según sus funciones: «solo» (Closer: sus números y las notas) o «sin» (Setting: todo menos los que no son de setting). */
export type FiltroNumeros = { solo?: string[]; sin?: string[] };
export const veMensaje = (m: { canal?: string; numero?: string | null }, f?: FiltroNumeros) => {
  if (!f) return true;
  if (f.solo) return m.canal === "NOTA" || (m.canal === "WA" && !!m.numero && f.solo.includes(m.numero));
  if (f.sin?.length) return !(m.canal === "WA" && m.numero && f.sin.includes(m.numero));
  return true;
};
export async function leerMensajes(pid: string, f?: FiltroNumeros): Promise<MensajeGuardado[]> {
  // Los más recientes primero (y se dan la vuelta): abrir un chat largo no carga miles de mensajes.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q: any = supabase().from("mkt_mensajes").select(CAMPOS_MSG).eq("persona_id", pid);
  const lista = (l: string[]) => l.map((x) => `"${x.replace(/"/g, "")}"`).join(",");
  if (f?.solo) q = f.solo.length ? q.or(`canal.eq.NOTA,and(canal.eq.WA,numero.in.(${lista(f.solo)}))`) : q.eq("canal", "NOTA");
  else if (f?.sin?.length) q = q.or(`numero.is.null,numero.not.in.(${lista(f.sin)})`);
  const { data, error } = await q.order("at", { ascending: false }).limit(400);
  fallo(error);
  return ((data ?? []) as MensajeGuardado[]).reverse();
}
/** Avisa al momento de cada mensaje nuevo (de una persona o de todas) y de los cambios en la lista. Devuelve cómo dejar de escuchar. */
export function escucharMensajes(eid: string, pid: string | null, alNuevo: (m: MensajeGuardado) => void, alCambioPersona?: (p: PersonaCrm) => void) {
  const sb = supabase();
  let canal = sb.channel(`crm-${pid ?? eid}-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "mkt_mensajes", filter: pid ? `persona_id=eq.${pid}` : `empresa_id=eq.${eid}` }, (x) => alNuevo(x.new as MensajeGuardado));
  // Reacciones y anclados nuevos de un mensaje que ya está en pantalla.
  if (pid) canal = canal.on("postgres_changes", { event: "UPDATE", schema: "public", table: "mkt_mensajes", filter: `persona_id=eq.${pid}` }, (x) => alNuevo(x.new as MensajeGuardado));
  if (alCambioPersona) canal = canal.on("postgres_changes", { event: "UPDATE", schema: "public", table: "mkt_personas", filter: `empresa_id=eq.${eid}` }, (x) => alCambioPersona(x.new as PersonaCrm));
  canal.subscribe();
  return () => { sb.removeChannel(canal); };
}
export type Uso = "setting" | "closer" | "soporte";
/** Apartado desde el que se escribe: con él, el servidor elige un número que tenga esa función. */
export type UsoEnvio = Uso | "contratacion";
export type OpcionesEnvio = {
  /** Número que enseña la pantalla: si el servidor ya no enviaría por él, no envía. */ numero?: string;
  /** Identifica el envío: al reintentar con la misma, no sale dos veces. */ clave?: string;
  /** Solo por la API oficial. */ plantilla?: { nombre: string; idioma: string; valores: string[] };
};
export async function enviarMensaje(eid: string, pid: string, texto: string, canal: "IG" | "WA" = "IG", grupo?: string, cita?: string, uso?: UsoEnvio, opc: OpcionesEnvio = {}): Promise<MensajeGuardado> {
  const { data, error } = await supabase().functions.invoke("mkt-crm?accion=enviar", { body: { empresa: eid, persona: pid, texto, canal, grupo, cita, uso, ...opc } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
  if (data?.error) throw new Error(data.error);
  return data.mensaje;
}
/** Primer mensaje por WhatsApp a un teléfono (conversación nueva). Devuelve el mensaje, con la persona creada o encontrada. */
export async function nuevaConversacion(eid: string, telefono: string, texto: string, uso: UsoEnvio, opc: OpcionesEnvio = {}): Promise<MensajeGuardado> {
  const { data, error } = await supabase().functions.invoke("mkt-crm?accion=enviar", { body: { empresa: eid, telefono, texto, canal: "WA", uso, nueva: true, ...opc } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
  if (data?.error) throw new Error(data.error);
  return data.mensaje;
}
/** Grupo nuevo de WhatsApp (soporte): el número de la empresa con esa función, el coach y la clienta. Devuelve el id del grupo. */
export async function crearGrupo(eid: string, nombre: string, telefonos: string[]): Promise<string> {
  const { data, error } = await supabase().functions.invoke("mkt-crm?accion=crear_grupo", { body: { empresa: eid, nombre, telefonos } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
  if (data?.error) throw new Error(data.error);
  return String(data.jid);
}
export type NumeroUso = { numero: string; uso: Uso; equipo_id: string | null; principal: boolean; funciones: Funcion[]; /** Puede escribir desde él. */ puede: boolean; nombre: string | null; telefono: string | null };
export async function leerNumerosUso(eid: string): Promise<NumeroUso[]> {
  const { data, error } = await supabase().rpc("mkt_wa_numeros_uso", { eid });
  fallo(error);
  // Mientras se publica la migración puede contestar la versión anterior, sin funciones: valen las de su uso.
  return ((data ?? []) as NumeroUso[]).map((n) => ({ ...n, funciones: n.funciones ?? (n.uso === "setting" ? ["setting", "contratacion", "comunidades"] : [n.uso]) }));
}
/** Por qué número de WhatsApp se contesta a una persona: el número por QR al que escribió. Con error, no se puede enviar (y no se usa otro).
 *  Los de la API oficial van aparte, en «oficiales»: solo sale por ellos lo que se envía eligiéndolos. */
export type SalidaWa = { numero?: string; nombre?: string; telefono?: string | null; modo?: "api" | "evo"; error?: string;
  /** Solo números por la API oficial. */ prueba?: boolean; activo?: boolean; con_cuenta?: boolean; autorizado?: boolean; ultimo_suyo?: string | null;
  /** Lo último que escribió la persona fue a este número oficial. */ ultimo?: boolean; oficiales?: SalidaWa[] };
export async function leerSalida(eid: string, pid: string, uso?: UsoEnvio): Promise<SalidaWa> {
  const { data, error } = await supabase().rpc("mkt_wa_salida", { eid, pid, p_uso: uso ?? "setting" });
  fallo(error);
  return data as SalidaWa;
}
/** Números conectados por la API oficial de Meta. */
export type NumeroOficial = { numero: string; nombre: string | null; telefono: string | null; uso: Uso; prueba: boolean; activo: boolean; funciones?: Funcion[] };
export async function leerOficiales(eid: string): Promise<NumeroOficial[]> {
  const { data, error } = await supabase().rpc("mkt_wa_oficiales", { eid });
  fallo(error);
  return (data ?? []) as NumeroOficial[];
}
export type PlantillaWa = { nombre: string; idioma: string; categoria: string; cuerpo: string; cabecera: string; pie: string; variables: string[]; no_vale: string | null;
  /** Lleva arriba una foto, un vídeo o un PDF, y el que tiene guardado en la app (si falta, no_vale). */ media?: "image" | "video" | "document" | null; archivo?: { nombre: string; mime: string } | null };
/** Plantillas aprobadas de la cuenta que paga los mensajes de ese número. */
export async function leerPlantillas(eid: string, numero: string): Promise<PlantillaWa[]> {
  const { data, error } = await supabase().functions.invoke("mkt-wa-oficial?accion=plantillas", { body: { empresa: eid, numero } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
  return (data?.plantillas ?? []) as PlantillaWa[];
}
/** Lista del closer: personas con llamada agendada (las suyas; los administradores, todas). */
export async function leerCloser(eid: string, f: { q?: string; sinLeer?: boolean; pagina?: number }): Promise<PersonaCrm[]> {
  const { data, error } = await supabase().rpc("mkt_conv_closer", { eid, q: limpio(f.q ?? ""), solo_sin_leer: !!f.sinLeer, pagina: f.pagina ?? 0 });
  fallo(error);
  return (data ?? []) as PersonaCrm[];
}
export async function marcarLeido(pid: string) {
  await supabase().rpc("mkt_crm_leido", { pid });
}
/** «Marcar como no leído»: vuelve a salir con el contador en la lista. */
export async function marcarNoLeido(pid: string) {
  const { error } = await supabase().rpc("mkt_crm_no_leido", { pid });
  fallo(error);
}

// ───── Grupos de WhatsApp (servidor propio) ─────
export type GrupoWa = { jid: string; numero: string | null; nombre: string | null; msg_at: string | null; msg_texto: string | null; msg_nos: boolean | null; sin_leer: number; notas?: string | null; etiquetas?: string[]; foto?: string | null; foto_at?: string | null; seguimiento_at?: string | null; seguimiento_nota?: string | null };
export async function leerGrupos(eid: string, q = "", etiqueta = "", funcion?: Funcion): Promise<GrupoWa[]> {
  // Con función (Soporte), solo los grupos en los que está un número que la tiene. Si aún no está la migración, todos.
  if (funcion) {
    const { data, error } = await consultaGrupos(supabase().rpc("mkt_wa_grupos_de", { eid, p_funcion: funcion }), eid, q, etiqueta);
    if (!error) return (data ?? []) as GrupoWa[];
  }
  const { data, error } = await consultaGrupos(supabase().from("mkt_wa_grupos"), eid, q, etiqueta);
  fallo(error);
  return (data ?? []) as GrupoWa[];
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function consultaGrupos(de: any, eid: string, q: string, etiqueta: string) {
  let c = de.select("jid,numero,nombre,msg_at,msg_texto,msg_nos,sin_leer,notas,etiquetas,foto,foto_at,seguimiento_at,seguimiento_nota").eq("empresa_id", eid).eq("oculto", false);
  const t = limpio(q);
  if (t) c = c.ilike("nombre", `%${t}%`);
  if (etiqueta) c = c.contains("etiquetas", [etiqueta]);
  return c.order("msg_at", { ascending: false, nullsFirst: false }).limit(200);
}
export async function leerMensajesGrupo(eid: string, jid: string): Promise<MensajeGuardado[]> {
  const { data, error } = await supabase().from("mkt_mensajes").select(CAMPOS_MSG).eq("empresa_id", eid).in("canal", ["WA", "NOTA"]).eq("contacto", jid).order("at", { ascending: false }).limit(400);
  fallo(error);
  return ((data ?? []) as MensajeGuardado[]).reverse();
}
/** Mensajes nuevos de un grupo y cambios en la lista de grupos. */
export function escucharGrupos(eid: string, alNuevo: (m: MensajeGuardado) => void, alCambioGrupo?: (g: GrupoWa) => void) {
  const sb = supabase();
  let canal = sb.channel(`wa-${eid}-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "mkt_mensajes", filter: `empresa_id=eq.${eid}` }, (x) => { const m = x.new as MensajeGuardado; if (m?.contacto?.endsWith("@g.us")) alNuevo(m); });
  if (alCambioGrupo) canal = canal.on("postgres_changes", { event: "*", schema: "public", table: "mkt_wa_grupos", filter: `empresa_id=eq.${eid}` }, (x) => alCambioGrupo(x.new as GrupoWa));
  canal.subscribe();
  return () => { sb.removeChannel(canal); };
}
export async function grupoLeido(eid: string, jid: string) {
  await supabase().rpc("mkt_wa_grupo_leido", { eid, g: jid });
}
export async function grupoNoLeido(eid: string, jid: string) {
  const { error } = await supabase().rpc("mkt_wa_grupo_no_leido", { eid, g: jid });
  fallo(error);
}

// ───── WhatsApp: archivos, notas internas, resumen con IA e historial (función mkt-wa-webhook) ─────
async function wa<T>(accion: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().functions.invoke(`mkt-wa-webhook?accion=${accion}`, { body });
  if (error) throw new Error((await (error as { context?: Response }).context?.json?.().catch(() => null))?.error ?? error.message);
  if (data?.error) throw new Error(data.error);
  return data as T;
}
/** Enlace temporal (1 h) para ver un archivo de WhatsApp. */
export const urlArchivo = (eid: string, mid: string) => wa<{ url: string }>("media", { empresa: eid, mid }).then((r) => r.url);
/** Transcripción (IA) de una nota de voz: de dos en dos para no saturar el servidor. */
let enCurso = 0;
const cola: (() => void)[] = [];
export async function transcribirAudio(eid: string, mid: string): Promise<string> {
  if (enCurso >= 2) await new Promise<void>((r) => cola.push(r));
  enCurso++;
  try { return (await wa<{ transcripcion: string }>("transcribir", { empresa: eid, mid })).transcripcion; }
  finally { enCurso--; cola.shift()?.(); }
}
/** Sube el archivo a Storage y lo envía por WhatsApp a la persona o al grupo. */
export async function enviarArchivo(eid: string, destino: { persona?: string; grupo?: string; uso?: UsoEnvio }, archivo: File | Blob, opc: { nombre: string; texto?: string; audio?: boolean; numero?: string; clave?: string }): Promise<MensajeGuardado> {
  const mime = archivo.type || "application/octet-stream";
  const { ruta, token } = await wa<{ ruta: string; token: string }>("subida", { empresa: eid, nombre: opc.nombre });
  const { error } = await supabase().storage.from("mkt-wa").uploadToSignedUrl(ruta, token, archivo, { contentType: mime });
  fallo(error);
  const r = await wa<{ mensaje: MensajeGuardado }>("archivo", { empresa: eid, ...destino, ruta, mime, nombre: opc.nombre, texto: opc.texto ?? "", audio: !!opc.audio, numero: opc.numero, clave: opc.clave });
  return r.mensaje;
}
export async function nuevaNota(eid: string, destino: { persona?: string; grupo?: string }, texto: string): Promise<MensajeGuardado> {
  const { data, error } = await supabase().rpc("mkt_nota", { eid, pid: destino.persona ?? null, grupo: destino.grupo ?? null, texto });
  fallo(error);
  return data as MensajeGuardado;
}
export type ResumenIA = { resumen_ia: string | null; resumen_at: string | null; resumen_n: number | null };
export async function leerResumen(eid: string, destino: { persona?: string; grupo?: string }): Promise<ResumenIA | null> {
  const q = destino.grupo
    ? supabase().from("mkt_wa_grupos").select("resumen_ia,resumen_at,resumen_n").eq("empresa_id", eid).eq("jid", destino.grupo)
    : supabase().from("mkt_personas").select("resumen_ia,resumen_at,resumen_n").eq("id", destino.persona ?? "");
  const { data } = await q.maybeSingle();
  return (data as ResumenIA) ?? null;
}
export const pedirResumen = (eid: string, destino: { persona?: string; grupo?: string }) => wa<ResumenIA & { nota?: MensajeGuardado }>("resumen", { empresa: eid, ...destino });
/** Importa una página de mensajes antiguos del servidor de WhatsApp. */
export const importarHistorial = (eid: string, pagina: number) => wa<{ pagina: number; paginas: number; total: number; guardados: number; sigue: boolean }>("historial", { empresa: eid, pagina });

/** Notas y etiquetas de un grupo de WhatsApp (panel derecho de Conversaciones). */
export async function guardarGrupo(eid: string, jid: string, cambios: { notas: string | null; etiquetas: string[] }) {
  const { error } = await supabase().rpc("mkt_wa_grupo_guardar", { eid, g: jid, notas: cambios.notas, etiquetas: cambios.etiquetas });
  fallo(error);
}
/** Etiquetas usadas en la empresa (personas y grupos), las más usadas primero. */
export async function leerEtiquetas(eid: string): Promise<{ etiqueta: string; n: number }[]> {
  const { data, error } = await supabase().rpc("mkt_etiquetas_chat", { eid });
  fallo(error);
  return (data ?? []) as { etiqueta: string; n: number }[];
}
/** Fotos de perfil (Instagram o WhatsApp) de personas y grupos: el servidor las pide y las guarda unos días. */
export async function pedirFotos(eid: string, personas: string[], grupos: string[]): Promise<{ personas: Record<string, string | null>; grupos: Record<string, string | null> }> {
  const { data, error } = await supabase().functions.invoke("mkt-crm?accion=fotos", { body: { empresa: eid, personas, grupos } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}
/** Reacciona con un emoji a un mensaje de WhatsApp (vacío = quitar la reacción), como en WhatsApp. */
export async function reaccionarMensaje(eid: string, mid: string, emoji: string) {
  const { data, error } = await supabase().functions.invoke("mkt-crm?accion=reaccionar", { body: { empresa: eid, mid, emoji } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
  if (data?.error) throw new Error(data.error);
}
/** Borra una nota interna, o un mensaje de WhatsApp para todos. Devuelve "nota" si la nota desaparece, o la fecha del borrado. */
export async function borrarMensaje(eid: string, mid: string): Promise<string> {
  const { data, error } = await supabase().functions.invoke("mkt-crm?accion=borrar", { body: { empresa: eid, mid } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
  if (data?.error) throw new Error(data.error);
  return String(data?.borrado ?? "");
}
/** Ancla (o desancla) un mensaje: sale arriba del chat a todo el equipo. */
export async function anclarMensaje(eid: string, mid: string, si: boolean) {
  const { error } = await supabase().rpc("mkt_anclar", { eid, m: mid, si });
  fallo(error);
}

// ───── Mi WhatsApp: cada persona del equipo conecta su propio número; su uso sale de su puesto y sus permisos ─────
export type MiNumero = { numero: string | null; instancia: string | null; nombre: string | null; telefono: string | null; uso: Uso | null; permitido: Uso | null; equipo_id: string };
export async function leerMiNumero(eid: string): Promise<MiNumero | null> {
  const { data, error } = await supabase().rpc("mkt_wa_mi_numero", { eid });
  fallo(error);
  return ((data ?? []) as MiNumero[])[0] ?? null;
}
/** Crea (si hace falta) mi número en el servidor y da su estado; con qr, el código para vincularlo. */
export const conectarMiWhatsapp = (eid: string, o: { crear?: boolean; qr?: boolean }) =>
  wa<{ numero: string | null; uso: Uso; conectado: boolean; qr?: string | null }>("mi_whatsapp", { empresa: eid, ...o });
/** Comprueba el número y deja su estado visible en Conexiones. */
export async function comprobarNumero(eid: string, numero: string) {
  await supabase().functions.invoke(`mkt-conexiones?accion=probar&h=${numero}`, { body: { empresa: eid } }).catch(() => null);
}
