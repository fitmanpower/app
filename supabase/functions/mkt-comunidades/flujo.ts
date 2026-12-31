// Mensajes automáticos al entrar en un grupo (regla «flujo» de una campaña): qué mensaje toca y cuándo va el siguiente.
// Sin base de datos ni red: se prueba en src/comunidades/flujo.test.ts. Quién toca y si ha contestado lo decide SQL (20270211_mkt_com_flujos).

export type Mensaje = {
  id: string; tipo: "plantilla" | "texto";
  /** plantilla */ plantilla?: string; idioma?: string; valores?: string[];
  /** texto libre (solo si la persona ha contestado) */ texto?: string;
  /** vídeo, foto, PDF o audio */ ruta?: string | null; mime?: string | null; archivo?: string | null;
  /** respuesta: minutos antes de mandarlo */ espera_min?: number;
  /** repesca: horas desde el mensaje anterior sin contestar */ horas?: number;
};
export type Flujo = { id: string; numero?: string; horario?: boolean; sin_nombre?: string; bienvenida?: Mensaje; respuesta?: Mensaje[]; repesca?: Mensaje[] };
export type Fase = "bienvenida" | "repesca" | "respuesta";
export type Fila = { id: string; fase: Fase; paso: number; prueba: boolean; intentos: number; enviados: number; primer_envio_at: string | null };
/** Cambios de la fila. proximo_at vacío = no hay nada más que mandar, solo se espera su respuesta. */
export type Cambio = { estado: "activo" | "terminado" | "fallido"; fase?: Fase; paso?: number; proximo_at?: string | null; intentos?: number; enviados?: number;
  primer_envio_at?: string; ultimo_envio_at?: string; ultima_clave?: string; motivo?: string | null };

export const mensajeDe = (f: Flujo, p: Pick<Fila, "fase" | "paso">): Mensaje | null =>
  (p.fase === "bienvenida" ? (p.paso === 0 ? f.bienvenida : null) : (f[p.fase] ?? [])[p.paso]) ?? null;
/** Identifica cada mensaje a cada persona: aunque se pida dos veces, sale una. */
export const claveFlujo = (p: Pick<Fila, "id" | "fase">, m: Mensaje) => `com-flujo:${p.id}:${p.fase}:${m.id}`;

const partes = (ms: number) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
  .formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
/** Si cae entre las 21 y las 9 h (Madrid), se deja para las 9 h (las 10 h el domingo que se adelanta el reloj). */
export function deDia(ms: number): number {
  for (let i = 0; i < 2; i++) { // la segunda vuelta corrige el cambio de hora de otoño
    const { hour: h, minute: m } = partes(ms);
    if (h >= 9 && h < 21) return ms;
    ms += (((h < 9 ? 9 : 33) - h) * 60 - m) * 60000;
  }
  return ms;
}
const PRUEBA = 2 * 60000;
const acotar = (x: unknown, min: number, max: number, def: number) => (Number.isFinite(Number(x)) && x !== null && x !== "" && x !== undefined ? Math.min(max, Math.max(min, Number(x))) : def);

/** Qué hacer después de mandar (o dar por mandado) un mensaje. */
export function trasEnviar(f: Flujo, p: Fila, clave: string, ahora: number): Cambio {
  const iso = (x: number) => new Date(x).toISOString();
  const base = { intentos: 0, enviados: p.enviados + 1, ultimo_envio_at: iso(ahora), ultima_clave: clave, motivo: null, primer_envio_at: p.primer_envio_at ?? iso(ahora) };
  if (p.fase === "respuesta") {
    const sig = (f.respuesta ?? [])[p.paso + 1];
    return sig ? { ...base, estado: "activo", paso: p.paso + 1, proximo_at: iso(ahora + (p.prueba ? 0 : acotar(sig.espera_min, 0, 1440, 0) * 60000)) } : { ...base, estado: "terminado", paso: p.paso + 1 };
  }
  const paso = p.fase === "bienvenida" ? 0 : p.paso + 1, sig = (f.repesca ?? [])[paso];
  let en: number | null = null;
  if (sig) {
    en = ahora + (p.prueba ? PRUEBA : acotar(sig.horas, 0.25, 24 * 30, 4) * 3600000);
    if (!p.prueba && f.horario !== false) en = deDia(en);
  }
  return { ...base, estado: "activo", fase: "repesca", paso, proximo_at: en === null ? null : iso(en) };
}
/** Fallo antes de que salga (la app o Meta no contestan): hasta 3 intentos. Un «no» claro no se repite. */
export function trasFallo(p: Fila, codigo: string, error: string, ahora: number): Cambio {
  const seguro = ["servidor", "plantilla"].includes(codigo);
  return seguro && p.intentos < 3 ? { estado: "activo", proximo_at: new Date(ahora + p.intentos * 5 * 60000).toISOString(), motivo: error.slice(0, 400) }
    : { estado: "fallido", motivo: error.slice(0, 400) };
}

/** Nombre de pila, si parece un nombre (no un teléfono ni un emoji). */
export const nombrePila = (n: unknown) => { const x = String(n ?? "").trim().split(/\s+/)[0] ?? ""; return /^\p{L}{2,}/u.test(x) && !/whatsapp/i.test(x) ? x : ""; };
/** Pone {nombre} y las {{variables}} de la campaña. En un hueco de plantilla no puede quedar vacío: se usa sin_nombre. */
export function textoFlujo(t: string, vars: Record<string, string>, nombre: string, siVacio = ""): string {
  return t.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (m, k) => (k.toLowerCase() === "nombre" ? "{nombre}" : vars[k] ?? vars[k.toLowerCase()] ?? m))
    .replace(/\{\s*nombre\s*\}/gi, nombre || siVacio).replace(/ {2,}/g, " ").replace(/ ([,.!?])/g, "$1").trim();
}
