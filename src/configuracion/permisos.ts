// Permisos por puesto: cada usuario tiene un puesto y todos los del mismo puesto ven lo mismo y tienen el mismo permiso.
// Los puestos los crea el admin en Configuración › Usuarios (tabla mkt_puestos); PUESTOS son los de partida.
// En cada apartado, un puesto no entra, solo ve o también edita (apartados = los que ve; edita = de esos, los que cambia).
// El nivel (admin / editor / lector) sale de ahí: editor si edita algo. Lo mismo aplica la base de datos (mkt_edita, 20270214_mkt_puestos_permisos.sql). Leer y guardar puestos: puestos.ts.

/** g = grupo en la pantalla de puestos. uso = se tiene o no se tiene: con verlo ya se trabaja en lo propio y «editar» no cambia nada. */
export type Apartado = { k: string; t: string; rutas: string[]; g: Grupo; uso?: boolean };
export const GRUPOS = ["Setting y ventas", "Servicio", "Marketing", "CRM", "Productos y finanzas", "Métricas", "General"] as const;
export type Grupo = (typeof GRUPOS)[number];
export const APARTADOS: Apartado[] = [
  { k: "instagram", t: "Instagram", rutas: ["/marketing/instagram", "/marketing/hoy", "/marketing/planificar", "/marketing/perfil", "/marketing/contenidos", "/marketing/stories", "/marketing/lead-magnets"], g: "Marketing" },
  { k: "embudos", t: "Embudos (webinar…)", rutas: ["/marketing/embudos"], g: "Marketing" },
  { k: "anuncios", t: "Anuncios (Meta Ads)", rutas: ["/marketing/anuncios"], g: "Marketing" },
  { k: "comunidades", t: "Comunidades de WhatsApp", rutas: ["/comunidades"], g: "Marketing" },
  { k: "emails", t: "Emails (newsletter y secuencias)", rutas: ["/emails"], g: "Marketing" },
  { k: "formularios", t: "Formularios (selección, tests…)", rutas: ["/formularios"], g: "General" },
  { k: "landings", t: "Landings (páginas de captación)", rutas: ["/landings"], g: "Marketing" },
  { k: "salas", t: "Clases en directo (sala propia)", rutas: ["/salas"], g: "Marketing" },
  { k: "mi_agenda", t: "Mi agenda", rutas: ["/ventas/mi-agenda"], g: "Setting y ventas", uso: true },
  { k: "calendarios", t: "Calendarios", rutas: ["/ventas"], g: "Setting y ventas" },
  { k: "conexiones", t: "Conexiones", rutas: ["/configuracion/conexiones"], g: "General" },
  { k: "clientes", t: "Planificador clientes", rutas: ["/clientes"], g: "Servicio" },
  // Conversaciones por puesto: Setting (chats individuales), Closer (solo quien ha agendado) y Servicio › Soporte (grupos con clientas).
  { k: "conversaciones", t: "Setting · Conversaciones", rutas: ["/conversaciones"], g: "Setting y ventas" },
  { k: "conv_closer", t: "Closer · Llamadas de venta", rutas: ["/closer"], g: "Setting y ventas" },
  { k: "soporte", t: "Servicio · Soporte", rutas: ["/servicio/soporte", "/servicio/precios"], g: "Servicio" },
  // Renovaciones: el coach ve cuánto les queda a sus clientas; con «de todo el equipo» (head coach, CEO), las de todos. El filtro lo hace mkt_renovaciones.
  { k: "renovaciones", t: "Servicio · Renovaciones (sus clientas)", rutas: ["/servicio/renovaciones"], g: "Servicio", uso: true },
  { k: "renovaciones_todas", t: "Servicio · Renovaciones de todo el equipo", rutas: ["/servicio/renovaciones"], g: "Servicio", uso: true },
  // Productos: definir lo que se vende y sus formas de pago. Los precios y enlaces los ve el closer en Llamadas de venta y el coach en Servicio.
  { k: "productos", t: "Productos (definir programas y formas de pago)", rutas: ["/productos"], g: "Productos y finanzas" },
  // Contratos: enviarlos y ver cómo van. Cada closer ve los de sus ventas; las plantillas y los avisos los cambia quien tiene «Productos».
  { k: "contratos", t: "Contratos y onboarding (sus clientes)", rutas: ["/productos/contratos", "/productos/onboarding"], g: "Productos y finanzas", uso: true },
  // CRM: cada puesto ve su parte (la ficha de la persona, /crm/persona, la ve quien tenga cualquiera de las cuatro).
  { k: "crm_todos", t: "CRM · Todos", rutas: ["/crm/todos"], g: "CRM" },
  { k: "crm_setting", t: "CRM · Setting", rutas: ["/crm/setting"], g: "CRM" },
  { k: "crm_llamadas", t: "CRM · Llamadas", rutas: ["/crm/llamadas"], g: "CRM" },
  { k: "crm_clientes", t: "CRM · Clientes (coach)", rutas: ["/crm/clientes"], g: "CRM" },
  // Llamadas grabadas (venta, follow up, onboarding, seguimiento…), con su propio apartado en el menú; la clave sigue siendo la de antes.
  { k: "crm_grabaciones", t: "Grabaciones", rutas: ["/llamadas", "/crm/grabaciones", "/crm/grabacion"], g: "Setting y ventas" },
  // Grabaciones de pantalla (nuestro «Loom»): grabar, ver, SOPs grabados y feedback de llamadas. De partida, todos los puestos.
  { k: "pantallas", t: "Grabaciones de pantalla", rutas: ["/grabaciones-pantalla"], g: "General", uso: true },
  // Sistemas del negocio: SOPs, playbooks y scorecards (cada documento puede ser solo para algunos puestos).
  { k: "sistemas", t: "Sistemas (SOPs, playbooks, scorecards)", rutas: ["/sistemas"], g: "General" },
  // Finanzas: registro de pagos, clientes y LTV. De partida, solo administradores.
  { k: "finanzas", t: "Finanzas (pagos, clientes y LTV)", rutas: ["/finanzas"], g: "Productos y finanzas" },
  // Métricas: un panel por área. CEO y Finanzas, de partida solo administradores; setters y closers ven solo sus números.
  { k: "metricas_ceo", t: "Métricas · CEO (resumen de todo)", rutas: ["/metricas"], g: "Métricas" },
  { k: "metricas_finanzas", t: "Métricas · Finanzas", rutas: ["/metricas/finanzas"], g: "Métricas" },
  { k: "metricas_marketing", t: "Métricas · Marketing", rutas: ["/metricas/marketing"], g: "Métricas" },
  { k: "metricas_setting", t: "Métricas · Setting", rutas: ["/metricas/setting"], g: "Métricas" },
  { k: "metricas_closing", t: "Métricas · Closing", rutas: ["/metricas/closing"], g: "Métricas" },
  { k: "metricas_servicio", t: "Métricas · Servicio", rutas: ["/metricas/servicio"], g: "Métricas" },
];
export const CRM_APARTADOS = ["crm_todos", "crm_setting", "crm_llamadas", "crm_clientes"];
export type Nivel = "admin" | "editor" | "lector";
export const NIVELES: { k: Nivel; t: string; d: string }[] = [
  { k: "admin", t: "Administrador", d: "Ve y cambia todo, también usuarios y conexiones" },
  { k: "editor", t: "Puede editar", d: "Cambia cosas en sus apartados" },
  { k: "lector", t: "Solo ver", d: "Ve sus apartados; en Mi agenda gestiona su horario y sus llamadas" },
];
/** En qué trabaja quien tiene el puesto: decide si sale como setter, closer o coach en calendarios y clientas, y para qué es su WhatsApp. */
export type Funcion = "setter" | "closer" | "coach";
export const FUNCIONES_PUESTO: { k: Funcion; t: string; d: string }[] = [
  { k: "setter", t: "Setter", d: "Sale en la lista de setters de los calendarios y su WhatsApp es para Setting." },
  { k: "closer", t: "Closer", d: "Se le pueden asignar llamadas de venta y su WhatsApp es para esas llamadas." },
  { k: "coach", t: "Coach", d: "Se le pueden asignar clientas y su WhatsApp es para los grupos de Soporte." },
];
export type Puesto = { k: string; t: string; nivel: Nivel; apartados: string[]; edita: string[]; funcion: Funcion | null; /** Le llegan las revisiones de llamadas de los closers. */ revisa: boolean; id?: string; orden?: number };
const DE_COACH = ["mi_agenda", "soporte", "clientes", "crm_clientes", "crm_grabaciones", "pantallas", "metricas_servicio", "contratos", "renovaciones"];
const DE_CLOSER = ["mi_agenda", "conv_closer", "crm_llamadas", "crm_grabaciones", "pantallas", "metricas_closing", "contratos"];
const DE_MARKETING = ["instagram", "embudos", "anuncios", "comunidades", "emails", "formularios", "landings", "salas", "metricas_marketing"];
/** Puestos preconfigurados. */
export const PUESTOS: Puesto[] = [
  { k: "admin", t: "Administrador", nivel: "admin", funcion: null, revisa: false, apartados: APARTADOS.map((a) => a.k), edita: APARTADOS.map((a) => a.k) },
  { k: "closer", t: "Closer", nivel: "editor", funcion: "closer", revisa: false, apartados: DE_CLOSER, edita: ["conv_closer", "crm_llamadas"] },
  { k: "head_closer", t: "Head closer", nivel: "editor", funcion: "closer", revisa: true, apartados: [...DE_CLOSER, "calendarios"], edita: ["conv_closer", "crm_llamadas", "crm_grabaciones", "calendarios"] },
  { k: "setter", t: "Setter", nivel: "editor", funcion: "setter", revisa: false, apartados: ["calendarios", "mi_agenda", "conversaciones", "crm_setting", "pantallas", "metricas_setting", "comunidades"], edita: ["calendarios", "conversaciones", "crm_setting", "metricas_setting", "comunidades"] },
  { k: "marketing", t: "Marketing", nivel: "editor", funcion: null, revisa: false, apartados: [...DE_MARKETING, "pantallas"], edita: DE_MARKETING },
  { k: "coach", t: "Coach", nivel: "editor", funcion: "coach", revisa: false, apartados: DE_COACH, edita: ["soporte", "clientes", "crm_clientes"] },
  { k: "head_coach", t: "Head coach", nivel: "editor", funcion: "coach", revisa: false, apartados: [...DE_COACH, "renovaciones_todas"], edita: ["soporte", "clientes", "crm_clientes"] },
];

