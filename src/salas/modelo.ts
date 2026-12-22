// Salas de clases: tipos y cálculo de qué se ve en cada segundo (sin React ni base de datos).
// Regla de la casa: nada de lo programado se hace pasar por alguien que está en la sala. Cada tipo lleva su etiqueta fija,
// que la pone la app (no se puede quitar), y el vídeo grabado lleva siempre su aviso.

export type Modo = "directo" | "video" | "mixto";
export type TipoCue = "anterior" | "frecuente" | "equipo" | "ia" | "aviso" | "boton" | "encuesta";
/** Una cosa programada en el segundo s de la clase. dur = segundos en pantalla (o abierto, en botones y encuestas; 0 = hasta el final). */
export type Cue = {
  id: string; s: number; dur: number; tipo: TipoCue; nombre?: string; texto: string;
  /** Solo «anterior»: de qué edición es la pregunta. */
  origen?: string;
  url?: string; opciones?: string[]; pantalla?: boolean;
  /** Fecha en la que no sale: aquella en la que se hizo la pregunta (allí ya está en el chat). */
  no_en?: string;
};
export type Ajustes = { titulo?: string; bienvenida?: string; equipo?: string; pedir_email?: boolean; fin_texto?: string; fin_boton?: string; fin_url?: string };
export type EnPantalla = { id: string; tipo: "chat" | TipoCue; nombre?: string; texto: string; origen?: string; desde?: string };
export type SesionPublica = {
  id: string; nombre: string; modo: Modo; empieza: string; fin: string; directo_desde: string | null; terminada_at: string | null;
  duracion_s: number | null; ajustes: Ajustes; guion: Cue[]; lanzados: Record<string, number>; en_pantalla: EnPantalla | null;
  video: string | null; directo: string | null;
};
export type Mensaje = { id: number; n: string; t: string; e: boolean; o?: boolean; a: string };

export const TIPOS: Record<TipoCue, { ico: string; t: string; d: string }> = {
  anterior: { ico: "💬", t: "Pregunta de otra edición", d: "Una pregunta real de una clase anterior, con el nombre de quien la hizo" },
  frecuente: { ico: "📌", t: "Pregunta frecuente", d: "Una duda que os hacen mucho, sin nombre" },
  equipo: { ico: "👥", t: "Mensaje del equipo", d: "Firmado por alguien de tu equipo" },
  ia: { ico: "🤖", t: "Asistente de IA", d: "Preguntas para que la gente escriba, firmadas como IA" },
  aviso: { ico: "📣", t: "Aviso", d: "Un cartel en la pantalla" },
  boton: { ico: "🔗", t: "Botón", d: "Agendar, comprar, unirse… debajo del vídeo" },
  encuesta: { ico: "📊", t: "Encuesta", d: "Una pregunta con opciones y resultados reales" },
};

/** Etiqueta fija que acompaña a cada cosa que no ha escrito una asistente en este momento. */
export function etiqueta(c: { tipo: EnPantalla["tipo"]; origen?: string }): string | null {
  switch (c.tipo) {
    case "anterior": return c.origen?.trim() ? `Pregunta de una edición anterior · ${c.origen.trim()}` : "Pregunta de una edición anterior";
    case "frecuente": return "Pregunta frecuente";
    case "equipo": return "Equipo";
    case "ia": return "Asistente de IA";
    default: return null;
  }
}
export const firma = (c: { tipo: EnPantalla["tipo"]; nombre?: string }, equipo: string): string =>
  c.tipo === "frecuente" || c.tipo === "aviso" ? "" : c.tipo === "ia" ? "Asistente de IA" : c.nombre?.trim() || (c.tipo === "equipo" ? equipo : c.tipo === "anterior" ? "Una asistente" : "");
export const nombreEquipo = (a: Ajustes) => a.equipo?.trim() || "Equipo FitManPower";

/** Lo que le falta a una cosa del guion para poder salir (null = lista). */
export function falta(c: Cue): string | null {
  if (!c.texto.trim()) return "Falta el texto";
  if (c.tipo === "anterior" && !c.origen?.trim()) return "Falta de qué edición es";
  if (c.tipo === "boton" && !/^https?:\/\/\S+$/.test(c.url ?? "")) return "Falta el enlace (https://…)";
  if (c.tipo === "encuesta" && (c.opciones ?? []).filter((o) => o.trim()).length < 2) return "Faltan opciones";
  return null;
}

export const nuevoId = () => Math.random().toString(36).slice(2, 10);
export const nuevaCue = (tipo: TipoCue, s: number): Cue => ({
  id: nuevoId(), tipo, s: Math.max(0, Math.round(s)), texto: "", dur: tipo === "boton" ? 0 : tipo === "encuesta" ? 180 : 20,
  pantalla: tipo !== "boton" && tipo !== "encuesta" && tipo !== "ia", ...(tipo === "encuesta" ? { opciones: ["", ""] } : {}),
});

