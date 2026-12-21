// IA de las grabaciones de pantalla (copia de mkt-formularios/ia.ts): Claude si la empresa ha guardado su clave en Conexiones (herramienta «anthropic»),
// y si no, Gemini (secreto GEMINI_API_KEY, el mismo que usan las demás funciones de IA de la app).
import Anthropic from "npm:@anthropic-ai/sdk@1";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { modelosGemini, olvidarSiRetirado, pensarGemini, probarOtro } from "./gemini-modelos.ts";

export type Turno = { rol: "user" | "assistant"; t: string };
export type Opciones = { json?: boolean; max?: number; esfuerzo?: "low" | "medium" | "high" };
export type Salida = { texto: string; modelo: string };

const GM = "https://generativelanguage.googleapis.com";
const GEMINI = Deno.env.get("GEMINI_API_KEY") ?? "";
const CLAUDE = "claude-opus-5-5";

export class LimiteIA extends Error {}

async function claveClaude(db: SupabaseClient, empresa: string): Promise<string | null> {
  const { data } = await db.from("mkt_credenciales").select("secreto").eq("empresa_id", empresa).eq("herramienta", "anthropic").maybeSingle();
  return data?.secreto || Deno.env.get("ANTHROPIC_API_KEY") || null;
}

/** La conversación tiene que empezar por «user» y alternar; se juntan los turnos seguidos del mismo rol. */
function ordenar(turnos: Turno[]): Turno[] {
  const out: Turno[] = [];
  for (const t of turnos) {
    if (!t.t.trim()) continue;
    if (out.length && out[out.length - 1].rol === t.rol) out[out.length - 1] = { rol: t.rol, t: out[out.length - 1].t + "\n\n" + t.t };
    else out.push({ ...t });
  }
  if (out[0]?.rol !== "user") out.unshift({ rol: "user", t: "(Empieza)" });
  return out;
}

export async function ia(db: SupabaseClient, empresa: string, sistema: string, turnos: Turno[], op: Opciones = {}): Promise<Salida> {
  const msgs = ordenar(turnos);
  const clave = await claveClaude(db, empresa);
  if (clave) {
    const client = new Anthropic({ apiKey: clave });
    try {
      // deno-lint-ignore no-explicit-any
      const r: any = await client.beta.messages.create({
        model: CLAUDE,
        max_tokens: op.max ?? 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: op.esfuerzo ?? "medium" },
        system: sistema + (op.json ? "\n\nResponde SOLO con un objeto JSON válido, sin texto antes ni después y sin ```." : ""),
        messages: msgs.map((m) => ({ role: m.rol, content: m.t })),
        // deno-lint-ignore no-explicit-any
      } as any);
      if (r.stop_reason === "refusal") throw new Error("La IA no ha querido responder a esto.");
      // deno-lint-ignore no-explicit-any
      const texto = (r.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
      return { texto, modelo: r.model ?? CLAUDE };
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError && !GEMINI) throw new LimiteIA("Claude ha llegado a su límite; prueba en un momento.");
      if (e instanceof Anthropic.AuthenticationError) throw new Error("La clave de Claude guardada en Conexiones no es válida.");
      if (!GEMINI) throw e;
      // Si Claude falla (límite, caída…), se prueba con Gemini: modelo de reserva.
    }
  }
  if (!GEMINI) throw new Error("Falta conectar una IA: guarda la clave de Claude en Conexiones (o el secreto GEMINI_API_KEY).");
  let ultimo = "", limite = false;
  for (const mo of await modelosGemini(GEMINI)) {
    const r = await fetch(`${GM}/v1beta/models/${mo}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(op.json ? 90000 : 25000),
      headers: { "x-goog-api-key": GEMINI, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sistema }] },
        contents: msgs.map((m) => ({ role: m.rol === "assistant" ? "model" : "user", parts: [{ text: m.t }] })),
        generationConfig: {
          temperature: op.json ? 0.3 : 0.8, maxOutputTokens: op.max ?? 16000,
          ...(op.json ? { responseMimeType: "application/json" } : {}),
          ...pensarGemini(mo, op.json ? 2048 : 0),
        },
      }),
    }).catch(() => null);
    if (!r) { ultimo = "tardó demasiado"; continue; }
    // deno-lint-ignore no-explicit-any
    const j: any = await r.json().catch(() => ({}));
    if (r.ok && !j.error) {
      // deno-lint-ignore no-explicit-any
      const texto = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
      if (texto) return { texto, modelo: mo };
      ultimo = "respuesta vacía"; continue;
    }
    ultimo = j.error?.message ?? `HTTP ${r.status}`;
    olvidarSiRetirado(ultimo);
    if (r.status === 429) { limite = true; continue; } // cada modelo tiene su cupo: se prueba el siguiente
    if (!probarOtro(r.status, ultimo)) break;
  }
  if (limite) throw new LimiteIA("La IA ha llegado a su límite gratuito; prueba en un rato.");
  throw new Error("La IA no respondió: " + ultimo.slice(0, 200));
}

/** Saca el JSON de una respuesta (quita ``` si la IA los pone). */
export function json<T = unknown>(texto: string): T {
  const s = texto.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  return JSON.parse(a >= 0 && b > a ? s.slice(a, b + 1) : s) as T;
}
