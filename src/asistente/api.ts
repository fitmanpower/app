// Llamadas a la función mkt-asistente y tipos de la conversación (mismo formato que supabase/functions/mkt-asistente/modelo.ts).
import { supabase } from "@/lib/supabase";

export type Parte =
  | { t: "texto"; texto: string; oculto?: boolean }
  | { t: "llamada"; id: string; nombre: string; args: Record<string, unknown> }
  | { t: "resultado"; id: string; nombre: string; datos: unknown; error?: boolean };
export type Turno = { rol: "user" | "assistant"; partes: Parte[]; crudo?: unknown };
export type Llamada = Extract<Parte, { t: "llamada" }>;
export type Resultado = Extract<Parte, { t: "resultado" }>;
/** Llamada que espera al navegador: de la pantalla, o un cambio de datos (servidor) con lo que va a tocar. */
export type Pendiente = Llamada & { servidor?: boolean; vista?: { tabla: string; accion: string; filas: number; ejemplo: unknown[] } };
export type RespuestaHablar = { historial: Turno[]; pendientes?: Pendiente[]; parciales?: Resultado[]; modelo?: string;
  /** La IA aún no ha terminado (se le acabó el tiempo de esta llamada): el panel vuelve a llamar con este historial. */
  seguir?: boolean };
export type DefHerramienta = { nombre: string; descripcion: string; parametros: Record<string, unknown> };

const FN = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-asistente`;

export async function llamarAsistente<T>(accion: "hablar" | "aplicar", cuerpo: object, senal?: AbortSignal): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (data.session) headers.authorization = `Bearer ${data.session.access_token}`;
  const r = await fetch(`${FN}?accion=${accion}`, { method: "POST", headers, body: JSON.stringify(cuerpo), signal: senal });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error ?? `Error ${r.status}`);
  return j as T;
}
