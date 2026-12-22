// Segmentos y secuencias desde el panel. El motor está en SQL (20261227_mkt_em_secuencias.sql).
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { leerCampanas, leerEtiquetas, leerFormularios, leerListas, POR_PAGINA, type Campana } from "./datos";
import { ESTADOS_LLAMADA, type Catalogo, type Reglas } from "./reglas";
import type { Evento } from "./email";

const sb = () => supabase();
export type Segmento = { id: string; nombre: string; reglas: Reglas };
export type VistaSegmento = { total: number; activos: number; ejemplos: { email: string; nombre: string | null; estado: string }[] };
export async function leerSegmentos(eid: string): Promise<Segmento[]> { const { data, error } = await sb().from("mkt_em_segmentos").select("id,nombre,reglas").eq("empresa_id", eid).order("nombre"); fallo(error); return (data ?? []) as Segmento[]; }
export async function guardarSegmento(eid: string, s: { id?: string; nombre: string; reglas: Reglas }): Promise<string> {
  const f = { nombre: s.nombre.trim(), reglas: s.reglas };
  const { data, error } = s.id ? await sb().from("mkt_em_segmentos").update(f).eq("id", s.id).select("id").single() : await sb().from("mkt_em_segmentos").insert({ empresa_id: eid, ...f }).select("id").single();
  fallo(error); return (data as { id: string }).id;
}
export async function borrarSegmento(sg: string) { const { error } = await sb().rpc("mkt_em_segmento_borrar", { sg }); fallo(error); }
export async function verSegmento(eid: string, rs: Reglas): Promise<VistaSegmento> { const { data, error } = await sb().rpc("mkt_em_segmento_ver", { eid, rs }); fallo(error); return data as VistaSegmento; }

