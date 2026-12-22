// Clasifica reels con Gemini viendo el vídeo (imagen + sonido): idea, gancho (formato), frase de gancho y resumen.
// Guarda la propuesta en mkt_ig_media.ia_*; con aplicar=1 la copia a la ficha (mkt_piezas.tema/estilo) solo si está vacía.
// Parámetros: ?n=3 (reels por llamada), ?ids=a,b (reels concretos), ?aplicar=1, ?modelo=...
// ?modo=duracion: solo apunta la duración de los reels que no la tienen (de la cabecera del vídeo; Instagram no la da por API).
// Protegida con la cabecera x-sync-key. Clave de Gemini: Conexiones o el secreto GEMINI_API_KEY.
import { createClient } from "npm:@supabase/supabase-js@2";
import { modelosGemini, olvidarSiRetirado } from "./gemini-modelos.ts";
import { apuntar, claves } from "./ia.ts";

const G = "https://graph.facebook.com/v23.0";
const GM = "https://generativelanguage.googleapis.com";
const TOKEN = Deno.env.get("META_IG_TOKEN")!;
let KEY = ""; // la de la empresa de cada reel (Conexiones) o la del servidor
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const IDEAS_DEF = ["Relación con la comida", "Comer más", "Fuerza", "Mentalidad", "Casos de éxito"];
const ESTILOS_DEF = ["POV", "A cámara", "Pantalla verde", "Pantalla dividida", "Vlog", "Comparación platos", "Lista", "Voz en off", "Tutorial"];

class Cuota extends Error {}
class Temporal extends Error {} // Gemini saturado: se reintenta en la siguiente llamada

async function videoUrl(id: string): Promise<string | null> {
  const u = new URL(`${G}/${id}`);
  u.searchParams.set("fields", "media_url,media_type");
  u.searchParams.set("access_token", TOKEN);
  const j = await (await fetch(u)).json();
  if (j.error) throw new Error(`Instagram: ${j.error.message}`);
  return j.media_type === "VIDEO" ? j.media_url ?? null : null;
}

const MAX_S = 300;

async function subirGemini(bytes: ArrayBuffer, mime: string): Promise<{ name: string; uri: string }> {
  const ini = await fetch(`${GM}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      "x-goog-api-key": KEY, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(bytes.byteLength), "X-Goog-Upload-Header-Content-Type": mime,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: "reel" } }),
  });
  if (ini.status === 429) throw new Cuota("límite de Gemini");
  const up = ini.headers.get("x-goog-upload-url");
  if (!up) throw new Error(`Gemini subida: ${ini.status} ${(await ini.text()).slice(0, 200)}`);
  const r = await fetch(up, { method: "POST", headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" }, body: bytes });
  const j = await r.json();
  if (!j.file?.name) throw new Error(`Gemini subida: ${JSON.stringify(j).slice(0, 200)}`);
  let f = j.file;
  for (let i = 0; i < 30 && f.state === "PROCESSING"; i++) {
    await new Promise((s) => setTimeout(s, 2000));
    f = await (await fetch(`${GM}/v1beta/${f.name}`, { headers: { "x-goog-api-key": KEY } })).json();
  }
  if (f.state !== "ACTIVE") throw new Error(`Gemini: vídeo no procesado (${f.state})`);
  return { name: f.name, uri: f.uri };
}

function prompt(ideas: string[], estilos: string[], caption: string) {
  return `Eres analista de contenido de una cuenta de Instagram de un coach de nutrición y fuerza.
Mira y escucha el reel completo y clasifícalo.

1. idea: el ángulo del reel, es decir, el problema o deseo concreto del público al que habla. Elige UNO de esta lista: ${ideas.map((x) => `"${x}"`).join(", ")}.
   Elige el más concreto que encaje (por ejemplo, si habla de menopausia es "Menopausia" aunque también hable de mentalidad).
   "Casos de éxito" solo si el reel muestra el resultado o la historia de una clienta o cliente.
   Solo si ninguno encaja de verdad, propone un ángulo nuevo corto (2-4 palabras) empezando por "Nueva: ". Debe ser poco habitual.
2. gancho: el formato visual del vídeo, sobre todo en los primeros segundos. Elige UNO de: ${estilos.map((x) => `"${x}"`).join(", ")}.
   Si ninguno encaja, propone uno nuevo corto empezando por "Nuevo: ".
3. frase: la frase o texto de gancho de los primeros 3 segundos (lo que se dice o se lee en pantalla), literal y breve.
4. resumen: de qué va el reel, en una frase de máximo 20 palabras.

Responde en español. El pie de foto es solo contexto, guíate por el vídeo:
"""${caption.slice(0, 800)}"""`;
}

async function clasificar(file: { uri: string }, mime: string, texto: string, modelo: string) {
  const r = await fetch(`${GM}/v1beta/models/${modelo}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ file_data: { mime_type: mime, file_uri: file.uri } }, { text: texto }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: { idea: { type: "STRING" }, gancho: { type: "STRING" }, frase: { type: "STRING" }, resumen: { type: "STRING" } },
          required: ["idea", "gancho", "frase", "resumen"],
        },
      },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 429) throw new Cuota(`límite de ${modelo}: ${String(j.error?.message ?? "").slice(0, 160)}`);
  if (j.error) { olvidarSiRetirado(String(j.error.message ?? "")); throw Object.assign(new Error(`Gemini ${j.error.code}: ${j.error.message}`), { code: j.error.code, status: r.status }); }
  const t = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
  return JSON.parse(t);
}

