// API de la app para otras IAs o programas (p. ej. Grok), con una clave creada en Configuración → Claves API.
// La clave va en la cabecera «Authorization: Bearer fmp_…» (o «x-api-key», o ?clave= en lecturas y en /mcp, para conectores como Grok).
//
//   GET    /                          qué puede hacer esta clave: tablas, columnas, rutas (empieza por aquí)
//   GET    /tablas/<tabla>            leer filas. ?select=a,b  ?limit=100 (máx 1000)  ?offset=0  ?order=col.desc
//                                     filtros estilo PostgREST: ?col=eq.valor (eq neq gt gte lt lte like ilike is in)
//   POST   /tablas/<tabla>            crear filas (cuerpo: objeto o lista). ?upsert=true para crear o actualizar     [escribir]
//   PATCH  /tablas/<tabla>?filtros    cambiar las filas que cumplan los filtros (cuerpo: campos)                  [escribir]
//   DELETE /tablas/<tabla>?filtros    borrar las filas que cumplan los filtros (máx 100)                          [escribir]
//   GET    /codigo/arbol              lista de archivos del repositorio de la app                                 [código]
//   GET    /codigo/archivo?ruta=…     contenido de un archivo (?ref=rama)                                          [código]
//   GET    /codigo/prs                propuestas de cambio abiertas                                                [código]
//   POST   /codigo/cambio             proponer un cambio: crea una rama grok/… y una PR, nunca toca main           [código]
//                                     cuerpo {titulo, descripcion, archivos:[{ruta, contenido} | {ruta, borrar:true}], rama?}
//   POST   /mcp                       lo mismo como servidor MCP (JSON-RPC) para clientes que lo soporten
//
// Siempre limitado a la empresa de la clave. Nunca da acceso a credenciales, usuarios ni a las tablas antiguas del CRM.
// Despliegue con verify_jwt = false: la función valida la clave.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const BASE = Deno.env.get("SUPABASE_URL")! + "/functions/v1/mkt-api";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS", "access-control-allow-headers": "authorization, content-type, x-api-key, mcp-session-id, mcp-protocol-version" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b, null, 1), { status, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });

class Fallo extends Error { constructor(public status: number, m: string) { super(m); } }

// ───── Qué tablas se ven y cuáles se pueden cambiar ─────
const LEER = ["mkt_agendas", "mkt_citas", "mkt_clics", "mkt_conexiones", "mkt_conv_msgs", "mkt_embudo_dia", "mkt_embudo_ediciones", "mkt_embudos",
  "mkt_empresas", "mkt_enlaces", "mkt_equipo", "mkt_excluidos", "mkt_formularios", "mkt_ig_comentarios", "mkt_ig_cuenta_dia", "mkt_ig_cuentas",
  "mkt_ig_media", "mkt_ig_media_dia", "mkt_ig_seguidores_dia", "mkt_lead_magnets", "mkt_leads", "mkt_lm_casos", "mkt_peticiones", "mkt_piezas", "mkt_toques", "mkt_wa_dia"];
