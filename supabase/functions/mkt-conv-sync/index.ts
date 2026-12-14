// Lee las conversaciones de Instagram (DM) y las convierte en leads con su origen en el perfil.
// Portado de las reglas del resumen diario de setting (rules.py / setting_daily.py).
// Modos: ?modo=hora (cada hora: conversaciones con actividad desde la última vez)
//        ?modo=historico (carga inicial por tandas; la lanza el cron mientras quede pendiente)
//        ?modo=iniciar&dias=N (programa la carga histórica de N días)
// Guarda fechas y marcas por mensaje (mkt_conv_msgs) y, para la bandeja del CRM, el texto en mkt_mensajes (no el de clientas ni excluidos).
import { createClient } from "npm:@supabase/supabase-js@2";

const G = "https://graph.facebook.com/v23.0";
const TOKEN = Deno.env.get("META_IG_TOKEN")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const PRESUPUESTO_MS = 110_000;

type Msg = { t: number; me: boolean; text: string; story: string | null; mid?: string; adjunto?: string | null };

// ---------------- reglas (rules.py) ----------------
// Reglas de serie. Cada empresa las puede cambiar en Configuración → Orígenes de Instagram (perfil_cfg.origenes): ver reglasDe().
const LM_SERIE: [string, string[]][] = [
  ["megaguia", ["megagu", "mega guía", "mega guia"]],
  ["entrenamiento", ["entrenamiento", "guía para saber cómo hacer ejercicio", "enfocar el ejercicio", "guia entrenamiento"]],
  ["descubre", ["8 errores", "descubre", "comes sano", "comas sano"]],
  ["laura", ["laura", "menú y todo el proceso", "menu y todo el proceso", "primeros 9 kilos"]],
  ["firmeza", ["firmeza"]], ["libertad", ["libertad"]],
  ["antiansiedad", ["antiansiedad", "anti ansiedad"]], ["antifracaso", ["antifracaso", "anti fracaso"]],
  ["calculadora", ["calculadora"]], ["chip", ["cambio de chip", "chip"]], ["planazo", ["planazo"]],
  ["rebote", ["rebote"]], ["reseteo", ["reseteo"]], ["saciedad", ["saciedad", "saciarte"]], ["trampa", ["trampa"]],
  ["metabolismo", ["metabolismo"]],
];
const INB_SERIE = ["cambio", "quiero", "yo", "transformación", "transformacion"];
let LM_KEYS = LM_SERIE, INB_KW = INB_SERIE;
let BIENV_EXTRA: string[] = [], DM_FRASES = ["acabo de conocerte"], DESTACADA_MS = 86_400_000;
const limpia = (v: unknown, max = 60) => (Array.isArray(v) ? v : []).map((x) => String(x ?? "").trim().toLowerCase().slice(0, max)).filter((x) => x.length >= 2);
/** Aplica las reglas de la empresa (o las de serie si no ha cambiado nada). */
function reglasDe(cfg: any) {
  const o = cfg?.origenes ?? {};
  const inb = limpia(o.inbound, 30);
  INB_KW = inb.length ? [...new Set(inb.flatMap((k) => [k, sinTilde(k).toLowerCase()]))] : INB_SERIE;
  const lm = (Array.isArray(o.regalos) ? o.regalos : []).map((x: any) => [sinTilde(String(x?.k ?? "")).toLowerCase().replace(/[^a-z0-9ñ]/g, ""), limpia(x?.frases)] as [string, string[]])
    .filter(([k, fs]: [string, string[]]) => k && fs.length);
  LM_KEYS = lm.length ? lm : LM_SERIE;
  BIENV_EXTRA = limpia(o.bienvenida, 120);
  DM_FRASES = ["acabo de conocerte", ...limpia(o.dmInfo, 120)];
  const h = Number(o.destacadasHoras);
  DESTACADA_MS = h >= 1 && h <= 24 * 30 ? h * 3_600_000 : 86_400_000;
}
const esDm = (tl: string) => DM_FRASES.some((f) => tl.includes(f));
const DIA = 86_400_000;

