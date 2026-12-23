// Evaluación con IA de una respuesta: scorecard, ejemplos de cómo puntúa la persona que revisa, y lo que se guarda en mkt_frm_respuestas.ia.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ia, json } from "./ia.ts";
import { criteriosIA, limpiarEvaluacion, textoParaIA, textoValor, type Contenido, type Criterio, type Respuestas } from "./motor.ts";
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

type Roleplays = Record<string, { n: number; mensajes: { rol: string; t: string }[] }[]>;
/** Conversaciones del roleplay de cada respuesta: {respuesta: {pregunta: intentos}}. */
async function roleplaysDe(db: SupabaseClient, ids: string[]): Promise<Record<string, Roleplays>> {
  const out: Record<string, Roleplays> = {};
  if (!ids.length) return out;
  const { data } = await db.from("mkt_frm_intentos").select("respuesta_id,pregunta_id,n,mensajes").in("respuesta_id", ids).order("n");
  for (const i of (data ?? []) as Any[]) ((out[i.respuesta_id] ??= {})[i.pregunta_id] ??= []).push({ n: i.n, mensajes: i.mensajes ?? [] });
  return out;
}

const corta = (t: string, n: number) => (t.length > n ? t.slice(0, n) + "…" : t);
/** Las últimas personas que ha puntuado quien revisa (sus notas por pregunta), sin nombres, para que la IA use su misma vara de medir. */
export async function ejemplosDe(db: SupabaseClient, formulario: string, rid: string, c: Contenido, crit: Criterio[], cuantos = 8): Promise<string> {
  if (c.scorecard?.fuente !== "preguntas") return "";
  const { data } = await db.from("mkt_frm_respuestas").select("id,respuestas,puntos_manual").eq("formulario_id", formulario).eq("fase", "completa").neq("id", rid)
    .not("puntos_manual", "is", null).order("completada_at", { ascending: false }).limit(200);
  const conNota = ((data ?? []) as Any[]).map((r) => ({ r, ks: crit.filter((k) => typeof r.puntos_manual?.[k.id] === "number") }))
    .filter((x) => x.ks.length >= Math.min(3, crit.length)).slice(0, cuantos);
  if (conNota.length < 3) return ""; // con una o dos personas no hay vara de medir
  const ids = conNota.map((x) => x.r.id as string);
  const [rps, { data: evs }] = await Promise.all([roleplaysDe(db, ids),
    db.from("mkt_sis_evaluaciones").select("ref_id,criterios").eq("origen", "formulario").in("ref_id", ids)]);
  const notas = new Map(((evs ?? []) as Any[]).map((e) => [String(e.ref_id), e.criterios ?? {}]));
  return conNota.map(({ r, ks }, i) => `--- Persona ${i + 1} ---\n` + ks.map((k) => {
    const p = c.preguntas.find((x) => x.id === k.id)!;
    const t = p.tipo === "roleplay"
      ? (rps[r.id]?.[p.id] ?? []).map((x) => x.mensajes.map((m) => `${m.rol === "setter" ? "CANDIDATA" : "LEAD"}: ${corta(m.t, 350)}`).join("\n")).at(-1) || "(No lo hizo)"
      : textoValor(p, r.respuestas?.[p.id]);
    const nota = Math.round((Number(r.puntos_manual[k.id]) / k.max) * 100) / 10, com = String(notas.get(r.id)?.[k.id]?.nota ?? "").trim();
    return `[${k.id}] NOTA DE LA PERSONA: ${nota}/10${com ? ` («${corta(com, 200)}»)` : ""}\n${corta(t, p.tipo === "roleplay" ? 3000 : 700)}`;
  }).join("\n")).join("\n\n");
}

/** Pasa las respuestas (y los roleplays) a la IA con la scorecard y guarda su evaluación en la respuesta (con «guardar: false» solo la devuelve). */
export async function evaluarRespuesta(db: SupabaseClient, rid: string, f: { id: string; empresa_id: string; nombre: string }, c: Contenido, resp0: Respuestas,
  op: { guardar?: boolean; ejemplos?: boolean; tarea?: "volumen" | "pensar" } = {}) {
  const sc = await scorecardDe(db, f.empresa_id, c);
  if (!sc || !sc.criterios.length) throw new Fallo(c.scorecard?.fuente === "preguntas"
    ? "Ninguna pregunta (que no sea vídeo o audio) tiene «Puntuación de la revisión»: ponla en las preguntas que quieras que puntúe la IA."
    : "Este formulario no tiene scorecard: añádela en el editor (Evaluación con IA).");
  const [rps, fila, ejemplos] = await Promise.all([
    roleplaysDe(db, [rid]),
    // Señales de escritura (texto pegado, teclas, tiempo) para saber si lo ha escrito la persona.
    db.from("mkt_frm_respuestas").select("senales").eq("id", rid).maybeSingle(),
    op.ejemplos === false ? "" : ejemplosDe(db, f.id, rid, c, sc.criterios).catch((e) => { console.error("ejemplos", e); return ""; }),
  ]);
  const doc = textoParaIA(c, resp0, rps[rid] ?? {}, fila.data?.senales ?? null, true).slice(0, 60000);
  const o = await ia(db, f.empresa_id, sistemaEvaluar(f.nombre, sc, ejemplos), [{ rol: "user", t: `RESPUESTAS DE LA PERSONA:\n\n${doc || "(No hay respuestas)"}` }],
    { json: true, max: 8000, esfuerzo: "medium", tarea: op.tarea ?? "pensar" });
  let out: Any;
  try { out = json(o.texto); } catch { throw new Fallo("La IA ha devuelto algo que no se entiende; vuelve a intentarlo.", 502); }
  // Sin notas no hay evaluación: mejor que falle (y se reintente) que guardar ceros.
  if (!Array.isArray(out?.criterios) || !out.criterios.length) throw new Fallo("La IA no ha puesto las notas; vuelve a intentarlo.", 502);
  const ev = limpiarEvaluacion(sc, out, o.modelo);
  if (op.guardar === false) return ev;
  const { error } = await db.from("mkt_frm_respuestas").update({ ia: ev }).eq("id", rid);
  if (error) throw new Fallo("No se pudo guardar la evaluación: " + error.message, 500);
  return ev;
}
