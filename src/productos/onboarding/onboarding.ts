// Onboarding: tipos y lógica común. Sin dependencias: lo usan el panel, la página del cliente y la función mkt-onboarding, que lleva una copia
// (npm run copiar-onboarding). Se prueba con node (onboarding.test.ts).

// ───── Pasos ─────
export type TipoPaso = "evaluacion" | "formulario" | "contrato" | "archivos" | "video" | "guia" | "texto";
export const TIPOS_PASO: { k: TipoPaso; i: string; t: string; d: string; titulo: string }[] = [
  { k: "formulario", i: "📝", t: "Rellenar un formulario", d: "Uno de los tuyos, del apartado Formularios", titulo: "Rellena este formulario" },
  { k: "evaluacion", i: "🥗", t: "Evaluación inicial", d: "La de siempre. Con ella se puede crear su menú", titulo: "Haz tu evaluación inicial" },
  { k: "contrato", i: "✍️", t: "Firmar el contrato", d: "El de su venta, sin mandar otro enlace", titulo: "Firma tu contrato" },
  { k: "archivos", i: "📷", t: "Subir fotos o archivos", d: "Tú dices cuáles: frente, perfil, analítica…", titulo: "Sube tus fotos" },
  { k: "video", i: "🎬", t: "Ver un vídeo", d: "YouTube, Vimeo, Drive o una grabación de pantalla", titulo: "Mira este vídeo" },
  { k: "guia", i: "🧭", t: "Ver una explicación gráfica", d: "Pantallas con imagen y puntos numerados, hechas aquí", titulo: "Así funciona" },
  { k: "texto", i: "✅", t: "Leer algo o hacer una tarea", d: "Un texto y el botón «Hecho»", titulo: "Tu primera tarea" },
];
export type Pose = "frente" | "perfil" | "espalda";
export type Pieza = { id: string; t: string; /** Con pose, la foto va también a «Imágenes de progreso» de su ficha. */ pose?: Pose | null; opcional?: boolean };
export type Paso = {
  id: string; tipo: TipoPaso; titulo: string; texto?: string; opcional?: boolean;
  /** formulario */ formulario?: string | null;
  /** archivos */ piezas?: Pieza[];
  /** video */ url?: string; entero?: boolean;
  /** guia */ guia?: string | null;
};
export type Marca = { x: number; y: number; t: string };
export type Pantalla = { id: string; titulo: string; texto: string; imagen?: string | null; /** Puntos numerados sobre la imagen, en % de su ancho y alto. */ marcas: Marca[] };

// ───── Grupo de WhatsApp ─────
export type Rol = "cliente" | "coach" | "closer" | "empresa";
export const ROLES: { k: Rol; t: string }[] = [{ k: "cliente", t: "El cliente" }, { k: "coach", t: "Su coach" }, { k: "closer", t: "El closer de la venta" }, { k: "empresa", t: "El número de la empresa" }];
/** Alguien que entra siempre: head coach, dirección… Del equipo (con su ficha) o con su teléfono. */
export type Fijo = { id: string; t: string; equipo?: string | null; tel?: string };
export type CfgGrupo = {
  activo: boolean; nombre: string; descripcion?: string;
  /** Número que lo crea (solo conectados por QR): «empresa», «closer», «coach» o un wa_… Siempre es administrador. */ desde: string;
  /** Si en la prellamada ya se usó un grupo con esta persona, seguir con ese. */ aprovechar: boolean;
  miembros: Rol[]; fijos: Fijo[]; /** Roles o ids de «fijos». */ admins: string[];
  /** Sale cuando el cliente ya está dentro. */ mensaje: string;
  /** Por privado, si WhatsApp no deja añadirle. Lleva {{enlace_grupo}}. */ invitacion: string;
};
export type GrupoPrevio = { jid: string; nombre: string; url?: string };
export type Grupo = {
  estado?: "creando" | "esperando" | "listo" | "error"; jid?: string; url?: string; nombre?: string; numero?: string; previo?: boolean;
  /** Los que WhatsApp no dejó añadir. */ faltan?: string[]; /** De los que no se sabe el teléfono. */ sin_tel?: string[]; detalle?: string; at?: string; visto_at?: string; entro_at?: string;
  /** Cuántos seremos cuando estén todos (0 = no se sabe, grupo de antes). */ seremos?: number;
  /** Mensajes que salen en cuanto entre el cliente. */ cola?: string[]; intentos?: number;
};

