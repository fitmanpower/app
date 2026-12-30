"use client";
// Lectura del recetario y de la base completa de alimentos (tablas mkt_nutri_*). Se piden cuando hacen falta, no al abrir la app.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import M from "../motor";
import { clasificar, normalizar, type TipoAlimento, type Unidad } from "./clasificar";
import { leerRecetas, usarRecetas, type FilaReceta, type RecetaMenu } from "./platos";

/** La web se publica un par de minutos antes que las tablas. */
const SIN_TABLA = "PGRST205";

let recetas: Promise<RecetaMenu[]> | null = null;
export function cargarRecetas(): Promise<RecetaMenu[]> {
  return (recetas ??= (async () => {
    const filas: FilaReceta[] = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await supabase().from("mkt_nutri_recetas").select("id,datos").order("id").range(desde, desde + 999);
      if (error?.code === SIN_TABLA) return [];
      if (error) throw error;
      filas.push(...(data || []).map((x) => ({ ...(x.datos as Omit<FilaReceta, "id">), id: x.id as string })));
      if (!data || data.length < 1000) break;
    }
    const out = leerRecetas(filas);
    usarRecetas(out);
    return out;
  })().catch((e) => { recetas = null; throw e; }));
}

/** Las recetas del recetario: null mientras cargan; vacío si aún no hay. */
export function useRecetas(): RecetaMenu[] | null {
  const [rs, setRs] = useState<RecetaMenu[] | null>(null);
  useEffect(() => {
    let vivo = true;
    cargarRecetas().then((x) => vivo && setRs(x), (e) => { console.error("recetario", e); if (vivo) setRs([]); });
    return () => { vivo = false; };
  }, []);
  return rs;
}

export interface AlimentoBase { id: string; nombre: string; tipo: TipoAlimento; unidad: Unidad; racion: number | null; casera: string; marca: string | null; origen: number; proteinas: number | null; hidratos: number | null; grasas: number | null }
const COLUMNAS = "id,nombre,tipo,unidad,racion,casera,marca,origen,proteinas,hidratos,grasas";

/** Busca por palabras en la base completa. `tipo`: solo los que cuentan igual. */
export async function buscarAlimentos(texto: string, tipo?: TipoAlimento, limite = 30): Promise<AlimentoBase[]> {
  const palabras = normalizar(texto).replace(/[%_\\,()"]/g, " ").split(" ").filter(Boolean).slice(0, 6);
  if (!palabras.length) return [];
  let q = supabase().from("mkt_nutri_alimentos").select(COLUMNAS);
  for (const p of palabras) q = q.like("busca", `%${p}%`);
  if (tipo) q = q.eq("tipo", tipo);
  const { data, error } = await q.order("origen").order("nombre").limit(limite);
  if (error?.code === SIN_TABLA) return [];
  if (error) throw error;
  return (data || []) as AlimentoBase[];
}

/** Resultados de la base completa mientras se escribe (desde 3 letras). */
export function useBusqueda(texto: string, tipo?: TipoAlimento, limite?: number): AlimentoBase[] {
  const [r, setR] = useState<{ k: string; xs: AlimentoBase[] }>({ k: "", xs: [] });
  const k = texto.trim().length < 3 ? "" : `${tipo || ""}|${limite || ""}|${normalizar(texto)}`;
  useEffect(() => {
    if (!k) return;
    let vivo = true;
    const t = setTimeout(() => buscarAlimentos(texto, tipo, limite).then((xs) => vivo && setR({ k, xs }), () => vivo && setR({ k, xs: [] })), 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [k, texto, tipo, limite]);
  return r.k === k ? r.xs : [];
}

/** Lo deja listo para ponerlo en un plato y devuelve el alimento del motor. */
export const usarAlimento = (a: AlimentoBase) => M.registrar([a.id, a.nombre, a.tipo, a.unidad, a.racion, a.casera]);

export interface DatosPropio { nombre: string; unidad: Unidad; proteinas: number; hidratos: number; grasas: number; esVerdura: boolean }

/** Qué falla al añadirlo, o null si está bien. */
export function errorPropio(d: DatosPropio): string | null {
  if (d.nombre.trim().length < 2) return "Escribe el nombre del alimento.";
  const xs = [d.proteinas, d.hidratos, d.grasas];
  if (xs.some((x) => !(x >= 0))) return "Los gramos no pueden ser negativos.";
  const total = xs[0] + xs[1] + xs[2];
  if (!total && !d.esVerdura) return "Pon los gramos de proteínas, hidratos y grasas de la etiqueta.";
  if (d.unidad !== "ud" && total > 100.5) return `Entre los tres no pueden pasar de 100 por cada 100 ${d.unidad}. Revisa los números.`;
  return null;
}

/** Guarda un alimento nuevo, clasificado con las reglas 1 a 4 del criterio oficial. */
export async function guardarPropio(empresaId: string, d: DatosPropio): Promise<AlimentoBase> {
  const c = clasificar(d, d.unidad);
  if (!c) throw new Error("Faltan los datos de la etiqueta");
  const nombre = d.nombre.trim();
  const a: AlimentoBase = { id: "P" + crypto.randomUUID(), nombre, tipo: c.tipo, unidad: d.unidad, racion: c.racion, casera: "", marca: null, origen: 3, proteinas: d.proteinas, hidratos: d.hidratos, grasas: d.grasas };
  const { error } = await supabase().from("mkt_nutri_alimentos").insert({ ...a, empresa_id: empresaId, busca: normalizar(nombre), kcal: c.kcal });
  if (error) throw error;
  return a;
}