/** Mensaje de bienvenida: lo abrimos nosotros a un seguidor nuevo (gracias por seguirme, bienvenida al perfil…), sin que haya comentado ni pedido nada. */
function bienv(t: string) {
  const tl = (t || "").toLowerCase().replace(/\s+/g, " ");
  return BIENV_EXTRA.some((f) => tl.includes(f)) || /muy buenas?\b.{0,120}(siempre que tengo (un )?ratito|cuando tengo (algo de )?tiempo|me gusta pasarme por aqu)/.test(tl) || tl.includes("bienvenida al perfil")
    || tl.includes("darte la bienvenida") || tl.includes("gracias por seg") || tl.includes("me suena")
    || tl.includes("me gusta hablar con mis seguidores") || tl.includes("mensaje de bienvenida") || tl.includes("gente que me sigue")
    || /(te parecer[aá]|te va a (parecer|resultar)|te parece) (un poco )?raro/.test(tl)
    || (/espero que hayas (tenido|pasado) (un )?(muy )?buen[ao]? (día|semana|finde)/.test(tl) && /seguidor|siempre que tengo/.test(tl));
}
// Abrimos nosotros contestando a algo que hizo la persona (comentario, palabra clave, petición): no es bienvenida.
const REACCION = /comentad|comentario|comentab|te escribo por|por tu mensaje|te paso por aqu[ií]|\bcomentas|me has (escrito|mandado|pedido|puesto)|has (pedido|puesto|escrito|mandado)|me pediste|lo que pediste|que me has pedido|en (mi|el|la) (publicaci[oó]n|post|reel|v[ií]deo)|aqu[ií] tienes|te (la|lo|las|los) dejo|te mando (la|el|las|los)|qu[eé] raz[oó]n|no entiendo por ?qu[eé] me dices|totalmente|tienes (toda la )?raz[oó]n/;
// Palabra clave de inbound citada en nuestro mensaje: en mayúsculas o entre comillas («me has escrito CAMBIO», «la palabra "YO"»).
const kwEn = (t: string) => {
  const ws = [...(t || "").matchAll(/["'«“‘]([^"'»”’\s]{2,20})["'»”’]|\b([A-ZÁÉÍÓÚÑ]{2,})\b/g)].map((x) => sinTilde(x[1] ?? x[2]).toLowerCase());
  return INB_KW.find((kw) => ws.includes(sinTilde(kw).toLowerCase())) ?? null;
};
function isProp(t: string) {
  const tl = (t || "").toLowerCase();
  return /(agendar|videollamada|llamada\b).{0,80}(te parece|te va|te viene|reserv|hueco|agenda)/.test(tl)
    || /(te parece bien si agendamos|agendamos una|reserv(a|ar) tu hueco|pasarte.*(agenda|calendario)|te paso.*(agenda|enlace|calendario))/.test(tl)
    || /agendamos|agendar una|te parece bien si agenda|que agendemos|pasarte mi agenda|reservar tu hueco|videollamada/.test(tl);
}
const LINK_RE = /calendario[-_]fitman|\/calendario|leadconnectorhq\.com\/widget|msgsndr\.com|\/widget\/booking|api\.leadconnectorhq/i;
const BOOKED_LEAD = /(he reservado|ya agend|ya reserv|acabo de reserv|cita (queda|quedó|confirmad))/i;
const BOOKED_US = /reserva confirmada|cita agendada/i;
const JOB = /(colaborar con|colaboraci[oó]n|mi curr[ií]cul|\bcv\b|ofrezco mis servicios|busc[aá]is (setter|closer|editor|community)|oferta de (empleo|trabajo)|ampliar (el|tu) equipo)/i;
const JOB_US = /gracias por la propuesta|contentos con c[oó]mo estamos trabajando/i;
const BOTON_RE = /pulsado el (bot[oó]n|ℹ)/i;
// Marca de toque en un botón de story: el mensaje que mandamos (a mano o automático) habla de haber pulsado/tocado el botón o sticker.
const TOQUE_RE = /(puls|toc|diste|dado|clic|click).{0,25}(bot[oó]n|ℹ|sticker)|bot[oó]n.{0,15}(ℹ|info)/i;
const PIDE_INFO = /\binfo\b|informaci[oó]n|inf[oó]rm[ae]|programa|asesor|precio|cu[aá]nto cuesta|c[oó]mo funciona|trabajar contigo|me interesa|quiero empezar|ayuda|ay[uú]dame/;
const isBoton = (t: string) => BOTON_RE.test(t || "") && ((t || "").includes("ℹ") || /info|programa/i.test(t || ""));
const lmDe = (t: string) => { const tl = (t || "").toLowerCase(); for (const [n, ks] of LM_KEYS) if (ks.some((k) => tl.includes(k))) return n; return null; };

