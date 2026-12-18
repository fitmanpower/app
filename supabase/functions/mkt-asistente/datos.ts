// Herramientas de datos del asistente: leer, contar y (con el OK de la persona) cambiar filas de las tablas mkt_.
// Todo va con la sesión de quien habla (las reglas RLS de la base de datos se aplican) y además:
// solo su empresa, solo las tablas de sus apartados, nunca credenciales ni columnas secretas.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { DESCRIPCION, OCULTAS, puedeVerTabla } from "./tablas.ts";
import type { Herramienta } from "./modelo.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
export type Quien = { uid: string; empresa: string; rol: string; apartados: string[] };
export class FalloDatos extends Error {}

const OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in"];
const campoEmpresa = (t: string) => (t === "mkt_empresas" ? "id" : "empresa_id");

let cacheCols: Record<string, { columna: string; tipo: string }[]> | null = null;
async function columnas(admin: SupabaseClient) {
  if (cacheCols) return cacheCols;
  const { data, error } = await admin.rpc("mkt_api_columnas");
  if (error) throw new FalloDatos(error.message);
  const m: Record<string, { columna: string; tipo: string }[]> = {};
  for (const r of data as { tabla: string; columna: string; tipo: string }[]) if (!(OCULTAS[r.tabla] ?? []).includes(r.columna)) (m[r.tabla] ??= []).push({ columna: r.columna, tipo: r.tipo });
  return (cacheCols = m);
}

async function comprobar(admin: SupabaseClient, q: Quien, t: unknown): Promise<{ t: string; cols: string[] }> {
  if (typeof t !== "string") throw new FalloDatos("Falta la tabla");
  const cs = await columnas(admin);
  if (!cs[t]) throw new FalloDatos(`No existe la tabla ${t}. Usa ver_tablas para ver las que hay.`);
  if (!puedeVerTabla(t, q.rol, q.apartados)) throw new FalloDatos(`Esta persona no tiene acceso a ${t} (no es de sus apartados).`);
  const cols = cs[t].map((c) => c.columna);
  if (!cols.includes(campoEmpresa(t))) throw new FalloDatos(`La tabla ${t} no se puede usar desde el asistente.`);
  return { t, cols };
}

function filtrar(qb: Any, t: string, cols: string[], f: unknown) {
  if (f == null) return qb;
  if (typeof f !== "object" || Array.isArray(f)) throw new FalloDatos("filtros debe ser un objeto {columna: \"op.valor\"}");
  for (const [k, v0] of Object.entries(f as Record<string, unknown>)) {
    if (!cols.includes(k)) throw new FalloDatos(`Columna desconocida en ${t}: ${k}`);
    const v = String(v0);
    const i = v.indexOf("."), op0 = i > 0 ? v.slice(0, i) : "", conOp = OPS.includes(op0);
    const op = conOp ? op0 : "eq", val = conOp ? v.slice(i + 1) : v;
    if (op === "in") qb = qb.in(k, val.replace(/^\(|\)$/g, "").split(",").map((s) => s.trim()));
    else if (op === "is") qb = qb.is(k, val === "null" ? null : val === "true");
    else qb = qb[op](k, val);
  }
  return qb;
}

function recortar(x: unknown, max = 40000): unknown {
  const s = JSON.stringify(x);
  if (s.length <= max) return x;
  return { aviso: `Resultado demasiado grande (${s.length} caracteres): se ha recortado. Pide menos columnas (select) o menos filas.`, parcial: s.slice(0, max) };
}

