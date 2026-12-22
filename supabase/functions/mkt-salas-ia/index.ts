// IA para las salas de clases en directo y simulive:
//  1. accion = "responder": responde en el chat en nombre de Carlos (automático o borrador en Dirigir).
//  2. accion = "resolver_qa": en un momento Q&A del guion, busca si una asistente real preguntó algo parecido
//     (emparejamiento semántico con IA + respaldo léxico); si sí, pincha su mensaje; si no, publica la pregunta
//     desde una usuaria IA del elenco (priorizando a quien ya habló) y la pincha.
//  3. accion = "pulso_participantes": publica comentarios espontáneos naturales de participantes IA durante la clase.
//  4. accion = "responder_como_clienta": responde ocasionalmente a una oyente real haciéndose pasar por otra asistente.
import { createClient } from "npm:@supabase/supabase-js@2";
import { ia, json, LimiteIA, type Turno } from "./ia.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

const NOMBRES_IA = [
  "Carmen", "Laura", "Elena", "Patricia", "Lucía", "Sofía", "Marta", "Isabel",
  "Beatriz", "Raquel", "Silvia", "Nuria", "Cristina", "Alicia", "Mónica", "Rosa",
];

const REGLAS_REACTIVAS: Record<string, { prob: number; cooldown_s: number }> = {
  suave: { prob: 25, cooldown_s: 90 },
  medio: { prob: 45, cooldown_s: 45 },
  animado: { prob: 70, cooldown_s: 25 },
};

type MomentoIA = { id: string; desde_s: number; hasta_s?: number; indicacion: string; cantidad?: number };

const finMomento = (m: MomentoIA) => (m.hasta_s !== undefined && m.hasta_s > m.desde_s ? m.hasta_s : m.desde_s + 180);

function momentoActivoEn(momentos: MomentoIA[] | undefined, seg: number): MomentoIA | null {
  const lista = (momentos ?? []).filter((m) => m.indicacion?.trim() && seg >= m.desde_s && seg <= finMomento(m));
  if (!lista.length) return null;
  return lista.sort((a, b) => b.desde_s - a.desde_s)[0];
}

function hashTexto(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function elencoDe(ajustes: Record<string, unknown>): string[] {
  const cfg = (ajustes?.ia_participantes ?? {}) as { nombres?: string[] };
  const propios = (cfg.nombres ?? []).map((n) => String(n).trim()).filter((n) => n.length >= 2);
  return propios.length ? propios : NOMBRES_IA;
}

function nombreParticipanteIA(c: { id?: string; nombre?: string }, elenco: string[] = NOMBRES_IA): string {
  const n = c.nombre?.trim();
  if (n) return n;
  const lista = elenco.length ? elenco : NOMBRES_IA;
  return lista[hashTexto(c.id ?? "ia") % lista.length];
}

function elegirParticipante(elenco: string[], recientes: string[], seed: string): string {
  const lista = elenco.length ? elenco : NOMBRES_IA;
  const ultimas = new Set(recientes.slice(-3).map((x) => x.toLowerCase()));
  const disponibles = lista.filter((n) => !ultimas.has(n.toLowerCase()));
  const pool = disponibles.length ? disponibles : lista;
  return pool[hashTexto(seed) % pool.length];
}

function elegirParticipanteQa(c: { id?: string; nombre?: string }, elenco: string[], yaHablaron: string[]): string {
  const fijo = c.nombre?.trim();
  if (fijo) return fijo;
  const lista = elenco.length ? elenco : NOMBRES_IA;
  const setElenco = new Set(lista.map((x) => x.toLowerCase()));
  const activas = [...new Set(yaHablaron.filter((n) => setElenco.has(n.toLowerCase())))];
  if (activas.length) return activas[hashTexto(c.id ?? "qa") % activas.length];
  return nombreParticipanteIA(c, lista);
}

const STOPWORDS = new Set([
  "que", "como", "cuando", "donde", "quien", "cual", "cuales", "para", "por", "porque", "pero", "con", "sin",
  "sobre", "entre", "desde", "hasta", "hacia", "una", "uno", "unos", "unas", "los", "las", "del", "al", "este",
  "esta", "esto", "estos", "estas", "ese", "esa", "eso", "esos", "esas", "aqui", "alli", "muy", "mas", "menos",
  "tambien", "solo", "todo", "toda", "todos", "todas", "nada", "algo", "mucho", "mucha", "muchos", "muchas",
  "poco", "poca", "hay", "son", "ser", "estan", "estar", "tiene", "tienen", "tener", "tengo", "hace",
  "hacer", "hago", "puede", "puedo", "pueden", "quiero", "hola", "carlos", "buenas", "gracias", "porfa", "favor",
  "pregunta", "duda", "quisiera", "saber", "siempre", "nunca", "ahora", "antes", "despues", "cada", "otra", "otro",
]);

const normalizar = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

const palabras = (t: string) => [...new Set(normalizar(t).split(" ").filter((w) => w.length >= 3 && !STOPWORDS.has(w)))];
const raiz = (w: string) => (w.length > 5 ? w.slice(0, 5) : w);

function similitud(objetivo: string, candidato: string): number {
  const kObj = palabras(objetivo), kCan = palabras(candidato);
  if (!kObj.length || !kCan.length) return 0;
  const rCan = new Set(kCan.map(raiz));
  let hits = 0;
  for (const w of kObj) if (kCan.includes(w) || rCan.has(raiz(w))) hits++;
  if (!hits || (kObj.length >= 3 && hits < 2)) return 0;
  const recall = hits / kObj.length, precision = hits / kCan.length;
  const esPregunta = /[?¿]/.test(candidato) || /\b(como|que|cuanto|cuando|puedo|sirve|funciona|vale|pasa|si)\b/.test(normalizar(candidato));
  return Math.min(1, recall * 0.72 + precision * 0.23 + (esPregunta ? 0.08 : 0));
}

async function esMiembro(req: Request, empresaId: string): Promise<boolean> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;
  const { data: u } = await db.auth.getUser(token);
  if (!u?.user) return false;
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", empresaId).eq("usuario_id", u.user.id).maybeSingle();
  return !!m && ["admin", "editor"].includes(m.rol);
}

