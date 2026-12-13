// Contador propio de las páginas de los embudos (p. ej. la landing del webinar en GoHighLevel).
// Pública: la página manda {e: id del embudo, t: "visita" | "registro", v: id anónimo del navegador, u: url}.
// Cuenta 1 visita y 1 registro por navegador y día. No guarda datos personales.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const empresas = new Map<string, string | null>();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return new Response("ok", { headers: CORS });
  let b: { e?: string; t?: string; v?: string; u?: string };
  try { b = JSON.parse(await req.text()); } catch { return new Response(null, { status: 400, headers: CORS }); }
  const tipo = b.t === "registro" ? "registro" : b.t === "visita" ? "visita" : null;
  if (!b.e || !UUID.test(b.e) || !tipo || !b.v || !/^[a-z0-9]{6,40}$/i.test(b.v)) return new Response(null, { status: 400, headers: CORS });
  if (!empresas.has(b.e)) {
    const { data } = await db.from("mkt_embudos").select("empresa_id").eq("id", b.e).maybeSingle();
    empresas.set(b.e, data?.empresa_id ?? null);
  }
  const empresa_id = empresas.get(b.e);
  if (!empresa_id) return new Response(null, { status: 404, headers: CORS });
  let pagina: string | null = null, utm: string | null = null;
  try {
    const u = new URL(String(b.u ?? ""));
    pagina = (u.host + u.pathname).slice(0, 200);
    utm = [u.searchParams.get("utm_source"), u.searchParams.get("utm_campaign")].filter(Boolean).join(" · ").slice(0, 200) || null;
  } catch { /* sin url */ }
  await db.from("mkt_pagina_eventos").upsert({ empresa_id, embudo_id: b.e, tipo, visitante: b.v, pagina, utm }, { onConflict: "embudo_id,tipo,visitante,dia", ignoreDuplicates: true });
  return new Response(null, { status: 204, headers: CORS });
});
