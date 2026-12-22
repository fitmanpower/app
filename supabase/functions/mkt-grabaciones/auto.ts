// Automatizaciones de las llamadas (Llamadas › Automatizaciones): al terminar de analizar una llamada grabada,
// cada regla activa mira si encaja (tipo de llamada + condiciones) y hace sus acciones: cambiar el estado de la llamada,
// rellenar el CRM, dejar una nota o un informe hecho por la IA, dar de alta a la clienta, avisar a Slack o llamar a un webhook.
// Cada regla se hace una sola vez por llamada (queda apuntada en mkt_grabaciones.automatizaciones).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ia, json as jsonIA } from "./ia.ts";

export type Condicion = { campo: string; op: string; valor?: string };
export type Accion = { tipo: string; valor?: string; texto?: string; campo?: string; url?: string; dias?: number; titulo?: string };
export type Regla = { id: string; nombre: string; activo: boolean; tipos: string[]; cuando: Condicion[]; hacer: Accion[]; orden: number };
export type Hecho = { id: string; nombre: string; at: string; ok: boolean; cumple: boolean; acciones: { tipo: string; ok: boolean; detalle?: string }[] };

type G = Record<string, any>;
const APP = "https://team.fitmanpower.com";
const ESTADOS_CITA = ["agendada", "pendiente_setteo", "confirmada", "contactada", "realizada", "en_fup", "reserva", "cerrada", "no_cerrada", "devolucion", "realizada_no_cualifica", "no_cualifica_pre", "no_asiste", "cancelada", "pendiente_reagenda"];
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(",", ".").replace(/[^\d.-]/g, "")); return Number.isFinite(n) ? n : null; };
const norm = (v: unknown) => String(v ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

/** Valor de un campo de la llamada para las condiciones. */
function valorDe(g: G, campo: string, tipoClave: string | null): unknown {
  const r = g.resumen ?? {}, a = g.analisis ?? {};
  if (campo === "resultado") return r.resultado ?? "";
  if (campo === "resumen") return [r.resumen, r.nota, r.resultado].filter(Boolean).join(" ");
  if (campo === "temperatura") return r.temperatura ?? "";
  if (campo === "puntuacion") return a.max ? Math.round((a.total / a.max) * 100) : null;
  if (campo === "con") return g.es_equipo ? "equipo" : g.cliente_id ? "clienta" : g.persona_id ? "lead" : "desconocido";
  if (campo === "tipo") return tipoClave ?? "";
  if (campo === "duracion") return g.duracion_s ? Math.round(g.duracion_s / 60) : null;
  if (campo.startsWith("metrica:")) return (a.metricas ?? {})[campo.slice(8)] ?? null;
  if (campo.startsWith("comprobar:")) return (a.comprobar ?? []).find((x: any) => x.id === campo.slice(10))?.ok ?? null;
  return null;
}

/** ¿Se cumple una condición? Las de tipo «ia» se preguntan a la IA con la transcripción (una sola llamada para todas). */
function cumple(c: Condicion, v: unknown, iaResp: Record<string, boolean>, i: number): boolean {
  if (c.campo === "ia") return c.op === "no" ? iaResp[i] === false : iaResp[i] === true;
  const t = norm(v), x = norm(c.valor);
  switch (c.op) {
    case "es": return typeof v === "boolean" ? String(v) === x || (x === "si" && v) || (x === "no" && !v) : t === x;
    case "no_es": return typeof v === "boolean" ? !(String(v) === x || (x === "si" && v) || (x === "no" && !v)) : t !== x;
    case "contiene": return !!x && t.includes(x);
    case "no_contiene": return !x || !t.includes(x);
    case "mayor": { const a = num(v), b = num(c.valor); return a !== null && b !== null && a >= b; }
    case "menor": { const a = num(v), b = num(c.valor); return a !== null && b !== null && a <= b; }
    case "vacio": return v === null || v === undefined || t === "";
    case "lleno": return !(v === null || v === undefined || t === "");
    default: return false;
  }
}

/** Texto con variables: {resumen} {nota} {resultado} {siguientes} {objeciones} {puntuacion} {tipo} {fecha} {equipo} {con} {enlace} {metrica:id}. */
function rellenar(t: string, g: G, extra: Record<string, string>) {
  const r = g.resumen ?? {}, a = g.analisis ?? {};
  const vars: Record<string, string> = {
    resumen: r.resumen ?? "", nota: r.nota ?? "", resultado: r.resultado ?? "", siguientes: (r.siguientes ?? []).map((x: string) => "• " + x).join("\n"),
    objeciones: (r.objeciones ?? []).map((x: string) => "• " + x).join("\n"), puntuacion: a.max ? `${Math.round(a.total)}/${a.max}` : "",
    fecha: g.inicio ? new Date(g.inicio).toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "medium", timeStyle: "short" }) : "",
    enlace: `${APP}/llamadas/grabacion/${g.id}`, titulo: g.titulo ?? "", ...extra,
  };
  return t.replace(/\{([a-z_]+(?::[a-z0-9_]+)?)\}/gi, (m, k) => {
    if (k.startsWith("metrica:")) { const v = (a.metricas ?? {})[k.slice(8)]; return v === null || v === undefined ? "" : String(v); }
    return k in vars ? vars[k] : m;
  });
}

