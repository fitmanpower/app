// Lógica de las secuencias sin pantalla: cambiar el árbol de pasos, describirlos y encontrar lo que falta antes de activar.
import type { Campana } from "./datos";
import type { Disparador, Editable, Paso } from "./datosSecuencias";
import { revisar, type Evento } from "./email";
import { nuevoId } from "./plantillas";
import { describir, incompleta, type Catalogo, type Reglas } from "./reglas";

export type Rama = "si" | "no" | null;
export type ConRamas = Extract<Paso, { t: "si" | "ab" }>;
export const conRamas = (p: Paso): p is ConRamas => p.t === "si" || p.t === "ab";

/** Todos los pasos en el orden en que se leen, entrando en las ramas. */
export const todos = (ps: Paso[]): Paso[] => ps.flatMap((p) => (conRamas(p) ? [p, ...todos(p.si), ...todos(p.no)] : [p]));
export const emailsEn = (ps: Paso[]): string[] => todos(ps).flatMap((p) => (p.t === "email" ? [p.c] : []));
/** Cambia un paso por los que devuelva f: [] lo quita, [p, copia] lo duplica. */
export const cambiarPaso = (ps: Paso[], id: string, f: (p: Paso) => Paso[]): Paso[] =>
  ps.flatMap((p) => (p.id === id ? f(p) : conRamas(p) ? [{ ...p, si: cambiarPaso(p.si, id, f), no: cambiarPaso(p.no, id, f) }] : [p]));
const enRama = (ps: Paso[], padre: string | null, rama: Rama, f: (r: Paso[]) => Paso[]): Paso[] =>
  padre === null || rama === null ? f(ps) : cambiarPaso(ps, padre, (p) => (conRamas(p) ? [{ ...p, [rama]: f(p[rama]) }] : [p]));
export const insertar = (ps: Paso[], padre: string | null, rama: Rama, i: number, nuevo: Paso) => enRama(ps, padre, rama, (r) => [...r.slice(0, i), nuevo, ...r.slice(i)]);
export const mover = (ps: Paso[], padre: string | null, rama: Rama, i: number, d: number) => enRama(ps, padre, rama, (r) => { const x = [...r]; if (x[i] && x[i + d]) [x[i], x[i + d]] = [x[i + d], x[i]]; return x; });

