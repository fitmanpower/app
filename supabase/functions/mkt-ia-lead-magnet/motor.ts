// Motor de los lead magnets: qué guarda «config», cómo se elige el resultado de cada persona y las reglas de copy.
// Funciones puras, sin React ni base de datos. La función mkt-ia-lead-magnet lleva una copia: tras cambiarlo, npm run copiar-lead-magnets.

export type TipoLM = "hibrido_2_pasos" | "quiz_diagnostico" | "guia_interactiva" | "calculadora" | "pdf_directo" | "medida";
export const TIPOS: { k: TipoLM; t: string; ico: string; d: string }[] = [
  { k: "hibrido_2_pasos", t: "2 preguntas y resultado", ico: "⚡", d: "Dos toques y sale un plan personalizado, con PDF y WhatsApp." },
  { k: "quiz_diagnostico", t: "Test con diagnóstico", ico: "🧭", d: "Varias preguntas: cada respuesta suma a un perfil y sale el que más se repite." },
  { k: "guia_interactiva", t: "Guía por pasos", ico: "📖", d: "Los bloques se leen de uno en uno, sin preguntas." },
  { k: "calculadora", t: "Calculadora", ico: "🧮", d: "Pide números y los usa en fórmulas dentro del resultado." },
  { k: "pdf_directo", t: "PDF directo", ico: "📄", d: "La promesa y un botón para descargar un PDF ya hecho." },
  { k: "medida", t: "Página a medida", ico: "✨", d: "La hace el agente de IA hablando contigo, o traes un artefacto. Se mide igual." },
];

/** «texto» es cómo se escribe la opción dentro de una frase: «mi plan con {{dulce}}». «perfil», a qué perfil suma (test). */
export type Opcion = { id: string; t: string; ico?: string; texto?: string; libre?: boolean; perfil?: string };
export type Pregunta = { id: string; titulo: string; ayuda?: string; tipo?: "opciones" | "numero"; unidad?: string; min?: number; max?: number; opciones: Opcion[] };
export type Punto = { t: string; d: string };
export type Contenido = { titulo?: string; texto?: string; puntos?: Punto[] };
/** Un trozo del resultado. «segun» = la pregunta (o «_perfil») que elige la variante; lo que la variante no trae sale del bloque. */
export type Bloque = Contenido & { id: string; estilo?: "normal" | "destacado" | "conciencia"; segun?: string; variantes?: Record<string, Contenido> };
export type Calculo = { id: string; f: string };
export type Config = {
  boton_empezar?: string;
  preguntas: Pregunta[];
  resultado: { titulo: string; intro?: string; bloques: Bloque[] };
  calculos?: Calculo[];
  casos: { titulo: string; max: number; auto?: boolean };
  whatsapp: { numero: string; mensaje: string; boton: string; texto?: string };
  pdf: { activo: boolean; boton: string; titulo?: string; url?: string };
  /** Bloques de la biblioteca (mkt_recursos_lm) que se añaden al final del resultado. */
  recurso_ids?: string[];
};
export type Entrega = { proveedor: "zerochats" | "ia_interna"; palabra_clave: string; mensaje_envio: string; instrucciones_ia: string; auto_publicar: boolean };
export type Caso = { id?: string; nombre: string; edad?: number | null; kilos_perdidos?: number | null; cita?: string; tema?: string; foto_url?: string };
export type RecursoPublico = { id: string; categoria: string; titulo: string; texto: string };
/** Lo que ve la página pública (rpc mkt_lm_publico): nunca lleva la configuración de envío. */
export type LMPublico = { slug: string; cta: string; nombre: string; tipo: TipoLM; promesa: string; config: Config; casos: Caso[]; recursos: RecursoPublico[]; /** Solo en las páginas a medida. */ html?: string };

/** Respuestas de una persona: id de la opción (o el número) y, si es libre, lo que ha escrito en «<pregunta>_texto». */
export type Respuestas = Record<string, string>;

export const WHATSAPP = "34679424382";
export const TEL = /^\d{8,15}$/;
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const slugDe = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
export const claveDe = (t: string, usadas: string[], base = "opcion") => {
  const b = slugDe(t).replace(/-/g, "_").slice(0, 24).replace(/_+$/, "") || base;
  let k = b, i = 2;
  while (usadas.includes(k)) k = `${b}_${i++}`;
  return k;
};

