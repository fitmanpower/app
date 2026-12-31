// Permisos por puesto: cada usuario tiene un puesto y todos los del mismo puesto ven lo mismo y tienen el mismo permiso.
// Los puestos los crea el admin en Configuración › Usuarios (tabla mkt_puestos); PUESTOS son los de partida.
// El nivel (admin / editor / lector) dice si puede cambiar cosas; los apartados, qué partes de la app ve.
import { supabase } from "@/lib/supabase";

export type Apartado = { k: string; t: string; rutas: string[] };
export const APARTADOS: Apartado[] = [
  { k: "instagram", t: "Instagram", rutas: ["/marketing/instagram", "/marketing/hoy", "/marketing/planificar", "/marketing/perfil", "/marketing/contenidos", "/marketing/stories", "/marketing/lead-magnets"] },
  { k: "embudos", t: "Embudos (webinar…)", rutas: ["/marketing/embudos"] },
  { k: "anuncios", t: "Anuncios (Meta Ads)", rutas: ["/marketing/anuncios"] },
  { k: "comunidades", t: "Comunidades de WhatsApp", rutas: ["/comunidades"] },
  { k: "emails", t: "Emails (newsletter y secuencias)", rutas: ["/emails"] },
  { k: "formularios", t: "Formularios (selección, tests…)", rutas: ["/formularios"] },
  { k: "landings", t: "Landings (páginas de captación)", rutas: ["/landings"] },
  { k: "salas", t: "Clases en directo (sala propia)", rutas: ["/salas"] },
  { k: "mi_agenda", t: "Mi agenda", rutas: ["/ventas/mi-agenda"] },
  { k: "calendarios", t: "Calendarios", rutas: ["/ventas"] },
  { k: "conexiones", t: "Conexiones", rutas: ["/configuracion/conexiones"] },
  { k: "clientes", t: "Planificador clientes", rutas: ["/clientes"] },
  // Conversaciones por puesto: Setting (chats individuales), Closer (solo quien ha agendado) y Servicio › Soporte (grupos con clientas).
  { k: "conversaciones", t: "Setting · Conversaciones", rutas: ["/conversaciones"] },
  { k: "conv_closer", t: "Closer · Llamadas de venta", rutas: ["/closer"] },
  { k: "soporte", t: "Servicio · Soporte", rutas: ["/servicio/soporte", "/servicio/precios"] },
  // Renovaciones: el coach ve cuánto les queda a sus clientas; con «de todo el equipo» (head coach, CEO), las de todos. El filtro lo hace mkt_renovaciones.
  { k: "renovaciones", t: "Servicio · Renovaciones (sus clientas)", rutas: ["/servicio/renovaciones"] },
  { k: "renovaciones_todas", t: "Servicio · Renovaciones de todo el equipo", rutas: ["/servicio/renovaciones"] },
  // Productos: definir lo que se vende y sus formas de pago. Los precios y enlaces los ve el closer en Llamadas de venta y el coach en Servicio.
  { k: "productos", t: "Productos (definir programas y formas de pago)", rutas: ["/productos"] },
  // Contratos: enviarlos y ver cómo van. Cada closer ve los de sus ventas; las plantillas y los avisos los cambia quien tiene «Productos».
  { k: "contratos", t: "Contratos y onboarding (sus clientes)", rutas: ["/productos/contratos", "/productos/onboarding"] },
  // CRM: cada puesto ve su parte (la ficha de la persona, /crm/persona, la ve quien tenga cualquiera de las cuatro).
  { k: "crm_todos", t: "CRM · Todos", rutas: ["/crm/todos"] },
  { k: "crm_setting", t: "CRM · Setting", rutas: ["/crm/setting"] },
  { k: "crm_llamadas", t: "CRM · Llamadas", rutas: ["/crm/llamadas"] },
  { k: "crm_clientes", t: "CRM · Clientes (coach)", rutas: ["/crm/clientes"] },
  // Llamadas grabadas (venta, follow up, onboarding, seguimiento…), con su propio apartado en el menú; la clave sigue siendo la de antes.
  { k: "crm_grabaciones", t: "Grabaciones", rutas: ["/llamadas", "/crm/grabaciones", "/crm/grabacion"] },
  // Grabaciones de pantalla (nuestro «Loom»): grabar, ver, SOPs grabados y feedback de llamadas. De partida, todos los puestos.
  { k: "pantallas", t: "Grabaciones de pantalla", rutas: ["/grabaciones-pantalla"] },
  // Sistemas del negocio: SOPs, playbooks y scorecards (cada documento puede ser solo para algunos puestos).
  { k: "sistemas", t: "Sistemas (SOPs, playbooks, scorecards)", rutas: ["/sistemas"] },
  // Finanzas: registro de pagos, clientes y LTV. De partida, solo administradores.
  { k: "finanzas", t: "Finanzas (pagos, clientes y LTV)", rutas: ["/finanzas"] },
  // Métricas: un panel por área. CEO y Finanzas, de partida solo administradores; setters y closers ven solo sus números.
  { k: "metricas_ceo", t: "Métricas · CEO (resumen de todo)", rutas: ["/metricas"] },
  { k: "metricas_finanzas", t: "Métricas · Finanzas", rutas: ["/metricas/finanzas"] },
  { k: "metricas_marketing", t: "Métricas · Marketing", rutas: ["/metricas/marketing"] },
  { k: "metricas_setting", t: "Métricas · Setting", rutas: ["/metricas/setting"] },
  { k: "metricas_closing", t: "Métricas · Closing", rutas: ["/metricas/closing"] },
  { k: "metricas_servicio", t: "Métricas · Servicio", rutas: ["/metricas/servicio"] },
];
export const CRM_APARTADOS = ["crm_todos", "crm_setting", "crm_llamadas", "crm_clientes"];
export type Nivel = "admin" | "editor" | "lector";
export const NIVELES: { k: Nivel; t: string; d: string }[] = [
  { k: "admin", t: "Administrador", d: "Ve y cambia todo, también usuarios y conexiones" },
  { k: "editor", t: "Puede editar", d: "Cambia cosas en sus apartados" },
  { k: "lector", t: "Solo ver", d: "Ve sus apartados; en Mi agenda gestiona su horario y sus llamadas" },
];
export type Puesto = { k: string; t: string; nivel: Nivel; apartados: string[]; id?: string; orden?: number };
export const PUESTOS: Puesto[] = [
  { k: "admin", t: "Administrador", nivel: "admin", apartados: APARTADOS.map((a) => a.k) },
  { k: "closer", t: "Closer", nivel: "lector", apartados: ["mi_agenda", "conv_closer", "crm_llamadas", "crm_grabaciones", "pantallas", "metricas_closing", "contratos"] },
  { k: "setter", t: "Setter", nivel: "editor", apartados: ["calendarios", "mi_agenda", "conversaciones", "crm_setting", "pantallas", "metricas_setting"] },
  { k: "marketing", t: "Marketing", nivel: "editor", apartados: ["instagram", "embudos", "anuncios", "comunidades", "emails", "formularios", "landings", "salas", "pantallas", "metricas_marketing"] },
  { k: "coach", t: "Coach", nivel: "lector", apartados: ["mi_agenda", "soporte", "clientes", "crm_clientes", "crm_grabaciones", "pantallas", "metricas_servicio", "contratos", "renovaciones"] },
  { k: "head_coach", t: "Head coach", nivel: "lector", apartados: ["mi_agenda", "soporte", "clientes", "crm_clientes", "crm_grabaciones", "pantallas", "metricas_servicio", "contratos", "renovaciones", "renovaciones_todas"] },
];

