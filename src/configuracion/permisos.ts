// Permisos por puesto: cada usuario tiene un puesto (que marca qué apartados ve) y se le pueden añadir o quitar apartados.
// El nivel (admin / editor / lector) dice si puede cambiar cosas; los apartados, qué partes de la app ve.

export type Apartado = { k: string; t: string; rutas: string[] };
export const APARTADOS: Apartado[] = [
  { k: "instagram", t: "Instagram", rutas: ["/marketing/hoy", "/marketing/planificar", "/marketing/perfil", "/marketing/contenidos", "/marketing/stories"] },
  { k: "embudos", t: "Embudos (webinar…)", rutas: ["/marketing/embudos"] },
  { k: "formularios", t: "Formularios (selección, tests…)", rutas: ["/formularios"] },
  { k: "mi_agenda", t: "Mi agenda", rutas: ["/ventas/mi-agenda"] },
  { k: "calendarios", t: "Calendarios", rutas: ["/ventas"] },
  { k: "conexiones", t: "Conexiones", rutas: ["/configuracion/conexiones"] },
  { k: "clientes", t: "Planificador clientes", rutas: ["/clientes"] },
  // Conversaciones por puesto: Setting (chats individuales), Closer (solo quien ha agendado) y Servicio › Soporte (grupos con clientas).
  { k: "conversaciones", t: "Setting · Conversaciones", rutas: ["/conversaciones"] },
  { k: "conv_closer", t: "Closer · Prellamadas y follow-ups", rutas: ["/closer"] },
  { k: "soporte", t: "Servicio · Soporte", rutas: ["/servicio/soporte"] },
  // CRM: cada puesto ve su parte (la ficha de la persona, /crm/persona, la ve quien tenga cualquiera de las cuatro).
  { k: "crm_todos", t: "CRM · Todos", rutas: ["/crm/todos"] },
  { k: "crm_setting", t: "CRM · Setting", rutas: ["/crm/setting"] },
  { k: "crm_llamadas", t: "CRM · Llamadas", rutas: ["/crm/llamadas"] },
  // Grabaciones de las llamadas (venta, follow up, onboarding, seguimiento…): closers y coaches ven las suyas al entrar.
  { k: "crm_grabaciones", t: "CRM · Grabaciones de llamadas", rutas: ["/crm/grabaciones", "/crm/grabacion"] },
  { k: "crm_clientes", t: "CRM · Clientes (coach)", rutas: ["/crm/clientes"] },
];
export const CRM_APARTADOS = ["crm_todos", "crm_setting", "crm_llamadas", "crm_grabaciones", "crm_clientes"];
export type Nivel = "admin" | "editor" | "lector";
export const NIVELES: { k: Nivel; t: string; d: string }[] = [
  { k: "admin", t: "Administrador", d: "Ve y cambia todo, también usuarios y conexiones" },
  { k: "editor", t: "Puede editar", d: "Cambia cosas en sus apartados" },
  { k: "lector", t: "Solo ver", d: "Ve sus apartados; en Mi agenda gestiona su horario y sus llamadas" },
];
export type Puesto = { k: string; t: string; nivel: Nivel; apartados: string[] };
export const PUESTOS: Puesto[] = [
  { k: "admin", t: "Administrador", nivel: "admin", apartados: APARTADOS.map((a) => a.k) },
  { k: "closer", t: "Closer", nivel: "lector", apartados: ["mi_agenda", "conv_closer", "crm_llamadas", "crm_grabaciones"] },
  { k: "setter", t: "Setter", nivel: "editor", apartados: ["calendarios", "mi_agenda", "conversaciones", "crm_setting"] },
  { k: "marketing", t: "Marketing", nivel: "editor", apartados: ["instagram", "embudos", "formularios"] },
  { k: "coach", t: "Coach", nivel: "lector", apartados: ["mi_agenda", "soporte", "clientes", "crm_clientes", "crm_grabaciones"] },
];

/** Apartados que ve una persona: los suyos; si no tiene, los de su puesto; si no tiene puesto (usuarios antiguos), todos salvo los de solo ver (Mi agenda). */
export function apartadosDe(rol: string, puesto: string | null | undefined, apartados: string[] | null | undefined): string[] {
  if (rol === "admin") return APARTADOS.map((a) => a.k);
  if (apartados?.length) return apartados;
  const p = PUESTOS.find((x) => x.k === puesto);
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
/** Primera página que puede ver. */
export const inicioDe = (aps: string[]) => APARTADOS.find((a) => aps.includes(a.k))?.rutas[0] ?? "/ventas/mi-agenda";
