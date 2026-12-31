// Onboarding: tipos y lógica común. Cada uno tiene los pasos del cliente y su automatización («cuando pase esto, haz esto»). Sin dependencias: lo usan el panel, la página del cliente y la función mkt-onboarding, que lleva una copia
// (npm run copiar-onboarding). Se prueba con node (onboarding.test.ts).

// ───── Pasos ─────
export type TipoPaso = "evaluacion" | "formulario" | "contrato" | "archivos" | "video" | "guia" | "texto" | "cita" | "grupo" | "app" | "enlace" | "confirmar" | "ejercicios" | "intermedio";
export const TIPOS_PASO: { k: TipoPaso; i: string; t: string; d: string; titulo: string }[] = [
  { k: "formulario", i: "📝", t: "Rellenar un formulario", d: "Uno de los tuyos, del apartado Formularios", titulo: "Rellena este formulario" },
  { k: "evaluacion", i: "🥗", t: "Evaluación inicial", d: "La de siempre. Con ella se puede crear su menú", titulo: "Haz tu evaluación inicial" },
  { k: "contrato", i: "✍️", t: "Firmar el contrato", d: "El de su venta, sin mandar otro enlace", titulo: "Firma tu contrato" },
  { k: "archivos", i: "📷", t: "Subir fotos o archivos", d: "Tú dices cuáles: frente, perfil, analítica…", titulo: "Sube tus fotos" },
  { k: "ejercicios", i: "🏋️", t: "Test de ejercicios", d: "Ve el vídeo de cada uno, se graba haciéndolo y lo sube", titulo: "Tu test inicial" },
  { k: "intermedio", i: "💡", t: "Explicar lo que viene ahora", d: "Una pantalla entre dos pasos, con texto y, si quieres, imagen o vídeo", titulo: "Lo siguiente" },
  { k: "video", i: "🎬", t: "Ver un vídeo", d: "YouTube, Vimeo, Drive o una grabación de pantalla", titulo: "Mira este vídeo" },
  { k: "guia", i: "🧭", t: "Ver una explicación gráfica", d: "Bien y mal, dibujos, capturas con puntos… hecha aquí", titulo: "Así funciona" },
  { k: "texto", i: "✅", t: "Leer algo o hacer una tarea", d: "Un texto y el botón «Hecho»", titulo: "Tu primera tarea" },
  { k: "cita", i: "📅", t: "Reservar una llamada", d: "En uno de tus calendarios", titulo: "Reserva tu primera llamada" },
  { k: "grupo", i: "💬", t: "Entrar en su grupo de WhatsApp", d: "Se marca solo cuando entra", titulo: "Entra en tu grupo" },
  { k: "app", i: "📲", t: "Descargar la app", d: "Con los enlaces de iPhone y Android", titulo: "Descarga la app" },
  { k: "enlace", i: "🔗", t: "Abrir un enlace", d: "Una web, un PDF, una tienda…", titulo: "Abre este enlace" },
  { k: "confirmar", i: "☑️", t: "Aceptar algo", d: "Normas, compromiso… con una casilla", titulo: "Nuestro compromiso" },
];
export type Pose = "frente" | "perfil" | "espalda";
export type Pieza = { id: string; t: string; /** Con pose, la foto va también a «Imágenes de progreso» de su ficha. */ pose?: Pose | null; opcional?: boolean;
  /** Es un vídeo suyo: se puede grabar ahí mismo. */ video?: boolean; /** Lo que tiene que imitar: vídeo de ejemplo y en qué fijarse. */ url?: string; texto?: string };
export type Paso = {
  id: string; tipo: TipoPaso; titulo: string; texto?: string; opcional?: boolean;
  /** formulario */ formulario?: string | null;
  /** Aún no lo ve el cliente ni cuenta para activar: para dejarlo preparado. */ oculto?: boolean;
  /** archivos y ejercicios */ piezas?: Pieza[];
  /** video (y, si se quiere, intermedio) */ url?: string; entero?: boolean;
  /** intermedio */ imagen?: Imagen | null;
  /** guia y, si se quiere, archivos y ejercicios: la ve antes de subir nada, en el mismo paso */ guia?: string | null;
  /** cita */ agenda?: string | null;
  /** contrato: el suyo, si el enlace se sacó sin una venta. Con venta se busca por ella. */ contrato?: string;
  /** enlace (la dirección va en url) y confirmar: texto del botón o de la casilla */ boton?: string;
};
// ───── Explicaciones gráficas: pantallas hechas con piezas que se ordenan ─────
export type Marca = { x: number; y: number; t: string };
/** Una foto subida o uno de los dibujos de la app (Dibujo.tsx). pide = lo que se le pidió a la IA que dibujara. */
export type Imagen = { url?: string | null; dibujo?: string | null; pide?: string };
export type Bloque = { id: string } & (
  | { tipo: "texto"; t: string }
  | ({ tipo: "imagen"; /** Dentro de un móvil dibujado: para capturas. */ movil?: boolean; /** Puntos numerados, en % de su ancho y alto. */ marcas: Marca[] } & Imagen)
  | { tipo: "comparar"; items: ({ id: string; vale: "bien" | "mal" | ""; t: string } & Imagen)[] }
  | { tipo: "lista"; estilo: "numeros" | "bien" | "mal"; items: string[] }
  | { tipo: "video"; url: string }
  | { tipo: "aviso"; emoji: string; t: string; color: ColorAviso });
