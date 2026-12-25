// Piezas del constructor de embudos: de cada paso del mapa salen solas sus métricas (un vídeo: asistencia y retención;
// una landing: visitas, registros, % de registro y clics…), su sitio en el calendario por días y el botón para abrirlo.
// La primera pieza de cada tipo usa las claves de siempre (inversion, leads, asis_c1…) para que los datos guardados
// en las ediciones y las lecturas automáticas sigan funcionando; las siguientes llevan el id del paso.
import { colocar, crearPaso, TIPOS, type Envio, type Flujo, type Paso, type TipoPaso } from "./flujo";
import type { Metrica, Rel } from "./logica";

const M = (k: string, n: string, g: string, paso: string, x: Partial<Metrica> = {}): Metrica =>
  ({ k, n, g, paso, origen: x.f ? "formula" : x.fuente ? "auto" : "manual", fmt: "num", ...x });

/** Pasos en el orden del mapa (de arriba abajo y de izquierda a derecha). */
export function ordenPasos(f: Flujo): Paso[] {
  const pos = colocar(f);
  return [...f.pasos].sort((a, b) => (pos.col.get(a.id)! - pos.col.get(b.id)!) || (pos.fila.get(a.id)! - pos.fila.get(b.id)!));
}

const nClases = (p: Paso) => Math.max(1, Math.min(8, Number(p.cfg.clases) || 1));

