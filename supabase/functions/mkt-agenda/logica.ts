// Lógica de la Agenda de Ventas, sin dependencias: la usan la app y la función del servidor (mkt-agenda).
// Si cambias este fichero, cópialo a supabase/functions/mkt-agenda/logica.ts (npm run copiar-logica-agenda).

export type Opcion = { t: string; no_cualifica?: boolean };
export type TipoPregunta = "texto" | "largo" | "email" | "telefono" | "opcion" | "multiple" | "oculto";
export type Pregunta = {
  id: string;
  tipo: TipoPregunta;
  titulo: string;
  ayuda?: string;
  obligatoria?: boolean;
  opciones?: Opcion[];
  /** Guarda la respuesta en un dato fijo del lead. */
  campo?: "nombre" | "email" | "telefono" | "instagram";
  /** Nombre corto para avisos y tablas (p. ej. «Salud»). */
  corto?: string;
  /** Solo en ocultas: parámetro de la dirección del que se lee (p. ej. utm_campaign). */
  param?: string;
};
/** Qué pasa si alguien no cualifica. */
export type AccionNoCualifica = "avisar" | "cancelar" | "bloquear";
export type AjustesForm = { si_no_cualifica?: AccionNoCualifica; mensaje_bloqueo?: string; whatsapp?: string };
export type Formulario = { id: string; empresa_id: string; nombre: string; preguntas: Pregunta[]; ajustes: AjustesForm; updated_at?: string };

export type Franja = [string, string]; // ["09:00","20:00"]
export type Horario = Partial<Record<"0" | "1" | "2" | "3" | "4" | "5" | "6", Franja[]>>; // 0 = domingo
export type Excepcion = { fecha: string; franjas: Franja[] }; // franjas vacías = día libre
export type Persona = {
  id: string; empresa_id: string; nombre: string; email: string | null; user_id: string | null; roles: string[];
  zona: string; horario: Horario; excepciones: Excepcion[]; google: { email?: string; conectado?: boolean; error?: string; calendario?: string; calendario_nombre?: string; conflictos?: string[]; meet?: boolean };
  activo: boolean; orden: number; token_google?: string; gcal_titulo?: string | null; telefono?: string | null;
  /** Videollamada que usa (Mis conexiones): Meet o Zoom, y su cuenta de Zoom. Vacío = Meet. */
  video?: { proveedor?: "meet" | "zoom" | "ninguna"; zoom?: { conectado?: boolean; email?: string | null; error?: string | null } } | null;
  /** Máximo de llamadas al día sumando todos los calendarios (vacío = sin límite). */
  max_llamadas_dia?: number | null;
};

export type Recordatorio = { canal: "email" | "whatsapp"; antes_min: number; asunto?: string; texto?: string };
export type Miembro = { equipo_id: string; prioridad: number; /** Máximo de llamadas al día en ESTE calendario (vacío = sin límite). */ max_dia?: number | null };
export type Reparto = "disponibilidad" | "equitativo" | "cualificacion";
export type RepartoCfg = {
  /** auto = los leads que cualifican van a quien más cierra; manual = a las personas de «preferidos». */
  modo?: "auto" | "manual";
  /** Manual: orden para los leads buenos (el 1.º si está libre; si no, el 2.º…). Los que no estén van después. */
  preferidos?: string[];
  /** Qué es un lead «bueno»: cualifica según el formulario (defecto), puntuación por encima de la media del formulario, o puntuación mínima. */
  criterio?: "cualifica" | "media" | "minimo" | "nota";
  minimo?: number;
  /** Con «nota»: nota de lead mínima (0–10) que aprende de quién compra (defecto 6). */
  nota_min?: number;
  /** Con «media» o «mínimo»: además tiene que cualificar según el formulario (si no, basta con que no sea «no cualifica»). */
  con_cualifica?: boolean;
  /** Para repartir por igual (y desempatar): llamadas de los últimos N días (defecto 30, incluye las ya agendadas)… */
  llamadas_dias?: number;
  /** …de este calendario (defecto) o de todos los calendarios. */
  llamadas_de?: "calendario" | "todos";
  /** Calendario de clientes: solo se ofrecen los huecos del coach (responsable) del cliente. */
  solo_coach?: boolean;
  /** Si no se sabe quién es el cliente o no tiene coach: se ofrecen los huecos de todos los del calendario (defecto) o no deja reservar. */
  sin_coach?: "todos" | "bloquear";
  /** Días hacia atrás para calcular el % de cierre (defecto 90). */
  dias?: number;
};
/** Mínimo de llamadas terminadas para fiarse del % de cierre de alguien (si tiene menos, cuenta como la media). */
export const MIN_LLAMADAS_CIERRE = 5;
/** % de cierre de cada persona: cerradas ÷ (cerradas + no cerradas). */
export function porcentajesCierre(citas: { equipo_id: string | null; estado: string }[]): Record<string, { pct: number; n: number }> {
  const t: Record<string, { c: number; n: number }> = {};
  for (const c of citas) {
    if (!c.equipo_id || !CON_RESULTADO.includes(c.estado)) continue;
    const x = (t[c.equipo_id] ??= { c: 0, n: 0 });
    x.n++; if (VENTAS.includes(c.estado)) x.c++;
  }
  return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { pct: v.n ? v.c / v.n : 0, n: v.n }]));
}
/** Enlace de reserva de un calendario: mismo calendario, con algunos ajustes cambiados (vacío = igual que el calendario). */
export type Enlace = {
  slug: string; nombre: string; setter?: string | null; miembros?: Miembro[];
  ventana_dias?: number; antelacion_h?: number; intervalo_min?: number; por_hueco?: number; reparto?: Reparto;
  /** false = enlace desactivado (no deja reservar). */
  activo?: boolean;
  /** Horas en las que este enlace ofrece llamadas (hora de la agenda), dentro del horario de cada closer. Vacío = sin límite. */
  limite_horario?: Horario;
  /** Contratación: formulario de preselección de este enlace (un calendario de contratación, un enlace por puesto/formulario). */
  frm_preseleccion_id?: string | null;
  /** Momento del embudo en el que se manda este enlace (en clase, setter, email, grupo de WhatsApp…): se guarda en la llamada y en la ficha del lead. */
  momento?: string | null;
  /** Formulario propio de este enlace (mkt_frm_formularios). Vacío = el del calendario. */
  frm_id?: string | null;
  /** Tipo de llamada de Grabaciones de las reservas de este enlace (clave de mkt_llamada_tipos). Vacío = el del calendario. */
  tipo_llamada?: string | null;
};
/** Momentos del embudo de partida para los enlaces (se puede escribir cualquier otro). */
export const MOMENTOS_EMBUDO = ["En la clase en directo", "Grabación de la clase", "Grupo de WhatsApp", "Email", "Setter por DM", "Setter por WhatsApp", "Bio de Instagram", "Stories", "Página de ventas / VSL", "Anuncio", "Repesca"];
/** Abrir días extra automáticamente cuando el calendario se queda sin huecos. */
export type DiaExtra = {
  activo?: boolean; menos_de?: number; max?: number;
  en_dias?: number; // cuenta solo los huecos de los próximos N días (vacío o 0 = todos los días del calendario)
  dias?: string[]; // días de la semana que se pueden abrir ("0" = domingo); vacío = cualquiera
  franjas?: Franja[]; // horario del día extra; vacío = el horario normal de cada closer
  /** Contar solo los huecos de esta franja (hora de la agenda), p. ej. la tarde. Vacío = todo el día. */
  cuenta_franja?: Franja | null;
  /** Nombre de esa franja («Tarde»), solo para mostrarlo. */
  cuenta_nombre?: string;
  /** true = el día extra solo ofrece esa misma franja. */
  solo_franja?: boolean;
  /** Varias condiciones: se abre otro día si se cumple CUALQUIERA. Vacío = la condición de arriba (menos_de, en_dias, cuenta_franja). */
  condiciones?: CondicionExtra[];
};
/** «Si quedan menos de X horas libres [en los próximos N días] [en esta franja]». */
export type CondicionExtra = { menos_de?: number; en_dias?: number; cuenta_franja?: Franja | null; cuenta_nombre?: string };
export function condicionesExtra(x: DiaExtra): CondicionExtra[] {
  return x.condiciones?.length ? x.condiciones : [{ menos_de: x.menos_de, en_dias: x.en_dias, cuenta_franja: x.cuenta_franja, cuenta_nombre: x.cuenta_nombre }];
}
export type Agenda = {
  /** Solo lo pone un enlace (ver Enlace.momento). */
  momento?: string | null;
  id: string; empresa_id: string; nombre: string; slug: string; fuente: string; tipo?: string; descripcion: string; activo: boolean;
  duracion_min: number; intervalo_min: number; antelacion_h: number; ventana_dias: number; solo_dias_disponibles: boolean;
  por_hueco: number; reparto: Reparto; miembros: Miembro[];
  /** Reparto por cualificación: automático por % de cierre o lista manual de quién recibe los leads que cualifican. */
  reparto_cfg?: RepartoCfg | null; formulario_id: string | null;
  /** Tipo de agendamiento (ver MODOS_AGENDA). Vacío = rotativo. */
  modo?: ModoAgenda | null;
  /** Tiempo libre que se deja antes y después de cada llamada (minutos): no se ofrece una hora si choca con algo dentro de ese margen. */
  margen_antes_min?: number | null; margen_despues_min?: number | null;
  setter: string | null; recordatorios: Recordatorio[]; gracias: Gracias; pago: { importe?: number; nota?: string };
  color: string | null; orden: number; enlaces?: Enlace[]; dia_extra?: DiaExtra | null; titulo_evento?: string | null;
  /** Tipo de llamada de sus reservas (clave de mkt_llamada_tipos; vacío = venta). */
  tipo_llamada?: string | null;
  /** Reglas de atribución (mkt_atribucion_reglas) cuando el setter es «Atribución automática». */
  atribucion_id?: string | null;
  notificaciones?: Notificacion[] | null;
  /** Cómo se ve la página de reserva: logo, color principal y aviso arriba (vacío = lo de siempre). */
  apariencia?: Apariencia | null;
  /** Solo lo pone un enlace: limita las horas que se ofrecen. */
  limite_horario?: Horario | null;
  /** Formulario del apartado Formularios (mkt_frm_formularios) que rellena el lead. Si está, manda sobre formulario_id (el antiguo). */
  frm_id?: string | null;
  /** Embudo del que salen las fechas y variables de sus textos (lanzamientos). */
  embudo_id?: string | null;
  /** Contratación: formulario de preselección del candidato (mkt_frm_formularios). */
  frm_preseleccion_id?: string | null;
  /** Orden de los pasos de la reserva. */
  pasos?: PasoReserva[] | null;
  /** Qué pasa según la cualificación de las respuestas (más adelante: apartado Prellamada). */
  prellamada?: Prellamada | null;
  /** Envíos a píxeles (Meta por su API de conversiones o cualquier otro por webhook) al reservar o cuando la llamada cambia de estado. */
  pixeles?: Pixel[] | null;
  /** Automatizaciones de prellamada: qué pasa, paso a paso, al reservar, cambiar o cancelar (mensajes, esperas, ramas…). */
  flujos?: Flujo[] | null;
};

