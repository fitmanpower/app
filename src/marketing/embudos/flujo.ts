// Mapa del embudo: pasos con caminos paralelos y condiciones (anuncios → registro → gracias → WhatsApp y emails → clases → llamadas).
// Se guarda en mkt_embudos.cfg.flujo. De él salen los bloques (y por tanto las métricas) del embudo, así el panel de
// resultados sigue funcionando igual.
import type { Bloques, Metrica } from "./logica";

export type TipoPaso =
  | "anuncios" | "organico" | "landing" | "formulario" | "gracias" | "whatsapp" | "email"
  | "directo" | "vsl" | "llamada" | "venta" | "espera" | "condicion" | "otro";

/** Cuándo pasa un paso, contado desde la fecha clave de cada edición o desde el paso anterior. */
export type Cuando = {
  modo: "seguido" | "antes_clave" | "despues_clave" | "despues_anterior" | "dias_clases";
  n?: number; unidad?: "horas" | "dias"; hora?: string;
};
/** Repetición: un webinar cada semana, un email cada 2 días… */
export type Repite = { cada: "no" | "dia" | "semana" | "mes"; dias?: number[]; hora?: string; veces?: number };
/** Una flecha a otro paso. Con t («Sí», «Antes del jueves», «En los días de las clases») es un camino con condición. */
export type Salida = { a: string; t?: string };
export type Paso = {
  id: string; tipo: TipoPaso; t: string; nota?: string;
  cuando?: Cuando; repite?: Repite; sal: Salida[];
  cfg: Record<string, string | number | boolean | undefined | { dia: number; asunto: string }[]>;
};
export type Flujo = { pasos: Paso[]; repite?: { cada: "no" | "semana" | "dos_semanas" | "mes"; dia?: number; hora?: string } };

export const TIPOS: Record<TipoPaso, { t: string; ico: string; color: string; sub: string; grupo: "Atraer" | "Captar" | "Calentar" | "Vender" | "Lógica" }> = {
  anuncios: { t: "Anuncios", ico: "📣", color: "var(--i0)", sub: "Meta, TikTok, Google…", grupo: "Atraer" },
  organico: { t: "Contenido orgánico", ico: "📱", color: "var(--i4)", sub: "Instagram, YouTube, TikTok…", grupo: "Atraer" },
  landing: { t: "Landing de registro", ico: "📝", color: "var(--i1)", sub: "Página donde se apuntan", grupo: "Captar" },
  formulario: { t: "Formulario", ico: "🧾", color: "var(--i7)", sub: "Formulario o quiz de la app", grupo: "Captar" },
  gracias: { t: "Página de gracias", ico: "🎉", color: "var(--i5)", sub: "Después de registrarse", grupo: "Captar" },
  whatsapp: { t: "Comunidad de WhatsApp", ico: "💬", color: "var(--i2)", sub: "Grupo con mensajes programados", grupo: "Calentar" },
  email: { t: "Secuencia de emails", ico: "✉️", color: "var(--i6)", sub: "Emails en días concretos", grupo: "Calentar" },
  directo: { t: "Clase en directo", ico: "🎥", color: "var(--i3)", sub: "YouTube, Zoom, Meet…", grupo: "Calentar" },
  vsl: { t: "Vídeo de ventas", ico: "▶️", color: "var(--i9)", sub: "VSL o vídeo grabado", grupo: "Calentar" },
  llamada: { t: "Llamadas de venta", ico: "📞", color: "var(--i8)", sub: "Calendario de la app", grupo: "Vender" },
  venta: { t: "Venta", ico: "💶", color: "var(--g)", sub: "Pago o contrato", grupo: "Vender" },
  espera: { t: "Esperar", ico: "⏳", color: "var(--gr)", sub: "Horas o días", grupo: "Lógica" },
  condicion: { t: "Condición", ico: "🔀", color: "var(--a)", sub: "Si pasa algo → un camino; si no → otro", grupo: "Lógica" },
  otro: { t: "Otro paso", ico: "⭐", color: "var(--gr)", sub: "Lo que quieras", grupo: "Lógica" },
};