export const HERRAMIENTAS_DATOS: Herramienta[] = [
  {
    nombre: "ver_tablas",
    descripcion: "Lista las tablas de datos de la app a las que tiene acceso esta persona, con para qué sirve cada una. Con «tabla», da sus columnas y tipos.",
    parametros: { type: "object", properties: { tabla: { type: "string", description: "Opcional: nombre de una tabla para ver sus columnas" } } },
  },
  {
    nombre: "consultar",
    descripcion: "Lee filas de una tabla de la app (solo de esta empresa). Filtros estilo PostgREST: {\"estado\":\"eq.pendiente\",\"created_at\":\"gte.2026-12-01\",\"nombre\":\"ilike.*ana*\",\"id\":\"in.(a,b)\"}. Operadores: eq neq gt gte lt lte like ilike is in. Pide solo las columnas que necesites.",
    parametros: {
      type: "object",
      properties: {
        tabla: { type: "string" },
        select: { type: "string", description: "Columnas separadas por comas (por defecto todas)" },
        filtros: { type: "object", description: "{columna: \"op.valor\"}" },
        orden: { type: "string", description: "p. ej. \"created_at.desc\" (varias separadas por comas)" },
        limite: { type: "integer", description: "Máximo 200 (por defecto 50)" },
        desde: { type: "integer", description: "Para paginar (por defecto 0)" },
      },
      required: ["tabla"],
    },
  },
  {
    nombre: "contar",
    descripcion: "Cuenta filas de una tabla con filtros (mismo formato que consultar). Con «agrupar», cuenta por los valores de esa columna (sobre un máximo de 5000 filas).",
    parametros: { type: "object", properties: { tabla: { type: "string" }, filtros: { type: "object" }, agrupar: { type: "string", description: "Columna por la que agrupar" } }, required: ["tabla"] },
  },
  {
    nombre: "cambiar_datos",
    descripcion: "Crea, cambia o borra filas de una tabla. NO se hace al momento: la persona ve una tarjeta con el cambio y lo aplica ella. Úsalo solo cuando la persona quiere ese cambio y no haya una herramienta de la pantalla que lo haga mejor. Para cambiar o borrar pon filtros precisos (idealmente por id).",
    parametros: {
      type: "object",
      properties: {
        tabla: { type: "string" },
        accion: { type: "string", enum: ["crear", "cambiar", "borrar"] },
        filtros: { type: "object", description: "Obligatorio en cambiar y borrar: {columna: \"op.valor\"}" },
        valores: { type: ["object", "array"], description: "crear: un objeto o una lista de objetos (filas). cambiar: objeto con los campos nuevos." },
        resumen: { type: "string", description: "Qué se va a hacer, en una frase para la persona" },
      },
      required: ["tabla", "accion", "resumen"],
    },
  },
];
export const SOLO_LECTURA = ["ver_tablas", "consultar", "contar"];

/** Herramientas que se ejecutan aquí mismo, sin preguntar (solo leen). */
export async function ejecutarLectura(admin: SupabaseClient, db: SupabaseClient, q: Quien, nombre: string, a: Any): Promise<unknown> {
  if (nombre === "ver_tablas") {
    const cs = await columnas(admin);
    if (a?.tabla) { const { t } = await comprobar(admin, q, a.tabla); return { tabla: t, para: DESCRIPCION[t] ?? "", columnas: cs[t] }; }
    return { tablas: Object.keys(cs).filter((t) => puedeVerTabla(t, q.rol, q.apartados) && cs[t].some((c) => c.columna === campoEmpresa(t))).map((t) => ({ tabla: t, para: DESCRIPCION[t] ?? "" })) };
  }
  if (nombre === "consultar") {
    const { t, cols } = await comprobar(admin, q, a?.tabla);
    let sel = cols.join(",");
    if (a?.select && a.select !== "*") {
      const pedidas = String(a.select).split(",").map((s) => s.trim()).filter(Boolean);
      for (const p of pedidas) if (!cols.includes(p)) throw new FalloDatos(`Columna desconocida o no disponible en ${t}: ${p}`);
      sel = pedidas.join(",");
    }
    const limite = Math.min(Math.max(Number(a?.limite) || 50, 1), 200), desde = Math.max(Number(a?.desde) || 0, 0);
    let qb: Any = db.from(t).select(sel, { count: "estimated" }).eq(campoEmpresa(t), q.empresa);
    qb = filtrar(qb, t, cols, a?.filtros);
    if (a?.orden) for (const p of String(a.orden).split(",")) {
      const [col, dir] = p.trim().split(".");
      if (!cols.includes(col)) throw new FalloDatos(`No se puede ordenar por ${col}`);
      qb = qb.order(col, { ascending: dir !== "desc", nullsFirst: false });
    }
    const { data, error, count } = await qb.range(desde, desde + limite - 1);
    if (error) throw new FalloDatos(error.message);
    return recortar({ tabla: t, total_aprox: count, desde, filas: data });
  }
  if (nombre === "contar") {
    const { t, cols } = await comprobar(admin, q, a?.tabla);
    if (a?.agrupar) {
      const g = String(a.agrupar);
      if (!cols.includes(g)) throw new FalloDatos(`Columna desconocida en ${t}: ${g}`);
      const { data, error } = await filtrar(db.from(t).select(g).eq(campoEmpresa(t), q.empresa), t, cols, a?.filtros).limit(5000);
      if (error) throw new FalloDatos(error.message);
      const m: Record<string, number> = {};
      for (const r of data ?? []) { const k = String((r as Any)[g] ?? "(vacío)"); m[k] = (m[k] ?? 0) + 1; }
      return { tabla: t, por: g, filas_leidas: data?.length ?? 0, grupos: Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, 100) };
    }
    const { count, error } = await filtrar(db.from(t).select("*", { count: "exact", head: true }).eq(campoEmpresa(t), q.empresa), t, cols, a?.filtros);
    if (error) throw new FalloDatos(error.message);
    return { tabla: t, total: count };
  }
  throw new FalloDatos("Herramienta desconocida: " + nombre);
}

