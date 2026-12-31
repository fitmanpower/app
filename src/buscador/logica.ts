// Buscador general: pantallas de la app y cómo se compara un texto. Sin React ni base de datos (se prueba solo).

/** Resultado que se enseña: una línea con su enlace. */
export type Hallazgo = { id: string; icono: string; t: string; d?: string; href: string };

/** [ruta, nombre, dónde está, icono, otras palabras con las que se busca] */
type Pantalla = [href: string, t: string, d: string, icono: string, claves?: string];
export const PANTALLAS: Pantalla[] = [
  ["/metricas", "Métricas CEO", "Métricas", "📊", "panel resumen números okr kpi"],
  ["/metricas/finanzas", "Métricas de Finanzas", "Métricas", "📊", "balance gastos beneficio margen facturación"],
  ["/metricas/marketing", "Métricas de Marketing", "Métricas", "📊", "roas cpl"],
  ["/metricas/setting", "Métricas de Setting", "Métricas", "📊", "setter"],
  ["/metricas/closing", "Métricas de Closing", "Métricas", "📊", "closer ventas"],
  ["/metricas/servicio", "Métricas de Servicio", "Métricas", "📊", "coach okr kpi"],
  ["/finanzas", "Pagos", "Finanzas", "💶", "ingresos cobros facturación"],
  ["/finanzas/clientes", "Clientes de Finanzas", "Finanzas", "💶", "pagos compras"],
  ["/finanzas/ltv", "LTV", "Finanzas", "💶", "valor cliente"],
  ["/marketing/instagram", "Panel de Instagram", "Instagram", "📸", "seguidores alcance"],
  ["/marketing/hoy", "Hoy", "Instagram", "📸", "contenido publicar"],
  ["/marketing/planificar", "Planificar contenido", "Instagram", "📸", "calendario reels ideas guion"],
  ["/marketing/perfil", "Perfil de Instagram", "Instagram", "📸", "bio destacadas"],
  ["/marketing/contenidos", "Contenidos", "Instagram", "📸", "reels resultados publicaciones"],
  ["/marketing/stories", "Stories", "Instagram", "📸", "historias"],
  ["/marketing/lead-magnets", "Lead magnets", "Marketing", "🧲", "guía regalo dulce"],
  ["/comunidades", "Comunidades de WhatsApp", "Marketing", "👥", "grupos campañas sendflow lanzamiento"],
  ["/emails", "Emails", "Marketing", "✉️", "newsletter correo campañas secuencias"],
  ["/salas", "Clases en directo", "Marketing", "🎓", "sala webinar masterclass"],
  ["/marketing/embudos", "Embudos", "Marketing", "🔻", "webinar vsl reto lanzamientos"],
  ["/marketing/anuncios", "Meta Ads", "Anuncios", "📣", "anuncios facebook publicidad campañas"],
  ["/conversaciones", "Conversaciones", "Setting", "💬", "chats whatsapp instagram dm mensajes setter"],
  ["/closer", "Llamadas de venta", "Closer", "📞", "prellamadas ventas resultado follow up"],
  ["/closer/chats", "Chats de llamadas de venta", "Closer", "💬", "whatsapp prellamada"],
  ["/productos", "Productos", "Productos", "🏷️", "ofertas precios formas de pago"],
  ["/productos/contratos", "Contratos", "Productos", "📄", "firma documentos"],
  ["/productos/contratos/plantillas", "Plantillas de contrato", "Productos", "📄", ""],
  ["/productos/onboarding", "Onboarding", "Productos", "🚀", "alta bienvenida pasos"],
  ["/productos/onboarding/clientes", "Clientes en onboarding", "Productos", "🚀", "alta"],
  ["/crm/todos", "Todas las personas", "CRM", "🗂️", "leads contactos"],
  ["/crm/setting", "Setting", "CRM", "🗂️", "leads conversaciones"],
  ["/crm/llamadas", "Llamadas", "CRM", "🗂️", "histórico closer"],
  ["/crm/clientes", "Clientes del CRM", "CRM", "🗂️", "coach"],
  ["/llamadas", "Llamadas grabadas", "Grabaciones", "🎥", "grabación meet zoom reunión"],
  ["/llamadas/feedbacks", "Feedbacks de llamadas", "Grabaciones", "🎯", "correcciones revisión closer mejorar"],
  ["/llamadas/automatizaciones", "Automatizaciones de llamadas", "Grabaciones", "🎥", ""],
  ["/llamadas/tipos", "Tipos de llamada", "Grabaciones", "🎥", ""],
  ["/grabaciones-pantalla", "Grabaciones de pantalla", "Grabaciones", "🎬", "loom vídeo feedback"],
  ["/servicio/soporte", "Soporte", "Servicio", "💬", "whatsapp grupos clientas chats"],
  ["/servicio/renovaciones", "Renovaciones", "Servicio", "🔄", "semanas fin de programa"],
  ["/servicio/precios", "Precios y enlaces", "Servicio", "🏷️", "pago enlace cobrar"],
  ["/clientes", "Planificador clientes", "Servicio", "🏋️", "inicio clientas"],
  ["/clientes/lista", "Mis clientes", "Planificador", "🏋️", "clientas lista fichas"],
  ["/clientes/grupos", "Grupos de clientes", "Planificador", "🏋️", ""],
  ["/clientes/etiquetas", "Etiquetas de clientes", "Planificador", "🏋️", ""],
  ["/clientes/ajustes-app", "App del cliente", "Planificador", "📱", "ajustes bienvenida reservas"],
  ["/clientes/libreria/ejercicios", "Ejercicios", "Planificador › Librería", "🏋️", "vídeos entrenamiento"],
  ["/clientes/libreria/workouts", "Workouts", "Planificador › Librería", "🏋️", "rutinas entrenos"],
  ["/clientes/libreria/programas", "Programas", "Planificador › Librería", "🏋️", "fases semanas entrenamiento"],
  ["/clientes/libreria/habitos", "Cardio y hábitos", "Planificador › Librería", "🏋️", "pasos"],
  ["/clientes/libreria/videos", "Vídeos", "Planificador › Librería", "🏋️", ""],
  ["/clientes/libreria/documentos", "Documentos", "Planificador › Librería", "🏋️", "guías archivos pdf"],
  ["/clientes/libreria/formularios", "Formularios de clientes", "Planificador › Librería", "🏋️", "seguimiento cuestionario"],
  ["/clientes/libreria/plantillas", "Plantillas de rutinas", "Planificador › Librería", "🏋️", ""],
  ["/clientes/libreria/logros", "Logros", "Planificador › Librería", "🏋️", "insignias"],
  ["/clientes/nutricion/clientas", "Nutrición de clientas", "Planificador › Nutrición", "🥗", "menús evaluación raciones dieta"],
  ["/clientes/nutricion/recetario", "Recetario", "Planificador › Nutrición", "🥗", "recetas platos"],
  ["/clientes/nutricion/generador", "Generador de platos", "Planificador › Nutrición", "🥗", "raciones"],
  ["/clientes/nutricion/alimentos", "Alimentos", "Planificador › Nutrición", "🥗", "ración"],
  ["/clientes/nutricion/plantillas", "Plantillas de menú", "Planificador › Nutrición", "🥗", "dieta"],
  ["/clientes/agenda/calendario", "Agenda del Planificador", "Planificador", "📅", "sesiones calendario citas"],
  ["/ventas/mi-agenda", "Mi agenda", "Ventas", "🙋", "horario disponibilidad"],
  ["/ventas/calendario", "Calendario de citas", "Ventas", "📅", "calendarios agenda llamadas"],
  ["/ventas/citas", "Lista de citas", "Ventas", "📅", "llamadas agendadas"],
  ["/ventas/pipeline", "Pipeline", "Ventas", "📅", "etapas"],
  ["/ventas/agendas", "Configuración de calendarios", "Ventas", "📅", "enlaces de reserva agendas"],
  ["/ventas/equipo", "Disponibilidad del equipo", "Ventas", "📅", "horarios"],
  ["/sistemas", "SOPs, playbooks y scorecards", "Sistemas", "🧭", "procesos manual"],
  ["/formularios", "Formularios", "Herramientas", "📝", "contratación tests selección candidatos"],
  ["/landings", "Landings", "Herramientas", "🧱", "páginas captación web"],
  ["/configuracion/usuarios", "Usuarios", "Configuración", "⚙️", "equipo permisos puestos invitar"],
  ["/configuracion/puesta-en-marcha", "Puesta en marcha", "Configuración", "⚙️", "pendiente"],
  ["/configuracion/origenes", "Orígenes de leads", "Configuración", "⚙️", ""],
  ["/configuracion/numeros", "Números de WhatsApp", "Configuración", "⚙️", "teléfonos"],
  ["/configuracion/plantillas-whatsapp", "Plantillas de WhatsApp", "Configuración", "⚙️", "mensajes meta"],
  ["/configuracion/claves-api", "Claves API", "Configuración", "⚙️", "grok"],
  ["/configuracion/conexiones", "Conexiones", "Configuración", "⚙️", "google meta hotmart integraciones"],
];

