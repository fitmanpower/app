// Modelos de Gemini que la clave puede usar AHORA, del más nuevo al más viejo.
// Google retira modelos cada pocos meses («no longer available to new users»): por eso no se fija ninguno.
// Se pregunta a Google qué modelos hay (se guarda 6 h) y, si uno falla, la función prueba el siguiente.
// Este archivo se copia tal cual dentro de cada función que lo usa (el despliegue va carpeta a carpeta):
// el original es supabase/functions/_compartido/gemini-modelos.ts.

const GM = "https://generativelanguage.googleapis.com";
/** Por si Google no deja listar los modelos: alias que siempre apuntan al último. */
const RESERVA = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-3.5-flash-lite"];
let cache: { at: number; l: string[] } | null = null;
/** Modelos que Google ha dicho que ya no sirven (se saltan hasta que se reinicie la función). */
const retirados = new Set<string>();
/** Modelos sin cupo (429 «exceeded your current quota»): se saltan una hora para no gastar llamadas. */
const agotados = new Map<string, number>();

const version = (n: string) => Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);

async function vivos(key: string): Promise<string[]> {
  if (cache && Date.now() - cache.at < 6 * 3600e3) return cache.l;
  // deno-lint-ignore no-explicit-any
  const j: any = await fetch(`${GM}/v1beta/models?pageSize=1000`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(10000) })
    .then((r) => r.json()).catch(() => null);
  const l = ((j?.models ?? []) as { name: string; supportedGenerationMethods?: string[] }[])
    .filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
    .map((m) => String(m.name).replace(/^models\//, ""))
    .filter((n) => /^gemini-.*flash/.test(n) && !/image|tts|live|audio|embed|exp|preview|thinking|\d{3}$/.test(n));
  if (l.length) cache = { at: Date.now(), l };
  return l;
}

/**
 * Lista de modelos a probar, en orden.
 * «normal»: primero los flash más nuevos y luego los lite. «ligero»: al revés (tareas sencillas y muchas veces seguidas).
 */
export async function modelosGemini(key: string, tipo: "normal" | "ligero" = "normal"): Promise<string[]> {
  const l = await vivos(key);
  const lite = (n: string) => n.includes("lite");
  // El más nuevo, luego el alias «-latest» (Google lo mueve al último estable) y luego los anteriores.
  const orden = (xs: string[]) => {
    const c = xs.filter((n) => !n.includes("latest")).sort((a, b) => version(b) - version(a));
    return [...c.slice(0, 1), ...xs.filter((n) => n.includes("latest")), ...c.slice(1)];
  };
  const normales = orden(l.filter((n) => !lite(n))), ligeros = orden(l.filter(lite));
  // Siempre van flash y lite: cada modelo tiene su propio cupo gratuito y los lite tienen mucho más.
  const todos = tipo === "ligero" ? [...ligeros.slice(0, 3), ...normales.slice(0, 3)] : [...normales.slice(0, 3), ...ligeros.slice(0, 3)];
  const ahora = Date.now();
  const vale = (n: string) => !retirados.has(n) && !((agotados.get(n) ?? 0) > ahora);
  const lista = [...new Set([...todos, ...RESERVA.filter((n) => !l.length || l.includes(n))])].filter(vale);
  // Si todos están sin cupo, se prueban igual (el cupo por minuto se recupera pronto).
  return (lista.length ? lista : [...new Set([...todos, ...RESERVA])].filter((n) => !retirados.has(n))).slice(0, 7);
}

/** Solo los modelos 2.5 entienden «thinkingBudget»; los nuevos piensan lo que necesitan. */
export const pensarGemini = (mo: string, presupuesto = 0) => (mo.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: presupuesto } } : {});

/** ¿Merece la pena probar otro modelo tras este error? Todo menos una clave mal puesta. */
export const probarOtro = (status: number, mensaje: string) =>
  !(status === 401 || /API key not valid|API_KEY_INVALID|API key expired/i.test(mensaje));

/** Si Google dice que el modelo se ha retirado o no existe, no se vuelve a probar y se pregunta otra vez qué modelos hay. */
export function olvidarSiRetirado(mensaje: string, modelo?: string) {
  // Sin cupo: ese modelo se salta una hora (el resto de la función sigue con el siguiente).
  if (/exceeded your current quota|RESOURCE_EXHAUSTED|rate limit/i.test(mensaje)) {
    const m = modelo ?? mensaje.match(/model: ?([\w.-]+)/)?.[1];
    if (m) agotados.set(m, Date.now() + 3600e3);
    return;
  }
  if (!/no longer available|is not found|not found for API|deprecated|has been shut ?down/i.test(mensaje)) return;
  cache = null;
  const m = modelo ?? mensaje.match(/models\/([\w.-]+)/)?.[1];
  if (m) retirados.add(m);
}
