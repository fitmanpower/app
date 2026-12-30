// Apartado Métricas: lee los Google Sheets del negocio (solo lectura) y guarda los valores por métrica y mes en mkt_metricas_mes.
//   POST ?accion=sync[&empresa=<uuid>]   (cron cada hora o botón «Actualizar», cabecera x-sync-key)
// Fuente oficial de cada cosa (una sola por métrica):
//   · Cuadro de mandos › CEO          → crecimiento, servicio, resumen de ventas y marketing por mes, y objetivos
//   · Finanzas (oficial) › GLOBAL     → facturación, gastos, beneficio, recolectado vs contratado, CAC
//   · Finanzas (oficial) › Ingresos   → registro de pagos (espejo en mkt_fin_pagos, apartado Finanzas). Es la única pestaña en la que se escribe:
//     una fila nueva por cada pago cobrado en la app que aún no esté (POST ?accion=apuntar cada 5 min si hay alguno, y tras cada lectura)
//   · Marketing y ventas › Setter KPI y Setter KPI IA → setting por setter y sistema de captación
//   · Entrenos de la app, app anterior (clients y tracking) y grupos de Soporte, solo lectura → OKR del servicio por coach (okr.ts)
//   · Marketing y ventas › 📞 Llamadas → closing por closer, setter y sistema (no se importa nada al CRM)
// Acceso: credencial «sheets» (Google, permiso spreadsheets; con spreadsheets.readonly solo lee) que se conecta en Configuración › Conexiones.
import { createClient } from "npm:@supabase/supabase-js@2";
import { leerCeo, leerFinanzas, leerIngresos, peticionIngresos, leerLlamadas, leerSetter, type Fila } from "./hojas.ts";
import { DESDE_ENTRENOS, dia, DESDE_PESOS, enlazar, iso, mezclar, noEntrenan, nombreCoach, okrPeso, okrSemana, okrTresMeses, pasarALaApp, pesosDeLaApp, ultimaSemana, ultimoMesCerrado, videosSoporte, type Clienta, type Ficha, type Grupo, type Medida, type Mensaje, type Semana, type Tarea } from "./okr.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });

/** Libros de FitManPower (se pueden cambiar en mkt_conexiones.cfg.libros de la conexión «sheets»). */
export const LIBROS_FMP = {
  ceo: "1X5BdV6V7XdGbJXBEY3Hh51n1-UIEcOzfjseKB_ZcQR0",       // CUADRO DE MANDOS FITMANPOWER
  finanzas: "11aIVCmq-SYWeAN4YGfLB9QY3DqXH8ERiLSNgneRvqhI",  // FINANZAS FITMANPOWER (OFICIAL)
  ventas: "15uDoW6IdBB2nb8GmxsJawlLh5AcRYqXdCtFG4RnnDYs",    // FITMANPOWER DASHBOARD - MARKETING Y VENTAS
};
type Libros = typeof LIBROS_FMP;

async function cred(eid: string, h: string) {
  const { data } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", h).maybeSingle();
  return data as { secreto: string; datos: Record<string, any> } | null;
}
async function token(eid: string) {
  const c = await cred(eid, "sheets"), app = await cred(eid, "google_app");
  if (!c || !app) throw new Error("Google Sheets no está conectado (Configuración › Conexiones)");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: app.datos.client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`Google: ${j.error_description ?? j.error ?? r.status}. Vuelve a conectar Google Sheets.`);
  return { t: j.access_token as string, escribir: String(j.scope ?? "").split(" ").includes("https://www.googleapis.com/auth/spreadsheets") };
}
/** Varias pestañas de un libro de una vez, con los números sin formato (0,5 = 50 %; fechas como número de serie). */
async function rangos(t: string, libro: string, rs: string[]) {
  const u = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${libro}/values:batchGet`);
  for (const r of rs) u.searchParams.append("ranges", r);
  u.searchParams.set("valueRenderOption", "UNFORMATTED_VALUE");
  u.searchParams.set("dateTimeRenderOption", "SERIAL_NUMBER");
  const r = await fetch(u, { headers: { authorization: `Bearer ${t}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(`Sheets ${r.status}: ${j.error?.message ?? "no se pudo leer"}`);
  return (j.valueRanges ?? []).map((v: any) => (v.values ?? []) as any[][]);
}

