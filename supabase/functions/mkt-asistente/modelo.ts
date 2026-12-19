// IA del asistente con herramientas: Claude si la empresa guardó su clave (herramienta «anthropic»), si no Gemini.
// La conversación se guarda en un formato propio (Turno/Parte) y se traduce a cada proveedor.
// Cada turno de la IA guarda además su contenido tal cual («crudo»), para devolvérselo igual al mismo proveedor
// (Claude necesita sus bloques de razonamiento sin tocar; Gemini, sus firmas).
import Anthropic from "npm:@anthropic-ai/sdk@1";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { modelosGemini, olvidarSiRetirado, pensarGemini, probarOtro } from "./gemini-modelos.ts";

export type Parte =
  | { t: "texto"; texto: string; oculto?: boolean }                       // oculto: contexto de pantalla que no se enseña en el chat
  | { t: "llamada"; id: string; nombre: string; args: Record<string, unknown> }
  | { t: "resultado"; id: string; nombre: string; datos: unknown; error?: boolean };
export type Turno = { rol: "user" | "assistant"; partes: Parte[]; crudo?: { p: "claude" | "gemini"; c: unknown } };
export type Herramienta = { nombre: string; descripcion: string; parametros: Record<string, unknown> };
export type Salida = { turno: Turno; modelo: string; fin: string };

const GM = "https://generativelanguage.googleapis.com";
const GEMINI = Deno.env.get("GEMINI_API_KEY") ?? "";
const CLAUDE = "claude-opus-5-5";

export class LimiteIA extends Error {}

async function claveClaude(db: SupabaseClient, empresa: string): Promise<string | null> {
  const { data } = await db.from("mkt_credenciales").select("secreto").eq("empresa_id", empresa).eq("herramienta", "anthropic").maybeSingle();
  return data?.secreto || Deno.env.get("ANTHROPIC_API_KEY") || null;
}

const nuevoId = () => "c" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
const textoDe = (d: unknown) => (typeof d === "string" ? d : JSON.stringify(d));

// ───── Claude ─────
// deno-lint-ignore no-explicit-any
type Any = any;
function aClaude(turnos: Turno[]): Any[] {
  return turnos.map((t) => {
    if (t.rol === "assistant" && t.crudo?.p === "claude") return { role: "assistant", content: t.crudo.c };
    const content = t.partes.map((p) => {
      if (p.t === "texto") return { type: "text", text: p.texto || "…" };
      if (p.t === "llamada") return { type: "tool_use", id: p.id, name: p.nombre, input: p.args ?? {} };
      return { type: "tool_result", tool_use_id: p.id, content: textoDe(p.datos), ...(p.error ? { is_error: true } : {}) };
    });
    // Los resultados de herramientas van primero en el turno de la persona.
    if (t.rol === "user") content.sort((a: Any, b: Any) => (a.type === "tool_result" ? 0 : 1) - (b.type === "tool_result" ? 0 : 1));
    return { role: t.rol, content };
  });
}

async function claude(clave: string, sistema: string, turnos: Turno[], hs: Herramienta[]): Promise<Salida> {
  const client = new Anthropic({ apiKey: clave });
  try {
    const stream = client.beta.messages.stream({
      model: CLAUDE,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      cache_control: { type: "ephemeral" },
      system: sistema,
      tools: hs.map((h) => ({ name: h.nombre, description: h.descripcion, input_schema: h.parametros })),
      messages: aClaude(turnos),
    } as Any);
    const r: Any = await stream.finalMessage();
    if (r.stop_reason === "refusal") throw new Error("La IA no ha querido responder a esto.");
    const partes: Parte[] = [];
    for (const b of r.content ?? []) {
      if (b.type === "text" && b.text) partes.push({ t: "texto", texto: b.text });
      if (b.type === "tool_use") partes.push({ t: "llamada", id: b.id, nombre: b.name, args: b.input ?? {} });
    }
    return { turno: { rol: "assistant", partes, crudo: { p: "claude", c: r.content } }, modelo: r.model ?? CLAUDE, fin: r.stop_reason };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new LimiteIA("Claude ha llegado a su límite; prueba en un momento.");
    if (e instanceof Anthropic.AuthenticationError) throw new Error("La clave de Claude guardada en Conexiones no es válida.");
    throw e;
  }
}

// ───── Gemini ─────
/** Esquema reducido (OpenAPI) por si el modelo no acepta JSON Schema completo. */
function esquemaSimple(s: Any): Any {
  if (!s || typeof s !== "object") return s;
  const o: Any = {};
  const tipo = Array.isArray(s.type) ? s.type.find((x: string) => x !== "null") : s.type;
  if (tipo) o.type = tipo;
  if (s.description) o.description = s.description;
  if (s.enum) o.enum = s.enum;
  if (s.properties) o.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, esquemaSimple(v)]));
  if (s.required) o.required = s.required;
  if (s.items) o.items = esquemaSimple(s.items);
  if (tipo === "object" && !s.properties) { o.type = "string"; o.description = (o.description ? o.description + ". " : "") + "Objeto JSON escrito como texto"; }
  return o;
}

