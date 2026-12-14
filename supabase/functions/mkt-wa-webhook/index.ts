// Webhook de nuestro servidor WhatsApp (Evolution API): cada mensaje nuevo, de un chat o de un grupo, nuestro o del otro,
// entra al momento en mkt_mensajes (canal 'WA') y la bandeja de Conversaciones lo muestra en directo.
//   POST ?e=<empresa>&k=<token>   (Evolution) evento «messages.upsert»; el token está en la credencial «evolution» (datos.webhook_token)
// La dirección la da de alta mkt-conexiones en cada instancia al comprobar el número. No toca la integración con Chatwoot.
// Despliegue con verify_jwt = false: Evolution no manda JWT; la función comprueba el token.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const ok = () => new Response("ok");

/** Teléfono (solo dígitos) o id de grupo de un «jid» de WhatsApp. Los «@lid» (ids ocultos) se cambian por su número si viene. */
function jid(j: string | undefined, alt?: string) {
  const x = String(j ?? "");
  if (x.endsWith("@lid") && alt) return jid(alt);
  if (x.endsWith("@g.us")) return x;
  if (x.endsWith("@s.whatsapp.net") || x.endsWith("@c.us")) return x.split("@")[0].split(":")[0].replace(/\D/g, "");
  return "";
}
/** Texto que se ve en la bandeja para cada tipo de mensaje. */
function textoDe(m: Record<string, any> = {}) {
  const t = m.conversation ?? m.extendedTextMessage?.text ?? m.imageMessage?.caption ?? m.videoMessage?.caption ?? m.documentMessage?.caption
    ?? m.ephemeralMessage?.message?.conversation ?? m.ephemeralMessage?.message?.extendedTextMessage?.text;
  if (t) return String(t);
  if (m.imageMessage) return "📷 Foto";
  if (m.videoMessage) return "🎥 Vídeo";
  if (m.audioMessage) return m.audioMessage.ptt ? "🎤 Audio" : "🎵 Audio";
  if (m.documentMessage || m.documentWithCaptionMessage) return `📄 ${m.documentMessage?.fileName ?? "Documento"}`;
  if (m.stickerMessage) return "Sticker";
  if (m.locationMessage) return "📍 Ubicación";
  if (m.contactMessage || m.contactsArrayMessage) return "👤 Contacto";
  if (m.reactionMessage) return m.reactionMessage.text ? `Reacción ${m.reactionMessage.text}` : "";
  if (m.pollCreationMessage || m.pollCreationMessageV3) return `📊 ${(m.pollCreationMessage ?? m.pollCreationMessageV3).name ?? "Encuesta"}`;
  return "";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok();
  const u = new URL(req.url);
  const eid = u.searchParams.get("e") ?? "", k = u.searchParams.get("k") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(eid) || k.length < 20) return new Response("no", { status: 403 });
  const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
  if (!sv || sv.datos?.webhook_token !== k) return new Response("no", { status: 403 });

  const b = await req.json().catch(() => null);
  const ev = String(b?.event ?? "").toLowerCase().replace("_", ".");
  if (ev !== "messages.upsert") return ok();
  const inst = String(b.instance ?? "");
  const { data: nums } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
  const numero = (nums ?? []).find((n: any) => n.datos?.modo === "evo" && n.datos?.instancia === inst)?.herramienta ?? null;
  if (!numero) return ok(); // instancia que la app no usa

  const lista = Array.isArray(b.data) ? b.data : b.data?.messages ?? [b.data];
  const filas = [];
  const grupos = new Set<string>();
  for (const d of lista) {
    const key = d?.key ?? {};
    if (!key.id || String(key.remoteJid ?? "").endsWith("@broadcast")) continue;
    const contacto = jid(key.remoteJid, key.remoteJidAlt ?? key.senderPn ?? d.senderPn);
    if (!contacto) continue;
    const texto = textoDe(d.message ?? {});
    if (!texto) continue; // avisos internos de WhatsApp (claves, ediciones…)
    const grupo = contacto.endsWith("@g.us");
    if (grupo) grupos.add(contacto);
    const ts = Number(d.messageTimestamp ?? 0);
    filas.push({
      mid: `wa:${key.id}`, empresa_id: eid, canal: "WA", contacto, numero, conv_id: inst,
      at: new Date(ts > 0 ? ts * 1000 : Date.now()).toISOString(), nos: !!key.fromMe, texto, origen: "webhook",
      autor: key.fromMe ? null : (d.pushName || null),
      autor_tel: grupo && !key.fromMe ? jid(key.participant, key.participantAlt ?? key.participantPn) || null : null,
    });
  }
  if (filas.length) {
    const { error } = await db.from("mkt_mensajes").upsert(filas, { onConflict: "mid", ignoreDuplicates: true });
    if (error) console.error("wa guardar", error.message);
  }
  // Nombre de los grupos nuevos (una vez).
  if (grupos.size && sv.datos?.url) {
    const t = (async () => {
      const { data: ya } = await db.from("mkt_wa_grupos").select("jid,nombre").eq("empresa_id", eid).in("jid", [...grupos]);
      for (const g of grupos) {
        if (ya?.find((x: any) => x.jid === g)?.nombre) continue;
        const r = await fetch(`${String(sv.datos.url).replace(/\/+$/, "")}/group/findGroupInfos/${encodeURIComponent(inst)}?groupJid=${encodeURIComponent(g)}`, { headers: { apikey: sv.secreto } }).catch(() => null);
        const j = r?.ok ? await r.json().catch(() => null) : null;
        if (j?.subject) await db.from("mkt_wa_grupos").update({ nombre: j.subject }).eq("empresa_id", eid).eq("jid", g);
      }
    })().catch((e) => console.error("wa grupo", e));
    (globalThis as any).EdgeRuntime?.waitUntil?.(t);
  }
  return ok();
});
