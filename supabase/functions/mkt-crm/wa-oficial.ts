// Puerta de las demás funciones a mkt-wa-oficial, la única que envía por la API oficial de WhatsApp.
// Se copia tal cual en las funciones que la usan (npm run copiar-wa-oficial).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// deno-lint-ignore no-explicit-any
type Any = any;
export type Contenido =
  | { tipo: "texto"; texto: string }
  | { tipo: "media"; url: string; mime: string; nombre: string; texto: string; adjunto?: string; voz?: boolean }
  | { tipo: "plantilla"; nombre: string; idioma: string; valores: string[]; /** Vídeo, foto o PDF de las plantillas que lo llevan arriba. */ media?: { url: string; mime: string; nombre: string; adjunto?: string } | null };
export type EnvioOficial = {
  eid: string; numero: string; tel: string; contenido: Contenido;
  /** manual = una persona desde Conversaciones (con uid). Los demás son automáticos y en modo prueba tienen límites. */
  origen: "manual" | "calendarios" | "formularios" | "comunidades";
  uid?: string | null;
  /** Identifica el envío: si se repite la misma petición, no sale dos veces. */ clave: string;
  /** El texto lo ha escrito la IA. */ ia?: boolean;
  persona?: string | null; cita?: ({ mid: string } & Record<string, unknown>) | null;
  /** Automáticos fuera de las 24 h: plantilla distinta de la del número. */ plantilla?: string | null;
};
/** codigo «revisar»: no se sabe si salió. No hay que reintentarlo ni mandarlo por otro sitio. */
export type ResultadoOficial = { ok: boolean; error?: string; codigo?: string; mensaje?: Record<string, Any> };

export async function pedirOficial(db: SupabaseClient, accion: string, cuerpo: Record<string, unknown>, espera = 60000): Promise<Any> {
  const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/mkt-wa-oficial?accion=${accion}`, {
    method: "POST", headers: { "content-type": "application/json", "x-sync-key": String(k?.valor ?? "") }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(espera),
  });
  const j = await r.json().catch(() => null);
  if (!j || (r.status >= 500 && !j.codigo)) throw new Error(j?.error ?? `mkt-wa-oficial ${r.status}`);
  return j;
}
export async function enviarOficial(db: SupabaseClient, o: EnvioOficial): Promise<ResultadoOficial> {
  try { return await pedirOficial(db, "enviar", o); }
  catch (e) {
    console.error("wa oficial", o.origen, (e as Error).message);
    return { ok: false, codigo: "revisar", error: "No se sabe si salió: no hubo respuesta a tiempo. Compruébalo antes de volver a escribirle" };
  }
}
/** Aviso automático. true = enviado, o no se sabe: en los dos casos no hay que mandarlo otra vez. */
export async function avisoOficial(db: SupabaseClient, o: Omit<EnvioOficial, "clave" | "contenido"> & { clave?: string; texto: string; media?: { url: string; tipo: string; nombre?: string } | null }): Promise<ResultadoOficial> {
  const { texto, media, clave, ...resto } = o;
  const mime = { imagen: "image/jpeg", video: "video/mp4" }[media?.tipo ?? ""] ?? "application/octet-stream";
  const r = await enviarOficial(db, { ...resto, clave: clave ?? crypto.randomUUID(), contenido: media ? { tipo: "media", url: media.url, mime, nombre: media.nombre ?? "", texto } : { tipo: "texto", texto } });
  if (!r.ok) console.error("whatsapp oficial", o.origen, r.codigo, r.error);
  return r;
}
/** Números oficiales en modo prueba: ni IA ni automatizaciones. */
export async function enPrueba(db: SupabaseClient, eid?: string): Promise<Set<string>> {
  let q = db.from("mkt_wa_oficial").select("numero").eq("prueba", true);
  if (eid) q = q.eq("empresa_id", eid);
  const { data } = await q;
  return new Set(((data ?? []) as Any[]).map((x) => x.numero as string));
}