function aGemini(turnos: Turno[]): Any[] {
  return turnos.map((t) => {
    if (t.rol === "assistant" && t.crudo?.p === "gemini") return { role: "model", parts: t.crudo.c };
    const parts = t.partes.map((p) => {
      if (p.t === "texto") return { text: p.texto || "…" };
      // Llamada hecha por otro proveedor (Claude): los Gemini 3+ exigen firma; esta indica a Google que no la compruebe.
      if (p.t === "llamada") return { functionCall: { name: p.nombre, args: p.args ?? {} }, thoughtSignature: "skip_thought_signature_validator" };
      const d = p.datos;
      return { functionResponse: { name: p.nombre, response: p.error ? { error: textoDe(d) } : (d && typeof d === "object" && !Array.isArray(d) ? d : { resultado: d }) } };
    });
    return { role: t.rol === "assistant" ? "model" : "user", parts };
  });
}

/** Si una herramienta se declaró «simple», los objetos llegan como texto JSON: se vuelven a convertir. */
function arreglarArgs(args: Any, h?: Herramienta): Record<string, unknown> {
  if (!args || typeof args !== "object") return {};
  const props = (h?.parametros as Any)?.properties ?? {};
  const out: Any = { ...args };
  for (const [k, v] of Object.entries(out)) {
    const tipo = props[k]?.type;
    if (typeof v === "string" && (tipo === "object" || tipo === "array" || (Array.isArray(tipo) && (tipo.includes("object") || tipo.includes("array"))))) {
      try { out[k] = JSON.parse(v); } catch { /* se deja como texto */ }
    }
  }
  return out;
}

async function gemini(sistema: string, turnos: Turno[], hs: Herramienta[]): Promise<Salida> {
  let ultimo = "", limite = false, parar = false;
  for (const mo of await modelosGemini(GEMINI)) {
    for (const simple of [false, true]) {
      const r = await fetch(`${GM}/v1beta/models/${mo}:generateContent`, {
        method: "POST", signal: AbortSignal.timeout(120000),
        headers: { "x-goog-api-key": GEMINI, "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema }] },
          contents: aGemini(turnos),
          tools: [{ functionDeclarations: hs.map((h) => simple
            ? { name: h.nombre, description: h.descripcion, parameters: esquemaSimple(h.parametros) }
            : { name: h.nombre, description: h.descripcion, parametersJsonSchema: h.parametros }) }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 32000, ...pensarGemini(mo, 1024) },
        }),
      }).catch(() => null);
      if (!r) { ultimo = "tardó demasiado"; break; }
      const j: Any = await r.json().catch(() => ({}));
      if (r.ok && !j.error) {
        const parts: Any[] = j.candidates?.[0]?.content?.parts ?? [];
        if (!parts.length) { ultimo = "respuesta vacía (" + (j.candidates?.[0]?.finishReason ?? "?") + ")"; break; }
        const partes: Parte[] = [];
        for (const p of parts) {
          if (p.thought) continue;
          if (typeof p.text === "string" && p.text.trim()) partes.push({ t: "texto", texto: p.text });
          if (p.functionCall) partes.push({ t: "llamada", id: nuevoId(), nombre: p.functionCall.name, args: arreglarArgs(p.functionCall.args, hs.find((h) => h.nombre === p.functionCall.name)) });
        }
        return { turno: { rol: "assistant", partes, crudo: { p: "gemini", c: parts } }, modelo: mo, fin: j.candidates?.[0]?.finishReason ?? "" };
      }
      ultimo = j.error?.message ?? `HTTP ${r.status}`;
      olvidarSiRetirado(ultimo, mo);
      if (r.status === 429) { limite = true; break; } // cada modelo tiene su cupo: se prueba el siguiente
      if (r.status === 400 && !simple && /schema|parametersJsonSchema|Invalid JSON payload/i.test(ultimo)) continue; // probar con el esquema reducido
      if (!probarOtro(r.status, ultimo)) parar = true;
      break;
    }
    if (parar) break;
  }
  if (limite) throw new LimiteIA("La IA ha llegado a su límite gratuito; prueba en un rato (o guarda la clave de Claude en Conexiones).");
  throw new Error("La IA no respondió: " + ultimo.slice(0, 200));
}

/** Una vuelta de la IA: devuelve su turno (texto y llamadas a herramientas). */
export async function pensar(db: SupabaseClient, empresa: string, sistema: string, turnos: Turno[], hs: Herramienta[]): Promise<Salida> {
  const clave = await claveClaude(db, empresa);
  if (clave) {
    try { return await claude(clave, sistema, turnos, hs); }
    catch (e) { if (!GEMINI) throw e; /* si Claude falla (límite, caída…), se prueba con Gemini: modelo de reserva */ }
  }
  if (!GEMINI) throw new Error("Falta conectar una IA: guarda la clave de Claude en Conexiones (o el secreto GEMINI_API_KEY).");
  return gemini(sistema, turnos, hs);
}