export const PLATAFORMAS: Partial<Record<TipoPaso, string[]>> = {
  anuncios: ["Meta (Facebook e Instagram)", "TikTok", "Google / YouTube"],
  organico: ["Instagram", "YouTube", "TikTok", "Facebook", "Podcast"],
  landing: ["GoHighLevel", "Formulario de la app", "Otra web"],
  whatsapp: ["Comunidades de la app", "Sendflow"],
  email: ["Gestor de envíos de la app", "GoHighLevel", "Otra herramienta"],
  directo: ["YouTube", "Zoom", "Google Meet", "StreamYard", "Instagram Live", "Facebook Live"],
  vsl: ["YouTube", "Vimeo", "Página propia"],
};

/** Lo que se puede preguntar en una condición. */
export const CONDICIONES = [
  { k: "fecha", t: "Fecha en que se registra" },
  { k: "asiste", t: "Si asiste a la clase" },
  { k: "grupo", t: "Si entra al grupo de WhatsApp" },
  { k: "agenda", t: "Si agenda una llamada" },
  { k: "cualifica", t: "Si cualifica en el formulario" },
  { k: "compra", t: "Si compra" },
  { k: "otro", t: "Otra cosa" },
];

export const DIAS = ["L", "M", "X", "J", "V", "S", "D"];

const nuevoId = () => Math.random().toString(36).slice(2, 9);
export const crearPaso = (tipo: TipoPaso, extra: Partial<Paso> = {}): Paso => {
  const p: Paso = { id: nuevoId(), tipo, t: TIPOS[tipo].t, sal: [], cfg: {}, ...extra };
  if (tipo === "directo" && p.cfg.clases == null) p.cfg = { clases: 1, plataforma: "YouTube", ...p.cfg };
  if (tipo === "anuncios" && !p.cfg.plataforma) p.cfg = { plataforma: "Meta (Facebook e Instagram)", ...p.cfg };
  if (tipo === "condicion" && !p.cfg.pregunta) p.cfg = { pregunta: "asiste", ...p.cfg };
  return p;
};

/** Mapa del embudo de webinar tal y como lo describió Carlos. */
export function flujoWebinar(clases = 4): Flujo {
  const ads = crearPaso("anuncios", { t: "Anuncios", cfg: { plataforma: "Meta (Facebook e Instagram)", filtro: "WEBINAR" } });
  const land = crearPaso("landing", { t: "Landing de registro", cfg: { plataforma: "GoHighLevel" } });
  const gr = crearPaso("gracias", { t: "Página de gracias" });
  const wa = crearPaso("whatsapp", { t: "Comunidad de WhatsApp", cfg: { plataforma: "Comunidades de la app" } });
  const em = crearPaso("email", { t: "Secuencia de emails", cfg: { plataforma: "Gestor de envíos de la app" } });
  const cl = crearPaso("directo", { t: clases > 1 ? `${clases} clases en directo` : "Clase en directo", cuando: { modo: "dias_clases" }, cfg: { clases, plataforma: "YouTube" } });
  const ll = crearPaso("llamada", { t: "Llamadas de venta", cuando: { modo: "despues_clave", n: 1, unidad: "dias" } });
  const vt = crearPaso("venta", { t: "Venta" });
  ads.sal = [{ a: land.id }]; land.sal = [{ a: gr.id }];
  gr.sal = [{ a: wa.id }, { a: em.id }];
  wa.sal = [{ a: cl.id, t: "En los días de las clases" }]; em.sal = [{ a: cl.id }];
  cl.sal = [{ a: ll.id, t: "En los días siguientes" }]; ll.sal = [{ a: vt.id }];
  return { pasos: [ads, land, gr, wa, em, cl, ll, vt], repite: { cada: "semana" } };
}

