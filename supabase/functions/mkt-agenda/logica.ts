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
  zona: string; horario: Horario; excepciones: Excepcion[]; google: { email?: string; conectado?: boolean; error?: string; calendario?: string; calendario_nombre?: string; conflictos?: string[] };
  activo: boolean; orden: number; token_google?: string; gcal_titulo?: string | null;
};

export type Recordatorio = { canal: "email" | "whatsapp"; antes_min: number; asunto?: string; texto?: string };
export type Miembro = { equipo_id: string; prioridad: number };
/** Enlace de reserva de un calendario: mismo calendario, con algunos ajustes cambiados (vacío = igual que el calendario). */
export type Enlace = {
  slug: string; nombre: string; setter?: string | null; miembros?: Miembro[];
  ventana_dias?: number; antelacion_h?: number; intervalo_min?: number; por_hueco?: number; reparto?: "disponibilidad" | "equitativo";
};
/** Abrir días extra automáticamente cuando el calendario se queda sin huecos. */
export type DiaExtra = {
  activo?: boolean; menos_de?: number; max?: number;
  dias?: string[]; // días de la semana que se pueden abrir ("0" = domingo); vacío = cualquiera
  franjas?: Franja[]; // horario del día extra; vacío = el horario normal de cada closer
};
export type Agenda = {
  id: string; empresa_id: string; nombre: string; slug: string; fuente: string; descripcion: string; activo: boolean;
  duracion_min: number; intervalo_min: number; antelacion_h: number; ventana_dias: number; solo_dias_disponibles: boolean;
  por_hueco: number; reparto: "disponibilidad" | "equitativo"; miembros: Miembro[]; formulario_id: string | null;
  setter: string | null; recordatorios: Recordatorio[]; gracias: { titulo?: string; mensaje?: string; url?: string }; pago: { importe?: number; nota?: string };
  color: string | null; orden: number; enlaces?: Enlace[]; dia_extra?: DiaExtra | null; titulo_evento?: string | null;
};
export type Respuesta = { id: string; titulo: string; valor: string | string[] };
export type Cita = {
  id: string; empresa_id: string; agenda_id: string | null; equipo_id: string | null; inicio: string; fin: string;
  estado: string; cualifica: boolean | null; motivos: string[]; nombre: string | null; email: string | null; telefono: string | null;
  instagram: string | null; respuestas: Respuesta[]; atribucion: Record<string, string>; setter: string | null;
  meet_url: string | null; created_at: string;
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
export const ESTADOS_CITA: { k: string; t: string; color: string }[] = [
  { k: "agendada", t: "Agendada", color: "#2563eb" },
  { k: "pendiente_setteo", t: "Pendiente de setteo", color: "#d97706" },
  { k: "confirmada", t: "Confirmada", color: "#16a34a" },
  { k: "realizada", t: "Realizada", color: "#111" },
  { k: "no_asiste", t: "No asiste", color: "#dc2626" },
  { k: "cancelada", t: "Cancelada", color: "#9ca3af" },
  { k: "reagendada", t: "Reagendada", color: "#9ca3af" },
];
export const ACTIVAS = ["agendada", "pendiente_setteo", "confirmada"];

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

export type Ocupado = { equipo_id: string; inicio: number; fin: number; agenda_id?: string | null };
export type Hueco = { inicio: string; libres: string[] };

/**
 * Horas que se pueden reservar en una agenda. Se ofrece una hora si al menos un closer de la agenda trabaja,
 * no tiene nada en su Google Calendar ni otra cita, y (si la agenda admite varias por hueco) no ha llegado al tope.
 */
export function calcularHuecos(a: Agenda, equipo: Persona[], ocupado: Ocupado[], ahora: Date, zonaAgenda = "Europe/Madrid"): Hueco[] {
  const miembros = a.miembros.map((m) => equipo.find((p) => p.id === m.equipo_id && p.activo)).filter(Boolean) as Persona[];
  if (!miembros.length) return [];
  const minimo = ahora.getTime() + a.antelacion_h * 3600e3;
  const dur = a.duracion_min * 60e3, paso = Math.max(5, a.intervalo_min) * 60e3;
  const porHueco = Math.max(1, a.por_hueco);
  const huecos = new Map<number, Set<string>>();
  const procesarDia = (dia: string, franjasDe: (p: Persona) => Franja[]) => {
    let alguno = false;
    for (const p of miembros) {
      for (const [ini, fin] of franjasDe(p)) {
        const desde = aUtc(dia, ini, p.zona).getTime(), hasta = aUtc(dia, fin, p.zona).getTime();
        for (let t = desde; t + dur <= hasta; t += paso) {
          if (t < minimo) continue;
          const choques = ocupado.filter((o) => o.equipo_id === p.id && o.inicio < t + dur && o.fin > t);
          const mismaHora = choques.filter((o) => o.agenda_id === a.id && o.inicio === t).length;
          const otros = choques.length - mismaHora;
          if (otros > 0 || mismaHora >= porHueco) continue;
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
    const umbral = Math.max(1, x.menos_de ?? 1), max = Math.max(1, x.max ?? 1);
    let abiertos = 0;
    for (let j = 0; j < 21 && abiertos < max && huecos.size < umbral; j++, dia = sumarDias(dia, 1)) {
      if (x.dias?.length && !x.dias.includes(diaSemana(dia))) continue;
      const franjasExtra = (p: Persona): Franja[] => {
        const ex = p.excepciones?.find((e) => e.fecha === dia);
        if (ex && !(ex.franjas ?? []).length) return []; // el closer cerró ese día a propósito
        return x.franjas?.length ? x.franjas : franjasDia(p, dia);
      };
      if (procesarDia(dia, franjasExtra)) abiertos++;
    }
  }
  return [...huecos.entries()].sort((x, y) => x[0] - y[0]).map(([t, s]) => ({ inicio: new Date(t).toISOString(), libres: [...s] }));
}

/** Elige el closer para una hora: por prioridad (alta primero) o repartiendo por igual; a igualdad, el que menos citas lleva. */
export function elegirCloser(a: Agenda, libres: string[], citasRecientes: Record<string, number>): string | null {
  if (!libres.length) return null;
  const prio = (id: string) => a.miembros.find((m) => m.equipo_id === id)?.prioridad ?? 0.5;
  const n = (id: string) => citasRecientes[id] ?? 0;
  const orden = [...libres].sort((x, y) =>
    a.reparto === "equitativo" ? n(x) - n(y) || prio(y) - prio(x) : prio(y) - prio(x) || n(x) - n(y));
  return orden[0];
}

export const slugDe = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
export const idPregunta = () => "q" + Math.random().toString(36).slice(2, 9);

/** El calendario tal como lo ve un enlace concreto (sus ajustes pisan los del calendario). */
export function conEnlace(a: Agenda, slug: string): Agenda & { enlace: string | null } {
  const e = (a.enlaces ?? []).find((x) => x.slug === slug);
  if (!e) return { ...a, enlace: null };
  const { slug: _s, nombre: _n, ...cambios } = e;
  const limpio = Object.fromEntries(Object.entries(cambios).filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)));
  return { ...a, ...limpio, enlace: e.slug };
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
