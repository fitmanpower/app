// Lectura y escritura del módulo Clientes en sus tablas de Supabase (mkt_cl_*).
import { supabase } from "@/lib/supabase";
import { aDoc, aFila, COLS, MAPAS, type Col, type Doc } from "./modelo";

export type Datos = Record<Col, Record<string, Doc>>;

const HABITOS = "mkt_cl_habitos";
const MEDIDAS = "mkt_cl_medidas";
const CHECKINS = "mkt_cl_checkins";
const RESPUESTAS = "mkt_cl_respuestas";

async function todas(tabla: string, empresaId: string, filtro?: [string, string]) {
  const sb = supabase();
  const out: Record<string, unknown>[] = [];
  for (let desde = 0; ; desde += 1000) {
    let q = sb.from(tabla).select("*").eq("empresa_id", empresaId);
    if (filtro) q = q.eq(filtro[0], filtro[1]);
    const { data, error } = await q.order(tabla === "mkt_cl_ajustes" ? "empresa_id" : "id").range(desde, desde + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const fechaLocal = (v: unknown) => (v ? String(v).slice(0, 10) : "");

/** Carga todas las colecciones de la empresa. */
export async function cargar(empresaId: string): Promise<Datos> {
  const D = Object.fromEntries(COLS.map((c) => [c, {}])) as Datos;
  await Promise.all(
    COLS.map(async (col) => {
      const m = MAPAS[col];
      for (const f of await todas(m.tabla, empresaId, m.filtro)) {
        const d = aDoc(col, f);
        D[col][d.id] = d;
      }
    }),
  );
  // Hábitos propios: se usan junto a los ejercicios (kind = habito), como en el módulo original.
  for (const h of await todas(HABITOS, empresaId)) {
    D.exercises[String(h.id)] = { ...((h.extra as object) || {}), id: String(h.id), name: h.nombre, cat: h.tipo, kind: "habito" };
  }
  // Medidas, check-ins y formularios pedidos de cada clienta.
  const [med, chk, resp] = await Promise.all([todas(MEDIDAS, empresaId), todas(CHECKINS, empresaId), todas(RESPUESTAS, empresaId)]);
  for (const c of Object.values(D.clients)) { c.metrics = []; c.checkins = []; c.formsReq = []; }
  const dc = (id: unknown) => D.clients[String(id)];
  for (const r of med.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))) {
    if (dc(r.cliente_id)) (dc(r.cliente_id).metrics as unknown[]).push({ ...((r.extra as object) || {}), ...((r.otras as object) || {}), id: r.id, date: fechaLocal(r.fecha), weight: r.peso == null ? null : Number(r.peso), fat: r.grasa == null ? null : Number(r.grasa), waist: r.cintura == null ? null : Number(r.cintura), photo: r.foto || undefined });
  }
  for (const r of chk.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))) {
    if (dc(r.cliente_id)) (dc(r.cliente_id).checkins as unknown[]).push({ ...((r.extra as object) || {}), id: r.id, date: fechaLocal(r.fecha), energy: r.energia, adh: r.adherencia, text: r.texto });
  }
  for (const r of resp) {
    if (dc(r.cliente_id)) (dc(r.cliente_id).formsReq as unknown[]).push({ ...((r.extra as object) || {}), id: r.id, formId: r.formulario_id, date: fechaLocal(r.pedido), answers: r.respuestas || undefined, answeredAt: r.respondido || undefined });
  }
  return D;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nuevoUuid = () => crypto.randomUUID();
const n = (v: unknown) => { if (v === null || v === undefined || v === "") return null; const x = parseFloat(String(v).replace(",", ".")); return isFinite(x) ? x : null; };

/** Sustituye las filas hijas de una clienta (medidas, check-ins, formularios pedidos) por las del documento. */
async function hijas(empresaId: string, c: Doc) {
  const sb = supabase();
  const cid = c.id;
  const metrics = (c.metrics as Record<string, unknown>[] | undefined) || [];
  const checkins = (c.checkins as Record<string, unknown>[] | undefined) || [];
  const formsReq = (c.formsReq as Record<string, unknown>[] | undefined) || [];
  const conId = <T extends Record<string, unknown>>(xs: T[]) => xs.map((x) => (typeof x.id === "string" && UUID.test(x.id) ? x : { ...x, id: nuevoUuid() }));
  const ms = conId(metrics), cs = conId(checkins), fs = conId(formsReq);
  c.metrics = ms; c.checkins = cs; c.formsReq = fs;
  const filasM = ms.map(({ id, date, weight, fat, waist, photo, ...otras }) => ({ id, empresa_id: empresaId, cliente_id: cid, fecha: String(date || "").slice(0, 10) || null, peso: n(weight), grasa: n(fat), cintura: n(waist), foto: photo || null, otras }));
  const filasC = cs.map(({ id, date, energy, adh, text, ...extra }) => ({ id, empresa_id: empresaId, cliente_id: cid, fecha: String(date || "").slice(0, 10) || null, energia: energy ?? null, adherencia: adh ?? null, texto: text ?? null, extra }));
  const filasF = fs.filter((f) => typeof f.formId === "string" && UUID.test(f.formId)).map(({ id, formId, date, answers, answeredAt, ...extra }) => ({ id, empresa_id: empresaId, cliente_id: cid, formulario_id: formId, pedido: String(date || "").slice(0, 10) || null, respuestas: answers ?? null, respondido: answeredAt ?? null, extra }));
  const grupos: [string, Record<string, unknown>[]][] = [[MEDIDAS, filasM], [CHECKINS, filasC], [RESPUESTAS, filasF]];
  for (const [tabla, filas] of grupos) {
    const ids = filas.map((f) => f.id as string);
    let q = sb.from(tabla).delete().eq("cliente_id", cid);
    if (ids.length) q = q.not("id", "in", `(${ids.join(",")})`);
    const { error: e1 } = await q;
    if (e1) throw e1;
    if (filas.length) {
      const { error: e2 } = await sb.from(tabla).upsert(filas);
      if (e2) throw e2;
    }
  }
}