/** Todas las métricas del embudo, paso a paso. */
export function metricasPiezas(f: Flujo): Metrica[] {
  const out: Metrica[] = [];
  const pasos = ordenPasos(f);
  const hay = (t: TipoPaso) => pasos.some((p) => p.tipo === t);
  const totalClases = Math.min(8, pasos.filter((p) => p.tipo === "directo").reduce((s, p) => s + nClases(p), 0));
  const conLlamada = hay("llamada");
  const usados = new Map<TipoPaso, number>();
  const ctx = { inversion: null as string | null, clics: null as string | null, leads: null as string | null, clicsWa: null as string | null, grupo: null as string | null, ventas: null as string | null, clase: 0 };

  for (const p of pasos) {
    const n = usados.get(p.tipo) ?? 0;
    usados.set(p.tipo, n + 1);
    const primera = n === 0;
    const k = (b: string) => (primera ? b : `${b}_${p.id}`);
    const g = p.t || TIPOS[p.tipo].t;
    const add = (key: string, nombre: string, x: Partial<Metrica> = {}) => { out.push(M(key, nombre, g, p.id, x)); return key; };
    const auto = (fuente: string) => (primera ? fuente : undefined);

    switch (p.tipo) {
      case "anuncios": {
        const meta = primera && String(p.cfg.plataforma ?? "Meta").startsWith("Meta");
        const inv = add(k("inversion"), "Inversión", { fuente: meta ? "meta.gasto" : undefined, fmt: "eur", ayuda: meta ? "Gasto en Meta Ads de las campañas del embudo, entre el inicio y el fin de captación." : "Lo gastado en estos anuncios en la edición." });
        if (meta) {
          add("ctr", "CTR", { fuente: "meta.ctr", fmt: "pct", mejor: "alto", ayuda: "Clics en el enlace ÷ impresiones." });
          add("clics", "Clics en el enlace", { fuente: "meta.clics", ayuda: "Clics en el enlace de los anuncios del embudo." });
          add("cpc", "Coste por clic", { f: "inversion / clics", fmt: "eur", mejor: "bajo" });
          add("impresiones", "Impresiones", { fuente: "meta.impresiones", oculta: true });
          add("cpm", "CPM (coste por 1.000 impresiones)", { f: "inversion / impresiones * 1000", fmt: "eur", mejor: "bajo" });
          ctx.clics ??= "clics";
        } else {
          const c = add(k("clics"), "Clics en el enlace", { mejor: "alto" });
          add(k("cpc"), "Coste por clic", { f: `${inv} / ${c}`, fmt: "eur", mejor: "bajo" });
          ctx.clics ??= c;
        }
        ctx.inversion ??= inv;
        break;
      }
      case "organico": {
        const v = add(k("org_vistas"), "Visualizaciones", { mejor: "alto" });
        const c = add(k("org_clics"), "Clics al enlace", { rel: [{ k: v, t: "de las visualizaciones" }], mejor: "alto" });
        ctx.clics ??= c;
        break;
      }
      case "landing": {
        const vis = add(k("visitas_landing"), "Visitas a la página", { fuente: auto("pagina.visitas"), ayuda: "Personas distintas que abren la página (contador de la app, 1 por navegador y día)." });
        const app = p.cfg.plataforma === "Formulario de la app";
        const leads = add(k("leads"), "Registros (leads)", {
          fuente: app ? undefined : auto("ghl.leads"), mejor: "alto", pide: app ? "Formularios de la app · envíos" : undefined,
          ayuda: "Personas únicas que envían el formulario de registro entre el inicio y el fin de captación (hora de Madrid), sin pruebas.",
        });
        add(k("optin"), "% que se registra (opt-in)", { f: `${leads} / ${vis}`, fmt: "pct", mejor: "alto", ayuda: "Registros ÷ visitas a la página." });
        if (ctx.inversion) add(k("cpl"), "Coste por registro (CPL)", { f: `${ctx.inversion} / ${leads}`, fmt: "eur", mejor: "bajo", obj: primera ? 0.59 : undefined });
        if (primera && ctx.inversion === "inversion") add("registros_meta", "Registros según el píxel de Meta", { fuente: "meta.registros", ayuda: "Evento «Registro completado» del píxel. Sirve para comparar." });
        ctx.leads ??= leads;
        break;
      }
      case "formulario": {
        const ab = add(k("form_abren"), "Abren el formulario", { rel: ctx.clics ? [{ k: ctx.clics, t: "de los clics" }] : undefined });
        const en = add(k("form_envian"), "Lo envían", { rel: [{ k: ab, t: "de los que lo abren" }], color: "pct", mejor: "alto", pide: "Formularios de la app · envíos" });
        add(k("form_cualifican"), "Cualifican", { rel: [{ k: en, t: "de los envíos" }], color: "pct", mejor: "alto" });
        if (!ctx.leads && ctx.inversion) add(k("cpl"), "Coste por registro (CPL)", { f: `${ctx.inversion} / ${en}`, fmt: "eur", mejor: "bajo" });
        ctx.leads ??= en;
        break;
      }
      case "gracias": {
        add(k("gracias_llegan"), "Llegan a la página de gracias", { fuente: auto("pagina.registros"), rel: ctx.leads ? [{ k: ctx.leads, t: "de los registros" }] : undefined, ayuda: "Contador de la app en la página de gracias." });
        if (hay("whatsapp") && !ctx.clicsWa) {
          ctx.clicsWa = add("clics_wa", "Clic al grupo de WhatsApp", { fuente: "sendflow.clics", rel: ctx.leads ? [{ k: ctx.leads, t: "de los registros" }] : undefined, color: ctx.leads ? "pct" : undefined, mejor: "alto" });
        }
        break;
      }
      case "whatsapp": {
        if (primera && !ctx.clicsWa) ctx.clicsWa = add("clics_wa", "Clic al grupo de WhatsApp", { fuente: "sendflow.clics", rel: ctx.leads ? [{ k: ctx.leads, t: "de los registros" }] : undefined, color: ctx.leads ? "pct" : undefined, mejor: "alto" });
        const ent = add(k("entradas_wa"), "Entran al grupo", { fuente: auto("sendflow.entradas"), rel: ctx.clicsWa && primera ? [{ k: ctx.clicsWa, t: "de los clics" }] : undefined, color: primera && ctx.clicsWa ? "pct" : undefined, mejor: "alto" });
        if (ctx.leads) add(k("pct_grupo"), "% de registros que llega al grupo", { f: `${ent} / ${ctx.leads}`, fmt: "pct", mejor: "alto" });
        if (primera) {
          const DIA = "Sale de la foto diaria del grupo, desde el inicio de captación hasta la víspera";
          if (totalClases) {
            add("salidas_c1", "Salen del grupo antes de la clase 1", { fuente: "sendflow.salidas_c1", rel: [{ k: "entradas_c1", t: "de los que han entrado hasta ese día" }], color: "pct", mejor: "bajo", ayuda: `${DIA} de la clase 1.` });
            add("entradas_c1", "Entran al grupo antes de la clase 1", { fuente: "sendflow.entradas_c1", oculta: true });
          }
          add("salidas_venta", totalClases ? "Salen del grupo antes de la clase de venta" : "Salen del grupo", { fuente: "sendflow.salidas_venta", rel: [{ k: "entradas_venta", t: "de los que han entrado hasta ese día" }], color: "pct", mejor: "bajo", ayuda: `${DIA} de la clase de venta.` });
          add("entradas_venta", "Entran al grupo antes de la clase de venta", { fuente: "sendflow.entradas_venta", oculta: true });
          add("resp_video", "Responden al vídeo inicial", { rel: [{ k: ent, t: "del grupo" }], color: "pct", mejor: "alto" });
        } else add(k("salidas_wa"), "Salen del grupo", { rel: [{ k: ent, t: "de los que entran" }], color: "pct", mejor: "bajo" });
        ctx.grupo ??= ent;
        break;
      }
      case "email": {
        const pide = "Gestor de envíos · estadísticas de los emails";
        const env = add(k("email_enviados"), "Emails enviados", { pide });
        const ab = add(k("email_abren"), "Los abren", { rel: [{ k: env, t: "de los enviados" }], color: "pct", mejor: "alto", pide });
        add(k("email_clics"), "Hacen clic", { rel: [{ k: ab, t: "de los que abren" }], color: "pct", mejor: "alto", pide });
        add(k("email_bajas"), "Se dan de baja", { rel: [{ k: env, t: "de los enviados" }], color: "pct", mejor: "bajo", pide });
        break;
      }
      case "directo": {
        const clases = nClases(p);
        for (let i = 0; i < clases && ctx.clase < 8; i++) {
          const c = ++ctx.clase, ck = `c${c}`, venta = c === totalClases && conLlamada;
          const nombre = `Clase ${c}${c === 1 && totalClases > 1 ? " (inaugural)" : ""}${venta ? " (venta)" : ""}`;
          const rel: Rel[] = [];
          if (ctx.leads) rel.push({ k: ctx.leads, t: "de los registros" });
          if (ctx.grupo) rel.push({ k: ctx.grupo, t: "del grupo" });
          rel.push({ k: `ret_${ck}`, t: "medio visto", modo: "valor" });
          if (c > 1) rel.push({ k: `asis_c${c - 1}`, t: "vs clase anterior", modo: "caida" });
          add(`asis_${ck}`, nombre, { fuente: "youtube.pico", clase: ck, rel, mejor: "alto", ayuda: "Asistencia = pico de espectadores en el directo." });
          add(`ret_${ck}`, `Retención (% medio visto) · clase ${c}`, { f: `durmed_${ck} / dur_${ck}`, fmt: "pct", clase: ck, mejor: "alto", ayuda: "Duración media vista ÷ duración del directo." });
          add(`durmed_${ck}`, `Duración media vista · clase ${c}`, { fuente: "youtube.duracion_media", fmt: "tiempo", clase: ck, oculta: true });
          add(`dur_${ck}`, `Duración del directo · clase ${c}`, { fuente: "youtube.duracion", fmt: "tiempo", clase: ck, oculta: true });
          if (venta) add("en_venta", "Personas al presentar la llamada", {
            fuente: "ia.en_venta", clase: ck, rel: [{ k: `asis_${ck}`, t: "del pico de la clase" }], color: "pct", mejor: "alto",
            ayuda: "La IA mira la grabación y cuenta cuántas personas hay justo cuando sale la diapositiva de «agenda tu llamada».",
          });
        }
        break;
      }
      case "vsl": {
        const v = add(k("vsl_vistas"), "Ven el vídeo", { rel: ctx.leads ? [{ k: ctx.leads, t: "de los registros" }] : undefined, mejor: "alto" });
        add(k("vsl_ret"), "Retención (% medio visto)", { fmt: "pct", mejor: "alto" });
        add(k("vsl_oferta"), "Llegan a la oferta", { rel: [{ k: v, t: "de los que lo ven" }], color: "pct", mejor: "alto" });
        add(k("vsl_clics"), "Clic en el botón", { rel: [{ k: v, t: "de los que lo ven" }], color: "pct", mejor: "alto" });
        break;
      }
      case "llamada": {
        let ag: string;
        if (primera && totalClases) {
          add("agendas_directo", "Agendas en directo", { fuente: "calendario.directo", rel: hay("directo") && conLlamada ? [{ k: "en_venta", t: "de los que ven la presentación" }] : undefined, ayuda: "Llamadas agendadas durante la clase de venta." });
          add("agendas_post", "Agendas después del directo", { fuente: "calendario.post" });
          ag = add("agendas", "Agendas totales", { f: "agendas_directo + agendas_post", rel: ctx.leads ? [{ k: ctx.leads, t: "de los registros" }] : undefined, mejor: "alto" });
        } else ag = add(k("agendas"), "Agendas", { fuente: auto("calendario.directo"), rel: ctx.leads ? [{ k: ctx.leads, t: "de los registros" }] : undefined, mejor: "alto" });
        const ll = add(k("llamadas"), "Llamadas hechas", { rel: [{ k: ag, t: "de las agendadas" }], color: "pct", mejor: "alto" });
        const ci = add(k("cierres"), "Cierres", { rel: [{ k: ll, t: "de las llamadas" }], color: "pct", mejor: "alto", obj: primera ? 0.5 : undefined });
        if (ctx.inversion) {
          add(k("coste_agenda"), "Coste por agenda", { f: `${ctx.inversion} / ${ag}`, fmt: "eur", mejor: "bajo" });
          add(k("coste_llamada"), "Coste por llamada hecha", { f: `${ctx.inversion} / ${ll}`, fmt: "eur", mejor: "bajo" });
        }
        ctx.ventas ??= ci;
        break;
      }
      case "venta": {
        const v = ctx.ventas ?? add(k("ventas"), "Ventas", { mejor: "alto" });
        const con = add(k("contratado"), "Contratado", { fmt: "eur", mejor: "alto" });
        const cob = add(k("cobrado"), "Cobrado", { fmt: "eur", rel: [{ k: con, t: "de lo contratado" }], mejor: "alto" });
        add(k("ticket"), "Ticket medio", { f: `${con} / ${v}`, fmt: "eur", mejor: "alto" });
        if (ctx.inversion) {
          add(k("cac"), "CAC (coste por cliente)", { f: `${ctx.inversion} / ${v}`, fmt: "eur", mejor: "bajo", obj: primera ? 266 : undefined });
          add(k("roas"), "ROAS cobrado", { f: `${cob} / ${ctx.inversion}`, fmt: "x", mejor: "alto", obj: primera ? 6 : undefined });
          add(k("roas_contratado"), "ROAS contratado", { f: `${con} / ${ctx.inversion}`, fmt: "x", mejor: "alto", obj: primera ? 6 : undefined });
          const com = add(k("comisiones"), "Comisiones", { fmt: "eur" });
          add(k("cac_real"), "CAC con comisiones", { f: `(${ctx.inversion} + ${com}) / ${v}`, fmt: "eur", mejor: "bajo" });
        }
        ctx.ventas ??= v;
        break;
      }
      case "repesca": {
        const ayuda = "Sale solo de las repescas que los closers asocian a esta edición en Llamadas de venta › Repescas.";
        const t = add(k("repesca_repescables"), "Repescables", { fuente: "repesca.total", ayuda: "Leads que no cerraron y entran en esta repesca. " + ayuda });
        const e = add(k("repesca_escritos"), "Les ha escrito el closer", { fuente: "repesca.escritos", rel: [{ k: t, t: "de los repescables" }], color: "pct", mejor: "alto", ayuda });
        const r = add(k("repesca_responden"), "Responden", { fuente: "repesca.responden", rel: [{ k: e, t: "de los escritos" }], color: "pct", mejor: "alto", ayuda });
        add(k("repesca_se_unen"), "Se unen al lanzamiento", { fuente: "repesca.se_unen", rel: [{ k: t, t: "de los repescables" }, { k: r, t: "de quien responde" }], color: "pct", mejor: "alto", ayuda: "Entran en la comunidad de WhatsApp de esta edición después de crear la repesca (sin contar a quien ya estaba), o los marca el closer. " + ayuda });
        add(k("repesca_compran"), "Compran", { fuente: "repesca.compran", rel: [{ k: t, t: "de los repescables" }], color: "pct", mejor: "alto", ayuda: "Compran después de crear la repesca (o los marca el closer si la venta no consta en la app). " + ayuda });
        break;
      }
      case "condicion": {
        add(k("si"), `Van por «${p.sal[0]?.t || "Sí"}»`, { mejor: "alto" });
        break;
      }
      case "otro": {
        add(k("personas"), "Personas en este paso", { mejor: "alto" });
        break;
      }
      default: break;
    }
  }
  return out;
}

