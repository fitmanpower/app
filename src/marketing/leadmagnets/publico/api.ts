// Lo que la página pública lee y apunta. Sin sesión: rpc mkt_lm_* y la función mkt-lead-magnets.
const SB = process.env.NEXT_PUBLIC_SUPABASE_URL, CLAVE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
export type PaginaPublica = { nombre: string; slug: string; html: string };
export type Respuestas = Record<string, string>;
export type Lead = { nombre?: string; email?: string; telefono?: string; acepta?: boolean; consentimiento?: string };

/** Página publicada. null = no existe o no está publicada. Sin la caché de Next (el HTML puede pasar de su tope). */
export async function leerPublico(slug: string): Promise<PaginaPublica | null> {
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return null;
  const r = await fetch(`${SB}/rest/v1/rpc/mkt_lm_publico?s=${slug}`, { headers: { apikey: CLAVE }, signal: AbortSignal.timeout(8000), cache: "no-store" });
  return r.ok ? ((await r.json()) as PaginaPublica | null) : null;
}
/** keepalive: llega aunque la persona se vaya ya a WhatsApp. */
const mandar = (url: string, cuerpo: unknown) => fetch(url, { method: "POST", keepalive: true, headers: { apikey: CLAVE, "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
export const apuntarVisita = (id: string, slug: string, respuestas: Respuestas, utm: Respuestas) =>
  mandar(`${SB}/rest/v1/rpc/mkt_lm_visita`, { p_id: id, s: slug, p_respuestas: respuestas, p_utm: utm }).then((r) => r.ok, () => false);
export const apuntarLead = (id: string, slug: string, lead: Lead, respuestas: Respuestas, utm: Respuestas) =>
  mandar(`${SB}/functions/v1/mkt-lead-magnets?accion=lead`, { id, slug, ...lead, respuestas, utm }).then((r) => r.ok, () => false);
export async function leerMio(id: string, slug: string): Promise<Respuestas | null> {
  const r = await mandar(`${SB}/rest/v1/rpc/mkt_lm_mio`, { p_id: id, s: slug }).catch(() => null);
  return r?.ok ? ((await r.json()) as Respuestas | null) : null;
}
/** De dónde viene la visita: solo las claves de campaña de la dirección. */
export function utmDe(busqueda: string): Respuestas {
  const out: Respuestas = {};
  new URLSearchParams(busqueda).forEach((v, k) => { if (/^(utm_[a-z_]{1,20}|fbclid|gclid|ref|pieza)$/.test(k)) out[k] = v.slice(0, 200); });
  return out;
}
