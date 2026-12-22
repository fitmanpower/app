// Cortes simulados del motor de IA (ia.ts): npx deno test -A supabase/functions/_compartido/ia_test.ts (fuera de una carpeta con node_modules).
// No llama a ninguna IA de verdad: se sustituye fetch y cada prueba decide quién falla y cómo.
import { falloDe, ia, json, LimiteIA, transcribir, verVideo } from "./ia.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const igual = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`esperaba ${JSON.stringify(b)} y es ${JSON.stringify(a)}`); };
let n = 0;

/** Base de datos de mentira: claves guardadas, pausas y registro de uso. */
function base(claves: Record<string, string>) {
  const pausas: Any[] = [], uso: Any[] = [];
  const db = { from: (t: string) => {
    const q: Any = { select: () => q, eq: () => q, in: () => q, gt: () => q,
      insert: (x: Any) => { if (t === "mkt_ia_uso") uso.push(x); return Promise.resolve({}); },
      upsert: (x: Any) => { if (t === "mkt_ia_pausas") pausas.push(x); return Promise.resolve({}); },
      then: (ok: Any) => ok({ data: t === "mkt_credenciales" ? Object.entries(claves).map(([herramienta, secreto]) => ({ herramienta, secreto })) : t === "mkt_ia_pausas" ? pausas : [] }) };
    return q;
  } } as Any;
  return { db, uso, pausas, empresa: "e" + ++n };
}
const TODAS = { anthropic: "sk-ant-x", gemini: "AIza" , groq: "gsk_x" };

const sse = (texto: string) => {
  const ev = [
    { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: texto } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 3 } },
    { type: "message_stop" },
  ];
  return new Response(ev.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
};
const deClaude = (t: string) => () => sse(t);
const deGemini = (t: string) => () => Response.json({ candidates: [{ content: { parts: [{ text: t }] }, finishReason: "STOP" }] });
const deGroq = (t: string) => () => Response.json({ choices: [{ message: { content: t } }] });
const error = (status: number, message: string, h: Record<string, string> = {}) => () => Response.json({ type: "error", error: { type: "x", message } }, { status, headers: h });
type R = (url: string, init: Any) => Response | Promise<Response>;

function red(x: { claude?: R; gemini?: R; groq?: R; whisper?: R }) {
  const llamadas: string[] = [];
  globalThis.fetch = (async (u: Any, init: Any = {}) => {
    const url = String(u?.url ?? u);
    if (url.includes("/v1beta/models?")) return Response.json({ models: ["gemini-3.8-flash", "gemini-3.5-flash-lite"].map((m) => ({ name: "models/" + m, supportedGenerationMethods: ["generateContent"] })) });
    if (url.includes("/upload/")) return new Response("{}", { headers: { "x-goog-upload-url": "https://subida.test/x" } });
    if (url.includes("subida.test")) return Response.json({ file: { name: "files/1", uri: "u", state: "ACTIVE" } });
    if (init.method === "DELETE") return new Response("{}");
    const [quien, f] = url.includes("anthropic") ? ["claude", x.claude] : url.includes("/audio/") ? ["whisper", x.whisper] : url.includes("groq") ? ["groq", x.groq] : ["gemini", x.gemini];
    llamadas.push(quien as string);
    if (!f) throw new Error("no debería llamar a " + quien);
    return await (f as R)(url, init);
  }) as Any;
  return llamadas;
}
const pregunta = (b: ReturnType<typeof base>, op: Any = {}) => ia(b.db, b.empresa, "sistema", [{ rol: "user", t: "hola" }], op);
const audio = { blob: new Blob(["x"]), mime: "audio/ogg; codecs=opus", que: "Nota de voz." };
const op = { sanitizeOps: false, sanitizeResources: false };