export const entregaVacia = (cta = ""): Entrega => ({ proveedor: "zerochats", palabra_clave: cta, mensaje_envio: "", instrucciones_ia: "", auto_publicar: false });
/** Tipos sin preguntas ni resultado de los de la app. */
const sinPartes = (t: TipoLM) => t === "pdf_directo" || t === "medida";
export function configVacia(tipo: TipoLM): Config {
  const op = (t: string, i: number): Opcion => ({ id: `opcion_${i}`, t, texto: t.toLowerCase() });
  const pregunta = (n: number): Pregunta => tipo === "calculadora"
    ? { id: `dato_${n}`, titulo: `Dato ${n}`, tipo: "numero", opciones: [] }
    : { id: `pregunta_${n}`, titulo: `Pregunta ${n}`, opciones: [op("Opción 1", 1), op("Opción 2", 2)] };
  return {
    preguntas: tipo === "guia_interactiva" || sinPartes(tipo) ? [] : [pregunta(1), pregunta(2)],
    resultado: { titulo: sinPartes(tipo) ? "" : "Tu resultado", bloques: sinPartes(tipo) ? [] : [{ id: "bloque", titulo: "Primer bloque", texto: "" }] },
    casos: { titulo: "Personas que ya lo han hecho", max: 2, auto: false },
    whatsapp: { numero: WHATSAPP, mensaje: "Carlos, he visto tu guía y quiero saber más", boton: "Hablar con Carlos por WhatsApp" },
    pdf: { activo: true, boton: "Descargar mi plan en PDF" },
  };
}

type O = Record<string, unknown>;
const obj = (x: unknown): O => (x && typeof x === "object" && !Array.isArray(x) ? (x as O) : {});
const txt = (x: unknown, max = 2000) => (typeof x === "string" ? x.slice(0, max) : typeof x === "number" ? String(x) : "");
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const contenido = (x: unknown): Contenido => {
  const c = obj(x), out: Contenido = {};
  if (txt(c.titulo)) out.titulo = txt(c.titulo, 200);
  if (txt(c.texto)) out.texto = txt(c.texto, 4000);
  const ps = arr(c.puntos).map((p) => ({ t: txt(obj(p).t, 120), d: txt(obj(p).d, 1000) })).filter((p) => p.t || p.d);
  if (ps.length) out.puntos = ps;
  return out;
};
/** Deja «config» completa y sin nada raro, venga de la base de datos, del editor o de la IA. */
export function normalizar(x: unknown, tipo: TipoLM): Config {
  const c = obj(x), base = configVacia(tipo), r = obj(c.resultado), w = obj(c.whatsapp), p = obj(c.pdf), k = obj(c.casos);
  if (!Object.keys(c).length) return base;
  const num = (v: unknown) => (v == null || v === "" || !isFinite(Number(v)) ? undefined : Number(v));
  return {
    ...(txt(c.boton_empezar) ? { boton_empezar: txt(c.boton_empezar, 60) } : {}),
    preguntas: arr(c.preguntas).slice(0, 15).map(obj).filter((q) => txt(q.id) && txt(q.titulo)).map((q) => ({
      id: txt(q.id, 40), titulo: txt(q.titulo, 200), ...(txt(q.ayuda) ? { ayuda: txt(q.ayuda, 300) } : {}),
      ...(q.tipo === "numero" ? { tipo: "numero" as const, unidad: txt(q.unidad, 20), min: num(q.min), max: num(q.max) } : {}),
      opciones: arr(q.opciones).slice(0, 12).map(obj).filter((o) => txt(o.id) && txt(o.t)).map((o) => ({
        id: txt(o.id, 40), t: txt(o.t, 160), ...(txt(o.ico) ? { ico: txt(o.ico, 8) } : {}), ...(txt(o.texto) ? { texto: txt(o.texto, 120) } : {}),
        ...(o.libre === true ? { libre: true } : {}), ...(txt(o.perfil) ? { perfil: txt(o.perfil, 40) } : {}),
      })),
    })),
    resultado: {
      titulo: txt(r.titulo, 200), ...(txt(r.intro) ? { intro: txt(r.intro, 1000) } : {}),
      bloques: arr(r.bloques).slice(0, 20).map(obj).map((b, i) => ({
        ...contenido(b), id: txt(b.id, 40) || `bloque_${i + 1}`,
        ...(b.estilo === "destacado" || b.estilo === "conciencia" ? { estilo: b.estilo as Bloque["estilo"] } : {}),
        ...(txt(b.segun) ? { segun: txt(b.segun, 40), variantes: Object.fromEntries(Object.entries(obj(b.variantes)).map(([n, v]) => [n, contenido(v)])) } : {}),
      })),
    },
    ...(arr(c.calculos).length ? { calculos: arr(c.calculos).map(obj).map((q) => ({ id: txt(q.id, 40), f: txt(q.f, 200) })).filter((q) => q.id && q.f) } : {}),
    casos: { titulo: txt(k.titulo, 160) || base.casos.titulo, max: Math.min(6, Math.max(0, num(k.max) ?? 2)), auto: k.auto === true },
    whatsapp: {
      numero: TEL.test(txt(w.numero).replace(/\D/g, "")) ? txt(w.numero).replace(/\D/g, "") : WHATSAPP,
      mensaje: txt(w.mensaje, 500) || base.whatsapp.mensaje, boton: txt(w.boton, 80) || base.whatsapp.boton, ...(txt(w.texto) ? { texto: txt(w.texto, 500) } : {}),
    },
    pdf: { activo: p.activo !== false, boton: txt(p.boton, 80) || base.pdf.boton, ...(txt(p.titulo) ? { titulo: txt(p.titulo, 160) } : {}), ...(/^https:\/\//.test(txt(p.url)) ? { url: txt(p.url, 1000) } : {}) },
    ...(arr(c.recurso_ids).length ? { recurso_ids: arr(c.recurso_ids).map((i) => txt(i, 40)).filter(Boolean) } : {}),
  };
}

/** Cómo se lee una respuesta dentro de una frase. */
export function textoDe(q: Pregunta, r: Respuestas): string {
  const v = r[q.id];
  if (v == null) return "";
  if (q.tipo === "numero") return v;
  const o = q.opciones.find((x) => x.id === v);
  if (!o) return "";
  return (o.libre && r[`${q.id}_texto`]?.trim()) || o.texto || o.t;
}
export const contestada = (q: Pregunta, r: Respuestas): boolean => {
  const v = r[q.id];
  if (!v) return false;
  if (q.tipo === "numero") { const n = Number(v.replace(",", ".")); return isFinite(n) && (q.min == null || n >= q.min) && (q.max == null || n <= q.max); }
  const o = q.opciones.find((x) => x.id === v);
  return !!o && (!o.libre || !!r[`${q.id}_texto`]?.trim());
};
/** Perfil que más se repite entre las opciones elegidas (en empate, el que salió antes). */
export function perfilDe(c: Config, r: Respuestas): string {
  const n = new Map<string, number>();
  for (const q of c.preguntas) { const p = q.opciones.find((o) => o.id === r[q.id])?.perfil; if (p) n.set(p, (n.get(p) ?? 0) + 1); }
  let mejor = "", max = 0;
  for (const [k, v] of n) if (v > max) { mejor = k; max = v; }
  return mejor;
}
/** Lo que se guarda en resultado_clave: el perfil o las opciones elegidas, en orden («chocolate:culpa»). */
export const claveResultado = (c: Config, r: Respuestas): string =>
  perfilDe(c, r) || c.preguntas.filter((q) => q.tipo !== "numero").map((q) => r[q.id]).filter(Boolean).join(":");

export function variables(c: Config, r: Respuestas, extra: Record<string, string> = {}): Record<string, string> {
  return { ...Object.fromEntries(c.preguntas.map((q) => [q.id, textoDe(q, r)])), perfil: perfilDe(c, r), ...extra };
}
export const rellenar = (t: string, v: Record<string, string>) => t.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, k: string) => v[k] ?? "").replace(/ {2,}/g, " ");

