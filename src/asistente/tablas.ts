// Tablas que el asistente de IA puede leer y cambiar, y qué apartado hay que tener para cada una.
// Se usa en el panel y en la función mkt-asistente (copia: npm run copiar-tablas-asistente).
// Además de esto, la base de datos aplica sus propias reglas (RLS) con la sesión de quien habla con el asistente.

/** Nunca: credenciales, claves, usuarios, invitaciones, colas internas. */
export const PROHIBIDAS = ["mkt_credenciales", "mkt_api_claves", "mkt_api_registro", "mkt_oauth_estados", "mkt_invitaciones", "mkt_miembros", "mkt_avisos_cola", "mkt_ghl_sync", "mkt_conv_estado", "mkt_peticiones_estado"];

/** Columnas que no se enseñan nunca (tokens y configuraciones con secretos). */
export const OCULTAS: Record<string, string[]> = {
  mkt_equipo: ["google", "token_google"], mkt_citas: ["token"], mkt_conexiones: ["cfg"], mkt_frm_respuestas: ["token"],
  mkt_cl_clientes: ["token"], mkt_grabaciones: ["token"], mkt_contratos: ["token", "firma", "empresa_firma"], mkt_ctr_ajustes: ["datos"], mkt_onboardings: ["token", "privado"], mkt_onb_archivos: ["ruta"], mkt_em_contactos: ["token"], mkt_em_cola: ["token", "codigo"],
};

/** Apartados (permisos del puesto) que dan acceso a cada tabla. Sin entrada = solo administradores. */
const POR_TABLA: [RegExp, string[]][] = [
  [/^mkt_(ig_|piezas$|leads$|conv_msgs$|peticiones_t$|lead_magnets$|lead_magnet_respuestas$|lm_charla$|recursos_lm$|toques$|excluidos$|enlaces$|clics$|pagina_eventos$|fp_docs$)/, ["instagram", "embudos"]],
  [/^mkt_(embudo|wa_dia$|wa_grupos$|sendflow_fotos$|ghl_envios$)/, ["embudos"]],
  [/^mkt_frm_/, ["formularios"]],
  [/^mkt_em_/, ["emails"]],
  [/^mkt_(agendas|citas|formularios|equipo|grupos_equipo)$/, ["calendarios", "mi_agenda"]],
  [/^mkt_fin_/, ["finanzas"]],
  [/^mkt_(productos|ofertas|oferta_formas)$/, ["productos", "conv_closer"]],
  [/^mkt_(contratos|ctr_plantillas|ctr_eventos)$/, ["productos", "contratos", "crm_clientes", "finanzas"]],
  [/^mkt_(onboardings|onb_plantillas|onb_guias)$/, ["productos", "contratos", "crm_clientes"]],
  [/^mkt_onb_archivos$/, ["crm_clientes", "clientes", "productos"]],
  [/^mkt_pagos_recibidos$/, ["conv_closer", "crm_clientes", "finanzas"]],
  [/^mkt_(compras|cobros)$/, ["crm_todos", "crm_llamadas", "crm_clientes", "conv_closer"]],
  [/^mkt_cl_/, ["clientes"]],
  [/^mkt_(personas|mensajes|crm_llamadas|wa_numeros_hist)$/, ["crm_todos", "crm_setting", "crm_llamadas", "crm_clientes", "conversaciones", "conv_closer", "soporte"]],
  [/^mkt_(grabaciones|llamada_tipos|llamada_automatizaciones)$/, ["crm_grabaciones"]],
  [/^mkt_(empresas|conexiones|config|puestos)$/, ["conexiones"]],
];

export function puedeVerTabla(t: string, rol: string, apartados: string[]): boolean {
  if (!/^mkt_[a-z0-9_]+$/.test(t) || PROHIBIDAS.includes(t)) return false;
  if (rol === "admin") return true;
  const r = POR_TABLA.find(([re]) => re.test(t));
  return !!r && r[1].some((a) => apartados.includes(a));
}

