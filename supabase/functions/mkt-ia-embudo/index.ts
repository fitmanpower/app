// Asistente de IA para configurar los pasos y métricas de un embudo hablando en lenguaje normal.
// La app manda la lista actual de métricas, las fuentes automáticas disponibles y lo que pide el usuario;
// Gemini devuelve SOLO las métricas nuevas o cambiadas (+ las claves a quitar) y un resumen; la app lo junta con la lista actual. La app lo enseña y solo se guarda si el usuario acepta.
// Solo admin o editor de la empresa del embudo. Cuerpo: { embudo, mensaje, historial: [{rol:"yo"|"ia", t}], metricas, fuentes }.
import { createClient } from "npm:@supabase/supabase-js@2";

const GM = "https://generativelanguage.googleapis.com";
const KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
// Primero el rápido (responde en segundos); si falla o no hay cupo, los demás.
const MODELOS = ["gemini-2.5-flash-lite", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-flash-latest", "gemini-2.0-flash"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

const REGLAS = `Eres el asistente que configura las métricas de un embudo de marketing en una app de un negocio de coaching (FitManPower).
El usuario no es técnico: te habla en español normal. Tú cambias la lista de métricas y le respondes breve y claro (2-4 frases, sin jerga, sin claves técnicas).

Cada métrica (fila de la tabla) tiene:
- k: clave única en minúsculas_con_guiones_bajos (no cambies las claves que ya existen; para nuevas, créala a partir del nombre).
- n: nombre visible. g: grupo/sección (usa los grupos que ya existen si encaja; puedes crear otro).
- origen: "manual" (se escribe a mano), "auto" (sale sola de una herramienta: rellena fuente con una clave de la lista FUENTES) o "formula" (se calcula: rellena f).
- f: fórmula con + - * / y paréntesis usando SOLO claves k de otras métricas de la lista (p. ej. "inversion / leads"). Nunca uses la propia clave.
- fmt: "num", "eur", "pct" (se guarda como fracción 0-1: un 35 % es 0.35), "x" (multiplicador, ROAS) o "tiempo" (segundos).
- rel: lista opcional de porcentajes que se muestran debajo del número: {k: otra métrica, t: texto corto como "de los registros", modo: "pct" (este ÷ k) o "caida" (cuánto baja respecto a k)}.
- obj: objetivo opcional (mismo formato que el valor; en pct, fracción). mejor: "alto" si cuanto más mejor, "bajo" si cuanto menos mejor, "" si da igual.
- ayuda: una frase que explica de dónde sale o cómo se calcula. color: "pct" si se juzga por su primer rel en vez de por el número.
- oculta: true solo para datos auxiliares que no deben verse en la tabla. clase: no la toques.
- pide: si el usuario dice que un dato sale de una herramienta que NO está en FUENTES (p. ej. Stripe, Hotmart, ManyChat, Calendly, un Google Sheet…), pon origen "manual" y pide = "Herramienta · qué dato" (p. ej. "Stripe · cobros del mes"); explícale que esa conexión aún no existe y que mientras tanto se escribe a mano.

Reglas:
- Devuelve en metricas SOLO las métricas nuevas o las que cambias (cada una completa, con todos sus campos). Las que no cambian NO las mandes: se quedan como están.
- Para mover una métrica a otro grupo, mándala con el g nuevo. Para borrar métricas, pon sus claves en quitar.
- Si una herramienta está en FUENTES pero conectada=false o listo=false, úsala igual (origen auto) y dile que hay que conectarla en Conexiones / que pronto saldrá sola.
- Si al borrar una métrica otras fórmulas la usan, avísalo y ajústalas o bórralas también.
- Si la petición es ambigua o falta algo importante, no cambies nada (metricas = null) y haz UNA pregunta corta.
- Si solo pregunta algo (no pide cambios), responde y deja metricas = null.
- cambios: lista corta de lo que has cambiado en frases simples ("Añadida «Emails abiertos» en Captación, sale de GoHighLevel").`;

const S_REL = { type: "OBJECT", properties: { k: { type: "STRING" }, t: { type: "STRING" }, modo: { type: "STRING", enum: ["pct", "caida", "valor"] } }, required: ["k", "t"] };
const S_MET = {
  type: "OBJECT",
  properties: {
    k: { type: "STRING" }, n: { type: "STRING" }, g: { type: "STRING" },
    origen: { type: "STRING", enum: ["manual", "auto", "formula"] },
    fuente: { type: "STRING", nullable: true }, f: { type: "STRING", nullable: true },
    fmt: { type: "STRING", enum: ["num", "eur", "pct", "x", "tiempo"] },
    rel: { type: "ARRAY", items: S_REL, nullable: true },
    obj: { type: "NUMBER", nullable: true }, mejor: { type: "STRING", nullable: true },
    ayuda: { type: "STRING", nullable: true }, color: { type: "STRING", enum: ["valor", "pct"], nullable: true },
    oculta: { type: "BOOLEAN", nullable: true }, clase: { type: "STRING", nullable: true }, pide: { type: "STRING", nullable: true },
  },
  required: ["k", "n", "g", "origen", "fmt"],
};
const SCHEMA = {
  type: "OBJECT",
  properties: {
    respuesta: { type: "STRING" },
    cambios: { type: "ARRAY", items: { type: "STRING" } },
    metricas: { type: "ARRAY", items: S_MET, nullable: true },
    quitar: { type: "ARRAY", items: { type: "STRING" }, nullable: true },
  },
  required: ["respuesta", "cambios"],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!KEY) return resp({ error: "Falta conectar Gemini en Conexiones." }, 400);
  // Usuario con sesión (la app) o la clave interna de sincronización (pruebas desde el servidor).
  const clave = req.headers.get("x-sync-key");
  let interno = false;
  if (clave) {
    const { data: c } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
    interno = !!c?.valor && c.valor === clave;
    if (!interno) return resp({ error: "Clave no válida" }, 401);
  }
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = interno ? { data: null } : await db.auth.getUser(jwt);
  if (!interno && !u?.user) return resp({ error: "Sesión no válida" }, 401);

  const b = await req.json().catch(() => ({}));
  const { embudo, mensaje, historial = [], metricas, fuentes = [] } = b ?? {};
  if (typeof embudo !== "string" || typeof mensaje !== "string" || !mensaje.trim() || mensaje.length > 4000 || !Array.isArray(metricas) || metricas.length > 300)
    return resp({ error: "Datos no válidos" }, 400);
  const { data: e } = await db.from("mkt_embudos").select("empresa_id,nombre,edicion_nombre").eq("id", embudo).maybeSingle();
  if (!e) return resp({ error: "Embudo no encontrado" }, 404);
  if (!interno) {
    const { data: mi } = await db.from("mkt_miembros").select("rol").eq("empresa_id", e.empresa_id).eq("user_id", u!.user!.id).maybeSingle();
    if (!mi || !["admin", "editor"].includes(mi.rol)) return resp({ error: "Sin permiso" }, 403);
  }

  const contexto = `EMBUDO: «${e.nombre}» (cada vuelta se llama «${e.edicion_nombre}»).
FUENTES (datos que la app puede leer solos): ${JSON.stringify(fuentes)}
MÉTRICAS ACTUALES: ${JSON.stringify(metricas)}`;
  const contents = [
    { role: "user", parts: [{ text: contexto }] },
    { role: "model", parts: [{ text: '{"respuesta":"Entendido, tengo el embudo delante.","cambios":[],"metricas":null}' }] },
    ...(Array.isArray(historial) ? historial.slice(-10) : []).filter((h: any) => typeof h?.t === "string")
      .map((h: any) => ({ role: h.rol === "ia" ? "model" : "user", parts: [{ text: h.rol === "ia" ? JSON.stringify({ respuesta: h.t, cambios: [], metricas: null }) : h.t.slice(0, 4000) }] })),
    { role: "user", parts: [{ text: mensaje }] },
  ];

  let out: any = null, ultimo = "", limite = false;
  for (const mo of MODELOS) {
    const r = await fetch(`${GM}/v1beta/models/${mo}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(25000),
      headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: REGLAS }] },
        contents,
        // Sin «pensar» largo en los modelos 2.5: responde en segundos en vez de más de un minuto.
        generationConfig: { temperature: 0.2, responseMimeType: "application/json", responseSchema: SCHEMA, ...(mo.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: mo.includes("lite") ? 0 : 512 } } : {}) },
      }),
    }).catch(() => null);
    if (!r) { ultimo = "tardó demasiado"; continue; }
    const j = await r.json().catch(() => ({}));
    if (r.ok && !j.error) {
      try { out = JSON.parse(j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") || "{}"); break; }
      catch { ultimo = "respuesta no válida"; continue; }
    }
    ultimo = j.error?.message ?? `HTTP ${r.status}`;
    if (r.status === 429) { limite = true; continue; } // cada modelo tiene su cupo gratuito: probar el siguiente
    if (![404, 500, 503].includes(r.status)) break;
  }
  if (!out && limite) return resp({ error: "La IA ha llegado a su límite gratuito; prueba en un rato.", detalle: ultimo.slice(0, 300) }, 429);
  if (!out) return resp({ error: "La IA no respondió: " + ultimo.slice(0, 200) }, 502);
  const cambiadas = Array.isArray(out.metricas) ? out.metricas : [], quitar = Array.isArray(out.quitar) ? out.quitar.map(String) : [];
  return resp({ respuesta: String(out.respuesta ?? ""), cambios: Array.isArray(out.cambios) ? out.cambios.map(String) : [], metricas: cambiadas.length || quitar.length ? cambiadas : null, quitar });
});
