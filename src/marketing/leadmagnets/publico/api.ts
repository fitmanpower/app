// Lo que la página pública lee y apunta (rpc mkt_lm_*). Sin sesión y sin datos de la persona: solo un número al azar por visita.
import type { LMPublico, Respuestas } from "../motor";

const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/`;
const CLAVE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export const tagLM = (slug: string) => `lm:${slug}`;
/** Lead magnet publicado (un minuto en caché; se renueva al guardar, acciones.ts). null = no existe o no está publicado. */
export async function leerPublico(slug: string): Promise<LMPublico | null> {
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return null;
  const r = await fetch(`${BASE}mkt_lm_publico?s=${slug}`, { headers: { apikey: CLAVE }, signal: AbortSignal.timeout(8000), next: { revalidate: 60, tags: [tagLM(slug)] } });
  if (!r.ok) return null;
  return (await r.json()) as LMPublico | null;
}

/** keepalive: llega aunque la persona se vaya ya a WhatsApp. Si falla no se le molesta: solo se pierde el dato. */
const llamar = (fn: string, cuerpo: unknown) =>
  fetch(BASE + fn, { method: "POST", keepalive: true, headers: { apikey: CLAVE, "content-type": "application/json" }, body: JSON.stringify(cuerpo) }).then(() => {}, () => {});
export const apuntarRespuestas = (id: string, slug: string, respuestas: Respuestas, clave: string, utm: Record<string, string>) =>
  llamar("mkt_lm_responder", { p_id: id, s: slug, p_respuestas: respuestas, p_clave: clave, p_utm: utm });
export const apuntarMarca = (id: string, slug: string, que: "pdf" | "cta", utm: Record<string, string>) => llamar("mkt_lm_marcar", { p_id: id, s: slug, que, p_utm: utm });

/** Apunta la visita (sin clics, al abrir) y el total de clics de cada botón. */
export const apuntarClics = (id: string, slug: string, clics: Record<string, number>, utm: Record<string, string>) => llamar("mkt_lm_medir", { p_id: id, s: slug, p_clics: clics, p_utm: utm });

/** De dónde viene la visita: solo las claves de campaña de la dirección. */
export function utmDe(busqueda: string): Record<string, string> {
  const out: Record<string, string> = {};
  new URLSearchParams(busqueda).forEach((v, k) => { if (/^(utm_[a-z_]{1,20}|fbclid|gclid|ref|pieza)$/.test(k)) out[k] = v.slice(0, 200); });
  return out;
}