/** Apartados que ve una persona: los de su puesto (puestos = los de la empresa); si no tiene puesto (usuarios antiguos), todos salvo los de solo ver (Mi agenda). */
export function apartadosDe(rol: string, puesto: string | null | undefined, apartados: string[] | null | undefined, puestos: Puesto[] = PUESTOS): string[] {
  if (rol === "admin") return APARTADOS.map((a) => a.k);
  if (apartados?.length) return apartados;
  const p = puestos.find((x) => x.k === puesto);
  if (p) return p.apartados;
  return rol === "lector" ? ["mi_agenda"] : APARTADOS.map((a) => a.k);
}
/** Apartado al que pertenece una ruta (el más concreto). */
export function apartadoDeRuta(ruta: string): string | null {
  if (ruta === "/crm" || ruta.startsWith("/crm/persona")) return "crm"; // cualquiera de los apartados del CRM
  let mejor: { k: string; n: number } | null = null;
  for (const a of APARTADOS) for (const r of a.rutas) if ((ruta === r || ruta.startsWith(r + "/")) && (!mejor || r.length > mejor.n)) mejor = { k: a.k, n: r.length };
  return mejor?.k ?? null;
}
/** Si quien tiene estos apartados ve la ruta. Algunos apartados dan paso a otros por los usuarios con apartados propios de antes. */
export function puedeVer(apartados: string[], ruta: string): boolean {
  const a = apartadoDeRuta(ruta), con = (...ks: string[]) => ks.some((k) => apartados.includes(k));
  if (!a) return true;
  if (a === "crm") return con(...CRM_APARTADOS);
  if (a === "conversaciones") return con(a, "crm_setting");
  if (a === "conv_closer") return con(a, "crm_llamadas");
  if (a === "soporte") return con(a, "crm_clientes");
  if (a === "contratos") return con(a, "productos"); // quien define los productos lleva también sus contratos
  if (a === "renovaciones") return con(a, "renovaciones_todas");
  return con(a);
}
/** Primera página que puede ver. */
export const inicioDe = (aps: string[]) => APARTADOS.find((a) => aps.includes(a.k))?.rutas[0] ?? "/ventas/mi-agenda";