// ───── Automatizaciones de prellamada ─────
// Un flujo empieza con un disparador (reserva, cambio, cancelación, no se presenta) y sigue sus pasos en orden:
// mensajes (fijos o escritos por la IA, con archivos), esperas, ramas «si… / si no…», cambiar el estado o una nota interna.
export type DisparadorFlujo = "reservada" | "confirmada" | "reagendada" | "cancelada" | "no_asiste";
export const DISPARADORES: { k: DisparadorFlujo; t: string }[] = [
  { k: "reservada", t: "Cuando reserva una llamada" }, { k: "confirmada", t: "Cuando el setter la confirma (pendiente de setteo → confirmada)" },
  { k: "reagendada", t: "Cuando cambia la hora" }, { k: "cancelada", t: "Cuando se cancela" }, { k: "no_asiste", t: "Cuando no se presenta" },
];
export type AdjuntoFlujo = { url: string; tipo: "imagen" | "video" | "documento"; nombre?: string };
/** Condición de una rama. «ia» = la IA lee la conversación con el lead y responde sí o no a la pregunta. */
export type CondFlujo =
  | { k: "cualifica" } | { k: "setteo" } | { k: "no_cualifica" }
  | { k: "respondio" }
  | { k: "estado"; estados: string[] }
  | { k: "ia"; pregunta: string };
export type PasoFlujo =
  | { id: string; tipo: "mensaje"; canal: "whatsapp" | "email" | "conversacion"; para: "lead" | "closer" | "setter";
      /** WhatsApp: «closer», «setter» (el número del setter de la llamada), «empresa» o el id de un número (wa_…). */ desde?: string;
      /** Con IA: en nombre de quién escribe (el setter presenta al closer, el closer da los datos…). */ como?: "equipo" | "setter" | "closer";
      /** Email: «admin» (Gmail de Conexiones), «closer», un Gmail del equipo, «gestor» (el gestor de envíos conectado) o uno concreto (resend, brevo…). */ desde_email?: string;
      modo?: "fijo" | "ia"; texto: string; asunto?: string; ia?: { instrucciones?: string; conversacion?: boolean }; adjuntos?: AdjuntoFlujo[] }
  | { id: string; tipo: "esperar"; /** «respuesta» = hasta que el lead conteste, como mucho «minutos». «hora» = hasta la hora «hora» del día «dia» (días antes de la llamada; 0 = el mismo día), en la hora del lead. */
      modo: "tiempo" | "antes" | "respuesta" | "hora"; minutos: number; dia?: number; hora?: string }
  /** Cada día a la hora «hora» (la del lead) hasta la llamada: hace sus pasos (mensajes, notas, «Si…»). */
  | { id: string; tipo: "cada_dia"; hora: string; pasos: PasoFlujo[] }
  | { id: string; tipo: "si"; cond: CondFlujo; si: PasoFlujo[]; no: PasoFlujo[] }
  /** Crea un grupo de WhatsApp (desde un número conectado por QR) con quien se elija; a quien WhatsApp no deje añadir le llega el enlace. */
  | { id: string; tipo: "grupo"; nombre: string; descripcion?: string; /** Número que lo crea: «empresa», «closer», «setter» o un wa_… (solo QR). */ desde?: string;
      miembros: MiembroGrupo[]; /** Más teléfonos, separados por comas. */ otros?: string; admins?: MiembroGrupo[]; /** Primer mensaje en el grupo. */ mensaje?: string }
  | { id: string; tipo: "estado"; estado: string }
  | { id: string; tipo: "nota"; texto: string };
export type MiembroGrupo = "lead" | "closer" | "setter" | "coach" | "empresa";
export const MIEMBROS_GRUPO: { k: MiembroGrupo; t: string }[] = [
  { k: "lead", t: "El lead (o cliente)" }, { k: "closer", t: "El closer de la llamada" }, { k: "setter", t: "El setter" },
  { k: "coach", t: "Su coach" }, { k: "empresa", t: "El número de la empresa" },
];
export type Flujo = { id: string; nombre?: string; activo?: boolean; disparador: DisparadorFlujo; pasos: PasoFlujo[];
  /** Receta de una pestaña de «Automatizar prellamada»: solo arranca con ese resultado de la agenda. Sin él, con todos. */
  resultado?: Resultado };
/** Id de la receta de una pestaña y un momento. */
export const idReceta = (r: Resultado, d: DisparadorFlujo) => `rec-${r}-${d}`;

/** Ruta de un paso dentro del flujo: índices y ramas, p. ej. [2, "si", 0] = primer paso del «sí» del tercer paso. */
export type RutaFlujo = (number | "si" | "no" | "cada")[];
export function pasoEn(pasos: PasoFlujo[], ruta: RutaFlujo): PasoFlujo | null {
  let lista = pasos, p: PasoFlujo | null = null;
  for (let i = 0; i < ruta.length; i++) {
    const r = ruta[i];
    if (typeof r === "number") { p = lista[r] ?? null; if (!p) return null; }
    else if (r === "cada") { if (!p || p.tipo !== "cada_dia") return null; lista = p.pasos; }
    else { if (!p || p.tipo !== "si") return null; lista = p[r]; }
  }
  return p;
}
/** Lista de pasos en la que está una ruta (prefijo = la ruta sin su último índice). */
function listaEn(pasos: PasoFlujo[], prefijo: RutaFlujo): PasoFlujo[] {
  if (!prefijo.length) return pasos;
  const p = pasoEn(pasos, prefijo.slice(0, -1));
  const k = prefijo[prefijo.length - 1];
  if (p && p.tipo === "cada_dia" && k === "cada") return p.pasos;
  return p && p.tipo === "si" && (k === "si" || k === "no") ? p[k] : [];
}
/**
 * Siguiente paso tras el de la ruta (sin entrar en sus ramas): el de después en su lista o, al acabar una rama, el que sigue al «si».
 * Al acabar los pasos de un «cada día» vuelve a ese paso (que espera al día siguiente o, si ya no toca, sigue).
 */
export function siguienteRuta(pasos: PasoFlujo[], ruta: RutaFlujo): RutaFlujo | null {
  let r = [...ruta];
  while (r.length) {
    const i = r[r.length - 1] as number;
    if (i + 1 < listaEn(pasos, r.slice(0, -1)).length) return [...r.slice(0, -1), i + 1];
    if (r.length === 1) return null;
    const rama = r[r.length - 2];
    r = r.slice(0, -2);
    if (rama === "cada") return r;
  }
  return null;
}
/** Zona del lead para los pasos «a una hora» (si no se sabe, la de España). */
export const ZONA_FLUJOS = "Europe/Madrid";
/** «Esperar hasta» la hora «hora» de «dia» días antes del día de la llamada (en la zona del lead). */
export function momentoHora(inicioLlamada: string, dia: number, hora: string, zona: string = ZONA_FLUJOS): Date {
  const f = fechaEn(new Date(inicioLlamada), zona);
  return aUtc(sumarDias(f, -Math.max(0, Math.round(dia || 0))), hora || "10:00", zona);
}
/** Próxima vez (después de «desde») que en la zona del lead son las «hora». */
export function proximaHora(desde: Date, hora: string, zona: string = ZONA_FLUJOS): Date {
  const hoy = fechaEn(desde, zona);
  const t = aUtc(hoy, hora || "10:00", zona);
  return t.getTime() > desde.getTime() ? t : aUtc(sumarDias(hoy, 1), hora || "10:00", zona);
}
/** Flujo de partida recomendado (prellamada): bienvenida, vídeo, confirmación el día antes y aviso al setter si no confirma. */
export function flujoRecomendado(nid: () => string): Flujo {
  return {
    id: nid(), nombre: "Prellamada", activo: false, disparador: "reservada", pasos: [
      { id: nid(), tipo: "si", cond: { k: "cualifica" }, si: [
        { id: nid(), tipo: "mensaje", canal: "whatsapp", para: "lead", modo: "ia", texto: "",
          ia: { instrucciones: "Dale la bienvenida, confírmale el día y la hora de la llamada ({cuando}) y dile que antes vea el vídeo para aprovecharla. Si en la conversación dijo su objetivo, menciónalo.", conversacion: true } },
        { id: nid(), tipo: "esperar", modo: "antes", minutos: 24 * 60 },
        { id: nid(), tipo: "mensaje", canal: "whatsapp", para: "lead", modo: "fijo", texto: "Hola {nombre}, mañana tenemos tu llamada ({cuando}). ¿Nos confirmas que te viene bien? 🙌" },
        { id: nid(), tipo: "esperar", modo: "tiempo", minutos: 180 },
        { id: nid(), tipo: "si", cond: { k: "respondio" }, si: [], no: [
          { id: nid(), tipo: "nota", texto: "⚠️ No ha confirmado la llamada de {cuando}: el setter tiene que escribirle." },
          { id: nid(), tipo: "mensaje", canal: "whatsapp", para: "setter", modo: "fijo", texto: "⚠️ {nombre_completo} no ha confirmado su llamada de {cuando}. Escríbele: {telefono}" },
        ] },
        { id: nid(), tipo: "si", cond: { k: "ia", pregunta: "¿Tiene dudas u objeciones sin resolver antes de la llamada?" }, si: [
          { id: nid(), tipo: "nota", texto: "🤔 La IA ve dudas sin resolver antes de la llamada: revisa la conversación." },
        ], no: [] },
      ], no: [
        { id: nid(), tipo: "nota", texto: "Necesita setteo antes de la llamada: el setter tiene que hablar con él." },
        { id: nid(), tipo: "mensaje", canal: "whatsapp", para: "setter", modo: "fijo", texto: "📋 Nueva reserva que necesita setteo: {nombre_completo} ({telefono}), {cuando}." },
      ] },
    ],
  };
}