const ESCRIBIR = ["mkt_piezas", "mkt_lead_magnets", "mkt_lm_casos", "mkt_embudos", "mkt_embudo_ediciones", "mkt_agendas", "mkt_formularios", "mkt_enlaces", "mkt_excluidos", "mkt_wa_dia"];
const OCULTAS: Record<string, string[]> = { mkt_equipo: ["google", "token_google"], mkt_citas: ["token"], mkt_conexiones: ["cfg"] };
const DESC: Record<string, string> = {
  mkt_piezas: "Calendario de contenidos: cada reel/post/story planificado o publicado, con sus métricas",
  mkt_ig_media: "Publicaciones de Instagram sincronizadas desde Meta, con métricas y análisis de IA",
  mkt_ig_media_dia: "Métricas diarias de cada publicación", mkt_ig_cuentas: "Cuentas de Instagram conectadas",
  mkt_ig_cuenta_dia: "Métricas diarias de la cuenta (visitas al perfil, alcance…)", mkt_ig_seguidores_dia: "Seguidores por día",
  mkt_ig_comentarios: "Comentarios de Instagram (quién y qué palabra clave)", mkt_leads: "Leads de Instagram: una fila por conversación con cada paso del embudo",
  mkt_conv_msgs: "Mensajes de DM (solo quién, cuándo y qué paso marcan; nunca el texto). Muy grande: filtra siempre",
  mkt_peticiones: "Peticiones de CTA (palabra clave) y su avance hasta agenda", mkt_toques: "Contactos de un lead con una publicación",
  mkt_embudo_dia: "Embudo diario agregado por fuente", mkt_embudos: "Embudos definidos (webinar…) y sus métricas", mkt_embudo_ediciones: "Ediciones de cada embudo con sus valores",
  mkt_agendas: "Calendarios de reserva de llamadas", mkt_citas: "Citas reservadas", mkt_formularios: "Formularios de cualificación", mkt_equipo: "Personas del equipo de ventas y su horario",
  mkt_lead_magnets: "Lead magnets por CTA",
  mkt_lm_casos: "Casos de éxito reales para los lead magnets. Lo que se escribe por la API entra siempre sin permiso (autorizado = false): lo confirma una persona en la app", mkt_enlaces: "Enlaces cortos con contador", mkt_clics: "Clics en enlaces cortos", mkt_excluidos: "Usuarios o palabras excluidas de las métricas",
  mkt_wa_dia: "Grupo de WhatsApp de cada edición de embudo, por día: entradas y salidas de ese día y miembros al final. Clave (edicion_id, fecha). Lo rellena Sendflow; lo escrito por la API (fuente 'api') no se pisa",
  mkt_conexiones: "Estado de las conexiones con herramientas externas", mkt_empresas: "La empresa: pasos del proceso, listas, plantilla semanal, ajustes del perfil",
};
const campoEmpresa = (t: string) => (t === "mkt_empresas" ? "id" : "empresa_id");

type Clave = { id: string; empresa_id: string; nombre: string; escribir: boolean; codigo: boolean };

async function autenticar(req: Request, url: URL): Promise<Clave> {
  const h = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || req.headers.get("x-api-key") || (req.method === "GET" || /\/mcp\/?$/.test(url.pathname) ? url.searchParams.get("clave") : null);
  if (!h || !h.startsWith("fmp_")) throw new Fallo(401, "Falta la clave API (cabecera Authorization: Bearer fmp_…)");
  const huella = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(h)))).map((b) => b.toString(16).padStart(2, "0")).join("");
  const { data } = await db.from("mkt_api_claves").select("id,empresa_id,nombre,escribir,codigo,revocada_at").eq("huella", huella).maybeSingle();
  if (!data || data.revocada_at) throw new Fallo(401, "Clave API no válida o revocada");
  db.rpc("mkt_api_uso", { p_id: data.id }).then(() => {}, () => {});
  return data as Clave;
}
const registrar = (c: Clave, accion: string, detalle: Record<string, unknown>) =>
  db.from("mkt_api_registro").insert({ clave_id: c.id, empresa_id: c.empresa_id, accion, detalle }).then(() => {}, () => {});

let columnasCache: Record<string, { columna: string; tipo: string }[]> | null = null;
async function columnas() {
  if (columnasCache) return columnasCache;
  const { data, error } = await db.rpc("mkt_api_columnas");
  if (error) throw new Fallo(500, error.message);
  const m: Record<string, { columna: string; tipo: string }[]> = {};
  for (const r of data as { tabla: string; columna: string; tipo: string }[]) if (!(OCULTAS[r.tabla] ?? []).includes(r.columna)) (m[r.tabla] ??= []).push({ columna: r.columna, tipo: r.tipo });
  return (columnasCache = m);
}

// ───── Tablas ─────
const OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in"];
type Filtros = Record<string, string>;