/** Lo que verá la persona en la tarjeta antes de aplicar un cambio de datos: cuántas filas y unas de ejemplo. */
export async function prepararCambio(admin: SupabaseClient, db: SupabaseClient, q: Quien, a: Any) {
  if (q.rol === "lector") throw new FalloDatos("Esta persona solo puede ver: no puede cambiar datos.");
  const { t, cols } = await comprobar(admin, q, a?.tabla);
  if (!["crear", "cambiar", "borrar"].includes(a?.accion)) throw new FalloDatos("accion debe ser crear, cambiar o borrar");
  if (a.accion === "crear") {
    const filas = Array.isArray(a.valores) ? a.valores : [a.valores];
    if (!filas.length || filas.some((f: unknown) => !f || typeof f !== "object")) throw new FalloDatos("valores: un objeto o una lista de objetos");
    if (filas.length > 200) throw new FalloDatos("Máximo 200 filas de una vez");
    for (const f of filas) for (const k of Object.keys(f)) if (!cols.includes(k)) throw new FalloDatos(`Columna desconocida en ${t}: ${k}`);
    return { tabla: t, accion: "crear", filas: filas.length, ejemplo: filas.slice(0, 3) };
  }
  if (!a.filtros || typeof a.filtros !== "object" || !Object.keys(a.filtros).length) throw new FalloDatos("Pon filtros precisos para no cambiar toda la tabla");
  if (a.accion === "cambiar") {
    if (!a.valores || typeof a.valores !== "object" || Array.isArray(a.valores)) throw new FalloDatos("valores: objeto con los campos nuevos");
    for (const k of Object.keys(a.valores)) if (!cols.includes(k) || k === campoEmpresa(t)) throw new FalloDatos(`No se puede cambiar la columna ${k} de ${t}`);
  }
  const { count, error } = await filtrar(db.from(t).select("*", { count: "exact", head: true }).eq(campoEmpresa(t), q.empresa), t, cols, a.filtros);
  if (error) throw new FalloDatos(error.message);
  const max = a.accion === "borrar" ? 50 : 500;
  if ((count ?? 0) > max) throw new FalloDatos(`Ese filtro afecta a ${count} filas; máximo ${max} de una vez. Afina los filtros.`);
  if (!count) throw new FalloDatos("Ese filtro no encuentra ninguna fila.");
  const vista = cols.filter((c) => ["id", "nombre", "titulo", "name", "email", "telefono", "estado", "fecha", "slug"].includes(c)).slice(0, 5).join(",") || "id";
  const { data } = await filtrar(db.from(t).select(vista).eq(campoEmpresa(t), q.empresa), t, cols, a.filtros).limit(5);
  return { tabla: t, accion: a.accion, filas: count, ejemplo: data ?? [] };
}

/** Aplica el cambio de datos (solo después de que la persona pulse «Aplicar»). */
export async function aplicarCambio(admin: SupabaseClient, db: SupabaseClient, q: Quien, a: Any) {
  await prepararCambio(admin, db, q, a); // vuelve a comprobarlo todo
  const { t, cols } = await comprobar(admin, q, a.tabla);
  const ce = campoEmpresa(t);
  let res: Any;
  if (a.accion === "crear") {
    const filas = (Array.isArray(a.valores) ? a.valores : [a.valores]).map((f: Any) => ({ ...f, [ce]: q.empresa }));
    res = await db.from(t).insert(filas).select(cols.join(","));
  } else if (a.accion === "cambiar") {
    res = await filtrar(db.from(t).update({ ...a.valores }).eq(ce, q.empresa), t, cols, a.filtros).select(cols.join(","));
  } else {
    res = await filtrar(db.from(t).delete().eq(ce, q.empresa), t, cols, a.filtros).select(cols.join(","));
  }
  if (res.error) throw new FalloDatos(res.error.message);
  const n = res.data?.length ?? 0;
  if (!n) throw new FalloDatos("No se ha cambiado ninguna fila (puede que no tengas permiso sobre esas filas).");
  return recortar({ tabla: t, accion: a.accion, filas_afectadas: n, filas: (res.data ?? []).slice(0, 20) }, 15000);
}