// ───── Al acabar ─────
export type Cond = { paso: string; pregunta: string; valor: string };
export type Accion = { id: string; /** Solo si respondió eso. */ si?: Cond | null } & (
  | { tipo: "menu"; /** Plantilla de menú; vacío = la crea el generador. */ plantilla?: string | null; publicar: boolean }
  | { tipo: "programa"; programa: string | null; empieza: Empieza }
  | { tipo: "seguimiento"; cada: 4 | 5 | 6 }
  | { tipo: "mensaje"; a: "grupo" | "cliente"; texto: string }
  | { tipo: "aviso"; para: "coach" | "closer" | "otro"; email?: string; texto: string });
export type Empieza = "manana" | "lunes" | "inicio";
export const EMPIEZA: { k: Empieza; t: string }[] = [{ k: "inicio", t: "El día que empieza su programa" }, { k: "lunes", t: "El lunes siguiente" }, { k: "manana", t: "Al día siguiente" }];
export const TIPOS_ACCION: { k: Accion["tipo"]; i: string; t: string; d: string }[] = [
  { k: "menu", i: "🥗", t: "Crear su menú", d: "Con su evaluación inicial: calcula raciones y quita lo que no come" },
  { k: "programa", i: "🏋️", t: "Asignar un entrenamiento", d: "Un programa del Planificador" },
  { k: "seguimiento", i: "📞", t: "Asignar su seguimiento", d: "Llamadas cada 4, 5 o 6 semanas, con recordatorio" },
  { k: "mensaje", i: "💬", t: "Mandar un WhatsApp", d: "A su grupo o por privado" },
  { k: "aviso", i: "🔔", t: "Avisar al equipo por email", d: "Al coach, al closer o a quien quieras" },
];
export type Resultado = { ok: boolean | null; detalle: string; at: string };

export type Contenido = {
  bienvenida: { titulo: string; texto: string }; /** El enlace sale también por email al empezar. */ email: boolean; /** Hay que hacerlos en orden. */ orden: boolean; pasos: Paso[]; grupo: CfgGrupo;
  fin: { titulo: string; texto: string }; /** La app, cuando exista. Sin enlaces no se enseña. */ app: { ios: string; android: string; texto: string }; acciones: Accion[];
};
export const VARIABLES: { k: string; t: string; ej: string }[] = [
  { k: "nombre", t: "Nombre", ej: "Lucía" }, { k: "nombre_completo", t: "Nombre y apellidos", ej: "Lucía Pérez" }, { k: "programa", t: "Programa", ej: "Programa 6 meses" },
  { k: "coach", t: "Coach", ej: "Marta" }, { k: "enlace", t: "Enlace de sus pasos", ej: "https://team.fitmanpower.com/bienvenida/…" }];
export const EJEMPLO: Record<string, string> = { ...Object.fromEntries(VARIABLES.map((v) => [v.k, v.ej])), enlace_grupo: "https://chat.whatsapp.com/…" };
export const rellenar = (t: string, v: Record<string, string>) => t.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) => v[k] ?? m);

export const nid = () => Math.random().toString(36).slice(2, 9);
export const GRUPO_BASE: CfgGrupo = {
  activo: true, nombre: "{{nombre}} · {{programa}}", desde: "empresa", aprovechar: true, miembros: ["cliente", "coach", "closer"], fijos: [], admins: ["coach"],
  mensaje: "¡Hola, {{nombre}}! 👋 Este es tu grupo de seguimiento. Aquí tienes tus primeros pasos, los puedes hacer desde el móvil:\n{{enlace}}",
  invitacion: "¡Hola, {{nombre}}! WhatsApp no nos deja añadirte directamente a tu grupo de seguimiento. Entra desde aquí: {{enlace_grupo}}",
};
export const contenidoNuevo = (): Contenido => ({
  bienvenida: { titulo: "¡Hola, {{nombre}}!", texto: "Estos son tus primeros pasos. Hazlos con calma: lo que lleves se queda guardado y puedes volver con este mismo enlace." },
  email: true, orden: true,
  pasos: [
    { id: nid(), tipo: "contrato", titulo: "Firma tu contrato" },
    { id: nid(), tipo: "evaluacion", titulo: "Haz tu evaluación inicial", texto: "Con esto preparamos tu menú y tu entrenamiento." },
    { id: nid(), tipo: "archivos", titulo: "Sube tus fotos iniciales", texto: "Solo las ve tu equipo. Sirven para comparar tu progreso.", piezas: [{ id: nid(), t: "De frente", pose: "frente" }, { id: nid(), t: "De perfil", pose: "perfil" }, { id: nid(), t: "De espaldas", pose: "espalda" }] },
  ],
  grupo: { ...GRUPO_BASE }, fin: { titulo: "¡Listo, {{nombre}}!", texto: "Ya lo tenemos todo. Tu coach lo está preparando y te escribe por el grupo." }, app: { ios: "", android: "", texto: "" },
  acciones: [{ id: nid(), tipo: "menu", plantilla: null, publicar: false }, { id: nid(), tipo: "seguimiento", cada: 4 }],
});
/** Completa lo guardado con lo que falte (contenidos de una versión anterior). */
export function conBase(c: Partial<Contenido> | null | undefined): Contenido {
  const b = contenidoNuevo();
  return { bienvenida: { ...b.bienvenida, ...c?.bienvenida }, email: c?.email ?? true, orden: c?.orden ?? true, pasos: c?.pasos ?? [], grupo: { ...GRUPO_BASE, ...c?.grupo }, fin: { ...b.fin, ...c?.fin }, app: { ...b.app, ...c?.app }, acciones: c?.acciones ?? [] };
}

