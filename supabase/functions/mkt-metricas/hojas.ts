// Lectura de los Google Sheets del negocio → valores por métrica y mes (sin dependencias: se prueba fuera de Deno).
// Cada Sheet tiene una sola función: CEO (resumen por área y objetivos), Finanzas › GLOBAL (dinero, fuente oficial),
// Setter KPI + Setter KPI IA (setting día a día) y 📞 Llamadas (closing llamada a llamada). Nunca se escribe en ellos.

export type Fila = { panel: string; fuente: string; metrica: string; anio: number; mes: number; dim: string; valor: number | null };
type Celda = string | number | boolean | null | undefined;

/** «Facturación total» → «facturacion_total». */
export const slug = (s: string) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/%/g, " pct ").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);

/** Número de una celda: 1234.5, «1.234,56 €», «45,2%», «6,45». Vacío, #N/A, #DIV/0!… → null. */
export function numero(c: Celda): number | null {
  if (c == null || c === "" || typeof c === "boolean") return null;
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  let s = String(c).trim();
  if (!s || s.startsWith("#")) return null;
  const pct = s.endsWith("%");
  s = s.replace(/[€%\s]/g, "");
  if (/^-?[\d.]+,\d+$/.test(s) || /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  const v = Number(s);
  if (!Number.isFinite(v)) return null;
  return pct ? v / 100 : v;
}

/** Fecha de una celda: número de serie de Sheets, «19/12/2026 23:11:00», «1/1/25» o «2026-12-19». */
export function fecha(c: Celda): { anio: number; mes: number } | null {
  if (c == null || c === "") return null;
  if (typeof c === "number") {
    if (c < 20000 || c > 80000) return null;
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(c) * 86400e3);
    return { anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1 };
  }
  const s = String(c).trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) { let a = Number(m[3]); if (a < 100) a += 2000; const mes = Number(m[2]); return mes >= 1 && mes <= 12 ? { anio: a, mes } : null; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return { anio: Number(m[1]), mes: Number(m[2]) };
  return null;
}

const MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
const mesDe = (c: Celda) => {
  const s = String(c ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
  const i = MESES.indexOf(s === "OCTUBE" ? "OCTUBRE" : s); // el Sheet CEO escribe «OCTUBE»
  return i < 0 ? 0 : i + 1;
};
/** Columnas de cada mes a partir de una fila de cabecera con los nombres de los meses. */
function columnasMes(fila: Celda[]): Map<number, number> {
  const m = new Map<number, number>();
  fila.forEach((c, i) => { const n = mesDe(c); if (n && !m.has(n)) m.set(n, i); });
  return m;
}
const anioDe = (filas: Celda[][]) => {
  for (const f of filas.slice(0, 4)) for (const c of f) { const n = numero(c); if (n && n > 2000 && n < 2100) return n; }
  return new Date().getFullYear();
};

// ───────────── Cuadro de mandos › CEO ─────────────
/** Áreas del Sheet CEO y el panel de la app en que se ven. De Finanzas solo se leen los objetivos: sus cifras salen del Sheet de Finanzas. */
const AREAS_CEO: Record<string, string> = { FINANZAS: "finanzas", CRECIMIENTO: "servicio", SERVICIO: "servicio", VENTAS: "ceo", MARKETING: "marketing", INSTAGRAM: "marketing", WEBINAR: "marketing" };

export function leerCeo(filas: Celda[][]): Fila[] {
  const anio = anioDe(filas);
  const cab = filas.find((f) => f.some((c) => mesDe(c) === 1));
  if (!cab) throw new Error("Pestaña CEO: no encuentro la fila con los meses");
  const cols = columnasMes(cab);
  const iAnual = cab.findIndex((c) => /OBJETIVO ANUAL/i.test(String(c ?? "")));
  const iMensual = cab.findIndex((c) => /OBJETIVO MENSUAL/i.test(String(c ?? "")));
  const out: Fila[] = [];
  let area = "";
  for (const f of filas) {
    if (f[0] && String(f[0]).trim()) area = String(f[0]).trim().toUpperCase();
    const et = String(f[1] ?? "").trim();
    if (!et || f === cab || !(area in AREAS_CEO)) continue;
    const metrica = "ceo_" + slug(area) + "_" + slug(et.split("\n")[0]);
    const panel = AREAS_CEO[area];
    if (area !== "FINANZAS") for (const [mes, i] of cols) { const v = numero(f[i]); if (v != null) out.push({ panel, fuente: "hoja_ceo", metrica, anio, mes, dim: "", valor: v }); }
    if (iAnual >= 0) { const v = numero(f[iAnual]); if (v != null) out.push({ panel, fuente: "hoja_ceo", metrica, anio, mes: 0, dim: "obj_anual", valor: v }); }
    if (iMensual >= 0) { const v = numero(f[iMensual]); if (v != null) out.push({ panel, fuente: "hoja_ceo", metrica, anio, mes: 0, dim: "obj_mes", valor: v }); }
  }
  return out;
}

// ───────────── Finanzas › GLOBAL ─────────────
/** Bloques de GLOBAL: su título y la clave con la que se guardan. «Recolectado vs contratado» depende del desplegable «Visualizar». */
const BLOQUES_FIN: [RegExp, string][] = [
  [/^BALANCE/i, "bal"], [/^RECOLECTADO VS CONTRATADO/i, "rec"], [/^ALTAS VS RENOVACIONES/i, "altren"], [/^GASTOS$/i, "gas"],
  [/^INVERSI[OÓ]N MARKETING/i, "mkv"], [/^CONFIGURACI[OÓ]N CUENTAS/i, ""],
];
export function leerFinanzas(filas: Celda[][]): Fila[] {
  const anio = anioDe(filas);
  const out: Fila[] = [];
  let bloque = "bal", cols = new Map<number, number>();
  for (const f of filas) {
    const a = String(f[0] ?? "").trim();
    const b = BLOQUES_FIN.find(([r]) => r.test(a));
    if (b && !f.slice(1).some((c) => numero(c) != null)) { bloque = b[1]; continue; }
    if (f.some((c) => mesDe(c) === 1)) { cols = columnasMes(f); continue; }
    if (!bloque || !a || !cols.size || /^VISUALIZAR|^NOTA/i.test(a)) continue;
    const metrica = `fin_${bloque}_${slug(a.split("\n").join(" "))}`;
    for (const [mes, i] of cols) { const v = numero(f[i]); if (v != null) out.push({ panel: "finanzas", fuente: "hoja_finanzas", metrica, anio, mes, dim: "", valor: v }); }
  }
  return out;
}

// ───────────── Acumulador por métrica, mes y desglose ─────────────
class Suma {
  m = new Map<string, Fila>();
  add(panel: string, fuente: string, metrica: string, anio: number, mes: number, dims: string[], v: number) {
    if (!v) return;
    for (const dim of ["", ...dims]) {
      const k = `${metrica}|${anio}|${mes}|${dim}`;
      const x = this.m.get(k);
      if (x) x.valor = (x.valor ?? 0) + v; else this.m.set(k, { panel, fuente, metrica, anio, mes, dim, valor: v });
    }
  }
  filas() { return [...this.m.values()]; }
}
const persona = (s: Celda) => String(s ?? "").replace(/\s+/g, " ").trim();
const indices = (cab: Celda[]) => {
  const n = cab.map((c) => slug(String(c ?? "").split("\n")[0]));
  return (...nombres: string[]) => { for (const x of nombres) { const i = n.indexOf(x); if (i >= 0) return i; } return -1; };
};

// ───────────── Setter KPI y Setter KPI IA (una fila por setter, día y sistema de captación) ─────────────
export function leerSetter(hojas: Celda[][][]): Fila[] {
  const s = new Suma();
  for (const filas of hojas) {
    if (!filas.length) continue;
    const ix = indices(filas[0]);
    const iS = ix("setter"), iF = ix("fecha"), iSis = ix("sistema_captacion"), iMes = ix("mes"), iAno = ix("ano");
    const campos: [string, number][] = [
      ["set_contactos", ix("contactos")], ["set_respuestas", ix("1o_respuesta", "1_respuesta", "1a_respuesta")],
      ["set_propuestas", ix("llamadas_propuestas")], ["set_enlaces", ix("enlaces_enviados")], ["set_agendadas", ix("llamadas_agendadas")],
    ];
    for (const f of filas.slice(1)) {
      const quien = persona(f[iS]);
      let d = fecha(f[iF]);
      if (!d && numero(f[iMes]) && numero(f[iAno])) d = { anio: numero(f[iAno])!, mes: numero(f[iMes])! };
      if (!quien || !d) continue;
      const sis = persona(f[iSis]).toUpperCase();
      const dims = [`setter:${quien}`, ...(sis ? [`sistema:${sis}`] : [])];
      for (const [k, i] of campos) if (i >= 0) s.add("setting", "hoja_setter", k, d.anio, d.mes, dims, numero(f[i]) ?? 0);
    }
  }
  return s.filas();
}

// ───────────── 📞 Llamadas (una fila por llamada) ─────────────
const ESTADOS: Record<string, string> = {
  "cancelada": "clo_canceladas", "no asiste": "clo_no_show", "no cualifica (prellamada)": "clo_no_cualifica_pre",
  "realizada": "clo_realizadas", "realizada y no cualifica": "clo_realizadas_nc", "pendiente": "clo_pendientes",
  "pendiente de reagendar": "clo_reagendar", "reagendada": "clo_reagendar", "fup post": "clo_fup", "no responde": "clo_no_responde",
};
const si = (c: Celda) => c === true || /^(s[ií]|true|yes|1)$/i.test(String(c ?? "").trim());

export function leerLlamadas(filas: Celda[][]): Fila[] {
  if (!filas.length) return [];
  const ix = indices(filas[0]);
  const iF = ix("fecha_llamada"), iFa = ix("fecha_agenda"), iEst = ix("estado"), iSet = ix("setter"), iClo = ix("closer"), iSis = ix("sistema_captacion");
  const iCer = ix("cerrada"), iRec = ix("recolectado"), iCon = ix("contratado"), iCs = ix("comision_setter"), iCc = ix("comision_closer");
  const iMes = ix("mes"), iAno = ix("ano");
  if (iEst < 0 || iF < 0) throw new Error("Pestaña Llamadas: faltan las columnas «Estado» o «Fecha llamada»");
  const s = new Suma();
  for (const f of filas.slice(1)) {
    const est = String(f[iEst] ?? "").trim().toLowerCase();
    if (!est) continue;
    let d = fecha(f[iF]) ?? fecha(f[iFa]);
    if (!d && numero(f[iMes]) && numero(f[iAno])) d = { anio: numero(f[iAno])!, mes: numero(f[iMes])! };
    if (!d) continue;
    const dims: string[] = [];
    if (persona(f[iClo])) dims.push(`closer:${persona(f[iClo])}`);
    if (persona(f[iSet])) dims.push(`setter:${persona(f[iSet])}`);
    if (persona(f[iSis])) dims.push(`sistema:${persona(f[iSis]).toUpperCase()}`);
    const add = (k: string, v: number) => s.add("closing", "hoja_llamadas", k, d!.anio, d!.mes, dims, v);
    add("clo_agendadas", 1);
    add(ESTADOS[est] ?? "clo_otro", 1);
    const cerrada = si(f[iCer]);
    if (cerrada) add("clo_cerradas", 1);
    add("clo_recolectado", numero(f[iRec]) ?? 0);
    add("clo_contratado", numero(f[iCon]) ?? 0);
    if (iCs >= 0) add("clo_comision_setter", numero(f[iCs]) ?? 0);
    if (iCc >= 0) add("clo_comision_closer", numero(f[iCc]) ?? 0);
  }
  return s.filas();
}

// ───────────── Finanzas › Ingresos (un pago por fila) → espejo en mkt_fin_pagos ─────────────
export type PagoHoja = {
  clave: string; fila: number; id_hoja: string | null; cliente: string; alias: string; notion: string | null; nombre: string | null; fecha: string | null;
  recibido: boolean; notas: string | null; primer_pago: string | null; duracion: number | null; recaudado: number | null; contratado: number | null;
  metodo: string | null; tipo: string | null; examen_iva: string | null; sin_iva: string | null; factura: string | null;
  setter: string | null; closer: string | null; coach: string | null; empresa: string | null;
};
/** Nombre de cliente sin enlaces, tildes, signos ni mayúsculas: dos pagos con el mismo alias son de la misma persona. */
export const aliasCliente = (s: string) => s.replace(/\(?https?:\/\/[^\s)]*\)?/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim();
const diaIso = (c: Celda): string | null => {
  if (typeof c === "number") return c > 20000 && c < 80000 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(c) * 86400e3).toISOString().slice(0, 10) : null;
  const s = String(c ?? "").trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3]) < 100 ? Number(m[3]) + 2000 : Number(m[3])];
    const f = new Date(Date.UTC(a, mes - 1, d));
    return f.getUTCMonth() === mes - 1 && f.getUTCDate() === d ? f.toISOString().slice(0, 10) : null;
  }
  m = s.match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : null;
};

