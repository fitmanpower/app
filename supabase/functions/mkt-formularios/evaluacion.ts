// Evaluación con IA de una respuesta: scorecard, petición y lo que se guarda en mkt_frm_respuestas.ia.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ia, json } from "./ia.ts";
import { criteriosIA, limpiarEvaluacion, pruebaCortada, textoParaIA, type Contenido, type IntentoIA, type Respuestas } from "./motor.ts";
import { sistemaEvaluar } from "./prompts.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
export class Fallo extends Error { constructor(m: string, public status = 400) { super(m); } }

/** Scorecard con la que se evalúa: la de Sistemas si el formulario la usa (sus criterios mandan), si no la propia del formulario. */
async function scorecardDe(db: SupabaseClient, eid: string, c: Contenido) {
  const sc = c.scorecard;
  if (!sc) return null;
  // Las preguntas del propio formulario (las que tienen «Puntuación de la revisión»; vídeos y audios los puntúa solo una persona).
  if (sc.fuente === "preguntas") {
    const crit = criteriosIA(c);
    if (!crit.length) return null;
    // Scorecard de Sistemas enlazada: sus instrucciones y lo que valora en cada criterio son el contexto con que se puntúa cada pregunta.
    if (!sc.sistemaId) return { ...sc, criterios: crit };
    const { data: s } = await db.from("mkt_sistemas").select("titulo,scorecard").eq("id", sc.sistemaId).eq("empresa_id", eid).maybeSingle();
    const ks = Array.isArray(s?.scorecard?.criterios) ? (s!.scorecard.criterios as Any[]) : [];
    const valora = ks.length ? "Lo que valoramos (scorecard «" + (s?.titulo ?? "") + "»):\n" + ks.map((k) => `- ${k.nombre}${k.que ? ": " + k.que : ""}`).join("\n") : "";
    const instr = [s?.scorecard?.instrucciones, valora, sc.instrucciones].map((x: unknown) => (typeof x === "string" ? x.trim() : "")).filter(Boolean).join("\n\n");
    return { ...sc, instrucciones: instr, criterios: crit };
  }
  if (!sc.sistemaId) return sc.criterios.length ? sc : null;
  const { data: s } = await db.from("mkt_sistemas").select("titulo,scorecard").eq("id", sc.sistemaId).eq("empresa_id", eid).maybeSingle();
  const crit = Array.isArray(s?.scorecard?.criterios) ? s!.scorecard.criterios : [];
  if (!crit.length) return sc.criterios.length ? sc : null;
  const instr = [s!.scorecard.instrucciones, sc.instrucciones].map((x: unknown) => (typeof x === "string" ? x.trim() : "")).filter(Boolean).join("\n\n");
  return { ...sc, instrucciones: instr, criterios: crit };
}

type Roleplays = Record<string, IntentoIA[]>;
/** Conversaciones del roleplay de una respuesta, por pregunta. */
async function roleplaysDe(db: SupabaseClient, rid: string): Promise<Roleplays> {
  const out: Roleplays = {};
  const { data } = await db.from("mkt_frm_intentos").select("pregunta_id,n,mensajes,terminado").eq("respuesta_id", rid).order("n");
  for (const i of (data ?? []) as Any[]) (out[i.pregunta_id] ??= []).push({ n: i.n, mensajes: i.mensajes ?? [], terminado: !!i.terminado });
  return out;
}

/** Pasa las respuestas (y los roleplays) a la IA con la scorecard y guarda su evaluación en la respuesta (con «guardar: false» solo la devuelve). */
export async function evaluarRespuesta(db: SupabaseClient, rid: string, f: { empresa_id: string; nombre: string }, c: Contenido, resp0: Respuestas,
  op: { guardar?: boolean } = {}) {
  const sc = await scorecardDe(db, f.empresa_id, c);
  if (!sc || !sc.criterios.length) throw new Fallo(c.scorecard?.fuente === "preguntas"
    ? "Ninguna pregunta (que no sea vídeo o audio) tiene «Puntuación de la revisión»: ponla en las preguntas que quieras que puntúe la IA."
    : "Este formulario no tiene scorecard: añádela en el editor (Evaluación con IA).");
  const [rps, fila] = await Promise.all([
    roleplaysDe(db, rid),
    // Señales de escritura (texto pegado, teclas, tiempo) para saber si lo ha escrito la persona.
    db.from("mkt_frm_respuestas").select("senales").eq("id", rid).maybeSingle(),
  ]);
  const doc = textoParaIA(c, resp0, rps, fila.data?.senales ?? null, true).slice(0, 60000);
  const o = await ia(db, f.empresa_id, sistemaEvaluar(f.nombre, sc), [{ rol: "user", t: `RESPUESTAS DE LA PERSONA:\n\n${doc || "(No hay respuestas)"}` }],
    // «pensar»: con el modelo ligero las notas del roleplay casi no se parecían a las de quien revisa.
    { json: true, max: 8000, esfuerzo: "medium", tarea: "pensar" });
  let out: Any;
  try { out = json(o.texto); } catch { throw new Fallo("La IA ha devuelto algo que no se entiende; vuelve a intentarlo.", 502); }
  // Sin notas no hay evaluación: mejor que falle (y se reintente) que guardar ceros.
  if (!Array.isArray(out?.criterios) || !out.criterios.length) throw new Fallo("La IA no ha puesto las notas; vuelve a intentarlo.", 502);
  const ev = limpiarEvaluacion(sc, out, o.modelo);
  if (Object.values(rps).some(pruebaCortada)) ev.pruebaCortada = true;
  if (op.guardar === false) return ev;
  const { error } = await db.from("mkt_frm_respuestas").update({ ia: ev }).eq("id", rid);
  if (error) throw new Fallo("No se pudo guardar la evaluación: " + error.message, 500);
  return ev;
}
