// Permiso por apartado para las funciones: lo decide la base de datos (mkt_edita), con la sesión de quien llama, igual que en las tablas y en la app.
// Si lo cambias aquí, cópialo a cada función con `npm run copiar-permisos`.

/** Quien puede cambiar cosas en los chats (los mismos apartados que en mkt_personas). */
export const CHATS = ["crm_todos", "crm_setting", "crm_llamadas", "crm_clientes", "conversaciones", "conv_closer", "soporte", "formularios"];

/** Si quien llama edita alguno de esos apartados en esa empresa (un administrador, siempre). Sin sesión, no. Si no se puede comprobar, error: nunca se da por bueno. */
export async function edita(req: Request, eid: string, apartados: string[]): Promise<boolean> {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (jwt.split(".").length !== 3 || !/^[0-9a-f-]{36}$/i.test(String(eid ?? ""))) return false;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/mkt_edita`, {
    method: "POST", headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, authorization: `Bearer ${jwt}`, "content-type": "application/json" },
    body: JSON.stringify({ eid, aps: apartados }), signal: AbortSignal.timeout(10_000),
  });
  if (r.status === 401 || r.status === 403) return false;
  if (!r.ok) throw new Error("No se han podido comprobar tus permisos. Prueba otra vez en un momento");
  return (await r.json()) === true;
}
