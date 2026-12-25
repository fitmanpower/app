// Lectura y guardado de los formularios propios desde el panel (Supabase, protegido por RLS).
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { BUCKET, llamar } from "./api";
import { accionesDeEstado, normalizar, type Contenido, type EvaluacionIA, type Linea, type Respuestas } from "./motor";
import { proximaReunion } from "@/ventas/reunion";
import { estadosDe, PRESETS, type EstadoDef } from "./estados";

/** Categoría del formulario: decide su plantilla y su clasificación de partida (todo se puede cambiar luego). */
export type TipoForm = "contratacion" | "cualificacion" | "lead_magnet" | "satisfaccion" | "clientes" | "interno" | "eventos" | "otro";
export const TIPOS_FORM: { k: TipoForm; t: string; ico: string }[] = [
  { k: "contratacion", t: "Contratación", ico: "🧑‍💼" }, { k: "cualificacion", t: "Cualificación de leads", ico: "🎯" },
  { k: "lead_magnet", t: "Lead magnet / test", ico: "🧲" }, { k: "satisfaccion", t: "Satisfacción", ico: "⭐" },
  { k: "clientes", t: "Seguimiento de clientes", ico: "📈" }, { k: "interno", t: "Interno del equipo", ico: "🛠️" },
  { k: "eventos", t: "Eventos", ico: "🎟️" }, { k: "otro", t: "Otro", ico: "📝" },
];
export type Carpeta = { id: string; empresa_id: string; nombre: string; orden: number };
export type Formulario = {
  id: string; empresa_id: string; nombre: string; tipo: TipoForm; slug: string; activo: boolean;
  carpeta_id: string | null; estados: EstadoDef[];
  /** Formulario creado solo para un calendario (no se ofrece en los demás). */
  agenda_id?: string | null;
  borrador: Contenido; publicado: Contenido | null; publicado_at: string | null; created_at: string; updated_at: string;
};
/** Clave de un estado de la clasificación del formulario (ver estados.ts). */
export type Estado = string;
export type RespuestaFila = {
  id: string; formulario_id: string; fase: "en_curso" | "completa"; respuestas: Respuestas; ocultos: Record<string, string>; params: Record<string, string>;
  nombre: string | null; email: string | null; telefono: string | null;
  puntos_auto: number; puntos_manual: Record<string, number>; puntos_total: number; eliminado_auto: boolean;
  desglose: Linea[]; dims: Record<string, number>; final_id: string | null; estado: Estado; nota: string;
  /** Llamada / entrevista (sobre todo en contratación): situación, fecha, comentarios y puntos. */
  llamada?: Llamada | null;
  /** Evaluación con IA según la scorecard del formulario. */
  ia?: EvaluacionIA | null;
  avisos?: { id: string; recordatorio?: boolean; alEstado?: string; saltado?: boolean; nombre: string | null; tipo: "email" | "whatsapp"; a: "persona" | "equipo"; para: string | null; ok: boolean; error: string | null; at: string }[];
  created_at: string; completada_at: string | null; updated_at: string;
};
export type EstadoLlamada = "sin_agendar" | "agendada" | "hecha" | "no_vino" | "cancelada";
export const ESTADOS_LLAMADA: { k: EstadoLlamada; t: string; color: string }[] = [
  { k: "sin_agendar", t: "Sin agendar", color: "gris" }, { k: "agendada", t: "Agendada", color: "azul" },
  { k: "hecha", t: "Hecha", color: "verde" }, { k: "no_vino", t: "No se presentó", color: "rojo" }, { k: "cancelada", t: "Cancelada", color: "gris" },
];
export type Llamada = { estado?: EstadoLlamada | null; fecha?: string | null; nota?: string; puntos?: number | null };
/** Cita de Calendarios de la misma persona (por email o teléfono), para saber si ya ha agendado. */
export type CitaPersona = { id: string; inicio: string; fin: string | null; estado: string; email: string | null; telefono: string | null; meet_url: string | null; /** Respuesta de contratación con la que reservó. */ candidato_respuesta_id?: string | null };
export async function leerCitas(eid: string): Promise<CitaPersona[]> {
  const { data, error } = await sb().from("mkt_citas").select("id,inicio,fin,estado,email,telefono,meet_url,candidato_respuesta_id").eq("empresa_id", eid).order("inicio", { ascending: false }).limit(5000);
  fallo(error);
  return (data ?? []) as CitaPersona[];
}
const tel9 = (t: string | null | undefined) => (t ?? "").replace(/\D/g, "").slice(-9);
/** ¿La cita es de esta persona? (reservó con esta respuesta, o coincide el email o el teléfono). */
function esCitaDe(r: Pick<RespuestaFila, "id" | "email" | "telefono">) {
  const e = r.email?.trim().toLowerCase(), t = tel9(r.telefono);
  return (c: CitaPersona) => c.candidato_respuesta_id === r.id || (!!e && c.email?.trim().toLowerCase() === e) || (t.length === 9 && tel9(c.telefono) === t);
}
/** Busca la cita más reciente de la persona. */
export function citaDe(citas: CitaPersona[], r: Pick<RespuestaFila, "id" | "email" | "telefono">): CitaPersona | null {
  return citas.find(esCitaDe(r)) ?? null;
}
/** Su próxima llamada con videollamada, para entrar con un clic. Si a mano se marcó como hecha, cancelada…, ninguna. */
export function reunionDe(citas: CitaPersona[], r: RespuestaFila): CitaPersona | null {
  if (r.llamada?.estado && r.llamada.estado !== "agendada") return null;
  return proximaReunion(citas.filter(esCitaDe(r)));
}
/** Situación de la llamada: la puesta a mano manda; si no, la de su cita en Calendarios; si no, sin agendar. */
export function situacionLlamada(r: RespuestaFila, cita: CitaPersona | null): { estado: EstadoLlamada; fecha: string | null; deCalendario: boolean } {
  const l = r.llamada ?? {};
  if (l.estado) return { estado: l.estado, fecha: l.fecha ?? cita?.inicio ?? null, deCalendario: false };
  if (cita) {
    const e: EstadoLlamada = ["cancelada", "pendiente_reagenda", "no_cualifica_pre"].includes(cita.estado) ? "cancelada"
      : cita.estado === "no_asiste" ? "no_vino" : ["realizada", "en_fup", "reserva", "cerrada", "no_cerrada", "devolucion", "realizada_no_cualifica"].includes(cita.estado) ? "hecha" : "agendada";
    return { estado: e, fecha: l.fecha ?? cita.inicio, deCalendario: true };
  }
  return { estado: "sin_agendar", fecha: l.fecha ?? null, deCalendario: false };
}

