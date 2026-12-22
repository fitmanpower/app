// Emails masivos con Amazon SES. Los datos, el cupo y las bajas están en SQL (mkt_em_*).
//   POST ?accion=tick        (cron, x-sync-key) prepara las campañas que tocan y manda la cola (newsletters y secuencias), los avisos al equipo y los webhooks
//   POST ?accion=conectar    (JWT admin, {empresa, access_key, secreto, region}) comprueba la clave y la guarda
//   POST ?accion=configurar  (JWT admin, {empresa, dominio, remitente, usuario, responder_a, direccion, objetivo, calentar, hora_desde, hora_hasta})
//                            guarda los ajustes y prepara en Amazon el dominio, el MAIL FROM y los avisos de rebotes y quejas
//   POST ?accion=estado      (JWT miembro, {empresa}) lee de Amazon cómo está todo y qué registros DNS faltan
//   POST ?accion=produccion  (JWT admin, {empresa, web, descripcion}) pide a Amazon salir del modo de pruebas
//   POST ?accion=prueba      (JWT editor, {empresa, campana, email}) manda una prueba a una dirección
//   POST ?accion=sns&e=<empresa>&t=<clave>  avisos de Amazon (entregado, rebote, queja)
// Despliegue con verify_jwt = false: la función valida el JWT, la clave del cron o la clave de los avisos.
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1.0.20";
import { conEvento, conUtm, enlacesDe, renderizar, type Contenido, type Evento } from "./email.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const CONJUNTO = "fitmanpower-emails";       // configuration set de SES
const REGIONES = ["eu-west-1", "eu-west-3", "eu-central-1", "eu-south-2", "us-east-1"];

type Ajustes = { empresa_id: string; dominio: string | null; remitente: string; usuario: string; responder_a: string | null; direccion: string; base_url: string; listo: boolean; tema: string | null; avisos_ok: boolean; pausado_motivo: string | null; ses: Record<string, unknown> };
class ErrorAws extends Error { constructor(public tipo: string, m: string, public status: number) { super(m); } }