/** Apartados que ve una persona: los de su puesto (puestos = los de la empresa); si no tiene puesto (usuarios antiguos), todos salvo los de solo ver (Mi agenda). */
export function apartadosDe(rol: string, puesto: string | null | undefined, apartados: string[] | null | undefined, puestos: Puesto[] = PUESTOS): string[] {
  if (rol === "admin") return APARTADOS.map((a) => a.k);
  if (apartados?.length) return apartados;
  const p = puestos.find((x) => x.k === puesto);
  if (p) return p.apartados;
  return rol === "lector" ? ["mi_agenda"] : APARTADOS.map((a) => a.k);
}
/** Apartados en los que puede cambiar cosas (igual que mkt_edita en la base de datos). */
export function editablesDe(rol: string, puesto: string | null | undefined, apartados: string[] | null | undefined, puestos: Puesto[] = PUESTOS): string[] {
  if (rol === "admin") return APARTADOS.map((a) => a.k);
  if (rol !== "editor") return [];
  if (apartados?.length) return apartados;
  return puestos.find((x) => x.k === puesto)?.edita ?? APARTADOS.map((a) => a.k);
}
export type Permiso = "no" | "ver" | "editar";
export const permisoEn = (p: Puesto, k: string): Permiso => (p.nivel === "admin" || p.edita.includes(k) ? "editar" : p.apartados.includes(k) ? "ver" : "no");
/** El puesto con ese permiso en ese apartado, y su nivel al día. */
export function conPermiso(p: Puesto, k: string, v: Permiso): Puesto {
  const sin = (l: string[]) => l.filter((x) => x !== k), edita = v === "editar" ? [...sin(p.edita), k] : sin(p.edita);
  return { ...p, apartados: v === "no" ? sin(p.apartados) : [...sin(p.apartados), k], edita, nivel: edita.length ? "editor" : "lector" };
}
/** «Edita Comunidades y Calendarios. Ve Mi agenda.»: qué puede hacer un puesto, en una frase por cosa. */
export function resumenPuesto(p: Puesto): { edita: string; ve: string } {
  if (p.nivel === "admin") return { edita: "Todo, también usuarios y conexiones", ve: "" };
  const nombres = (v: Permiso) => APARTADOS.filter((a) => permisoEn(p, a.k) === v).map((a) => a.t.replace(/ \(.*\)$/, "")).join(", ");
  return { edita: nombres("editar"), ve: nombres("ver") };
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

/** Clave nueva para un puesto a partir de su nombre (sin repetir). */
export function slugPuesto(nombre: string, usadas: string[]) {
  const base = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "puesto";
  let k = base, i = 2;
  while (usadas.includes(k)) k = `${base}_${i++}`;
  return k;
}