/** Pasos del closer antes de la llamada (se usan en «Cualifica» al reservar y en «Setteo» cuando el setter la confirma). */
function pasosCloser(nid: () => string): PasoFlujo[] {
  return [
    { id: nid(), tipo: "esperar", modo: "tiempo", minutos: 2 },
    { id: nid(), tipo: "mensaje", canal: "whatsapp", para: "lead", desde: "closer", modo: "fijo",
      texto: "Hola {nombre}, soy {closer} 👋 Te escribo para confirmarte nuestra llamada del {cuando}.\n\nEnlace: {meet}\n\nSi te surge algo, puedes cambiarla aquí: {enlace}" },
    { id: nid(), tipo: "estado", estado: "contactada" },
  ];
}
/** Receta sugerida de cada pestaña y momento (se crea apagada). */
export function recetaSugerida(r: Resultado, d: DisparadorFlujo, nid: () => string): PasoFlujo[] {
  const setterIA = (instrucciones: string): PasoFlujo => ({ id: nid(), tipo: "mensaje", canal: "conversacion", para: "lead", como: "setter", modo: "ia", texto: "", ia: { instrucciones, conversacion: true } });
  if (d === "reservada" && r === "cualifica") return [
    { id: nid(), tipo: "esperar", modo: "tiempo", minutos: 5 },
    setterIA("Felicítale por reservar su llamada ({cuando}) y preséntale a {closer}, que será quien le atienda y le escribirá ahora por WhatsApp. Corto y cercano, siguiendo la conversación."),
    ...pasosCloser(nid),
  ];
  if (d === "reservada" && r === "setteo") return [
    { id: nid(), tipo: "estado", estado: "pendiente_setteo" },
    { id: nid(), tipo: "esperar", modo: "tiempo", minutos: 5 },
    setterIA("Ha reservado su llamada ({cuando}), pero antes queremos conocerle mejor. Hazle 1 o 2 preguntas para entender su situación y su objetivo, siguiendo la conversación."),
    { id: nid(), tipo: "esperar", modo: "respuesta", minutos: 24 * 60 },
    { id: nid(), tipo: "si", cond: { k: "respondio" }, si: [], no: [
      { id: nid(), tipo: "mensaje", canal: "whatsapp", para: "setter", modo: "fijo", texto: "⚠️ {nombre_completo} (pendiente de setteo, llamada {cuando}) no ha contestado en 24 h. Escríbele: {telefono}" },
    ] },
  ];
  if (d === "confirmada") return pasosCloser(nid);
  if (d === "reservada" && r === "no_cualifica") return [
    { id: nid(), tipo: "estado", estado: "no_cualifica_pre" },
    { id: nid(), tipo: "nota", texto: "❌ No cualifica para la llamada: {no_cualifica}" },
    { id: nid(), tipo: "mensaje", canal: "whatsapp", para: "setter", modo: "fijo", texto: "❌ {nombre_completo} ha reservado pero no cualifica ({no_cualifica}). Llamada {cuando} anulada." },
    { id: nid(), tipo: "esperar", modo: "tiempo", minutos: 5 },
    setterIA("Explícale con cariño que, por lo que nos ha contado, ahora mismo la llamada no es para él/ella y por qué ({no_cualifica}). Dale una alternativa útil y déjale la puerta abierta: si cree que es un error, que nos lo diga."),
    { id: nid(), tipo: "esperar", modo: "respuesta", minutos: 3 * 1440 },
    { id: nid(), tipo: "si", cond: { k: "ia", pregunta: "¿Dice que ha sido un error y que sí encaja (o aporta datos que cambian el motivo)?" }, si: [
      { id: nid(), tipo: "estado", estado: "agendada" },
      { id: nid(), tipo: "nota", texto: "🔄 Llamada reactivada: el lead dice que fue un error. Revisa la conversación." },
      { id: nid(), tipo: "mensaje", canal: "whatsapp", para: "setter", modo: "fijo", texto: "🔄 {nombre_completo} dice que fue un error: su llamada del {cuando} vuelve a estar activa. Revísalo: {telefono}" },
    ], no: [] },
  ];
  return [];
}

/** Un envío a un píxel. Meta: API de conversiones (servidor a servidor, con email y teléfono cifrados para que Meta lo empareje).
 *  webhook: POST con los datos de la llamada a la dirección que se ponga (Zapier, Make, TikTok, Google Ads… lo que sea). */
export type Pixel = {
  id: string; activo?: boolean; nombre?: string;
  tipo: "meta" | "webhook";
  /** Meta: id del píxel (conjunto de datos). El token se guarda aparte (mkt_credenciales «pixel_<id>»). */
  pixel_id?: string;
  /** Meta: código de prueba del Administrador de eventos (los eventos salen en «Probar eventos» y no cuentan). */
  test_code?: string;
  /** webhook: dirección a la que se manda. */
  url?: string;
  /** Nombre del evento (Meta: estándar como Schedule, Lead, Purchase o uno propio). */
  evento: string;
  /** reserva = al reservar; estado = cuando la llamada pasa a uno de «estados». */
  cuando: "reserva" | "estado";
  estados?: string[];
  /** Solo si el lead cualifica (según el formulario del calendario). */
  solo_cualifica?: boolean;
  /** Con solo_cualifica: si no cualificó por el formulario pero el setter la pasa al closer (cualificado por chat), se
   *  manda igual en ese momento (una sola vez). */
  y_setter?: boolean;
  /** Valor que se manda con el evento (p. ej. para Purchase). */
  valor?: number | null;
};
export const EVENTOS_META: { k: string; t: string }[] = [
  { k: "Schedule", t: "Schedule (reserva de cita)" }, { k: "Lead", t: "Lead (cliente potencial)" }, { k: "CompleteRegistration", t: "CompleteRegistration (registro completado)" },
  { k: "SubmitApplication", t: "SubmitApplication (solicitud enviada)" }, { k: "Contact", t: "Contact (contacto)" }, { k: "Purchase", t: "Purchase (compra)" },
];
/** Estados en los que la llamada ya está en manos del closer: si no cualificó por el formulario y llega aquí, es que el
 *  setter la cualificó por chat y se la pasó. */
export const PASADA_AL_CLOSER = ["confirmada", "contactada", "realizada", "en_fup", "reserva", "cerrada", "no_cerrada", "devolucion", "realizada_no_cualifica", "no_asiste"];
/** Píxeles que tocan en un momento: al reservar (con su cualificación) o al pasar a un estado. Devuelve también el
 *  momento con el que se apunta: un envío «al reservar» que esperaba al setter se apunta como «reserva» aunque salga
 *  al cambiar de estado, para no mandarlo dos veces. */
export function pixelesQueTocan(ps: Pixel[] | null | undefined, m: { tipo: "reserva" } | { tipo: "estado"; estado: string }, cualifica: boolean | null): { p: Pixel; momento: string }[] {
  const setter = m.tipo === "estado" && PASADA_AL_CLOSER.includes(m.estado);
  const vale = (p: Pixel) => p.activo !== false && (p.tipo === "meta" ? !!p.pixel_id?.trim() : !!p.url?.trim()) && !!p.evento?.trim();
  const cual = (p: Pixel) => !p.solo_cualifica || cualifica === true || (!!p.y_setter && setter);
  const out: { p: Pixel; momento: string }[] = [];
  for (const p of ps ?? []) {
    if (!vale(p)) continue;
    if (m.tipo === "reserva") { if (p.cuando === "reserva" && cual(p)) out.push({ p, momento: "reserva" }); continue; }
    if (p.cuando === "estado" && p.estados?.includes(m.estado) && cual(p)) out.push({ p, momento: m.estado });
    else if (p.cuando === "reserva" && p.solo_cualifica && p.y_setter && cualifica !== true && setter) out.push({ p, momento: "reserva" });
  }
  return out;
}
export type PasoReserva = "calendario" | "contacto" | "preguntas";
export const PASOS_RESERVA: { k: PasoReserva; t: string; d: string }[] = [
  { k: "calendario", t: "Calendario", d: "Elige día y hora" },
  { k: "contacto", t: "Datos de contacto", d: "Nombre, email y teléfono" },
  { k: "preguntas", t: "Preguntas", d: "El formulario" },
];
export const PASOS_DEFECTO: PasoReserva[] = ["calendario", "contacto", "preguntas"];
/** Orden válido (los tres pasos, cada uno una vez); si no, el de siempre. */
export const pasosDe = (a: Pick<Agenda, "pasos">): PasoReserva[] => {
  const p = (a.pasos ?? []).filter((x) => PASOS_DEFECTO.includes(x));
  return p.length === 3 && new Set(p).size === 3 ? p : PASOS_DEFECTO;
};
/** Cualificación de las respuestas: cualifica, requiere setteo o no cualifica. */
export type Cualificacion = "cualifica" | "setteo" | "no_cualifica";
export const CUALIFICACION: Record<Cualificacion, { t: string; color: string }> = {
  cualifica: { t: "Cualifica", color: "#16a34a" }, setteo: { t: "Requiere setteo", color: "#f97316" }, no_cualifica: { t: "No cualifica", color: "#dc2626" },
};
/** Qué se hace tras el formulario. no_cualifica: avisar = mantener la cita como «pendiente de setteo» y avisar · cancelar · bloquear = no dejar reservar.
 *  Requiere setteo: siempre mantiene la cita como «pendiente de setteo» y avisa. */
export type Prellamada = { no_cualifica?: AccionNoCualifica; mensaje_bloqueo?: string; whatsapp?: string };
export type Apariencia = { logo?: string; /** Ancho del logo en px (por defecto 100). */ logo_ancho?: number; color?: string; aviso?: string; aviso_fondo?: string;
  /** Diseño del formulario tras elegir hora: «simple» = todas las preguntas juntas (por defecto) · «pasos» = una pregunta cada vez, tipo Typeform. */
  diseno_form?: "simple" | "pasos";
  /** Datos de contacto que se piden (el teléfono siempre, obligatorio). Vacío = nombre y email obligatorios. */
  contacto?: Partial<Record<CampoContacto, PideCampo>> };