/** Métricas finales: las de las piezas (con lo que el usuario les haya cambiado: objetivo, nombre…) + sus datos extra. */
export function metricasDeFlujo(f: Flujo, extra: Metrica[] = [], previas: Metrica[] = [], quitadas: string[] = []): Metrica[] {
  const antes = new Map(previas.map((m) => [m.k, m]));
  const fuera = new Set(quitadas);
  const base = metricasPiezas(f).filter((m) => !fuera.has(m.k)).map((m) => {
    const a = antes.get(m.k);
    // Se conservan los cambios del usuario, pero el paso, el grupo y la fórmula salen del mapa (pueden haber cambiado).
    return a ? { ...a, g: m.g, paso: m.paso, f: m.f ?? a.f, rel: m.rel ?? a.rel, oculta: m.oculta } : m;
  });
  const ks = new Set(base.map((m) => m.k));
  return [...base, ...extra.filter((m) => !ks.has(m.k))];
}

// ───────────── Días: qué pasa cada día de cada edición ─────────────
export type Rango = [number, number];
export type DiasPaso = { rango?: Rango; puntos: { dia: number; t: string; hora?: string; clase?: boolean }[] };

const envios = (v: Paso["cfg"][string]) => (Array.isArray(v) ? (v as Envio[]).filter((e) => typeof e === "object") : []);
const num = (v: Paso["cfg"][string]) => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** Día de cada clase, respecto a la fecha clave. Por defecto, días seguidos acabando en la fecha clave. */
export function diasClases(p: Paso): number[] {
  const n = nClases(p);
  const d = Array.isArray(p.cfg.dias) ? (p.cfg.dias as unknown[]).filter((x): x is number => typeof x === "number") : [];
  return Array.from({ length: n }, (_, i) => d[i] ?? i - (n - 1));
}
/** Tipos que ocupan varios días (desde … hasta). */
export const CON_RANGO: TipoPaso[] = ["anuncios", "organico", "landing", "formulario", "gracias", "whatsapp", "vsl", "llamada"];