export type ColorAviso = "amarillo" | "verde" | "rojo" | "azul";
export const COLORES_AVISO: { k: ColorAviso; t: string }[] = [{ k: "amarillo", t: "Amarillo" }, { k: "verde", t: "Verde" }, { k: "rojo", t: "Rojo" }, { k: "azul", t: "Azul" }];
export const TIPOS_BLOQUE: { k: Bloque["tipo"]; i: string; t: string; d: string }[] = [
  { k: "comparar", i: "👍", t: "Bien y mal", d: "Fotos o dibujos con ✓ y ✗" }, { k: "imagen", i: "🖼️", t: "Imagen o captura", d: "Con puntos numerados y, si quieres, dentro de un móvil" },
  { k: "video", i: "🎬", t: "Vídeo", d: "YouTube, Loom, una grabación tuya o subido" },
  { k: "lista", i: "📋", t: "Lista", d: "Pasos, lo que sí o lo que no" }, { k: "texto", i: "✏️", t: "Texto", d: "Un párrafo" }, { k: "aviso", i: "💡", t: "Recuadro", d: "Un consejo que destaque" }];
export type Pantalla = { id: string; titulo: string; bloques: Bloque[] };
/** Las de la primera versión tenían una imagen y un texto fijos. */
export function pantallaAlDia(p: Pantalla & { texto?: string; imagen?: string | null; marcas?: Marca[] }): Pantalla {
  if (Array.isArray(p.bloques)) return p;
  return { id: p.id, titulo: p.titulo ?? "", bloques: [...(p.imagen ? [{ id: p.id + "i", tipo: "imagen" as const, url: p.imagen, marcas: p.marcas ?? [] }] : []), ...(p.texto ? [{ id: p.id + "t", tipo: "texto" as const, t: p.texto }] : [])] };
}

// ───── Grupo de WhatsApp ─────
export type Rol = "cliente" | "coach" | "closer" | "empresa";
export const ROLES: { k: Rol; t: string }[] = [{ k: "cliente", t: "El cliente" }, { k: "coach", t: "Su coach" }, { k: "closer", t: "El closer de la venta" }, { k: "empresa", t: "El número de la empresa" }];
/** Alguien que entra siempre: head coach, dirección… Del equipo (con su ficha) o con su teléfono. */
export type Fijo = { id: string; t: string; equipo?: string | null; tel?: string };
/** Foto del grupo: una imagen, o un emoji o un logo sobre un color (se le quita el fondo y se adapta para que se vea). «url» es lo que se manda a WhatsApp; con emoji la dibuja el editor al guardar («hecha» dice de qué). */
export type FotoGrupo = { url?: string; emoji?: string; logo?: string; fondo?: string; hecha?: string };
export const claveFoto = (f: FotoGrupo) => (f.emoji || f.logo ? `${f.emoji ?? f.logo}|${f.fondo ?? ""}${f.emoji ? "" : "|2"}` : "");
export type CfgGrupo = {
  nombre: string; descripcion?: string;
  /** Número que lo crea (solo conectados por QR): «empresa», «closer», «coach» o un wa_… Siempre es administrador. */ desde: string;
  /** Si en la prellamada ya se usó un grupo con esta persona, seguir con ese. */ aprovechar: boolean;
  miembros: Rol[]; fijos: Fijo[]; /** Roles o ids de «fijos». */ admins: string[];
  foto?: { modo: "no" | "una" | "coach"; una?: FotoGrupo; /** Por id de la persona del equipo. Quien no tenga la suya usa «una». */ coach?: Record<string, FotoGrupo> };
  /** Por privado, si WhatsApp no deja añadirle. Lleva {{enlace_grupo}}. */ invitacion: string;
};
export type GrupoPrevio = { jid: string; nombre: string; url?: string };
export type Grupo = {
  estado?: "creando" | "esperando" | "listo" | "error"; jid?: string; url?: string; nombre?: string; numero?: string; previo?: boolean;
  /** Los que WhatsApp no dejó añadir. */ faltan?: string[]; /** De los que no se sabe el teléfono. */ sin_tel?: string[]; detalle?: string; at?: string; visto_at?: string; entro_at?: string;
  /** Cuántos seremos cuando estén todos (0 = no se sabe, grupo de antes). */ seremos?: number;
  /** Mensajes que salen en cuanto entre el cliente, y desde qué número. */ cola?: { t: string; desde?: string; media?: Media | null; /** La acción que lo pidió: la IA lo escribe al salir, con lo último que se haya hablado. */ ia?: string }[]; intentos?: number;
  /** Se decidió al empezar: sin grupo. Lo que iba al grupo le llega por privado. */ no?: boolean; /** Elegido al empezar. */ modo?: "previo" | "nuevo";
};

