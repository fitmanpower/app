// Evento de conversión a Meta cuando alguien entra en un grupo de una campaña (⚙ Ajustes › Meta, en campana.auto.meta).
// La entrada la apunta mkt_com_participantes con meta_estado = 'pendiente'; aquí se manda por la API de conversiones.
// Para que Meta empareje la entrada con quien vio el anuncio: teléfono (de WhatsApp) cifrado con SHA-256, y del clic en el
// enlace /wa/ la IP, el navegador, fbc (del fbclid del anuncio) y fbp. Los datos del clic se borran al mandarlo.
// Píxeles en «Salud y bienestar»: Meta no recibe parámetros personalizados ni la ruta de la URL, así que el evento no depende
// de ellos (nombre de evento estándar, p. ej. Lead o CompleteRegistration).
// deno-lint-ignore-file no-explicit-any

export const G = "https://graph.facebook.com/v23.0";

export type CfgMeta = { activo?: boolean; pixel_id?: string; evento?: string; valor?: number | string | null; test_code?: string; origenes?: string[] };
export const cfgMeta = (auto: any): CfgMeta => (auto?.meta && typeof auto.meta === "object" ? auto.meta : {});

export type Alta = { id: number; tel: string; at: string; persona_id: string | null; slug?: string | null };
export type DatosClic = { ip?: string; fbc?: string; fbp?: string; url?: string; ua?: string | null } | null;
export type Persona = { nombre?: string | null; email?: string | null } | null;

export async function sha(t: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
}
const normal = (t: string) => t.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zñ ]/g, "");

/** Teléfono de WhatsApp (ya con prefijo de país) como lo quiere Meta; los «lid:…» (número oculto) no sirven. */
export function telWa(t: string): string | null {
  const d = String(t ?? "").replace(/\D/g, "");
  return /^\d+$/.test(String(t ?? "")) && d.length >= 8 && d.length <= 15 ? d : null;
}

/** El evento tal y como se manda a Meta, o null si no hay con qué emparejarlo (ni teléfono ni datos del clic). */
export async function eventoMeta(cfg: CfgMeta, a: Alta, clic: DatosClic, p: Persona, ahora = Date.now()): Promise<Record<string, unknown> | null> {
  const tel = telWa(a.tel);
  const ua = clic?.ua?.trim() || null;
  if (!tel && !clic?.fbc && !(clic?.ip && ua)) return null;
  const [nom, ...ape] = String(p?.nombre ?? "").trim().split(/\s+/).filter(Boolean);
  const user_data: Record<string, unknown> = {
    ...(tel ? { ph: [await sha(tel)] } : {}),
    ...(p?.email ? { em: [await sha(p.email.trim().toLowerCase())] } : {}),
    ...(nom && normal(nom) ? { fn: [await sha(normal(nom))] } : {}),
    ...(ape.length && normal(ape.join(" ")) ? { ln: [await sha(normal(ape.join(" ")))] } : {}),
    external_id: [await sha(a.persona_id ?? tel ?? a.tel)],
    ...(clic?.ip ? { client_ip_address: clic.ip } : {}), ...(ua ? { client_user_agent: ua } : {}),
    ...(clic?.fbc ? { fbc: clic.fbc } : {}), ...(clic?.fbp ? { fbp: clic.fbp } : {}),
  };
  // Con el navegador del clic es un evento de la web (vale para optimizar campañas de conversión); sin él, del sistema.
  const web = !!ua;
  // Meta solo acepta eventos de los últimos 7 días; las entradas del repaso periódico llevan hora aproximada.
  const t = Math.min(Math.floor(Date.parse(a.at) / 1000), Math.floor(ahora / 1000));
  const valor = cfg.valor != null && cfg.valor !== "" && isFinite(Number(cfg.valor)) ? Number(cfg.valor) : null;
  return {
    event_name: (cfg.evento || "Lead").trim(), event_time: t, event_id: `com_alta_${a.id}`,
    action_source: web ? "website" : "system_generated",
    ...(web ? { event_source_url: clic?.url || (a.slug ? `https://team.fitmanpower.com/wa/${a.slug}` : "https://team.fitmanpower.com/") } : {}),
    user_data,
    ...(valor != null ? { custom_data: { value: valor, currency: "EUR" } } : {}),
  };
}

/** Manda uno o varios eventos a un píxel. Devuelve el error de Meta, si lo hay. */
export async function mandarMeta(pixel: string, token: string, data: Record<string, unknown>[], test?: string): Promise<string | null> {
  const r = await fetch(`${G}/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ data, ...(test?.trim() ? { test_event_code: test.trim() } : {}) }),
  }).catch((e) => ({ ok: false, json: async () => ({ error: { message: String(e) } }) } as any));
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) return `Meta: ${String(j.error?.error_user_msg || j.error?.message || "error").slice(0, 200)}`;
  return null;
}