export function diasDe(f: Flujo): Map<string, DiasPaso> {
  const out = new Map<string, DiasPaso>();
  let clase = 0;
  for (const p of ordenPasos(f)) {
    const d: DiasPaso = { puntos: [] };
    const a = num(p.cfg.desde), b = num(p.cfg.hasta);
    if (CON_RANGO.includes(p.tipo) && a != null && b != null) d.rango = [Math.min(a, b), Math.max(a, b)];
    if (p.tipo === "email") d.puntos = envios(p.cfg.emails).map((e) => ({ dia: e.dia, t: e.asunto || "Email", hora: e.hora }));
    if (p.tipo === "whatsapp") d.puntos = envios(p.cfg.mensajes).map((e) => ({ dia: e.dia, t: e.asunto || "Mensaje", hora: e.hora }));
    if (p.tipo === "directo") d.puntos = diasClases(p).map((dia) => ({ dia, t: `Clase ${++clase}`, hora: p.cfg.hora ? String(p.cfg.hora) : undefined, clase: true }));
    if (d.rango || d.puntos.length) out.set(p.id, d);
  }
  return out;
}

// ───────────── Abrir cada pieza donde vive ─────────────
export type Destino = { href: string; t: string; fuera?: boolean };
export function destinoPaso(p: Paso, embudoId: string): Destino | null {
  const url = typeof p.cfg.url === "string" && /^https:\/\//.test(p.cfg.url) ? p.cfg.url : null;
  switch (p.tipo) {
    case "anuncios": return { href: `/marketing/anuncios?embudo=${embudoId}`, t: "Ver sus anuncios" };
    case "organico": return { href: "/marketing/instagram", t: "Ver Instagram" };
    case "landing": case "formulario":
      if (p.cfg.formulario) return { href: `/formularios/${p.cfg.formulario}`, t: "Abrir el formulario" };
      return url ? { href: url, t: "Abrir la página", fuera: true } : null;
    case "gracias": case "vsl": return url ? { href: url, t: p.tipo === "vsl" ? "Ver el vídeo" : "Abrir la página", fuera: true } : null;
    case "whatsapp": return { href: p.cfg.campana ? `/comunidades?c=${p.cfg.campana}` : "/comunidades", t: "Abrir la comunidad" };
    case "email": return { href: "/configuracion/conexiones?h=emails", t: "Abrir el gestor de envíos" };
    case "directo": return url ? { href: url, t: "Abrir el directo", fuera: true } : null;
    case "llamada": return { href: p.cfg.agenda ? `/ventas/agendas?c=${p.cfg.agenda}` : "/ventas/agendas", t: "Abrir el calendario" };
    case "venta": return { href: "/crm/clientes", t: "Ver los clientes" };
    case "repesca": return { href: "/closer?vista=repescas", t: "Ver las repescas" };
    default: return url ? { href: url, t: "Abrir", fuera: true } : null;
  }
}