// ───── Automatización: «cuando pase esto, haz esto», en orden ─────
export type Cond = { paso: string; pregunta: string; valor: string };
/** Desde qué número sale: "" = el que lleva su grupo (o el de la empresa), «empresa», «coach», «closer» o un wa_… */
export type Desde = string;
/** Archivo que acompaña a un WhatsApp. Sin url = falta subirlo. */
export type Media = { tipo: "video" | "imagen" | "audio" | "documento"; url: string; nombre?: string; mime?: string };
export const MEDIAS: { k: Media["tipo"]; i: string; t: string; un: string }[] = [{ k: "video", i: "🎬", t: "Vídeo", un: "el vídeo" }, { k: "imagen", i: "🖼️", t: "Imagen", un: "la imagen" }, { k: "audio", i: "🎙️", t: "Nota de voz", un: "el audio" }, { k: "documento", i: "📄", t: "Documento", un: "el documento" }];
export const tipoMedia = (mime: string): Media["tipo"] => (mime.startsWith("video/") ? "video" : mime.startsWith("image/") ? "imagen" : mime.startsWith("audio/") ? "audio" : "documento");
export type Quien = "cliente" | "coach" | "closer" | "equipo" | "otro";
/** «texto» es lo que hay que decir, y lo que sale si la IA falla. di = algo más que tenga que conseguir. parar = si lo que ha dicho necesita a una persona, no se manda y se avisa al equipo. */
export type PorIA = { di: string; parar: boolean };
export type Unidad = "minutos" | "horas" | "dias";
export type Accion = { id: string; /** Solo si respondió eso. */ si?: Cond | null } & (
  | ({ tipo: "grupo" } & CfgGrupo)
  | { tipo: "mensaje"; a: "grupo" | Quien; desde: Desde; texto: string; media?: Media | null; /** a = equipo */ equipo?: string | null; /** a = otro */ tel?: string; /** Añade debajo lo que ha respondido. Nunca al cliente ni al grupo. */ respuestas?: boolean; /** Lo escribe la IA para ese cliente (redactar.ts). Solo al cliente o a su grupo. */ ia?: PorIA | null }
  | { tipo: "email"; a: Quien; asunto: string; texto: string; equipo?: string | null; email?: string; respuestas?: boolean }
  | { tipo: "esperar"; n: number; u: Unidad }
  | { tipo: "menu"; /** Plantilla de menú; vacío = la crea el generador. */ plantilla?: string | null; publicar: boolean }
  | { tipo: "programa"; programa: string | null; empieza: Empieza }
  | { tipo: "seguimiento"; cada: 4 | 5 | 6 }
  | { tipo: "etiqueta"; valor: string }
  | { tipo: "webhook"; url: string });
export type AccionGrupo = Extract<Accion, { tipo: "grupo" }>;
export type Cuando = { t: "empieza" } | { t: "grupo" } | { t: "paso"; paso: string } | { t: "acaba" } | { t: "parado"; dias: number; veces: number };
export type Regla = { id: string; cuando: Cuando; haz: Accion[] };
export const CUANDO: { k: Cuando["t"]; i: string; t: string; d: string }[] = [
  { k: "empieza", i: "🚀", t: "Al empezar", d: "Nada más cerrar la venta" }, { k: "grupo", i: "💬", t: "Cuando entre en el grupo", d: "En su grupo de WhatsApp" }, { k: "paso", i: "✅", t: "Cuando termine un paso", d: "El que elijas" },
  { k: "acaba", i: "🏁", t: "Cuando acabe todos sus pasos", d: "Los obligatorios" }, { k: "parado", i: "⏰", t: "Si se queda parado", d: "Lleva unos días sin avanzar" }];
export type Empieza = "manana" | "lunes" | "inicio";
export const EMPIEZA: { k: Empieza; t: string }[] = [{ k: "inicio", t: "El día que empieza su programa" }, { k: "lunes", t: "El lunes siguiente" }, { k: "manana", t: "Al día siguiente" }];
export const TIPOS_ACCION: { k: Accion["tipo"]; i: string; t: string; d: string }[] = [
  { k: "mensaje", i: "💬", t: "Mandar un WhatsApp", d: "Texto, vídeo, foto o audio: al cliente, a su grupo o al equipo" },
  { k: "grupo", i: "👥", t: "Crear su grupo de WhatsApp", d: "Con su foto y las personas que elijas" },
  { k: "email", i: "✉️", t: "Mandar un email", d: "Al cliente, al equipo o a quien quieras" },
  { k: "esperar", i: "⏳", t: "Esperar", d: "Minutos, horas o días antes de seguir" },
  { k: "menu", i: "🥗", t: "Crear su menú", d: "Desde su evaluación inicial" },
  { k: "programa", i: "🏋️", t: "Asignar un entrenamiento", d: "Un programa del Planificador" },
  { k: "seguimiento", i: "📞", t: "Asignar su seguimiento", d: "Llamadas cada 4, 5 o 6 semanas, con recordatorio" },
  { k: "etiqueta", i: "🏷️", t: "Ponerle una etiqueta", d: "En su ficha del CRM" },
  { k: "webhook", i: "🔌", t: "Avisar a otra herramienta", d: "Manda sus datos a una dirección (webhook)" },
];
export type Resultado = { ok: boolean | null; detalle: string; at: string };

export type Contenido = {
  bienvenida: { titulo: string; texto: string }; /** Hay que hacerlos en orden. */ orden: boolean; pasos: Paso[]; flujo: Regla[];
  fin: { titulo: string; texto: string }; /** La app, cuando exista. Sin enlaces no se enseña. */ app: { ios: string; android: string; texto: string };
  /** Ha pagado una reserva y solo se le ha creado el grupo: nada más se mueve hasta que se cierre la venta. */ soloGrupo?: boolean;
};
export const VARIABLES: { k: string; t: string; ej: string }[] = [
  { k: "nombre", t: "Nombre", ej: "Lucía" }, { k: "nombre_completo", t: "Nombre y apellidos", ej: "Lucía Pérez" }, { k: "programa", t: "Programa", ej: "Programa 6 meses" },
  { k: "coach", t: "Coach", ej: "Marta" }, { k: "enlace", t: "Enlace de sus pasos", ej: "https://team.fitmanpower.com/bienvenida/…" }];
/** Solo en lo que se manda al equipo. */
export const VAR_EQUIPO = [{ k: "panel", t: "Enlace para verlo en la app" }];
export const EJEMPLO: Record<string, string> = { ...Object.fromEntries(VARIABLES.map((v) => [v.k, v.ej])), enlace_grupo: "https://chat.whatsapp.com/…" };
export const rellenar = (t: string, v: Record<string, string>) => t.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) => v[k] ?? m);

