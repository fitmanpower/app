// Lo que propone la IA, puesto en el formato de la app: ids que faltan, nombres en vez de ids y nada que no exista. Lo que ya estaba se casa por su id, para que cambiar un texto no pierda un vídeo o una foto.
import { COLORES_AVISO, CUANDO, EMPIEZA, esHttps, GRUPO_BASE, MEDIAS, nid, ROLES, TIPOS_ACCION, TIPOS_BLOQUE, TIPOS_PASO, type Accion, type AccionGrupo, type Bloque, type Cond, type Contenido, type Cuando, type FotoGrupo, type Imagen, type Marca, type Media, type Pantalla, type Paso, type Pieza, type Regla } from "./onboarding.ts";

type O = Record<string, unknown>;
type Cosa = { id: string; nombre: string };
export type Catalogo = { formularios: Cosa[]; agendas: Cosa[]; guias: Cosa[]; programas: Cosa[]; menus: Cosa[]; equipo: Cosa[]; dibujos: string[]; numeros: string[] };

const obj = (x: unknown): O => (x && typeof x === "object" && !Array.isArray(x) ? (x as O) : {});
const lista = (x: unknown, max: number): O[] => (Array.isArray(x) ? x.slice(0, max).map(obj) : []);
const txt = (x: unknown, max = 4000) => (typeof x === "string" || typeof x === "number" ? String(x).slice(0, max) : undefined);
const num = (x: unknown, min: number, max: number, si: number) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : si; };
const uno = <T extends string>(x: unknown, de: readonly { k: T }[], que: string): T => { const k = de.find((y) => y.k === x)?.k; if (!k) throw new Error(`No existe ${que} «${String(x)}». Valen: ${de.map((y) => y.k).join(", ")}.`); return k; };
const llano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
/** Por id o, si la IA pone el nombre, por el nombre. Si no está, se queda por elegir. */
const elegir = (x: unknown, de: Cosa[]): string | null => (typeof x !== "string" || !x ? null : (de.find((y) => y.id === x) ?? de.find((y) => llano(y.nombre) === llano(x)))?.id ?? null);
/** Un id válido y sin repetir. */
const ids = () => { const ya = new Set<string>(); return (x: unknown) => { let id = typeof x === "string" && /^[\w-]{1,40}$/.test(x) ? x : nid(); if (ya.has(id)) id = nid(); ya.add(id); return id; }; };
const deAntes = <T extends { id: string; tipo?: string }>(x: O, antes: T[]) => antes.find((y) => y.id === x.id && (x.tipo === undefined || y.tipo === x.tipo));