async function comprobarTabla(t: string, escribir: boolean, c: Clave) {
  if (!LEER.includes(t)) throw new Fallo(404, `Tabla no disponible: ${t}. Disponibles: ${LEER.join(", ")}`);
  if (escribir && !c.escribir) throw new Fallo(403, "Esta clave es de solo lectura");
  if (escribir && !ESCRIBIR.includes(t)) throw new Fallo(403, `La tabla ${t} es de solo lectura por la API. Se pueden cambiar: ${ESCRIBIR.join(", ")}`);
  return (await columnas())[t]?.map((x) => x.columna) ?? [];
}
function aplicarFiltros(q: any, t: string, cols: string[], f: Filtros) {
  for (const [k, v] of Object.entries(f)) {
    if (!cols.includes(k)) throw new Fallo(400, `Columna desconocida en ${t}: ${k}`);
    const i = v.indexOf("."), op = i > 0 ? v.slice(0, i) : "eq", val = i > 0 ? v.slice(i + 1) : v;
    if (!OPS.includes(op)) throw new Fallo(400, `Operador no válido: ${op}. Usa ${OPS.join(", ")}`);
    if (op === "in") q = q.in(k, val.replace(/^\(|\)$/g, "").split(",").map((s) => s.trim()));
    else if (op === "is") q = q.is(k, val === "null" ? null : val === "true");
    else q = q[op](k, val);
  }
  return q;
}
function elegirSelect(t: string, cols: string[], select?: string | null) {
  if (!select || select === "*") return cols.join(",");
  const pedidas = select.split(",").map((s) => s.trim()).filter(Boolean);
  for (const p of pedidas) if (!cols.includes(p)) throw new Fallo(400, `Columna desconocida o no disponible en ${t}: ${p}`);
  return pedidas.join(",");
}

async function leerTabla(c: Clave, t: string, o: { select?: string | null; filtros?: Filtros; order?: string | null; limit?: number; offset?: number }) {
  const cols = await comprobarTabla(t, false, c);
  const limit = Math.min(Math.max(Number(o.limit) || 100, 1), 1000), offset = Math.max(Number(o.offset) || 0, 0);
  let q = db.from(t).select(elegirSelect(t, cols, o.select), { count: "estimated" }).eq(campoEmpresa(t), c.empresa_id);
  q = aplicarFiltros(q, t, cols, o.filtros ?? {});
  if (o.order) for (const p of o.order.split(",")) {
    const [col, dir] = p.split(".");
    if (!cols.includes(col)) throw new Fallo(400, `No se puede ordenar por ${col}`);
    q = q.order(col, { ascending: dir !== "desc", nullsFirst: false });
  }
  const { data, error, count } = await q.range(offset, offset + limit - 1);
  if (error) throw new Fallo(400, error.message);
  return { tabla: t, total: count, desde: offset, filas: data };
}

async function escribirTabla(c: Clave, t: string, modo: "crear" | "cambiar" | "borrar", o: { filtros?: Filtros; cuerpo?: any; upsert?: boolean }) {
  const cols = await comprobarTabla(t, true, c), ce = campoEmpresa(t);
  const limpiar = (r: Record<string, unknown>): Record<string, unknown> => {
    if (!r || typeof r !== "object" || Array.isArray(r)) throw new Fallo(400, "Cada fila debe ser un objeto");
    for (const k of Object.keys(r)) if (!cols.includes(k)) throw new Fallo(400, `Columna desconocida en ${t}: ${k}`);
    // Un caso de éxito solo se usa si una persona confirma en la app que hay permiso; si la API lo cambia, hay que confirmarlo otra vez.
    if (t === "mkt_lm_casos") return { ...r, autorizado: false, [ce]: c.empresa_id };
    // En mkt_wa_dia, lo escrito por la API queda marcado para que la sincronización de Sendflow no lo pise.
    return t === "mkt_wa_dia" ? { fuente: "api", ...r, [ce]: c.empresa_id, updated_at: new Date().toISOString() } : { ...r, [ce]: c.empresa_id };
  };
  let res;
  if (modo === "crear") {
    const filas = (Array.isArray(o.cuerpo) ? o.cuerpo : [o.cuerpo]).map(limpiar);
    if (filas.length > 500) throw new Fallo(400, "Máximo 500 filas por llamada");
    // Con upsert, que no pise filas de otra empresa que compartan id/slug.
    const pk = cols.includes("id") ? "id" : cols.includes("slug") ? "slug" : null;
    const ids = pk ? filas.map((f) => f[pk]).filter((v) => v != null) : [];
    const eds = cols.includes("edicion_id") ? [...new Set(filas.map((f) => f.edicion_id).filter((v) => v != null))] : [];
    if (eds.length) {
      const { count } = await db.from("mkt_embudo_ediciones").select("id", { count: "exact", head: true }).in("id", eds as string[]).eq("empresa_id", c.empresa_id);
      if ((count ?? 0) < eds.length) throw new Fallo(400, "Alguna edicion_id no existe o no es de esta empresa");
    }
    if (o.upsert && ids.length) {
      const { count } = await db.from(t).select("*", { count: "exact", head: true }).in(pk!, ids as string[]).neq(ce, c.empresa_id);
      if (count) throw new Fallo(409, `Algún ${pk} ya existe y no es de esta empresa`);
    }
    res = await (o.upsert ? db.from(t).upsert(filas) : db.from(t).insert(filas)).select();
  } else {
    if (!o.filtros || !Object.keys(o.filtros).length) throw new Fallo(400, "Pon al menos un filtro (p. ej. ?id=eq.123) para no cambiar toda la tabla");
    let q: any;
    if (modo === "cambiar") {
      const cambios = limpiar(o.cuerpo); delete (cambios as any)[ce];
      q = db.from(t).update(cambios);
    } else {
      const { count } = await aplicarFiltros(db.from(t).select("*", { count: "exact", head: true }).eq(ce, c.empresa_id), t, cols, o.filtros);
      if ((count ?? 0) > 100) throw new Fallo(400, `Ese filtro borraría ${count} filas; máximo 100 por llamada`);
      q = db.from(t).delete();
    }
    res = await aplicarFiltros(q.eq(ce, c.empresa_id), t, cols, o.filtros).select();
  }
  if (res.error) throw new Fallo(400, res.error.message);
  const n = res.data?.length ?? 0;
  registrar(c, `${modo} ${t}`, { filas: n, filtros: o.filtros ?? null, ejemplo: modo === "borrar" ? res.data?.slice(0, 3) : (Array.isArray(o.cuerpo) ? o.cuerpo.slice(0, 2) : o.cuerpo) });
  return { tabla: t, [modo === "crear" ? "creadas" : modo === "cambiar" ? "cambiadas" : "borradas"]: n, filas: res.data };
}