export const ACCIONES: { k: string; g: string; ico: string; t: string; d: string; nuevo: () => Paso }[] = [
  { k: "email", g: "Enviar", ico: "✉️", t: "Enviar un email", d: "Lo escribes en el editor de siempre", nuevo: () => ({ id: nuevoId(), t: "email", c: "" }) },
  { k: "tiempo", g: "Esperar", ico: "⏳", t: "Esperar un tiempo", d: "Minutos, horas o días", nuevo: () => ({ id: nuevoId(), t: "espera", modo: "tiempo", n: 1, u: "d" }) },
  { k: "hora", g: "Esperar", ico: "🕙", t: "Esperar a una hora", d: "Por ejemplo, el próximo martes a las 10:00", nuevo: () => ({ id: nuevoId(), t: "espera", modo: "hora", dias: [], hora: "10:00" }) },
  { k: "evento", g: "Esperar", ico: "📅", t: "Esperar a la fecha del evento", d: "Un día antes, una hora antes, después…", nuevo: () => ({ id: nuevoId(), t: "espera", modo: "evento", min: -60 }) },
  { k: "condicion", g: "Esperar", ico: "👀", t: "Esperar hasta que haga algo", d: "Abra, haga clic, reserve… con un tope de tiempo", nuevo: () => ({ id: nuevoId(), t: "espera", modo: "condicion", reglas: { modo: "todas", reglas: [{ c: "clic", op: "si" }] }, n: 2, u: "d" }) },
  { k: "fecha", g: "Esperar", ico: "📌", t: "Esperar a un día concreto", d: "Una fecha fija para todos", nuevo: () => ({ id: nuevoId(), t: "espera", modo: "fecha", at: "" }) },
  { k: "si", g: "Dividir", ico: "🔀", t: "Si pasa esto… si no…", d: "Dos caminos según una condición", nuevo: () => ({ id: nuevoId(), t: "si", reglas: { modo: "todas", reglas: [{ c: "abrio", op: "si", dias: 7 }] }, si: [], no: [] }) },
  { k: "ab", g: "Dividir", ico: "🧪", t: "Prueba A/B", d: "Reparte a la gente al azar en dos caminos", nuevo: () => ({ id: nuevoId(), t: "ab", pct: 50, si: [], no: [] }) },
  { k: "etiqueta", g: "Organizar", ico: "🏷️", t: "Poner o quitar una etiqueta", d: "En sus emails o en su ficha del CRM", nuevo: () => ({ id: nuevoId(), t: "etiqueta", op: "poner", v: "" }) },
  { k: "lista", g: "Organizar", ico: "📋", t: "Meter o sacar de una lista", d: "", nuevo: () => ({ id: nuevoId(), t: "lista", op: "poner", v: "" }) },
  { k: "secuencia", g: "Organizar", ico: "🔁", t: "Meter o sacar de otra secuencia", d: "", nuevo: () => ({ id: nuevoId(), t: "secuencia", op: "entrar", v: "" }) },
  { k: "aviso", g: "Avisar", ico: "🔔", t: "Avisar a alguien del equipo", d: "Le llega un email con los datos de la persona", nuevo: () => ({ id: nuevoId(), t: "aviso", v: "", texto: "" }) },
  { k: "webhook", g: "Avisar", ico: "🔌", t: "Mandar los datos a otra herramienta", d: "Webhook (Make, Zapier, n8n…)", nuevo: () => ({ id: nuevoId(), t: "webhook", v: "" }) },
  { k: "ir", g: "Seguir o terminar", ico: "↪️", t: "Ir a otro paso", d: "", nuevo: () => ({ id: nuevoId(), t: "ir", v: "" }) },
  { k: "fin", g: "Seguir o terminar", ico: "🏁", t: "Terminar aquí", d: "", nuevo: () => ({ id: nuevoId(), t: "fin" }) },
];
export const accionDe = (p: Paso) => ACCIONES.find((a) => a.k === (p.t === "espera" ? p.modo : p.t))!;

export const DISPARADORES: { t: Disparador["t"]; n: string; elige?: Exclude<keyof Catalogo, "fechas" | "vars">; todos?: string }[] = [
  { t: "formulario", n: "Completa el formulario", elige: "formularios", todos: "cualquier formulario" },
  { t: "lista", n: "Entra en la lista", elige: "listas", todos: "cualquier lista" },
  { t: "etiqueta", n: "Recibe la etiqueta", todos: "cualquier etiqueta" },
  { t: "cita", n: "Su llamada está en el estado", elige: "citas", todos: "cualquiera (en cuanto reserva)" },
  { t: "clic", n: "Hace clic en el email", elige: "emails", todos: "cualquier email" },
  { t: "abre", n: "Abre el email", elige: "emails", todos: "cualquier email" },
  { t: "whatsapp", n: "Escribe por WhatsApp desde el email", elige: "emails", todos: "cualquier email" },
  { t: "segmento", n: "Empieza a cumplir el segmento", elige: "segmentos" },
];

const U = { m: ["minuto", "minutos"], h: ["hora", "horas"], d: ["día", "días"] };
export const cantidad = (n: number, u: "m" | "h" | "d") => `${n} ${U[u][n === 1 ? 0 : 1]}`;
export const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
/** Minutos respecto al evento → número y unidad más grande que los representa sin decimales. */
export function partirMin(min: number): { n: number; u: "m" | "h" | "d" } { const a = Math.abs(min); return a && a % 1440 === 0 ? { n: a / 1440, u: "d" } : a && a % 60 === 0 ? { n: a / 60, u: "h" } : { n: a, u: "m" }; }
const nombre = (ops: { v: string; t: string }[], v: string) => (v ? `«${ops.find((o) => o.v === v)?.t ?? "ya no existe"}»` : "(sin elegir)");