/** Un dibujo de la app, una foto o lo que hay que dibujar (pide). Pedir lo mismo que ya está dibujado no lo repite. */
function imagen(x: O, antes: Imagen | null | undefined, dibujos: string[]): Imagen {
  if (typeof x.dibujo === "string" && dibujos.includes(x.dibujo)) return { dibujo: x.dibujo };
  if (esHttps(x.url as string)) return { url: x.url as string, ...(txt(x.pide) ? { pide: txt(x.pide, 600) } : {}) };
  const pide = txt(x.pide, 600)?.trim();
  if (pide) return antes?.url && antes.pide === pide ? { url: antes.url, pide } : { url: null, pide };
  return x.dibujo === null || x.url === null ? {} : { ...(antes?.url ? { url: antes.url } : {}), ...(antes?.dibujo ? { dibujo: antes.dibujo } : {}), ...(antes?.pide ? { pide: antes.pide } : {}) };
}
export function pantallasDeIA(x: unknown, antes: Pantalla[], dibujos: string[]): Pantalla[] {
  const deP = ids(), deB = ids(), bloques = antes.flatMap((p) => p.bloques);
  const r = lista(x, 30).map((p): Pantalla => ({ id: deP(p.id), titulo: txt(p.titulo, 200) ?? antes.find((y) => y.id === p.id)?.titulo ?? "", bloques: lista(p.bloques, 12).map((b): Bloque => {
    const v = deAntes(b, bloques), tipo = uno(b.tipo ?? v?.tipo, TIPOS_BLOQUE, "el bloque"), id = deB(b.id);
    if (tipo === "texto") return { id, tipo, t: txt(b.t) ?? (v?.tipo === tipo ? v.t : "") };
    if (tipo === "video") return { id, tipo, url: esHttps(b.url as string) ? (b.url as string) : v?.tipo === tipo ? v.url : "" };
    if (tipo === "lista") return { id, tipo, estilo: b.estilo === "bien" || b.estilo === "mal" || b.estilo === "numeros" ? b.estilo : v?.tipo === tipo ? v.estilo : "numeros", items: Array.isArray(b.items) ? b.items.slice(0, 15).map((i) => txt(i, 400) ?? "").filter(Boolean) : v?.tipo === tipo ? v.items : [] };
    if (tipo === "aviso") { const a = v?.tipo === tipo ? v : null; return { id, tipo, emoji: txt(b.emoji, 8) ?? a?.emoji ?? "💡", t: txt(b.t, 1000) ?? a?.t ?? "", color: COLORES_AVISO.find((c) => c.k === b.color)?.k ?? a?.color ?? "amarillo" }; }
    if (tipo === "comparar") { const a = v?.tipo === tipo ? v : null, deI = ids(); if (!Array.isArray(b.items) && a) return a; return { id, tipo, items: lista(b.items, 8).map((i) => { const w = a?.items.find((y) => y.id === i.id); return { id: deI(i.id), vale: i.vale === "bien" || i.vale === "mal" || i.vale === "" ? i.vale : w?.vale ?? "", t: txt(i.t, 200) ?? w?.t ?? "", ...imagen(i, w, dibujos) }; }) }; }
    const a = v?.tipo === "imagen" ? v : null;
    return { id, tipo: "imagen", movil: typeof b.movil === "boolean" ? b.movil : a?.movil, marcas: Array.isArray(b.marcas) ? lista(b.marcas, 12).map((m): Marca => ({ x: num(m.x, 0, 100, 50), y: num(m.y, 0, 100, 50), t: txt(m.t, 300) ?? "" })) : a?.marcas ?? [], ...imagen(b, a, dibujos) };
  }) }));
  if (!r.length) throw new Error("La explicación necesita al menos una pantalla."); return r;
}
/** Imágenes que faltan por dibujar, con el id de su bloque o de su foto. */
export const porDibujar = (ps: Pantalla[]) => ps.flatMap((p) => p.bloques.flatMap((b): ({ id: string } & Imagen)[] => (b.tipo === "imagen" ? [b] : b.tipo === "comparar" ? b.items : []))).filter((i) => i.pide && !i.url && !i.dibujo).map((i) => ({ id: i.id, pide: i.pide! }));
export const ponerDibujo = (ps: Pantalla[], id: string, url: string): Pantalla[] => ps.map((p) => ({ ...p, bloques: p.bloques.map((b) => (b.tipo === "imagen" && b.id === id ? { ...b, url, dibujo: null } : b.tipo === "comparar" ? { ...b, items: b.items.map((i) => (i.id === id ? { ...i, url, dibujo: null } : i)) } : b)) }));