// ───── Código (GitHub) ─────
async function github(c: Clave) {
  if (!c.codigo) throw new Fallo(403, "Esta clave no tiene acceso al código");
  const { data } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", c.empresa_id).eq("herramienta", "github").maybeSingle();
  if (!data) throw new Fallo(409, "Falta conectar GitHub: en la app, Configuración → Claves API → «Token de GitHub»");
  const repo = (data.datos?.repo as string) || "fitmanpower/app", rama = (data.datos?.rama as string) || "main";
  const gh = async (ruta: string, init?: RequestInit) => {
    const r = await fetch(`https://api.github.com/repos/${repo}${ruta}`, { ...init, headers: { authorization: `Bearer ${data.secreto}`, accept: "application/vnd.github+json", "user-agent": "fitmanpower-app", "content-type": "application/json", ...(init?.headers ?? {}) } });
    const j = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw new Fallo(r.status === 404 ? 404 : 502, `GitHub: ${j?.message ?? r.status}`);
    return j;
  };
  return { gh, repo, rama };
}
async function arbol(c: Clave, ref?: string | null) {
  const { gh, repo, rama } = await github(c);
  const j = await gh(`/git/trees/${encodeURIComponent(ref || rama)}?recursive=1`);
  return { repo, ref: ref || rama, archivos: j.tree.filter((x: any) => x.type === "blob").map((x: any) => ({ ruta: x.path, bytes: x.size })) };
}
async function archivo(c: Clave, ruta: string, ref?: string | null) {
  if (!ruta) throw new Fallo(400, "Falta ?ruta=");
  const { gh, rama } = await github(c);
  const j = await gh(`/contents/${ruta.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref || rama)}`);
  if (Array.isArray(j)) return { ruta, carpeta: j.map((x: any) => ({ nombre: x.name, tipo: x.type })) };
  const bytes = Uint8Array.from(atob(j.content.replace(/\n/g, "")), (ch) => ch.charCodeAt(0));
  return { ruta, ref: ref || rama, contenido: new TextDecoder().decode(bytes) };
}
async function prs(c: Clave) {
  const { gh } = await github(c);
  const j = await gh(`/pulls?state=open&per_page=50`);
  return { abiertas: j.map((p: any) => ({ numero: p.number, titulo: p.title, rama: p.head.ref, url: p.html_url, creada: p.created_at })) };
}
async function cambio(c: Clave, b: any) {
  const { gh, repo, rama } = await github(c);
  if (!b?.titulo || !Array.isArray(b.archivos) || !b.archivos.length) throw new Fallo(400, "Cuerpo: {titulo, descripcion, archivos:[{ruta, contenido} | {ruta, borrar:true}], rama?}");
  if (b.archivos.length > 50) throw new Fallo(400, "Máximo 50 archivos por cambio");
  for (const a of b.archivos) {
    if (typeof a.ruta !== "string" || !a.ruta || a.ruta.startsWith("/") || a.ruta.includes("..") || a.ruta.startsWith(".git/")) throw new Fallo(400, `Ruta no válida: ${a.ruta}`);
    if (/^\.github\//.test(a.ruta)) throw new Fallo(403, "No se pueden cambiar los flujos de GitHub (.github/) desde la API");
    if (!a.borrar && typeof a.contenido !== "string") throw new Fallo(400, `Falta contenido en ${a.ruta}`);
  }
  // Rama: una existente grok/… para seguir con una propuesta, o una nueva desde main.
  let destino = typeof b.rama === "string" && b.rama ? b.rama : "";
  if (destino && !destino.startsWith("grok/")) throw new Fallo(400, "Solo se puede escribir en ramas grok/… (nunca en main)");
  const nueva = !destino;
  if (nueva) destino = `grok/${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}-${String(b.titulo).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}`;
  const base = await gh(`/git/ref/heads/${nueva ? rama : destino}`);
  const padre = base.object.sha, commitPadre = await gh(`/git/commits/${padre}`);
  const tree = await gh(`/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: commitPadre.tree.sha, tree: b.archivos.map((a: any) => a.borrar ? { path: a.ruta, mode: "100644", type: "blob", sha: null } : { path: a.ruta, mode: "100644", type: "blob", content: a.contenido }) }) });
  const commit = await gh(`/git/commits`, { method: "POST", body: JSON.stringify({ message: `${b.titulo}\n\nPropuesto por la clave API «${c.nombre}».`, tree: tree.sha, parents: [padre] }) });
  if (nueva) await gh(`/git/refs`, { method: "POST", body: JSON.stringify({ ref: `refs/heads/${destino}`, sha: commit.sha }) });
  else await gh(`/git/refs/heads/${destino}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha }) });
  let pr: any;
  if (nueva) pr = await gh(`/pulls`, { method: "POST", body: JSON.stringify({ title: b.titulo, head: destino, base: rama, body: `${b.descripcion ?? ""}\n\n---\n_Propuesto por la clave API «${c.nombre}» de la app. Revísalo antes de fusionar._` }) });
  else pr = (await gh(`/pulls?state=open&head=${repo.split("/")[0]}:${destino}`))[0];
  registrar(c, "codigo cambio", { rama: destino, pr: pr?.html_url, archivos: b.archivos.map((a: any) => a.ruta) });
  return { rama: destino, commit: commit.sha, pr: pr ? { numero: pr.number, url: pr.html_url } : null, nota: "El cambio queda en una propuesta (PR). Carlos la revisa y la fusiona; al fusionar se publica sola." };
}