/** Para un embudo que aún no tiene mapa: uno a partir de sus pasos encendidos. */
export function desdeBloques(b: Bloques): Flujo {
  if (b.meta && b.landing && b.whatsapp && b.clases && b.llamada) {
    // El de webinar, sin la secuencia de emails (no estaba entre sus pasos).
    const f = flujoWebinar(b.clases);
    const em = f.pasos.find((p) => p.tipo === "email")!;
    f.pasos = f.pasos.filter((p) => p !== em).map((p) => ({ ...p, sal: p.sal.filter((x) => x.a !== em.id) }));
    if (!b.dinero) f.pasos = f.pasos.filter((p) => p.tipo !== "venta").map((p) => ({ ...p, sal: p.sal.filter((x) => f.pasos.some((q) => q.id === x.a && q.tipo !== "venta")) }));
    delete f.repite;
    return f;
  }
  const ps: Paso[] = [];
  const ultimos = () => ps.filter((p) => !p.sal.length);
  const poner = (p: Paso) => { for (const u of ultimos()) u.sal.push({ a: p.id }); ps.push(p); };
  if (b.meta) poner(crearPaso("anuncios"));
  if (b.landing) { poner(crearPaso("landing")); poner(crearPaso("gracias")); }
  if (b.whatsapp) poner(crearPaso("whatsapp"));
  if (b.clases) poner(crearPaso("directo", { t: b.clases > 1 ? `${b.clases} clases en directo` : "Clase en directo", cfg: { clases: b.clases, plataforma: "YouTube" } }));
  if (b.llamada) poner(crearPaso("llamada"));
  if (b.dinero) poner(crearPaso("venta"));
  return { pasos: ps };
}

/** Bloques (y métricas) que salen del mapa. */
export function aBloques(f: Flujo): Bloques {
  const hay = (t: TipoPaso) => f.pasos.some((p) => p.tipo === t);
  const clases = f.pasos.filter((p) => p.tipo === "directo").reduce((s, p) => s + Math.max(1, Number(p.cfg.clases) || 1), 0);
  return {
    meta: f.pasos.some((p) => p.tipo === "anuncios" && String(p.cfg.plataforma ?? "Meta").startsWith("Meta")),
    landing: hay("landing") || hay("formulario"),
    whatsapp: hay("whatsapp"),
    clases: Math.min(8, clases),
    llamada: hay("llamada"),
    dinero: hay("venta") || hay("llamada"),
  };
}

/** Columnas del dibujo: cada paso va una columna a la derecha de su paso anterior más lejano. */
export function colocar(f: Flujo): { col: Map<string, number>; fila: Map<string, number>; cols: number; filas: number } {
  const ids = new Set(f.pasos.map((p) => p.id));
  const entra = new Map<string, string[]>();
  for (const p of f.pasos) for (const s of p.sal) if (ids.has(s.a)) entra.set(s.a, [...(entra.get(s.a) ?? []), p.id]);
  const col = new Map<string, number>();
  const visitando = new Set<string>();
  const calc = (id: string): number => {
    if (col.has(id)) return col.get(id)!;
    if (visitando.has(id)) return 0; // vuelta atrás (bucle): no empuja
    visitando.add(id);
    const ant = entra.get(id) ?? [];
    const c = ant.length ? Math.max(...ant.map((a) => calc(a) + 1)) : 0;
    visitando.delete(id);
    col.set(id, c);
    return c;
  };
  f.pasos.forEach((p) => calc(p.id));
  const fila = new Map<string, number>();
  const porCol = new Map<number, string[]>();
  // Orden dentro de la columna: el de sus pasos anteriores, para que las flechas no se crucen.
  const orden = [...f.pasos].sort((a, b) => col.get(a.id)! - col.get(b.id)!);
  for (const p of orden) {
    const c = col.get(p.id)!;
    const l = porCol.get(c) ?? [];
    l.push(p.id); porCol.set(c, l);
  }
  for (const [c, l] of porCol) {
    const peso = (id: string) => { const a = (entra.get(id) ?? []).map((x) => fila.get(x) ?? 0); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0; };
    if (c > 0) l.sort((a, b) => peso(a) - peso(b));
    l.forEach((id, i) => fila.set(id, i));
  }
  const filas = Math.max(1, ...[...porCol.values()].map((l) => l.length));
  // Centra verticalmente las columnas con menos pasos.
  for (const [, l] of porCol) { const off = (filas - l.length) / 2; l.forEach((id, i) => fila.set(id, i + off)); }
  return { col, fila, cols: Math.max(1, ...[...col.values()].map((x) => x + 1)), filas };
}

