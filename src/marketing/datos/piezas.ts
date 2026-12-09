// Piezas del calendario de contenidos (tabla mkt_piezas), con cambios en tiempo real.
import { supabase } from "@/lib/supabase";
import type { Pieza } from "../tipos";
import { fallo } from "./sesion";
import { ideaDe } from "../logica/contenido";

const NUM = ["visitas", "visualizaciones", "inicios", "retenidas", "respuestas_cta", "seguidores", "conversaciones", "llamadas", "ventas"] as const;

function normalizar(f: Record<string, unknown>): Pieza {
  const p = { ...f } as unknown as Pieza;
  p.id = String(f.id);
  p.quien = Array.isArray(f.quien) ? (f.quien as string[]) : [];
  p.estado = (f.estado as string) || "Idea";
  p.tema = ideaDe((f.tema as string) ?? null);
  for (const k of NUM) p[k] = f[k] == null ? null : Number(f[k]);
  return p;
}

export async function leerPiezas(empresaId: string): Promise<Pieza[]> {
  const sb = supabase(), out: Pieza[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.from("mkt_piezas").select("*").eq("empresa_id", empresaId).range(desde, desde + 999);
    fallo(error);
    out.push(...(data ?? []).map(normalizar));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function guardarPieza(empresaId: string, p: Partial<Pieza> & { id: string }) {
  const fila: Record<string, unknown> = { ...p, empresa_id: empresaId, actualizado: new Date().toISOString() };
  if (fila.fecha === "") fila.fecha = null;
  for (const k of NUM) if (fila[k] === "") fila[k] = null;
  const { error } = await supabase().from("mkt_piezas").upsert(fila);
  fallo(error);
}

export async function borrarPieza(empresaId: string, id: string) {
  const { error } = await supabase().from("mkt_piezas").delete().eq("empresa_id", empresaId).eq("id", id);
  fallo(error);
}

/** Avisa cada vez que cambian las piezas de la empresa (agrupa ráfagas de cambios). */
export function suscribirPiezas(empresaId: string, alCambiar: () => void) {
  const sb = supabase();
  let t: ReturnType<typeof setTimeout> | null = null;
  const canal = sb.channel(`mkt_piezas-${empresaId}-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "mkt_piezas", filter: `empresa_id=eq.${empresaId}` }, () => {
      if (t) clearTimeout(t);
      t = setTimeout(alCambiar, 300);
    })
    .subscribe();
  return () => { if (t) clearTimeout(t); sb.removeChannel(canal); };
}