/** Sustituye las filas de una fuente (de los años indicados o de todos) por las nuevas. */
async function guardar(eid: string, fuente: string, filas: Fila[], anios: number[] | null) {
  let q = db.from("mkt_metricas_mes").delete().eq("empresa_id", eid).eq("fuente", fuente);
  if (anios) q = q.in("anio", anios);
  const { error: e1 } = await q;
  if (e1) throw new Error(e1.message);
  const ahora = new Date().toISOString();
  for (let i = 0; i < filas.length; i += 1000) {
    const { error } = await db.from("mkt_metricas_mes").upsert(filas.slice(i, i + 1000).map((f) => ({ ...f, empresa_id: eid, actualizado: ahora })));
    if (error) throw new Error(error.message);
  }
}

/** Todas las filas de una consulta, de 1.000 en 1.000. */
async function todas<T>(pag: (a: number, b: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await pag(i, i + 999);
    if (error) throw new Error(error.message);
    const xs = (data ?? []) as T[];
    out.push(...xs);
    if (xs.length < 1000) return out;
  }
}
const SEIS_HORAS = 6 * 3600e3;
/** OKR del servicio, por coach. Cada lunes queda rellena la semana anterior y, a principio de mes, los kilos del mes anterior.
 *  Hasta el lunes siguiente (o el día 7) se repasan por si un coach apunta algo tarde; después ya no cambian. */
