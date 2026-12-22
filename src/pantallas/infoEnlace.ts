// Datos de una grabación compartida para la vista previa del enlace (WhatsApp, Telegram, email…): se piden en el servidor, sin sesión.
// Solo devuelve algo si la grabación tiene el enlace público activado (rpc mkt_pan_vista_previa y política de la miniatura).
import { createClient } from "@supabase/supabase-js";

export type InfoEnlace = { titulo: string; autor: string | null; duracion_s: number | null; descripcion: string | null; resumen: string | null; poster: string | null };

const anonimo = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

export async function infoEnlace(token: string): Promise<InfoEnlace | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  try {
    const { data } = await anonimo().rpc("mkt_pan_vista_previa", { p_token: token }).abortSignal(AbortSignal.timeout(4000));
    const f = (Array.isArray(data) ? data[0] : data) as InfoEnlace | undefined;
    return f ? { ...f, duracion_s: f.duracion_s == null ? null : Number(f.duracion_s) } : null;
  } catch { return null; }
}

/** La miniatura (jpg) de una grabación compartida. */
export async function miniaturaEnlace(ruta: string): Promise<Blob | null> {
  const { data } = await anonimo().storage.from("mkt-pantallas").download(ruta).catch(() => ({ data: null }));
  return data ?? null;
}