export type Resuelto = { titulo: string; intro: string; bloques: { id: string; estilo: string; titulo: string; texto: string; puntos: Punto[] }[]; whatsapp: string; enlace: string };
/** El resultado de esta persona: cada bloque con su variante y las variables puestas. */
export function resolver(c: Config, r: Respuestas, extra: Record<string, string> = {}): Resuelto {
  const v = variables(c, r, extra), f = (t?: string) => rellenar(t ?? "", v);
  const bloques = c.resultado.bloques.map((b) => {
    const x: Contenido = { ...b, ...(b.segun ? b.variantes?.[b.segun === "_perfil" ? v.perfil : r[b.segun]] ?? {} : {}) };
    return { id: b.id, estilo: b.estilo ?? "normal", titulo: f(x.titulo), texto: f(x.texto), puntos: (x.puntos ?? []).map((p) => ({ t: f(p.t), d: f(p.d) })) };
  }).filter((b) => b.texto || b.puntos.length);
  const mensaje = f(c.whatsapp.mensaje).trim();
  return { titulo: f(c.resultado.titulo), intro: f(c.resultado.intro), bloques, whatsapp: mensaje, enlace: `https://wa.me/${c.whatsapp.numero}?text=${encodeURIComponent(mensaje)}` };
}

/** Frase con los datos de un caso de éxito, sin inventar los que falten. */
export const datosCaso = (c: Caso) => [c.nombre, c.edad ? `${c.edad} años` : "", c.kilos_perdidos ? `${String(c.kilos_perdidos).replace(".", ",")} kilos menos` : ""].filter(Boolean).join(" · ");