function classifyIg(m: Msg[]): [string, string] {
  const tl_ = m.filter((x) => !x.me).map((x) => x.text), tn = m.filter((x) => x.me).map((x) => x.text);
  const allL = tl_.join(" ").toLowerCase();
  if (tl_.some((t) => /^\W*(11|clase\s*1)\W*$/.test(t.trim().toLowerCase())) || /\breto\b|curso\s+gratuito|grupo de whatsapp/.test(allL)) return ["RETO", "lead reto/11/clase"];
  if (tn.slice(0, 12).some((t) => /con el reto|en el reto|al reto|el reto empieza|webinar-organico/.test(t.toLowerCase())) && !tn.slice(0, 1).some(bienv)) return ["RETO", "nuestro msg reto"];
  if (tn.length && tn.slice(0, 2).some((t) => /\breto\b|clase 1|curso gratuito|webinar/.test(t.toLowerCase())) && !bienv(tn[0])
    && ["reto", "clase", "webinar"].some((k) => tn[0].toLowerCase().includes(k))) return ["RETO", "primer msg reto"];
  const btn = m.filter((x) => x.me && isBoton(x.text));
  if (btn.length && m[m.length - 1].t - btn[btn.length - 1].t <= 7 * DIA + DIA - 1) return ["BOTON", "botón ℹ️"];
  const f = m[0], ft = f.text, ftl = ft.toLowerCase();
  if (f.story || m.slice(0, 3).some((x) => x.story)) {
    const lm = lmDe(ft) || lmDe(tn.join(" ").toLowerCase().slice(0, 200));
    if (lm) return [`LM:${lm}`, "story+lm"];
    if (f.me && (ftl.includes("pulsado el botón") || ftl.includes("botón"))) return ["LM:story", "boton"];
    if (!f.me && f.story) return ["LM:story", "respuesta story"];
  }
  if (f.me) {
    // Bienvenida solo si el primer mensaje es el de dar las gracias por seguirnos / bienvenida al perfil.
    // Si abrimos reaccionando a un comentario o a algo que pidió la persona, no es bienvenida.
    if (bienv(ft)) return ["BIENV", "bienvenida"];
    if (/clases? de hoy|(las|ver las) \d? ?clases|enlace de la clase/.test(ftl)) return ["RETO", "nuestro msg clases"];
    const lm = lmDe(ft);
    if (lm) return [`LM:${lm}`, "lm abrimos"];
    if (ftl.includes("pulsado el botón")) return ["LM:story", "boton"];
    if (esDm(ftl)) return ["INB:dm", "acabo de conocerte"];
    if (isBoton(ft)) return ["BOTON", "botón ℹ️"];
    const kw = kwEn(ft);
    if (kw && REACCION.test(ftl)) return [`INB:${kw}`, /coment/.test(ftl) ? "comentario kw" : "palabra kw"];
    // «Has puesto 'Brújula' en el post», «has pedido la palabra clave BRUJULA»: palabra de un reel/regalo.
    const pc = ft.match(/(?:palabra(?: clave)?|has (?:puesto|escrito|comentado)|me has (?:escrito|mandado))\s*(?:la palabra\s*)?["'«“‘]?([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ]{2,})/);
    if (pc && REACCION.test(ftl)) return [`LM:${sinTilde(pc[1]).toLowerCase()}`, /coment|post|publicaci/.test(ftl) ? "comentario kw" : "palabra kw"];
    if (!ft.trim()) return ["OTROS", "?abrimos sin texto"];
    return ["COMENT", REACCION.test(ftl) ? "respuesta a comentario" : "?abrimos sin bienvenida"];
  }
  if (esDm(ftl)) return ["INB:dm", "acabo de conocerte"];
  const stripped = ftl.replace(/[^a-záéíóúñ]/g, "");
  for (const kw of INB_KW) if (stripped === kw || ftl.trim() === kw || (ftl.length < 30 && ftl.includes(kw))) return [`INB:${kw}`, "kw"];
  const lm = lmDe(ft);
  if (lm) return [`LM:${lm}`, "lm lead"];
  // DM info: escriben sin palabra clave pidiendo info del programa (primeros mensajes de la persona).
  if (PIDE_INFO.test(tl_.slice(0, 3).join(" ").toLowerCase())) return ["INB:dm", "pide info"];
  return ["INB:dm", "?dm sin kw"];
}

// ---------------- Graph ----------------
async function g(url: string) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url);
    const j = await r.json().catch(() => ({}));
    if (!j.error) return j;
    if ([4, 17, 32, 613].includes(j.error.code) || r.status >= 500) { await new Promise((s) => setTimeout(s, 2000 * (i + 1))); continue; }
    throw new Error(`${j.error.code}: ${j.error.message}`);
  }
  throw new Error("Meta no responde (límite de llamadas)");
}