/** Para qué sirve cada tabla (lo lee la IA para saber dónde buscar). */
export const DESCRIPCION: Record<string, string> = {
  mkt_empresas: "La empresa: pasos del proceso de contenidos, listas, plantilla semanal, ajustes del perfil",
  mkt_fin_pagos: "Registro de pagos (espejo del Sheet de Finanzas, pestaña Ingresos; solo lectura). recibido=false es una previsión; las devoluciones van en negativo. LTV de un cliente = suma de recaudado con recibido=true",
  mkt_fin_clientes: "Clientes del registro de pagos (no_cliente=true no cuenta para el LTV)", mkt_fin_alias: "Formas de escribir el nombre de cada cliente en el Sheet",
  mkt_productos: "Catálogo de productos y programas que se venden", mkt_ofertas: "Precios de cada producto: el normal y otros (renovación, promoción), con su comisión",
  mkt_oferta_formas: "Formas de pago de cada oferta con su enlace (reserva = importe de reserva ya pagada con el que se usa)",
  mkt_compras: "Programas contratados por cada persona del CRM (una fila por venta o renovación; cita_id = la llamada en la que se vendió)",
  mkt_cobros: "Cobros de cada programa contratado: cobrado_el vacío = pendiente, con su vencimiento. No es el registro de Finanzas (mkt_fin_pagos): no sumar los dos",
  mkt_contratos: "Contratos enviados a firmar (estado: enviado, visto, firmado, caducado, anulado). Solo lectura: se envían y anulan desde Productos › Contratos. para = cliente o equipo", mkt_ctr_plantillas: "Plantillas de contrato con variables {{precio}}", mkt_ctr_eventos: "Historial de cada contrato: envíos, aperturas, recordatorios y emails",
  mkt_onb_plantillas: "Onboardings: grupo de WhatsApp, pasos del cliente y lo que ocurre al acabar (contenido), y los productos a los que van", mkt_onboardings: "Onboarding de cada cliente (estado en_curso, terminado o anulado; pasos hechos, grupo de WhatsApp y acciones). Solo lectura: se lleva desde Productos › Onboarding", mkt_onb_guias: "Explicaciones gráficas: pantallas con imagen, puntos numerados y texto", mkt_onb_archivos: "Fotos y archivos que sube el cliente en su onboarding",
  mkt_pagos_recibidos: "Pagos que avisa Hotmart. cobro_id = el cobro de mkt_cobros que ha marcado (no sumar los dos); persona_id vacío = no se sabe de quién es",
  mkt_piezas: "Calendario de contenidos de Instagram: cada reel/post/story planificado o publicado, con guion, gancho, CTA y métricas",
  mkt_ig_media: "Publicaciones de Instagram sincronizadas desde Meta, con métricas y análisis de IA",
  mkt_ig_media_dia: "Métricas diarias de cada publicación", mkt_ig_cuentas: "Cuentas de Instagram conectadas",
  mkt_ig_cuenta_dia: "Métricas diarias de la cuenta (visitas al perfil, alcance…)", mkt_ig_seguidores_dia: "Seguidores por día",
  mkt_ig_comentarios: "Comentarios de Instagram (quién y qué palabra clave)",
  mkt_leads: "Leads de Instagram: una fila por conversación con cada paso del embudo (respuesta, propuesta, enlace, agenda)",
  mkt_conv_msgs: "Mensajes de DM de Instagram (solo quién, cuándo y qué paso marcan; nunca el texto). MUY grande: filtra siempre",
  mkt_peticiones_t: "Peticiones de CTA (palabra clave) y su avance hasta agenda", mkt_lead_magnets: "Lead magnets por CTA/palabra clave. Con tipo: tienen página en /lm/<slug> (config = preguntas y resultado; entrega_cfg = cómo se envía)",
  mkt_lead_magnet_respuestas: "Respuestas de cada visita a un lead magnet (sin datos de la persona): opciones elegidas, botones pulsados, si descargó el PDF y si pulsó WhatsApp. Una fila por visita. Solo lectura", mkt_lm_charla: "Conversación con el agente de cada lead magnet y sus versiones. No pidas la columna html: pesa mucho. Solo lectura", mkt_recursos_lm: "Biblioteca de los lead magnets: casos de éxito (solo se usan con contenido.autorizado = true), bloques, objeciones y CTA",
  mkt_embudos: "Embudos definidos (webinar, VSL…) y sus métricas", mkt_embudo_ediciones: "Ediciones (lanzamientos) de cada embudo con sus valores",
  mkt_embudo_dia: "Embudo diario agregado por fuente", mkt_embudo_diario: "Valores diarios de los embudos",
  mkt_wa_dia: "Grupo de WhatsApp de cada edición de embudo, por día: entradas, salidas y miembros", mkt_wa_grupos: "Grupos de WhatsApp",
  mkt_ghl_envios: "Envíos de emails/WhatsApp hechos desde GoHighLevel. Grande: filtra siempre",
  mkt_enlaces: "Enlaces cortos con contador", mkt_clics: "Clics en enlaces cortos", mkt_excluidos: "Usuarios o palabras excluidas de las métricas",
  mkt_agendas: "Calendarios de reserva de llamadas (disponibilidad, formulario de cualificación, avisos)", mkt_citas: "Citas reservadas en los calendarios",
  mkt_formularios: "Formularios de cualificación de los calendarios (no confundir con mkt_frm_formularios)",
  mkt_equipo: "Personas del equipo de ventas (closers/setters) y su horario", mkt_grupos_equipo: "Equipos del equipo de ventas",
  mkt_frm_formularios: "Formularios propios (selección de personal, tests, altas). borrador = lo que se edita; publicado = lo que ve la gente",
  mkt_frm_respuestas: "Respuestas a los formularios propios: respuestas, puntos, estado, evaluación IA (columna ia), llamada, comentarios",
  mkt_frm_carpetas: "Carpetas de formularios", mkt_frm_intentos: "Intentos del test con IA (roleplay) de cada respuesta", mkt_frm_archivos: "Archivos subidos en formularios",
  mkt_personas: "CRM: cada persona (lead, cliente…) con su teléfono, email, etapa, etiquetas y notas", mkt_mensajes: "Mensajes de WhatsApp de la bandeja de conversaciones",
  mkt_crm_llamadas: "Llamadas de venta del CRM (resultado, importe, closer…)",
  mkt_grabaciones: "Llamadas grabadas (Meet/Zoom): transcripción, resumen y análisis IA", mkt_llamada_tipos: "Tipos de llamada grabada y cómo se analizan",
  mkt_llamada_automatizaciones: "Automatizaciones tras cada llamada",
  mkt_cl_clientes: "Clientas del planificador (servicio)", mkt_cl_planes: "Planes de entrenamiento/nutrición de cada clienta", mkt_cl_tareas: "Tareas del calendario de cada clienta (workouts, hábitos, formularios…)",
  mkt_cl_ejercicios: "Librería de ejercicios", mkt_cl_workouts: "Librería de workouts", mkt_cl_programas: "Programas de entrenamiento", mkt_cl_recetas: "Recetas",
  mkt_cl_alimentos: "Alimentos", mkt_cl_menus: "Menús de nutrición de cada clienta", mkt_cl_checkins: "Check-ins de las clientas", mkt_cl_medidas: "Medidas de las clientas",
  mkt_cl_pagos: "Pagos de las clientas", mkt_cl_productos: "Productos/servicios a la venta", mkt_cl_sesiones: "Sesiones agendadas con clientas", mkt_cl_formularios: "Formularios de clientas (librería)",
  mkt_cl_respuestas: "Respuestas de las clientas a sus formularios", mkt_cl_habitos: "Hábitos", mkt_cl_logros: "Logros", mkt_cl_grupos: "Grupos de clientas", mkt_cl_leads: "Leads del apartado clientes",
  mkt_conexiones: "Estado de las conexiones con herramientas externas", mkt_puestos: "Puestos del equipo y qué apartados ve cada uno",
};