// ───── Descripción ─────
async function info(c: Clave) {
  const cols = await columnas();
  const { data: e } = await db.from("mkt_empresas").select("nombre").eq("id", c.empresa_id).maybeSingle();
  return {
    app: "FITMANPOWER (team.fitmanpower.com)", empresa: e?.nombre, clave: c.nombre,
    permisos: { leer: true, escribir: c.escribir, codigo: c.codigo },
    base: BASE,
    rutas: {
      "GET /tablas/<tabla>": "leer. ?select=a,b ?limit=100 (máx 1000) ?offset=0 ?order=col.desc y filtros ?col=op.valor (eq neq gt gte lt lte like ilike is in)",
      ...(c.escribir ? { "POST /tablas/<tabla>": "crear (cuerpo objeto o lista; ?upsert=true)", "PATCH /tablas/<tabla>?filtros": "cambiar", "DELETE /tablas/<tabla>?filtros": "borrar (máx 100)" } : {}),
      ...(c.codigo ? { "GET /codigo/arbol": "archivos del repo", "GET /codigo/archivo?ruta=…": "un archivo", "GET /codigo/prs": "propuestas abiertas", "POST /codigo/cambio": "{titulo, descripcion, archivos:[{ruta, contenido}|{ruta, borrar:true}], rama?} → crea PR, nunca toca main" } : {}),
      "POST /mcp": "las mismas funciones como servidor MCP",
    },
    stack: "Next.js 16 (React, solo cliente) en Vercel + Supabase (Postgres con RLS, Edge Functions en Deno: mkt-ig-sync, mkt-conv-sync, mkt-embudo-sync, mkt-agenda, mkt-conexiones, mkt-ia-*). Código: src/marketing, src/ventas, src/configuracion; migraciones en supabase/migrations.",
    tablas: LEER.map((t) => ({ tabla: t, descripcion: DESC[t] ?? "", escribible: c.escribir && ESCRIBIR.includes(t), columnas: (cols[t] ?? []).map((x) => `${x.columna}:${x.tipo}`) })),
  };
}

