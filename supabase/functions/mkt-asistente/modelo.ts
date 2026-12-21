// IA del asistente con herramientas: Claude Opus y, si falla, Gemini, Claude Haiku o Groq (la cadena está en ia.ts).
// La conversación se guarda en un formato propio (Turno/Parte) y se traduce a cada proveedor.
// Cada turno de la IA guarda además su contenido tal cual («crudo»), para devolvérselo igual al mismo proveedor
// (Claude necesita sus bloques de razonamiento sin tocar; Gemini, sus firmas).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { claves, CLAUDE_FUERTE, CLAUDE_LIGERO, enCadena, FalloIA, GROQ_TEXTO, LimiteIA, pasosGemini, pedirClaude, pedirGroq, falloDe, type Paso, type Uso } from "./ia.ts";
import { pensarGemini } from "./gemini-modelos.ts";

export { LimiteIA };
export type Parte =
  | { t: "texto"; texto: string; oculto?: boolean }                       // oculto: contexto de pantalla que no se enseña en el chat
  | { t: "llamada"; id: string; nombre: string; args: Record<string, unknown> }
  | { t: "resultado"; id: string; nombre: string; datos: unknown; error?: boolean };
export type Turno = { rol: "user" | "assistant"; partes: Parte[]; crudo?: { p: "claude" | "gemini" | "groq"; c: unknown } };
export type Herramienta = { nombre: string; descripcion: string; parametros: Record<string, unknown> };
export type Salida = { turno: Turno; modelo: string; fin: string };

const GM = "https://generativelanguage.googleapis.com";

const nuevoId = () => "c" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
const textoDe = (d: unknown) => (typeof d === "string" ? d : JSON.stringify(d));

// ───── Claude ─────
// deno-lint-ignore no-explicit-any
type Any = any;
type Vuelta = { v: Omit<Salida, "modelo">; uso?: Uso; modelo?: string };
/** sinCrudo: sin los bloques de razonamiento guardados (Claude los rechaza si las instrucciones han cambiado desde entonces). */
function aClaude(turnos: Turno[], sinCrudo = false): Any[] {
  return turnos.map((t) => {
    if (!sinCrudo && t.rol === "assistant" && t.crudo?.p === "claude") return { role: "assistant", content: t.crudo.c };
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

async function claude(clave: string, modelo: string, sistema: string, turnos: Turno[], hs: Herramienta[], senal: AbortSignal, ms: number): Promise<Vuelta> {
  const pedir = (sinCrudo: boolean) => pedirClaude(clave, {
    model: modelo, max_tokens: 64000, output_config: { effort: "medium" }, cache_control: { type: "ephemeral" }, system: sistema,
    tools: hs.map((h) => ({ name: h.nombre, description: h.descripcion, input_schema: h.parametros })),
    messages: aClaude(turnos, sinCrudo),
  }, senal, ms);
  const r: Any = await pedir(false).catch((e) => { if (e instanceof FalloIA && /thinking|signature|prefix/i.test(e.message)) return pedir(true); throw e; });
  const partes: Parte[] = [];
  for (const b of r.content ?? []) {
    if (b.type === "text" && b.text) partes.push({ t: "texto", texto: b.text });
    if (b.type === "tool_use" && r.stop_reason === "tool_use") partes.push({ t: "llamada", id: b.id, nombre: b.name, args: b.input ?? {} });
  }
  if (!partes.length) throw new FalloIA(`Respuesta vacía (${r.stop_reason})`);
  // Si se cortó a mitad de una herramienta no se guarda el original: llevaría una llamada sin resultado.
  const cortada = r.stop_reason !== "tool_use" && (r.content ?? []).some((b: Any) => b.type === "tool_use");
  return { v: { turno: { rol: "assistant", partes, ...(cortada ? {} : { crudo: { p: "claude" as const, c: r.content } }) }, fin: r.stop_reason }, modelo: r.model ?? modelo,
    uso: { entrada: r.usage?.input_tokens, salida: r.usage?.output_tokens } };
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

async function gemini(key: string, mo: string, sistema: string, turnos: Turno[], hs: Herramienta[], senal: AbortSignal): Promise<Vuelta> {
  for (const simple of [false, true]) {
    const r = await fetch(`${GM}/v1beta/models/${mo}:generateContent`, {
      method: "POST", signal: senal, headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sistema }] },
        contents: aGemini(turnos),
        tools: [{ functionDeclarations: hs.map((h) => simple
          ? { name: h.nombre, description: h.descripcion, parameters: esquemaSimple(h.parametros) }
          : { name: h.nombre, description: h.descripcion, parametersJsonSchema: h.parametros }) }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 32000, ...pensarGemini(mo, 1024) },
      }),
    });
    const t = await r.text();
    let j: Any = {};
    try { j = JSON.parse(t); } catch { /* no es JSON */ }
    if (!r.ok || j.error) {
      const msg = String(j.error?.message ?? `HTTP ${r.status}`);
      if (r.status === 400 && !simple && /schema|parametersJsonSchema|Invalid JSON payload/i.test(msg)) continue; // probar con el esquema reducido
      throw falloDe(r.status, msg, t.slice(0, 4000), r.headers.get("retry-after"));
    }
    const parts: Any[] = j.candidates?.[0]?.content?.parts ?? [];
    const partes: Parte[] = [];
    for (const p of parts) {
      if (p.thought) continue;
      if (typeof p.text === "string" && p.text.trim()) partes.push({ t: "texto", texto: p.text });
      if (p.functionCall) partes.push({ t: "llamada", id: nuevoId(), nombre: p.functionCall.name, args: arreglarArgs(p.functionCall.args, hs.find((h) => h.nombre === p.functionCall.name)) });
    }
    if (!partes.length) throw new FalloIA("Respuesta vacía (" + (j.candidates?.[0]?.finishReason ?? "?") + ")");
    return { v: { turno: { rol: "assistant", partes, crudo: { p: "gemini", c: parts } }, fin: j.candidates?.[0]?.finishReason ?? "" },
      uso: { entrada: j.usageMetadata?.promptTokenCount, salida: j.usageMetadata?.candidatesTokenCount } };
  }
  throw new FalloIA("No acepta las herramientas");
}

