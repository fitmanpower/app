// Envío de emails por un gestor de envíos (Resend, Brevo, SendGrid, Mailgun o Postmark), con la clave guardada en Conexiones.
// Se copia en mkt-agenda y mkt-formularios (npm run copiar-logica-agenda) y en mkt-contratos (npm run copiar-contratos). Cada gestor es una fila de mkt_credenciales
// con herramienta = su clave, secreto = API key y datos.from = remitente («Nombre <correo@dominio>»); Mailgun lleva además datos.dominio y datos.region (eu|us).
// deno-lint-ignore-file no-explicit-any
type Db = { from: (t: string) => any };

export const GESTORES_EMAIL = ["resend", "brevo", "sendgrid", "mailgun", "postmark"] as const;
export type GestorEmail = typeof GESTORES_EMAIL[number];
export type Correo = { para: string; asunto: string; html: string; texto: string; reply_to?: string | null; /** PDF adjunto, en base64. */ adjunto?: { nombre: string; base64: string } | null };

const REMITENTE = "FitManPower <agenda@avisos.fitmanpower.com>";
const partes = (from: string) => {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { nombre: m[1].replace(/^"|"$/g, "") || undefined, email: m[2].trim() } : { nombre: undefined, email: from.trim() };
};

/** Envía por un gestor concreto. false si no está conectado o el gestor lo rechaza. */
export async function enviarPorGestor(db: Db, eid: string, g: GestorEmail, m: Correo): Promise<boolean> {
  const { data: c } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", g).maybeSingle();
  if (!c?.secreto) return false;
  const d = (c.datos ?? {}) as { from?: string; reply_to?: string; dominio?: string; region?: string };
  const from = d.from || REMITENTE, de = partes(from), reply = d.reply_to || m.reply_to || null, adj = m.adjunto;
  let r: Response;
  if (g === "resend") {
    r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${c.secreto}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [m.para], subject: m.asunto, html: m.html, text: m.texto, ...(reply ? { reply_to: reply } : {}), ...(adj ? { attachments: [{ filename: adj.nombre, content: adj.base64 }] } : {}) }) });
  } else if (g === "brevo") {
    r = await fetch("https://api.brevo.com/v3/smtp/email", { method: "POST", headers: { "api-key": c.secreto, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { email: de.email, ...(de.nombre ? { name: de.nombre } : {}) }, to: [{ email: m.para }], subject: m.asunto, htmlContent: m.html, textContent: m.texto, ...(reply ? { replyTo: { email: reply } } : {}), ...(adj ? { attachment: [{ name: adj.nombre, content: adj.base64 }] } : {}) }) });
  } else if (g === "sendgrid") {
    r = await fetch("https://api.sendgrid.com/v3/mail/send", { method: "POST", headers: { authorization: `Bearer ${c.secreto}`, "content-type": "application/json" },
      body: JSON.stringify({ personalizations: [{ to: [{ email: m.para }] }], from: { email: de.email, ...(de.nombre ? { name: de.nombre } : {}) }, subject: m.asunto,
        content: [{ type: "text/plain", value: m.texto }, { type: "text/html", value: m.html }], ...(reply ? { reply_to: { email: reply } } : {}),
        ...(adj ? { attachments: [{ content: adj.base64, filename: adj.nombre, type: "application/pdf", disposition: "attachment" }] } : {}) }) });
  } else if (g === "mailgun") {
    const dom = d.dominio || de.email.split("@")[1];
    const base = d.region === "us" ? "https://api.mailgun.net" : "https://api.eu.mailgun.net";
    const f = new FormData();
    f.set("from", from); f.set("to", m.para); f.set("subject", m.asunto); f.set("html", m.html); f.set("text", m.texto);
    if (reply) f.set("h:Reply-To", reply);
    if (adj) f.set("attachment", new Blob([Uint8Array.from(atob(adj.base64), (c) => c.charCodeAt(0))], { type: "application/pdf" }), adj.nombre);
    r = await fetch(`${base}/v3/${encodeURIComponent(dom)}/messages`, { method: "POST", headers: { authorization: "Basic " + btoa("api:" + c.secreto) }, body: f });
  } else {
    r = await fetch("https://api.postmarkapp.com/email", { method: "POST", headers: { "X-Postmark-Server-Token": c.secreto, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ From: from, To: m.para, Subject: m.asunto, HtmlBody: m.html, TextBody: m.texto, MessageStream: "outbound", ...(reply ? { ReplyTo: reply } : {}),
        ...(adj ? { Attachments: [{ Name: adj.nombre, Content: adj.base64, ContentType: "application/pdf" }] } : {}) }) });
  }
  if (!r.ok) { console.error("email", g, r.status, (await r.text()).slice(0, 200)); return false; }
  return true;
}

/** Envía por el gestor pedido o, si no se puede, por el primero que esté conectado (Resend, Brevo, SendGrid, Mailgun, Postmark). */
export async function enviarPorGestores(db: Db, eid: string, m: Correo, primero?: string | null): Promise<boolean> {
  const orden = [...new Set([...(GESTORES_EMAIL.includes(primero as GestorEmail) ? [primero as GestorEmail] : []), ...GESTORES_EMAIL])];
  for (const g of orden) if (await enviarPorGestor(db, eid, g, m).catch((e) => { console.error("email", g, e); return false; })) return true;
  return false;
}