/* ---------- reglas de copy de FitManpower ---------- */
const VETADAS: [RegExp, string][] = [
  [/\bgrasas?\b/i, "«grasa»: habla de kilos"], [/\b(barrigas?|barriguita)\b/i, "«barriga»: habla de kilos"], [/\batrac(ó|o)n(es)?\b/i, "«atracón»: no se usa"],
  [/composici(ó|o)n corporal/i, "«composición corporal»: habla de kilos"], [/\bglucosa\b/i, "«glucosa»: no se usa"], [/\bjuntas\b/i, "«juntas»: escribe siempre «juntos»"],
];
/** «Dieta» solo vale en negativo («sin vivir a dieta», «no es una dieta»). */
const DIETA_OK = /\b(sin|no|ni|nunca|jamás|adiós|deja\w*|harta|harto|cansad[ao]|otra)\b[^.!?\n]{0,40}$/i;
export function revisarCopy(t: string): string[] {
  const out = VETADAS.filter(([re]) => re.test(t)).map(([, m]) => m);
  for (const m of t.matchAll(/\bdietas?\b/gi)) if (!DIETA_OK.test(t.slice(Math.max(0, m.index - 60), m.index))) { out.push("«dieta»: que no suene a algo bueno"); break; }
  return out;
}
/** Todos los textos que puede leer alguien, para revisarlos de una vez. */
export function textosDe(c: Config, promesa = "", e?: Partial<Entrega>): string[] {
  const de = (x: Contenido) => [x.titulo, x.texto, ...(x.puntos ?? []).flatMap((p) => [p.t, p.d])];
  return [promesa, c.boton_empezar, ...c.preguntas.flatMap((q) => [q.titulo, q.ayuda, ...q.opciones.flatMap((o) => [o.t, o.texto])]),
    c.resultado.titulo, c.resultado.intro, ...c.resultado.bloques.flatMap((b) => [...de(b), ...Object.values(b.variantes ?? {}).flatMap(de)]),
    c.casos.titulo, c.whatsapp.mensaje, c.whatsapp.boton, c.whatsapp.texto, c.pdf.boton, c.pdf.titulo, e?.mensaje_envio].filter((t): t is string => !!t);
}
export const avisosCopy = (c: Config, promesa = "", e?: Partial<Entrega>) => [...new Set(textosDe(c, promesa, e).flatMap(revisarCopy))];

/** Lo que falta para poder publicar. */
export function faltaPara(tipo: TipoLM, promesa: string, slug: string, c: Config, html = ""): string[] {
  const out: string[] = [];
  if (!promesa.trim()) out.push("Escribe la promesa.");
  if (!SLUG.test(slug)) out.push("Falta la dirección (solo minúsculas, números y guiones).");
  if (tipo === "medida") { if (!html.trim()) out.push("Aún no hay página: pídesela al agente o trae un artefacto."); return out; }
  if (tipo === "pdf_directo") { if (!c.pdf.url) out.push("Pon el enlace del PDF (https://…)."); return out; }
  if (tipo === "hibrido_2_pasos" && c.preguntas.length !== 2) out.push("Este tipo lleva 2 preguntas justas.");
  if ((tipo === "quiz_diagnostico" || tipo === "calculadora") && !c.preguntas.length) out.push("Añade al menos una pregunta.");
  for (const q of c.preguntas) if (q.tipo !== "numero" && q.opciones.length < 2) out.push(`«${q.titulo}» necesita al menos 2 opciones.`);
  if (!c.resultado.bloques.some((b) => b.texto || b.puntos?.length || Object.values(b.variantes ?? {}).some((v) => v.texto || v.puntos?.length))) out.push("El resultado está vacío.");
  const ids = new Set([...c.preguntas.map((q) => q.id), ...(c.calculos ?? []).map((k) => k.id), "perfil"]);
  const raras = new Set(textosDe(c).flatMap((t) => [...t.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)].map((m) => m[1])).filter((k) => !ids.has(k)));
  if (raras.size) out.push(`No existe: ${[...raras].map((k) => `{{${k}}}`).join(", ")}.`);
  return out;
}

/** Casos que mejor pegan con un tema: por sus palabras y etiquetas en común; en empate, el más reciente (el orden de llegada). */
export function afines<T extends { titulo: string; tags: string[]; contenido: { tema?: string; cita?: string } }>(casos: T[], tema: string, max = 2): T[] {
  const pal = (t: string) => new Set(slugDeLargo(t).split("-").filter((x) => x.length > 3));
  const q = pal(tema);
  return casos.map((c, i) => ({ c, i, n: [...pal([c.titulo, c.contenido.tema, c.contenido.cita, ...c.tags].filter(Boolean).join(" "))].filter((x) => q.has(x)).length }))
    .sort((a, b) => b.n - a.n || a.i - b.i).slice(0, max).map((x) => x.c);
}
const slugDeLargo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