async function tokenPagina(igId: string) {
  const j = await g(`${G}/me/accounts?fields=id,access_token,instagram_business_account&limit=100&access_token=${TOKEN}`);
  const p = (j.data ?? []).find((x: any) => x.instagram_business_account?.id === igId) ?? (j.data ?? [])[0];
  if (!p) throw new Error("sin página de Facebook vinculada");
  return p.access_token as string;
}

async function mensajes(convId: string, pt: string, yoId: string, yo: string) {
  let url: string | null = `${G}/${convId}/messages?fields=id,created_time,from,message,story,reply_to,attachments{image_data,video_data,file_url}&limit=100&access_token=${pt}`;
  const out: Msg[] = [];
  for (let n = 0; url && n < 40; n++) { // conversación entera (hasta 4.000 mensajes)
    const d = await g(url);
    for (const x of d.data ?? []) {
      const s = x.story?.reply_to ?? x.story?.mention ?? x.reply_to?.story ?? null;
      const a = x.attachments?.data?.[0];
      out.push({ t: Date.parse(x.created_time), me: x.from?.id === yoId || x.from?.username === yo, text: x.message || "", story: s ? String(s.id ?? s.link ?? "story") : null,
        mid: x.id, adjunto: a ? (a.image_data?.url ?? a.video_data?.url ?? a.file_url ?? "adjunto") : null });
    }
    url = d.paging?.next ?? null;
  }
  return out.sort((a, b) => a.t - b.t);
}

// ---------------- conversación → lead ----------------
function fuenteDe(sistema: string, motivo: string, storyFuente: string | null) {
  if (sistema === "BOTON") return "boton";
  if (sistema === "BIENV") return "bienvenida";
  if (sistema === "COMENT") return "comentarios";
  if (sistema === "INB:dm") return motivo === "acabo de conocerte" || motivo === "pide info" ? "dm" : "otros";
  if (storyFuente) return storyFuente;
  if (sistema === "LM:story") return "stories";
  if (sistema.startsWith("INB:") || sistema.startsWith("LM:")) return "reels";
  return "otros";
}

const sinTilde = (t: string) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
/** Palabra clave que escribe la persona por DM: mensaje corto que contiene una palabra conocida (CTA de un reel, regalo o inbound). */
function kwDe(t: string, ctas: Set<string>) {
  const x = sinTilde(t).replace(/[^A-Z0-9Ñ ]/g, " ").replace(/\s+/g, " ").trim();
  if (!x || x.length > 40) return null;
  if (ctas.has(x)) return x; // el mensaje es solo la palabra
  // Palabra dentro de un mensaje corto («CALCULADORA porfa»): solo palabras largas y poco comunes.
  for (const w of x.split(" ")) if (w.length >= 6 && w !== "QUIERO" && ctas.has(w)) return w;
  return null;
}
/** Marcas de cada mensaje (sin texto): pasos del pipeline y palabra clave. */
function marcasDe(x: Msg, ctas: Set<string>) {
  const out: string[] = [];
  if (x.me && isProp(x.text)) out.push("propuesta");
  if (x.me && LINK_RE.test(x.text)) out.push("enlace");
  if ((!x.me && BOOKED_LEAD.test(x.text)) || (x.me && BOOKED_US.test(x.text))) out.push("agenda");
  if (x.me && bienv(x.text)) out.push("bienvenida");
  if (!x.me && x.story) out.push("story");
  if (x.me && TOQUE_RE.test(x.text)) out.push("boton"); // respuesta automática a quien pulsa un botón de una story (ℹ️ info o regalo)
  if (!x.me) { const k = kwDe(x.text, ctas); if (k) out.push("kw:" + k); }
  return out;
}