export type CampoContacto = "nombre" | "email" | "instagram";
export type PideCampo = "obligatorio" | "opcional" | "no";
export const CAMPOS_CONTACTO: { k: CampoContacto; t: string; def: PideCampo }[] = [
  { k: "nombre", t: "Nombre completo", def: "obligatorio" },
  { k: "email", t: "Email", def: "obligatorio" },
  { k: "instagram", t: "Usuario de Instagram", def: "no" },
];
/** Campos de contacto de la reserva según el calendario (teléfono siempre y obligatorio). */
export function camposContacto(ap?: Apariencia | null): Pregunta[] {
  const pide = (k: CampoContacto) => ap?.contacto?.[k] ?? CAMPOS_CONTACTO.find((c) => c.k === k)!.def;
  const out: Pregunta[] = [];
  if (pide("nombre") !== "no") out.push({ id: "nombre", tipo: "texto", titulo: "Nombre completo", obligatoria: pide("nombre") === "obligatorio", campo: "nombre" });
  if (pide("email") !== "no") out.push({ id: "email", tipo: "email", titulo: "Email", obligatoria: pide("email") === "obligatorio", campo: "email" });
  out.push({ id: "telefono", tipo: "telefono", titulo: "Teléfono (WhatsApp)", obligatoria: true, campo: "telefono" });
  if (pide("instagram") !== "no") out.push({ id: "instagram", tipo: "texto", titulo: "Usuario de Instagram", obligatoria: pide("instagram") === "obligatorio", campo: "instagram" });
  return out;
}
export const LOGO_ANCHO = { def: 100, min: 40, max: 210 };
export const anchoLogo = (n?: number) => Math.round(Math.min(LOGO_ANCHO.max, Math.max(LOGO_ANCHO.min, Number(n) || LOGO_ANCHO.def)));
export const COLOR_MARCA = "#f9b900";
export type Respuesta = { id: string; titulo: string; valor: string | string[] };
export type Cita = {
  id: string; empresa_id: string; agenda_id: string | null; equipo_id: string | null; inicio: string; fin: string;
  estado: string; cualifica: boolean | null; motivos: string[]; nombre: string | null; email: string | null; telefono: string | null;
  instagram: string | null; respuestas: Respuesta[]; atribucion: Record<string, string>; setter: string | null;
  /** Resultado de la atribución automática (IA o setter y cuánto cobra), ver atribucion.ts. */
  /** A quién se atribuye la reserva (ver atribucion.ts). Las antiguas traían tipo «humano» y pagos. */
  atribucion_setter?: { tipo: "setter" | "ia" | "repartida" | "humano"; a?: string[]; pagos?: { setter: string; importe: number }[]; porque: string[]; sin_autor: number; reglas: string } | null;
  meet_url: string | null; created_at: string;
  token?: string; zona?: string | null; enlace?: string | null; momento?: string | null;
  /** Nota de lead (0–10) que aprende de las respuestas de quien compra, y por qué. */ nota_lead?: number | null; nota_frase?: string | null; google_event_id?: string | null; updated_at?: string;
  /** Cambios de la llamada: {t, tipo: reagendada|cancelada|cambio_closer, por: lead|equipo, motivo, antes, quien…}. */
  historial?: { t: string; tipo: string; por?: string; motivo?: string | null; antes?: string; quien?: string | null; closer_antes?: string; closer?: string }[] | null;
};

/** Grupos de calendarios (= fuente de captación), con los nombres de GHL. */
export const FUENTES_AGENDA = [
  { k: "organico", t: "Orgánico (Setters)" },
  { k: "webinar", t: "Webinar" },
  { k: "vsl", t: "VSL" },
  { k: "oferta", t: "La última bala" },
  { k: "diabetes", t: "Cómete la Diabetes" },
  { k: "otra", t: "No agrupado" },
];
/**
 * Estados de una llamada, en el orden en que suele avanzar. color = color en la app; google = colorId de Google Calendar.
 * oculto: estados antiguos o internos que ya no se ofrecen para elegir (se siguen pintando si alguna llamada los tiene).
 */
export const ESTADOS_CITA: { k: string; t: string; color: string; google: string; ayuda: string; oculto?: boolean; auto?: boolean; metrica?: string }[] = [
  { k: "agendada", t: "Sin contactar", color: "#3b82f6", google: "9", ayuda: "Reservada; nadie le ha escrito todavía" },
  { k: "pendiente_setteo", t: "Pendiente de setteo", color: "#f97316", google: "6", ayuda: "No cualifica: el setter tiene que hablar con el lead" },
  { k: "confirmada", t: "Confirmada por setter", color: "#eab308", google: "5", ayuda: "El setter le escribió y confirmó la llamada" },
  { k: "contactada", t: "Contactada por closer", color: "#8b5cf6", google: "3", ayuda: "El closer ya le ha contactado" },
  { k: "pendiente_reagenda", t: "Pendiente de reagenda", color: "#06b6d4", google: "7", ayuda: "Hay que buscarle otra hora. Mientras no se reagende, en las métricas cuenta como cancelada", metrica: "cancelada" },
  { k: "no_cualifica_pre", t: "No cualifica (prellamada)", color: "#a16207", google: "1", ayuda: "La cancelamos nosotros antes de la llamada porque no cualifica (el motivo va en las notas)" },
  { k: "cancelada", t: "Cancelada", color: "#9ca3af", google: "8", ayuda: "La canceló el lead (sale tachada)" },
  // Después de la llamada
  { k: "no_asiste", t: "No asiste", color: "#9ca3af", google: "8", ayuda: "No se presentó y no avisó" },
  // «Falta resultado» no se elige a mano: lo pone la grabación cuando la llamada se hizo y aún no tiene resultado.
  { k: "realizada", t: "Falta resultado", color: "#0f766e", google: "7", ayuda: "La llamada se hizo (lo dice la grabación) y falta poner cómo fue", auto: true },
  { k: "en_fup", t: "En follow-up", color: "#ca8a04", google: "5", ayuda: "Llamada hecha; hay que volver a hablar en la fecha del follow-up" },
  { k: "reserva", t: "Reserva", color: "#2563eb", google: "9", ayuda: "Ha pagado la señal; falta el resto del pago" },
  { k: "cerrada", t: "Cerrada", color: "#16a34a", google: "10", ayuda: "Llamada hecha y venta cerrada (pagada)" },
  { k: "no_cerrada", t: "No cerrada", color: "#dc2626", google: "11", ayuda: "Llamada hecha sin venta (con el motivo)" },
  { k: "devolucion", t: "Devolución", color: "#7c2d12", google: "11", ayuda: "Compró y se le devolvió el dinero: no cuenta como venta" },
  { k: "realizada_no_cualifica", t: "No cualifica (tras la llamada)", color: "#db2777", google: "4", ayuda: "Llamada hecha, pero no cualificaba (el motivo va en las notas)" },
  { k: "reagendada", t: "Reagendada", color: "#9ca3af", google: "8", ayuda: "Estado antiguo", oculto: true },
];
export const estadoDe = (k: string) => ESTADOS_CITA.find((e) => e.k === k) ?? { k, t: k, color: "#667085", google: "8", ayuda: "", oculto: true };
/** Estado con el que cuenta una llamada en las métricas (pendiente de reagenda sin reagendar = cancelada). */
export const estadoMetrica = (k: string) => estadoDe(k).metrica ?? k;
/** Llamada que hay que volver a agendar: no ocupa la agenda ni recibe recordatorios; al ponerle hora nueva vuelve a estar en pie (estadoAlReagendar). */
export const POR_REAGENDAR = "pendiente_reagenda";
/** Estados que se pueden elegir a mano. */
export const ESTADOS_ELEGIBLES = ESTADOS_CITA.filter((e) => !e.oculto && !e.auto);
/** Estados que se ven (leyendas, filtros, píxeles): también los que se ponen solos. */
export const ESTADOS_VISIBLES = ESTADOS_CITA.filter((e) => !e.oculto);
/** Llamada ya hecha (con o sin resultado). */
export const HECHAS = ["realizada", "en_fup", "reserva", "cerrada", "no_cerrada", "devolucion", "realizada_no_cualifica"];
/** Venta: cerrada o reserva (la devolución no cuenta). */
export const VENTAS = ["cerrada", "reserva"];
/** Llamada hecha con resultado de venta decidido o en curso (para el % de cierre). */
export const CON_RESULTADO = ["en_fup", "reserva", "cerrada", "no_cerrada", "devolucion"];
/** Llamadas que siguen en pie (ocupan la agenda y reciben recordatorios). */
export const ACTIVAS = ["agendada", "pendiente_setteo", "confirmada", "contactada"];
/** Llamadas a las que se les puede poner otra hora: las que siguen en pie, las pendientes de reagenda, a las que no vino y las canceladas. Las ya hechas, no. */
export const REAGENDABLES = [...ACTIVAS, POR_REAGENDAR, "no_asiste", "cancelada"];
/** Estado de una llamada al ponerle hora nueva. Si seguía en pie (o ya se hizo), no cambia. Si no, vuelve a estar en pie:
 *  las de venta quedan como confirmadas por quien la reagenda (closer: «Contactada por closer»; setter desde su chat: «Confirmada por setter»);
 *  si elige el lead con el enlace que le mandó el closer (tiene día para volver a escribirle), «Confirmada por setter», para que le salga al closer
 *  en Nuevas; el resto, «Sin contactar». */
export function estadoAlReagendar(estado: string, venta: boolean, por: "closer" | "setter" | "lead", conSeguimiento = false): string {
  if (ACTIVAS.includes(estado) || !REAGENDABLES.includes(estado)) return estado;
  if (!venta) return "agendada";
  if (por === "closer") return "contactada";
  return por === "setter" || conSeguimiento ? "confirmada" : "agendada";
}

/** Respuestas que hacen que no cualifique, con el motivo («Salud: Embarazo»). */
export function motivosNoCualifica(preguntas: Pregunta[], respuestas: Record<string, string | string[]>): string[] {
  const out: string[] = [];
  for (const p of preguntas) {
    if (p.tipo !== "opcion" && p.tipo !== "multiple") continue;
    const v = respuestas[p.id];
    const elegidas = Array.isArray(v) ? v : v ? [v] : [];
    for (const o of p.opciones ?? []) if (o.no_cualifica && elegidas.includes(o.t)) out.push(`${p.corto || p.titulo}: ${o.t}`);
  }
  return out;
}

/** Formulario para la página pública: sin las reglas internas. */
export const formPublico = (f: Formulario) => ({
  nombre: f.nombre,
  preguntas: f.preguntas.map((p) => ({ ...p, opciones: p.opciones?.map((o) => ({ t: o.t })) })),
  ajustes: { whatsapp: f.ajustes?.whatsapp },
});