Deno.test({ ...op, name: "todo bien: responde la principal y no se llama a nadie más", fn: async () => {
  const b = base(TODAS), l = red({ gemini: deGemini("hola") });
  igual((await pregunta(b)).texto, "hola"); igual(l, ["gemini"]); igual(b.uso[0].modelo, "gemini-3.5-flash-lite"); igual(b.uso[0].ok, true);
} });
Deno.test({ ...op, name: "asistente: Claude sin saldo → Gemini, y la siguiente vez ni se intenta Claude", fn: async () => {
  const b = base(TODAS), l = red({ claude: error(400, "Your credit balance is too low to access the Anthropic API."), gemini: deGemini("de gemini") });
  igual((await pregunta(b, { tarea: "pensar" })).texto, "de gemini"); igual((await pregunta(b, { tarea: "pensar" })).texto, "de gemini");
  igual(l, ["claude", "gemini", "gemini"]); igual(b.pausas[0].clave, "claude");
} });
Deno.test({ ...op, name: "Gemini sin cupo y Claude caída → Groq", fn: async () => {
  const b = base(TODAS), l = red({ claude: error(529, "Overloaded"), gemini: error(429, "You exceeded your current quota, free_tier_requests per day"), groq: deGroq("de groq") });
  igual((await pregunta(b)).texto, "de groq"); igual(l, ["gemini", "gemini", "claude", "groq"]);
} });
Deno.test({ ...op, name: "clave de Claude mal puesta → sigue con Gemini", fn: async () => {
  const b = base(TODAS); red({ claude: error(401, "invalid x-api-key"), gemini: deGemini("ok") });
  igual((await pregunta(b, { tarea: "pensar" })).texto, "ok");
} });
Deno.test({ ...op, name: "JSON roto → la siguiente IA", fn: async () => {
  const b = base(TODAS); red({ gemini: deGemini('{"a": 1'), claude: deClaude('{"a": 2}') });
  igual(json((await pregunta(b, { json: true })).texto), { a: 2 });
} });
Deno.test({ ...op, name: "una IA colgada no se come todo el tiempo", fn: async () => {
  const b = base(TODAS);
  red({ claude: (_u, i) => new Promise((_, no) => i.signal.addEventListener("abort", () => no(new DOMException("t", "AbortError")))), gemini: deGemini("ok") });
  const t0 = Date.now(); igual((await pregunta(b, { tarea: "pensar", tope: 14000 })).texto, "ok");
  if (Date.now() - t0 > 12000) throw new Error("tardó " + (Date.now() - t0));
} });
Deno.test({ ...op, name: "límite de unos segundos en la única IA → espera y responde", fn: async () => {
  const b = base({ groq: "gsk" }); Deno.env.delete("GEMINI_API_KEY"); let v = 0;
  red({ groq: (u, i) => (v++ < 2 ? error(429, "Rate limit reached, tokens per minute", { "retry-after": "3" }) : deGroq("al fin"))(), });
  igual((await pregunta(b)).texto, "al fin");
} });
Deno.test({ ...op, name: "todas sin cupo → LimiteIA (se reintenta más tarde)", fn: async () => {
  const b = base(TODAS); red({ claude: error(429, "rate limit"), gemini: error(429, "quota per day"), groq: error(503, "down") });
  const e = await pregunta(b).catch((x) => x); igual(e instanceof LimiteIA, true); igual(b.uso.at(-1).proveedor, "ninguna");
} });
Deno.test({ ...op, name: "voz: Gemini primero; si se cae, Whisper", fn: async () => {
  const seg = { segments: [{ start: 0, text: " Hola,", no_speech_prob: 0 }, { start: 2, text: " ¿qué tal?", no_speech_prob: 0 }], duration: 4 };
  let b = base(TODAS), l = red({ gemini: error(500, "x"), whisper: () => Response.json(seg) });
  igual((await transcribir(b.db, b.empresa, audio)).lineas, [{ s: 0, q: "", t: "Hola, ¿qué tal?" }]); igual(l, ["gemini", "gemini", "whisper"]); igual(b.uso[2].segundos, 4);
  b = base(TODAS); l = red({ gemini: deGemini('{"l":[{"s":0,"t":"hola"}]}') });
  igual((await transcribir(b.db, b.empresa, audio)).lineas[0].t, "hola"); igual(l, ["gemini"]);
} });
Deno.test({ ...op, name: "voz: audio que no entienden y el resto sin cupo → no para la cola; todo sin cupo → sí", fn: async () => {
  const mal = error(400, "Unable to process input: the file or media data is empty, corrupted, or malformed.");
  Deno.env.delete("GEMINI_API_KEY");
  let b = base({ gemini: "g" }); red({ gemini: (u, i) => (u.includes("lite") ? mal : error(429, "quota per day"))(), });
  let e = await transcribir(b.db, b.empresa, audio).catch((x) => x); igual([e instanceof LimiteIA, e.propio], [true, true]);
  b = base({ gemini: "g" }); red({ gemini: error(429, "quota per day") });
  e = await transcribir(b.db, b.empresa, audio).catch((x) => x); igual([e instanceof LimiteIA, e.propio], [true, false]);
} });
Deno.test({ ...op, name: "voz: va dentro de la petición; si la rechaza, subida aparte", fn: async () => {
  const b = base(TODAS), vias: string[] = [];
  red({ gemini: (_u, i) => { const d = "inline_data" in JSON.parse(i.body).contents[0].parts[0]; vias.push(d ? "dentro" : "aparte"); return (d ? error(400, "file corrupted, or malformed") : deGemini('{"l":[{"s":0,"t":"hola"}]}'))(); } });
  igual((await transcribir(b.db, b.empresa, audio)).lineas[0].t, "hola"); igual(vias, ["dentro", "aparte"]);
} });
Deno.test({ ...op, name: "voz: silencio → lista vacía, sin frases inventadas", fn: async () => {
  const b = base(TODAS); red({ gemini: error(503, "down"), whisper: () => Response.json({ segments: [{ start: 0, text: " Subtítulos realizados por la comunidad de Amara.org", no_speech_prob: 0.4 }], duration: 3 }) });
  igual((await transcribir(b.db, b.empresa, audio)).lineas, []);
} });
Deno.test({ ...op, name: "llamada sin Gemini → Whisper y otra IA reparte las voces", fn: async () => {
  const b = base(TODAS);
  red({ gemini: error(503, "down"), whisper: () => Response.json({ segments: ["Hola, soy Ana", "Hola Ana", "¿cómo estás?"].map((text, i) => ({ start: i * 3, text })), duration: 9 }), claude: deClaude('{"tramos":[{"desde":0,"q":"Ana"},{"desde":1,"q":"Carlos"}]}') });
  igual((await transcribir(b.db, b.empresa, { ...audio, equipo: "Carlos" })).lineas, [{ s: 0, q: "Ana", t: "Hola, soy Ana" }, { s: 3, q: "Carlos", t: "Hola Ana ¿cómo estás?" }]);
} });
Deno.test({ ...op, name: "vídeo sin Gemini conectada → lo dice claro", fn: async () => {
  Deno.env.delete("GEMINI_API_KEY"); const b = base({ groq: "g" }); red({});
  const e = await verVideo(b.db, b.empresa, "s", []).catch((x) => x); igual(/conectar Gemini/.test(e.message), true);
} });
Deno.test("tipos de fallo", () => {
  igual(falloDe(429, "x", '"retryDelay": "37s"').pausaMs, 37000);
  igual(falloDe(429, "You exceeded your current quota, please check your plan and billing details").alcance, "modelo");
  igual(falloDe(413, "Request too large for model, tokens per minute").alcance, "nada");
});