async function miembro(req: Request, eid: string, rol: "ver" | "editar" | "admin" = "ver") {
  if (!/^[0-9a-f-]{36}$/.test(eid)) throw new Error("Falta la empresa");
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || (rol === "editar" && m.rol === "lector") || (rol === "admin" && m.rol !== "admin")) throw new Error("Sin permiso");
}
async function claveCron(): Promise<string> {
  const { data } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!data?.valor) throw new Error("Falta sync_key");
  return data.valor as string;
}
/** Clave de los avisos de Amazon: sale de sync_key, así no hay que guardarla en ningún sitio que se pueda leer desde el panel. */
async function claveAvisos(eid: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mkt-emails:${eid}:${await claveCron()}`));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 40);
}
async function ajustes(eid: string): Promise<Ajustes> {
  const { data } = await db.from("mkt_em_ajustes").select("*").eq("empresa_id", eid).maybeSingle();
  if (data) return data as Ajustes;
  const { data: n, error } = await db.from("mkt_em_ajustes").upsert({ empresa_id: eid }, { onConflict: "empresa_id" }).select("*").single();
  if (error) throw new Error(error.message);
  return n as Ajustes;
}

// ─────────────────────────────── Amazon

class Aws {
  c: AwsClient;
  constructor(public region: string, accessKeyId: string, secretAccessKey: string) { this.c = new AwsClient({ accessKeyId, secretAccessKey, region, retries: 0 }); }
  // deno-lint-ignore no-explicit-any
  async ses(metodo: string, ruta: string, cuerpo?: unknown): Promise<any> {
    const r = await this.c.fetch(`https://email.${this.region}.amazonaws.com/v2/email${ruta}`, {
      method: metodo, headers: { "content-type": "application/json" }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      aws: { service: "ses", region: this.region }, signal: AbortSignal.timeout(20000),
    });
    const t = await r.text();
    // deno-lint-ignore no-explicit-any
    let j: any = {}; try { j = t ? JSON.parse(t) : {}; } catch { /* no es JSON */ }
    if (!r.ok) throw new ErrorAws((r.headers.get("x-amzn-errortype") ?? j.__type ?? "").split(":")[0].split("#").pop() ?? "", String(j.message ?? j.Message ?? t).slice(0, 300), r.status);
    return j;
  }
  /** SNS usa la API antigua (formulario y XML). */
  async sns(accion: string, p: Record<string, string>): Promise<string> {
    const r = await this.c.fetch(`https://sns.${this.region}.amazonaws.com/`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ Action: accion, Version: "2010-03-31", ...p }).toString(),
      aws: { service: "sns", region: this.region }, signal: AbortSignal.timeout(20000),
    });
    const t = await r.text();
    if (!r.ok) throw new ErrorAws(/<Code>([^<]+)/.exec(t)?.[1] ?? "", (/<Message>([^<]+)/.exec(t)?.[1] ?? t).slice(0, 300), r.status);
    return t;
  }
}
async function aws(eid: string): Promise<Aws | null> {
  const { data } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "ses").maybeSingle();
  const d = (data?.datos ?? {}) as { access_key?: string; region?: string };
  return data?.secreto && d.access_key ? new Aws(d.region || "eu-west-1", d.access_key, data.secreto as string) : null;
}
/** Si ya existe, no pasa nada. */
const siFalta = (p: Promise<unknown>) => p.catch((e) => { if (e instanceof ErrorAws && e.tipo === "AlreadyExistsException") return; throw e; });
const remite = (a: Ajustes) => {
  const n = a.remitente.replace(/["\\\r\n]/g, "");
  return `${/^[ -~]*$/.test(n) ? `"${n}"` : `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(n)))}?=`} <${a.usuario}@${a.dominio}>`;
};
const legible = (e: unknown) => {
  if (!(e instanceof ErrorAws)) return String((e as Error)?.message ?? e);
  if (/InvalidClientTokenId|UnrecognizedClient|SignatureDoesNotMatch|InvalidSignature/.test(e.tipo)) return "Amazon no reconoce la clave. Comprueba que copiaste enteras la «Access key» y la «Secret access key».";
  if (/AccessDenied|AuthorizationError/.test(e.tipo)) return `La clave no tiene permiso. Al usuario de Amazon le faltan las políticas AmazonSESFullAccess y AmazonSNSFullAccess. (${e.message})`;
  return `Amazon: ${e.message}`;
};