async function okrServicio(eid: string) {
  // Las tablas de la app anterior son de la organización que tiene enlazada la empresa.
  const { data: emp } = await db.from("mkt_empresas").select("org_clientes").eq("id", eid).maybeSingle();
  const org = emp?.org_clientes;
  if (!org) return 0;
  const hoy = new Date().toISOString().slice(0, 10), sem = ultimaSemana(hoy), mes = ultimoMesCerrado(hoy);
  const hechas = await todas<{ dim: string; anio: number; mes: number; actualizado: string }>((a, b) => db.from("mkt_metricas_mes").select("dim,anio,mes,actualizado")
    .eq("empresa_id", eid).eq("fuente", "okr").order("metrica").order("anio").order("mes").order("dim").range(a, b));
  const cuando = new Map<string, number>();
  for (const h of hechas) cuando.set(h.dim.startsWith("sem:") ? h.dim.slice(4, 14) : `${h.anio}-${String(h.mes).padStart(2, "0")}`, Date.parse(h.actualizado));
  const toca = (k: string, viva: boolean) => !cuando.has(k) || (viva && Date.now() - cuando.get(k)! > SEIS_HORAS);
  const semanas: string[] = [], meses: string[] = [];
  for (let n = Math.max(dia(DESDE_ENTRENOS), dia(sem) - 7 * 12); n <= dia(sem); n += 7) if (toca(iso(n), iso(n) === sem)) semanas.push(iso(n));
  for (let i = 0, m = mes; i < 6; i++, m = iso(dia(m + "-01") - 1).slice(0, 7)) if (toca(m, m === mes && Number(hoy.slice(8)) <= 7)) meses.push(m);
  if (!semanas.length && !meses.length) return 0;

  const [clientas0, tr, pr, fichas0, r0, r1, tareas, equipo, medidas] = await Promise.all([
    todas<Clienta>((a, b) => db.from("clients").select("id,coach_id,name,surname,phone,no_gym,status,start_date").eq("organization_id", org).order("id").range(a, b)),
    todas<Semana>((a, b) => db.from("tracking").select("client_id,week_start,train_apuntado,weight,mon_train,tue_train,wed_train,thu_train,fri_train,sat_train,sun_train,mon_video,tue_video,wed_video,thu_video,fri_video,sat_video,sun_video")
      .eq("organization_id", org).gte("week_start", iso(dia(hoy) - 270)).order("id").range(a, b)),
    todas<{ id: string; name: string }>((a, b) => db.from("profiles").select("id,name").order("id").range(a, b)),
    todas<Ficha>((a, b) => db.from("mkt_cl_clientes").select("id,nombre,telefono,extra,coach_id,estado,alta").eq("empresa_id", eid).order("id").range(a, b)),
    todas<{ cliente_id: string; semana0: string | null }>((a, b) => db.from("mkt_cl_renovaciones").select("cliente_id,semana0").eq("empresa_id", eid).order("cliente_id").range(a, b)),
    todas<{ anterior_id: number; semana0: string | null }>((a, b) => db.from("mkt_cl_renovaciones_anterior").select("anterior_id,semana0").eq("empresa_id", eid).order("anterior_id").range(a, b)),
    // Entrenos puestos en la app: con 100 días se cubren todas las semanas que se pueden rellenar.
    todas<Tarea>((a, b) => db.from("mkt_cl_tareas").select("cliente_id,fecha,hecha,app:extra->>fromApp").eq("empresa_id", eid).eq("tipo", "workout")
      .gte("fecha", iso(dia(hoy) - 100)).lt("fecha", iso(dia(sem) + 7)).order("id").range(a, b)),
    todas<{ id: string; nombre: string | null }>((a, b) => db.from("mkt_equipo").select("id,nombre").eq("empresa_id", eid).order("id").range(a, b)),
    todas<Medida>((a, b) => db.from("mkt_cl_medidas").select("cliente_id,fecha,peso").eq("empresa_id", eid).gt("peso", 0).gte("fecha", DESDE_PESOS).gte("fecha", iso(dia(hoy) - 270)).order("id").range(a, b)),
  ]);
  const perfiles = new Map(pr.filter((p) => p.name && !p.name.includes("@")).map((p) => [p.id, nombreCoach(p.name)]));
  const { clientas, fichas, coaches, app } = pasarALaApp({ clientas: clientas0, fichas: fichas0, coaches: perfiles }, tareas, equipo, medidas);
  const pesos = [...tr, ...pesosDeLaApp({ clientas, fichas }, tr, medidas)];
  const base = { clientas, fuera: noEntrenan(clientas, fichas), coaches };
  const poner = async (filas: Fila[], donde: { dim: string; anio: number; mes: number }) => {
    if (!filas.length) return 0;
    const { error: e1 } = await db.from("mkt_metricas_mes").delete().eq("empresa_id", eid).eq("fuente", "okr").eq("anio", donde.anio).eq("mes", donde.mes).like("dim", donde.dim + "%");
    if (e1) throw new Error(e1.message);
    const { error } = await db.from("mkt_metricas_mes").upsert(filas.map((f) => ({ ...f, empresa_id: eid, actualizado: new Date().toISOString() })));
    if (error) throw new Error(error.message);
    return filas.length;
  };
  let n = 0;
  const grupos = semanas.length ? await todas<Grupo>((a, b) => db.from("mkt_wa_grupos").select("jid,nombre").eq("empresa_id", eid).order("jid").range(a, b)) : [];
  for (const s of semanas) {
    // Con un día de margen a cada lado (la hora de España); el día exacto lo mira videosSoporte.
    const ms = await todas<Mensaje>((a, b) => db.from("mkt_mensajes").select("contacto,autor_tel,at,adjunto").eq("empresa_id", eid).eq("nos", false).like("contacto", "%@g.us")
      .gte("at", iso(dia(s) - 1)).lt("at", iso(dia(s) + 8)).order("at").order("mid").range(a, b));
    // Los grupos se guardan desde la tarde del 14 de diciembre: si no hay mensajes de antes del lunes, la semana no está entera y no se mide con Soporte.
    const completa = ms.length > 0 && dia(ms[0].at) < dia(s);
    n += await poner(okrSemana(base, mezclar(tr, app, s), s, completa ? videosSoporte(clientas, fichas, grupos, ms, s) : null), { dim: "sem:" + s, anio: Number(s.slice(0, 4)), mes: Number(s.slice(5, 7)) });
  }
  const deFicha = enlazar(clientas, fichas), s0f = new Map(r0.filter((x) => x.semana0).map((x) => [x.cliente_id, x.semana0!])), semana0 = new Map(r1.filter((x) => x.semana0).map((x) => [x.anterior_id, x.semana0!]));
  for (const [id, f] of deFicha) if (s0f.has(f.id)) semana0.set(id, s0f.get(f.id)!);
  // Quién sigue activa solo se sabe hoy: las que llevan 3 meses se cuentan para el último mes, no para los pasados.
  for (const m of meses) n += await poner([...okrPeso(base, pesos, m), ...(m === mes ? okrTresMeses(base, semana0, m) : [])], { dim: "mes", anio: Number(m.slice(0, 4)), mes: Number(m.slice(5)) });
  return n;
}

