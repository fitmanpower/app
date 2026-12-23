// Asistente de IA general de la app: está en todas las pantallas y puede hacer cualquier tarea con sus herramientas.
//   POST ?accion=hablar  {empresa, historial: Turno[], pantalla?: {id?, ruta, titulo}, herramientas?: [{nombre, descripcion, parametros}]}
//        La IA piensa y usa herramientas. Las de leer datos se hacen aquí mismo. Las que cambian algo, o las de la
//        pantalla (que se hacen en el navegador), vuelven como «pendientes»: el panel las enseña, la persona las aplica
//        (o no) y vuelve a llamar con los resultados. Devuelve {historial, pendientes?, parciales?, modelo}.
//   POST ?accion=aplicar {empresa, args}   aplica un cambio de datos (cambiar_datos) que la persona ha aprobado.
// Siempre con la sesión de quien habla (JWT): las reglas de la base de datos se aplican, solo su empresa y sus apartados.
// Despliegue con verify_jwt = false: la función valida la sesión ella misma.
import { createClient } from "npm:@supabase/supabase-js@2";
import { pensar, LimiteIA, type Herramienta, type Parte, type Turno } from "./modelo.ts";
import { aplicarCambio, ejecutarLectura, FalloDatos, HERRAMIENTAS_DATOS, prepararCambio, SOLO_LECTURA, type Quien } from "./datos.ts";
import { GUIAS, SISTEMA } from "./guias.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const admin = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });
class Fallo extends Error { constructor(m: string, public status = 400) { super(m); } }
// deno-lint-ignore no-explicit-any
type Any = any;

const TODOS = ["instagram", "embudos", "formularios", "mi_agenda", "calendarios", "conexiones", "clientes", "conversaciones", "conv_closer", "soporte", "crm_todos", "crm_setting", "crm_llamadas", "crm_clientes", "crm_grabaciones"];
const DE_PARTIDA: Record<string, string[]> = {
  closer: ["mi_agenda", "conv_closer", "crm_llamadas", "crm_grabaciones"],
  setter: ["calendarios", "mi_agenda", "conversaciones", "crm_setting"],
  marketing: ["instagram", "embudos", "formularios"],
  coach: ["mi_agenda", "soporte", "clientes", "crm_clientes", "crm_grabaciones"],
};

/** Quién habla: su sesión, su empresa, su nivel y sus apartados (como en la app). */
async function quien(req: Request, empresa: unknown): Promise<{ q: Quien; jwt: string }> {
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt || jwt.split(".").length !== 3) throw new Fallo("Sesión no válida", 401);
  const { data } = await admin.auth.getUser(jwt);
  const u = data?.user;
  if (!u) throw new Fallo("Sesión no válida", 401);
  if (typeof empresa !== "string") throw new Fallo("Falta la empresa");
  const { data: m } = await admin.from("mkt_miembros").select("rol,puesto,apartados").eq("empresa_id", empresa).eq("user_id", u.id).maybeSingle();
  if (!m) throw new Fallo("Sin permiso", 403);
  let aps: string[];
  if (m.rol === "admin") aps = TODOS;
  else if (Array.isArray(m.apartados) && m.apartados.length) aps = m.apartados;
  else {
    const { data: p } = m.puesto ? await admin.from("mkt_puestos").select("apartados").eq("empresa_id", empresa).eq("clave", m.puesto).maybeSingle() : { data: null };
    aps = p?.apartados ?? (m.puesto && DE_PARTIDA[m.puesto]) ?? (m.rol === "lector" ? ["mi_agenda"] : TODOS);
  }
  return { q: { uid: u.id, empresa, rol: m.rol, apartados: aps }, jwt };
}

/** Cliente de base de datos con la sesión de la persona (las reglas RLS se aplican). */
const comoPersona = (jwt: string) => createClient(URL_SB, ANON, { global: { headers: { Authorization: `Bearer ${jwt}` } }, auth: { persistSession: false } });

function validarHistorial(h: unknown): Turno[] {
  if (!Array.isArray(h) || !h.length) throw new Fallo("Escribe algo");
  if (JSON.stringify(h).length > 900_000) throw new Fallo("La conversación es muy larga: empieza una nueva (botón «Nueva»).");
  for (const t of h as Any[]) {
    if (!t || (t.rol !== "user" && t.rol !== "assistant") || !Array.isArray(t.partes)) throw new Fallo("Conversación no válida");
  }
  if ((h as Turno[])[h.length - 1].rol !== "user") throw new Fallo("Conversación no válida");
  return h as Turno[];
}

function herramientasPantalla(x: unknown): Herramienta[] {
  if (!Array.isArray(x)) return [];
  const reservadas = HERRAMIENTAS_DATOS.map((h) => h.nombre);
  return x.slice(0, 25).filter((h: Any) => h && typeof h.nombre === "string" && /^[a-z_][a-z0-9_]{1,60}$/.test(h.nombre) && !reservadas.includes(h.nombre)
    && typeof h.descripcion === "string" && h.parametros && typeof h.parametros === "object")
    .map((h: Any) => ({ nombre: h.nombre, descripcion: h.descripcion.slice(0, 2000), parametros: h.parametros }));
}