/** Lee de Amazon el estado, lo guarda y dice si ya se puede enviar. */
async function leerEstado(eid: string) {
  const a = await ajustes(eid), z = await aws(eid);
  if (!z) return { conectado: false, dns: [], ajustes: a };
  const cta = await z.ses("GET", "/account");
  const id = a.dominio ? await z.ses("GET", `/identities/${encodeURIComponent(a.dominio)}`).catch((e) => { if (e instanceof ErrorAws && e.status === 404) return null; throw e; }) : null;
  const dkim = id?.DkimAttributes, mf = id?.MailFromAttributes;
  const dns = a.dominio && id ? [
    ...((dkim?.Tokens ?? []) as string[]).map((t) => ({ tipo: "CNAME", nombre: `${t}._domainkey.${a.dominio}`, valor: `${t}.${dkim.SigningHostedZone || "dkim.amazonses.com"}`, ok: dkim.Status === "SUCCESS" })),
    { tipo: "MX", nombre: `rebotes.${a.dominio}`, valor: `feedback-smtp.${z.region}.amazonses.com`, prioridad: 10, ok: mf?.MailFromDomainStatus === "SUCCESS" },
    { tipo: "TXT", nombre: `rebotes.${a.dominio}`, valor: "v=spf1 include:amazonses.com ~all", ok: mf?.MailFromDomainStatus === "SUCCESS" },
    { tipo: "TXT", nombre: `_dmarc.${a.dominio}`, valor: "v=DMARC1; p=none;", ok: await tieneDmarc(a.dominio) ?? !!a.ses.dmarc_ok },
  ] : [];
  const ses = {
    region: z.region, produccion: !!cta.ProductionAccessEnabled, envio: !!cta.SendingEnabled, salud: cta.EnforcementStatus ?? null, revision: cta.Details?.ReviewDetails?.Status ?? null,
    max24: cta.SendQuota?.Max24HourSend ?? 0, ritmo: cta.SendQuota?.MaxSendRate ?? 1, enviados24: cta.SendQuota?.SentLast24Hours ?? 0, plan: cta.PricingAttributes?.CurrentPlan ?? null,
    dominio_ok: !!id?.VerifiedForSendingStatus && dkim?.Status === "SUCCESS", mailfrom_ok: mf?.MailFromDomainStatus === "SUCCESS", dmarc_ok: dns.at(-1)?.ok ?? false,
    at: new Date().toISOString(),
  };
  // Sin DMARC, sin rebotes propios o sin avisos no se envía en masa: Gmail y Outlook lo exigen y no veríamos los rebotes.
  const listo = ses.produccion && ses.envio && ses.dominio_ok && ses.mailfrom_ok && ses.dmarc_ok && a.avisos_ok;
  await db.from("mkt_em_ajustes").update({ ses, listo }).eq("empresa_id", eid);
  await db.from("mkt_conexiones").upsert({ empresa_id: eid, herramienta: "ses", estado: listo ? "ok" : "pendiente", detalle: listo ? `Enviando desde ${a.dominio}` : "Faltan pasos en Emails › Ajustes", updated_at: new Date().toISOString() }, { onConflict: "empresa_id,herramienta" });
  return { conectado: true, dns, ajustes: { ...a, ses, listo } };
}
/** ¿Hay DMARC? Vale el del subdominio o el del dominio principal (se hereda). null = no se pudo mirar. */
async function tieneDmarc(dominio: string): Promise<boolean | null> {
  try {
    for (const d of new Set([dominio, dominio.split(".").slice(-2).join(".")])) {
      const r = await fetch(`https://cloudflare-dns.com/dns-query?name=_dmarc.${d}&type=TXT`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return null;
      const j = await r.json() as { Answer?: { data: string }[] };
      if ((j.Answer ?? []).some((x) => /^"?v=DMARC1/i.test(x.data))) return true;
    }
    return false;
  } catch { return null; }
}

/** Deja Amazon preparado. Se puede repetir sin miedo: lo que ya existe se queda como está. */
async function prepararAmazon(eid: string, z: Aws, dominio: string) {
  await siFalta(z.ses("POST", "/configuration-sets", {
    ConfigurationSetName: CONJUNTO, ReputationOptions: { ReputationMetricsEnabled: true }, SendingOptions: { SendingEnabled: true },
    SuppressionOptions: { SuppressedReasons: ["BOUNCE", "COMPLAINT"] },
  }));
  await siFalta(z.ses("POST", "/identities", { EmailIdentity: dominio, ConfigurationSetName: CONJUNTO }));
  await z.ses("PUT", `/identities/${encodeURIComponent(dominio)}/mail-from`, { MailFromDomain: `rebotes.${dominio}`, BehaviorOnMxFailure: "USE_DEFAULT_VALUE" });
  const arn = /<TopicArn>([^<]+)/.exec(await z.sns("CreateTopic", { Name: "fitmanpower-emails" }))?.[1];
  if (!arn) throw new Error("Amazon no devolvió el canal de avisos");
  await z.sns("SetTopicAttributes", { TopicArn: arn, AttributeName: "Policy", AttributeValue: JSON.stringify({
    Version: "2012-10-17", Statement: [{ Effect: "Allow", Principal: { Service: "ses.amazonaws.com" }, Action: "sns:Publish", Resource: arn, Condition: { StringEquals: { "AWS:SourceAccount": arn.split(":")[4] } } }],
  }) });
  await siFalta(z.ses("POST", `/configuration-sets/${CONJUNTO}/event-destinations`, {
    EventDestinationName: "app", EventDestination: { Enabled: true, MatchingEventTypes: ["DELIVERY", "BOUNCE", "COMPLAINT", "REJECT"], SnsDestination: { TopicArn: arn } },
  }));
  // Amazon llama enseguida a ?accion=sns para confirmar; ahí se marca avisos_ok.
  await db.from("mkt_em_ajustes").update({ tema: arn }).eq("empresa_id", eid);
  await z.sns("Subscribe", { TopicArn: arn, Protocol: "https", Endpoint: `${Deno.env.get("SUPABASE_URL")}/functions/v1/mkt-emails?accion=sns&e=${eid}&t=${await claveAvisos(eid)}`, ReturnSubscriptionArn: "true" });
}

// ─────────────────────────────── envío

type Fila = { id: number; campana_id: string; token: string; email: string; nombre: string | null; baja: string; intentos: number; evento_at: string | null; evento_enlace: string | null; edicion_id?: string | null; vars?: Record<string, string> | null };
type Campana = Contenido & { id: string; empresa_id: string; bloques: Contenido["bloques"]; secuencia_id: string | null };

function mensaje(a: Ajustes, c: Campana, f: { email: string; nombre: string | null; token?: string; baja: string; id?: number; evento?: Evento | null }, prueba = false, posiciones?: number[]) {
  const b = a.base_url.replace(/\/+$/, "");
  const m = renderizar(c, f, a, {
    baja: `${b}/eb/${f.baja}?c=${c.id}`,
    ...(f.token ? { clic: (n: number) => `${b}/ec/${c.id}/${posiciones ? posiciones[n] : n}?t=${f.token}`, pixel: `${b}/eo/${f.token}` } : {}),
  });
  const utf = (Data: string) => ({ Data, Charset: "UTF-8" });
  return {
    FromEmailAddress: remite(a),
    Destination: { ToAddresses: [f.email] },
    ...(a.responder_a ? { ReplyToAddresses: [a.responder_a] } : {}),
    ConfigurationSetName: CONJUNTO,
    ...(f.id ? { EmailTags: [{ Name: "cola", Value: String(f.id) }] } : {}),
    Content: { Simple: {
      Subject: utf((prueba ? "[Prueba] " : "") + m.asunto), Body: { Html: utf(m.html), Text: utf(m.texto) },
      // Baja con un clic (RFC 8058): Gmail, Yahoo y Outlook la piden a quien manda más de 5.000 al día.
      Headers: [{ Name: "List-Unsubscribe", Value: `<${b}/eb/${f.baja}/ya?c=${c.id}>` }, { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" }],
    } },
  };
}

async function tick() {
  const fin = Date.now() + 110000;
  const { data: prog } = await db.from("mkt_em_campanas").select("id,nombre,bloques").eq("estado", "programada").lte("programada_at", new Date().toISOString());
  for (const c of prog ?? []) {
    const { error } = await db.rpc("mkt_em_preparar", { cid: c.id, urls: enlacesDe(c.bloques).map((u) => conUtm(u, c.nombre)) });
    if (error) console.error("preparar", c.id, error.message);
  }
  await enviarSalientes();
  const { data: ems } = await db.rpc("mkt_em_con_cola");
  let total = 0;
  for (const eid of (ems ?? []) as string[]) {
    try { total += await enviarCola(eid, fin); } catch (e) { console.error("cola", eid, e); }   // una empresa no para a las demás
  }
  return total;
}

/** Avisos al equipo (por email, con Amazon) y webhooks que pide una secuencia. */
async function enviarSalientes() {
  const { data } = await db.from("mkt_em_salientes").select("*").eq("estado", "pendiente").lte("proximo_at", new Date().toISOString()).order("id").limit(60);
  // Se apartan 10 minutos antes de mandarlos: si esto se corta, se reintentan sin pisarse con la siguiente vuelta.
  if (!data?.length) return;
  await db.from("mkt_em_salientes").update({ proximo_at: new Date(Date.now() + 600000).toISOString() }).in("id", data.map((x) => x.id));
  const pone = (id: number, c: object) => db.from("mkt_em_salientes").update(c).eq("id", id);
  for (let i = 0; i < data.length; i += 10) await Promise.all(data.slice(i, i + 10).map(async (x) => {
    try {
      const d = x.datos as { secuencia?: string; email?: string; nombre?: string; texto?: string };
      if (x.tipo === "webhook") {
        if (!/^https:\/\/[^\s/]+\.[^\s/]+/.test(x.destino)) throw new Error("El webhook tiene que empezar por https://");
        const r = await fetch(x.destino, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(d), redirect: "manual", signal: AbortSignal.timeout(10000) });
        await r.body?.cancel();
        if (!r.ok) throw new Error(`El webhook respondió ${r.status}`);
      } else {
        const [a, z] = await Promise.all([ajustes(x.empresa_id), aws(x.empresa_id)]);
        if (!z || !a.dominio) throw new Error("Amazon no está conectado");
        const quien = d.nombre ? `${d.nombre} (${d.email})` : d.email ?? "";
        await z.ses("POST", "/outbound-emails", {
          FromEmailAddress: remite(a), Destination: { ToAddresses: [x.destino] }, ConfigurationSetName: CONJUNTO,
          Content: { Simple: { Subject: { Data: `${d.secuencia}: ${quien}`.replace(/[\r\n]+/g, " ").slice(0, 200), Charset: "UTF-8" }, Body: { Text: { Data: `${d.texto || "Ha llegado a un aviso de la secuencia."}\n\nPersona: ${quien}\nSecuencia: ${d.secuencia}\n`, Charset: "UTF-8" } } } },
        });
      }
      await pone(x.id, { estado: "enviado", error: null });
    } catch (e) {
      const n = x.intentos + 1;
      await pone(x.id, { intentos: n, error: legible(e).slice(0, 300), ...(n >= 4 ? { estado: "fallido" } : { proximo_at: new Date(Date.now() + n * 300000).toISOString() }) });
    }
  }));
}

async function enviarCola(eid: string, fin: number): Promise<number> {
  const z = await aws(eid);
  if (!z) return 0;
  const a = await ajustes(eid);
  if (!a.listo || a.pausado_motivo) return 0;
  const cta = await z.ses("GET", "/account");
  if (!cta.SendingEnabled || !cta.ProductionAccessEnabled) {
    await db.from("mkt_em_ajustes").update({ pausado_motivo: "Amazon ha parado los envíos de la cuenta. Mira el correo de tu cuenta de Amazon: ahí explican el motivo." }).eq("empresa_id", eid);
    return 0;
  }
  const s = cta.SendQuota as { Max24HourSend: number; SentLast24Hours: number; MaxSendRate: number };
  await db.from("mkt_em_ajustes").update({ ses: { ...a.ses, max24: s.Max24HourSend, ritmo: s.MaxSendRate, enviados24: s.SentLast24Hours } }).eq("empresa_id", eid);
  let quedan = Math.floor(s.Max24HourSend - s.SentLast24Hours);           // límite de Amazon en 24 horas
  const ritmo = Math.max(1, Math.min(20, Math.floor(s.MaxSendRate * 0.8)));   // por segundo, con margen
  const campanas = new Map<string, Campana>(), numeros = new Map<string, number[]>();
  const evento = (f: Fila): Evento | null => f.evento_at ? { at: f.evento_at, enlace: f.evento_enlace, vars: f.vars } : null;
  const clave = (f: Fila) => `${f.campana_id}|${f.edicion_id ?? ""}|${f.evento_enlace ?? ""}`;
  let hechos = 0;
  while (Date.now() < fin && quedan > 0) {
    const { data, error } = await db.rpc("mkt_em_tomar", { eid, n: Math.min(ritmo * 5, quedan) });
    if (error) throw new Error(error.message);
    const filas = (data ?? []) as Fila[];
    if (!filas.length) break;
    const res: { id: number; e: string; mid?: string; error?: string }[] = [];
    let parar: string | null = null;
    try {
      const faltan = [...new Set(filas.map((f) => f.campana_id))].filter((x) => !campanas.has(x));
      if (faltan.length) {
        const { data: cs, error: e2 } = await db.from("mkt_em_campanas").select("id,empresa_id,nombre,asunto,previo,bloques,secuencia_id,embudo_id").in("id", faltan);
        if (e2) throw new Error(e2.message);
        for (const c of cs ?? []) campanas.set(c.id, c as Campana);
      }
      // En una secuencia el email se puede cambiar en marcha y el enlace depende de la fecha: cada enlace pide su número antes de enviar.
      for (const f of filas) {
        const c = campanas.get(f.campana_id);
        if (!c?.secuencia_id || numeros.has(clave(f))) continue;
        const { data: ns, error: e4 } = await db.rpc("mkt_em_enlaces", { cid: c.id, urls: enlacesDe(conEvento(c, evento(f)).bloques).map((u) => conUtm(u, c.nombre)) });
        if (e4) throw new Error(e4.message);
        numeros.set(clave(f), ns as number[]);
      }
      for (let i = 0; i < filas.length; i += ritmo) {
        const t0 = Date.now(), trozo = filas.slice(i, i + ritmo);
        if (parar) { res.push(...trozo.map((f) => ({ id: f.id, e: "pendiente", error: parar! }))); continue; }
        await Promise.all(trozo.map(async (f) => {
          let m: ReturnType<typeof mensaje>;
          try { const c = campanas.get(f.campana_id)!; m = mensaje(a, conEvento(c, evento(f)), { ...f, evento: evento(f) }, false, c.secuencia_id ? numeros.get(clave(f)) : undefined); } catch (e) { res.push({ id: f.id, e: "fallido", error: String(e) }); return; }
          try { res.push({ id: f.id, e: "enviado", mid: (await z.ses("POST", "/outbound-emails", m)).MessageId }); }
          catch (e) {
            if (!(e instanceof ErrorAws)) { res.push({ id: f.id, e: "revisar", error: "Sin respuesta de Amazon; puede que haya salido: " + String(e) }); return; }
            const suyo = /AccountSuspended|SendingPaused|MailFromDomainNotVerified|AccessDenied|InvalidClientTokenId|UnrecognizedClient|SignatureDoesNotMatch|NotFound/.test(e.tipo);
            if (suyo) parar = legible(e);
            const reintenta = suyo || ((e.status === 429 || e.status >= 500 || /Throttl|TooManyRequests|LimitExceeded/.test(e.tipo)) && f.intentos < 5);
            res.push({ id: f.id, e: reintenta ? "pendiente" : "fallido", error: e.message });
          }
        }));
        await dormir(Math.max(0, 1000 - (Date.now() - t0)));
      }
    } finally {
      // Pase lo que pase se apunta lo enviado; lo no intentado vuelve a la cola.
      const vistos = new Set(res.map((r) => r.id));
      for (const f of filas) if (!vistos.has(f.id)) res.push({ id: f.id, e: "pendiente", error: "No se llegó a intentar" });
      let e3 = (await db.rpc("mkt_em_resultado", { eid, filas: res })).error;
      if (e3) { await dormir(1000); e3 = (await db.rpc("mkt_em_resultado", { eid, filas: res })).error; }
      if (e3) throw new Error("No se pudo apuntar lo enviado: " + e3.message);
    }
    const ok = res.filter((r) => r.e === "enviado").length;
    hechos += ok; quedan -= filas.length;
    if (parar) { await db.from("mkt_em_ajustes").update({ pausado_motivo: parar }).eq("empresa_id", eid); break; }
    if (!ok && res.every((r) => r.e === "pendiente")) break;   // Amazon va saturado: se sigue en el próximo minuto
  }
  return hechos;
}

// ─────────────────────────────── avisos de Amazon

async function avisoSns(req: Request, url: URL) {
  const eid = url.searchParams.get("e") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(eid) || url.searchParams.get("t") !== await claveAvisos(eid)) return json({ error: "No autorizado" }, 401);
  const s = JSON.parse(await req.text());
  const a = await ajustes(eid);
  if (s.TopicArn !== a.tema) return json({ error: "Otro canal" }, 403);
  if (s.Type === "SubscriptionConfirmation") {
    const u = new URL(s.SubscribeURL);
    if (u.protocol !== "https:" || !/^sns\.[a-z0-9-]+\.amazonaws\.com$/.test(u.hostname)) return json({ error: "Dirección no válida" }, 400);
    const r = await fetch(u); await r.body?.cancel();
    if (!r.ok) return json({ error: "No se pudo confirmar" }, 502);
    await db.from("mkt_em_ajustes").update({ avisos_ok: true }).eq("empresa_id", eid);
    return json({ ok: true });
  }
  if (s.Type !== "Notification") return json({ ok: true });
  // deno-lint-ignore no-explicit-any
  let m: any; try { m = JSON.parse(s.Message); } catch { return json({ ok: true }); }   // mensaje de prueba de Amazon
  const qid = Number(m.mail?.tags?.cola?.[0]);
  if (!qid) return json({ ok: true });                       // las pruebas no llevan etiqueta
  const tipo = m.eventType === "Delivery" ? "entregado" : m.eventType === "Complaint" ? "queja" : m.eventType === "Reject" ? "duro"
    : m.eventType === "Bounce" ? (m.bounce?.bounceType === "Permanent" ? "duro" : "suave") : null;
  if (!tipo) return json({ ok: true });
  const detalle = m.bounce?.bouncedRecipients?.[0]?.diagnosticCode ?? m.bounce?.bounceSubType ?? m.reject?.reason ?? null;
  const { error } = await db.rpc("mkt_em_evento", { eid, qid, tipo, detalle });
  return error ? json({ error: error.message }, 500) : json({ ok: true });   // con 500 Amazon lo repite
}

const texto = (v: unknown, max: number) => String(v ?? "").trim().replace(/[\r\n]+/g, " ").slice(0, max);
const CORREO = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url), accion = url.searchParams.get("accion");
  try {
    if (accion === "sns") return await avisoSns(req, url);
    if (accion === "tick") {
      if (req.headers.get("x-sync-key") !== await claveCron()) return json({ error: "No autorizado" }, 401);
      return json({ enviados: await tick() });
    }
    const b = await req.json().catch(() => ({})) as Record<string, unknown>;
    const eid = String(b.empresa ?? "");
    if (accion === "conectar") {
      await miembro(req, eid, "admin");
      const access_key = texto(b.access_key, 40), secreto = texto(b.secreto, 80), region = texto(b.region, 20) || "eu-west-1";
      if (!/^AKIA[A-Z0-9]{12,}$/.test(access_key)) throw new Error("La «Access key» empieza por AKIA y tiene unas 20 letras y números.");
      if (secreto.length < 30) throw new Error("La «Secret access key» parece incompleta.");
      if (!REGIONES.includes(region)) throw new Error("Región no válida");
      await new Aws(region, access_key, secreto).ses("GET", "/account");
      await ajustes(eid);
      const { error } = await db.from("mkt_credenciales").upsert({ empresa_id: eid, herramienta: "ses", secreto, datos: { access_key, region }, updated_at: new Date().toISOString() }, { onConflict: "empresa_id,herramienta" });
      if (error) throw new Error(error.message);
      return json(await leerEstado(eid));
    }
    if (accion === "estado") { await miembro(req, eid); return json(await leerEstado(eid)); }
    if (accion === "configurar") {
      await miembro(req, eid, "admin");
      const dominio = texto(b.dominio, 100).toLowerCase(), usuario = texto(b.usuario, 40).toLowerCase(), responder = texto(b.responder_a, 120).toLowerCase();
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+){2,}$/.test(dominio)) throw new Error("Usa un subdominio, por ejemplo news.fitmanpower.com. Así, si algo va mal, tu correo de siempre no se ve afectado.");
      if (!/^[a-z0-9._-]+$/.test(usuario)) throw new Error("La parte de delante de la @ solo puede llevar letras, números, puntos y guiones.");
      if (responder && !CORREO.test(responder)) throw new Error("El correo de respuesta no es válido.");
      const num = (v: unknown, min: number, max: number, def: number) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v)))) : def;
      const desde = num(b.hora_desde, 0, 23, 9), hasta = num(b.hora_hasta, 1, 24, 21);
      if (hasta <= desde) throw new Error("La hora de fin tiene que ser posterior a la de inicio.");
      const z = await aws(eid);
      if (!z) throw new Error("Primero conecta la clave de Amazon.");
      const { error } = await db.from("mkt_em_ajustes").update({
        dominio, usuario, remitente: texto(b.remitente, 40), responder_a: responder || null, direccion: texto(b.direccion, 200),
        objetivo: num(b.objetivo, 50, 1000000, 10000), calentar: b.calentar !== false, hora_desde: desde, hora_hasta: hasta, updated_at: new Date().toISOString(),
      }).eq("empresa_id", eid);
      if (error) throw new Error(error.message);
      await prepararAmazon(eid, z, dominio);
      await dormir(2500);   // deja que Amazon confirme el canal de avisos
      return json(await leerEstado(eid));
    }
    if (accion === "produccion") {
      await miembro(req, eid, "admin");
      const z = await aws(eid), web = texto(b.web, 200), descripcion = texto(b.descripcion, 4000);
      if (!z) throw new Error("Primero conecta la clave de Amazon.");
      if (!/^https:\/\/[^\s]+\.[^\s]+$/.test(web)) throw new Error("Escribe la dirección de tu web, con https://");
      if (descripcion.length < 50) throw new Error("Explica un poco más para qué vas a enviar emails.");
      await z.ses("POST", "/account/details", { MailType: "MARKETING", WebsiteURL: web, ContactLanguage: "EN", ProductionAccessEnabled: true,
        UseCaseDescription: descripcion });
      return json(await leerEstado(eid));
    }
    if (accion === "prueba") {
      await miembro(req, eid, "editar");
      const para = texto(b.email, 200).toLowerCase();
      if (!CORREO.test(para)) throw new Error("Escribe un email válido.");
      const [a, z, { data: c }] = await Promise.all([ajustes(eid), aws(eid), db.from("mkt_em_campanas").select("id,empresa_id,nombre,asunto,previo,bloques,secuencia_id,embudo_id").eq("id", String(b.campana)).eq("empresa_id", eid).maybeSingle()]);
      if (!z || !a.dominio) throw new Error("Falta conectar Amazon SES (pestaña Ajustes).");
      if (!c) throw new Error("Campaña no encontrada");
      let ev: Evento | null = null;
      if (c.secuencia_id) {
        const { data: s } = await db.from("mkt_em_secuencias").select("eventos").eq("id", c.secuencia_id).maybeSingle();
        const es = ((s?.eventos ?? []) as Evento[]).sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
        ev = es.find((x) => Date.parse(x.at) > Date.now()) ?? es.at(-1) ?? { at: new Date(Date.now() + 3 * 86400000).toISOString(), enlace: a.base_url };
        if (ev?.edicion) { const { data: vs } = await db.rpc("mkt_lanz_vars", { ed: ev.edicion }); ev = { ...ev, vars: vs }; }
      } else if (c.embudo_id) ev = (await db.rpc("mkt_em_lanz", { cid: c.id })).data ?? null;   // newsletter con embudo: el lanzamiento que toca
      try { await z.ses("POST", "/outbound-emails", mensaje(a, conEvento(c as Campana, ev), { email: para, nombre: null, evento: ev, baja: "00000000-0000-0000-0000-000000000000" }, true)); }
      catch (e) {
        if (e instanceof ErrorAws && /not verified/i.test(e.message)) throw new Error(a.ses.produccion ? "El dominio aún no está verificado: revisa los registros DNS." : "Amazon sigue en modo de pruebas: solo deja enviar a direcciones verificadas en su consola hasta que apruebe la cuenta.");
        throw e;
      }
      return json({ ok: true });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    console.error(accion, e);
    return json({ error: legible(e) }, accion === "sns" || accion === "tick" ? 500 : 200);
  }
});
