// Lectura y guardado de los emails masivos desde el panel (tablas mkt_em_*, función mkt-emails).
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import type { Bloque } from "./email";

export type EstadoCampana = "borrador" | "programada" | "enviando" | "pausada" | "enviada" | "cancelada";
export type Campana = {
  id: string; empresa_id: string; nombre: string; asunto: string; previo: string; bloques: Bloque[]; listas: string[]; segmento: "todos" | "activos"; segmento_id: string | null; secuencia_id: string | null; /** Newsletter: embudo del que salen las fechas y variables. */ embudo_id?: string | null;
  estado: EstadoCampana; programada_at: string | null; enlaces: string[] | null; created_at: string; terminada_at: string | null;
  total: number; enviados: number; entregados: number; abiertos: number; clics: number; rebotes: number; quejas: number; bajas: number; fallidos: number; whatsapps: number;
};
export type Lista = { id: string; nombre: string; formularios: string[]; total: number; activos: number };
export type Contacto = { id: string; email: string; nombre: string | null; estado: "activo" | "baja" | "rebote" | "queja" | "dormido"; motivo: string | null; listas: string[]; etiquetas: string[]; sin_abrir: number; origen: string | null; enviado_at: string | null; abierto_at: string | null; clic_at: string | null; created_at: string };
export type Ses = { region?: string; produccion?: boolean; envio?: boolean; revision?: string | null; max24?: number; ritmo?: number; plan?: string | null; dominio_ok?: boolean; mailfrom_ok?: boolean; dmarc_ok?: boolean };
export type Ajustes = {
  dominio: string | null; remitente: string; usuario: string; responder_a: string | null; direccion: string; objetivo: number; calentar: boolean;
  hora_desde: number; hora_hasta: number; listo: boolean; avisos_ok: boolean; ses: Ses; pausado_motivo: string | null;
  limpieza?: { auto: boolean; n: number; dias: number };
};
export type Dns = { tipo: string; nombre: string; valor: string; prioridad?: number; ok: boolean };
export type Estado = { conectado: boolean; dns: Dns[]; ajustes: Ajustes };
export type Resumen = { cupo: number; hueco: number; pendientes: number; contactos: Partial<Record<Contacto["estado"], number>> | null };
export type Dia = { dia: string; cupo: number; enviados: number; rebotes: number; quejas: number };