/** Las pantallas de una explicación, con sus variables puestas. */
export const rellenarPantallas = (ps: Pantalla[], v: Record<string, string>): Pantalla[] => { const r = (t: string) => rellenar(t, v); return ps.map((p) => ({ ...p, titulo: r(p.titulo), bloques: p.bloques.map((b): Bloque => (b.tipo === "texto" || b.tipo === "aviso" ? { ...b, t: r(b.t) } : b.tipo === "lista" ? { ...b, items: b.items.map(r) } : b.tipo === "imagen" ? { ...b, marcas: b.marcas.map((m) => ({ ...m, t: r(m.t) })) } : b.tipo === "comparar" ? { ...b, items: b.items.map((i) => ({ ...i, t: r(i.t) })) } : b)) })); };

export const nid = () => Math.random().toString(36).slice(2, 9);
export const GRUPO_BASE: CfgGrupo = {
  nombre: "{{nombre}} · {{programa}}", desde: "empresa", aprovechar: true, miembros: ["cliente", "coach", "closer"], fijos: [], admins: ["coach"], foto: { modo: "no" },
  invitacion: "¡Hola, {{nombre}}! WhatsApp no nos deja añadirte directamente a tu grupo de seguimiento. Entra desde aquí: {{enlace_grupo}}",
};
/** Cómo se le habla: es lo único que se pregunta al crear uno nuevo. Después se cambia todo. */
export type Canal = "grupo" | "privado" | "app";
export const CANALES: { k: Canal; i: string; t: string; d: string }[] = [
  { k: "grupo", i: "👥", t: "Con un grupo de WhatsApp", d: "Se crea el grupo y ahí recibe su enlace" },
  { k: "privado", i: "💬", t: "Con un WhatsApp privado", d: "Un mensaje con su enlace, sin grupo" },
  { k: "app", i: "📲", t: "Sin WhatsApp", d: "El soporte va por la app: recibe su enlace por email" }];