export function describirPaso(p: Paso, cat: Catalogo, emails: Map<string, Campana>, num: Map<string, number>): string {
  switch (p.t) {
    case "email": return emails.get(p.c)?.nombre ?? "Email";
    case "espera":
      if (p.modo === "tiempo") return `Esperar ${cantidad(p.n, p.u)}`;
      if (p.modo === "hora") return `Esperar a las ${p.hora}${p.dias.length && p.dias.length < 7 ? ` del próximo ${p.dias.map((d) => DIAS[d - 1]).join(" o ")}` : ""}`;
      if (p.modo === "fecha") return p.at ? `Esperar al ${new Date(p.at).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}` : "Esperar a un día concreto";
      if (p.modo === "condicion") return `Esperar hasta que: ${describir(p.reglas, cat)} (máximo ${cantidad(p.n, p.u)})`;
      const ev = p.k ? `de ${cat.fechas?.find((f) => f.v === p.k)?.t ?? p.k}` : "del evento";
      if (p.d !== undefined) return `Esperar a las ${p.hora ?? "10:00"} ${p.d === 0 ? `del día ${ev}` : `de ${cantidad(Math.abs(p.d), "d")} ${p.d < 0 ? "antes" : "después"} ${ev}`}`;
      if (!p.min) return p.k ? `Esperar al momento ${ev}` : "Esperar a que empiece el evento";
      { const { n, u } = partirMin(p.min); return `Esperar hasta ${cantidad(n, u)} ${p.min < 0 ? "antes" : "después"} ${ev}`; }
    case "si": return `Si ${describir(p.reglas, cat)}`;
    case "ab": return `Prueba A/B: ${p.pct} % por el camino A y ${100 - p.pct} % por el B`;
    case "etiqueta": return `${p.op === "quitar" ? "Quitar" : "Poner"} la etiqueta ${p.v ? `«${p.v}»` : "(sin escribir)"}${p.donde === "crm" ? " en el CRM" : ""}`;
    case "lista": return `${p.op === "quitar" ? "Sacar de" : "Meter en"} la lista ${nombre(cat.listas, p.v)}`;
    case "secuencia": return `${p.op === "salir" ? "Sacar de" : "Meter en"} la secuencia ${nombre(cat.secuencias, p.v)}`;
    case "aviso": return `Avisar a ${p.v || "(sin elegir)"}`;
    case "webhook": return "Mandar los datos a otra herramienta";
    case "ir": return num.has(p.v) ? `Ir al paso ${num.get(p.v)}` : "Ir a otro paso (sin elegir)";
    case "fin": return "Terminar aquí";
  }
}

export type Fallo = { nivel: "mal" | "ojo"; t: string; id?: string };
const esEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
const falta = (ops: { v: string }[], v: string) => !v || !ops.some((o) => o.v === v);