/** Duración en segundos leída de la caja «mvhd» de un MP4; null si no está en estos bytes. */
function duracionMp4(b: Uint8Array): number | null {
  for (let i = 4; i < b.length - 32; i++) {
    if (b[i] !== 0x6d || b[i + 1] !== 0x76 || b[i + 2] !== 0x68 || b[i + 3] !== 0x64) continue; // "mvhd"
    const dv = new DataView(b.buffer, b.byteOffset), v = b[i + 4];
    const ts = dv.getUint32(i + (v === 1 ? 24 : 16)), d = v === 1 ? Number(dv.getBigUint64(i + 28)) : dv.getUint32(i + 20);
    return ts ? Math.round((d / ts) * 10) / 10 : null;
  }
  return null;
}

async function syncDuraciones() {
  const t0 = Date.now();
  const { data: ms } = await db.from("mkt_ig_media").select("ig_media_id").eq("tipo", "REELS").is("duracion_s", null).is("ia_error", null)
    .order("publicado", { ascending: false }).limit(200);
  let ok = 0, sin = 0;
  for (const m of ms ?? []) {
    if (Date.now() - t0 > 100_000) break;
    try {
      const url = await videoUrl(m.ig_media_id);
      if (!url) { sin++; await db.from("mkt_ig_media").update({ duracion_s: 0 }).eq("ig_media_id", m.ig_media_id); continue; } // 0 = sin dato
      let d = duracionMp4(new Uint8Array(await (await fetch(url, { headers: { Range: "bytes=0-262143" } })).arrayBuffer()));
      if (d == null) d = duracionMp4(new Uint8Array(await (await fetch(url)).arrayBuffer()));
      if (d == null) { sin++; await db.from("mkt_ig_media").update({ duracion_s: 0 }).eq("ig_media_id", m.ig_media_id); continue; }
      await db.from("mkt_ig_media").update({ duracion_s: d }).eq("ig_media_id", m.ig_media_id);
      ok++;
    } catch (_) { sin++; }
  }
  return { duraciones: ok, sin_dato: sin, pendientes: (ms ?? []).length - ok - sin };
}

const cerca = (v: string, lista: string[]) => {
  const n = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  return lista.find((x) => n(x) === n(v)) ?? v.trim();
};