// ───── Fechas en la zona horaria de cada persona ─────
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function partes(fecha: Date, zona: string) {
  let f = fmtCache.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short" });
    fmtCache.set(zona, f);
  }
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(fecha)) o[p.type] = p.value;
  return o;
}
/** Minutos que la zona va por delante de UTC en ese instante. */
function desfase(instante: Date, zona: string) {
  const o = partes(instante, zona);
  const comoUtc = Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute, +o.second);
  return Math.round((comoUtc - instante.getTime()) / 60000);
}
/** «2026-12-14» + «09:30» en Europe/Madrid → instante UTC. */
export function aUtc(fecha: string, hora: string, zona: string): Date {
  const [y, m, d] = fecha.split("-").map(Number), [h, mi] = hora.split(":").map(Number);
  const ingenuo = Date.UTC(y, m - 1, d, h, mi);
  let t = ingenuo - desfase(new Date(ingenuo), zona) * 60000;
  t = ingenuo - desfase(new Date(t), zona) * 60000; // segunda pasada por si cae en cambio de hora
  return new Date(t);
}
/** Fecha (AAAA-MM-DD) de un instante en una zona. */
export function fechaEn(instante: Date, zona: string) {
  const o = partes(instante, zona);
  return `${o.year}-${o.month}-${o.day}`;
}
const sumarDias = (f: string, n: number) => {
  const d = new Date(f + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const diaSemana = (f: string) => String(new Date(f + "T12:00:00Z").getUTCDay()) as keyof Horario;

/** Franjas de trabajo de una persona en un día (las excepciones mandan sobre el horario semanal). */
export function franjasDia(p: Persona, fecha: string): Franja[] {
  const ex = p.excepciones?.find((e) => e.fecha === fecha);
  if (ex) return ex.franjas ?? [];
  return p.horario?.[diaSemana(fecha)] ?? [];
}

export type Ocupado = { equipo_id: string; inicio: number; fin: number; agenda_id?: string | null; /** Qué es (para «Revisar calendario»). */ t?: string };
export type Hueco = { inicio: string; libres: string[] };

/**
 * Horas que se pueden reservar en una agenda. Se ofrece una hora si al menos un closer de la agenda trabaja,
 * no tiene nada en su Google Calendar ni otra cita, y (si la agenda admite varias por hueco) no ha llegado al tope.
 */
/** Tipos de agendamiento: quién atiende cada reserva. */
export type ModoAgenda = "individual" | "rotativo" | "colectivo" | "grupal";
export const MODOS_AGENDA: { k: ModoAgenda; t: string; corto: string; como: string[] }[] = [
  { k: "individual", t: "Individual", corto: "Siempre la misma persona.",
    como: ["Las llamadas son siempre con una sola persona (por ejemplo, tu agenda propia).", "Salen las horas en que esa persona tiene horario y no está ocupada (en la app o en su Google Calendar)."] },
  { k: "rotativo", t: "Round robin (rotativo)", corto: "Varias personas; cada reserva va a una sola.",
    como: ["Una hora sale libre si AL MENOS UNA de las personas del calendario está libre a esa hora.", "Cuando el lead reserva, la llamada se asigna a una sola persona de las que están libres a esa hora, según el reparto que elijas abajo."] },
  { k: "colectivo", t: "Colectiva", corto: "La llamada es con todas las personas a la vez.",
    como: ["Solo salen las horas en que TODAS las personas del calendario están libres a la vez (por ejemplo, setter + closer).", "La llamada se crea en el Google Calendar de la persona con más prioridad y las demás van invitadas (aceptada), así ese hueco queda ocupado para todas."] },
  { k: "grupal", t: "Grupal (clase)", corto: "Varios leads reservan la misma hora.",
    como: ["Varias personas pueden reservar la misma hora, hasta el máximo que pongas (sesiones de grupo, reuniones de equipo…).", "Cada hora sigue saliendo mientras no esté llena; la asigna como un round robin."] },
];
export const modoDe = (a: Pick<Agenda, "modo">): ModoAgenda => a.modo ?? "rotativo";

/** ¿Ha llegado esta persona a su máximo de llamadas ese día? (en este calendario o en total). Devuelve el motivo o null. */
export function topeDia(a: Agenda, p: Persona, ocupado: Ocupado[], t: number): string | null {
  const m = a.miembros.find((x) => x.equipo_id === p.id);
  const enCal = m?.max_dia && m.max_dia > 0 ? m.max_dia : null, total = p.max_llamadas_dia && p.max_llamadas_dia > 0 ? p.max_llamadas_dia : null;
  if (!enCal && !total) return null;
  const dia = fechaEn(new Date(t), p.zona);
  const delDia = ocupado.filter((o) => o.equipo_id === p.id && o.agenda_id !== "google" && fechaEn(new Date(o.inicio), p.zona) === dia);
  // Las llamadas de esta misma hora (grupales) no cuentan: no se crea una llamada nueva, se suma a esa.
  if (enCal && delDia.filter((o) => o.agenda_id === a.id && o.inicio !== t).length >= enCal) return `Ya tiene ${enCal} llamada(s) ese día en este calendario (su máximo)`;
  if (total && delDia.filter((o) => !(o.agenda_id === a.id && o.inicio === t)).length >= total) return `Ya tiene ${total} llamada(s) ese día en total (su máximo)`;
  return null;
}

export function calcularHuecos(a: Agenda, equipo: Persona[], ocupado: Ocupado[], ahora: Date, zonaAgenda = "Europe/Madrid"): Hueco[] {
  const miembros = a.miembros.map((m) => equipo.find((p) => p.id === m.equipo_id && p.activo)).filter(Boolean) as Persona[];
  if (!miembros.length) return [];
  const minimo = ahora.getTime() + a.antelacion_h * 3600e3;
  const dur = a.duracion_min * 60e3, paso = Math.max(5, a.intervalo_min) * 60e3;
  const porHueco = Math.max(1, a.por_hueco);
  const antes = Math.max(0, a.margen_antes_min ?? 0) * 60e3, despues = Math.max(0, a.margen_despues_min ?? 0) * 60e3;
  const huecos = new Map<number, Set<string>>();
  // Límite de horario del enlace (en la zona de la agenda): la llamada entera tiene que caber dentro de una franja.
  const limite = a.limite_horario && Object.keys(a.limite_horario).length ? a.limite_horario : null;
  const procesarDia = (dia: string, franjasDe: (p: Persona) => Franja[]) => {
    let alguno = false;
    const ventanas = limite ? (limite[diaSemana(dia)] ?? []).map(([i, f]) => [aUtc(dia, i, zonaAgenda).getTime(), aUtc(dia, f, zonaAgenda).getTime()]) : null;
    if (ventanas && !ventanas.length) return false;
    for (const p of miembros) {
      for (const [ini, fin] of franjasDe(p)) {
        const desde = aUtc(dia, ini, p.zona).getTime(), hasta = aUtc(dia, fin, p.zona).getTime();
        // Con horario de enlace, las horas empiezan al inicio de cada franja del enlace (si no, al inicio del horario del closer).
        const inicios = ventanas ? ventanas.map(([i]) => i) : [desde];
        const candidatas = new Set<number>();
        for (const i0 of inicios) for (let t = i0; t + dur <= hasta; t += paso) if (t >= desde) candidatas.add(t);
        for (const t of [...candidatas].sort((x, y) => x - y)) {
          if (t < minimo) continue;
          if (ventanas && !ventanas.some(([i, f]) => t >= i && t + dur <= f)) continue;
          const choques = ocupado.filter((o) => o.equipo_id === p.id && o.inicio < t + dur + despues && o.fin > t - antes);
          const mismaHora = choques.filter((o) => o.agenda_id === a.id && o.inicio === t).length;
          const otros = choques.length - mismaHora;
          if (otros > 0 || mismaHora >= porHueco || topeDia(a, p, ocupado, t)) continue;
          if (!huecos.has(t)) huecos.set(t, new Set());
          huecos.get(t)!.add(p.id);
          alguno = true;
        }
      }
    }
    return alguno;
  };
  let dia = fechaEn(new Date(minimo), zonaAgenda), diasConHueco = 0;
  const hoyAgenda = fechaEn(ahora, zonaAgenda);
  for (let i = 0; i < 60 && diasConHueco < a.ventana_dias; i++, dia = sumarDias(dia, 1)) {
    if (!a.solo_dias_disponibles && i > 0 && Math.round((Date.parse(dia) - Date.parse(hoyAgenda)) / 864e5) >= a.ventana_dias) break;
    if (procesarDia(dia, (p) => franjasDia(p, dia)) || !a.solo_dias_disponibles) diasConHueco++;
  }
  // Día extra: si quedan pocos huecos, se abren más días (con las reglas del calendario).
  const x = a.dia_extra;
  if (x?.activo) {
    const max = Math.max(1, x.max ?? 1);
    const inicioCal = fechaEn(new Date(minimo), zonaAgenda);
    const franjaDe = (c: CondicionExtra) => (c.cuenta_franja?.[0] && c.cuenta_franja?.[1] ? c.cuenta_franja : null);
    // Cada condición: huecos que cuentan = los de los próximos N días (si se eligió) o todos, dentro de su franja
    // (p. ej. «la tarde», hora de la agenda). Los de los días extra siempre suman.
    const conds = condicionesExtra(x).map((c) => {
      const cf = franjaDe(c);
      const limite = c.en_dias && c.en_dias > 0 ? aUtc(sumarDias(inicioCal, c.en_dias), "00:00", zonaAgenda).getTime() : Infinity;
      const enFranja = (t: number) => {
        if (!cf) return true;
        const o = partes(new Date(t), zonaAgenda), hm = `${o.hour}:${o.minute}`;
        return hm >= cf[0] && hm < cf[1];
      };
      return { umbral: Math.max(1, c.menos_de ?? 1), limite, enFranja };
    });
    // Franja del día nuevo si «solo esa franja»: la de la primera condición que tenga franja.
    const cf = condicionesExtra(x).map(franjaDe).find(Boolean) ?? null;
    const previos = new Set(huecos.keys());
    const base = conds.map((c) => [...previos].filter((t) => t < c.limite && c.enFranja(t)).length);
    const falta = () => conds.some((c, i) => base[i] + [...huecos.keys()].filter((t) => !previos.has(t) && c.enFranja(t)).length < c.umbral);
    let abiertos = 0;
    for (let j = 0; j < 21 && abiertos < max && falta(); j++, dia = sumarDias(dia, 1)) {
      if (x.dias?.length && !x.dias.includes(diaSemana(dia))) continue;
      const franjasExtra = (p: Persona): Franja[] => {
        const ex = p.excepciones?.find((e) => e.fecha === dia);
        if (ex && !(ex.franjas ?? []).length) return []; // el closer cerró ese día a propósito
        const fr = x.franjas?.length ? x.franjas : franjasDia(p, dia);
        if (!(cf && x.solo_franja)) return fr;
        // Solo la franja que contaba (en hora de la agenda, pasada a la zona del closer), dentro de su horario.
        const [ci, cfin] = [aUtc(dia, cf[0], zonaAgenda).getTime(), aUtc(dia, cf[1], zonaAgenda).getTime()];
        const hmZ = (t: number) => { const o = partes(new Date(t), p.zona); return `${o.hour}:${o.minute}`; };
        return fr.map(([i, f]): Franja => {
          const a0 = Math.max(aUtc(dia, i, p.zona).getTime(), ci), b0 = Math.min(aUtc(dia, f, p.zona).getTime(), cfin);
          return b0 > a0 ? [hmZ(a0), hmZ(b0)] : ["", ""];
        }).filter(([i]) => i);
      };
      const previo = huecos.size;
      procesarDia(dia, franjasExtra);
      if (huecos.size > previo) abiertos++;
    }
  }
  // Colectiva: solo las horas en que están libres todas las personas del calendario.
  const todos = modoDe(a) === "colectivo" ? miembros.length : 1;
  return [...huecos.entries()].filter(([, s]) => s.size >= todos).sort((x, y) => x[0] - y[0]).map(([t, s]) => ({ inicio: new Date(t).toISOString(), libres: [...s] }));
}

/** Una hora revisada: libre (con qué closers) o el porqué de que no se ofrezca. */
/** Estado de cada closer en una hora: libre, ocupado (otra llamada, Google, hueco lleno…) o cerrado (no trabaja, día cerrado, desactivado). */
export type EstadoCloser = "libre" | "ocupado" | "cerrado";
export type HuecoRevisado = { inicio: string; libre: boolean; libres: string[]; motivo: string; detalle: { equipo_id: string; motivo: string; estado?: EstadoCloser }[] };

/**
 * «Revisar calendario»: todas las horas de los próximos días con el motivo de cada una.
 * Libre = la ofrece calcularHuecos. Si no, se explica: aviso mínimo, horario del enlace, días vista o qué tiene cada closer.
 */
export function revisarHuecos(a: Agenda, equipo: Persona[], ocupado: Ocupado[], ahora: Date, zonaAgenda = "Europe/Madrid", nDias = 7, desdeDia?: string): { fecha: string; horas: HuecoRevisado[] }[] {
  const ofrecidos = new Map(calcularHuecos(a, equipo, ocupado, ahora, zonaAgenda).map((h) => [Date.parse(h.inicio), h.libres]));
  const minimo = ahora.getTime() + a.antelacion_h * 3600e3;
  const dur = a.duracion_min * 60e3, paso = Math.max(5, a.intervalo_min) * 60e3, porHueco = Math.max(1, a.por_hueco);
  const antes = Math.max(0, a.margen_antes_min ?? 0) * 60e3, despues = Math.max(0, a.margen_despues_min ?? 0) * 60e3;
  const limite = a.limite_horario && Object.keys(a.limite_horario).length ? a.limite_horario : null;
  const hm = (t: number, z: string) => { const o = partes(new Date(t), z); return `${o.hour}:${o.minute}`; };
  const out: { fecha: string; horas: HuecoRevisado[] }[] = [];
  let dia = desdeDia && /^\d{4}-\d{2}-\d{2}$/.test(desdeDia) ? desdeDia : fechaEn(ahora, zonaAgenda);
  // Qué le pasa a cada closer a esa hora (sirve para explicar el hueco y para ver quién está libre, ocupado o sin abrir).
  const deCloser = (m: Miembro, t: number): HuecoRevisado["detalle"][number] => {
    const p = equipo.find((x) => x.id === m.equipo_id);
    if (!p || !p.activo) return { equipo_id: m.equipo_id, motivo: "Closer desactivado", estado: "cerrado" };
    const fp = fechaEn(new Date(t), p.zona);
    const ex = p.excepciones?.find((e) => e.fecha === fp);
    if (ex && !(ex.franjas ?? []).length) return { equipo_id: p.id, motivo: "Ha cerrado ese día", estado: "cerrado" };
    const dentro = franjasDia(p, fp).some(([i, f]) => t >= aUtc(fp, i, p.zona).getTime() && t + dur <= aUtc(fp, f, p.zona).getTime());
    if (!dentro) {
      const fr = franjasDia(p, fp);
      return { equipo_id: p.id, motivo: fr.length ? `No trabaja a esa hora (su horario: ${fr.map(([i, f]) => `${i}–${f}`).join(", ")}, ${p.zona.replace(/_/g, " ")})` : "No trabaja ese día", estado: "cerrado" };
    }
    const choques = ocupado.filter((o) => o.equipo_id === p.id && o.inicio < t + dur + despues && o.fin > t - antes);
    const mismaHora = choques.filter((o) => o.agenda_id === a.id && o.inicio === t);
    const otros = choques.filter((o) => !mismaHora.includes(o));
    const porMargen = otros.length && otros.every((o) => !(o.inicio < t + dur && o.fin > t)) ? " · cae en el tiempo libre antes/después de la llamada" : "";
    if (otros.length) return { equipo_id: p.id, motivo: otros.map((o) => `${o.t ?? (o.agenda_id === "google" ? "Ocupado en Google Calendar" : "Otra llamada")} (${hm(o.inicio, zonaAgenda)}–${hm(o.fin, zonaAgenda)})`).join(" · ") + porMargen, estado: "ocupado" };
    if (mismaHora.length >= porHueco) return { equipo_id: p.id, motivo: `Hueco lleno (${mismaHora.length} de ${porHueco})`, estado: "ocupado" };
    const tope = topeDia(a, p, ocupado, t);
    if (tope) return { equipo_id: p.id, motivo: tope, estado: "ocupado" };
    const fr = franjasDia(p, fp).find(([i, f]) => t >= aUtc(fp, i, p.zona).getTime() && t + dur <= aUtc(fp, f, p.zona).getTime())!;
    const anclas = limite ? (limite[diaSemana(dia)] ?? []).map(([i]) => aUtc(dia, i, zonaAgenda).getTime()) : [aUtc(fp, fr[0], p.zona).getTime()];
    if (!anclas.some((x) => t >= x && Number.isInteger((t - x) / paso)))
      return { equipo_id: p.id, motivo: `No cuadra con el intervalo de ${a.intervalo_min} min desde el inicio del horario`, estado: "libre" };
    return { equipo_id: p.id, motivo: "Libre a esa hora", estado: "libre" };
  };
  for (let d = 0; d < Math.max(1, nDias); d++, dia = sumarDias(dia, 1)) {
    // Horas a revisar: las que salen del horario de cada closer (cada intervalo) y, para explicar los huecos,
    // las horas en punto de 8:00 a 22:00 (hora de la agenda) en las que no trabaja ningún closer.
    const ts = new Set<number>(), tramos: [number, number][] = [];
    for (const m of a.miembros) {
      const p = equipo.find((x) => x.id === m.equipo_id);
      if (!p) continue;
      for (const [ini, fin] of franjasDia(p, dia)) {
        const t0 = aUtc(dia, ini, p.zona).getTime(), h = aUtc(dia, fin, p.zona).getTime();
        tramos.push([t0, h]);
        const inicios = limite ? (limite[diaSemana(dia)] ?? []).map(([i]) => aUtc(dia, i, zonaAgenda).getTime()) : [];
        for (const i0 of inicios.length ? inicios : [t0]) for (let t = i0; t + dur <= h; t += paso) if (t >= t0) ts.add(t);
      }
    }
    for (let t = aUtc(dia, "08:00", zonaAgenda).getTime(), f = aUtc(dia, "22:00", zonaAgenda).getTime(); t + dur <= f; t += 3600e3)
      if (!tramos.some(([i, h]) => t < h && t + dur > i)) ts.add(t);
    const horas: HuecoRevisado[] = [...ts].filter((x) => fechaEn(new Date(x), zonaAgenda) === dia).sort((x, y) => x - y).map((t) => {
      const libres = ofrecidos.get(t);
      const r = (motivo: string, detalle: HuecoRevisado["detalle"] = a.miembros.map((m) => deCloser(m, t))): HuecoRevisado => ({ inicio: new Date(t).toISOString(), libre: false, libres: [], motivo, detalle });
      if (libres) return { inicio: new Date(t).toISOString(), libre: true, libres, motivo: "Libre",
        detalle: a.miembros.map((m) => (libres.includes(m.equipo_id) ? { equipo_id: m.equipo_id, motivo: "Libre", estado: "libre" as const } : deCloser(m, t))) };
      if (t + dur <= ahora.getTime()) return r("Ya ha pasado");
      if (t < minimo) return r(`Dentro del aviso mínimo (${a.antelacion_h < 1 ? Math.round(a.antelacion_h * 60) + " min" : +a.antelacion_h.toFixed(2) + " h"})`);
      if (limite) {
        const v = (limite[diaSemana(dia)] ?? []).map(([i, f]) => [aUtc(dia, i, zonaAgenda).getTime(), aUtc(dia, f, zonaAgenda).getTime()]);
        if (!v.some(([i, f]) => t >= i && t + dur <= f)) return r("Fuera del horario de este enlace");
      }
      if (!a.miembros.length) return r("El calendario no tiene closers");
      const detalle = a.miembros.map((m) => deCloser(m, t));
      const todosVista = detalle.every((x) => x.motivo.startsWith("Libre"));
      return r(todosVista ? `Fuera de los días vista (${a.ventana_dias}${a.solo_dias_disponibles ? " días con horas libres" : " días"})` : detalle.length === 1 ? detalle[0].motivo
        : modoDe(a) === "colectivo" && detalle.some((x) => x.estado === "libre") ? "Llamada colectiva: no están libres todas las personas a la vez" : "Ningún closer libre", detalle);
    });
    out.push({ fecha: dia, horas });
  }
  return out;
}

/** Elige el closer para una hora: por prioridad (alta primero) o repartiendo por igual; a igualdad, el que menos citas lleva. */
export function elegirCloser(a: Agenda, libres: string[], citasRecientes: Record<string, number>, lead?: { cualifica?: boolean | null; cierre?: Record<string, { pct: number; n: number }> }): string | null {
  if (!libres.length) return null;
  const prio = (id: string) => a.miembros.find((m) => m.equipo_id === id)?.prioridad ?? 0.5;
  const n = (id: string) => citasRecientes[id] ?? 0;
  if (a.reparto === "cualificacion" && modoDe(a) !== "colectivo" && lead?.cualifica != null) {
    // Lead bueno (cualifica o puntúa alto, según reparto_cfg.criterio) → primero los mejores; el resto → primero los demás,
    // para guardar las horas de los mejores. En manual, «mejores» = el orden elegido (X, si no Y, si no Z).
    const bueno = lead?.cualifica === true, cfg = a.reparto_cfg ?? {};
    let nota: (id: string) => number;
    if (cfg.modo === "manual") {
      const pref = cfg.preferidos ?? [];
      nota = (id) => (pref.includes(id) ? pref.length - pref.indexOf(id) : 0);
    } else {
      const cierre = lead?.cierre ?? {};
      const fiables = Object.values(cierre).filter((c) => c.n >= MIN_LLAMADAS_CIERRE);
      const media = fiables.length ? fiables.reduce((s, c) => s + c.pct, 0) / fiables.length : 0;
      nota = (id) => (cierre[id] && cierre[id].n >= MIN_LLAMADAS_CIERRE ? cierre[id].pct : media);
    }
    const orden = [...libres].sort((x, y) => (bueno ? nota(y) - nota(x) : nota(x) - nota(y)) || prio(y) - prio(x) || n(x) - n(y));
    return orden[0];
  }
  const orden = [...libres].sort((x, y) =>
    a.reparto === "equitativo" && modoDe(a) !== "colectivo" ? n(x) - n(y) || prio(y) - prio(x) : prio(y) - prio(x) || n(x) - n(y));
  return orden[0];
}

export const slugDe = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
export const idPregunta = () => "q" + Math.random().toString(36).slice(2, 9);

/** Página de confirmación: bloques que ve el lead al reservar. Una por resultado del formulario. */
export type TipoBloqueFin = "titulo" | "cita" | "texto" | "calendario" | "meet" | "whatsapp" | "boton" | "video" | "imagen";
export type ColoresBoton = { texto?: string; fondo?: string; borde?: string };
export type BloqueFin = {
  id: string; t: TipoBloqueFin; texto?: string; url?: string;
  /** En grande, dentro de un recuadro destacado (por defecto solo «Añadir a mi calendario»). */
  grande?: boolean;
  /** Texto del recuadro destacado (con formato). Vacío en «calendario» = «Último paso: guarda la llamada…». */
  cabecera?: string;
  /** Título: false = sin el check. */
  check?: boolean;
  /** Botones: colores de letra, relleno y borde (vacío = los de la marca). */
  colores?: ColoresBoton;
};
/** Bloques que se pueden poner en grande y los que llevan botón (colores). */
export const PUEDE_GRANDE: TipoBloqueFin[] = ["texto", "calendario", "meet", "whatsapp", "boton", "video", "imagen"];
export const CON_BOTON: TipoBloqueFin[] = ["calendario", "meet", "whatsapp", "boton"];
export const grandeDe = (b: BloqueFin) => (PUEDE_GRANDE.includes(b.t) ? b.grande ?? b.t === "calendario" : false);
export const CABECERA_CALENDARIO = "📅 <b>Último paso:</b> guarda la llamada en tu calendario para no olvidarla";
export type ResultadoReserva = "cualifica" | "setteo" | "no_cualifica";
export type PaginaFin = { /** solo setteo/no_cualifica: true = igual que la de «Cualifica» */ igual?: boolean; url?: string; bloques?: BloqueFin[] };
export type Gracias = { titulo?: string; mensaje?: string; url?: string; paginas?: Partial<Record<ResultadoReserva, PaginaFin>> };
export const RESULTADOS_RESERVA: { k: ResultadoReserva; t: string; color: string }[] = [
  { k: "cualifica", t: "Cualifica", color: "#16a34a" },
  { k: "setteo", t: "Requiere setteo", color: "#f97316" },
  { k: "no_cualifica", t: "No cualifica", color: "#dc2626" },
];
export const BLOQUES_FIN: { t: TipoBloqueFin; nombre: string; d: string }[] = [
  { t: "titulo", nombre: "Título", d: "Con o sin el check" },
  { t: "cita", nombre: "Datos de la llamada", d: "Día, hora, zona y con quién" },
  { t: "texto", nombre: "Texto", d: "Con negrita, cursiva, listas…" },
  { t: "calendario", nombre: "Añadir a mi calendario", d: "Google, Apple, Outlook" },
  { t: "meet", nombre: "Botón de la videollamada", d: "Enlace de Meet o Zoom" },
  { t: "whatsapp", nombre: "Confirmar por WhatsApp", d: "Abre WhatsApp con «CONFIRMO»" },
  { t: "boton", nombre: "Botón con enlace", d: "A la web que quieras" },
  { t: "video", nombre: "Vídeo", d: "YouTube, Vimeo o Loom" },
  { t: "imagen", nombre: "Imagen", d: "Dirección de la imagen" },
];
export const TITULO_GRACIAS = "¡Tu llamada está reservada!";
export const MENSAJE_GRACIAS = "Te escribiremos por WhatsApp para confirmar la llamada. Asegúrate de estar en un lugar tranquilo y conéctate 5 minutos antes.";
/** La página de siempre (la que había antes de poder diseñarla). */
export function bloquesDefecto(g?: { titulo?: string; mensaje?: string } | null): BloqueFin[] {
  return [
    { id: "b1", t: "titulo", texto: g?.titulo || TITULO_GRACIAS }, { id: "b2", t: "cita" }, { id: "b3", t: "texto", texto: g?.mensaje || MENSAJE_GRACIAS },
    { id: "b4", t: "calendario" }, { id: "b5", t: "meet" }, { id: "b6", t: "whatsapp" },
  ];
}
/** Qué página ve el lead según el resultado: url (otra web) o bloques. */
export function paginaFin(g: Gracias | null | undefined, res: ResultadoReserva): { url: string | null; bloques: BloqueFin[] } {
  const base = g?.paginas?.cualifica;
  const p = res !== "cualifica" && g?.paginas?.[res] && g.paginas[res]!.igual === false ? g.paginas[res]! : base;
  if (!p) return { url: g?.url || null, bloques: bloquesDefecto(g) };
  return { url: p.url || null, bloques: p.bloques?.length ? p.bloques : bloquesDefecto(g) };
}

/** El calendario tal como lo ve un enlace concreto (sus ajustes pisan los del calendario). */
export function conEnlace(a: Agenda, slug: string): Agenda & { enlace: string | null } {
  const e = (a.enlaces ?? []).find((x) => x.slug === slug);
  if (!e) return { ...a, enlace: null };
  const { slug: _s, nombre: _n, activo, ...cambios } = e;
  const limpio = Object.fromEntries(Object.entries(cambios).filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)
    && !(typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length)));
  return { ...a, ...limpio, activo: a.activo && activo !== false, enlace: e.slug };
}

