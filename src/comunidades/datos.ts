// Comunidades de WhatsApp: datos (tablas mkt_com_*) y acciones de WhatsApp (función mkt-comunidades).
import { leerNumerosUso } from "@/crm/datos";
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { aNotaDeVoz } from "./audio";
import { ordenar } from "./orden";

export type TipoCampana = "webinar" | "meteorico" | "evergreen";
export const TIPOS: { k: TipoCampana; t: string; ico: string }[] = [
  { k: "webinar", t: "Webinar", ico: "🎥" },
  { k: "meteorico", t: "Meteórico", ico: "☄️" },
  { k: "evergreen", t: "Comunidad Evergreen", ico: "🌲" },
];
/** l = viene del lanzamiento del embudo (se cambia allí). */
export type Hito = { k: string; nombre: string; at?: string | null; l?: boolean };
export type Campana = {
  id: string; empresa_id: string; tipo: TipoCampana; nombre: string; slug: string; estado: "activa" | "pausada" | "cerrada" | "archivada";
  tope: number | null; numero: string | null; plantilla_id: string | null; hitos: Hito[]; variables: Record<string, string>;
  auto: Record<string, unknown>; congelada_at: string | null; created_at: string;
  secuencia: Paso[]; serie_id: string | null; capta_desde: string | null; capta_hasta: string | null; origen_id: string | null;
  deep_linking_enabled?: boolean;
  carpeta_id?: string | null; /** Puesto a mano; vacío = sin colocar. */ orden?: number | null;
  /** Lanzamiento del embudo al que va unida y las variables que le llegan de él. */
  edicion_id?: string | null; vars_embudo?: Record<string, string>;
};
/** ¿Esta variable viene del embudo sin cambios? */
export const heredada = (c: Campana, k: string) => !!c.vars_embudo && k in c.vars_embudo && c.vars_embudo[k] === c.variables?.[k];
/** Acción de un paso de la secuencia. */
export type AccionPaso = {
  id: string; tipo: "mensaje" | "descripcion" | "foto" | "nombre" | "cerrar" | "abrir" | "mover" | "crear_grupo" | "siguiente";
  valor?: string; ruta?: string; destino?: string; dias?: number; nombre?: string; descripcion?: string; crear_grupos?: boolean;
  envio?: { tipo: TipoEnvio; texto?: string; media_ruta?: string | null; mime?: string | null };
};
/** Paso de la secuencia: «5 días antes de Clase 1 a las 10:00», con repetición opcional. */
export type Paso = {
  id: string; nombre?: string; ancla: string; cuanto: number; unidad: "min" | "h" | "d"; antes: boolean; hora?: string;
  repetir?: { cada: number; unidad: "h" | "d" | "sem"; veces: number } | null; activo?: boolean; acciones: AccionPaso[];
};
export type Serie = { id: string; empresa_id: string; nombre: string; slug: string };
export type PasoHecho = { paso_id: string; n: number; at: string; estado: "enmarcha" | "hecho" | "error" | "omitido"; hecho_at: string; error: string | null };