// ───────────── Plantillas para empezar ─────────────
const unir = (de: Paso, ...a: (Paso | [Paso, string])[]) => { de.sal = a.map((x) => (Array.isArray(x) ? { a: x[0].id, t: x[1] } : { a: x.id })); };

/** Webinar de Carlos: anuncios → registro → gracias → (comunidad y emails a la vez) → clases → llamadas → venta, con sus días. */
export function plantillaWebinar(clases = 4): Flujo {
  const dias = Array.from({ length: clases }, (_, i) => i - (clases - 1));
  const capFin = dias[0] - 1, capIni = capFin - 6;
  const ads = crearPaso("anuncios", { cfg: { plataforma: "Meta (Facebook e Instagram)", filtro: "WEBINAR", desde: capIni, hasta: capFin } });
  const land = crearPaso("landing", { cfg: { plataforma: "GoHighLevel", desde: capIni, hasta: capFin } });
  const gr = crearPaso("gracias", { cfg: { desde: capIni, hasta: capFin } });
  const wa = crearPaso("whatsapp", {
    cfg: {
      plataforma: "Comunidades de la app", desde: capIni, hasta: 1,
      mensajes: [
        { dia: capIni, asunto: "Bienvenida y vídeo inicial", hora: "10:00" },
        ...dias.flatMap((d, i) => [{ dia: d, asunto: `Recordatorio clase ${i + 1}`, hora: "17:00" }, { dia: d, asunto: `¡En directo! Enlace clase ${i + 1}`, hora: "19:00" }]),
        { dia: 1, asunto: "Últimas horas para agendar", hora: "12:00" },
      ],
    },
  });
  const em = crearPaso("email", {
    cfg: {
      plataforma: "Gestor de envíos de la app",
      emails: [
        { dia: capIni, asunto: "Ya estás dentro: entra al grupo", hora: "10:00" },
        { dia: capFin, asunto: "Mañana empezamos", hora: "18:00" },
        ...dias.map((d, i) => ({ dia: d, asunto: i === clases - 1 ? "Hoy, clase final" : `Hoy, clase ${i + 1}`, hora: "12:00" })),
        { dia: 1, asunto: "Última oportunidad para tu llamada", hora: "10:00" },
      ],
    },
  });
  const cl = crearPaso("directo", { t: clases > 1 ? `${clases} clases en directo` : "Clase en directo", cuando: { modo: "dias_clases" }, cfg: { clases, plataforma: "YouTube", hora: "19:00", dias } });
  const ll = crearPaso("llamada", { t: "Llamadas de venta", cuando: { modo: "despues_clave", n: 1, unidad: "dias" }, cfg: { desde: 0, hasta: 3 } });
  const vt = crearPaso("venta");
  unir(ads, land); unir(land, gr); unir(gr, wa, em);
  unir(wa, [cl, "En los días de las clases"]); unir(em, cl);
  unir(cl, [ll, "En los días siguientes"]); unir(ll, vt);
  return { pasos: [ads, land, gr, wa, em, cl, ll, vt], repite: { cada: "semana" } };
}