// ───── Estado ─────
export const emailValido = (e: string | null | undefined): e is string => !!e && /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]{2,}$/.test(e);
export const esHttps = (u: string | null | undefined): u is string => !!u && /^https:\/\/\S+$/i.test(u);
/** Lo que impide usarlo. Vacío = se puede activar. */
export function revisar(c: Contenido, o: { formularios?: string[]; guias?: string[]; numeros?: number; productos?: number } = {}): string[] {
  const r: string[] = [];
  if (!c.pasos.length) r.push("Añade al menos un paso.");
  c.pasos.forEach((p, i) => {
    const n = `Paso ${i + 1}`;
    if (!p.titulo.trim()) r.push(`${n}: ponle un título.`);
    if (p.tipo === "formulario" && !p.formulario) r.push(`${n}: elige el formulario.`);
    else if (p.tipo === "formulario" && o.formularios && !o.formularios.includes(p.formulario!)) r.push(`${n}: ese formulario no está publicado.`);
    if (p.tipo === "guia" && (!p.guia || (o.guias && !o.guias.includes(p.guia)))) r.push(`${n}: elige una explicación que tenga pantallas.`);
    if (p.tipo === "video" && !esHttps(p.url)) r.push(`${n}: pon el enlace del vídeo.`);
    if (p.tipo === "archivos" && !p.piezas?.some((x) => x.t.trim())) r.push(`${n}: di qué tiene que subir.`);
  });
  if (c.grupo.activo) {
    if (!c.grupo.nombre.trim()) r.push("Grupo de WhatsApp: ponle nombre.");
    if (!c.grupo.miembros.includes("cliente")) r.push("Grupo de WhatsApp: el cliente tiene que estar dentro.");
    if (o.numeros === 0) r.push("Grupo de WhatsApp: no hay ningún número conectado por QR en Conexiones.");
  }
  const ev = c.pasos.some((p) => p.tipo === "evaluacion");
  for (const a of c.acciones) {
    if (a.tipo === "menu" && !ev) r.push("Al acabar: para crear el menú hace falta el paso «Evaluación inicial».");
    if (a.tipo === "programa" && !a.programa) r.push("Al acabar: elige el programa de entrenamiento.");
    if ((a.tipo === "mensaje" || a.tipo === "aviso") && !a.texto.trim()) r.push("Al acabar: escribe el texto del mensaje.");
    if (a.tipo === "mensaje" && a.a === "grupo" && !c.grupo.activo) r.push("Al acabar: el mensaje va al grupo, pero este onboarding no crea grupo.");
    if (a.tipo === "aviso" && a.para === "otro" && !emailValido(a.email?.trim())) r.push("Al acabar: pon el email al que se avisa.");
    if (a.si && (!a.si.pregunta || !a.si.valor || !c.pasos.some((p) => p.id === a.si!.paso))) r.push("Al acabar: termina de elegir la condición «Solo si».");
  }
  return [...new Set(r)];
}
export type Hechos = Record<string, { at: string; por?: string } | undefined>;
export const completo = (c: Contenido, h: Hechos) => c.pasos.every((p) => p.opcional || h[p.id]);
/** Con orden, un paso se abre cuando están hechos los obligatorios de antes. */
export const abierto = (c: Contenido, h: Hechos, id: string) => !c.orden || c.pasos.slice(0, c.pasos.findIndex((p) => p.id === id)).every((p) => p.opcional || h[p.id]);
export const avance = (c: Contenido, h: Hechos) => ({ hechos: c.pasos.filter((p) => h[p.id]).length, total: c.pasos.length });
/** ¿Respondió eso? respuestas = {id del paso: {id de pregunta: valor o valores}}. */
export function cumple(si: Cond | null | undefined, respuestas: Record<string, Record<string, unknown> | undefined>): boolean {
  if (!si) return true;
  const v = respuestas[si.paso]?.[si.pregunta];
  return Array.isArray(v) ? v.map(String).includes(si.valor) : v != null && String(v) === si.valor;
}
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