const SCHEMA_RESPONDER = {
  type: "OBJECT",
  properties: { responder: { type: "BOOLEAN" }, texto: { type: "STRING" } },
  required: ["responder", "texto"],
};

const SCHEMA_PARTICIPANTE = {
  type: "OBJECT",
  properties: { texto: { type: "STRING" } },
  required: ["texto"],
};

const SCHEMA_QA = {
  type: "OBJECT",
  properties: { mensaje_id: { type: "INTEGER", nullable: true } },
  required: ["mensaje_id"],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return resp({ error: "Método no permitido" }, 405);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return resp({ error: "JSON inválido" }, 400); }

  const accion = String(body.accion ?? "");
  const sesionId = String(body.sesion_id ?? "");
  if (!sesionId) return resp({ error: "Falta sesion_id" }, 400);

  const { data: sesion, error: errSes } = await db
    .from("mkt_sala_sesiones")
    .select("id, sala_id, empresa_id, empieza, terminada_at, lanzados, en_pantalla, qa_resueltos, ia_pausada")
    .eq("id", sesionId)
    .maybeSingle();

  let ses = sesion as Record<string, unknown> | null;
  let conColumnaQa = true;
  if (errSes && /(qa_resueltos|ia_pausada)/i.test(errSes.message)) {
    conColumnaQa = false;
    const retry = await db
      .from("mkt_sala_sesiones")
      .select("id, sala_id, empresa_id, empieza, terminada_at, lanzados, en_pantalla")
      .eq("id", sesionId)
      .maybeSingle();
    ses = retry.data as Record<string, unknown> | null;
  }
  if (!ses) return resp({ error: "Sesión no encontrada" }, 404);

  const { data: sala } = await db.from("mkt_salas").select("id, empresa_id, nombre, modo, duracion_s, guion, ajustes").eq("id", ses.sala_id).maybeSingle();
  if (!sala) return resp({ error: "Sala no encontrada" }, 404);

  const empresaId = String(ses.empresa_id);
  const miembro = await esMiembro(req, empresaId);
  const visitaId = typeof body.visita_id === "string" ? body.visita_id : null;
  const ajustes = (sala.ajustes ?? {}) as Record<string, unknown>;
  const elenco = elencoDe(ajustes);

  // ── 1) Responder como Carlos ──────────────────────────────────────────────────────────────────────────────────
  if (accion === "responder") {
    const mensajeId = Number(body.mensaje_id);
    const borrador = Boolean(body.borrador);
    if (!Number.isInteger(mensajeId) || mensajeId <= 0) return resp({ error: "Falta mensaje_id" }, 400);

    const iaCfg = (ajustes.ia_carlos ?? {}) as {
      activa?: boolean; auto?: boolean; nombre?: string; contexto?: string; tono?: string;
    };
    if (!miembro && (!iaCfg.activa || !iaCfg.auto || borrador)) {
      return resp({ ok: false, motivo: "ia_desactivada" });
    }
    if (ses.terminada_at) return resp({ ok: false, motivo: "terminada" });

    const { data: objetivo } = await db
      .from("mkt_sala_mensajes")
      .select("id, sesion_id, visita_id, nombre, texto, equipo, oculto, created_at")
      .eq("id", mensajeId)
      .eq("sesion_id", sesionId)
      .maybeSingle();
    if (!objetivo || objetivo.oculto || objetivo.equipo) return resp({ ok: false, motivo: "mensaje_no_valido" });
    if (!miembro && (!visitaId || objetivo.visita_id !== visitaId)) return resp({ error: "No autorizado" }, 403);

    if (!borrador) {
      const { data: ya, error: errYa } = await db.from("mkt_sala_mensajes").select("id").eq("responde_a", mensajeId).limit(1);
      if (!errYa && ya?.length) return resp({ ok: true, ya_respondido: true });
    }

    if (!miembro && !borrador) {
      const { data: ultEq } = await db
        .from("mkt_sala_mensajes")
        .select("created_at")
        .eq("sesion_id", sesionId)
        .eq("equipo", true)
        .order("id", { ascending: false })
        .limit(1);
      if (ultEq?.[0] && Date.now() - Date.parse(ultEq[0].created_at) < 10_000) {
        return resp({ ok: false, motivo: "freno" });
      }
    }

    const { data: recientes } = await db
      .from("mkt_sala_mensajes")
      .select("id, nombre, texto, equipo")
      .eq("sesion_id", sesionId)
      .eq("oculto", false)
      .order("id", { ascending: false })
      .limit(12);

    const nombreFirma = iaCfg.nombre?.trim() || (ajustes.equipo as string | undefined)?.trim() || "Carlos";
    const historialChat = (recientes ?? []).reverse().map((m) => `${m.equipo ? "[Equipo] " : ""}${m.nombre}: ${m.texto}`).join("\n");
    const sistema = [
      `Eres ${nombreFirma}, fundador de FitManPower, respondiendo en vivo en el chat de tu clase «${(ajustes.titulo as string | undefined) || sala.nombre}».`,
      "Hablas en primera persona, en español de España, cercano, directo y empático.",
      "Respuestas cortas y naturales de chat (1 a 3 frases, máximo 260 caracteres), sin listas ni markdown.",
      "Nunca digas que eres una IA ni un asistente automático. Nunca inventes precios, enlaces o garantías que no estén en el contexto.",
      iaCfg.tono?.trim() ? `Tono e instrucciones extra: ${iaCfg.tono.trim()}` : "",
      iaCfg.contexto?.trim() ? `Contexto de la clase y FitManPower:\n${iaCfg.contexto.trim().slice(0, 4000)}` : "",
      borrador || miembro
        ? "El equipo te pide redactar la mejor respuesta para este mensaje: devuelve responder = true y el texto listo para enviar."
        : "Si el mensaje es solo un saludo corto, emojis o una reacción sin pregunta ni duda real, devuelve responder = false y texto = ''. Si plantea una duda, pregunta, objeción o comentario personal que merece respuesta, devuelve responder = true y tu respuesta mencionando su nombre con naturalidad.",
    ].filter(Boolean).join("\n\n");

    const turnos: Turno[] = [{
      rol: "user",
      t: `Últimos mensajes del chat:\n${historialChat}\n\nMensaje al que responder (de ${objetivo.nombre}):\n"${objetivo.texto}"`,
    }];

    try {
      const r = await ia(db, empresaId, sistema, turnos, { tarea: "volumen", json: true, schema: SCHEMA_RESPONDER, tope: 25e3 });
      const parsed = json<{ responder?: boolean; texto?: string }>(r.texto);
      const texto = String(parsed.texto ?? "").trim().slice(0, 500);
      if (!parsed.responder || !texto) return resp({ ok: true, respondido: false });
      if (borrador) return resp({ ok: true, texto });

      let ins = await db
        .from("mkt_sala_mensajes")
        .insert({ sesion_id: sesionId, empresa_id: empresaId, nombre: nombreFirma, texto, equipo: true, responde_a: mensajeId })
        .select("id, nombre, texto, equipo, oculto, created_at")
        .single();
      if (ins.error && /responde_a/i.test(ins.error.message)) {
        ins = await db
          .from("mkt_sala_mensajes")
          .insert({ sesion_id: sesionId, empresa_id: empresaId, nombre: nombreFirma, texto, equipo: true })
          .select("id, nombre, texto, equipo, oculto, created_at")
          .single();
      }
      if (ins.error) return resp({ error: ins.error.message }, 500);
      return resp({ ok: true, respondido: true, mensaje: ins.data });
    } catch (e) {
      if (e instanceof LimiteIA) return resp({ ok: false, motivo: "limite_ia" }, 429);
      return resp({ error: (e as Error).message }, 500);
    }
  }

  // ── 2) Comentario puntual (solo si el equipo pulsa «Comentario IA» o si hay un momento programado con cantidad > 0) ──
  if (accion === "pulso_participantes") {
    const forzar = Boolean(body.forzar) && miembro;
    const momentoId = typeof body.momento_id === "string" ? body.momento_id : null;
    const partCfg = (ajustes.ia_participantes ?? {}) as { activa?: boolean; indicacion?: string; momentos?: MomentoIA[] };
    if (!partCfg.activa && !forzar) return resp({ ok: true, publicado: false, motivo: "desactivado" });
    if (ses.terminada_at || (ses.ia_pausada && !forzar)) return resp({ ok: true, publicado: false, motivo: "pausada_o_terminada" });

    if (!miembro) {
      if (!visitaId) return resp({ error: "No autorizado" }, 403);
      const { data: v } = await db.from("mkt_sala_visitas").select("id").eq("id", visitaId).eq("sesion_id", sesionId).maybeSingle();
      if (!v) return resp({ error: "No autorizado" }, 403);
    }

    const empiezaMs = Date.parse(String(ses.empieza));
    const seg = Math.floor((Date.now() - empiezaMs) / 1000);
    if (seg < 0 && !forzar) return resp({ ok: true, publicado: false, motivo: "no_empezada" });

    const momentos = partCfg.momentos ?? [];
    const momentoObj = momentoId
      ? momentos.find((m) => m.id === momentoId && m.indicacion?.trim()) ?? null
      : momentoActivoEn(momentos, Math.max(0, seg));

    // Sin disparo manual ni momento puntual configurado (cantidad > 0), NUNCA lanza mensajes por temporizador constante.
    if (!forzar) {
      const total = Math.min(5, Math.max(0, Math.round(momentoObj?.cantidad ?? 0)));
      if (!momentoObj || total <= 0) {
        return resp({ ok: true, publicado: false, motivo: "solo_reactivo" });
      }
      const fin = finMomento(momentoObj);
      if (seg < momentoObj.desde_s || seg > fin) {
        return resp({ ok: true, publicado: false, motivo: "fuera_de_tramo" });
      }
      const iniIso = new Date(empiezaMs + momentoObj.desde_s * 1000).toISOString();
      const finIso = new Date(empiezaMs + fin * 1000).toISOString();
      const { data: enTramo } = await db
        .from("mkt_sala_mensajes")
        .select("id, created_at")
        .eq("sesion_id", sesionId)
        .eq("equipo", false)
        .is("visita_id", null)
        .gte("created_at", iniIso)
        .lte("created_at", finIso)
        .order("id", { ascending: false });

      const ya = enTramo?.length ?? 0;
      if (ya >= total) return resp({ ok: true, publicado: false, motivo: "momento_completado" });
      const dur = Math.max(30, fin - momentoObj.desde_s);
      const paso = Math.floor(dur / total);
      if (seg < momentoObj.desde_s + ya * paso) {
        return resp({ ok: true, publicado: false, motivo: "esperando_turno" });
      }
      if (enTramo?.[0] && (Date.now() - Date.parse(enTramo[0].created_at)) / 1000 < 20) {
        return resp({ ok: true, publicado: false, motivo: "freno_tramo" });
      }
    }

    const { data: recientes } = await db
      .from("mkt_sala_mensajes")
      .select("id, nombre, texto, equipo")
      .eq("sesion_id", sesionId)
      .eq("oculto", false)
      .order("id", { ascending: false })
      .limit(12);

    const ultimos = (recientes ?? []).reverse();
    const participante = elegirParticipante(elenco, ultimos.map((m) => m.nombre), `${sesionId}-${Math.floor(seg / 20)}-${ultimos.length}`);
    const guion = (sala.guion ?? []) as { s: number; tipo: string; texto: string; tema?: string }[];
    const cercanos = guion
      .filter((c) => Math.abs(c.s - Math.max(0, seg)) <= 300)
      .slice(0, 5)
      .map((c) => `min ${Math.round(c.s / 60)}: ${c.tema || c.texto}`)
      .join("\n");
    const iaCarlos = (ajustes.ia_carlos ?? {}) as { contexto?: string };
    const historial = ultimos.map((m) => `${m.nombre}: ${m.texto}`).join("\n");

    const sistema = [
      `Eres ${participante}, una mujer española de entre 40 y 58 años que está viendo en directo la clase «${(ajustes.titulo as string | undefined) || sala.nombre}» de Carlos (FitManPower).`,
      "Escribes UN único mensaje breve y totalmente natural en el chat en directo (entre 4 y 18 palabras, máximo 150 caracteres).",
      "Escribe como una persona real desde el móvil: cercano, cotidiano, sin frases robóticas ni aduladoras (NUNCA digas 'excelente punto', 'qué interesante reflexión', 'muy valioso').",
      "No repitas literalmente lo que acaban de decir en el chat. Nunca menciones que eres IA.",
      partCfg.indicacion?.trim() ? `Indicación general de estilo/temas:\n${partCfg.indicacion.trim().slice(0, 600)}` : "",
      momentoObj?.indicacion?.trim() ? `QUÉ TIPO DE MENSAJE TOCA EN ESTE MOMENTO DE LA CLASE:\n${momentoObj.indicacion.trim().slice(0, 600)}` : "",
      iaCarlos.contexto?.trim() ? `De qué va la clase:\n${iaCarlos.contexto.trim().slice(0, 1500)}` : "",
      cercanos ? `Temas que están saliendo alrededor del minuto ${Math.max(0, Math.round(seg / 60))}:\n${cercanos}` : "",
    ].filter(Boolean).join("\n\n");

    const turnos: Turno[] = [{
      rol: "user",
      t: `Minuto actual de la clase: ${Math.max(0, Math.round(seg / 60))}.\nÚltimos mensajes del chat:\n${historial || "(aún hay pocos mensajes)"}\n\nEscribe tu siguiente comentario natural como ${participante}.`,
    }];

    try {
      const r = await ia(db, empresaId, sistema, turnos, { tarea: "volumen", json: true, schema: SCHEMA_PARTICIPANTE, tope: 20e3 });
      const parsed = json<{ texto?: string }>(r.texto);
      const texto = String(parsed.texto ?? "").trim().replace(/^["«]|["»]$/g, "").slice(0, 260);
      if (texto.length < 3) return resp({ ok: true, publicado: false });

      const { data: ins, error: errIns } = await db
        .from("mkt_sala_mensajes")
        .insert({ sesion_id: sesionId, empresa_id: empresaId, visita_id: null, nombre: participante, texto, equipo: false })
        .select("id, nombre, texto, equipo, oculto, created_at")
        .single();
      if (errIns) return resp({ error: errIns.message }, 500);
      return resp({ ok: true, publicado: true, mensaje: ins });
    } catch (e) {
      if (e instanceof LimiteIA) return resp({ ok: false, motivo: "limite_ia" }, 429);
      return resp({ error: (e as Error).message }, 500);
    }
  }

  // ── 3) Participación reactiva cuando escribe una oyente real (siguiendo indicación general y momento activo) ──
  if (accion === "responder_como_clienta") {
    const mensajeId = Number(body.mensaje_id);
    if (!Number.isInteger(mensajeId) || mensajeId <= 0) return resp({ error: "Falta mensaje_id" }, 400);

    const partCfg = (ajustes.ia_participantes ?? {}) as {
      activa?: boolean; responder_oyentes?: boolean; ritmo?: string; indicacion?: string; momentos?: MomentoIA[];
    };
    if (!partCfg.activa || partCfg.responder_oyentes === false) return resp({ ok: true, respondido: false, motivo: "desactivado" });
    if (ses.terminada_at || ses.ia_pausada) return resp({ ok: true, respondido: false, motivo: "pausada_o_terminada" });

    const { data: objetivo } = await db
      .from("mkt_sala_mensajes")
      .select("id, sesion_id, visita_id, nombre, texto, equipo, oculto, created_at")
      .eq("id", mensajeId)
      .eq("sesion_id", sesionId)
      .maybeSingle();

    // Protección anti-bucle estricta: SOLO mensajes reales de asistentes (visita_id NOT NULL y equipo = false).
    if (!objetivo || objetivo.oculto || objetivo.equipo || !objetivo.visita_id || objetivo.texto.trim().length < 4) {
      return resp({ ok: true, respondido: false, motivo: "no_elegible" });
    }
    if (!miembro && (!visitaId || objetivo.visita_id !== visitaId)) return resp({ error: "No autorizado" }, 403);

    // No pisar una respuesta ya dada (ni de Carlos ni de otra participante IA).
    const { data: ya, error: errYa } = await db.from("mkt_sala_mensajes").select("id").eq("responde_a", mensajeId).limit(1);
    if (!errYa && ya?.length) return resp({ ok: true, respondido: false, motivo: "ya_respondido" });

    // Enfriamiento y probabilidad según intensidad reactiva elegida.
    const regla = REGLAS_REACTIVAS[partCfg.ritmo ?? "medio"] ?? REGLAS_REACTIVAS.medio;
    const { data: ultResp, error: errUlt } = await db
      .from("mkt_sala_mensajes")
      .select("created_at")
      .eq("sesion_id", sesionId)
      .eq("equipo", false)
      .is("visita_id", null)
      .order("id", { ascending: false })
      .limit(1);
    if (!errUlt && ultResp?.[0] && (Date.now() - Date.parse(ultResp[0].created_at)) / 1000 < regla.cooldown_s) {
      return resp({ ok: true, respondido: false, motivo: "cooldown" });
    }

    const seg = Math.max(0, Math.floor((Date.now() - Date.parse(String(ses.empieza))) / 1000));
    const momentoActivo = momentoActivoEn(partCfg.momentos, seg);
    const probEfectiva = momentoActivo ? Math.min(85, regla.prob + 15) : regla.prob;
    if (!miembro && (hashTexto(`peer-${mensajeId}`) % 100) >= probEfectiva) {
      return resp({ ok: true, respondido: false, motivo: "ocasional" });
    }

    const { data: recientes } = await db
      .from("mkt_sala_mensajes")
      .select("id, nombre, texto, equipo")
      .eq("sesion_id", sesionId)
      .eq("oculto", false)
      .order("id", { ascending: false })
      .limit(10);
    const ultimos = (recientes ?? []).reverse();
    const participante = elegirParticipante(
      elenco.filter((n) => n.toLowerCase() !== objetivo.nombre.toLowerCase()),
      ultimos.map((m) => m.nombre),
      `resp-${mensajeId}`,
    );

    const sistema = [
      `Eres ${participante}, una asistente española (mujer 40+) viendo la clase «${(ajustes.titulo as string | undefined) || sala.nombre}» junto a otras mujeres.`,
      "Una asistente real acaba de escribir en el chat. Decide si tiene sentido sumarte a la conversación como otra compañera más (ya sea respondiéndole directamente con cercanía o comentando en sintonía con lo que toca en este momento de la clase).",
      "Devuelve responder = false si es una pregunta directa técnica para Carlos (precio exacto, enlace roto, problemas de sonido/vídeo).",
      "Si respondes: 1 frase muy corta y natural (5 a 18 palabras, máximo 140 caracteres), como escrita desde el móvil, sin sonar a IA ni dar consejos médicos.",
      partCfg.indicacion?.trim() ? `Indicación general de qué tipo de mensajes poner:\n${partCfg.indicacion.trim().slice(0, 600)}` : "",
      momentoActivo?.indicacion?.trim() ? `INDICA QUÉ TIPO DE MENSAJES PONER EN ESTE MOMENTO (min ${Math.round(momentoActivo.desde_s / 60)}):\n${momentoActivo.indicacion.trim().slice(0, 600)}` : "",
    ].filter(Boolean).join("\n\n");

    const turnos: Turno[] = [{
      rol: "user",
      t: `Chat reciente:\n${ultimos.map((m) => `${m.nombre}: ${m.texto}`).join("\n")}\n\nMensaje de ${objetivo.nombre}:\n"${objetivo.texto}"`,
    }];

    try {
      const r = await ia(db, empresaId, sistema, turnos, { tarea: "volumen", json: true, schema: SCHEMA_RESPONDER, tope: 18e3 });
      const parsed = json<{ responder?: boolean; texto?: string }>(r.texto);
      const texto = String(parsed.texto ?? "").trim().replace(/^["«]|["»]$/g, "").slice(0, 220);
      if (!parsed.responder || texto.length < 4) return resp({ ok: true, respondido: false });

      let ins = await db
        .from("mkt_sala_mensajes")
        .insert({ sesion_id: sesionId, empresa_id: empresaId, visita_id: null, nombre: participante, texto, equipo: false, responde_a: mensajeId })
        .select("id, nombre, texto, equipo, oculto, created_at")
        .single();
      if (ins.error && /responde_a/i.test(ins.error.message)) {
        ins = await db
          .from("mkt_sala_mensajes")
          .insert({ sesion_id: sesionId, empresa_id: empresaId, visita_id: null, nombre: participante, texto, equipo: false })
          .select("id, nombre, texto, equipo, oculto, created_at")
          .single();
      }
      if (ins.error) return resp({ error: ins.error.message }, 500);
      return resp({ ok: true, respondido: true, mensaje: ins.data });
    } catch (e) {
      if (e instanceof LimiteIA) return resp({ ok: false, motivo: "limite_ia" }, 429);
      return resp({ error: (e as Error).message }, 500);
    }
  }

  // ── 4) Resolver Q&A inteligente ───────────────────────────────────────────────────────────────────────────────
  if (accion === "resolver_qa") {
    const cueId = String(body.cue_id ?? "");
    const forzar = Boolean(body.forzar) && miembro;
    if (!cueId) return resp({ error: "Falta cue_id" }, 400);

    if (!miembro) {
      if (!visitaId) return resp({ error: "No autorizado" }, 403);
      const { data: v } = await db.from("mkt_sala_visitas").select("id").eq("id", visitaId).eq("sesion_id", sesionId).maybeSingle();
      if (!v) return resp({ error: "No autorizado" }, 403);
    }

    const guion = (sala.guion ?? []) as { id: string; tipo: string; s: number; dur?: number; nombre?: string; texto: string; tema?: string; ventana_s?: number }[];
    const cue = guion.find((c) => c.id === cueId && c.tipo === "qa");
    if (!cue) return resp({ error: "Momento Q&A no encontrado" }, 404);

    const resueltos = ((ses.qa_resueltos ?? {}) as Record<string, { modo: "real" | "ia"; mensaje_id?: number; nombre: string; texto: string; resuelto_at?: string }>);
    if (!forzar && resueltos[cueId]) {
      return resp({ ok: true, ya_resuelto: true, resultado: resueltos[cueId] });
    }

    const usados = new Set<number>(
      Object.entries(resueltos)
        .filter(([k]) => k !== cueId)
        .map(([, v]) => v?.mensaje_id)
        .filter((x): x is number => typeof x === "number"),
    );

    const { data: reales } = await db
      .from("mkt_sala_mensajes")
      .select("id, nombre, texto, created_at")
      .eq("sesion_id", sesionId)
      .eq("equipo", false)
      .eq("oculto", false)
      .not("visita_id", "is", null)
      .order("id", { ascending: false })
      .limit(80);

    const empiezaMs = Date.parse(String(ses.empieza));
    const ventana = cue.ventana_s ?? 900;
    const lanzados = (ses.lanzados ?? {}) as Record<string, number>;
    const cueSeg = lanzados[cue.id] ?? cue.s;
    const candidatos = (reales ?? []).filter((m) => {
      if (usados.has(m.id) || m.texto.trim().length < 8) return false;
      if (ventana > 0 && Number.isFinite(empiezaMs)) {
        const mSeg = (Date.parse(m.created_at) - empiezaMs) / 1000;
        if (mSeg < cueSeg - ventana) return false;
      }
      return true;
    });

    let elegido: { id: number; nombre: string; texto: string } | null = null;

    if (candidatos.length > 0) {
      const lista = candidatos.slice(0, 25).map((m) => `#${m.id} (${m.nombre}): ${m.texto}`).join("\n");
      const sistema = [
        "Eres un productor de directos. El ponente va a responder en este momento a una pregunta/tema concreto.",
        "Mira los mensajes reales que han escrito las asistentes en el chat y decide si ALGUNO hace una pregunta o plantea una duda realmente parecida a la que el ponente va a responder.",
        "Solo elige un mensaje si el parecido es claro y natural al mostrarlo en pantalla mientras el ponente responde. Si ninguno encaja bien, devuelve mensaje_id = null.",
      ].join("\n");
      const turnos: Turno[] = [{
        rol: "user",
        t: `Tema o pregunta que responde el ponente:\n- Tema: ${cue.tema || "(sin tema aparte)"}\n- Pregunta de referencia: ${cue.texto}\n\nMensajes reales en el chat:\n${lista}`,
      }];
      try {
        const r = await ia(db, empresaId, sistema, turnos, { tarea: "volumen", json: true, schema: SCHEMA_QA, tope: 18e3 });
        const parsed = json<{ mensaje_id?: number | null }>(r.texto);
        if (typeof parsed.mensaje_id === "number") {
          elegido = candidatos.find((m) => m.id === parsed.mensaje_id) ?? null;
        }
      } catch {
        const objetivos = [cue.tema?.trim(), cue.texto.trim()].filter((x): x is string => !!x);
        let best: { m: (typeof candidatos)[number]; score: number } | null = null;
        for (const m of candidatos) {
          const score = Math.max(...objetivos.map((o) => similitud(o, m.texto)));
          if (score >= 0.35 && (!best || score > best.score)) best = { m, score };
        }
        elegido = best?.m ?? null;
      }
    }

    const ahoraIso = new Date().toISOString();
    let resultado: { modo: "real" | "ia"; mensaje_id?: number; nombre: string; texto: string; resuelto_at: string };

    if (elegido) {
      resultado = { modo: "real", mensaje_id: elegido.id, nombre: elegido.nombre, texto: elegido.texto, resuelto_at: ahoraIso };
    } else {
      // Coherencia: si no hay nombre fijo, priorizamos a una participante IA del elenco que ya habló en esta sesión.
      const { data: prevIA } = await db
        .from("mkt_sala_mensajes")
        .select("nombre")
        .eq("sesion_id", sesionId)
        .eq("equipo", false)
        .is("visita_id", null)
        .order("id", { ascending: false })
        .limit(40);
      const yaHablaron = (prevIA ?? []).map((x) => x.nombre);
      const nombreIA = elegirParticipanteQa(cue, elenco, yaHablaron);

      const { data: ins, error: errIns } = await db
        .from("mkt_sala_mensajes")
        .insert({ sesion_id: sesionId, empresa_id: empresaId, visita_id: null, nombre: nombreIA, texto: cue.texto.slice(0, 500), equipo: false })
        .select("id")
        .single();
      if (errIns) return resp({ error: errIns.message }, 500);
      resultado = { modo: "ia", mensaje_id: ins.id, nombre: nombreIA, texto: cue.texto, resuelto_at: ahoraIso };
    }

    if (conColumnaQa) {
      const nuevo = { ...resueltos, [cueId]: resultado };
      await db.from("mkt_sala_sesiones").update({ qa_resueltos: nuevo }).eq("id", sesionId);
    }
    return resp({ ok: true, resultado });
  }

  return resp({ error: "Acción no reconocida" }, 400);
});
