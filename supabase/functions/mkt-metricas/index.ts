// Apartado Métricas: lee los Google Sheets del negocio (solo lectura) y guarda los valores por métrica y mes en mkt_metricas_mes.
//   POST ?accion=sync[&empresa=<uuid>]   (cron cada hora o botón «Actualizar», cabecera x-sync-key)
// Fuente oficial de cada cosa (una sola por métrica):
//   · Cuadro de mandos › CEO          → crecimiento, servicio, resumen de ventas y marketing por mes, y objetivos
//   · Finanzas (oficial) › GLOBAL     → facturación, gastos, beneficio, recolectado vs contratado, CAC
//   · Finanzas (oficial) › Ingresos   → registro de pagos (espejo en mkt_fin_pagos, apartado Finanzas). Es la única pestaña en la que se escribe:
//     una fila nueva por cada pago cobrado en la app que aún no esté (POST ?accion=apuntar cada 5 min si hay alguno, y tras cada lectura)
//   · Marketing y ventas › Setter KPI y Setter KPI IA → setting por setter y sistema de captación
//   · Marketing y ventas › 📞 Llamadas → closing por closer, setter y sistema (no se importa nada al CRM)
// Acceso: credencial «sheets» (Google, permiso spreadsheets; con spreadsheets.readonly solo lee) que se conecta en Configuración › Conexiones.
import { createClient } from "npm:@supabase/supabase-js@2";
import { leerCeo, leerFinanzas, leerIngresos, peticionIngresos, leerLlamadas, leerSetter, type Fila } from "./hojas.ts";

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