async function nota(db: SupabaseClient, eid: string, pid: string | null, texto: string) {
  if (!pid) throw new Error("La llamada no está unida a ninguna persona del CRM");
  const { error } = await db.from("mkt_mensajes").insert({ mid: "nota:" + crypto.randomUUID(), empresa_id: eid, canal: "NOTA", contacto: pid, persona_id: pid,
    at: new Date().toISOString(), nos: true, texto: texto.slice(0, 4000), origen: "llamada" });
  if (error) throw new Error(error.message);
}
async function slack(db: SupabaseClient, eid: string, texto: string, webhook?: string) {
  let url = webhook && /^https:\/\/hooks\.slack\.com\//.test(webhook) ? webhook : "";
  if (!url) { const { data: c } = await db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "slack").maybeSingle(); url = c?.secreto ?? ""; }
  if (!url) throw new Error("Slack no está conectado (Configuración › Conexiones)");
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: texto }) });
  if (!r.ok) throw new Error("Slack respondió " + r.status);
}

/** Lanza las automatizaciones que tocan a una llamada ya analizada. forzar = repetir también las que ya se hicieron. */
export async function automatizar(db: SupabaseClient, g: G, ctx: { tipoClave: string | null; tipoNombre: string | null; equipo: string; con: string }, forzar = false): Promise<Hecho[]> {
  const { data: reglas } = await db.from("mkt_llamada_automatizaciones").select("*").eq("empresa_id", g.empresa_id).eq("activo", true).order("orden");
  if (!reglas?.length) return [];
  const previas: Hecho[] = Array.isArray(g.automatizaciones) ? g.automatizaciones : [];
  const hechas = new Set(previas.filter((h) => h.cumple && h.ok).map((h) => h.id));
  const lista = (reglas as Regla[]).filter((r) => (forzar || !hechas.has(r.id)) && (!r.tipos?.length || (ctx.tipoClave && r.tipos.includes(ctx.tipoClave))));
  if (!lista.length) return previas;
  const texto = ((g.transcripcion ?? []) as { s: number; q: string; t: string }[]).map((l) => `${l.q}: ${l.t}`).join("\n").slice(0, 120000);
  // Preguntas a la IA de todas las reglas a la vez («¿ha cerrado la venta?»…).
  const preguntas: { r: string; i: number; q: string }[] = [];
  for (const r of lista) (r.cuando ?? []).forEach((c, i) => { if (c.campo === "ia" && c.valor?.trim()) preguntas.push({ r: r.id, i, q: c.valor.trim() }); });
  const resp: Record<string, Record<string, boolean>> = {};
  if (preguntas.length && texto) {
    try {
      const o = await ia(db, g.empresa_id, "Respondes preguntas de sí o no sobre una llamada grabada de FitManPower, solo con lo que se dice en ella. Si no se puede saber, responde false.",
        [{ rol: "user", t: `Resumen: ${g.resumen?.resumen ?? ""}\nResultado: ${g.resumen?.resultado ?? ""}\n\nTranscripción:\n${texto}\n\nPreguntas:\n${preguntas.map((p, k) => `${k}: ${p.q}`).join("\n")}\n\nDevuelve {"r": [true|false, …]} en el mismo orden.` }],
        { json: true, max: 400, esfuerzo: "low" });
      const arr = jsonIA<{ r?: unknown[] }>(o.texto).r ?? [];
      preguntas.forEach((p, k) => { (resp[p.r] ??= {})[p.i] = arr[k] === true || arr[k] === "true"; });
    } catch (e) { console.error("auto ia", e); }
  }
  const extra = { tipo: ctx.tipoNombre ?? "", equipo: ctx.equipo, con: ctx.con };
  const out: Hecho[] = previas.filter((h) => !lista.some((r) => r.id === h.id));
  for (const r of lista) {
    const ok = (r.cuando ?? []).every((c, i) => cumple(c, valorDe(g, c.campo, ctx.tipoClave), resp[r.id] ?? {}, i));
    const h: Hecho = { id: r.id, nombre: r.nombre, at: new Date().toISOString(), ok: true, cumple: ok, acciones: [] };
    if (ok) for (const a of r.hacer ?? []) {
      try { h.acciones.push({ tipo: a.tipo, ok: true, detalle: await hacer(db, g, a, extra, texto) }); }
      catch (e) { h.ok = false; h.acciones.push({ tipo: a.tipo, ok: false, detalle: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    out.push(h);
  }
  await db.from("mkt_grabaciones").update({ automatizaciones: out }).eq("id", g.id);
  return out;
}

async function hacer(db: SupabaseClient, g: G, a: Accion, extra: Record<string, string>, texto: string): Promise<string> {
  const eid = g.empresa_id;
  switch (a.tipo) {
    case "estado_llamada": {
      if (!g.cita_id) throw new Error("No viene de una llamada del calendario");
      if (!a.valor || !ESTADOS_CITA.includes(a.valor)) throw new Error("Estado no válido");
      const { data: c } = await db.from("mkt_citas").select("historial").eq("id", g.cita_id).maybeSingle();
      const historial = Array.isArray(c?.historial) ? c!.historial : [];
      const { error } = await db.from("mkt_citas").update({ estado: a.valor, updated_at: new Date().toISOString(),
        historial: [...historial, { t: new Date().toISOString(), tipo: "estado", por: "automatizacion", estado: a.valor }] }).eq("id", g.cita_id);
      if (error) throw new Error(error.message);
      return "Llamada → " + a.valor;
    }
    case "nota_crm": {
      await nota(db, eid, g.persona_id, rellenar(a.texto || "📞 {tipo} ({fecha}) · {resultado}\n{nota}\n{enlace}", g, extra));
      return "Nota en el CRM";
    }
    case "informe_crm": {
      if (!texto) throw new Error("Sin transcripción");
      const o = await ia(db, eid, "Escribes informes breves y útiles sobre llamadas de FitManPower (coaching de salud y pérdida de peso), en español de España, sin relleno. Usa solo lo que se dice en la llamada.",
        [{ rol: "user", t: `Instrucciones del informe: ${a.texto || "Resumen de la llamada, situación de la persona, objeciones y siguientes pasos."}\n\nDatos: ${extra.tipo} · ${extra.con} · ${extra.equipo}\n\nTranscripción:\n${texto}` }],
        { max: 3000, esfuerzo: "medium" });
      const inf = o.texto.trim();
      await nota(db, eid, g.persona_id, `📄 ${a.titulo || "Informe de la llamada"} (${rellenar("{fecha}", g, extra)})\n\n${inf}\n\n${APP}/llamadas/grabacion/${g.id}`);
      const informes = { ...(g.resumen?.informes ?? {}), [a.titulo || "Informe"]: inf };
      await db.from("mkt_grabaciones").update({ resumen: { ...(g.resumen ?? {}), informes } }).eq("id", g.id);
      g.resumen = { ...(g.resumen ?? {}), informes };
      return "Informe en el CRM";
    }
    case "campo_crm": {
      if (!g.persona_id) throw new Error("La llamada no está unida a ninguna persona del CRM");
      const v = rellenar(a.valor ?? "", g, extra).trim();
      const { data: p } = await db.from("mkt_personas").select("etiquetas,notas").eq("id", g.persona_id).maybeSingle();
      let cambio: Record<string, unknown>;
      if (a.campo === "importe") { const n = num(v); if (n === null) throw new Error("El importe no es un número: " + v); cambio = { importe: n, venta_at: new Date().toISOString() }; }
      else if (a.campo === "etiqueta") cambio = { etiquetas: [...new Set([...(p?.etiquetas ?? []), v])].filter(Boolean) };
      else if (a.campo === "notas") cambio = { notas: [p?.notas, v].filter(Boolean).join("\n\n").slice(0, 8000) };
      else if (a.campo === "seguimiento") cambio = { seguimiento_at: new Date(Date.now() + (Number(a.dias) || 2) * 864e5).toISOString(), seguimiento_nota: v || g.resumen?.siguientes?.[0] || "Follow up" };
      else if (a.campo === "coach" || a.campo === "closer") cambio = { [a.campo]: v || extra.equipo };
      else throw new Error("Campo no válido");
      const { error } = await db.from("mkt_personas").update({ ...cambio, updated_at: new Date().toISOString() }).eq("id", g.persona_id);
      if (error) throw new Error(error.message);
      return `CRM: ${a.campo} = ${Object.values(cambio)[0]}`;
    }
    case "alta_cliente": {
      if (!g.persona_id) throw new Error("La llamada no está unida a ninguna persona del CRM");
      const { data: p } = await db.from("mkt_personas").select("nombre,email,telefono,cliente_id").eq("id", g.persona_id).maybeSingle();
      if (!p) throw new Error("Persona no encontrada");
      if (p.cliente_id) return "Ya era clienta";
      if (p.email) {
        const { data: ya } = await db.from("mkt_cl_clientes").select("id").eq("empresa_id", eid).ilike("email", p.email).maybeSingle();
        if (ya) { await db.from("mkt_personas").update({ cliente_id: ya.id }).eq("id", g.persona_id); return "Ya era clienta (unida)"; }
      }
      const cuota = a.valor ? num(rellenar(a.valor, g, extra)) : null;
      const { data: cl, error } = await db.from("mkt_cl_clientes").insert({ empresa_id: eid, nombre: p.nombre || p.email || "Clienta nueva", email: p.email, telefono: p.telefono,
        estado: "activo", alta: new Date().toISOString().slice(0, 10), ...(cuota !== null ? { cuota } : {}), notas: rellenar("Alta automática tras la llamada del {fecha}. {resultado}", g, extra) }).select("id").single();
      if (error) throw new Error(error.message);
      await db.from("mkt_personas").update({ cliente_id: cl.id }).eq("id", g.persona_id);
      return "Alta en el Planificador";
    }
    case "slack": {
      await slack(db, eid, rellenar(a.texto || "📞 {tipo} · {con} · {equipo}\n{resultado}\n{enlace}", g, extra), a.url);
      return "Aviso en Slack";
    }
    case "webhook": {
      if (!a.url || !/^https:\/\//.test(a.url)) throw new Error("Falta la dirección (https://…)");
      const r = await fetch(a.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        id: g.id, enlace: `${APP}/llamadas/grabacion/${g.id}`, tipo: extra.tipo, equipo: extra.equipo, con: extra.con, inicio: g.inicio, fin: g.fin, duracion_s: g.duracion_s,
        persona_id: g.persona_id, cliente_id: g.cliente_id, cita_id: g.cita_id, resumen: g.resumen, analisis: g.analisis }) });
      if (!r.ok) throw new Error("El webhook respondió " + r.status);
      return "Webhook enviado";
    }
    default: throw new Error("Acción desconocida: " + a.tipo);
  }
}