/** Guarda (crea o actualiza) un documento de una colección. */
export async function guardar(empresaId: string, col: Col, d: Doc) {
  const sb = supabase();
  if (col === "exercises" && d.kind === "habito") {
    const { id, name, cat, kind: _k, ...extra } = d;
    void _k;
    const { error } = await sb.from(HABITOS).upsert({ id, empresa_id: empresaId, nombre: name, tipo: cat || "habito", extra });
    if (error) throw error;
    return;
  }
  const m = MAPAS[col];
  const fila = aFila(col, empresaId, d);
  // Si el documento apunta a algo que ya no existe (p. ej. un workout borrado), se guarda sin esa referencia.
  for (let intento = 0; ; intento++) {
    const { error } = await sb.from(m.tabla).upsert(fila, col === "settings" ? { onConflict: "empresa_id" } : undefined);
    if (!error) break;
    const colRota = error.code === "23503" && /Key \((\w+)\)/.exec(error.details || "")?.[1];
    if (!colRota || colRota === "cliente_id" || colRota === "empresa_id" || intento > 4) throw error;
    fila[colRota] = null;
  }
  if (col === "clients") await hijas(empresaId, d);
}

/** Borra un documento. */
export async function borrar(empresaId: string, col: Col, d: Doc) {
  const sb = supabase();
  const tabla = col === "exercises" && d.kind === "habito" ? HABITOS : MAPAS[col].tabla;
  const q = col === "settings" ? sb.from(tabla).delete().eq("empresa_id", empresaId) : sb.from(tabla).delete().eq("empresa_id", empresaId).eq("id", d.id);
  const { error } = await q;
  if (error) throw error;
}

/** Id nuevo para cualquier documento (las tablas usan uuid). */
export const uid = () => crypto.randomUUID();

// Orden de carga para respetar las referencias entre tablas.
const ORDEN: Col[] = [
  "team", "settings", "exercises", "workouts", "plans", "programs", "recipes", "foods", "plangroups", "forms", "docs", "videos",
  "achievements", "tags", "stypes", "schedules", "products", "coupons", "clients", "tasks", "groups", "sessions", "payments",
  "vouchers", "leads",
];

/** Primera vez: carga los datos de ejemplo del paquete en las tablas (con ids nuevos). */
export async function sembrarEjemplo(empresaId: string, ejemplo: Partial<Datos>) {
  const sb = supabase();
  const nuevos = new Map<string, string>();
  for (const col of COLS) for (const id of Object.keys(ejemplo[col] || {})) if (col !== "settings") nuevos.set(id, uid());
  const cambiar = (v: unknown): unknown =>
    typeof v === "string" ? nuevos.get(v) ?? v
      : Array.isArray(v) ? v.map(cambiar)
        : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cambiar(x)])) : v;
  for (const col of ORDEN) {
    const docs = Object.values(ejemplo[col] || {}).map((d) => cambiar(d) as Doc);
    if (!docs.length) continue;
    if (col === "exercises" || col === "clients") {
      for (const d of docs) await guardar(empresaId, col, d);
      continue;
    }
    const filas = docs.map((d) => aFila(col, empresaId, d));
    for (let i = 0; i < filas.length; i += 200) {
      const { error } = await sb.from(MAPAS[col].tabla).upsert(filas.slice(i, i + 200), col === "settings" ? { onConflict: "empresa_id" } : undefined);
      if (error) throw error;
    }
  }
}

/** Puente para el módulo de la ventana interior: misma forma que usa public/fitmanpower/app.js. */
export function crearPuente(empresaId: string, puedeEditar: boolean) {
  const cache: Partial<Datos> = {};
  return {
    async cargar() {
      const d = await cargar(empresaId);
      Object.assign(cache, d);
      return d;
    },
    async put(col: Col, doc: Doc) {
      if (!puedeEditar) throw new Error("solo-lectura");
      await guardar(empresaId, col, doc);
      (cache[col] ??= {})[doc.id] = doc;
    },
    async del(col: Col, id: string) {
      if (!puedeEditar) throw new Error("solo-lectura");
      const doc = cache[col]?.[id] ?? { id };
      await borrar(empresaId, col, doc);
      delete cache[col]?.[id];
    },
    async sembrar(ejemplo: Partial<Datos>) {
      if (!puedeEditar) throw new Error("solo-lectura");
      await sembrarEjemplo(empresaId, ejemplo);
    },
  };
}