async function analizar(empresa: string, conv: any, m: Msg[], excl: Excl, stories: Map<string, number>, igUser: string, pt?: string) {
  if (!m.length) return null;
  let [cat, motivo] = classifyIg(m);
  // Regla 7 días: un inbound que responde a una bienvenida nuestra de hace ≤ 7 días cuenta como Bienvenida.
  if (cat.startsWith("INB")) {
    const b = m.find((x) => x.me && bienv(x.text));
    if (b) {
      const ref = m.find((y) => !y.me && y.t > b.t);
      if (!ref || ref.t - b.t < 8 * DIA) { cat = "BIENV"; motivo = "regla 7 días"; }
    }
  }
  const otro = (conv.participants?.data ?? []).find((p: any) => p.id !== igUser && p.username !== excl.yo);
  const usuario = otro?.username ?? null;
  const leadFirst = m.find((x) => !x.me);
  let excluido: string | null = null;
  if (cat === "RETO") excluido = "webinar/reto";
  else if ((usuario && excl.ig.has(usuario.toLowerCase())) || excl.conv.has(conv.id)) excluido = "clienta";
  else if ((leadFirst && JOB.test(leadFirst.text)) || m.some((x) => x.me && JOB_US.test(x.text))) excluido = "candidato/proveedor";
  // Stories: si la story respondida se publicó hace más de 24 h, venía de destacadas.
  const sr = m.find((x) => !x.me && x.story);
  let storyFuente: string | null = null;
  if (sr && sr.story) {
    let pub = stories.get(sr.story), anuncio = false;
    // Story que no tenemos guardada: preguntar a Instagram. Los anuncios sí se pueden leer (tipo AD);
    // las stories orgánicas caducadas no. Como guardamos todas las stories desde que empezó la sync,
    // una story desconocida e ilegible respondida >24 h después de empezar es anterior: viene de una destacada.
    if (pub == null && /^\d+$/.test(sr.story) && pt) {
      try {
        const j = await g(`${G}/${sr.story}?fields=timestamp,media_product_type&access_token=${pt}`);
        if (j.media_product_type === "AD") anuncio = true;
        else if (j.timestamp) { pub = Date.parse(j.timestamp); stories.set(sr.story, pub); }
      } catch (_) { if (stories.size && sr.t - Math.min(...stories.values()) > DIA) pub = 0; }
    }
    storyFuente = anuncio || pub == null ? "stories" : (sr.t - pub > DESTACADA_MS ? "destacadas" : "stories");
  }
  const [sistema, subtipo] = cat === "INB:dm" ? ["DM", ""] : cat.includes(":") ? [cat.split(":")[0], cat.split(":")[1]] : [cat, ""];
  const fm = m.findIndex((x) => x.me);
  const resp = fm >= 0 ? m.slice(fm + 1).find((x) => !x.me) : undefined;
  const ours = m.filter((x) => x.me);
  const iso = (t?: number) => (t ? new Date(t).toISOString() : null);
  return {
    empresa_id: empresa, canal: "IG", conv_id: conv.id, usuario, usuario_id: otro?.id ?? null,
    fuente: fuenteDe(cat, motivo, storyFuente), sistema, subtipo: subtipo.toUpperCase(), motivo, excluido,
    escribio_primero: !m[0].me, story_id: sr?.story ?? null,
    primer_at: iso(m[0].t), respuesta_at: iso(resp?.t),
    propuesta_at: iso(ours.find((x) => isProp(x.text))?.t), enlace_at: iso(ours.find((x) => LINK_RE.test(x.text))?.t),
    agenda_aviso_at: iso(m.find((x) => (!x.me && BOOKED_LEAD.test(x.text)) || (x.me && BOOKED_US.test(x.text)))?.t),
    ultimo_at: iso(m[m.length - 1].t), actualizado: new Date().toISOString(),
    // Mensajes (sin texto) para medir cada petición por separado; no se guardan los de clientas ni excluidos.
    _msgs: excluido ? [] : m.map((x) => ({ empresa_id: empresa, conv_id: conv.id, at: new Date(x.t).toISOString(), nos: x.me, marcas: marcasDe(x, excl.ctas) })),
    // Texto de los mensajes para la bandeja del CRM (mkt_mensajes); tampoco el de clientas ni excluidos.
    _texto: excluido || !otro?.id ? [] : m.filter((x) => x.mid).map((x) => ({ mid: x.mid, empresa_id: empresa, canal: "IG", contacto: otro.id, conv_id: conv.id,
      at: new Date(x.t).toISOString(), nos: x.me, texto: x.text, adjunto: x.adjunto ?? null, story: x.story, origen: "sync" })),
  };
}