/** Nombre corto de cada cifra en la tarjeta del mapa. */
export const CORTO: Record<string, string> = {
  inversion: "Inversión", cpm: "CPM", ctr: "CTR", visitas_landing: "Visitas", leads: "Registros", optin: "% registro", cpl: "Coste/registro",
  clics_wa: "Clic al grupo", entradas_wa: "Entran al grupo", pct_grupo: "% de registros", salidas_venta: "Salen antes de la venta",
  en_venta: "Ven la oferta", agendas: "Agendas", llamadas: "Llamadas hechas", cierres: "Cierres", coste_agenda: "Coste/agenda",
  contratado: "Contratado", cobrado: "Cobrado", cac: "CAC", roas: "ROAS",
};

/** Métricas que se ven en la tarjeta de cada paso (de la edición elegida). n = nº de clase en la que empieza este paso. */
export function metricasPaso(p: Paso, ms: Metrica[], primeraClase = 1): string[] {
  const hay = new Set(ms.filter((m) => !m.oculta || m.k === "impresiones").map((m) => m.k));
  const de = (ks: string[]) => ks.filter((k) => hay.has(k));
  switch (p.tipo) {
    case "anuncios": return de(["inversion", "cpm", "ctr"]);
    case "landing": case "formulario": return de(["visitas_landing", "leads", "optin", "cpl"]);
    case "gracias": return de(["clics_wa"]);
    case "whatsapp": return de(["entradas_wa", "pct_grupo", "salidas_venta"]);
    case "directo": {
      const n = Math.max(1, Number(p.cfg.clases) || 1);
      // Con muchas clases: la primera, la última (la de venta) y cuántos ven la oferta.
      const cs = Array.from({ length: n }, (_, i) => `asis_c${primeraClase + i}`);
      return de(n > 2 ? [cs[0], cs[n - 1], "en_venta", ...cs.slice(1, -1)] : [...cs, "en_venta"]);
    }
    case "llamada": return de(["agendas", "llamadas", "cierres", "coste_agenda"]);
    case "venta": return de(["contratado", "cobrado", "cac", "roas"]);
    default: return [];
  }
}

/** Frase corta de cuándo pasa el paso. */
export function textoCuando(c?: Cuando, fechaClave = "la fecha clave"): string {
  if (!c || c.modo === "seguido") return "";
  const u = c.unidad === "horas" ? (c.n === 1 ? "hora" : "horas") : (c.n === 1 ? "día" : "días");
  const h = c.hora ? ` a las ${c.hora}` : "";
  if (c.modo === "dias_clases") return `En los días de las clases${h}`;
  if (c.modo === "antes_clave") return `${c.n ?? 1} ${u} antes de ${fechaClave.toLowerCase()}${h}`;
  if (c.modo === "despues_clave") return `${c.n ?? 1} ${u} después de ${fechaClave.toLowerCase()}${h}`;
  return `${c.n ?? 1} ${u} después del paso anterior${h}`;
}
export function textoRepite(r?: Repite): string {
  if (!r || r.cada === "no") return "";
  const dias = r.dias?.length ? " (" + r.dias.map((d) => DIAS[d]).join(", ") + ")" : "";
  const veces = r.veces ? ` · ${r.veces} veces` : "";
  return `🔁 Cada ${r.cada === "dia" ? "día" : r.cada === "semana" ? "semana" : "mes"}${dias}${r.hora ? " a las " + r.hora : ""}${veces}`;
}