/** Quién del equipo es el coach de un cliente: por email, usuario o nombre (el completo o, si solo hay uno así, el primer nombre). */
export function coachEnEquipo(coach: { nombre?: string | null; email?: string | null; user_id?: string | null }, equipo: { id: string; nombre: string; email?: string | null; user_id?: string | null }[]): string | null {
  const n = (t?: string | null) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const em = n(coach.email);
  if (em) { const p = equipo.find((e) => n(e.email) === em); if (p) return p.id; }
  if (coach.user_id) { const p = equipo.find((e) => e.user_id === coach.user_id); if (p) return p.id; }
  const nom = n(coach.nombre);
  if (!nom) return null;
  const igual = equipo.find((e) => n(e.nombre) === nom);
  if (igual) return igual.id;
  const pri = nom.split(" ")[0];
  const mismos = equipo.filter((e) => n(e.nombre).split(" ")[0] === pri);
  return mismos.length === 1 ? mismos[0].id : null;
}

/** El teléfono siempre es obligatorio: si el formulario no lo pregunta, se añade. */
export const PREGUNTA_TELEFONO: Pregunta = { id: "telefono", tipo: "telefono", titulo: "Teléfono (WhatsApp)", obligatoria: true, campo: "telefono" };
export function conTelefono(ps: Pregunta[]): Pregunta[] {
  if (ps.some((p) => p.campo === "telefono" || p.tipo === "telefono")) return ps.map((p) => (p.campo === "telefono" || p.tipo === "telefono" ? { ...p, obligatoria: true, campo: "telefono" } : p));
  const i = ps.findIndex((p) => p.campo === "email" || p.tipo === "email");
  const out = [...ps];
  out.splice(i >= 0 ? i + 1 : Math.min(1, out.length), 0, PREGUNTA_TELEFONO);
  return out;
}