export const accionNueva = (tipo: Accion["tipo"], canal: Canal = "grupo"): Accion => {
  const id = nid(), a = canal === "grupo" ? "grupo" as const : "cliente" as const;
  if (tipo === "grupo") return { id, tipo, ...GRUPO_BASE };
  if (tipo === "mensaje") return { id, tipo, a, desde: "", texto: "" };
  if (tipo === "email") return { id, tipo, a: "coach", asunto: "{{nombre_completo}}: novedades de su onboarding", texto: "" };
  if (tipo === "esperar") return { id, tipo, n: 1, u: "dias" };
  if (tipo === "menu") return { id, tipo, plantilla: null, publicar: false };
  if (tipo === "programa") return { id, tipo, programa: null, empieza: "inicio" };
  if (tipo === "seguimiento") return { id, tipo, cada: 4 };
  if (tipo === "etiqueta") return { id, tipo, valor: "" };
  return { id, tipo: "webhook", url: "" };
};
const EMAIL_ENLACE = (): Accion => ({ id: nid(), tipo: "email", a: "cliente", asunto: "Tus primeros pasos", texto: "¡Hola, {{nombre}}!\n\nEstos son tus primeros pasos para empezar *{{programa}}*. Los puedes hacer desde el móvil y volver cuando quieras con este mismo enlace." });
export const contenidoNuevo = (canal: Canal = "grupo"): Contenido => ({
  bienvenida: { titulo: "¡Hola, {{nombre}}!", texto: "Estos son tus primeros pasos. Hazlos con calma: lo que lleves se queda guardado y puedes volver con este mismo enlace." }, orden: false,
  pasos: [
    { id: nid(), tipo: "contrato", titulo: "Firma tu contrato" },
    { id: nid(), tipo: "evaluacion", titulo: "Haz tu evaluación inicial", texto: "Con esto preparamos tu menú y tu entrenamiento." },
    { id: nid(), tipo: "archivos", titulo: "Sube tus fotos iniciales", texto: "Solo las ve tu equipo. Sirven para comparar tu progreso.", piezas: [{ id: nid(), t: "De frente", pose: "frente" }, { id: nid(), t: "De perfil", pose: "perfil" }, { id: nid(), t: "De espaldas", pose: "espalda" }] },
  ],
  fin: { titulo: "¡Listo, {{nombre}}!", texto: `Ya lo tenemos todo. Tu coach lo está preparando y te escribe ${canal === "grupo" ? "por el grupo" : canal === "privado" ? "por WhatsApp" : "por la app"}.` }, app: { ios: "", android: "", texto: "" },
  flujo: [
    { id: nid(), cuando: { t: "empieza" }, haz: [
      ...(canal === "grupo" ? [accionNueva("grupo"), { id: nid(), tipo: "mensaje", a: "grupo", desde: "", texto: "¡Hola, {{nombre}}! 👋 Este es tu grupo de seguimiento. Aquí tienes tus primeros pasos, los puedes hacer desde el móvil:\n{{enlace}}" } as Accion]
        : canal === "privado" ? [{ id: nid(), tipo: "mensaje", a: "cliente", desde: "", texto: "¡Hola, {{nombre}}! 👋 Aquí tienes tus primeros pasos, los puedes hacer desde el móvil:\n{{enlace}}" } as Accion] : []), EMAIL_ENLACE()] },
    { id: nid(), cuando: { t: "acaba" }, haz: [
      ...(canal === "app" ? [] : [{ id: nid(), tipo: "mensaje", a: canal === "grupo" ? "grupo" : "cliente", desde: "", texto: "¡Genial, {{nombre}}! Ya lo hemos recibido todo. {{coach}} se pone con ello y te escribe en cuanto esté. 💪" } as Accion]),
      accionNueva("menu"), accionNueva("seguimiento"),
      { id: nid(), tipo: "email", a: "coach", asunto: "{{nombre_completo}} ha terminado su onboarding", texto: "{{nombre_completo}} ha terminado sus primeros pasos de {{programa}}. Ya puedes revisar su menú y su entrenamiento.", respuestas: true }] },
  ],
});
/** Lo guardado con la primera versión: un grupo fijo al empezar y una lista de acciones al acabar. */
type Viejo = { email?: boolean; grupo?: Partial<CfgGrupo> & { activo?: boolean; mensaje?: string }; acciones?: (Record<string, unknown> & { id: string; tipo: string })[] };
function flujoDeAntes(c: Viejo): Regla[] {
  const { activo, mensaje, ...g } = c.grupo ?? {}, ini: Accion[] = [];
  if (activo) ini.push({ id: "grupo", tipo: "grupo", ...GRUPO_BASE, ...g }, ...(mensaje?.trim() ? [{ id: "grupo-m", tipo: "mensaje", a: "grupo", desde: "", texto: mensaje } as Accion] : []));
  if (c.email !== false) ini.push({ ...EMAIL_ENLACE(), id: "email" });
  const fin = (c.acciones ?? []).map((a) => (a.tipo === "aviso" ? { id: a.id, si: a.si, tipo: "email", a: a.para, email: a.email, asunto: "{{nombre_completo}} ha terminado su onboarding", texto: a.texto } : a.tipo === "mensaje" ? { desde: "", ...a } : a) as Accion);
  return [{ id: "empieza", cuando: { t: "empieza" as const }, haz: ini }, { id: "acaba", cuando: { t: "acaba" as const }, haz: fin }].filter((r) => r.haz.length);
}
/** Completa lo guardado con lo que falte (contenidos de una versión anterior). */
export function conBase(c: (Partial<Contenido> & Viejo) | null | undefined): Contenido {
  const b = contenidoNuevo();
  return { bienvenida: { ...b.bienvenida, ...c?.bienvenida }, orden: c?.orden ?? true, pasos: c?.pasos ?? [], fin: { ...b.fin, ...c?.fin }, app: { ...b.app, ...c?.app }, ...(c?.soloGrupo ? { soloGrupo: true } : {}),
    flujo: c?.flujo ? c.flujo.map((r) => ({ ...r, haz: r.haz.map((a) => (a.tipo === "grupo" ? { ...GRUPO_BASE, ...a } : a)) })) : c ? flujoDeAntes(c) : [] };
}
/** ¿Lo escribe la IA? Al equipo nunca. */
export const conIA = (a: Accion): a is Extract<Accion, { tipo: "mensaje" }> & { ia: PorIA } => a.tipo === "mensaje" && !!a.ia && (a.a === "cliente" || a.a === "grupo");
export const accionesDe = (c: Contenido) => c.flujo.flatMap((r) => r.haz);
export const grupoDe = (c: Contenido) => accionesDe(c).find((a): a is AccionGrupo => a.tipo === "grupo") ?? null;
const QUIENES: Record<Quien, string> = { cliente: "al cliente", coach: "a su coach", closer: "al closer", equipo: "a alguien del equipo", otro: "a otra persona" };
/** En pocas palabras. nombre = para poner el de la persona del equipo, el programa o la plantilla. */
export function resumenAccion(a: Accion, nombre: (tabla: "equipo" | "programas" | "menus", id: string) => string | undefined = () => undefined): string {
  const a_ = (x: { a: string; equipo?: string | null }, otro?: string) => (x.a === "grupo" ? "en su grupo" : x.a === "equipo" && x.equipo && nombre("equipo", x.equipo) ? "a " + nombre("equipo", x.equipo) : x.a === "otro" && otro ? "a " + otro : QUIENES[x.a as Quien]);
  switch (a.tipo) {
    case "mensaje": return `WhatsApp${a.media ? ` con ${a.media.tipo === "documento" ? "un documento" : a.media.tipo === "imagen" ? "una imagen" : a.media.tipo === "audio" ? "nota de voz" : "vídeo"}` : ""} ${a.a === "cliente" ? "por privado al cliente" : a_(a, a.tel)}${conIA(a) ? ", escrito por la IA" : ""}`;
    case "email": return `Email ${a_(a, a.email)}`;
    case "grupo": return "Crear su grupo de WhatsApp";
    case "esperar": return `Esperar ${a.n} ${a.n === 1 ? { minutos: "minuto", horas: "hora", dias: "día" }[a.u] : { minutos: "minutos", horas: "horas", dias: "días" }[a.u]}`;
    case "menu": return a.publicar ? "Crear su menú y publicarlo" : "Crear su menú en borrador";
    case "programa": return `Asignar ${(a.programa && nombre("programas", a.programa)) || "un entrenamiento"}`;
    case "seguimiento": return `Seguimiento cada ${a.cada} semanas`;
    case "etiqueta": return a.valor ? `Etiqueta «${a.valor}»` : "Ponerle una etiqueta";
    case "webhook": return "Avisar a otra herramienta";
  }
}
/** ¿Le llega su enlace solo? */
export const mandaEnlace = (c: Contenido) => c.flujo.some((r) => (r.cuando.t === "empieza" || r.cuando.t === "grupo") && r.haz.some((a) => (a.tipo === "email" && a.a === "cliente") || (a.tipo === "mensaje" && (a.a === "cliente" || a.a === "grupo") && a.texto.includes("{{enlace}}"))));