/** Lo que falta para poder activarla («mal») y lo que conviene mirar («ojo»). */
export function revisarSecuencia(s: Editable, eventos: Evento[], cat: Catalogo, emails: Map<string, Campana>, ahora = Date.now()): Fallo[] {
  const out: Fallo[] = [], ps = todos(s.pasos), num = new Map(ps.map((p, i) => [p.id, i + 1]));
  const reglas = (rs: Reglas, id?: string, donde = "la condición", vacia = false) => {
    if (vacia && !rs.reglas.length) out.push({ nivel: "mal", id, t: `Pon al menos una condición en ${donde}.` });
    if (rs.reglas.some(incompleta)) out.push({ nivel: "mal", id, t: `Falta rellenar ${donde}.` });
  };
  if (!ps.length) out.push({ nivel: "mal", t: "La secuencia no tiene pasos." });
  if (!s.disparadores.length) out.push({ nivel: "ojo", t: "Nada la pone en marcha sola: solo entrará quien metas a mano." });
  for (const d of s.disparadores) if (d.t === "segmento" && falta(cat.segmentos, d.v)) out.push({ nivel: "mal", t: "Elige el segmento con el que empieza." });
  reglas(s.salida, undefined, "el objetivo");
  let evento = false;
  for (const p of ps) {
    const mal = (t: string) => out.push({ nivel: "mal", id: p.id, t: `Paso ${num.get(p.id)}: ${t}` });
    if (p.t === "email") {
      const c = emails.get(p.c);
      if (!c) mal("el email ya no existe. Quita el paso y crea otro.");
      else { const f = revisar(c, true, cat.vars).filter((x) => x.nivel === "mal"); if (f.length) mal(`«${c.nombre}»: ${f.map((x) => x.t).join(" ")}`); if (/\{\{\s*(fecha|hora|enlace)_evento/.test(JSON.stringify([c.asunto, c.previo, c.bloques]))) evento = true; }
    } else if (p.t === "espera") {
      if (p.modo === "evento") { evento = true; if (p.k && !cat.fechas?.some((f) => f.v === p.k)) mal(`la fecha «${p.k}» no está en el lanzamiento del embudo.`); }
      if (p.modo === "fecha" && !p.at) mal("falta la fecha.");
      if (p.modo === "condicion") reglas(p.reglas, p.id, `la condición del paso ${num.get(p.id)}`, true);
    } else if (p.t === "si") reglas(p.reglas, p.id, `la condición del paso ${num.get(p.id)}`, true);
    else if (p.t === "etiqueta" && !p.v.trim()) mal("escribe la etiqueta.");
    else if (p.t === "lista" && falta(cat.listas, p.v)) mal("elige la lista.");
    else if (p.t === "secuencia" && falta(cat.secuencias, p.v)) mal("elige la secuencia.");
    else if (p.t === "aviso" && !esEmail(p.v)) mal("escribe el email de quien recibe el aviso.");
    else if (p.t === "webhook" && !/^https:\/\/[^\s]+\.[^\s]+$/.test(p.v.trim())) mal("la dirección tiene que empezar por https://");
    else if (p.t === "ir" && !num.has(p.v)) mal("elige a qué paso va.");
  }
  if (evento && !eventos.some((e) => Date.parse(e.at) > ahora)) out.push({ nivel: "mal", t: `Usa la fecha del evento, pero no hay ninguna fecha próxima. ${cat.vars ? "Crea el próximo lanzamiento en su embudo." : "Añádela en «Fechas del evento»."}` });
  if (daVueltas(s.pasos)) out.push({ nivel: "mal", t: "Da vueltas sin parar: pon una espera entre los pasos que se repiten." });
  return out;
}

/** ¿Hay algún camino que vuelva al mismo sitio sin pasar por una espera? */
export function daVueltas(pasos: Paso[]): boolean {
  const sig = new Map<string, string[]>();
  const llenar = (ps: Paso[], fin: string | null) => ps.forEach((p, i) => {
    const s = ps[i + 1]?.id ?? fin, x = (r: Paso[]) => r[0]?.id ?? s;
    sig.set(p.id, (p.t === "ir" ? [p.v] : p.t === "fin" || p.t === "espera" ? [] : conRamas(p) ? [x(p.si), x(p.no)] : [s]).filter((y): y is string => !!y));
    if (conRamas(p)) { llenar(p.si, s); llenar(p.no, s); }
  });
  llenar(pasos, null);
  const estado = new Map<string, 1 | 2>();
  const ver = (id: string): boolean => {
    if (estado.get(id) === 1) return true;
    if (estado.get(id) === 2) return false;
    estado.set(id, 1);
    const r = (sig.get(id) ?? []).some(ver);
    estado.set(id, 2); return r;
  };
  return [...sig.keys()].some(ver);
}
