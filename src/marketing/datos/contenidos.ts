// Datos de la vista Contenidos: publicaciones con sus métricas, toques (quién escribe por cada publicación) y leads.
import { supabase } from "@/lib/supabase";
import { fallo } from "./sesion";

export type MediaC = {
  ig_media_id: string; tipo: string; media_type: string | null; permalink: string | null; caption: string | null; portada: string | null;
  publicado: string; alcance: number | null; visualizaciones: number | null; comentarios: number | null; compartidos: number | null;
  guardados: number | null; pieza_id: string | null; cta: string | null;
};
export type Toque = { conv_id: string; ig_media_id: string; at: string; via: "comentario" | "dm" };
export type LeadC = {
  conv_id: string; usuario: string | null; fuente: string; subtipo: string | null; primer_at: string; respuesta_at: string | null;
  propuesta_at: string | null; enlace_at: string | null; agenda_at: string | null; agenda_aviso_at: string | null; venta_at: string | null; importe: number | null;
};
export type DatosContenidos = { media: MediaC[]; toques: Toque[]; leads: LeadC[] };

async function todo<T>(q: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let i = 0; i < 50; i++) {
    const { data, error } = await q(i * 1000, i * 1000 + 999);
    fallo(error);
    out.push(...((data ?? []) as T[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

export async function cargarContenidos(empresaId: string): Promise<DatosContenidos> {
  const sb = supabase(), desde = new Date(Date.now() - 400 * 864e5).toISOString();
  const [media, toques, leads] = await Promise.all([
    todo<MediaC>((a, b) => sb.from("mkt_ig_media")
      .select("ig_media_id,tipo,media_type,permalink,caption,portada,publicado,alcance,visualizaciones,comentarios,compartidos,guardados,pieza_id,cta")
      .eq("empresa_id", empresaId).neq("tipo", "STORY").gte("publicado", desde).order("publicado", { ascending: false }).range(a, b)),
    todo<Toque>((a, b) => sb.from("mkt_toques").select("conv_id,ig_media_id,at,via").eq("empresa_id", empresaId).order("at").range(a, b)),
    todo<LeadC>((a, b) => sb.from("mkt_leads")
      .select("conv_id,usuario,fuente,subtipo,primer_at,respuesta_at,propuesta_at,enlace_at,agenda_at,agenda_aviso_at,venta_at,importe")
      .eq("empresa_id", empresaId).is("excluido", null).gte("ultimo_at", desde).order("primer_at").range(a, b)),
  ]);
  return { media, toques, leads };
}