async function hablar(req: Request, b: Any) {
  const { q, jwt } = await quien(req, b.empresa);
  const db = comoPersona(jwt);
  const historial = validarHistorial(b.historial);
  const deCliente = herramientasPantalla(b.herramientas);
  const todas = [...HERRAMIENTAS_DATOS, ...deCliente];
  const pantalla = b.pantalla && typeof b.pantalla === "object" ? b.pantalla : {};
  const guia = typeof pantalla.id === "string" ? GUIAS[pantalla.id] : undefined;
  const sistema = SISTEMA + `\n\nQUIÉN TE HABLA: nivel ${q.rol === "admin" ? "administrador (ve y cambia todo)" : q.rol === "editor" ? "puede editar sus apartados" : "solo puede ver (no le propongas cambios de datos)"}; apartados que ve: ${q.apartados.join(", ")}. Fecha de hoy: ${new Date().toISOString().slice(0, 10)} (hora de España).`
    + (guia ? `\n\n${guia}` : "");

  // Cada llamada trabaja como mucho ~100 s (las funciones se cortan antes de 150 s). Si no ha terminado, devuelve
  // «seguir» y el panel vuelve a llamar con lo hecho hasta ahora: así una tarea larga no se queda a medias.
  const hasta = Date.now() + 100e3;
  const hechas = lecturasPrevias(historial);
  let modelo = "";
  for (let vuelta = 0; vuelta < 25 && Date.now() < hasta - 15e3; vuelta++) {
    const o = await pensar(admin, q.empresa, sistema, historial, todas);
    modelo = o.modelo;
    historial.push(o.turno);
    const llamadas = o.turno.partes.filter((p): p is Extract<Parte, { t: "llamada" }> => p.t === "llamada");
    if (!llamadas.length) return { historial, modelo };

    const parciales: Parte[] = [];
    const pendientes: Any[] = [];
    for (const l of llamadas) {
      try {
        if (SOLO_LECTURA.includes(l.nombre)) {
          // La misma consulta otra vez: no se repite, se le recuerda que ya la tiene (es lo que hacía dar vueltas).
          const k = claveLectura(l.nombre, l.args), ya = hechas.get(k);
          if (ya !== undefined && ya >= 1) {
            hechas.set(k, ya + 1);
            parciales.push({ t: "resultado", id: l.id, nombre: l.nombre, error: true,
              datos: "Ya hiciste exactamente esta consulta y tienes su resultado más arriba. No la repitas: usa ese resultado y sigue con la tarea (contesta, propón el cambio o pregunta a la persona)." });
            continue;
          }
          hechas.set(k, 1);
          parciales.push({ t: "resultado", id: l.id, nombre: l.nombre, datos: await ejecutarLectura(admin, db, q, l.nombre, l.args) });
        }
        else if (l.nombre === "cambiar_datos") pendientes.push({ ...l, servidor: true, vista: await prepararCambio(admin, db, q, l.args) });
        else if (deCliente.some((h) => h.nombre === l.nombre)) pendientes.push(l);
        else parciales.push({ t: "resultado", id: l.id, nombre: l.nombre, datos: `No existe la herramienta ${l.nombre} en esta pantalla. Las que hay: ${todas.map((h) => h.nombre).join(", ")}.`, error: true });
      } catch (e) {
        parciales.push({ t: "resultado", id: l.id, nombre: l.nombre, datos: (e as Error).message, error: true });
      }
    }
    if (pendientes.length) return { historial, pendientes, parciales, modelo };
    // Tras varios pasos sin terminar, un recordatorio de que cierre (sin él algunos modelos siguen consultando sin fin).
    const pasos = pasosSeguidos(historial);
    if (pasos >= 6 && pasos % 3 === 0) parciales.push({ t: "texto", oculto: true, texto: `(Nota del sistema: llevas ${pasos} pasos con herramientas en esta petición. Si ya tienes lo necesario, hazlo o contesta ya; si te falta algo que solo sabe la persona, pregúntaselo. No sigas consultando lo mismo.)` });
    historial.push({ rol: "user", partes: parciales });
  }
  return { historial, modelo, seguir: true };
}

const claveLectura = (nombre: string, args: unknown) => nombre + ":" + JSON.stringify(args ?? {}, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));

/** Consultas ya hechas desde el último mensaje escrito por la persona (para no repetirlas). */
function lecturasPrevias(h: Turno[]): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = h.length - 1; i >= 0; i--) {
    const t = h[i];
    if (t.rol === "user" && t.partes.some((p) => (p.t === "texto" && !p.oculto) || (p.t === "resultado" && !SOLO_LECTURA.includes(p.nombre)))) break; // tras un cambio se puede volver a mirar
    if (t.rol === "assistant") for (const p of t.partes) if (p.t === "llamada" && SOLO_LECTURA.includes(p.nombre)) m.set(claveLectura(p.nombre, p.args), 1);
  }
  return m;
}

/** Turnos de la IA con herramientas desde el último mensaje escrito por la persona. */
function pasosSeguidos(h: Turno[]): number {
  let n = 0;
  for (let i = h.length - 1; i >= 0; i--) {
    const t = h[i];
    if (t.rol === "user" && t.partes.some((p) => p.t === "texto" && !p.oculto)) break;
    if (t.rol === "assistant" && t.partes.some((p) => p.t === "llamada")) n++;
  }
  return n;
}

async function aplicar(req: Request, b: Any) {
  const { q, jwt } = await quien(req, b.empresa);
  return await aplicarCambio(admin, comoPersona(jwt), q, b.args);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resp({ error: "Método no permitido" }, 405);
  const accion = new URL(req.url).searchParams.get("accion");
  const b = await req.json().catch(() => ({}));
  try {
    switch (accion) {
      case "hablar": return resp(await hablar(req, b));
      case "aplicar": return resp(await aplicar(req, b));
      default: return resp({ error: "Acción desconocida" }, 404);
    }
  } catch (e) {
    if (e instanceof Fallo) return resp({ error: e.message }, e.status);
    if (e instanceof FalloDatos) return resp({ error: e.message }, 400);
    if (e instanceof LimiteIA) return resp({ error: e.message }, 429);
    console.error(e);
    return resp({ error: (e as Error).message || "Error" }, 500);
  }
});