const HOJA_INGRESOS = 78986419;
async function leerPagos(eid: string, t: string, libro: string) {
  const [g] = await rangos(t, libro, ["Ingresos!A1:Z20000"]);
  const { data, error } = await db.rpc("mkt_fin_sincronizar", { eid, filas: leerIngresos(g) });
  if (error) throw new Error(error.message);
  return { n: Number(data), cabecera: g[0] };
}
/** Escribe los pagos cobrados en la app que no están en el Sheet. Hay que llamarla justo después de leerlo. */
async function apuntar(eid: string, t: string, libro: string, cabecera: any[]) {
  peticionIngresos(cabecera, [], HOJA_INGRESOS); // si faltan columnas, falla antes de reservar nada
  const { data, error } = await db.rpc("mkt_fin_apuntar_tomar", { p_empresa: eid });
  if (error) throw new Error(error.message);
  const xs = (data ?? []) as { id: string; fila: Record<string, unknown> }[];
  if (!xs.length) return 0;
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${libro}:batchUpdate`, {
    method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: JSON.stringify(peticionIngresos(cabecera, xs.map((x) => x.fila), HOJA_INGRESOS)),
  });
  // Si falla o no se sabe si llegó, quedan «enviando»: la próxima lectura mira si están y, si no, se repiten.
  if (!r.ok) throw new Error(`Sheets ${r.status} al escribir: ${(await r.json().catch(() => null))?.error?.message ?? "no se pudo"}`);
  const h = await db.rpc("mkt_fin_apuntar_hecho", { p_ids: xs.map((x) => x.id) });
  if (h.error) throw new Error(h.error.message);
  await leerPagos(eid, t, libro).catch(() => {}); // para verlos ya en Finanzas; si falla, los trae la siguiente lectura
  return xs.length;
}
async function soloApuntar(eid: string) {
  const { data: cx } = await db.from("mkt_conexiones").select("cfg").eq("empresa_id", eid).eq("herramienta", "sheets").maybeSingle();
  const libro = ((cx?.cfg as any)?.libros?.finanzas ?? LIBROS_FMP.finanzas) as string;
  const { t, escribir } = await token(eid);
  if (!escribir) return { apuntados: 0, aviso: "Google Sheets está conectado solo para leer" };
  const { cabecera } = await leerPagos(eid, t, libro);
  return { apuntados: await apuntar(eid, t, libro, cabecera) };
}

async function sync(eid: string) {
  const { data: cx } = await db.from("mkt_conexiones").select("cfg").eq("empresa_id", eid).eq("herramienta", "sheets").maybeSingle();
  const libros: Libros = { ...LIBROS_FMP, ...((cx?.cfg as any)?.libros ?? {}) };
  const { t, escribir } = await token(eid);
  const res: Record<string, number | string> = {};
  const paso = async (k: string, fn: () => Promise<number>) => {
    try { res[k] = await fn(); } catch (e) { res[k] = "error: " + String((e as Error).message ?? e).slice(0, 200); }
  };
  await paso("ceo", async () => {
    const [ceo] = await rangos(t, libros.ceo, ["CEO!A1:V80"]);
    const f = leerCeo(ceo);
    await guardar(eid, "hoja_ceo", f, [...new Set(f.map((x) => x.anio))]);
    return f.length;
  });
  await paso("finanzas", async () => {
    const [g] = await rangos(t, libros.finanzas, ["GLOBAL!A1:Y90"]);
    const f = leerFinanzas(g);
    await guardar(eid, "hoja_finanzas", f, [...new Set(f.map((x) => x.anio))]);
    return f.length;
  });
  await paso("pagos", async () => {
    const { n, cabecera } = await leerPagos(eid, t, libros.finanzas);
    if (escribir) await paso("apuntados", () => apuntar(eid, t, libros.finanzas, cabecera));
    return n;
  });
  await paso("setting", async () => {
    const hs = await rangos(t, libros.ventas, ["'💬  Setter KPI'!A1:K20000", "'Setter KPI IA'!A1:K20000"]);
    const f = leerSetter(hs);
    await guardar(eid, "hoja_setter", f, null);
    return f.length;
  });
  await paso("closing", async () => {
    const [ll] = await rangos(t, libros.ventas, ["'📞 Llamadas'!A1:AT10000"]);
    const f = leerLlamadas(ll);
    await guardar(eid, "hoja_llamadas", f, null);
    return f.length;
  });
  await paso("okr", () => okrServicio(eid));
  const errores = Object.entries(res).filter(([, v]) => typeof v === "string");
  const detalle = errores.length
    ? `Con fallos: ${errores.map(([k, v]) => `${k} (${String(v).slice(7)})`).join(" · ")}`
    : `Sheets leídos · ${Object.values(res).reduce((s: number, v) => s + Number(v), 0)} valores`;
  await db.from("mkt_conexiones").upsert({ empresa_id: eid, herramienta: "sheets", estado: errores.length === Object.keys(res).length ? "error" : "ok", detalle: detalle.slice(0, 300),
    cfg: { ...((cx?.cfg as object) ?? {}), libros, escribir, leido_at: new Date().toISOString(), resultado: res }, updated_at: new Date().toISOString() });
  return res;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  const accion = url.searchParams.get("accion");
  if (accion !== "sync" && accion !== "apuntar") return json({ error: "Acción no válida" }, 400);
  const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "Sin permiso" }, 401);
  const una = url.searchParams.get("empresa");
  if (accion === "apuntar") {
    if (!una) return json({ error: "Falta la empresa" }, 400);
    try { return json(await soloApuntar(una)); } catch (e) { return json({ error: String((e as Error).message ?? e).slice(0, 300) }, 500); }
  }
  let eids: string[];
  if (una) eids = [una];
  else {
    const { data } = await db.from("mkt_credenciales").select("empresa_id").eq("herramienta", "sheets");
    eids = [...new Set((data ?? []).map((x) => x.empresa_id as string))];
  }
  const out: Record<string, unknown> = {};
  for (const eid of eids) {
    try { out[eid] = await sync(eid); } catch (e) {
      const m = String((e as Error).message ?? e).slice(0, 300);
      out[eid] = { error: m };
      await db.from("mkt_conexiones").upsert({ empresa_id: eid, herramienta: "sheets", estado: "error", detalle: m, updated_at: new Date().toISOString() });
    }
  }
  return json({ ok: true, empresas: out });
});