Deno.serve(async (req) => {
  const { data: cfg } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!cfg?.valor || req.headers.get("x-sync-key") !== cfg.valor) return new Response("no autorizado", { status: 401 });
  const q = new URL(req.url).searchParams;
  if (q.get("modo") === "duracion") return Response.json(await syncDuraciones());
  const n = Math.min(Number(q.get("n") || 3), 10), aplicar = q.get("aplicar") === "1";
  const ids = (q.get("ids") || "").split(",").map((x) => x.trim()).filter(Boolean);

  let sel = db.from("mkt_ig_media").select("ig_media_id,empresa_id,pieza_id,caption,permalink,duracion_s").eq("tipo", "REELS");
  sel = ids.length ? sel.in("ig_media_id", ids) : sel.is("ia_at", null).is("ia_error", null).order("publicado", { ascending: false }).limit(n);
  const { data: ms, error } = await sel;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const t0 = Date.now(), res: any[] = [], agotados = new Set<string>();
  for (const m of ms ?? []) {
    if (Date.now() - t0 > 100_000) break;
    // Solo Gemini ve vídeos: con la clave de la empresa y, si no tiene, con la del servidor.
    KEY = (await claves(db, m.empresa_id)).gemini[0]?.k ?? "";
    if (!KEY) { res.push({ reel: m.permalink, parado: "Falta conectar Gemini" }); continue; }
    // Primero Flash-Lite: más barato y en las pruebas clasificó igual de bien.
    const modelos = q.get("modelo") ? [q.get("modelo")!] : await modelosGemini(KEY, "ligero");
    // Vídeos largos (directos guardados como reel) no caben en la función: se marcan y se saltan.
    if (Number(m.duracion_s) > MAX_S) {
      await db.from("mkt_ig_media").update({ ia_error: `vídeo demasiado largo (${Math.round(Number(m.duracion_s) / 60)} min)` }).eq("ig_media_id", m.ig_media_id);
      res.push({ reel: m.permalink, saltado: "vídeo largo" });
      continue;
    }
    // Marca previa: si la función se cae con este vídeo, no bloquea a los siguientes.
    await db.from("mkt_ig_media").update({ ia_error: "procesando (si se queda así, el vídeo no cabe)" }).eq("ig_media_id", m.ig_media_id);
    const { data: emp } = await db.from("mkt_empresas").select("listas").eq("id", m.empresa_id).maybeSingle();
    const ok = (a: any) => Array.isArray(a) && a.length ? a : null;
    const ideas = ok(emp?.listas?.ideas) ?? IDEAS_DEF, estilos = ok(emp?.listas?.estilos) ?? ESTILOS_DEF;
    let file: { name: string; uri: string } | null = null;
    try {
      const url = await videoUrl(m.ig_media_id);
      if (!url) throw new Error("sin vídeo");
      const v = await fetch(url);
      if (!v.ok) throw new Error(`descarga vídeo ${v.status}`);
      const mime = v.headers.get("content-type")?.split(";")[0] || "video/mp4";
      const bytes = await v.arrayBuffer();
      const dur = duracionMp4(new Uint8Array(bytes));
      if (dur != null) await db.from("mkt_ig_media").update({ duracion_s: dur }).eq("ig_media_id", m.ig_media_id);
      file = await subirGemini(bytes, mime);
      // Cada modelo tiene su propia cuota gratuita: si uno está agotado o saturado, se prueba el siguiente.
      let out: any = null, modelo = "", ultimo: any = null, cuotas = 0;
      for (const mo of modelos) {
        if (agotados.has(KEY + mo)) { cuotas++; continue; }
        try { out = await clasificar(file, mime, prompt(ideas, estilos, m.caption || ""), mo); modelo = mo; apuntar(db, { empresa_id: m.empresa_id, tarea: "video", proveedor: "gemini", modelo: mo, ok: true }); break; }
        catch (e: any) {
          apuntar(db, { empresa_id: m.empresa_id, tarea: "video", proveedor: "gemini", modelo: mo, ok: false, error: String(e.message ?? e).slice(0, 300) });
          if (e instanceof Cuota) { agotados.add(KEY + mo); cuotas++; ultimo = e; continue; }
          // Modelo retirado, inexistente o caído: el siguiente. Otro fallo (vídeo no válido…) se apunta en el reel.
          if (!(e.status >= 500 || e.status === 404 || /no longer available|not found|deprecated/i.test(String(e.message)))) throw e;
          ultimo = e;
        }
      }
      if (!out && cuotas === modelos.length) throw new Cuota(String(ultimo?.message ?? ultimo));
      if (!out) throw new Temporal(String(ultimo ?? "ningún modelo disponible"));
      const idea = cerca(String(out.idea || ""), ideas), gancho = cerca(String(out.gancho || ""), estilos);
      await db.from("mkt_ig_media").update({
        ia_idea: idea, ia_gancho: gancho, ia_frase: out.frase ?? null, ia_resumen: out.resumen ?? null,
        ia_modelo: modelo, ia_at: new Date().toISOString(), ia_error: null,
      }).eq("ig_media_id", m.ig_media_id);
      if (aplicar && m.pieza_id) {
        const { data: p } = await db.from("mkt_piezas").select("tema,estilo").eq("empresa_id", m.empresa_id).eq("id", m.pieza_id).maybeSingle();
        const upd: any = {};
        if (p && !p.tema && !idea.startsWith("Nueva")) upd.tema = idea;
        if (p && !p.estilo && !gancho.startsWith("Nuevo")) upd.estilo = gancho;
        if (Object.keys(upd).length) await db.from("mkt_piezas").update(upd).eq("empresa_id", m.empresa_id).eq("id", m.pieza_id);
      }
      res.push({ reel: m.permalink, idea, gancho, frase: out.frase, resumen: out.resumen, modelo });
    } catch (e) {
      if (e instanceof Cuota || e instanceof Temporal) await db.from("mkt_ig_media").update({ ia_error: null }).eq("ig_media_id", m.ig_media_id);
      if (e instanceof Cuota) { res.push({ reel: m.permalink, parado: e.message.slice(0, 250) }); break; }
      if (e instanceof Temporal) { res.push({ reel: m.permalink, reintentar: e.message.slice(0, 200) }); continue; }
      await db.from("mkt_ig_media").update({ ia_error: String(e).slice(0, 300) }).eq("ig_media_id", m.ig_media_id);
      res.push({ reel: m.permalink, error: String(e).slice(0, 300) });
    } finally {
      if (file) await fetch(`${GM}/v1beta/${file.name}`, { method: "DELETE", headers: { "x-goog-api-key": KEY } }).catch(() => {});
    }
  }
  return Response.json({ hechos: res.length, res });
});
