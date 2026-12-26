// Lectura y guardado del catálogo (mkt_productos, mkt_ofertas, mkt_oferta_formas) y de los programas y cobros de cada cliente (mkt_compras, mkt_cobros).
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import type { Catalogo, CobroCfg, Cobro, Compra, Forma, OfertaCat, Producto } from "./logica";

const n = (v: unknown) => (v == null ? null : Number(v));

export async function leerCatalogo(eid: string): Promise<Catalogo> {
  const sb = supabase();
  const [p, o, f, e] = await Promise.all([
    sb.from("mkt_productos").select("*").eq("empresa_id", eid).order("orden").order("created_at"),
    sb.from("mkt_ofertas").select("*").eq("empresa_id", eid).order("orden").order("created_at"),
    sb.from("mkt_oferta_formas").select("*").eq("empresa_id", eid).order("orden").order("created_at"),
    sb.from("mkt_empresas").select("cobro_cfg").eq("id", eid).maybeSingle(),
  ]);
  fallo(p.error); fallo(o.error); fallo(f.error); fallo(e.error);
  return {
    productos: ((p.data ?? []) as Producto[]).map((x) => ({ ...x, meses: n(x.meses) })),
    ofertas: ((o.data ?? []) as OfertaCat[]).map((x) => ({ ...x, precio: n(x.precio), comision_pct: Number(x.comision_pct) })),
    formas: ((f.data ?? []) as Forma[]).map((x) => ({ ...x, precio: n(x.precio), reserva: Number(x.reserva) || 0, cuotas: Array.isArray(x.cuotas) ? x.cuotas : [] })),
    cobro: ((e.data as { cobro_cfg?: CobroCfg } | null)?.cobro_cfg) ?? {},
  };
}

type Tabla = "mkt_productos" | "mkt_ofertas" | "mkt_oferta_formas";
type Fila = { mkt_productos: Producto; mkt_ofertas: OfertaCat; mkt_oferta_formas: Forma };
/** Crea (sin id) o cambia una fila del catálogo. */
export async function guardarFila<T extends Tabla>(tabla: T, fila: Partial<Fila[T]> & { empresa_id: string }): Promise<string> {
  const { id, ...resto } = fila as { id?: string; empresa_id: string };
  const q = id ? supabase().from(tabla).update(resto).eq("id", id) : supabase().from(tabla).insert(resto);
  const { data, error } = await q.select("id");
  fallo(error);
  if (!data?.length) throw new Error("No tienes permiso para cambiarlo.");
  return data[0].id as string;
}
export async function borrarFila(tabla: Tabla, id: string) {
  const { data, error } = await supabase().from(tabla).delete().eq("id", id).select("id");
  if (error?.code === "23503") throw new Error("Tiene ofertas dentro: bórralas antes o archívalo.");
  fallo(error);
  if (!data?.length) throw new Error("No tienes permiso para borrarlo.");
}
/** Copia una oferta con todas sus formas de pago (para sacar una versión con otro precio). La copia nace desactivada. */
export async function duplicarOferta(o: OfertaCat, formas: Forma[]) {
  const nueva = await guardarFila("mkt_ofertas", { ...o, id: undefined, nombre: o.nombre + " (copia)", activa: false, orden: o.orden + 1 });
  if (!formas.length) return;
  const { error } = await supabase().from("mkt_oferta_formas").insert(formas.map((f) => ({
    empresa_id: f.empresa_id, oferta_id: nueva, nombre: f.nombre, tipo: f.tipo, transferencia: f.transferencia, enlace: f.enlace, precio: f.precio, reserva: f.reserva,
    cuotas: f.cuotas, max_cuotas: f.max_cuotas, nota: f.nota, activa: f.activa, orden: f.orden,
  })));
  fallo(error);
}
export async function guardarCobroCfg(eid: string, cfg: CobroCfg) {
  const { error } = await supabase().rpc("mkt_cobro_cfg_guardar", { eid, cfg });
  fallo(error);
}

// ───── Programas y cobros de una persona ─────
export async function leerCompras(personaId: string): Promise<{ compras: Compra[]; cobros: Cobro[] }> {
  const { data, error } = await supabase().from("mkt_compras")
    .select("id,persona_id,cita_id,programa,forma,cuotas,contratado,meses,tiempo_extra,fecha,inicio,coach,estado,mkt_cobros(id,compra_id,concepto,importe,vence,cobrado_el,metodo,origen,nota)")
    .eq("persona_id", personaId).order("fecha", { ascending: false });
  fallo(error);
  const filas = (data ?? []) as unknown as (Compra & { mkt_cobros: Cobro[] })[];
  return { compras: filas, cobros: filas.flatMap((c) => c.mkt_cobros ?? []) };
}
export async function crearCompra(personaId: string, p: Record<string, unknown>) { const { error } = await supabase().rpc("mkt_compra_crear", { p_persona: personaId, p }); fallo(error); }
export async function estadoCompra(id: string, estado: "activa" | "devolucion" | "borrar") { const { error } = await supabase().rpc("mkt_compra_estado", { p_id: id, p_estado: estado }); fallo(error); }
export async function guardarCobro(compraId: string, id: string | null, p: Record<string, unknown>) { const { error } = await supabase().rpc("mkt_cobro_guardar", { p_compra: compraId, p_id: id, p }); fallo(error); }
export async function borrarCobro(id: string) { const { error } = await supabase().rpc("mkt_cobro_borrar", { p_id: id }); fallo(error); }