// ───── MCP (JSON-RPC sobre HTTP) ─────
const s = (d: string) => ({ type: "string", description: d });
function herramientas(c: Clave) {
  const h: any[] = [
    { name: "info", description: "Qué hay en la app: tablas, columnas, permisos de esta clave y stack técnico. Llámala primero.", inputSchema: { type: "object", properties: {} } },
    { name: "leer_tabla", description: "Leer filas de una tabla de la app (siempre de esta empresa).", inputSchema: { type: "object", required: ["tabla"], properties: { tabla: s("p. ej. mkt_piezas"), select: s("columnas separadas por comas"), filtros: { type: "object", description: "{columna: 'op.valor'} con op eq neq gt gte lt lte like ilike is in", additionalProperties: { type: "string" } }, order: s("col.desc"), limit: { type: "number" }, offset: { type: "number" } } } },
  ];
  if (c.escribir) h.push(
    { name: "crear_filas", description: `Crear (o actualizar con upsert) filas. Tablas: ${ESCRIBIR.join(", ")}`, inputSchema: { type: "object", required: ["tabla", "filas"], properties: { tabla: s("tabla"), filas: { type: "array", items: { type: "object" } }, upsert: { type: "boolean" } } } },
    { name: "cambiar_filas", description: "Cambiar campos de las filas que cumplan los filtros.", inputSchema: { type: "object", required: ["tabla", "filtros", "cambios"], properties: { tabla: s("tabla"), filtros: { type: "object", additionalProperties: { type: "string" } }, cambios: { type: "object" } } } },
    { name: "borrar_filas", description: "Borrar filas que cumplan los filtros (máx 100).", inputSchema: { type: "object", required: ["tabla", "filtros"], properties: { tabla: s("tabla"), filtros: { type: "object", additionalProperties: { type: "string" } } } } },
  );
  if (c.codigo) h.push(
    { name: "codigo_arbol", description: "Lista de archivos del repositorio de la app.", inputSchema: { type: "object", properties: { ref: s("rama (por defecto main)") } } },
    { name: "codigo_archivo", description: "Leer un archivo del repositorio.", inputSchema: { type: "object", required: ["ruta"], properties: { ruta: s("p. ej. src/marketing/vistas/Hoy.tsx"), ref: s("rama") } } },
    { name: "codigo_prs", description: "Propuestas de cambio (PR) abiertas.", inputSchema: { type: "object", properties: {} } },
    { name: "proponer_cambio", description: "Proponer cambios de código: crea una rama grok/… y una PR para que Carlos la revise. Nunca toca main. Pasa rama para añadir cambios a una propuesta existente.", inputSchema: { type: "object", required: ["titulo", "archivos"], properties: { titulo: s("título"), descripcion: s("qué cambia y por qué"), rama: s("rama grok/… existente (opcional)"), archivos: { type: "array", items: { type: "object", required: ["ruta"], properties: { ruta: s("ruta"), contenido: s("contenido completo nuevo"), borrar: { type: "boolean" } } } } } } },
  );
  return h;
}
async function llamar(c: Clave, n: string, a: any) {
  switch (n) {
    case "info": return info(c);
    case "leer_tabla": return leerTabla(c, a.tabla, a);
    case "crear_filas": return escribirTabla(c, a.tabla, "crear", { cuerpo: a.filas, upsert: a.upsert });
    case "cambiar_filas": return escribirTabla(c, a.tabla, "cambiar", { filtros: a.filtros, cuerpo: a.cambios });
    case "borrar_filas": return escribirTabla(c, a.tabla, "borrar", { filtros: a.filtros });
    case "codigo_arbol": return arbol(c, a.ref);
    case "codigo_archivo": return archivo(c, a.ruta, a.ref);
    case "codigo_prs": return prs(c);
    case "proponer_cambio": return cambio(c, a);
  }
  throw new Fallo(404, `Herramienta desconocida: ${n}`);
}
async function mcp(c: Clave, m: any) {
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: m.id, result });
  switch (m.method) {
    case "initialize": return ok({ protocolVersion: m.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "fitmanpower-app", version: "1.0.0" }, instructions: "API de la app FITMANPOWER. Llama primero a la herramienta info." });
    case "ping": return ok({});
    case "tools/list": return ok({ tools: herramientas(c) });
    case "tools/call":
      try { return ok({ content: [{ type: "text", text: JSON.stringify(await llamar(c, m.params?.name, m.params?.arguments ?? {})) }] }); }
      catch (e) { return ok({ content: [{ type: "text", text: (e as Error).message }], isError: true }); }
  }
  return { jsonrpc: "2.0", id: m.id, error: { code: -32601, message: `Método no soportado: ${m.method}` } };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  const ruta = url.pathname.replace(/^.*\/mkt-api/, "").replace(/\/+$/, "") || "/";
  try {
    const c = await autenticar(req, url);
    const cuerpo = ["POST", "PATCH"].includes(req.method) ? await req.json().catch(() => { throw new Fallo(400, "El cuerpo debe ser JSON"); }) : null;

    if (ruta === "/mcp" && req.method === "POST") {
      if (Array.isArray(cuerpo)) {
        const r = (await Promise.all(cuerpo.map((m) => (m.id === undefined ? null : mcp(c, m))))).filter(Boolean);
        return r.length ? json(r) : new Response(null, { status: 202, headers: CORS });
      }
      if (cuerpo?.id === undefined) return new Response(null, { status: 202, headers: CORS });
      return json(await mcp(c, cuerpo));
    }
    if (ruta === "/mcp") return json({ error: "Usa POST para MCP" }, 405);
    if (ruta === "/" && req.method === "GET") return json(await info(c));

    const mt = ruta.match(/^\/tablas\/([a-z0-9_]+)$/);
    if (mt) {
      const t = mt[1], filtros: Filtros = {};
      for (const [k, v] of url.searchParams) if (!["select", "limit", "offset", "order", "clave", "upsert"].includes(k)) filtros[k] = v;
      if (req.method === "GET") return json(await leerTabla(c, t, { select: url.searchParams.get("select"), filtros, order: url.searchParams.get("order"), limit: Number(url.searchParams.get("limit")), offset: Number(url.searchParams.get("offset")) }));
      if (req.method === "POST") return json(await escribirTabla(c, t, "crear", { cuerpo, upsert: url.searchParams.get("upsert") === "true" }), 201);
      if (req.method === "PATCH") return json(await escribirTabla(c, t, "cambiar", { filtros, cuerpo }));
      if (req.method === "DELETE") return json(await escribirTabla(c, t, "borrar", { filtros }));
    }
    if (ruta === "/codigo/arbol" && req.method === "GET") return json(await arbol(c, url.searchParams.get("ref")));
    if (ruta === "/codigo/archivo" && req.method === "GET") return json(await archivo(c, url.searchParams.get("ruta") ?? "", url.searchParams.get("ref")));
    if (ruta === "/codigo/prs" && req.method === "GET") return json(await prs(c));
    if (ruta === "/codigo/cambio" && req.method === "POST") return json(await cambio(c, cuerpo), 201);
    throw new Fallo(404, `Ruta desconocida: ${req.method} ${ruta}. Haz GET / para ver las rutas.`);
  } catch (e) {
    const st = e instanceof Fallo ? e.status : 500;
    return json({ error: (e as Error).message }, st);
  }
});
