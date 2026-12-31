// Lectura del apartado Métricas: valores por mes (mkt_metricas_mes), cómo se ve cada panel (mkt_metricas_cfg) y los embudos.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { leerEmbudos } from "@/marketing/embudos/datos";
import { calcular, vistasDe, type Edicion, type Embudo } from "@/marketing/embudos/logica";
import type { Def, PanelId } from "./catalogo";
import type { Datos, Objetivos } from "./logica";
import type { Apuntes, Okr } from "./okr";

export type FilaMes = { panel: string; metrica: string; anio: number; mes: number; dim: string; valor: number | null; actualizado: string };
export type CfgPanel = { tarjetas?: string[]; ocultas?: string[]; obj?: Record<string, number>; okrs?: Okr[]; apuntes?: Apuntes };

/** Todas las filas de unos paneles y años (en páginas de 1.000, que es lo máximo que da Supabase de una vez). */
export async function leerFilas(eid: string, paneles: string[], anios: number[], soloTotales = false): Promise<FilaMes[]> {
  const out: FilaMes[] = [];
  for (let i = 0; ; i += 1000) {
    let q = supabase().from("mkt_metricas_mes").select("panel,metrica,anio,mes,dim,valor,actualizado")
      .eq("empresa_id", eid).neq("fuente", "okr").in("panel", paneles).in("anio", anios);
    if (soloTotales) q = q.in("dim", ["", "obj_mes", "obj_anual"]);
    const { data, error } = await q.order("metrica").order("anio").order("mes").order("dim").range(i, i + 999);
    fallo(error);
    out.push(...((data ?? []) as FilaMes[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Lo contado para los OKR del servicio: las 13 últimas semanas y los kilos de cada mes. */
export async function leerOkrs(eid: string): Promise<FilaMes[]> {
  const out: FilaMes[] = [], desde = new Date(Date.now() - 98 * 86400000).toISOString().slice(0, 10), anio = new Date().getFullYear();
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabase().from("mkt_metricas_mes").select("panel,metrica,anio,mes,dim,valor,actualizado").eq("empresa_id", eid).eq("fuente", "okr").in("anio", [anio - 1, anio])
      .or(`dim.gte."sem:${desde}",dim.like."mes*"`).order("metrica").order("anio").order("mes").order("dim").range(i, i + 999);
    fallo(error);
    out.push(...((data ?? []) as FilaMes[]));
    if (!data || data.length < 1000) return out;
  }
}

/** Objetivos del Sheet CEO (fila con dim obj_mes / obj_anual). */
export async function leerObjetivos(eid: string, anios: number[]): Promise<Objetivos> {
  const { data, error } = await supabase().from("mkt_metricas_mes").select("metrica,anio,dim,valor")
    .eq("empresa_id", eid).eq("mes", 0).in("dim", ["obj_mes", "obj_anual"]).in("anio", anios);
  fallo(error);
  const o: Objetivos = { mes: new Map(), anio: new Map() };
  for (const r of data ?? []) if (r.valor != null) (r.dim === "obj_mes" ? o.mes : o.anio).set(`${r.metrica}|${r.anio}`, Number(r.valor));
  return o;
}

/** Filas → valores de un desglose («» = total). */
export function datosDe(filas: FilaMes[], dim = ""): Datos {
  const d: Datos = new Map();
  for (const f of filas) if (f.dim === dim && f.mes > 0 && f.valor != null) d.set(`${f.metrica}|${f.anio}|${f.mes}`, Number(f.valor));
  return d;
}

export async function leerCfg(eid: string, panel: PanelId): Promise<CfgPanel> {
  const { data } = await supabase().from("mkt_metricas_cfg").select("cfg").eq("empresa_id", eid).eq("panel", panel).maybeSingle();
  return (data?.cfg as CfgPanel) ?? {};
}
export async function guardarCfg(eid: string, panel: PanelId, cfg: CfgPanel) {
  const { error } = await supabase().from("mkt_metricas_cfg").upsert({ empresa_id: eid, panel, cfg, updated_at: new Date().toISOString() });
  fallo(error);
}

export type EstadoSheets = { estado: string; detalle: string; updated_at: string; cfg: { leido_at?: string } } | null;
export async function estadoSheets(eid: string): Promise<EstadoSheets> {
  const { data } = await supabase().from("mkt_conexiones").select("estado,detalle,updated_at,cfg").eq("empresa_id", eid).eq("herramienta", "sheets").maybeSingle();
  return (data as EstadoSheets) ?? null;
}
/** Vuelve a leer los Sheets ya (tarda unos segundos). */
export async function actualizarSheets(eid: string) {
  const { error } = await supabase().rpc("mkt_metricas_lanzar", { eid });
  fallo(error);
}

/** Nombre de la persona en el equipo (para enseñar a cada setter o closer solo sus números). */
export async function miNombre(eid: string, uid: string): Promise<string | null> {
  const { data } = await supabase().from("mkt_equipo").select("nombre").eq("empresa_id", eid).eq("user_id", uid).maybeSingle();
  return (data?.nombre as string) ?? null;
}

// ───────────── Marketing: los embudos mes a mes ─────────────
/** defs = todas (las ocultas sirven para las fórmulas); visibles = las que se enseñan; resumen = las de su primera vista (Resumen). */
export type EmbudoMes = { id: string; nombre: string; defs: Def[]; visibles: string[]; resumen: string[]; datos: Datos; ediciones: number };
const SUMA_TOTAL = ["inversion", "leads", "agendas", "cierres", "contratado", "cobrado"];

/** Cada embudo con sus ediciones agrupadas por el mes de su fecha clave (o de su inicio), y la suma de todos. */
export async function datosEmbudos(eid: string): Promise<{ embudos: EmbudoMes[]; total: Datos }> {
  const es = (await leerEmbudos(eid)).filter((e) => !e.archivado);
  const { data, error } = await supabase().from("mkt_embudo_ediciones").select("*").eq("empresa_id", eid);
  fallo(error);
  const eds = (data ?? []) as Edicion[];
  const total: Datos = new Map();
  const embudos = es.map((e: Embudo) => {
    const ms = e.metricas ?? [];
    // Las fórmulas con división (%, costes, ROAS) se recalculan con los totales del mes; el resto se suma (o promedia si es un %).
    const defs: Def[] = ms.map((m) => {
      const ratio = !!m.f && m.f.includes("/");
      return { k: m.k, t: m.n, g: m.g, fmt: m.fmt, mejor: m.mejor || undefined, f: ratio ? m.f : undefined, m: ratio ? undefined : m.k,
        agg: m.fmt === "pct" || m.fmt === "x" || m.fmt === "tiempo" ? "media" : "suma", ayuda: m.ayuda,
        // El objetivo de un embudo es por edición: solo tiene sentido en los porcentajes y los costes/ROAS (fórmulas con división).
        sinCero: true,
        objFijo: m.obj != null && (ratio || m.fmt === "pct" || m.fmt === "x") ? m.obj : undefined };
    });
    const acc = new Map<string, { s: number; n: number; media: boolean }>();
    let n = 0;
    for (const ed of eds.filter((x) => x.embudo_id === e.id)) {
      const f = ed.fecha_clave ?? ed.inicio;
      if (!f) continue;
      n++;
      const [a, mes] = f.split("-").map(Number);
      const r = calcular(ms, ed);
      for (const d of defs) {
        if (!d.m) continue;
        const v = r.get(d.k)?.v;
        if (v == null || !Number.isFinite(v)) continue;
        const k = `${d.m}|${a}|${mes}`;
        const x = acc.get(k) ?? { s: 0, n: 0, media: d.agg === "media" };
        x.s += v; x.n++; acc.set(k, x);
      }
    }
    const datos: Datos = new Map();
    for (const [k, x] of acc) {
      const v = x.media ? x.s / x.n : x.s;
      datos.set(k, v);
      const [m] = k.split("|");
      if (SUMA_TOTAL.includes(m)) total.set(k, (total.get(k) ?? 0) + v);
    }
    const vista = vistasDe(ms, e.cfg?.vistas)[0];
    const visibles = ms.filter((m) => !m.oculta).map((m) => m.k);
    const resumen = visibles.filter((k) => !(vista?.ocultas ?? []).includes(k));
    return { id: e.id, nombre: e.nombre, defs, visibles, resumen, datos, ediciones: n } satisfies EmbudoMes;
  });
  return { embudos, total };
}