/** Instante UTC de una fecha (YYYY-MM-DD) y hora (HH:MM) de Madrid. */
function madrid(fecha: string, hora: string) {
  const [y, m, d] = fecha.split("-").map(Number), [h, mi] = hora.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  const pared = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return guess - (pared - guess);
}
/** Hora de un paso (repetición n), igual que mkt_com_paso_at en SQL. */
export function pasoAt(hitos: Hito[], p: Paso, n = 0): Date | null {
  const h = hitos.find((x) => x.k === p.ancla);
  if (!h?.at) return null;
  const u = { min: 60000, h: 3600000, d: 86400000 }[p.unidad ?? "d"];
  let t = Date.parse(h.at) + (p.antes ? -1 : 1) * (p.cuanto || 0) * u;
  if (p.unidad === "d" && /^\d{1,2}:\d{2}$/.test(p.hora ?? "")) {
    const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
    t = madrid(f, p.hora!);
  }
  if (n > 0 && p.repetir) t += n * Math.max(1, p.repetir.cada || 1) * { h: 3600000, d: 86400000, sem: 604800000 }[p.repetir.unidad ?? "d"];
  return new Date(t);
}
export async function leerPasosHechos(cid: string): Promise<PasoHecho[]> {
  const { data, error } = await supabase().from("mkt_com_pasos").select("paso_id,n,at,estado,hecho_at,error").eq("campana_id", cid).order("at");
  fallo(error);
  return (data ?? []) as PasoHecho[];
}
export async function leerSeries(eid: string): Promise<Serie[]> {
  const { data, error } = await supabase().from("mkt_com_series").select("*").eq("empresa_id", eid).order("nombre");
  fallo(error);
  return (data ?? []) as Serie[];
}
export async function crearSerie(eid: string, nombre: string): Promise<Serie> {
  const slug = `${slugDe(nombre)}-${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await supabase().from("mkt_com_series").insert({ empresa_id: eid, nombre: nombre.trim(), slug }).select("*").single();
  fallo(error);
  return data as Serie;
}
export async function duplicarCampana(eid: string, cid: string, dias: number, nombre: string): Promise<string> {
  const { data, error } = await supabase().rpc("mkt_com_duplicar", { eid, cid, dias, nuevo_nombre: nombre || null });
  fallo(error);
  return String(data);
}
export type Grupo = {
  id: string; empresa_id: string; campana_id: string | null; jid: string; numero: string | null; nombre: string | null; descripcion: string | null;
  invitacion: string | null; miembros: number; admin: boolean; cerrado: boolean; orden: number; origen: "vinculado" | "creado";
  lleno_at: string | null; vinculado_at: string | null; sincronizado_at: string | null;
  foto: string | null; info_at: string | null; fuera: boolean;
};
/** Automatización de una campaña (mkt_com_campanas.auto.reglas). */
export type Regla = {
  id: string; cuando: "entra" | "sale" | "lleno" | "fecha";
  accion: "etiqueta" | "webhook" | "privado" | "flujo" | "crear_grupo" | "cerrar" | "abrir" | "nombre" | "descripcion" | "foto";
  valor?: string; at?: string | null; activa?: boolean; hecho_at?: string | null;
  margen?: number; descripcion?: string; cerrar?: boolean; bloquear?: boolean; foto?: string;
  // privado al entrar
  via?: "cola" | "api"; numero?: string; espera_min?: number; por_hora?: number; por_dia?: number; horario?: boolean; plantilla?: string;
  // flujo al entrar: bienvenida → si contesta, respuesta; si no, repesca (lo ejecuta mkt-comunidades/flujo.ts)
  tope_dia?: number; sin_nombre?: string; bienvenida?: MensajeFlujo; respuesta?: MensajeFlujo[]; repesca?: MensajeFlujo[];
};
/** Mensaje de un flujo. Sin respuesta de la persona, WhatsApp solo deja mandar plantillas aprobadas. */
export type MensajeFlujo = {
  id: string; tipo: "plantilla" | "texto"; plantilla?: string; idioma?: string; valores?: string[]; texto?: string;
  ruta?: string | null; mime?: string | null; archivo?: string | null; espera_min?: number; horas?: number;
};
export type ResumenFlujo = { entraron: number; escritos: number; respondieron: number; esperando: number; fallidos: number; fallo: string | null };
export async function leerFlujos(cid: string): Promise<Record<string, ResumenFlujo>> {
  const { data, error } = await supabase().rpc("mkt_com_flujos_resumen", { cid });
  fallo(error);
  return (data ?? {}) as Record<string, ResumenFlujo>;
}
export const probarFlujo = (eid: string, campana: string, regla: string, tel: string) => accion<{ ok: boolean }>("probar_flujo", { empresa: eid, campana, regla, tel });
export type NumeroTodo = { numero: string; nombre: string; modo: string; plantilla: string; /** Tiene la función Comunidades (Configuración › Números de WhatsApp). */ apto: boolean };
export async function leerTodosNumeros(eid: string): Promise<NumeroTodo[]> {
  const [r, uso] = await Promise.all([accion<{ numeros: Omit<NumeroTodo, "apto">[] }>("numeros", { empresa: eid }), leerNumerosUso(eid).catch(() => [])]);
  return r.numeros.map((n) => ({ ...n, apto: uso.find((u) => u.numero === n.numero)?.funciones.includes("comunidades") ?? true }));
}
/** Los que se ofrecen: los que tienen la función y los que ya estaban elegidos. */
export const ofrecidos = (l: NumeroTodo[], ...elegidos: (string | null | undefined)[]) => l.filter((n) => n.apto || elegidos.includes(n.numero));
/** Privados de una campaña por regla y estado. */
export async function leerPrivados(cid: string): Promise<Record<string, Record<string, number>>> {
  const { data, error } = await supabase().from("mkt_com_privados").select("regla_id,estado").eq("campana_id", cid).limit(5000);
  fallo(error);
  const r: Record<string, Record<string, number>> = {};
  for (const x of data ?? []) { r[x.regla_id] ??= {}; r[x.regla_id][x.estado] = (r[x.regla_id][x.estado] ?? 0) + 1; }
  return r;
}
export const reglasDe = (c: Campana): Regla[] => (Array.isArray((c.auto as { reglas?: unknown })?.reglas) ? (c.auto as { reglas: Regla[] }).reglas : []);
export type Enlace = { id: string; campana_id: string; origen: string; slug: string; created_at: string };
export type MsgPlantilla = { id: string; hito: string; offset_min: number; tipo: TipoEnvio; texto: string; media_ruta?: string | null; mime?: string | null };
export type Plantilla = { id: string; empresa_id: string; nombre: string; tipo: TipoCampana; hitos: Hito[]; variables: string[]; mensajes: MsgPlantilla[] };
export type TipoEnvio = "texto" | "imagen" | "video" | "audio";
export type Envio = {
  id: string; empresa_id: string; campanas: string[]; grupos: string[] | null; tipo: TipoEnvio; texto: string | null; media_ruta: string | null; mime: string | null;
  programado_at: string | null; hito: string | null; offset_min: number | null; motivo: string | null;
  estado: "borrador" | "programado" | "enviando" | "enviado" | "con_fallos" | "cancelado"; total: number; enviados: number; fallidos: number; created_at: string;
};
export type NumeroWA = { numero: string; nombre: string | null; telefono: string | null; principal: boolean; estado: string; error: string | null; comprobado_at: string | null };
export type Auto = {
  entrar: { marcar: boolean };
  salir: { accion: "nada" | "etiqueta"; etiqueta: string; antes_de: string };
  mover: { congelar: boolean };
};
export type Ajustes = {
  empresa_id: string; pausa_min: number; pausa_max: number; max_por_minuto: number; tope: number; aviso_huecos: number; ventana_baja_min: number;
  alerta_webhook: string | null; privado_activo: boolean; privado_por_minuto: number; auto: Auto; base_url: string; salud_at: string | null;
};
export type Alerta = { id: number; nivel: "info" | "aviso" | "error"; tipo: string; texto: string; datos: Record<string, unknown>; visto: boolean; at: string };
export type Metricas = {
  clics: number; entradas: number; bajas: number; activos: number; iniciales: number; clic_entrada: number | null; retencion: number | null;
  clics_mensajes: number; agendas: number; ventas: number; importe: number; grupos: number; huecos: number; congelada?: boolean;
};
export type Embudo = {
  metricas: Metricas;
  hitos: { hito: string; nombre: string; at: string; activos: number; entradas: number; bajas: number; retencion: number | null }[];
  origenes: { origen: string; clics: number; entradas: number }[];
  envios: { id: string; tipo: TipoEnvio; texto: string; programado_at: string | null; estado: string; motivo: string | null; entregados: number; fallidos: number; clics: number; bajas: number; miembros: number }[];
  top_ctr: { id: string; texto: string; tipo: TipoEnvio; programado_at: string; ctr: number }[];
  top_bajas: { id: string; texto: string; tipo: TipoEnvio; programado_at: string; bajas: number; tasa: number }[];
  dias: { dia: string; altas: number; bajas: number }[];
  iniciales: number;
};

export const AUTO_DEF: Auto = { entrar: { marcar: true }, salir: { accion: "etiqueta", etiqueta: "rescate-email", antes_de: "" }, mover: { congelar: true } };
export const BASE = typeof window !== "undefined" ? window.location.origin : "https://team.fitmanpower.com";
export const enlaceCampana = (slug: string) => `${BASE}/wa/${slug}`;
export const slugDe = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "campana";
export const claveDe = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "hito";

async function accion<T>(a: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().functions.invoke(`mkt-comunidades?accion=${a}`, { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

// ─────────────────────────────── lectura
export async function leerCampanas(eid: string): Promise<Campana[]> {
  const { data, error } = await supabase().from("mkt_com_campanas").select("*").eq("empresa_id", eid).order("created_at", { ascending: false });
  fallo(error);
  return ordenar((data ?? []).map((c) => ({ ...c, hitos: Array.isArray(c.hitos) ? c.hitos : [], variables: c.variables ?? {}, secuencia: Array.isArray(c.secuencia) ? c.secuencia : [] })) as Campana[]);
}
export type Carpeta = { id: string; nombre: string };
export async function leerCarpetas(eid: string): Promise<Carpeta[]> {
  const { data, error } = await supabase().from("mkt_com_carpetas").select("id,nombre").eq("empresa_id", eid).order("nombre");
  fallo(error);
  return (data ?? []) as Carpeta[];
}
export async function leerGrupos(eid: string): Promise<Grupo[]> {
  const { data, error } = await supabase().from("mkt_com_grupos").select("*").eq("empresa_id", eid).order("orden").order("nombre").limit(2000);
  fallo(error);
  return (data ?? []) as Grupo[];
}
export async function leerEnlaces(cid: string): Promise<Enlace[]> {
  const { data, error } = await supabase().from("mkt_com_enlaces").select("*").eq("campana_id", cid).order("created_at");
  fallo(error);
  return (data ?? []) as Enlace[];
}
export async function leerPlantillas(eid: string): Promise<Plantilla[]> {
  const { data, error } = await supabase().from("mkt_com_plantillas").select("*").eq("empresa_id", eid).order("nombre");
  fallo(error);
  return (data ?? []).map((p) => ({ ...p, hitos: p.hitos ?? [], variables: p.variables ?? [], mensajes: p.mensajes ?? [] })) as Plantilla[];
}
export async function leerEnvios(eid: string, limite = 200, campana?: string): Promise<Envio[]> {
  let q = supabase().from("mkt_com_envios").select("*").eq("empresa_id", eid);
  if (campana) q = q.contains("campanas", [campana]);
  const { data, error } = await q.order("programado_at", { ascending: false, nullsFirst: true }).limit(limite);
  fallo(error);
  return (data ?? []) as Envio[];
}
export async function leerAjustes(eid: string): Promise<Ajustes> {
  const { data, error } = await supabase().from("mkt_com_ajustes").select("*").eq("empresa_id", eid).maybeSingle();
  fallo(error);
  if (data) return { ...data, auto: { ...AUTO_DEF, ...(data.auto ?? {}) } } as Ajustes;
  const { data: n, error: e2 } = await supabase().from("mkt_com_ajustes").insert({ empresa_id: eid }).select("*").single();
  fallo(e2);
  return { ...n, auto: { ...AUTO_DEF, ...(n.auto ?? {}) } } as Ajustes;
}
export async function leerAlertas(eid: string, todas = false): Promise<Alerta[]> {
  let q = supabase().from("mkt_com_log").select("id,nivel,tipo,texto,datos,visto,at").eq("empresa_id", eid).order("at", { ascending: false }).limit(todas ? 300 : 30);
  if (!todas) q = q.neq("nivel", "info").eq("visto", false);
  const { data, error } = await q;
  fallo(error);
  return (data ?? []) as Alerta[];
}
export async function marcarVistas(ids: number[]) {
  if (!ids.length) return;
  const { error } = await supabase().from("mkt_com_log").update({ visto: true }).in("id", ids);
  fallo(error);
}
export async function leerMetricas(eid: string, ids: string[]): Promise<Record<string, Metricas>> {
  if (!ids.length) return {};
  const { data, error } = await supabase().rpc("mkt_com_metricas", { eid, cids: ids });
  fallo(error);
  return (data ?? {}) as Record<string, Metricas>;
}
export async function leerEmbudo(eid: string, cid: string): Promise<Embudo | null> {
  const { data, error } = await supabase().rpc("mkt_com_embudo", { eid, cid });
  fallo(error);
  return data as Embudo | null;
}
export type FilaCola = {
  id: number; grupo_id: string | null; estado: "pendiente" | "enviando" | "enviado" | "fallido" | "revisar" | "cancelado"; intentos: number; error: string | null;
  enviado_at: string | null; proximo_at: string | null; mid: string | null; mid_texto?: string | null; comprobar?: boolean; manual_at?: string | null;
};
export async function leerCola(envio: string): Promise<FilaCola[]> {
  const { data, error } = await supabase().from("mkt_com_cola").select("*").eq("envio_id", envio).order("id");
  fallo(error);
  return (data ?? []) as FilaCola[];
}

// ─────────────────────────────── escritura
export async function guardarCampana(c: Partial<Campana> & { empresa_id: string }): Promise<Campana> {
  const { id, created_at: _c, congelada_at: _g, ...resto } = c;
  const fila = { ...resto, updated_at: new Date().toISOString() };
  const { data, error } = id
    ? await supabase().from("mkt_com_campanas").update(fila).eq("id", id).select("*").single()
    : await supabase().from("mkt_com_campanas").insert(fila).select("*").single();
  fallo(error);
  return data as Campana;
}
/** Orden a mano: todas las campañas, de la primera a la última. */
export async function guardarOrden(eid: string, ids: string[]) { fallo((await supabase().rpc("mkt_com_ordenar", { eid, ids })).error); }
/** Sin id, la crea. Devuelve su id. */
export async function guardarCarpeta(eid: string, nombre: string, id?: string): Promise<string> {
  const t = supabase().from("mkt_com_carpetas"), d = { nombre: nombre.trim().slice(0, 60) };
  const { data, error } = await (id ? t.update(d).eq("id", id) : t.insert({ ...d, empresa_id: eid })).select("id");
  fallo(error);
  if (!data?.length) throw new Error("No se ha guardado: recarga la página y prueba otra vez.");
  return data[0].id as string;
}
/** Sus campañas quedan sin carpeta. */
export async function borrarCarpeta(id: string) { fallo((await supabase().from("mkt_com_carpetas").delete().eq("id", id)).error); }
export async function borrarCampana(id: string) {
  const { error } = await supabase().from("mkt_com_campanas").delete().eq("id", id);
  fallo(error);
}
export async function guardarGrupo(id: string, cambios: Partial<Pick<Grupo, "campana_id" | "orden" | "numero">>) {
  const { error } = await supabase().from("mkt_com_grupos").update(cambios).eq("id", id);
  fallo(error);
}
export async function crearEnlace(eid: string, c: Campana, origen: string): Promise<Enlace> {
  const slug = `${c.slug}-${slugDe(origen)}`.slice(0, 80);
  const { data, error } = await supabase().from("mkt_com_enlaces").insert({ empresa_id: eid, campana_id: c.id, origen: origen.trim(), slug }).select("*").single();
  fallo(error);
  return data as Enlace;
}
export async function borrarEnlace(id: string) {
  const { error } = await supabase().from("mkt_com_enlaces").delete().eq("id", id);
  fallo(error);
}
export async function guardarPlantilla(p: Partial<Plantilla> & { empresa_id: string }): Promise<Plantilla> {
  const { id, ...resto } = p;
  const fila = { ...resto, updated_at: new Date().toISOString() };
  const { data, error } = id
    ? await supabase().from("mkt_com_plantillas").update(fila).eq("id", id).select("*").single()
    : await supabase().from("mkt_com_plantillas").insert(fila).select("*").single();
  fallo(error);
  return data as Plantilla;
}
export async function borrarPlantilla(id: string) {
  const { error } = await supabase().from("mkt_com_plantillas").delete().eq("id", id);
  fallo(error);
}
export async function guardarEnvio(e: Partial<Envio> & { empresa_id: string }): Promise<Envio> {
  const { id, created_at: _c, total: _t, enviados: _e, fallidos: _f, ...resto } = e;
  const { data, error } = id
    ? await supabase().from("mkt_com_envios").update(resto).eq("id", id).select("*").single()
    : await supabase().from("mkt_com_envios").insert(resto).select("*").single();
  fallo(error);
  return data as Envio;
}
export async function cancelarEnvio(id: string) {
  const { error } = await supabase().from("mkt_com_envios").update({ estado: "cancelado" }).eq("id", id).in("estado", ["programado", "borrador", "enviando"]);
  fallo(error);
}
export async function guardarAjustes(a: Partial<Ajustes> & { empresa_id: string }) {
  const { salud_at: _s, ...resto } = a;
  const { error } = await supabase().from("mkt_com_ajustes").update({ ...resto, updated_at: new Date().toISOString() }).eq("empresa_id", a.empresa_id);
  fallo(error);
}
export async function generarSecuencia(eid: string, cid: string): Promise<number> {
  const { data, error } = await supabase().rpc("mkt_com_generar_secuencia", { eid, cid });
  fallo(error);
  return Number(data ?? 0);
}

// ─────────────────────────────── WhatsApp (función)
export const estadoNumeros = (eid: string) => accion<{ numeros: NumeroWA[] }>("estado", { empresa: eid }).then((r) => r.numeros);
export const sincronizarGrupos = (eid: string, numero?: string) =>
  accion<{ grupos: number; nuevos: number; pendientes: number; errores: string[] }>("sincronizar", { empresa: eid, numero });
type Res = { resultado: { id: string; ok: boolean; error?: string }[] };
/** Importa grupos a una campaña de 15 en 15 (cada grupo pide su enlace y sus miembros a WhatsApp, con pausas). */
export async function vincularGrupos(eid: string, campana: string, grupos: string[], progreso?: (hechos: number) => void) {
  const out: Res["resultado"] = [];
  for (let i = 0; i < grupos.length; i += 15) {
    out.push(...(await accion<Res>("vincular", { empresa: eid, campana, grupos: grupos.slice(i, i + 15) })).resultado);
    progreso?.(out.length);
  }
  return out;
}
export const crearGrupos = (eid: string, campana: string, nombre: string, descripcion: string, cantidad: number, ajustes: { cerrar?: boolean; bloquear?: boolean; foto?: string } = {}) =>
  accion<{ creados: string[] }>("crear_grupo", { empresa: eid, campana, nombre, descripcion, cantidad, ...ajustes }).then((r) => r.creados);
/** Cambia varios grupos a la vez, de 25 en 25 (con pausas entre grupo y grupo para no bloquear el número). */
export async function cambioMasivo(eid: string, grupos: string[], cambios: { nombre?: string; descripcion?: string; foto?: string; cerrar?: boolean; bloquear?: boolean }, progreso?: (hechos: number) => void) {
  const out: Res["resultado"] = [];
  for (let i = 0; i < grupos.length; i += 25) {
    out.push(...(await accion<Res>("masivo", { empresa: eid, grupos: grupos.slice(i, i + 25), ...cambios })).resultado);
    progreso?.(out.length);
  }
  return out;
}

/** Ajustes de los grupos de una campaña (se guardan en campana.auto.grupo). */
export type CfgGrupo = { nombre?: string; descripcion?: string; foto?: string | null; cerrar?: boolean; bloquear?: boolean; auto_crear?: boolean; margen?: number; cantidad?: number;
  reserva?: number; creador?: string | null; emisores?: string[] };
/** Crea ya los grupos que falten para tener el que se llena + los de reserva. */
export const reponerGrupos = (eid: string, campana: string) => accion<{ creados: string[] }>("reponer", { empresa: eid, campana }).then((r) => r.creados);
/** Evento a Meta cuando alguien entra en un grupo de la campaña (se guarda en campana.auto.meta). origenes: ids de enlace o «principal»; vacío = todos. */
export type CfgMeta = { activo?: boolean; pixel_id?: string; evento?: string; valor?: number | null; test_code?: string; origenes?: string[] };
export const cfgMeta = (c: Campana): CfgMeta => (c.auto?.meta && typeof c.auto.meta === "object" ? c.auto.meta : {}) as CfgMeta;
export const probarMeta = (eid: string, campana: string) => accion<{ ok: boolean }>("probar_meta", { empresa: eid, campana });
/** Métricas por enlace: clics, entradas, siguen en el grupo, agendas, ventas y eventos mandados a Meta. */
export type Origen = { id: string; origen: string; principal: boolean; clics: number; entradas: number; siguen: number; agendas: number; ventas: number; meta_ok: number; meta_error: number };
export async function leerOrigenes(eid: string, cid: string): Promise<Origen[] | null> {
  const { data, error } = await supabase().rpc("mkt_com_origenes", { eid, cid });
  if (error) return null; // aún sin la función nueva en la base de datos
  return (data ?? []) as Origen[];
}
export const cfgGrupo = (c: Campana): CfgGrupo => (c.auto?.grupo && typeof c.auto.grupo === "object" ? c.auto.grupo : {}) as CfgGrupo;

/** Variables que se pueden usar en mensajes, nombres y descripciones: {{campana}}, {{fecha_…}}/{{hora_…}} de cada fecha clave y las propias. */
export function varsCampana(c: Campana): { k: string; v: string; auto: boolean; embudo?: boolean }[] {
  const out: { k: string; v: string; auto: boolean; embudo?: boolean }[] = [{ k: "campana", v: c.nombre, auto: true }];
  for (const h of c.hitos ?? []) {
    if (!h.k || !h.at || isNaN(Date.parse(h.at))) continue;
    const p = Object.fromEntries(new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(h.at)).map((x) => [x.type, x.value]));
    out.push({ k: `fecha_${h.k}`, v: `${p.weekday} ${p.day} de ${p.month}`, auto: true }, { k: `hora_${h.k}`, v: `${p.hour}:${p.minute}`, auto: true });
  }
  for (const [k, v] of Object.entries(c.variables ?? {})) {
    const i = out.findIndex((x) => x.k === k), x = { k, v: String(v), auto: false, embudo: heredada(c, k) };
    if (i < 0) out.push(x); else out[i] = x;
  }
  return out;
}
export const renovarInvitacion = (eid: string, grupo: string, nueva = false) => accion<{ invitacion: string | null }>("invitacion", { empresa: eid, grupo, nueva });
export const moverGrupos = (eid: string, grupos: string[], destino: string, congelar: boolean, transicion: { nombre?: string; descripcion?: string; mensaje?: string }) =>
  accion<{ movidos: number }>("mover", { empresa: eid, grupos, destino, congelar, transicion });
/** Vuelve a enviar a un grupo. Antes mira si ya llegó (ya) y, si no se puede saber, devuelve la duda en vez de reenviar. */
export const reintentar = (eid: string, cola: number, forzar = false) => accion<{ ok: boolean; ya?: boolean; duda?: string }>("reintentar", { empresa: eid, cola, forzar });
export const marcarEnviado = (eid: string, cola: number) => accion<{ ok: boolean }>("marcar_enviado", { empresa: eid, cola });
export const probarAlerta = (eid: string) => accion<{ ok: boolean }>("probar_alerta", { empresa: eid });
export const verMedia = (eid: string, ruta: string) => accion<{ url: string }>("ver_media", { empresa: eid, ruta }).then((r) => r.url);
/** Sube un archivo (audio, imagen, vídeo) para un envío y devuelve su ruta en el almacén privado. */
export async function subirArchivo(eid: string, archivo: Blob, nombre: string, tipo?: "audio"): Promise<string> {
  const { ruta, token } = await accion<{ ruta: string; token: string }>("subida", { empresa: eid, nombre, tipo });
  const { error } = await supabase().storage.from("mkt-wa").uploadToSignedUrl(ruta, token, archivo, { contentType: archivo.type || undefined });
  fallo(error);
  return ruta;
}
/** Sube una nota de voz: la deja en OGG/Opus (si no lo estaba ya) y guarda esa versión, que es la que se manda. */
export async function subirNotaDeVoz(eid: string, archivo: Blob, nombre: string, progreso?: (p: number) => void): Promise<string> {
  return subirArchivo(eid, await aNotaDeVoz(archivo, progreso), nombre, "audio");
}

// ─────────────────────────────── utilidades de vista
export const pct = (x: number | null | undefined) => (x == null || !isFinite(x) ? "—" : `${(Math.round(x * 1000) / 10).toLocaleString("es-ES")} %`);
export const num = (x: number | null | undefined) => (x == null ? "—" : x.toLocaleString("es-ES"));
export const fechaHora = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
/** «-2 h de Clase 1», «+15 min de Apertura». */
export function desfase(min: number, hito: string) {
  const s = min < 0 ? "−" : "+", a = Math.abs(min);
  const t = a === 0 ? "a la hora" : a % 1440 === 0 ? `${s}${a / 1440} d` : a % 60 === 0 ? `${s}${a / 60} h` : `${s}${a} min`;
  return `${t} de ${hito}`;
}
/** Tope de la campaña (el suyo o el de ajustes). */
export const topeDe = (c: Campana, a: Ajustes | null) => c.tope ?? a?.tope ?? 850;
