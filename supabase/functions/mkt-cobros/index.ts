// Avisos de cobro de las plataformas de pago → mkt_pagos_recibidos. La base de datos los une al cliente y marca el pago como cobrado.
//   POST /   (Hotmart, webhook 2.0.0, cabecera X-HOTMART-HOTTOK) compra aprobada, completada, devuelta o contracargo
// La clave (Hottok) es la de Configuración → Conexiones → Hotmart. Si no coincide con ninguna, 401 y no se guarda nada.
// Un fallo nuestro devuelve 500: Hotmart lo vuelve a intentar. Repetir un aviso no apunta el pago dos veces.
// Despliegue con verify_jwt = false: Hotmart no manda JWT.
import { createClient } from "npm:@supabase/supabase-js@2";
import { leerHotmart } from "./hotmart.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const huella = async (t: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
/** Compara sin que el tiempo que tarda delate cuánto coincide. */
async function iguales(a: string, b: string) {
  const [x, y] = await Promise.all([huella(a), huella(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);
  const clave = req.headers.get("x-hotmart-hottok")?.trim();
  if (!clave) return json({ error: "Falta la clave" }, 401);
  try {
    const { data, error } = await db.from("mkt_credenciales").select("empresa_id,secreto").eq("herramienta", "hotmart");
    if (error) throw new Error(error.message);
    let eid: string | null = null;
    for (const c of data ?? []) if (c.secreto && await iguales(c.secreto, clave)) eid = c.empresa_id;
    if (!eid) return json({ error: "Clave no válida" }, 401);
    let aviso: unknown;
    try { aviso = await req.json(); } catch { return json({ error: "No es JSON" }, 400); }
    const { error: e2 } = await db.rpc("mkt_pago_entra", { eid, p_origen: "hotmart", p: leerHotmart(aviso) });
    if (e2) throw new Error(e2.message);
    return json({ ok: true });
  } catch (e) {
    console.error("mkt-cobros:", (e as Error).message); // sin datos del comprador
    return json({ error: "No se pudo guardar" }, 500);
  }
});
