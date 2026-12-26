// Lectura y guardado del catálogo (mkt_productos, mkt_ofertas, mkt_oferta_formas) y de los programas y cobros de cada cliente (mkt_compras, mkt_cobros).
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import type { EstadoHoja, Catalogo, CobroCfg, Cobro, Compra, Forma, OfertaCat, Producto } from "./logica";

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
    formas: ((f.data ?? []) as Forma[]).map((x) => ({ ...x, precio: n(x.precio), reserva: Number(x.reserva) || 0, cuotas: Array.isArray(x.cuotas) ? x.cuotas : [], pagos: Array.isArray(x.pagos) ? x.pagos : [] })),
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
  if (error?.code === "23503") throw new Error("Tiene precios dentro: bórralos antes o desactívalo.");
  fallo(error);
  if (!data?.length) throw new Error("No tienes permiso para borrarlo.");
}
/** Copia las formas de pago de un precio a otro (para no escribirlas otra vez). */
export async function copiarFormas(formas: Forma[], ofertaId: string) {
  if (!formas.length) return;
  const { error } = await supabase().from("mkt_oferta_formas").insert(formas.map((f) => ({
    empresa_id: f.empresa_id, oferta_id: ofertaId, nombre: f.nombre, tipo: f.tipo, transferencia: f.transferencia, enlace: f.enlace, precio: f.precio, reserva: f.reserva,
    cuotas: f.cuotas, pagos: f.pagos, max_cuotas: f.max_cuotas, nota: f.nota, activa: f.activa, orden: f.orden,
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
export async function crearCompra(personaId: string, p: Record<string, unknown>): Promise<string> { const { data, error } = await supabase().rpc("mkt_compra_crear", { p_persona: personaId, p }); fallo(error); return data as string; }
export async function estadoCompra(id: string, estado: "activa" | "devolucion" | "borrar") { const { error } = await supabase().rpc("mkt_compra_estado", { p_id: id, p_estado: estado }); fallo(error); }
export async function guardarCobro(compraId: string, id: string | null, p: Record<string, unknown>): Promise<string> { const { data, error } = await supabase().rpc("mkt_cobro_guardar", { p_compra: compraId, p_id: id, p }); fallo(error); return data as string; }
export async function borrarCobro(id: string) { const { error } = await supabase().rpc("mkt_cobro_borrar", { p_id: id }); fallo(error); }

// ───── Su fila en el Sheet de Finanzas ─────
export type EnFinanzas = { cobro_id: string; persona_id: string; persona: string; concepto: string; importe: number; cobrado_el: string; estado: EstadoHoja; fila: number | null; fecha_hoja: string | null };
/** Cobros de los últimos 120 días con su fila del Sheet, si la tienen. Sin persona, los de toda la empresa. */
export async function leerEnFinanzas(eid: string, personaId?: string): Promise<EnFinanzas[]> {
  const { data, error } = await supabase().rpc("mkt_cobros_en_finanzas", { p_empresa: eid, p_persona: personaId ?? null });
  return error ? [] : (data as EnFinanzas[]); // mientras se publica, la función puede no estar todavía
}

/** «No es esa fila»: la app apunta el pago en su próxima pasada. */
export async function apuntarIgual(cobroId: string) { const { error } = await supabase().rpc("mkt_fin_apuntar_igual", { p_cobro: cobroId }); fallo(error); }

// ───── Comprobantes de pago (archivo privado) ─────
export type Comprobante = { id: string; cita_id: string | null; compra_id: string | null; cobro_id: string | null; ruta: string; nombre: string };
const CUBO = "mkt-comprobantes";
export const TIPOS_COMPROBANTE = "image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf";
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "application/pdf": "pdf" };
const tipoDe = (f: File) => f.type || ({ heic: "image/heic", heif: "image/heif", pdf: "application/pdf" } as Record<string, string>)[f.name.split(".").pop()?.toLowerCase() ?? ""] || "";
/** Por qué no vale un archivo (null = vale). */
export const noVale = (f: File) => (!EXT[tipoDe(f)] ? `«${f.name}» no es una imagen ni un PDF.` : f.size > 15 * 1024 * 1024 ? `«${f.name}» pesa más de 15 MB.` : null);

export async function subirComprobantes(eid: string, archivos: File[], de: { cita_id?: string; compra_id?: string; cobro_id?: string }) {
  const sb = supabase();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error("Tu sesión ha caducado: vuelve a entrar.");
  for (const f of archivos) {
    const tipo = tipoDe(f), ruta = `${eid}/${session.user.id}/${crypto.randomUUID()}.${EXT[tipo]}`;
    const { error } = await sb.storage.from(CUBO).upload(ruta, f, { contentType: tipo });
    if (error) throw new Error(`No se pudo subir «${f.name}»: ${error.message}`);
    const { error: e2 } = await sb.from("mkt_comprobantes").insert({ empresa_id: eid, ruta, nombre: f.name.slice(0, 200), ...de });
    if (e2) { await sb.storage.from(CUBO).remove([ruta]); throw new Error(`No se pudo guardar «${f.name}»: ${e2.message}`); }
  }
}
export async function leerComprobantes(de: { citas?: string[]; compras?: string[] }): Promise<Comprobante[]> {
  const ors = [de.citas?.length && `cita_id.in.(${de.citas.join(",")})`, de.compras?.length && `compra_id.in.(${de.compras.join(",")})`].filter(Boolean);
  if (!ors.length) return [];
  const { data, error } = await supabase().from("mkt_comprobantes").select("id,cita_id,compra_id,cobro_id,ruta,nombre").or(ors.join(",")).order("created_at");
  return error ? [] : (data as Comprobante[]); // mientras se publica, la tabla puede no estar todavía
}
/** Enlace que caduca a los 5 minutos: el archivo nunca es público. */
export async function verComprobante(c: Comprobante) {
  const w = window.open("", "_blank");
  const { data, error } = await supabase().storage.from(CUBO).createSignedUrl(c.ruta, 300);
  if (error || !data) { w?.close(); throw new Error("No se pudo abrir el comprobante."); }
  if (w) { w.opener = null; w.location.href = data.signedUrl; } else window.location.href = data.signedUrl;
}
export async function borrarComprobante(c: Comprobante) {
  const sb = supabase();
  const { error } = await sb.storage.from(CUBO).remove([c.ruta]); // antes el archivo: el permiso para borrarlo sale de su fila
  if (error) throw new Error(error.message);
  const r = await sb.from("mkt_comprobantes").delete().eq("id", c.id); fallo(r.error);
}

// ───── Pagos que avisan solos (Hotmart) ─────
export type PagoRecibido = {
  id: string; origen: string; estado: "pagado" | "devuelto" | "devuelto_parte"; importe: number; moneda: string; fecha: string;
  producto: string | null; codigo: string | null; nombre: string | null; email: string | null; telefono: string | null; persona_id: string | null; cobro_id: string | null;
};
const PAGO = "id,origen,estado,importe,moneda,fecha,producto,codigo,nombre,email,telefono,persona_id,cobro_id";
export async function leerPagos(personaId: string): Promise<PagoRecibido[]> {
  const { data, error } = await supabase().from("mkt_pagos_recibidos").select(PAGO).eq("persona_id", personaId).order("fecha", { ascending: false }).order("created_at", { ascending: false }).limit(50);
  return error ? [] : (data as PagoRecibido[]); // mientras se publica, la tabla puede no estar todavía
}
/** Los de los últimos 30 días que no se sabe de quién son. */
export async function leerPagosSinDueno(eid: string): Promise<PagoRecibido[]> {
  const desde = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase().from("mkt_pagos_recibidos").select(PAGO).eq("empresa_id", eid).is("persona_id", null).eq("estado", "pagado").gte("fecha", desde)
    .order("created_at", { ascending: false }).limit(300);
  fallo(error);
  return (data ?? []) as PagoRecibido[];
}
export async function asignarPago(id: string, personaId: string | null, compraId?: string) {
  const { error } = await supabase().rpc("mkt_pago_asignar", { p_pago: id, p_persona: personaId, p_compra: compraId ?? null });
  fallo(error);
}
export async function hotmartConectado(eid: string): Promise<boolean> {
  const { data } = await supabase().from("mkt_conexiones").select("estado").eq("empresa_id", eid).eq("herramienta", "hotmart").maybeSingle();
  return data?.estado === "ok";
}
