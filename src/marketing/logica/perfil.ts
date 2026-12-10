// Cálculos de la vista Perfil: embudo por zona, semáforo y crecimiento de cada reel anclado. Sin dependencias de la pantalla.
import type { DatosPerfil, Lead, MediaIG, Pieza } from "../tipos";

export type Semaforo = "verde" | "ambar" | "rojo" | "gris";
export type Periodo = { dias: number } | { desde: string; hasta: string } | { todo: true };
/** Inicio del histórico: antes no hay datos. */
export const INICIO_HISTORICO = "2015-01-01";
export type Rango = { a: number; b: number; pa: number; pb: number; dias: number };
export type Par<T> = { c: T; p: T };
export type Embudo = { contactos: number; conversaciones: number; propuestas: number; enlaces: number; agendas: number; ventas: number; importe: number };

const DIA = 864e5;
/** Orígenes que cuentan como conversación iniciada desde el perfil. */
export const ORIGENES_PERFIL = ["enlace", "dm", "destacadas", "anclados"];

export const nrm = (x: unknown) => String(x ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
export const ctaDeTexto = (c: string | null) => (String(c ?? "").match(/(?:[Cc]omenta|[Ee]scribe|[Pp]on)[^A-ZÁÉÍÓÚÑ]{0,40}[«"“']?([A-ZÁÉÍÓÚÑ]{3,})/) ?? [])[1] ?? "";

/** Este periodo y el anterior de la misma duración. */
export function rango(per: Periodo, hoy = new Date()): Rango {
  if ("desde" in per) {
    const a = +new Date(per.desde + "T00:00:00"), b = +new Date(per.hasta + "T00:00:00") + DIA;
    if (b > a) return { a, b, pa: a - (b - a), pb: a, dias: Math.round((b - a) / DIA) };
  }
  const fin0 = new Date(hoy); fin0.setHours(24, 0, 0, 0);
  if ("todo" in per) { const a = +new Date(INICIO_HISTORICO + "T00:00:00"); return { a, b: +fin0, pa: a, pb: a, dias: Math.round((+fin0 - a) / DIA) }; }
  const n = "dias" in per ? per.dias : 30;
  const fin = new Date(hoy); fin.setHours(24, 0, 0, 0);
  const b = +fin, a = b - n * DIA;
  return { a, b, pa: a - n * DIA, pb: a, dias: n };
}

/** Verde si iguala o mejora el periodo anterior, ámbar hasta un 20 % peor, rojo peor, gris sin datos. */
export function semaforo(cur: number | null, prev: number | null): Semaforo {
  if (prev == null || cur == null || (!prev && !cur)) return "gris";
  if (cur >= prev) return "verde";
  if (cur >= prev * 0.8) return "ambar";
  return "rojo";
}

export const ratio = (a: number | null, b: number | null) => (a != null && b ? a / b : null);
export const variacion = (cur: number | null, prev: number | null) => (cur != null && prev ? Math.round(((cur - prev) * 100) / prev) : null);
const sumN = (v: (number | null)[]) => { const x = v.filter((n): n is number => n != null); return x.length ? x.reduce((s, n) => s + n, 0) : null; };
const par = <T>(r: Rango, f: (a: number, b: number) => T): Par<T> => ({ c: f(r.a, r.b), p: f(r.pa, r.pb) });

export function embudo(ls: Lead[], a: number, b: number): Embudo {
  const o: Embudo = { contactos: 0, conversaciones: 0, propuestas: 0, enlaces: 0, agendas: 0, ventas: 0, importe: 0 };
  const en = (v: string | null) => { if (!v) return false; const t = Date.parse(v); return t >= a && t < b; };
  for (const l of ls) {
    if (en(l.primer_at)) o.contactos++;
    if (en(l.respuesta_at)) o.conversaciones++;
    if (en(l.propuesta_at)) o.propuestas++;
    if (en(l.enlace_at)) o.enlaces++;
    if (en(l.agenda_at ?? l.agenda_aviso_at)) o.agendas++;
    if (en(l.venta_at)) { o.ventas++; o.importe += Number(l.importe) || 0; }
  }
  return o;
}

export type LeadP = Lead & { origen: string; mediaId: string | null };
export type MediaP = MediaIG & { cta: string; t: number };

/** Prepara los datos: palabra clave de cada publicación y a qué reel pertenece cada lead (primero los anclados). */
export function preparar(d: DatosPerfil, piezas: Map<string, Pieza>) {
  const pins = (d.cfg.anclados ?? []).filter(Boolean);
  const pinSet = new Set(pins);
  const media: MediaP[] = d.media.map((m) => {
    const p = m.pieza_id ? piezas.get(m.pieza_id) : undefined;
    return { ...m, cta: nrm(p?.cta || ctaDeTexto(m.caption)), t: Date.parse(m.publicado) || 0 };
  }).sort((x, y) => y.t - x.t);
  // Quién comentó en cada reel anclado (por id de Instagram y, si falta, por @usuario).
  const comento = new Map<string, { media: string; t: number }[]>();
  for (const c of d.comentarios) {
    const t = Date.parse(c.at);
    for (const k of [c.usuario_id, c.usuario && "@" + c.usuario.toLowerCase()]) if (k) comento.set(k, [...(comento.get(k) ?? []), { media: c.ig_media_id, t }]);
  }
  const porMedia = new Map<string, LeadP[]>();
  const leads: LeadP[] = d.leads.map((l) => {
    const lp: LeadP = { ...l, origen: l.fuente, mediaId: null };
    if (l.fuente !== "reels" || !l.subtipo) return lp;
    const s = nrm(l.subtipo), t = Date.parse(l.primer_at);
    // Anclado solo si esa persona comentó EN el reel anclado (entre 3 días antes y 1 hora después de escribirnos).
    const cs = [...(l.usuario_id ? comento.get(l.usuario_id) ?? [] : []), ...(l.usuario ? comento.get("@" + l.usuario.toLowerCase()) ?? [] : [])]
      .filter((c) => c.t <= t + 36e5 && c.t >= t - 3 * DIA).sort((a, b) => Math.abs(t - a.t) - Math.abs(t - b.t));
    let m: MediaP | undefined = cs.length ? media.find((x) => x.ig_media_id === cs[0].media) : undefined;
    // Si no comentó en un anclado: el reel no anclado más reciente con esa palabra clave.
    if (!m) {
      const ok = (x: MediaP) => !pinSet.has(x.ig_media_id) && !!x.cta && x.t <= t && (x.cta === s || x.cta.includes(s) || s.includes(x.cta));
      m = media.find(ok);
    }
    if (!m) return lp;
    lp.mediaId = m.ig_media_id;
    if (pinSet.has(m.ig_media_id)) lp.origen = "anclados";
    porMedia.set(m.ig_media_id, [...(porMedia.get(m.ig_media_id) ?? []), lp]);
    return lp;
  });
  const fotos = new Map<string, DatosPerfil["mediaDia"]>();
  for (const r of d.mediaDia) fotos.set(r.ig_media_id, [...(fotos.get(r.ig_media_id) ?? []), r]);
  return { ...d, pins, media, leads, porMedia, fotos };
}
export type PerfilP = ReturnType<typeof preparar>;

const sumaDia = (D: PerfilP, campo: "visitas_perfil" | "seguidores_nuevos", a: number, b: number) =>
  sumN(D.dias.filter((x) => { const t = Date.parse(x.fecha + "T12:00:00"); return t >= a && t < b; }).map((x) => x[campo]));

const clics = (D: PerfilP, slug: string, a: number, b: number) =>
  D.enlaces.some((e) => e.slug === slug) ? D.clics.filter((c) => c.slug === slug && Date.parse(c.at) >= a && Date.parse(c.at) < b).length : null;

/** Crecimiento de un contador acumulado de una publicación entre a y b, a partir de las fotos diarias. */
export function crecimiento(D: PerfilP, id: string, campo: "visualizaciones" | "comentarios" | "seguidores", a: number, b: number): number | null {
  const m = D.media.find((x) => x.ig_media_id === id);
  const s = (D.fotos.get(id) ?? []).filter((r) => r[campo] != null);
  if (!s.length) return null;
  const ts = (r: { fecha: string }) => Date.parse(r.fecha + "T23:59:00");
  const fin = [...s].reverse().find((r) => ts(r) < b);
  if (!fin) return null;
  let ini: number | null;
  if (m && Date.parse(m.publicado) >= a) ini = 0;
  else {
    const antes = [...s].reverse().find((r) => ts(r) < a);
    const dentro = s.find((r) => ts(r) >= a);
    ini = antes ? antes[campo]! : dentro && dentro !== fin ? dentro[campo]! : null;
  }
  return ini == null ? null : Math.max(0, fin[campo]! - ini);
}

/** Ritmo medio de views al día de una publicación antes de la primera foto diaria (para comparar mientras no hay periodo anterior). */
function ritmoPrevio(D: PerfilP, id: string): number | null {
  const m = D.media.find((x) => x.ig_media_id === id), f0 = (D.fotos.get(id) ?? []).find((r) => r.visualizaciones != null);
  if (!m || !f0) return null;
  const dias = (Date.parse(f0.fecha + "T23:59:00") - Date.parse(m.publicado)) / DIA;
  return dias >= 1 ? f0.visualizaciones! / dias : null;
}

/** Views del periodo, conversaciones y % view → conversación de un reel anclado. Si no hay datos del periodo
 *  anterior, se compara con lo que habría tenido a su ritmo medio de antes. */
export function statsReel(D: PerfilP, r: Rango, id: string) {
  const s = par(r, (a, b) => {
    const v = crecimiento(D, id, "visualizaciones", a, b), e = embudo(D.porMedia.get(id) ?? [], a, b);
    return {
      views: v, conv: e.contactos, convPct: ratio(e.contactos, v),
      comentario: ratio(crecimiento(D, id, "comentarios", a, b), v), seguidor: ratio(crecimiento(D, id, "seguidores", a, b), v),
      embudo: e,
    };
  });
  const rit = s.p.views == null ? ritmoPrevio(D, id) : null;
  if (rit != null && s.c.views != null) {
    const s0 = (D.fotos.get(id) ?? []).filter((x) => x.visualizaciones != null && Date.parse(x.fecha + "T23:59:00") < r.b);
    const desde = Math.max(r.a, Date.parse((s0[0]?.fecha ?? "") + "T23:59:00") || r.a), hasta = Date.parse((s0[s0.length - 1]?.fecha ?? "") + "T23:59:00") || r.b;
    const esperado = Math.round(rit * Math.max(1, (hasta - desde) / DIA));
    s.p = { ...s.p, views: esperado, convPct: ratio(s.p.conv, rit * r.dias) };
  }
  return s;
}

/** Lo mismo sumando todos los reels anclados. */
export function statsAnclados(D: PerfilP, r: Rango) {
  const ss = D.pins.map((id) => statsReel(D, r, id));
  const views = { c: sumN(ss.map((x) => x.c.views)), p: sumN(ss.map((x) => x.p.views)) };
  const conv = { c: sumN(ss.map((x) => x.c.conv)) ?? 0, p: sumN(ss.map((x) => x.p.conv)) ?? 0 };
  return { views, conv, convPct: { c: ratio(conv.c, views.c), p: ratio(conv.p, views.p) } };
}

/** Todas las métricas de la vista para un periodo. */
export function metricas(D: PerfilP, r: Rango) {
  const L = (os: string[]) => par(r, (a, b) => embudo(D.leads.filter((l) => os.includes(l.origen)), a, b));
  return {
    total: L(ORIGENES_PERFIL),
    visitas: par(r, (a, b) => sumaDia(D, "visitas_perfil", a, b)),
    seguidores: par(r, (a, b) => sumaDia(D, "seguidores_nuevos", a, b)),
    whatsapp: L(["enlace"]),
    clicsBio: par(r, (a, b) => clics(D, "bio", a, b)),
    clicsWa: par(r, (a, b) => clics(D, "whatsapp", a, b)),
    destacadas: L(["destacadas"]),
    anclados: L(["anclados"]),
    viewsAnclados: par(r, (a, b) => sumN(D.pins.map((id) => crecimiento(D, id, "visualizaciones", a, b)))),
    dm: L(["dm"]),
    boton: L(["boton"]),
  };
}
export type Metricas = ReturnType<typeof metricas>;

/** Conversaciones de destacadas agrupadas por story dentro del periodo. */
export function porStory(D: PerfilP, r: Rango) {
  const g = new Map<string, LeadP[]>();
  for (const l of D.leads) {
    if (l.origen !== "destacadas") continue;
    const t = Date.parse(l.primer_at);
    if (t < r.a || t >= r.b) continue;
    const k = l.story_id ?? "?";
    g.set(k, [...(g.get(k) ?? []), l]);
  }
  const st = new Map(D.stories.map((s) => [s.ig_media_id, s]));
  return [...g].map(([id, ls]) => ({ id, story: st.get(id) ?? null, embudo: embudo(ls, 0, 9e15) })).sort((x, y) => y.embudo.contactos - x.embudo.contactos);
}