// ── Tiempo ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** 3725 → «1:02:05»; negativos → «-0:30». */
export function hms(s: number): string {
  const n = Math.abs(Math.floor(s)), h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), x = String(n % 60).padStart(2, "0");
  return (s < 0 ? "-" : "") + (h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`);
}
/** «12» = minuto 12; «12:30», «1:02:05». null si no se entiende. */
export function aSegundos(t: string): number | null {
  const v = t.trim();
  if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(v)) return null;
  const p = v.split(":").map(Number);
  if (p.slice(1).some((x) => x > 59)) return null;
  return p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
}

export type Fase = "antes" | "video" | "esperando" | "directo" | "fin";
/** Qué toca en este momento (ahora = hora del servidor, en ms). */
export function faseDe(s: Pick<SesionPublica, "modo" | "empieza" | "fin" | "directo_desde" | "terminada_at" | "duracion_s" | "directo">, ahora: number): Fase {
  const ini = Date.parse(s.empieza);
  if (s.terminada_at && ahora >= Date.parse(s.terminada_at)) return "fin";
  if (ahora < ini) return "antes";
  if (ahora >= Date.parse(s.fin)) return "fin";
  if (s.modo === "video") return "video";
  if (s.modo === "mixto") {
    const pasa = s.directo_desde ? Date.parse(s.directo_desde) : s.duracion_s ? ini + s.duracion_s * 1000 : Infinity;
    if (ahora < pasa) return "video";
  }
  return s.directo ? "directo" : "esperando";
}

// ── Qué se ve en el segundo «seg» ─────────────────────────────────────────────────────────────────────────────────
type ConGuion = Pick<SesionPublica, "guion" | "lanzados" | "en_pantalla"> & { id?: string };
const toca = (s: ConGuion, c: Cue) => !c.no_en || c.no_en !== s.id;
/** Segundo en que sale: el programado o, si alguien lo lanzó a mano en esta fecha, ese. */
export const cuando = (c: Cue, lanzados: Record<string, number>) => lanzados[c.id] ?? c.s;
const vivas = (s: ConGuion, seg: number, vale: (c: Cue) => boolean) => s.guion
  .filter((c) => vale(c) && toca(s, c) && !falta(c)).map((c) => ({ c, s: cuando(c, s.lanzados) }))
  .filter((x) => x.s <= seg && (!x.c.dur || seg < x.s + x.c.dur)).sort((a, b) => b.s - a.s);

/** Comentario encima del vídeo: manda lo destacado a mano; si no, lo último programado. */
export function enPantalla(s: ConGuion, seg: number): EnPantalla | null {
  if (s.en_pantalla) return s.en_pantalla;
  const x = vivas(s, seg, (c) => !!c.pantalla && c.tipo !== "boton" && c.tipo !== "encuesta")[0];
  return x ? { id: x.c.id, tipo: x.c.tipo, nombre: x.c.nombre, texto: x.c.texto, origen: x.c.origen } : null;
}
export const botonActivo = (s: ConGuion, seg: number) => vivas(s, seg, (c) => c.tipo === "boton")[0]?.c ?? null;
export const encuestaActiva = (s: ConGuion, seg: number) => vivas(s, seg, (c) => c.tipo === "encuesta")[0]?.c ?? null;

export type Linea = { k: string; ms: number; nombre: string; texto: string; eti: string | null; equipo: boolean; tipo: "chat" | TipoCue; mid?: number };
/** Chat: mensajes reales y lo programado que ya ha salido, por orden. */
export function lineasChat(s: ConGuion & { empieza: string; ajustes: Ajustes }, mensajes: Mensaje[], seg: number): Linea[] {
  const ini = Date.parse(s.empieza), eq = nombreEquipo(s.ajustes);
  const prog = s.guion.filter((c) => c.tipo !== "boton" && c.tipo !== "encuesta" && toca(s, c) && !falta(c) && cuando(c, s.lanzados) <= seg)
    .map((c): Linea => ({ k: c.id, ms: ini + cuando(c, s.lanzados) * 1000, nombre: firma(c, eq) || (c.tipo === "aviso" ? eq : ""), texto: c.texto, eti: etiqueta(c) ?? "Equipo", equipo: c.tipo === "equipo" || c.tipo === "aviso", tipo: c.tipo }));
  const chat = mensajes.filter((m) => !m.o).map((m): Linea => ({ k: "m" + m.id, mid: m.id, ms: Date.parse(m.a), nombre: m.n, texto: m.t, eti: m.e ? "Equipo" : null, equipo: m.e, tipo: "chat" }));
  return [...prog, ...chat].sort((a, b) => a.ms - b.ms);
}

// ── Vídeo ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const YT = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/;
export type Fuente = { tipo: "youtube"; id: string } | { tipo: "archivo"; url: string };
export function fuenteDe(u: string | null | undefined): Fuente | null {
  const v = (u ?? "").trim(), y = v.match(YT);
  if (y) return { tipo: "youtube", id: y[1] };
  return /^https:\/\/\S+\.(mp4|m4v|webm)(\?\S*)?$/i.test(v) ? { tipo: "archivo", url: v } : null;
}

// ── Resultados ────────────────────────────────────────────────────────────────────────────────────────────────────
export type Visita = { id: string; nombre: string; email: string | null; s_entra: number | null; s_ult: number | null; visto_s: number; clic_at: string | null; bloqueada: boolean; created_at: string; ult_at: string };
/** Personas dentro en cada minuto (de la primera a la última vez que estuvieron). */
export function curva(vs: Visita[]): number[] {
  const con = vs.filter((v) => v.s_entra != null && v.s_ult != null);
  const n = Math.ceil((Math.max(0, ...con.map((v) => v.s_ult!)) + 1) / 60);
  return con.length ? Array.from({ length: n }, (_, i) => con.filter((v) => v.s_entra! < (i + 1) * 60 && v.s_ult! >= i * 60).length) : [];
}
