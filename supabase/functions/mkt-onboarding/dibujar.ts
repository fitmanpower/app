// Ilustraciones para las explicaciones gráficas. Usa la misma clave de Gemini que el resto de la app; el modelo se pregunta a Google, porque los retira cada pocos meses.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { claves, enCadena, falloDe, FalloIA, type Paso } from "./ia.ts";

const GM = "https://generativelanguage.googleapis.com/v1beta/models", RESERVA = ["gemini-3.1-flash-image", "gemini-2.5-flash-image"];
const version = (n: string) => Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
export function elegirModelos(nombres: string[]): string[] {
  const l = nombres.filter((n) => /^gemini-.*flash.*image/.test(n) && !/preview|exp/.test(n)).sort((a, b) => version(b) - version(a) || Number(a.includes("lite")) - Number(b.includes("lite")));
  return (l.length ? l : RESERVA).slice(0, 3);
}
const ESTILO = `Ilustración plana y limpia para una guía de una empresa de entrenamiento y nutrición. Colores suaves, fondo claro y sencillo, formas claras que se entienden en un móvil pequeño. Vertical, proporción 3:4, con lo importante centrado.
Si salen personas: adultas, con ropa deportiva, proporciones naturales y postura correcta. Sin ninguna letra, número, logotipo, marca de agua, ✓ ni ✗ en la imagen. No representes a ninguna persona real.
Dibuja esto: `;
// deno-lint-ignore no-explicit-any
type Any = any;
async function pedir(key: string, modelo: string, que: string, senal: AbortSignal, formato: boolean): Promise<Any> {
  const r = await fetch(`${GM}/${modelo}:generateContent`, { method: "POST", signal: senal, headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: ESTILO + que }] }], generationConfig: { responseModalities: ["IMAGE"], ...(formato ? { responseFormat: { image: { aspectRatio: "3:4" } } } : {}) } }) });
  const t = await r.text(); let j: Any = null; try { j = JSON.parse(t); } catch { /* no es JSON */ }
  // Los modelos de antes no entienden «responseFormat»: la proporción ya va en el texto.
  if (r.status === 400 && formato && /responseFormat|response_format|Unknown name|aspect/i.test(t)) return pedir(key, modelo, que, senal, false);
  if (!r.ok) throw falloDe(r.status, String(j?.error?.message ?? t.slice(0, 200)), t.slice(0, 4000), r.headers.get("retry-after"));
  return j;
}
export async function dibujar(db: SupabaseClient, empresa: string, que: string): Promise<{ mime: string; data: string }> {
  const c = await claves(db, empresa), pasos: Paso<{ mime: string; data: string }>[] = [];
  for (const g of c.gemini) {
    const j: Any = await fetch(`${GM}?pageSize=1000`, { headers: { "x-goog-api-key": g.k }, signal: AbortSignal.timeout(10_000) }).then((r) => r.json()).catch(() => null);
    for (const m of elegirModelos(((j?.models ?? []) as { name: string }[]).map((x) => String(x.name).replace(/^models\//, "")))) pasos.push({ p: g.p, m, hacer: async (senal) => {
      const r = await pedir(g.k, m, que, senal, true), k = r?.candidates?.[0], parte = (k?.content?.parts ?? []).filter((x: Any) => !x.thought).map((x: Any) => x.inlineData ?? x.inline_data).find((x: Any) => x?.data);
      if (!parte) throw new FalloIA(`No ha hecho la imagen (${k?.finishReason ?? r?.promptFeedback?.blockReason ?? "sin respuesta"})`);
      return { v: { mime: parte.mimeType ?? parte.mime_type ?? "image/png", data: parte.data }, uso: { entrada: r.usageMetadata?.promptTokenCount, salida: r.usageMetadata?.candidatesTokenCount } };
    } });
  }
  return (await enCadena(db, empresa, "ver", pasos, 120_000, 70_000)).v;
}