type Excl = { ig: Set<string>; conv: Set<string>; yo: string; ctas: Set<string> };

async function procesar(c: any, modo: string, t0: number) {
  const { data: est } = await db.from("mkt_conv_estado").select("*").eq("ig_user_id", c.ig_user_id).maybeSingle();
  if (modo === "historico" && !est?.hist_desde) return { cuenta: c.username, nada: true };
  const pt = await tokenPagina(c.ig_user_id);
  const { data: ex } = await db.from("mkt_excluidos").select("tipo,valor").eq("empresa_id", c.empresa_id);
  const { data: emp } = await db.from("mkt_empresas").select("perfil_cfg").eq("id", c.empresa_id).maybeSingle();
  reglasDe(emp?.perfil_cfg);
  const { data: cm } = await db.from("mkt_ig_media").select("cta").eq("ig_user_id", c.ig_user_id).not("cta", "is", null);
  const ctas = new Set<string>([...(cm ?? []).map((x: any) => sinTilde(x.cta)), ...INB_KW.map(sinTilde), ...LM_KEYS.map(([n]) => sinTilde(n))]);
  const excl: Excl = { ctas, yo: c.username, ig: new Set((ex ?? []).filter((x) => x.tipo === "ig").map((x) => x.valor.toLowerCase())), conv: new Set((ex ?? []).filter((x) => x.tipo === "conv_id").map((x) => x.valor)) };
  const { data: st } = await db.from("mkt_ig_media").select("ig_media_id,publicado").eq("tipo", "STORY").eq("ig_user_id", c.ig_user_id);
  const stories = new Map<string, number>((st ?? []).map((s) => [s.ig_media_id, Date.parse(s.publicado)]));

  // Hasta dónde mirar: cada hora, desde la última sync menos 1 h; en histórico, hasta hist_desde.
  const limite = modo === "historico" ? Date.parse(est.hist_desde) : (est?.ultima_sync ? Date.parse(est.ultima_sync) - 3600_000 : Date.now() - 2 * DIA);
  const inicio = Date.now();
  let after: string | null = modo === "historico" ? est?.hist_after ?? null : null;
  let viejas = 0, hechas = 0, fin = false, minDia = Infinity;
  const filas: any[] = [];
  while (!fin) {
    if (Date.now() - t0 > PRESUPUESTO_MS) break;
    const u = new URL(`${G}/me/conversations`);
    u.searchParams.set("platform", "instagram"); u.searchParams.set("fields", "id,updated_time,participants"); u.searchParams.set("limit", "50");
    u.searchParams.set("access_token", pt); if (after) u.searchParams.set("after", after);
    const d = await g(u.toString());
    const nuevas = [];
    for (const cv of d.data ?? []) {
      if (Date.parse(cv.updated_time) < limite) { viejas++; continue; }
      viejas = 0; nuevas.push(cv);
    }
    for (let i = 0; i < nuevas.length; i += 16) {
      const lote = nuevas.slice(i, i + 16);
      const res = await Promise.all(lote.map(async (cv) => {
        try { return await analizar(c.empresa_id, cv, await mensajes(cv.id, pt, c.ig_user_id, c.username), excl, stories, c.ig_user_id, pt); } catch (_) { return null; }
      }));
      for (const r of res) if (r) { filas.push(r); minDia = Math.min(minDia, Date.parse(r.primer_at!)); }
      hechas += lote.length;
    }
    after = d.paging?.cursors?.after ?? null;
    if (!d.paging?.next || viejas >= 150) fin = true;
    if (filas.length >= 200 || fin) { await guardar(filas); filas.length = 0; }
  }
  await guardar(filas);
  const desde = new Date(Math.min(minDia, modo === "historico" ? Date.now() : limite) - DIA).toISOString().slice(0, 10);
  if (hechas) { const { error } = await db.rpc("mkt_embudo_recalcular", { eid: c.empresa_id, desde }); if (error) throw new Error(error.message); }
  const upd: any = { ig_user_id: c.ig_user_id, ultimo_error: null, actualizado: new Date().toISOString() };
  if (modo === "historico") { upd.hist_after = fin ? null : after; if (fin) upd.hist_desde = null; }
  else {
    upd.ultima_sync = new Date(inicio).toISOString();
    // Si no ha dado tiempo, lo que falta lo termina la carga por tandas.
    if (!fin && !est?.hist_desde) { upd.hist_desde = new Date(limite).toISOString(); upd.hist_after = after; }
  }
  await db.from("mkt_conv_estado").upsert(upd);
  return { cuenta: c.username, conversaciones: hechas, terminado: fin };
}

