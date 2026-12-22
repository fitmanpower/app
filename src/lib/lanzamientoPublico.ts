// Clase de un lanzamiento para los enlaces públicos /d/<código>/<clase> (rpc mkt_lanz_ir).
import { createClient } from "@supabase/supabase-js";

export type ClasePublica = { titulo: string; desc: string; at: string; min: number; url: string | null; enlace: string | null; cuando: string; uid: string };

export async function leerClase(cod: string, k: string): Promise<ClasePublica | null> {
  if (!/^[a-z0-9]{4,20}$/.test(cod) || !/^[a-z0-9_]{1,30}$/.test(k)) return null;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data } = await sb.rpc("mkt_lanz_ir", { cod, clave: k });
  return (data as ClasePublica | null) ?? null;
}
export const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const urlSegura = (u: string | null): u is string => !!u && /^https:\/\/[^\s"'<>]+$/i.test(u);