/** Origen del lead a partir de los parámetros del enlace (utm, anuncio, reel…), con nombres legibles. */
const ORIGEN: Record<string, string> = {
  utm_source: "Fuente", utm_medium: "Medio", utm_campaign: "Campaña", utm_content: "Anuncio", utm_term: "Conjunto",
  ad_id: "ID anuncio", adset_id: "ID conjunto", campaign_id: "ID campaña", angulo: "Ángulo", reel: "Reel", post: "Publicación",
  palabra: "Palabra clave", keyword: "Palabra clave", origen: "Origen", zc: "ID lead ZeroChats", lead_id: "ID lead",
};
export function origenDe(atrib: Record<string, string>): [string, string][] {
  return Object.entries(atrib ?? {}).filter(([k, v]) => v && !["fbclid", "gclid", "_gl", "ttclid"].includes(k)).map(([k, v]) => [ORIGEN[k] ?? k, v]);
}

/** Nombre del evento en Google Calendar. Variables: {lead}, {calendario}, {closer}. */
export const TITULO_EVENTO = "Llamada FitManPower · {lead}";
export function tituloEvento(plantilla: string | null | undefined, v: { lead?: string | null; calendario?: string | null; closer?: string | null }): string {
  const t = (plantilla || TITULO_EVENTO).replace(/\{(lead|calendario|closer)\}/g, (_, k: "lead" | "calendario" | "closer") => (v[k] ?? "").trim() || (k === "lead" ? "Lead" : ""));
  return t.replace(/\s+/g, " ").replace(/\s*[·-]\s*$/, "").trim().slice(0, 200) || "Llamada";
}


// ───── Notificaciones de cada calendario ─────
/** Cuándo salta un aviso. */
export type Momento = "reservada" | "recordatorio" | "cancelada" | "reagendada" | "no_asiste";
export type CanalAviso = "email" | "whatsapp" | "slack";
/**
 * Un aviso configurable. desde:
 *  - email: "admin" (Gmail elegido en Conexiones), "closer" (Gmail del closer de la llamada), "resend" o un email del equipo con Google conectado.
 *  - whatsapp: "closer" (número del closer) o "empresa".
 *  - slack: "" = el Slack de Conexiones, o una URL de webhook (otro canal).
 */