function pasosDeIA(x: unknown, antes: Paso[], c: Catalogo): Paso[] {
  const de = ids();
  return lista(x, 40).map((p) => {
    const v = deAntes(p, antes), tipo = uno(p.tipo ?? v?.tipo, TIPOS_PASO, "el paso"), r: Paso = { ...v, id: de(p.id), tipo, titulo: txt(p.titulo, 200) ?? v?.titulo ?? TIPOS_PASO.find((t) => t.k === tipo)!.titulo };
    for (const k of ["texto", "boton"] as const) if (txt(p[k]) !== undefined) r[k] = txt(p[k]);
    for (const k of ["opcional", "oculto", "entero"] as const) if (typeof p[k] === "boolean") r[k] = p[k];
    if (esHttps(p.url as string)) r.url = p.url as string;
    if (tipo === "formulario" && p.formulario !== undefined) r.formulario = elegir(p.formulario, c.formularios);
    if (["guia", "archivos", "ejercicios"].includes(tipo) && p.guia !== undefined) r.guia = elegir(p.guia, c.guias);
    if (tipo === "cita" && p.agenda !== undefined) r.agenda = elegir(p.agenda, c.agendas);
    if (tipo === "intermedio" && p.imagen !== undefined) r.imagen = p.imagen ? imagen(obj(p.imagen), v?.imagen, c.dibujos) : null;
    if ((tipo === "archivos" || tipo === "ejercicios") && Array.isArray(p.piezas)) { const dk = ids(); r.piezas = lista(p.piezas, 30).map((k): Pieza => {
      const w = v?.piezas?.find((y) => y.id === k.id), z: Pieza = { ...w, id: dk(k.id), t: txt(k.t, 120) ?? w?.t ?? "" };
      if (k.pose === null || k.pose === "frente" || k.pose === "perfil" || k.pose === "espalda") z.pose = k.pose;
      if (typeof k.opcional === "boolean") z.opcional = k.opcional; if (typeof k.video === "boolean") z.video = k.video; if (tipo === "ejercicios") z.video = true;
      if (esHttps(k.url as string)) z.url = k.url as string; if (txt(k.texto) !== undefined) z.texto = txt(k.texto, 1000); return z; }); }
    return r;
  });
}
const cond = (x: unknown, antes: Cond | null | undefined): Cond | null | undefined => { if (x === undefined) return antes; const s = obj(x); return x && s.paso && s.pregunta && s.valor ? { paso: String(s.paso), pregunta: String(s.pregunta), valor: String(s.valor) } : null; };
function foto(x: unknown, antes: AccionGrupo["foto"], logo: string): AccionGrupo["foto"] {
  if (x === undefined) return antes; const f = obj(x), u = obj(f.una), color = typeof u.fondo === "string" && /^#[0-9a-f]{6}$/i.test(u.fondo) ? u.fondo : undefined, modo = f.modo === "una" || f.modo === "coach" ? f.modo : "no";
  const una: FotoGrupo | undefined = u.logo ? { logo: antes?.una?.logo ?? logo, fondo: color ?? "#ffffff" } : txt(u.emoji, 8) ? { emoji: txt(u.emoji, 8), fondo: color ?? "#f9b900" } : antes?.una; return { modo, una, coach: antes?.coach };
}
function accionDeIA(a: O, v: Accion | undefined, id: string, c: Catalogo, logo: string): Accion {
  const tipo = uno(a.tipo ?? v?.tipo, TIPOS_ACCION, "la acción"), si = cond(a.si, v?.si), base = { id, ...(si ? { si } : {}) }, desde = (x: unknown, y: string) => (typeof x === "string" && (["", "empresa", "coach", "closer"].includes(x) || c.numeros.includes(x)) ? x : y);
  if (tipo === "grupo") {
    const g = { ...GRUPO_BASE, ...(v?.tipo === "grupo" ? v : {}) }, dk = ids();
    const fijos = Array.isArray(a.fijos) ? lista(a.fijos, 10).map((f) => { const w = g.fijos.find((y) => y.id === f.id); return { ...w, id: dk(f.id), t: txt(f.t, 80) ?? w?.t ?? "", equipo: f.equipo === undefined ? w?.equipo ?? null : elegir(f.equipo, c.equipo) }; }) : g.fijos;
    const miembros = Array.isArray(a.miembros) ? ROLES.map((r) => r.k).filter((k) => (a.miembros as unknown[]).includes(k)) : g.miembros, valen = new Set<string>([...miembros, ...fijos.map((f) => f.id)]);
    return { ...g, ...base, tipo, nombre: txt(a.nombre, 100) ?? g.nombre, descripcion: txt(a.descripcion, 500) ?? g.descripcion, desde: desde(a.desde, g.desde) || "empresa", aprovechar: typeof a.aprovechar === "boolean" ? a.aprovechar : g.aprovechar, miembros, fijos, admins: (Array.isArray(a.admins) ? a.admins.map(String) : g.admins).filter((k) => valen.has(k)), foto: foto(a.foto, g.foto, logo), invitacion: txt(a.invitacion, 1000) ?? g.invitacion };
  }
  if (tipo === "mensaje" || tipo === "email") {
    const w = v?.tipo === tipo ? v : null, quien = ["cliente", "coach", "closer", "equipo", "otro", ...(tipo === "mensaje" ? ["grupo"] : [])], a_ = quien.includes(String(a.a)) ? String(a.a) : w?.a ?? (tipo === "email" ? "coach" : "cliente"), dentro = a_ !== "cliente" && a_ !== "grupo";
    const comun = { ...base, texto: txt(a.texto) ?? w?.texto ?? "", equipo: a.equipo === undefined ? w?.equipo : elegir(a.equipo, c.equipo), respuestas: dentro && (typeof a.respuestas === "boolean" ? a.respuestas : !!w?.respuestas) };
    if (tipo === "email") return { ...comun, tipo, a: a_ as "coach", asunto: txt(a.asunto, 200) ?? (w?.tipo === "email" ? w.asunto : ""), email: w?.tipo === "email" ? w.email : undefined };
    const m = w?.tipo === "mensaje" ? w : null, md = obj(a.media), k = MEDIAS.find((y) => y.k === md.tipo)?.k; let media: Media | null | undefined = m?.media;
    if (a.media === null) media = null; else if (k) media = m?.media?.tipo === k && !esHttps(md.url as string) ? m.media : { tipo: k, url: esHttps(md.url as string) ? (md.url as string) : "" };
    const i = obj(a.ia), ia = dentro || a.ia === null || a.ia === false ? null : a.ia ? { di: txt(i.di, 1000) ?? m?.ia?.di ?? "", parar: typeof i.parar === "boolean" ? i.parar : m?.ia?.parar ?? true } : m?.ia;
    return { ...comun, tipo, a: a_ as "cliente", desde: desde(a.desde, m?.desde ?? ""), tel: m?.tel, media, ...(ia ? { ia } : {}) };
  }
  if (tipo === "esperar") { const w = v?.tipo === tipo ? v : null; return { ...base, tipo, n: num(a.n, 1, 365, w?.n ?? 1), u: a.u === "minutos" || a.u === "horas" || a.u === "dias" ? a.u : w?.u ?? "dias" }; }
  if (tipo === "menu") { const w = v?.tipo === tipo ? v : null; return { ...base, tipo, plantilla: a.plantilla === undefined ? w?.plantilla ?? null : elegir(a.plantilla, c.menus), publicar: typeof a.publicar === "boolean" ? a.publicar : !!w?.publicar }; }
  if (tipo === "programa") { const w = v?.tipo === tipo ? v : null; return { ...base, tipo, programa: a.programa === undefined ? w?.programa ?? null : elegir(a.programa, c.programas), empieza: EMPIEZA.find((e) => e.k === a.empieza)?.k ?? w?.empieza ?? "inicio" }; }
  if (tipo === "seguimiento") return { ...base, tipo, cada: a.cada === 5 || a.cada === 6 || a.cada === 4 ? a.cada : v?.tipo === tipo ? v.cada : 4 };
  if (tipo === "etiqueta") return { ...base, tipo, valor: txt(a.valor, 60) ?? (v?.tipo === tipo ? v.valor : "") };
  // La dirección a la que salen los datos del cliente la pone una persona, nunca la IA.
  return { ...base, tipo: "webhook", url: v?.tipo === "webhook" ? v.url : "" };
}
function flujoDeIA(x: unknown, antes: Regla[], c: Catalogo, logo: string): Regla[] {
  const dr = ids(), da = ids(), acciones = antes.flatMap((r) => r.haz);
  return lista(x, 30).map((r) => {
    const v = antes.find((y) => y.id === r.id), q = obj(r.cuando), w = v?.cuando.t === q.t || q.t === undefined ? v?.cuando : undefined, t = uno(q.t ?? v?.cuando.t, CUANDO, "el momento");
    const cuando: Cuando = t === "paso" ? { t, paso: txt(q.paso, 40) ?? (w?.t === t ? w.paso : "") } : t === "parado" ? { t, dias: num(q.dias, 1, 60, w?.t === t ? w.dias : 2), veces: num(q.veces, 1, 10, w?.t === t ? w.veces : 2) } : { t };
    return { id: dr(r.id), cuando, haz: Array.isArray(r.haz) ? lista(r.haz, 30).map((a) => accionDeIA(a, deAntes(a, acciones), da(a.id), c, logo)) : v?.haz ?? [] };
  });
}
/** Aplica lo que manda la IA sobre lo que hay: solo las partes que manda. */
export function contenidoDeIA(a: O, antes: Contenido, c: Catalogo, logo = ""): Contenido {
  const par = (x: unknown, v: { titulo: string; texto: string }) => { const y = obj(x); return { titulo: txt(y.titulo, 200) ?? v.titulo, texto: txt(y.texto) ?? v.texto }; };
  return { ...antes, bienvenida: par(a.bienvenida, antes.bienvenida), fin: par(a.fin, antes.fin), orden: typeof a.orden === "boolean" ? a.orden : antes.orden, pasos: Array.isArray(a.pasos) ? pasosDeIA(a.pasos, antes.pasos, c) : antes.pasos, flujo: Array.isArray(a.flujo) ? flujoDeIA(a.flujo, antes.flujo, c, logo) : antes.flujo };
}