/** Sin tildes ni mayúsculas. */
export const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const palabras = (q: string) => plano(q).split(/\s+/).filter(Boolean);

/** Los que contienen todas las palabras; primero los que las llevan en el nombre y, de esos, los que empiezan por ellas. */
export function filtrar<T>(xs: T[], q: string, nombre: (x: T) => string, resto: (x: T) => string, max: number): T[] {
  const ps = palabras(q);
  if (!ps.length) return [];
  const con = xs.flatMap((x) => {
    const n = plano(nombre(x)), todo = n + " " + plano(resto(x));
    if (!ps.every((p) => todo.includes(p))) return [];
    const p = n.startsWith(ps.join(" ")) ? 0 : ps.every((w) => (" " + n).includes(" " + w)) ? 1 : ps.every((w) => n.includes(w)) ? 2 : 3;
    return [{ x, p }];
  });
  return con.sort((a, b) => a.p - b.p).slice(0, max).map((c) => c.x);
}

/** Si lo escrito es un teléfono (solo cifras, espacios, + o guiones; mínimo 4 cifras), sus últimas 9 cifras. */
export function telefono(q: string): string | null {
  if (!/^[\d\s+().-]+$/.test(q)) return null;
  const n = q.replace(/\D/g, "");
  return n.length >= 4 ? n.slice(-9) : null;
}

const VOCAL: Record<string, string> = { a: "[aáàä]", e: "[eéèë]", i: "[iíìï]", o: "[oóòö]", u: "[uúùü]", n: "[nñ]" };
/** Expresión para buscar en la base de datos sin que importen las tildes («maria» encuentra «María»). Los signos valen por cualquier carácter. */
export const expresion = (palabra: string) => [...plano(palabra)].map((c) => VOCAL[c] ?? (/[a-z0-9@_-]/.test(c) ? c : ".")).join("");

/** Qué personas del CRM puede buscar cada puesto: las mismas que ve en su parte. null = todas. */
export function etapasVisibles(apartados: string[]): string[] | null {
  if (["crm_todos", "crm_setting"].some((a) => apartados.includes(a))) return null;
  return apartados.includes("crm_llamadas") ? ["agendada", "llamada", "cliente", "perdida"] : ["cliente"];
}