// ───── Groq (formato de OpenAI) ─────
function aGroq(turnos: Turno[]): Any[] {
  return turnos.flatMap((t): Any[] => {
    const texto = t.partes.flatMap((p) => (p.t === "texto" ? [p.texto] : [])).join("\n");
    if (t.rol === "assistant") {
      const ll = t.partes.flatMap((p) => (p.t === "llamada" ? [{ id: p.id, type: "function", function: { name: p.nombre, arguments: JSON.stringify(p.args ?? {}) } }] : []));
      return [{ role: "assistant", content: texto || (ll.length ? null : "…"), ...(ll.length ? { tool_calls: ll } : {}) }];
    }
    const res = t.partes.flatMap((p) => (p.t === "resultado" ? [{ role: "tool", tool_call_id: p.id, content: (p.error ? "ERROR: " : "") + textoDe(p.datos) }] : []));
    return [...res, ...(texto || !res.length ? [{ role: "user", content: texto || "…" }] : [])];
  });
}

async function groq(key: string, mo: string, sistema: string, turnos: Turno[], hs: Herramienta[], senal: AbortSignal): Promise<Vuelta> {
  const j = await pedirGroq(key, {
    model: mo, max_completion_tokens: 32000, reasoning_effort: "medium",
    messages: [{ role: "system", content: sistema }, ...aGroq(turnos)],
    tools: hs.map((h) => ({ type: "function", function: { name: h.nombre, description: h.descripcion, parameters: h.parametros } })),
  }, senal);
  const m = j.choices?.[0]?.message ?? {};
  const partes: Parte[] = typeof m.content === "string" && m.content.trim() ? [{ t: "texto", texto: m.content }] : [];
  for (const l of m.tool_calls ?? []) {
    let args: Any;
    try { args = JSON.parse(l.function?.arguments || "{}"); } catch { throw new FalloIA("Herramienta mal escrita"); }
    partes.push({ t: "llamada", id: nuevoId(), nombre: l.function.name, args: arreglarArgs(args, hs.find((h) => h.nombre === l.function.name)) });
  }
  if (!partes.length) throw new FalloIA("Respuesta vacía");
  return { v: { turno: { rol: "assistant", partes }, fin: j.choices?.[0]?.finish_reason ?? "" }, uso: { entrada: j.usage?.prompt_tokens, salida: j.usage?.completion_tokens } };
}

/** Una vuelta de la IA: devuelve su turno (texto y llamadas a herramientas). */
export async function pensar(db: SupabaseClient, empresa: string, sistema: string, turnos: Turno[], hs: Herramienta[]): Promise<Salida> {
  const c = await claves(db, empresa);
  const deClaude = (m: string): Paso<Vuelta["v"]>[] => (c.claude ? [{ p: "claude", m, hacer: (s, ms) => claude(c.claude!, m, sistema, turnos, hs, s, ms) }] : []);
  const pasos: Paso<Vuelta["v"]>[] = [
    ...deClaude(CLAUDE_FUERTE),
    ...await pasosGemini(c, "normal", (key, mo, s) => gemini(key, mo, sistema, turnos, hs, s)),
    ...deClaude(CLAUDE_LIGERO),
    ...(c.groq ? GROQ_TEXTO.map((m) => ({ p: "groq", m, hacer: (s: AbortSignal) => groq(c.groq!, m, sistema, turnos, hs, s) })) : []),
  ];
  const r = await enCadena(db, empresa, "pensar", pasos, 140e3, 120e3);
  return { ...r.v, modelo: r.modelo };
}