export type Notificacion = {
  id: string; activo: boolean; momento: Momento; antes_min?: number; canal: CanalAviso; para: "lead" | "closer" | "setter";
  desde?: string; asunto?: string; texto?: string; enlaces?: boolean; solo?: "todas" | "cualifica" | "no_cualifica";
  /** Texto fijo (con variables) o escrito por la IA para esa persona (lee sus respuestas y, si se marca, su conversación). */
  modo?: "fijo" | "ia"; ia?: { instrucciones?: string; conversacion?: boolean };
  /** Horas en las que no se escribe (hora de quien lo recibe), p. ej. 22:00 → 09:00. Si toca dentro, se manda al acabar;
   *  y si al acabar ya habría pasado la llamada, justo antes de que empiecen. */
  silencio?: { desde: string; hasta: string } | null;
  /** Resultado de la agenda al que va (vacío = a todos). Sustituye a «solo». */
  resultado?: Resultado[];
  /** Momentos que no son recordatorio: minutos después de que pase (0 = al momento). */
  despues_min?: number;
  /** Solo si el lead no nos ha escrito desde que reservó. */
  sin_respuesta?: boolean;
};
/** Resultado de la agenda (lo que decide el formulario). */
export type Resultado = "cualifica" | "setteo" | "no_cualifica";
export const RESULTADOS: { k: Resultado; t: string; i: string }[] = [
  { k: "cualifica", t: "Cualifica", i: "✅" }, { k: "setteo", t: "Requiere setteo", i: "🟠" }, { k: "no_cualifica", t: "No cualifica", i: "❌" },
];
/** Resultado de una llamada. Sin formulario (o sin respuesta) cuenta como «cualifica». */
export function resultadoCita(c: { cualifica?: boolean | null; cualificacion?: string | null; estado?: string | null }): Resultado {
  if (c.cualificacion === "cualifica" || c.cualificacion === "setteo" || c.cualificacion === "no_cualifica") return c.cualificacion;
  if (c.cualifica === false) return "no_cualifica";
  if (c.estado === "pendiente_setteo") return "setteo";
  return "cualifica";
}
/** Resultados a los que va un aviso (los antiguos usaban «solo»). */
export function resultadosDe(n: Pick<Notificacion, "resultado" | "solo">): Resultado[] {
  if (n.resultado?.length) return n.resultado;
  if (n.solo === "cualifica") return ["cualifica", "setteo"];
  if (n.solo === "no_cualifica") return ["no_cualifica"];
  return ["cualifica", "setteo", "no_cualifica"];
}

// ───── Horas en las que no se escribe ─────
const minDe = (hhmm: string) => { const [h, m] = String(hhmm || "").split(":").map(Number); return ((h || 0) * 60 + (m || 0)) % 1440; };
/** Minuto del día (0-1439) de un instante en una zona horaria. */
export function minutoLocal(ms: number, zona: string): number {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: zona, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  const v = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return (v("hour") % 24) * 60 + v("minute");
}
/** ¿Cae este instante en las horas en que no se escribe? */
export function enSilencio(ms: number, s: Notificacion["silencio"], zona: string): boolean {
  if (!s?.desde || !s?.hasta) return false;
  const a = minDe(s.desde), b = minDe(s.hasta), m = minutoLocal(ms, zona);
  if (a === b) return false;
  return a < b ? m >= a && m < b : m >= a || m < b;
}
/** Margen con el que se adelanta un recordatorio que no puede esperar al final del silencio (el cron pasa cada 5 min). */
export const ADELANTO_SILENCIO_MIN = 30;
/** Cuándo se manda un recordatorio: «antes_min» antes de la llamada, salvo que caiga en horas de silencio
 *  (entonces al acabar el silencio o, si para entonces ya habría empezado la llamada, un poco antes de que empiece). */
export function envioRecordatorio(n: Pick<Notificacion, "antes_min" | "silencio">, inicioMs: number, zona: string): number {
  const t = inicioMs - (n.antes_min ?? 0) * 60e3;
  if (!enSilencio(t, n.silencio, zona)) return t;
  const m = minutoLocal(t, zona), a = minDe(n.silencio!.desde), b = minDe(n.silencio!.hasta);
  const fin = t + ((b - m + 1440) % 1440) * 60e3;
  if (fin < inicioMs) return fin;
  return t - ((m - a + 1440) % 1440) * 60e3 - ADELANTO_SILENCIO_MIN * 60e3;
}
export const MOMENTOS: { k: Momento; t: string }[] = [
  { k: "reservada", t: "Al reservar" },
  { k: "recordatorio", t: "Recordatorio antes de la llamada" },
  { k: "reagendada", t: "Al cambiar la hora" },
  { k: "cancelada", t: "Al cancelarse" },
  { k: "no_asiste", t: "Si no se presenta" },
];
export const VARIABLES_AVISO: { k: string; t: string }[] = [
  { k: "nombre", t: "Nombre del lead" }, { k: "nombre_completo", t: "Nombre y apellidos" }, { k: "cuando", t: "Día y hora" },
  { k: "fecha", t: "Día" }, { k: "hora", t: "Hora" }, { k: "antes", t: "Día y hora anteriores (al cambiar)" }, { k: "closer", t: "Closer" },
  { k: "calendario", t: "Calendario" }, { k: "meet", t: "Enlace de Meet" }, { k: "enlace", t: "Enlace para cambiar o cancelar" },
  { k: "motivo", t: "Motivo (al cambiar o cancelar)" }, { k: "telefono", t: "Teléfono" }, { k: "email", t: "Email" },
  { k: "setter", t: "Setter" }, { k: "titulo", t: "Título del aviso al equipo (✅ nueva, ⚠️ pendiente de setteo…)" }, { k: "no_cualifica", t: "Por qué no cualifica" }, { k: "ficha", t: "Ficha completa (datos, formulario y origen)" },
];

/** Gestores de envío de emails que se pueden conectar en Conexiones. */
export const GESTORES_EMAIL_UI: { k: string; t: string }[] = [
  { k: "resend", t: "Resend" }, { k: "brevo", t: "Brevo" }, { k: "sendgrid", t: "SendGrid" }, { k: "mailgun", t: "Mailgun" }, { k: "postmark", t: "Postmark" },
];

/** Texto por defecto de cada aviso (si la regla no trae el suyo). */
export function textoDefecto(n: Pick<Notificacion, "momento" | "canal" | "para">): { asunto: string; texto: string } {
  const lead = n.para === "lead" && n.canal !== "slack";
  if (lead) {
    switch (n.momento) {
      case "reservada": return { asunto: "Tu llamada con FitManPower: {cuando}", texto: "Hola, {nombre}:\n\n¡Tu llamada está reservada para el {cuando}!\n\nTe escribiremos por WhatsApp para confirmarla. Asegúrate de estar en un lugar tranquilo y conéctate 5 minutos antes." };
      case "recordatorio": return { asunto: "Recordatorio: tu llamada es el {cuando}", texto: "Hola, {nombre}:\n\nTe recordamos tu llamada con el equipo de FitManPower el {cuando}. Conéctate 5 minutos antes desde un lugar tranquilo." };
      case "reagendada": return { asunto: "Nueva hora de tu llamada: {cuando}", texto: "Hola, {nombre}:\n\nHemos cambiado tu llamada. La nueva hora es el {cuando}." };
      case "cancelada": return { asunto: "Tu llamada se ha cancelado", texto: "Hola, {nombre}:\n\nTu llamada del {cuando} se ha cancelado. Si quieres buscar otra hora, respóndenos y te ayudamos." };
      case "no_asiste": return { asunto: "Te echamos de menos en la llamada", texto: "Hola, {nombre}:\n\nHoy te esperábamos en la llamada del {cuando} y no pudiste conectarte. Respóndenos si quieres buscar otro momento." };
    }
  }
  const t: Record<Momento, string> = {
    reservada: "{titulo}\n\n{ficha}\n\n*Siguiente paso:* escríbele para confirmar (o settear si no cualifica).",
    recordatorio: "{titulo}\n\n{ficha}",
    reagendada: "{titulo}\n*Antes:* {antes}\n*Motivo:* {motivo}\n\n{ficha}",
    cancelada: "{titulo}\n*Motivo:* {motivo}\n\n{ficha}",
    no_asiste: "{titulo}\n\n{ficha}",
  };
  const asunto: Record<Momento, string> = { reservada: "Nueva llamada: {nombre_completo} · {cuando}", recordatorio: "Llamada en breve: {nombre_completo} · {cuando}",
    reagendada: "Llamada cambiada: {nombre_completo} · {cuando}", cancelada: "Llamada cancelada: {nombre_completo} · {cuando}", no_asiste: "No se presentó: {nombre_completo} · {cuando}" };
  return { asunto: asunto[n.momento], texto: t[n.momento] };
}
/** Título de los avisos al equipo ({titulo}). */
export const tituloAviso = (m: Momento, cualifica: boolean | null) => ({
  reservada: cualifica === false ? "⚠️ *LLAMADA PENDIENTE DE SETTEO*" : "✅ *NUEVA LLAMADA AGENDADA*", recordatorio: "⏰ *LLAMADA EN BREVE*",
  reagendada: "🔁 *LLAMADA CAMBIADA DE HORA*", cancelada: "❌ *LLAMADA CANCELADA*", no_asiste: "🚫 *NO SE HA PRESENTADO*",
}[m]);

/** Avisos de un calendario. Si nunca se configuraron, los de siempre (confirmación, recordatorios, aviso al closer y a Slack). */
export function notificacionesDe(a: Pick<Agenda, "notificaciones" | "recordatorios">): Notificacion[] {
  if (Array.isArray(a.notificaciones)) return a.notificaciones;
  const n = (id: string, x: Omit<Notificacion, "id" | "activo">): Notificacion => ({ id, activo: true, ...x });
  return [
    n("res-lead", { momento: "reservada", canal: "email", para: "lead", desde: "admin", enlaces: true }),
    n("res-closer", { momento: "reservada", canal: "email", para: "closer", desde: "admin" }),
    n("res-slack", { momento: "reservada", canal: "slack", para: "closer", desde: "" }),
    ...(a.recordatorios ?? []).filter((r) => r.canal === "email").map((r) => n(`rec-${r.antes_min}`, { momento: "recordatorio", antes_min: r.antes_min, canal: "email", para: "lead", desde: "admin", enlaces: true })),
    n("rea-lead", { momento: "reagendada", canal: "email", para: "lead", desde: "admin", enlaces: true }),
    n("rea-closer", { momento: "reagendada", canal: "email", para: "closer", desde: "admin" }),
    n("rea-slack", { momento: "reagendada", canal: "slack", para: "closer", desde: "" }),
    n("can-lead", { momento: "cancelada", canal: "email", para: "lead", desde: "admin" }),
    n("can-closer", { momento: "cancelada", canal: "email", para: "closer", desde: "admin" }),
    n("can-slack", { momento: "cancelada", canal: "slack", para: "closer", desde: "" }),
  ];
}
/** ¿Aplica este aviso a esta llamada? */
export const aplica = (n: Notificacion, c: { cualifica?: boolean | null; cualificacion?: string | null; estado?: string | null }) =>
  n.activo && resultadosDe(n).includes(resultadoCita(c));
/** Sustituye {variables} del texto (con una llave o con dos, como en los lanzamientos). Las que no existen se dejan como están. */
export const rellenar = (t: string, v: Record<string, string | null | undefined>) =>
  t.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}|\{([a-z0-9_]+)\}/g, (m, a?: string, b?: string) => { const k = (a ?? b)!; return k in v ? (v[k] ?? "") : m; }).replace(/\n{3,}/g, "\n\n").trim();
