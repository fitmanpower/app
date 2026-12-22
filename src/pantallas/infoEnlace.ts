// Datos de una grabación compartida para la vista previa del enlace (WhatsApp, Telegram, email…): se piden en el servidor.
export type InfoEnlace = { titulo: string; autor: string | null; duracion_s: number | null; descripcion: string | null; resumen: string | null; poster: string | null };

export async function infoEnlace(token: string): Promise<InfoEnlace | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  try {
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-pantallas?accion=info`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(4000), cache: "no-store",
    });
    if (!r.ok) return null;
    return (await r.json()) as InfoEnlace;
  } catch { return null; }
}