/** Cada fila con cliente o importe, tal como está en el Sheet. `clave` identifica el pago aunque se muevan las filas. */
export function leerIngresos(filas: Celda[][]): PagoHoja[] {
  if (!filas.length) throw new Error("Pestaña Ingresos vacía");
  const ix = indices(filas[0]);
  const col = {
    id: ix("id"), cliente: ix("cliente"), nombre: ix("nombre"), fecha: ix("fecha"), recibido: ix("recibido"), notas: ix("notas"), primer: ix("primer_pago"),
    duracion: ix("duracion"), recaudado: ix("recaudado"), contratado: ix("contratado"), metodo: ix("metodo_pago"), tipo: ix("tipo"), examen: ix("examen_iva"),
    siniva: ix("sin_iva"), factura: ix("factura"), setter: ix("setter"), closer: ix("closer"), coach: ix("coach"), empresa: ix("empresa"),
  };
  if (col.cliente < 0 || col.fecha < 0 || col.recaudado < 0 || col.recibido < 0) throw new Error("Pestaña Ingresos: faltan las columnas «Cliente», «Fecha», «Recibido?» o «Recaudado»");
  const vistas = new Map<string, number>();
  const out: PagoHoja[] = [];
  filas.forEach((f, i) => {
    if (!i) return;
    const txt = (j: number) => (j < 0 ? null : String(f[j] ?? "").trim() || null);
    const num = (j: number) => (j < 0 ? null : numero(f[j]));
    const bruto = txt(col.cliente) ?? "";
    const recaudado = num(col.recaudado), contratado = num(col.contratado);
    if (!bruto && recaudado == null) return;
    const enlace = bruto.match(/https?:\/\/[^\s)]+/)?.[0] ?? null;
    const cliente = bruto.replace(/\(?https?:\/\/[^\s)]*\)?/g, " ").replace(/\s+/g, " ").trim() || (enlace ? "Sin nombre (enlace de Notion)" : "Sin nombre");
    const alias = aliasCliente(bruto) || (enlace ? "enlace " + aliasCliente(enlace.replace(/^https?:\/\//, "").replace(/\?.*$/, "")) : "sin nombre");
    const fecha = diaIso(f[col.fecha]);
    const base = txt(col.id) ?? `sin-id|${alias}|${fecha ?? ""}|${recaudado ?? ""}|${slug(txt(col.nombre) ?? "")}`;
    const n = (vistas.get(base) ?? 0) + 1;
    vistas.set(base, n);
    out.push({
      clave: n > 1 ? `${base}#${n}` : base, fila: i + 1, id_hoja: txt(col.id), cliente, alias, notion: enlace, nombre: txt(col.nombre), fecha,
      recibido: si(f[col.recibido]), notas: txt(col.notas), primer_pago: txt(col.primer), duracion: num(col.duracion), recaudado, contratado,
      metodo: txt(col.metodo), tipo: txt(col.tipo), examen_iva: txt(col.examen), sin_iva: txt(col.siniva), factura: txt(col.factura),
      setter: txt(col.setter), closer: txt(col.closer), coach: txt(col.coach), empresa: txt(col.empresa),
    });
  });
  return out;
}

// ───────────── Escribir en Ingresos: añade filas debajo de la última con datos, sin tocar ninguna de las que hay ─────────────
/** Petición «appendCells» de Sheets. Cada pago trae sus valores con el nombre de la columna («recaudado», «metodo_pago»…). */
export function peticionIngresos(cabecera: Celda[], pagos: Record<string, unknown>[], hoja: number) {
  const cols = cabecera.map((c) => slug(String(c ?? "").split("\n")[0]));
  for (const c of ["id", "cliente", "fecha", "recibido", "recaudado"]) if (!cols.includes(c)) throw new Error(`Pestaña Ingresos: falta la columna «${c}», no se escribe nada`);
  const celda = (col: string, v: unknown) => {
    if (v == null || v === "") return {};
    if (col === "fecha") return { userEnteredValue: { numberValue: Math.round(Date.parse(String(v).slice(0, 10) + "T00:00:00Z") / 86400000) + 25569 }, userEnteredFormat: { numberFormat: { type: "DATE", pattern: "d/m/yyyy" } } };
    return { userEnteredValue: typeof v === "number" ? { numberValue: v } : typeof v === "boolean" ? { boolValue: v } : { stringValue: String(v) } };
  };
  return { requests: [{ appendCells: { sheetId: hoja, rows: pagos.map((p) => ({ values: cols.map((c) => celda(c, p[c])) })), fields: "userEnteredValue,userEnteredFormat.numberFormat" } }] };
}