export type Paso = { id: string } & (
  | { t: "email"; c: string; caduca?: number; siempre?: boolean }
  | { t: "espera"; modo: "tiempo"; n: number; u: "m" | "h" | "d" }
  | { t: "espera"; modo: "hora"; dias: number[]; hora: string }
  | { t: "espera"; modo: "fecha"; at: string }
  | { t: "espera"; modo: "evento"; min?: number; d?: number; hora?: string; /** Otra fecha del lanzamiento (clase_2, cierre…); sin ella, la primera clase. */ k?: string }
  | { t: "espera"; modo: "condicion"; reglas: Reglas; n: number; u: "m" | "h" | "d" }
  | { t: "si"; reglas: Reglas; si: Paso[]; no: Paso[] }
  | { t: "ab"; pct: number; si: Paso[]; no: Paso[] }
  | { t: "etiqueta"; op: "poner" | "quitar"; v: string; donde?: "crm" }
  | { t: "lista"; op: "poner" | "quitar"; v: string }
  | { t: "secuencia"; op: "entrar" | "salir"; v: string }
  | { t: "aviso"; v: string; texto: string }
  | { t: "webhook"; v: string }
  | { t: "ir"; v: string }
  | { t: "fin" }
);
export type Disparador = { t: "lista" | "etiqueta" | "formulario" | "cita" | "clic" | "abre" | "whatsapp" | "segmento"; v: string };
export type EstadoSecuencia = "borrador" | "activa" | "pausada" | "archivada";
export type Secuencia = { id: string; nombre: string; estado: EstadoSecuencia; disparadores: Disparador[]; reentrada: "una" | "evento" | "siempre"; salida: Reglas; eventos: Evento[]; horario: boolean; pasos: Paso[]; created_at: string; /** Embudo del que salen las fechas y variables. */ embudo_id?: string | null };
export type Editable = Pick<Secuencia, "nombre" | "disparadores" | "reentrada" | "salida" | "horario" | "pasos">;
const CAMPOS = "*";
export async function leerSecuencias(eid: string): Promise<Secuencia[]> { const { data, error } = await sb().from("mkt_em_secuencias").select(CAMPOS).eq("empresa_id", eid).neq("estado", "archivada").order("created_at", { ascending: false }); fallo(error); return (data ?? []) as Secuencia[]; }
export async function leerSecuencia(id: string): Promise<Secuencia | null> { const { data, error } = await sb().from("mkt_em_secuencias").select(CAMPOS).eq("id", id).maybeSingle(); fallo(error); return data as Secuencia | null; }
export async function crearSecuencia(eid: string, nombre: string): Promise<string> { const { data, error } = await sb().from("mkt_em_secuencias").insert({ empresa_id: eid, nombre }).select("id").single(); fallo(error); return (data as { id: string }).id; }
export async function guardarSecuencia(id: string, s: Partial<Editable>) {
  const { data, error } = await sb().from("mkt_em_secuencias").update({ ...s, updated_at: new Date().toISOString() }).eq("id", id).select("id");
  fallo(error); if (!data?.length) throw new Error("No tienes permiso para cambiar esta secuencia.");
}
export async function estadoSecuencia(sid: string, nuevo: "activa" | "pausada" | "archivada") { const { error } = await sb().rpc("mkt_em_sec_estado", { sid, nuevo }); fallo(error); }
export async function guardarEventos(sid: string, lista: Evento[], cambios: { de: string; a: string }[]) { const { error } = await sb().rpc("mkt_em_sec_eventos", { sid, lista, cambios }); fallo(error); }
export async function unirEmbudo(sid: string, embudo_id: string | null) { const { data, error } = await sb().from("mkt_em_secuencias").update({ embudo_id }).eq("id", sid).select("id"); fallo(error); if (!data?.length) throw new Error("No tienes permiso para cambiar esta secuencia."); }
export async function meter(sid: string, ls: string[], sg: string | null): Promise<number> { const { data, error } = await sb().rpc("mkt_em_meter", { sid, ls, sg }); fallo(error); return Number(data ?? 0); }
export async function sacar(sid: string, ids: number[]) { const { error } = await sb().rpc("mkt_em_sacar", { sid, ids }); fallo(error); }
export type Cuentas = { estados: Record<string, number>; pasos: Record<string, number> };
export async function leerCuentas(sid: string): Promise<Cuentas> { const { data, error } = await sb().rpc("mkt_em_sec_cuentas", { sid }); fallo(error); return data as Cuentas; }
export async function resumenSecuencias(eid: string): Promise<Map<string, { dentro: number; total: number; cumplidos: number }>> {
  const { data, error } = await sb().rpc("mkt_em_secs_resumen", { eid }); fallo(error);
  return new Map(((data ?? []) as { id: string; dentro: number; total: number; cumplidos: number }[]).map((x) => [x.id, x]));
}
export async function emailsDe(sid: string): Promise<Campana[]> { const { data, error } = await sb().from("mkt_em_campanas").select("*").eq("secuencia_id", sid).order("created_at"); fallo(error); return (data ?? []) as Campana[]; }
export type Inscrito = { id: number; estado: string; paso: string | null; espera: boolean; proximo_at: string; evento_at: string | null; entro_at: string; error: string | null; contacto: { email: string; nombre: string | null } | null };
export async function leerInscritos(sid: string, estado: string, pagina: number): Promise<{ filas: Inscrito[]; total: number }> {
  let q = sb().from("mkt_em_inscritos").select("id,estado,paso,espera,proximo_at,evento_at,entro_at,error,contacto:mkt_em_contactos(email,nombre)", { count: "exact" }).eq("secuencia_id", sid);
  if (estado) q = q.eq("estado", estado);
  const { data, error, count } = await q.order("entro_at", { ascending: false }).order("id").range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);
  fallo(error); return { filas: (data ?? []) as unknown as Inscrito[], total: count ?? 0 };
}

export async function leerCatalogo(eid: string): Promise<Catalogo> {
  const [l, e, c, f, s, g] = await Promise.all([leerListas(eid), leerEtiquetas(eid), leerCampanas(eid), leerFormularios(eid), leerSecuencias(eid), leerSegmentos(eid)]);
  const op = (x: { id: string; nombre: string }) => ({ v: x.id, t: x.nombre });
  return { listas: l.map(op), etiquetas: e.map((x) => ({ v: x.etiqueta, t: x.etiqueta })), emails: c.map(op), formularios: f.map(op), secuencias: s.map(op), segmentos: g.map(op), citas: ESTADOS_LLAMADA };
}