// ───── Estado ─────
export const emailValido = (e: string | null | undefined): e is string => !!e && /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]{2,}$/.test(e);
export const esHttps = (u: string | null | undefined): u is string => !!u && /^https:\/\/\S+$/i.test(u);
/** Lo que de verdad tiene el cliente: sin los pasos que se están preparando. */
export const sinOcultos = (c: Contenido): Contenido => (c.pasos.some((p) => p.oculto) ? { ...c, pasos: c.pasos.filter((p) => !p.oculto) } : c);
/** Para dar un enlace sin que haya una venta: con el contrato que se haya preparado (o sin ese paso) y, si no se pide lo automático, sin mandar nada. Tampoco lo que necesita una ficha de cliente. */
export function sinVenta(c: Contenido, auto: boolean, contrato?: string | null): Contenido {
  const pasos = c.pasos.filter((p) => (contrato || p.tipo !== "contrato") && (auto || p.tipo !== "grupo")).map((p) => (p.tipo === "contrato" ? { ...p, contrato: contrato! } : p)), conFicha = ["menu", "programa", "seguimiento", "etiqueta"];
  const flujo = auto ? c.flujo.filter((r) => r.cuando.t !== "paso" || pasos.some((p) => p.id === (r.cuando as { paso: string }).paso)).map((r) => ({ ...r, haz: r.haz.filter((a) => !conFicha.includes(a.tipo)) })).filter((r) => r.haz.some((a) => a.tipo !== "esperar")) : [];
  return { ...c, pasos, flujo };
}
/** ¿Se puede descargar ya? Sin enlaces, el paso de la app dice que está casi lista y no frena. */
export const hayApp = (a: Contenido["app"] | null | undefined) => esHttps(a?.ios) || esHttps(a?.android);
/** Lo que impide usarlo. Vacío = se puede activar. */
export function revisar(c: Contenido, o: { formularios?: string[]; guias?: string[]; agendas?: string[]; numeros?: number } = {}): string[] {
  const r: string[] = [], as = accionesDe(c), g = grupoDe(c);
  const pasos = sinOcultos(c).pasos; if (!pasos.some(cuenta)) r.push("Añade al menos un paso.");
  pasos.forEach((p) => {
    const n = `Paso ${c.pasos.indexOf(p) + 1}`;
    if (!p.titulo.trim()) r.push(`${n}: ponle un título.`);
    if (p.tipo === "formulario" && !p.formulario) r.push(`${n}: elige el formulario.`);
    else if (p.tipo === "formulario" && o.formularios && !o.formularios.includes(p.formulario!)) r.push(`${n}: ese formulario no está publicado.`);
    if (p.tipo === "guia" && (!p.guia || (o.guias && !o.guias.includes(p.guia)))) r.push(`${n}: elige una explicación que tenga pantallas.`);
    if ((p.tipo === "archivos" || p.tipo === "ejercicios") && p.guia && o.guias && !o.guias.includes(p.guia)) r.push(`${n}: su explicación ya no existe o no tiene pantallas.`);
    if (p.tipo === "cita" && (!p.agenda || (o.agendas && !o.agendas.includes(p.agenda)))) r.push(`${n}: elige el calendario.`);
    if (p.tipo === "video" && !esHttps(p.url)) r.push(`${n}: pon el enlace del vídeo.`);
    if (p.tipo === "enlace" && !esHttps(p.url)) r.push(`${n}: pon la dirección que se abre (https://…).`);
    if (p.tipo === "archivos" && !p.piezas?.some((x) => x.t.trim())) r.push(`${n}: di qué tiene que subir.`);
    if (p.tipo === "ejercicios") { if (!p.piezas?.length) r.push(`${n}: añade los ejercicios.`); for (const k of p.piezas ?? []) if (!k.t.trim()) r.push(`${n}: ponle nombre a cada ejercicio.`); else if (!esHttps(k.url)) r.push(`${n}: pon el vídeo de «${k.t.trim()}».`); }
    if (p.tipo === "intermedio" && !p.texto?.trim() && !p.url && !p.imagen?.url && !p.imagen?.dibujo) r.push(`${n}: escribe qué viene ahora.`);
    if (p.tipo === "grupo" && !g) r.push(`${n}: este onboarding no crea ningún grupo de WhatsApp.`);
  });
  if (as.filter((a) => a.tipo === "grupo").length > 1) r.push("Solo se puede crear un grupo de WhatsApp por cliente: quita uno.");
  if (g && !g.nombre.trim()) r.push("Grupo de WhatsApp: ponle nombre.");
  for (const f of g?.fijos ?? []) if (!f.equipo && telWa(f.tel).length < 9) r.push(`Grupo de WhatsApp: elige quién es «${f.t.trim() || "la otra persona"}».`);
  if (g?.foto && g.foto.modo !== "no" && !(g.foto.una?.url || claveFoto(g.foto.una ?? {})) && !(g.foto.modo === "coach" && Object.values(g.foto.coach ?? {}).some((f) => f.url || claveFoto(f)))) r.push("Grupo de WhatsApp: elige su foto.");
  if (o.numeros === 0 && as.some((a) => a.tipo === "grupo" || a.tipo === "mensaje")) r.push("WhatsApp: no hay ningún número conectado por QR en Conexiones.");
  const ev = pasos.some((p) => p.tipo === "evaluacion");
  for (const x of c.flujo) {
    const d = CUANDO.find((k) => k.k === x.cuando.t)!.t;
    if (x.cuando.t === "paso" && !pasos.some((p) => p.id === (x.cuando as { paso: string }).paso)) r.push(`«${d}»: elige el paso.`);
    if (x.cuando.t === "grupo" && !g) r.push(`«${d}»: este onboarding no crea ningún grupo de WhatsApp.`);
    if (x.cuando.t === "parado" && !(x.cuando.dias >= 1)) r.push(`«${d}»: pon cuántos días.`);
    if (!x.haz.length) r.push(`«${d}»: añade qué se hace, o quítalo.`);
    for (const a of x.haz) {
      if (a.tipo === "menu" && !ev) r.push(`«${d}»: para crear el menú hace falta el paso «Evaluación inicial».`);
      if (a.tipo === "programa" && !a.programa) r.push(`«${d}»: elige el programa de entrenamiento.`);
      if ((a.tipo === "mensaje" || a.tipo === "email") && !a.texto.trim() && !a.respuestas && !(a.tipo === "mensaje" && a.media)) r.push(`«${d}»: escribe el ${a.tipo === "email" ? "email" : "WhatsApp"}.`);
      if (conIA(a) && !a.texto.trim()) r.push(`«${d}»: escribe el texto del WhatsApp de la IA. Le sirve de base y sale si la IA falla.`);
      if (a.tipo === "mensaje" && a.media && !esHttps(a.media.url)) r.push(`«${d}»: sube ${MEDIAS.find((m) => m.k === a.media!.tipo)?.un ?? "el archivo"} del WhatsApp.`);
      if (a.tipo === "email" && !a.asunto.trim()) r.push(`«${d}»: ponle asunto al email.`);
      if (a.tipo === "mensaje" && a.a === "grupo" && !g) r.push(`«${d}»: el WhatsApp va al grupo, pero este onboarding no crea ninguno.`);
      if ((a.tipo === "mensaje" || a.tipo === "email") && a.a === "equipo" && !a.equipo) r.push(`«${d}»: elige a quién del equipo.`);
      if (a.tipo === "mensaje" && a.a === "otro" && telWa(a.tel).length < 9) r.push(`«${d}»: pon el teléfono.`);
      if (a.tipo === "email" && a.a === "otro" && !emailValido(a.email?.trim())) r.push(`«${d}»: pon el email.`);
      if (a.tipo === "etiqueta" && !a.valor.trim()) r.push(`«${d}»: escribe la etiqueta.`);
      if (a.tipo === "webhook" && !webFuera(a.url)) r.push(`«${d}»: pon la dirección del webhook (https://…).`);
      if (a.tipo === "esperar" && !(a.n >= 1)) r.push(`«${d}»: pon cuánto se espera.`);
      if (a.si && (!a.si.pregunta || !a.si.valor || !pasos.some((p) => p.id === a.si!.paso))) r.push(`«${d}»: termina de elegir la condición «Solo si».`);
    }
  }
  return [...new Set(r)];
}
/** Dirección pública a la que se puede avisar: nunca una IP ni algo de dentro. */
export function webFuera(u: string | null | undefined): u is string {
  if (!esHttps(u)) return false;
  try { const x = new URL(u); return !x.username && !x.port && /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(x.hostname) && !/\.(local|internal|localhost|lan|home|arpa)$/i.test(x.hostname); } catch { return false; }
}
export type Hechos = Record<string, { at: string; por?: string } | undefined>;
/** Las pantallas intermedias no son un paso más: ni se numeran ni hacen falta para acabar. */
export const cuenta = (p: { tipo: TipoPaso }) => p.tipo !== "intermedio";
export const completo = (c: Contenido, h: Hechos) => !c.soloGrupo && c.pasos.every((p) => p.opcional || !cuenta(p) || h[p.id]);
/** Con orden, un paso se abre cuando están hechos los obligatorios de antes. */
export const abierto = (c: Contenido, h: Hechos, id: string) => !c.orden || c.pasos.slice(0, c.pasos.findIndex((p) => p.id === id)).every((p) => p.opcional || h[p.id]);
export const avance = (c: Contenido, h: Hechos) => ({ hechos: c.pasos.filter((p) => cuenta(p) && h[p.id]).length, total: c.pasos.filter(cuenta).length });
/** ¿Respondió eso? respuestas = {id del paso: {id de pregunta: valor o valores}}. */
export function cumple(si: Cond | null | undefined, respuestas: Record<string, Record<string, unknown> | undefined>): boolean {
  if (!si) return true;
  const v = respuestas[si.paso]?.[si.pregunta];
  return Array.isArray(v) ? v.map(String).includes(si.valor) : v != null && String(v) === si.valor;
}
// ───── Motor de la automatización ─────
/** Por dónde va una regla: i = lo siguiente que toca; hasta = fin de la espera; n = veces que ha saltado (parado). */
export type Marcha = { at: string; i: number; hasta?: string | null; n?: number; fin?: boolean };
export type Momento = { estado: string; hechos: Hechos; entro?: string | null; creado: string; marcha: Record<string, Marcha | undefined> };
const MS: Record<Unidad, number> = { minutos: 60_000, horas: 3600_000, dias: 86400_000 };
export const espera = (a: { n: number; u: Unidad }, desde: number) => new Date(desde + a.n * MS[a.u]).toISOString();
/** Lo que no responde a algo que el cliente acaba de hacer (recordatorios y esperas de horas o días) solo sale de día. */
export const deDia = (ahora: number) => { const h = Number(new Date(ahora).toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/Madrid" })); return h >= 9 && h < 21; };
/** Reglas que tienen algo que hacer ahora. «nueva» = salta en este momento. */
export function tocan(c: Contenido, m: Momento, ahora: number): { r: Regla; nueva: boolean }[] {
  if (c.soloGrupo) return [];
  const ult = Math.max(Date.parse(m.creado), ...Object.values(m.hechos).map((h) => (h ? Date.parse(h.at) : 0)));
  return c.flujo.flatMap((r): { r: Regla; nueva: boolean }[] => {
    const s = m.marcha[r.id], q = r.cuando;
    if (s && !s.fin) return !s.hasta || (Date.parse(s.hasta) <= ahora && (r.haz.slice(0, s.i + 1).every((a) => a.tipo !== "esperar" || a.u === "minutos") || deDia(ahora))) ? [{ r, nueva: false }] : [];
    if (q.t === "parado") {
      if (m.estado !== "en_curso" || !deDia(ahora) || (s?.n ?? 0) >= q.veces) return [];
      return ahora - Math.max(ult, s ? Date.parse(s.at) : 0) >= q.dias * MS.dias ? [{ r, nueva: true }] : [];
    }
    if (s) return [];
    return q.t === "empieza" || (q.t === "grupo" && m.entro) || (q.t === "paso" && m.hechos[q.paso]) || (q.t === "acaba" && m.estado === "terminado") ? [{ r, nueva: true }] : [];
  });
}
/** ¿Queda algo a medias? (esperas incluidas) */
export const pendiente = (c: Contenido, m: Momento, ahora: number) => tocan(c, m, ahora).length > 0 || c.flujo.some((r) => { const s = m.marcha[r.id]; return !!s && !s.fin; });

const suma = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400_000).toISOString().slice(0, 10);
/** Primer día del entrenamiento. Nunca antes de mañana. */
export function diaInicio(e: Empieza, hoy: string, inicio: string | null | undefined): string {
  const manana = suma(hoy, 1);
  if (e === "inicio" && inicio && inicio >= manana) return inicio;
  if (e === "manana") return manana;
  const dia = new Date(manana + "T12:00:00Z").getUTCDay();
  return suma(manana, (8 - dia) % 7);
}

// ───── Vídeo ─────
/** Cómo se ve dentro de la página: incrustado (iframe), archivo suelto, o nada si no se reconoce. YouTube va aparte para saber si se ha visto entero. */
export function video(u: string | null | undefined): { tipo: "youtube"; id: string } | { tipo: "iframe" | "archivo"; url: string } | null {
  if (!esHttps(u)) return null;
  const y = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/); if (y) return { tipo: "youtube", id: y[1] };
  const l = u.match(/loom\.com\/(?:share|embed)\/([0-9a-f]{32})/i); if (l) return { tipo: "iframe", url: `https://www.loom.com/embed/${l[1]}` };
  const v = u.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/([0-9a-f]{6,}))?/); if (v) return { tipo: "iframe", url: `https://player.vimeo.com/video/${v[1]}${v[2] ? "?h=" + v[2] : ""}` };
  const d = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)([\w-]+)/); if (d) return { tipo: "iframe", url: `https://drive.google.com/file/d/${d[1]}/preview` };
  const p = u.match(/^(https:\/\/[^/]+)\/(?:v|e)\/([\w-]{16,})/); if (p) return { tipo: "iframe", url: `${p[1]}/e/${p[2]}` };
  return /\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(u) ? { tipo: "archivo", url: u } : null;
}