async function guardar(filas: any[]) {
  if (!filas.length) return;
  const msgs = new Map<string, any>();
  for (const f of filas) for (const x of f._msgs ?? []) {
    const k = `${x.conv_id}|${x.at}|${x.nos}`, y = msgs.get(k);
    if (y) y.marcas = [...new Set([...y.marcas, ...x.marcas])]; else msgs.set(k, x);
  }
  const { error } = await db.from("mkt_leads").upsert(filas.map(({ _msgs, _texto, ...f }) => f), { onConflict: "empresa_id,canal,conv_id" });
  if (error) throw new Error(error.message);
  // Bandeja del CRM: texto de los mensajes (los que ya estaban, p. ej. llegados por el webhook, no se tocan).
  const textos = filas.flatMap((f) => f._texto ?? []);
  for (let i = 0; i < textos.length; i += 500) {
    const { error: e3 } = await db.from("mkt_mensajes").upsert(textos.slice(i, i + 500), { onConflict: "mid", ignoreDuplicates: true });
    if (e3) console.error("mkt_mensajes", e3.message);
  }
  const ms = [...msgs.values()];
  for (let i = 0; i < ms.length; i += 1000) {
    const { error: e2 } = await db.from("mkt_conv_msgs").upsert(ms.slice(i, i + 1000), { onConflict: "conv_id,at,nos" });
    if (e2) throw new Error(e2.message);
  }
}

Deno.serve(async (req) => {
  const t0 = Date.now();
  const { data: cfg } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!cfg?.valor || req.headers.get("x-sync-key") !== cfg.valor) return new Response("no autorizado", { status: 401 });
  const q = new URL(req.url).searchParams;
  const modo = q.get("modo") === "historico" ? "historico" : q.get("modo") === "iniciar" ? "iniciar" : "hora";
  const { data: cuentas } = await db.from("mkt_ig_cuentas").select("ig_user_id,username,empresa_id").eq("activa", true);
  const res = [];
  for (const c of cuentas ?? []) {
    try {
      if (modo === "iniciar") {
        const dias = Math.min(Math.max(Number(q.get("dias")) || 90, 1), 400);
        await db.from("mkt_conv_estado").upsert({ ig_user_id: c.ig_user_id, hist_desde: new Date(Date.now() - dias * DIA).toISOString(), hist_after: null });
        res.push({ cuenta: c.username, historico_dias: dias });
      } else res.push(await procesar(c, modo, t0));
    } catch (e) {
      await db.from("mkt_conv_estado").upsert({ ig_user_id: c.ig_user_id, ultimo_error: String(e).slice(0, 500) });
      res.push({ cuenta: c.username, error: String(e) });
    }
  }
  return Response.json({ modo, res });
});