const sb = () => supabase();
export const nf = (n: number) => n.toLocaleString("es-ES");
export const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toLocaleString("es-ES", { maximumFractionDigits: a / b < 0.01 ? 2 : 1 })} %` : "–");
export const fecha = (s: string) => new Date(s).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Las fechas se escriben y se ven siempre en hora de España, esté donde esté quien usa la app. */
export function isoAMadrid(iso: string): string { return new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(" ", "T"); }
export function madridAIso(local: string): string {
  const u = Date.parse(`${local}:00Z`), desfase = (t: number) => Date.parse(`${isoAMadrid(new Date(t).toISOString())}:00Z`) - Math.floor(t / 60000) * 60000;
  return new Date(u - desfase(u - desfase(u))).toISOString();
}

export async function llamar<T>(accion: string, eid: string, cuerpo: object = {}): Promise<T> {
  const { data, error } = await sb().functions.invoke(`mkt-emails?accion=${accion}`, { body: { empresa: eid, ...cuerpo } });
  if (error) throw new Error("No se pudo hablar con el servidor de emails. Prueba otra vez.");
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export async function leerCampanas(eid: string): Promise<Campana[]> {
  const q = () => sb().from("mkt_em_campanas").select("*").eq("empresa_id", eid).order("created_at", { ascending: false }).limit(200);
  let { data, error } = await q().is("secuencia_id", null);
  if (error?.code === "42703") ({ data, error } = await q());   // recién publicada: la web llega un par de minutos antes que la columna
  fallo(error); return (data ?? []) as Campana[];
}
export async function leerCampana(id: string): Promise<Campana | null> {
  const { data, error } = await sb().from("mkt_em_campanas").select("*").eq("id", id).maybeSingle();
  fallo(error); return data as Campana | null;
}
export async function crearCampana(eid: string, c: Partial<Pick<Campana, "nombre" | "asunto" | "previo" | "bloques" | "listas" | "segmento" | "segmento_id" | "secuencia_id">> & { nombre: string }): Promise<string> {
  const { data, error } = await sb().from("mkt_em_campanas").insert({ empresa_id: eid, ...c }).select("id").single();
  fallo(error); return (data as { id: string }).id;
}
export async function guardarCampana(id: string, c: Partial<Pick<Campana, "nombre" | "asunto" | "previo" | "bloques" | "listas" | "segmento" | "segmento_id" | "embudo_id">>) {
  const { data, error } = await sb().from("mkt_em_campanas").update({ ...c, updated_at: new Date().toISOString() }).eq("id", id).select("id");
  fallo(error);
  if (!data?.length) throw new Error("Este email ya no se puede editar (está en marcha o no tienes permiso).");
}
export async function borrarCampana(id: string) { const { error } = await sb().from("mkt_em_campanas").delete().eq("id", id); fallo(error); }
export async function programar(id: string, cuando?: string) { const { error } = await sb().rpc("mkt_em_programar", { cid: id, ...(cuando ? { cuando } : {}) }); fallo(error); }
export async function accionCampana(id: string, accion: "pausar" | "reanudar" | "cancelar" | "borrador") { const { error } = await sb().rpc("mkt_em_accion", { cid: id, accion }); fallo(error); }
export async function clicsDe(id: string): Promise<Map<number, number>> {
  const { data } = await sb().from("mkt_em_clics").select("n,clics").eq("campana_id", id);
  return new Map(((data ?? []) as { n: number; clics: number }[]).map((x) => [x.n, x.clics]));
}
export type Persona = {
  id: number; estado: string; enviado_at: string | null; entregado_at: string | null; abierto_at: string | null; clic_at: string | null; clicados: number[];
  wa_clic_at: string | null; wa_at: string | null; persona_id: string | null; rebote: string | null; queja_at: string | null; baja_at: string | null; error: string | null;
  contacto: { email: string; nombre: string | null } | null;
};
export const FILTROS = [
  { k: "wa_at", t: "Escribieron por WhatsApp" }, { k: "wa_no", t: "Pulsaron WhatsApp y no escribieron" }, { k: "clic_at", t: "Hicieron clic" }, { k: "abierto_at", t: "Abrieron" },
  { k: "rebote_at", t: "Rebotaron" }, { k: "baja_at", t: "Se dieron de baja" }, { k: "queja_at", t: "Marcaron spam" }, { k: "fallo", t: "No salieron" },
];
/** Quién hizo qué en una campaña. */
export async function leerPersonas(cid: string, filtro: string, pagina: number): Promise<{ filas: Persona[]; total: number }> {
  let q = sb().from("mkt_em_cola").select("id,estado,enviado_at,entregado_at,abierto_at,clic_at,clicados,wa_clic_at,wa_at,persona_id,rebote,queja_at,baja_at,error,contacto:mkt_em_contactos(email,nombre)", { count: "exact" }).eq("campana_id", cid);
  if (filtro === "wa_no") q = q.not("wa_clic_at", "is", null).is("wa_at", null);
  else if (filtro === "fallo") q = q.in("estado", ["fallido", "revisar", "omitido"]);
  else q = q.not(filtro, "is", null);
  const orden = filtro === "wa_no" ? "wa_clic_at" : filtro === "fallo" ? "id" : filtro;
  const { data, error, count } = await q.order(orden, { ascending: false }).range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);
  fallo(error); return { filas: (data ?? []) as unknown as Persona[], total: count ?? 0 };
}
export async function contar(eid: string, ls: string[], seg: string, sg: string | null = null): Promise<number> {
  if (!ls.length && !sg) return 0;
  const { data, error } = await sb().rpc("mkt_em_contar_seg", { eid, ls, seg, sg }); fallo(error); return Number(data ?? 0);
}

export async function leerListas(eid: string): Promise<Lista[]> {
  const [l, n] = await Promise.all([sb().from("mkt_em_listas").select("id,nombre,formularios").eq("empresa_id", eid).order("nombre"), sb().rpc("mkt_em_listas_cuenta", { eid })]);
  fallo(l.error); fallo(n.error);
  const m = new Map(((n.data ?? []) as { lista: string; total: number; activos: number }[]).map((x) => [x.lista, x]));
  return ((l.data ?? []) as Lista[]).map((x) => ({ ...x, total: Number(m.get(x.id)?.total ?? 0), activos: Number(m.get(x.id)?.activos ?? 0) }));
}
export async function crearLista(eid: string, nombre: string): Promise<string> {
  const { data, error } = await sb().from("mkt_em_listas").insert({ empresa_id: eid, nombre: nombre.trim() }).select("id").single();
  fallo(error); return (data as { id: string }).id;
}
export async function guardarLista(id: string, c: { nombre?: string; formularios?: string[] }) { const { error } = await sb().from("mkt_em_listas").update(c).eq("id", id); fallo(error); }
export async function borrarLista(eid: string, lista: string) { const { error } = await sb().rpc("mkt_em_borrar_lista", { eid, lista }); fallo(error); }
export async function leerFormularios(eid: string): Promise<{ id: string; nombre: string }[]> {
  const { data } = await sb().from("mkt_frm_formularios").select("id,nombre").eq("empresa_id", eid).order("nombre");
  return (data ?? []) as { id: string; nombre: string }[];
}

export const POR_PAGINA = 50;
export async function leerContactos(eid: string, f: { lista?: string; estado?: string; etiqueta?: string; buscar?: string; pagina: number }): Promise<{ filas: Contacto[]; total: number }> {
  let q = sb().from("mkt_em_contactos").select("id,email,nombre,estado,motivo,listas,etiquetas,sin_abrir,origen,enviado_at,abierto_at,clic_at,created_at", { count: "exact" }).eq("empresa_id", eid);
  if (f.lista) q = q.contains("listas", [f.lista]);
  if (f.estado) q = q.eq("estado", f.estado);
  if (f.etiqueta) q = q.contains("etiquetas", [f.etiqueta]);
  const b = (f.buscar ?? "").trim().toLowerCase().replace(/[%_\\]/g, "\\$&");
  if (b) q = q.ilike("email", `%${b}%`);
  const { data, error, count } = await q.order("created_at", { ascending: false }).order("id").range(f.pagina * POR_PAGINA, f.pagina * POR_PAGINA + POR_PAGINA - 1);
  fallo(error); return { filas: (data ?? []) as Contacto[], total: count ?? 0 };
}
export async function accionContacto(eid: string, ids: string[], accion: "quitar_lista" | "baja" | "reactivar", lista?: string) {
  const { error } = await sb().rpc("mkt_em_contacto_accion", { eid, ids, accion, ...(lista ? { lista } : {}) }); fallo(error);
}
export async function etiquetar(eid: string, ids: string[], etiqueta: string, poner: boolean) { const { error } = await sb().rpc("mkt_em_etiquetar", { eid, ids, etiqueta, poner }); fallo(error); }
export async function leerEtiquetas(eid: string): Promise<{ etiqueta: string; n: number }[]> { const { data, error } = await sb().rpc("mkt_em_etiquetas", { eid }); fallo(error); return (data ?? []) as { etiqueta: string; n: number }[]; }

export type Limpieza = { dormibles: number; estados: Partial<Record<Contacto["estado"], number>> };
export async function leerLimpieza(eid: string, n: number, dias: number): Promise<Limpieza> { const { data, error } = await sb().rpc("mkt_em_limpieza", { eid, n, dias }); fallo(error); return data as Limpieza; }
export async function limpiar(eid: string, n: number, dias: number): Promise<number> { const { data, error } = await sb().rpc("mkt_em_limpiar", { eid, n, dias }); fallo(error); return Number(data ?? 0); }
export async function despertar(eid: string): Promise<number> { const { data, error } = await sb().rpc("mkt_em_despertar", { eid }); fallo(error); return Number(data ?? 0); }
export async function limpiezaAuto(eid: string, activa: boolean, n: number, dias: number) { const { error } = await sb().rpc("mkt_em_limpieza_auto", { eid, activa, n, dias }); fallo(error); }

export type ResultadoImportar = { recibidos: number; validos: number; nuevos: number; excluidos: number };
export async function importar(eid: string, lista: string, filas: FilaCsv[], origen: string, progreso: (p: number) => void): Promise<ResultadoImportar> {
  const t: ResultadoImportar = { recibidos: 0, validos: 0, nuevos: 0, excluidos: 0 };
  for (let i = 0; i < filas.length; i += 2000) {
    const { data, error } = await sb().rpc("mkt_em_importar", { eid, lista, filas: filas.slice(i, i + 2000), p_origen: origen });
    if (error) throw new Error(`${error.message}${i ? ` (los primeros ${nf(i)} sí han entrado; puedes repetir el archivo sin duplicar a nadie)` : ""}`);
    for (const k of Object.keys(t) as (keyof ResultadoImportar)[]) t[k] += Number(data[k] ?? 0);
    progreso(Math.min(1, (i + 2000) / filas.length));
  }
  return t;
}

export async function leerResumen(eid: string): Promise<Resumen> { const { data, error } = await sb().rpc("mkt_em_resumen", { eid }); fallo(error); return data as Resumen; }
export async function leerAjustes(eid: string): Promise<Ajustes | null> { const { data, error } = await sb().from("mkt_em_ajustes").select("*").eq("empresa_id", eid).maybeSingle(); fallo(error); return data as Ajustes | null; }
export async function leerDias(eid: string): Promise<Dia[]> { const { data, error } = await sb().from("mkt_em_dias").select("dia,cupo,enviados,rebotes,quejas").eq("empresa_id", eid).order("dia", { ascending: false }).limit(14); fallo(error); return (data ?? []) as Dia[]; }
export async function reanudarEnvios(eid: string) { const { error } = await sb().rpc("mkt_em_reanudar", { eid }); fallo(error); }

/** Días de envío que hacen falta para n emails con el cupo de hoy y la subida del 35 % diario (igual que mkt_em_cupo). */
export function diasPara(n: number, hoy: number, cupo: number, objetivo: number, calentar: boolean): number {
  let quedan = n - hoy, c = Math.max(cupo, 1), d = 1;
  while (quedan > 0 && d < 365) { if (calentar) c = Math.min(objetivo, Math.ceil(c * 1.35)); quedan -= c; d++; }
  return d;
}

export type FilaCsv = { email: string; nombre: string };
/** Lee un CSV (coma, punto y coma o tabulador, con o sin cabecera) o una lista de emails pegada. */
export function leerCsv(txt: string): FilaCsv[] {
  const s = txt.replace(/^\ufeff/, "");
  const primera = s.slice(0, s.search(/\r?\n|$/));
  const sep = [";", "\t", ","].map((x) => [x, primera.split(x).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const filas: string[][] = [];
  let fila: string[] = [], celda = "", dentro = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (dentro) { if (c === '"') { if (s[i + 1] === '"') { celda += '"'; i++; } else dentro = false; } else celda += c; }
    else if (c === '"' && !celda) dentro = true;
    else if (c === sep) { fila.push(celda); celda = ""; }
    else if (c === "\n") { fila.push(celda); filas.push(fila); fila = []; celda = ""; }
    else if (c !== "\r") celda += c;
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila); }
  if (!filas.length) return [];
  const cab = filas[0].map((x) => x.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  const conCabecera = !filas[0].some((x) => x.includes("@"));
  const cuerpo = conCabecera ? filas.slice(1) : filas;
  let iE = conCabecera ? cab.findIndex((x) => /e-?mail|correo/.test(x)) : -1;
  if (iE < 0) iE = (cuerpo.find((f) => f.some((x) => x.includes("@"))) ?? []).findIndex((x) => x.includes("@"));
  if (iE < 0) return [];
  const iN = conCabecera ? [/^(first name|nombre|nombre de pila|firstname|first_name)$/, /nombre|name/].map((re) => cab.findIndex((x) => re.test(x))).find((x) => x >= 0) ?? -1 : filas[0].length === 2 ? 1 - iE : -1;
  return cuerpo.map((f) => ({ email: (f[iE] ?? "").trim(), nombre: iN >= 0 ? (f[iN] ?? "").trim() : "" })).filter((f) => f.email);
}