export type Archivo = { id: string; pregunta_id: string; tipo: "video" | "audio" | "archivo"; ruta: string; nombre: string | null; mime: string | null; bytes: number | null; segundos: number | null; grabado: boolean };
export type Intento = { id: string; pregunta_id: string; n: number; mensajes: { rol: "lead" | "setter"; t: string; at?: string }[]; terminado: boolean; motivo_fin: string | null; created_at: string; terminado_at: string | null; /** se hizo en otro formulario (respuesta de origen) */ origen_id?: string | null };

const sb = () => supabase();
const fila = (f: Formulario): Formulario => ({ ...f, estados: estadosDe(f), borrador: normalizar(f.borrador), publicado: f.publicado ? normalizar(f.publicado) : null });

/** Slug legible a partir del nombre («Selección setter IA» → «seleccion-setter-ia»). */
export const slugDe = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "formulario";
export const slugValido = (s: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length >= 3 && s.length <= 80;

async function slugLibre(base: string, excepto?: string) {
  let s = slugValido(base) ? base : slugDe(base).padEnd(3, "0");
  for (let i = 2; i < 50; i++) {
    const { data } = await sb().from("mkt_frm_formularios").select("id").eq("slug", s).maybeSingle();
    if (!data || data.id === excepto) return s;
    s = `${base.slice(0, 70)}-${i}`;
  }
  return `${base.slice(0, 60)}-${Date.now().toString(36)}`;
}

export async function leerFormularios(eid: string): Promise<Formulario[]> {
  const { data, error } = await sb().from("mkt_frm_formularios").select("*").eq("empresa_id", eid).order("created_at", { ascending: false });
  fallo(error);
  return ((data ?? []) as Formulario[]).map(fila);
}
export async function leerFormulario(id: string): Promise<Formulario | null> {
  const { data, error } = await sb().from("mkt_frm_formularios").select("*").eq("id", id).maybeSingle();
  fallo(error);
  return data ? fila(data as Formulario) : null;
}
/** Nº de respuestas completas y a medias por formulario. */
export async function contarRespuestas(eid: string): Promise<Map<string, { completas: number; enCurso: number; ultima: string | null }>> {
  const { data, error } = await sb().from("mkt_frm_respuestas").select("formulario_id,fase,created_at,params").eq("empresa_id", eid).limit(10000);
  fallo(error);
  const m = new Map<string, { completas: number; enCurso: number; ultima: string | null }>();
  for (const r of data ?? []) {
    if (r.params?.prueba) continue;
    const x = m.get(r.formulario_id) ?? { completas: 0, enCurso: 0, ultima: null };
    if (r.fase === "completa") x.completas++; else x.enCurso++;
    if (!x.ultima || r.created_at > x.ultima) x.ultima = r.created_at;
    m.set(r.formulario_id, x);
  }
  return m;
}

export async function crearFormulario(eid: string, d: { nombre: string; tipo: TipoForm; contenido: Contenido; slug?: string; carpeta_id?: string | null; estados?: EstadoDef[]; agenda_id?: string | null }): Promise<string> {
  const slug = await slugLibre(d.slug || slugDe(d.nombre));
  const { data, error } = await sb().from("mkt_frm_formularios").insert({
    empresa_id: eid, nombre: d.nombre, tipo: d.tipo, slug, borrador: d.contenido, activo: false,
    carpeta_id: d.carpeta_id ?? null, estados: d.estados ?? PRESETS[d.tipo] ?? PRESETS.otro, ...(d.agenda_id ? { agenda_id: d.agenda_id } : {}),
  }).select("id").single();
  fallo(error);
  return data!.id;
}
export async function guardarFormulario(id: string, cambios: Partial<Pick<Formulario, "nombre" | "tipo" | "slug" | "borrador" | "activo" | "carpeta_id" | "estados">>) {
  if (cambios.slug) {
    if (!slugValido(cambios.slug)) throw new Error("El enlace solo puede llevar minúsculas, números y guiones (mínimo 3).");
    const libre = await slugLibre(cambios.slug, id);
    if (libre !== cambios.slug) throw new Error("Ese enlace ya lo usa otro formulario.");
  }
  const { error } = await sb().from("mkt_frm_formularios").update(cambios).eq("id", id);
  fallo(error);
}
/** Publicar = lo que ves en el editor pasa a ser lo que ve la gente. */
export async function publicar(id: string, borrador: Contenido) {
  const { data: u } = await sb().auth.getUser();
  const { error } = await sb().from("mkt_frm_formularios").update({ borrador, publicado: borrador, publicado_at: new Date().toISOString(), publicado_por: u.user?.id ?? null }).eq("id", id);
  fallo(error);
}
export async function duplicar(f: Formulario): Promise<string> {
  return crearFormulario(f.empresa_id, { nombre: `${f.nombre} (copia)`, tipo: f.tipo, contenido: f.borrador, slug: `${f.slug}-copia`, carpeta_id: f.carpeta_id, estados: f.estados });
}
/** Respuestas completas por estado (para avisar antes de quitar un estado de la clasificación). */
export async function contarEstados(fid: string): Promise<Record<string, number>> {
  const { data, error } = await sb().from("mkt_frm_respuestas").select("estado").eq("formulario_id", fid).eq("fase", "completa").limit(10000);
  fallo(error);
  const m: Record<string, number> = {};
  for (const r of data ?? []) m[r.estado] = (m[r.estado] ?? 0) + 1;
  return m;
}

// ─── carpetas
export async function leerCarpetas(eid: string): Promise<Carpeta[]> {
  const { data, error } = await sb().from("mkt_frm_carpetas").select("id,empresa_id,nombre,orden").eq("empresa_id", eid).order("orden").order("created_at");
  fallo(error);
  return (data ?? []) as Carpeta[];
}
export async function crearCarpeta(eid: string, nombre: string, orden: number): Promise<string> {
  const { data, error } = await sb().from("mkt_frm_carpetas").insert({ empresa_id: eid, nombre: nombre.trim().slice(0, 60), orden }).select("id").single();
  fallo(error);
  return data!.id;
}
export async function guardarCarpeta(id: string, c: Partial<Pick<Carpeta, "nombre" | "orden">>) {
  const { error } = await sb().from("mkt_frm_carpetas").update(c).eq("id", id);
  fallo(error);
}
/** Borra la carpeta; sus formularios quedan «Sin carpeta». */
export async function borrarCarpeta(id: string) {
  const { error } = await sb().from("mkt_frm_carpetas").delete().eq("id", id);
  fallo(error);
}

/** Borra el formulario con todas sus respuestas, intentos del test y registros de archivos. */
export async function borrarFormulario(id: string) {
  const { error } = await sb().from("mkt_frm_formularios").delete().eq("id", id);
  fallo(error);
}

export async function leerRespuestas(fid: string): Promise<RespuestaFila[]> {
  const { data, error } = await sb().from("mkt_frm_respuestas").select("*").eq("formulario_id", fid).order("puntos_total", { ascending: false }).order("created_at", { ascending: false }).limit(5000);
  fallo(error);
  return (data ?? []) as RespuestaFila[];
}
export async function leerRespuesta(id: string): Promise<RespuestaFila | null> {
  const { data, error } = await sb().from("mkt_frm_respuestas").select("*").eq("id", id).maybeSingle();
  fallo(error);
  return data as RespuestaFila | null;
}
export async function leerArchivos(rid: string): Promise<Archivo[]> {
  const { data, error } = await sb().from("mkt_frm_archivos").select("*").eq("respuesta_id", rid).order("created_at");
  fallo(error);
  return (data ?? []) as Archivo[];
}
export async function leerIntentos(rid: string): Promise<Intento[]> {
  const { data, error } = await sb().from("mkt_frm_intentos").select("*").eq("respuesta_id", rid).order("pregunta_id").order("n");
  fallo(error);
  return (data ?? []) as Intento[];
}
/** Solicitud de otro formulario a la que se sumó el test hecho en esta respuesta. */
export async function leerUnida(rid: string): Promise<{ id: string; formulario_id: string; nombre: string | null } | null> {
  const { data } = await sb().from("mkt_frm_intentos").select("respuesta_id").eq("origen_id", rid).limit(1).maybeSingle();
  if (!data) return null;
  const { data: r } = await sb().from("mkt_frm_respuestas").select("id,formulario_id,nombre").eq("id", data.respuesta_id).maybeSingle();
  return r as { id: string; formulario_id: string; nombre: string | null } | null;
}
/** Enlace temporal (1 h) para ver un vídeo, audio o archivo privado. */
export async function urlArchivo(ruta: string): Promise<string | null> {
  const { data } = await sb().storage.from(BUCKET).createSignedUrl(ruta, 3600);
  return data?.signedUrl ?? null;
}
export async function guardarRevision(id: string, c: Partial<Pick<RespuestaFila, "estado" | "nota" | "puntos_manual" | "llamada">>) {
  const { error } = await sb().from("mkt_frm_respuestas").update(c).eq("id", id);
  fallo(error);
}
export async function borrarRespuesta(id: string) {
  const { error } = await sb().from("mkt_frm_respuestas").delete().eq("id", id);
  fallo(error);
}

/** Conversación de WhatsApp de cada teléfono (por sus 9 últimas cifras): la persona del CRM, su foto y lo que tiene sin leer. */
export type ConvTel = { id: string; nombre: string | null; foto: string | null; foto_at: string | null; sin_leer: number; msg_at: string | null; msg_nos: boolean | null; ig_id: string | null;
  /** «No hace falta contestar» marcado hasta este mensaje (si escribe después, vuelve a salir). */ no_contestar_at?: string | null };
export const tel9De = (t?: string | null) => { const d = String(t ?? "").replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : null; };
let conNoCont = true, noContProbado = false;
export async function leerConversacionesTel(eid: string, tels: (string | null | undefined)[]): Promise<Map<string, ConvTel>> {
  const t9 = [...new Set(tels.map(tel9De).filter((x): x is string => !!x))];
  const m = new Map<string, ConvTel>();
  // «No hace falta contestar» (si la base de datos aún no lo tiene, se lee sin él).
  if (!noContProbado) { const { error } = await supabase().from("mkt_personas").select("no_contestar_at").limit(1); conNoCont = !error; noContProbado = !error; }
  for (let i = 0; i < t9.length; i += 200) {
    const { data, error } = await supabase().from("mkt_personas").select("id,nombre,foto,foto_at,sin_leer,msg_at,msg_nos,ig_id,tel9" + (conNoCont ? ",no_contestar_at" : ""))
      .eq("empresa_id", eid).in("tel9", t9.slice(i, i + 200));
    fallo(error);
    for (const p of (data ?? []) as unknown as (ConvTel & { tel9: string })[]) {
      const ya = m.get(p.tel9);
      // Si hay dos fichas con el mismo teléfono, vale la que tiene la conversación más reciente.
      if (!ya || (p.msg_at ?? "") > (ya.msg_at ?? "")) m.set(p.tel9, { ...p, sin_leer: p.sin_leer ?? 0 });
    }
  }
  return m;
}

export type Aviso = NonNullable<RespuestaFila["avisos"]>[number];

/** Tras pasar una respuesta a mano a otro estado: si ese estado tiene tareas (p. ej. email al descartar) que aún no se le han
 *  mandado, pide confirmación y las manda. Devuelve los avisos nuevos, o null si no había nada que mandar o se canceló. */
export async function trasCambiarEstado(f: Formulario, r: RespuestaFila, estado: string): Promise<{ enviadas: number; avisos: Aviso[] } | null> {
  const c = r.params?.prueba ? f.borrador : (f.publicado ?? f.borrador);
  const ya = new Set((r.avisos ?? []).filter((a) => a.alEstado === estado && a.ok).map((a) => a.id));
  const tareas = accionesDeEstado(c, estado).filter((t) => !ya.has(t.id));
  if (!tareas.length) return null;
  const nombreEstado = f.estados.find((e) => e.k === estado)?.t ?? estado;
  const quien = r.nombre || r.email || r.telefono || "esta persona";
  const lista = tareas.map((t) => "• " + (t.tipo === "email" ? "Email" : "WhatsApp") + (t.a === "persona" ? ` a ${quien}` : ` al equipo (${t.para ?? ""})`) + (t.nombre ? ` · ${t.nombre}` : "")).join("\n");
  if (typeof window === "undefined" || !window.confirm(`Al pasar a «${nombreEstado}» se envía:\n${lista}\n\n¿Enviarlo ahora?`)) return null;
  return llamar<{ enviadas: number; avisos: Aviso[] }>("al_estado", { respuesta: r.id, estado }, true);
}

/** Evalúa una respuesta con IA según la scorecard del formulario (la guarda y la devuelve). */
export async function evaluarIA(respuesta: string): Promise<EvaluacionIA> {
  const o = await llamar<{ ia: EvaluacionIA }>("evaluar", { respuesta }, true);
  return o.ia;
}
export const RECOMENDACION: Record<EvaluacionIA["recomendacion"], { t: string; color: string }> = {
  avanzar: { t: "Avanzar", color: "verde" }, dudas: { t: "Con dudas", color: "amarillo" }, descartar: { t: "Descartar", color: "rojo" },
};