type FilaPuesto = { id: string; clave: string; nombre: string; nivel: Nivel; apartados: string[]; orden: number };
const dePuesto = (f: FilaPuesto): Puesto => ({ id: f.id, k: f.clave, t: f.nombre, nivel: f.nivel, apartados: f.apartados ?? [], orden: f.orden });
/** Puestos de la empresa (si aún no hay ninguno guardado, los de partida). */
export async function leerPuestos(eid: string): Promise<Puesto[]> {
  const { data, error } = await supabase().from("mkt_puestos").select("id,clave,nombre,nivel,apartados,orden").eq("empresa_id", eid).order("orden");
  if (error || !data?.length) return PUESTOS;
  return (data as FilaPuesto[]).map(dePuesto);
}
export async function guardarPuesto(eid: string, p: Puesto): Promise<Puesto> {
  const fila = { empresa_id: eid, clave: p.k, nombre: p.t.trim() || "Puesto", nivel: p.nivel, apartados: p.apartados, orden: p.orden ?? 0 };
  const { data, error } = p.id
    ? await supabase().from("mkt_puestos").update(fila).eq("id", p.id).select("id,clave,nombre,nivel,apartados,orden").single()
    : await supabase().from("mkt_puestos").insert(fila).select("id,clave,nombre,nivel,apartados,orden").single();
  if (error) throw new Error(error.message);
  return dePuesto(data as FilaPuesto);
}
export async function borrarPuesto(id: string) {
  const { error } = await supabase().from("mkt_puestos").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
/** Clave nueva para un puesto a partir de su nombre (sin repetir). */
export function slugPuesto(nombre: string, usadas: string[]) {
  const base = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "puesto";
  let k = base, i = 2;
  while (usadas.includes(k)) k = `${base}_${i++}`;
  return k;
}