// ───── WhatsApp ─────
export const tel9 = (t: string | null | undefined) => String(t ?? "").replace(/\D/g, "").slice(-9);
/** Un móvil español sin prefijo lleva el 34. */
export const telWa = (t: string | null | undefined) => { const n = String(t ?? "").replace(/\D/g, "").replace(/^00/, ""); return /^[67]\d{8}$/.test(n) ? "34" + n : n; };
export type Gente = { quien: string; clave: string; tel: string };
/** Quién entra, sin repetidos y sin el número que crea el grupo (ya está dentro). sinTel = no se sabe su teléfono. */
export function quienEntra(g: CfgGrupo, tel: (clave: string) => { nombre: string; tel: string | null | undefined } | null, creador: string): { entran: Gente[]; sinTel: string[]; admins: string[] } {
  const entran: Gente[] = [], sinTel: string[] = [], de = new Map<string, string>();
  for (const k of [...g.miembros, ...g.fijos.map((f) => f.id)]) {
    const x = tel(k); if (!x) continue;
    const t = telWa(x.tel);
    if (t.length < 8) { if (k !== "empresa") sinTel.push(x.nombre); continue; }
    de.set(k, t);
    if (tel9(t) !== tel9(creador) && !entran.some((e) => tel9(e.tel) === tel9(t))) entran.push({ quien: x.nombre, clave: k, tel: t });
  }
  const admins = [...new Set(g.admins.map((k) => de.get(k)).filter((t): t is string => !!t && tel9(t) !== tel9(creador)))];
  return { entran, sinTel, admins };
}
/** Teléfonos que se ven en la respuesta de WhatsApp. «ocultos» = participantes de los que solo da un código interno. */
export function participantes(j: unknown): { tels: Set<string>; ocultos: number } {
  const o = j as { participants?: unknown[] } | unknown[] | null, tels = new Set<string>(); let ocultos = 0;
  for (const x of (Array.isArray(o) ? o : o?.participants ?? []) as (Record<string, unknown> | string)[]) {
    const vs = typeof x === "string" ? [x] : [x?.phoneNumber, x?.jid, x?.pn, x?.id];
    const t = vs.map((c) => String(c ?? "")).find((v) => /@(s\.whatsapp\.net|c\.us)$/.test(v));
    if (t) tels.add(tel9(t.split("@")[0].split(":")[0])); else ocultos++;
  }
  return { tels, ocultos };
}
/** ¿Está dentro? null = no se puede saber: hay participantes sin teléfono visible, no es ninguno de los que se ven y faltan personas (o no se sabe cuántas deberían ser). */
export const estaDentro = (p: { tels: Set<string>; ocultos: number }, tel: string | null | undefined, seremos = 0): boolean | null =>
  (p.tels.has(tel9(tel)) ? true : !p.ocultos ? false : seremos && p.tels.size + p.ocultos >= seremos ? true : null);