export const PLANTILLAS_MAPA: { k: string; t: string; ico: string; sub: string; edicion: string; fecha: string; crear: () => Flujo }[] = [
  { k: "webinar", t: "Webinar", ico: "🎥", sub: "Anuncios → registro → gracias → comunidad y emails → clases → llamadas → venta", edicion: "Webinar", fecha: "Clase de venta", crear: () => plantillaWebinar(4) },
  {
    k: "lead", t: "Lead magnet con llamada", ico: "🎁", sub: "Anuncios → registro → gracias → emails → llamada → venta", edicion: "Mes", fecha: "Fecha",
    crear: () => {
      const a = crearPaso("anuncios"), l = crearPaso("landing", { cfg: { plataforma: "GoHighLevel" } }), g = crearPaso("gracias");
      const e = crearPaso("email", { cfg: { emails: [{ dia: 0, asunto: "Aquí tienes tu regalo" }, { dia: 1, asunto: "¿Lo has visto?" }, { dia: 3, asunto: "¿Hablamos?" }] } });
      const ll = crearPaso("llamada"), v = crearPaso("venta");
      unir(a, l); unir(l, g); unir(g, e, ll); unir(e, ll); unir(ll, v);
      return { pasos: [a, l, g, e, ll, v] };
    },
  },
  {
    k: "vsl", t: "VSL (vídeo de ventas)", ico: "▶️", sub: "Anuncios → formulario → vídeo → llamada → venta", edicion: "Mes", fecha: "Fecha",
    crear: () => {
      const a = crearPaso("anuncios"), fo = crearPaso("formulario"), vs = crearPaso("vsl"), ll = crearPaso("llamada"), v = crearPaso("venta");
      unir(a, fo); unir(fo, vs); unir(vs, ll); unir(ll, v);
      return { pasos: [a, fo, vs, ll, v] };
    },
  },
  { k: "vacio", t: "En blanco", ico: "✏️", sub: "Empiezas con un paso y montas el resto pieza a pieza", edicion: "Edición", fecha: "Fecha", crear: () => ({ pasos: [crearPaso("anuncios")] }) },
];

/** Claves de las métricas de una pieza de repesca en las ediciones: {total: "repesca_repescables", escritos: …}. */
export function clavesRepesca(f: Flujo, pasoId: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of metricasPiezas(f)) if (m.paso === pasoId && m.fuente?.startsWith("repesca.")) out[m.fuente.slice(8)] = m.k;
  return out;
}
