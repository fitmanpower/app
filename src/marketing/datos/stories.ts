// Datos de la pestaña Stories: cada story con sus métricas de Instagram. El sync las relee cada 15 minutos mientras
// están publicadas (24 h), así que el último dato guardado es el de justo antes de desaparecer.
import { supabase } from "@/lib/supabase";
import { fallo } from "./sesion";

export type Story = {
  ig_media_id: string; publicado: string; actualizado: string | null; caption: string | null; portada: string | null; permalink: string | null;
  alcance: number | null; visualizaciones: number | null; metricas: { replies?: number | null; follows?: number | null; profile_visits?: number | null; shares?: number | null } | null;
};

export async function cargarStories(empresaId: string): Promise<Story[]> {
  const out: Story[] = [];
  for (let i = 0; i < 20; i++) {
    const { data, error } = await supabase().from("mkt_ig_media")
      .select("ig_media_id,publicado,actualizado,caption,portada,permalink,alcance,visualizaciones,metricas")
      .eq("empresa_id", empresaId).eq("tipo", "STORY").order("publicado").range(i * 1000, i * 1000 + 999);
    fallo(error);
    out.push(...((data ?? []) as Story[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}
