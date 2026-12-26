// Lectura y correcciones del apartado Finanzas (mkt_fin_*). Los pagos vienen del Sheet: aquí solo se corrige el cliente y el programa.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import type { Cliente, Pago } from "./logica";

/** Pestaña Ingresos de FINANZAS FITMANPOWER (OFICIAL). */
const HOJA = "https://docs.google.com/spreadsheets/d/11aIVCmq-SYWeAN4YGfLB9QY3DqXH8ERiLSNgneRvqhI/edit#gid=78986419";
export const enlaceFila = (fila?: number) => (fila ? `${HOJA}&range=A${fila}:V${fila}` : HOJA);

export type Alias = { alias: string; cliente_id: string };
export type DatosFin = { pagos: Pago[]; clientes: Cliente[]; alias: Alias[]; ofertas: string[] };

async function todo<T>(tabla: string, cols: string, eid: string, orden: string): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabase().from(tabla).select(cols).eq("empresa_id", eid).order(orden).range(i, i + 999);
    fallo(error);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return out;
  }
}
export async function leerFinanzas(eid: string): Promise<DatosFin> {
  const [pagos, clientes, alias, of] = await Promise.all([
    todo<Pago>("mkt_fin_pagos", "id,fila,cliente_id,cliente,nombre,fecha,recibido,notas,primer_pago,duracion,recaudado,contratado,metodo,tipo,examen_iva,sin_iva,factura,setter,closer,coach,empresa,programa_manual", eid, "id"),
    todo<Cliente>("mkt_fin_clientes", "id,nombre,no_cliente,distintos", eid, "id"),
    todo<Alias>("mkt_fin_alias", "alias,cliente_id", eid, "alias"),
    supabase().from("mkt_productos").select("nombre,meses").eq("empresa_id", eid).eq("tipo", "programa").order("orden"),
  ]);
  return { pagos, clientes, alias, // Los de 1, 3, 6 y 12 meses ya están en la lista de siempre («Alta 6 meses»…): repetirlos partiría el LTV en dos.
    ofertas: (of.data ?? []).filter((o) => o.meses != null && ![1, 3, 6, 12].includes(Number(o.meses))).map((o) => o.nombre as string) };
}
/** Un editor sin permiso no da error en Supabase: simplemente no cambia ninguna fila. */
const comprobar = (r: { data: unknown[] | null; error: { message: string } | null }) => { fallo(r.error); if (!r.data?.length) throw new Error("no tienes permiso para cambiarlo"); };
export async function ponerPrograma(ids: string[], programa: string | null) {
  comprobar(await supabase().from("mkt_fin_pagos").update({ programa_manual: programa }).in("id", ids).select("id"));
}
export async function cambiarCliente(id: string, c: Partial<Pick<Cliente, "nombre" | "no_cliente" | "distintos">>) {
  comprobar(await supabase().from("mkt_fin_clientes").update(c).eq("id", id).select("id"));
}
export async function unirClientes(origen: string, destino: string) {
  const { error } = await supabase().rpc("mkt_fin_unir", { origen, destino });
  fallo(error);
}
export async function separarAlias(eid: string, alias: string) {
  const { error } = await supabase().rpc("mkt_fin_separar", { eid, un_alias: alias });
  fallo(error);
}
