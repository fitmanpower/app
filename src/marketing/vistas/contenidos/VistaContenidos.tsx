"use client";
// Pestaña Contenidos: la base de datos para decidir qué mensajes repetir, qué reels impulsar y qué formatos funcionan.
// Todo sale solo de Instagram (alcance, views, comentarios) y de las conversaciones (quién escribe por cada reel).
import { Fragment, useEffect, useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import { cargarContenidos, guardarSeguidoresReel, leerCapturaReel, type DatosContenidos } from "../../datos/contenidos";
import { agrupar, baseSeguidores, color, contactos, fechaPaso, filas as calcFilas, NOMBRE_PASO, PASOS, por1000, resumen, setting, type Contacto, type Fila, type Grupo, type Paso } from "../../logica/contenidos";
import { rango, type Periodo } from "../../logica/perfil";
import { SelectorPeriodo, guardarPeriodo, periodoGuardado } from "../../componentes/SelectorPeriodo";
import { TablaStories } from "../stories/VistaStories";
import { diaCorto, euros, fPct, igNum, urlSegura } from "../../logica/formato";
import { nombreOrigen } from "../../logica/origenes";

type Decision = "conversion" | "seguidores" | "atencion";
type Por = "idea" | "reel" | "cta" | "personas";
const DECISIONES: [Decision, string, string][] = [
  ["conversion", "Conversión", "De cada idea o reel: cuántas personas inician conversación (comentan la palabra o la escriben por DM) sobre el alcance, cuántas responden al primer mensaje, cuántas agendan y cuántas compran."],
  ["seguidores", "Seguidores", "Qué reels atraen más seguidores: nuevos seguidores sobre el alcance a no seguidores (o sobre el alcance, si falta ese dato). Instagram no da estos datos por API en los reels: sube una captura de las estadísticas del reel y la IA lee los números (o escríbelos a mano)."],
  ["atencion", "Atención", "Alcance = personas distintas a las que les salió el reel (lo que en Notion llamabas visitas). Views = veces que se reprodujo, contando repeticiones. Gancho = de quien le sale, cuántos no lo pasan en los 3 primeros segundos. Impacto = qué parte del vídeo ven de media (tiempo visto ÷ duración; más del 100 % es que lo repiten)."],
];
const POR: [Por, string][] = [["idea", "Idea"], ["reel", "Publicación"], ["cta", "CTA"], ["personas", "Personas"]];
const SIN = "(sin clasificar)";
const CLAVE_PERIODO = "fmpContenidosPeriodo";

const clave = (por: Por) => (f: Fila): string[] =>
  por === "idea" ? [f.p?.tema || SIN] : por === "cta" ? [ctaDeFila(f)] : [f.m.ig_media_id];
const ctaDeFila = (f: Fila) => (f.p?.cta || f.m.cta || "").trim().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") || "(sin CTA)";

const nombreReel = (f: Fila) => f.p?.titulo || (f.m.caption ?? "").split("\n").find((l) => l.trim())?.slice(0, 80) || "Publicación";
const n1000 = (v: number | null) => (v == null ? "—" : v >= 10 ? Math.round(v).toString() : v.toFixed(v >= 1 ? 1 : 2).replace(".", ","));
const horas = (h: number | null) => (h == null ? "" : h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} días`);
const veces = (v: number | null) => (v == null ? "—" : v.toFixed(2).replace(".", ",") + "×");
const div = (a: number, b: number | null) => (b ? a / b : null);
const segs = (v: number | null) => (v == null ? "—" : v < 60 ? `${v.toFixed(1).replace(".", ",")} s` : `${Math.floor(v / 60)} min ${Math.round(v % 60)} s`);

type X = Grupo | Fila;
const esGrupo = (x: X): x is Grupo => "filas" in x;
/** Columna de la tabla: valor para ordenar y colorear, texto grande y texto pequeño. */
type Col = { k: string; t: string; sub?: string; val: (x: X) => number | null; txt: (x: X) => string; peq?: (x: X) => string; color?: boolean };
const ALCANCE: Col = { k: "alcance", t: "Alcance", sub: "cuentas alcanzadas", val: (x) => x.alcance ?? null, txt: (x) => igNum(x.alcance || null) };
/** Fecha de publicación: en una publicación, su fecha; en un grupo, la de la más reciente. Para ver cómo rinde lo nuevo. */
const FECHA: Col = { k: "fecha", t: "Publicado", sub: "en grupos, la más reciente", val: (x) => (esGrupo(x) ? x.ultima || null : Date.parse(x.m.publicado)),
  txt: (x) => { const v = esGrupo(x) ? x.ultima : Date.parse(x.m.publicado); return v ? diaCorto(new Date(v).toISOString()) : "—"; },
  peq: (x) => { const v = esGrupo(x) ? x.ultima : Date.parse(x.m.publicado); if (!v) return ""; const d = Math.floor((Date.now() - v) / 86_400_000); return d <= 0 ? "hoy" : d === 1 ? "hace 1 día" : `hace ${d} días`; } };
const COLS: Record<Decision, Col[]> = {
  conversion: [
    FECHA,
    ALCANCE,
    { k: "com", t: "Piden", sub: "comentan la palabra · % del alcance", color: true, val: (x) => div(x.n.conv, x.alcance), txt: (x) => fPct(div(x.n.conv, x.alcance)), peq: (x) => `${x.n.conv} personas` },
    { k: "conv", t: "Conversaciones", sub: "responden · % de los que piden", color: true, val: (x) => div(x.n.resp, x.n.conv), txt: (x) => fPct(div(x.n.resp, x.n.conv)), peq: (x) => `${x.n.resp} responden` },
    { k: "agenda", t: "Agendas", sub: "% de conversaciones", color: true, val: (x) => div(x.n.agenda, x.n.resp), txt: (x) => fPct(div(x.n.agenda, x.n.resp)), peq: (x) => `${x.n.agenda} agendas` },
    { k: "venta", t: "Ventas", sub: "% de agendas", color: true, val: (x) => div(x.n.venta, x.n.agenda), txt: (x) => fPct(div(x.n.venta, x.n.agenda)), peq: (x) => (x.n.venta ? `${x.n.venta} ventas · ${euros(x.importe)}` : "0 ventas") },
  ],
  seguidores: [
    FECHA,
    { k: "noseg", t: "Alcance a no seguidores", sub: "o alcance si falta", val: (x) => x.noSeg, txt: (x) => igNum(x.noSeg ?? x.alcance ?? null), peq: (x) => (x.noSeg == null ? "alcance total" : `de ${igNum(x.alcance || null)} alcance`) },
    { k: "seg", t: "Nuevos seguidores", val: (x) => x.seg, txt: (x) => (x.seg == null ? "—" : igNum(x.seg)), peq: (x) => (esGrupo(x) && x.filas.length > 1 ? `${x.conSeg} de ${x.filas.length} con dato` : x.seg == null ? "sin dato" : "") },
    { k: "pseg", t: "% nuevos seguidores", sub: "sobre alcance a no seguidores", color: true, val: (x) => (x.seg == null ? null : div(x.seg, baseSeguidores(x))), txt: (x) => (x.seg == null ? "—" : fPct(div(x.seg, baseSeguidores(x)))) },
  ],
  atencion: [
    FECHA,
    ALCANCE,
    { k: "views", t: "Views", sub: "reproducciones", val: (x) => x.views, txt: (x) => igNum(x.views), peq: (x) => (esGrupo(x) && x.filas.length > 1 ? `reel típico ${igNum(x.medianaViews)}` : "") },
    { k: "impacto", t: "Views por persona", sub: "views ÷ alcance", color: true, val: (x) => x.impacto, txt: (x) => veces(x.impacto) },
    { k: "quedan", t: "Gancho", sub: "se quedan pasados 3 s · % de quien le sale", color: true, val: (x) => x.quedan, txt: (x) => fPct(x.quedan), peq: (x) => (x.quedan == null ? "sin dato" : `${fPct(1 - x.quedan)} lo pasan`) },
    { k: "retencion", t: "Impacto", sub: "% del vídeo que ven de media (tiempo visto ÷ duración)", color: true, val: (x) => x.retencion, txt: (x) => fPct(x.retencion), peq: (x) => (x.duracion == null ? "sin duración aún" : `vídeo de ${segs(x.duracion)}`) },
    { k: "tiempo", t: "Tiempo visto", sub: "media por reproducción", color: true, val: (x) => x.tiempo, txt: (x) => segs(x.tiempo) },
  ],
};
const ORDEN_DEF: Record<Decision, string> = { conversion: "conv", seguidores: "pseg", atencion: "quedan" };

export function VistaContenidos() {
  const { sesion, piezas, aviso, editor, L, guardar } = useMarketing();
  const [D, setD] = useState<DatosContenidos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoGuardado(CLAVE_PERIODO, { dias: 90 }));
  const [dec, setDec] = useState<Decision>("conversion");
  const [stories, setStories] = useState(false);
  const [por, setPor] = useState<Por>("idea");
  const [orden, setOrden] = useState<{ k: string; d: 1 | -1 }>({ k: "conv", d: -1 });
  const [abierto, setAbierto] = useState<string | null>(null);
  const [abiertoSub, setAbiertoSub] = useState<string | null>(null);

  // Se recarga sola cada 5 min y al volver a la pestaña: los comentarios y conversaciones nuevos entran cada 5 min.
  useEffect(() => {
    let vivo = true;
    const cargar = (primera: boolean) => cargarContenidos(sesion.empresaId).then((d) => { if (vivo) { setD(d); setError(null); } },
      (e) => { if (vivo && primera) setError(String(e.message ?? e)); });
    cargar(true);
    const t = setInterval(() => { if (document.visibilityState === "visible") cargar(false); }, 5 * 60_000);
    const v = () => { if (document.visibilityState === "visible") cargar(false); };
    document.addEventListener("visibilitychange", v);
    return () => { vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [sesion.empresaId]);

  const r = useMemo(() => rango(periodo), [periodo]);
  const fs = useMemo(() => (D ? calcFilas(D, piezas, r.a, r.b) : []), [D, piezas, r]);
  const total = useMemo(() => resumen("Cuenta", fs), [fs]);
  const sinClasificar = fs.filter((f) => !f.p?.tema).length;
  const cols = COLS[dec];
  const col = cols.find((c) => c.k === orden.k) ?? cols.find((c) => c.k === ORDEN_DEF[dec])!;
  const ordenar = <T extends X>(xs: T[]) => [...xs].sort((a, b) => {
    const va = col.val(a), vb = col.val(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return (va - vb) * orden.d || (b.alcance ?? 0) - (a.alcance ?? 0);
  });
  const grupos = useMemo(() => (por === "personas" ? [] : agrupar(fs, clave(por))), [fs, por]);
  const cs = useMemo(() => (D ? contactos(D, r.a, r.b) : []), [D, r]);
  const set = useMemo(() => setting(cs), [cs]);
  // Peticiones por DM (escriben la palabra sin comentar): cuentan para su CTA, no para un reel.
  const dmPorCta = useMemo(() => { const m = new Map<string, number>(); for (const c of cs) if (c.via === "dm" && c.cta) m.set(c.cta, (m.get(c.cta) ?? 0) + 1); return m; }, [cs]);
  const med = useMemo(() => new Map(fs.map((f) => [f.m.ig_media_id, f])), [fs]);

  if (error) return <section className="view"><div className="empty">No se pudieron cargar los contenidos: {error}</div></section>;
  if (!D) return <section className="view"><div className="empty">Cargando contenidos…</div></section>;

  const cambiarDec = (d: Decision) => { setStories(false); setDec(d); setOrden({ k: ORDEN_DEF[d], d: -1 }); };
  const cambiarPeriodo = (p: Periodo) => { setPeriodo(p); guardarPeriodo(CLAVE_PERIODO, p); };
  const pulsarCabecera = (k: string) => setOrden(orden.k === k ? { k, d: orden.d === 1 ? -1 : 1 } : { k, d: -1 });
  const celdas = (x: X) => cols.map((c) => (
    <td key={c.k} className={`n ct ${c.color ? color(c.val(x), c.val(total)) : ""}`}><b>{c.txt(x)}</b>{c.peq && <small>{c.peq(x)}</small>}</td>
  ));
  const reel = (f: Fila, sub = false) => {
    const img = urlSegura(f.m.portada), link = urlSegura(f.m.permalink);
    const portada = img ? <img src={img} alt="" loading="lazy" /> : <span className="igph" />; // eslint-disable-line @next/next/no-img-element
    return (
      <span className={`crl${sub ? " sub" : ""}`}>
        {link ? <a href={link} target="_blank" rel="noreferrer" title="Ver el reel en Instagram" className="cver" onClick={(e) => e.stopPropagation()}>{portada}<i>▶</i></a> : portada}
        <span><b>{link ? <a href={link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{nombreReel(f)}</a> : nombreReel(f)}</b>
          <small>{diaCorto(f.m.publicado)} · {ctaDeFila(f)} · {editor && f.p ? (
            <select className="cidea" value={f.p.tema || ""} onClick={(e) => e.stopPropagation()} aria-label="Idea"
              onChange={(e) => { const id = f.p!.id; guardar({ id, tema: e.target.value }).then(() => aviso("Idea guardada"), (er) => aviso("No se pudo guardar: " + er.message)); }}>
              <option value="">{SIN}</option>{L.ideas.map((i) => <option key={i}>{i}</option>)}
            </select>) : f.p?.tema || SIN}</small></span>
      </span>
    );
  };
  const editarSeg = (f: Fila) => (dec === "seguidores" && editor ? <EditarSeg f={f} onGuardado={(seg, noSeg) => {
    setD((d) => d && { ...d, media: d.media.map((m) => (m.ig_media_id === f.m.ig_media_id ? { ...m, seg_reel: seg, alcance_no_seg: noSeg } : m)) });
    aviso("Seguidores guardados");
  }} onError={(e) => aviso("No se pudo guardar: " + e)} /> : null);
  const nombre = (g: Grupo) => (por === "reel" ? <>{reel(med.get(g.k)!)}{editarSeg(med.get(g.k)!)}</> : <><b>{abierto === g.k ? "▾ " : "▸ "}{g.k}</b><small>{g.filas.length} publicaciones{por === "cta" && dmPorCta.get(g.k) ? ` · +${dmPorCta.get(g.k)} piden por DM sin comentar` : ""}</small></>);

  return (
    <section className="view">
      <div className="hero"><h1>Contenidos</h1></div>

      <div className="cbar">
        <div className="seg" role="group" aria-label="Decisión">
          {DECISIONES.map(([k, t]) => <button key={k} type="button" aria-pressed={!stories && dec === k} onClick={() => cambiarDec(k)}>{t}</button>)}
          <button type="button" aria-pressed={stories} onClick={() => setStories(true)}>Stories</button>
        </div>
        {!stories && <label>Ver por <select value={por} onChange={(e) => { setPor(e.target.value as Por); setAbierto(null); setAbiertoSub(null); }}>{POR.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
      </div>
      {stories ? <TablaStories /> : <>
      <div className="cper"><span className="meta">{por === "personas" ? "Escribieron en" : "Publicados en"}</span><SelectorPeriodo valor={periodo} onCambio={cambiarPeriodo} onError={aviso} opciones={[30, 90, 180, 365]} /></div>
      {por !== "personas" && <p className="meta">{DECISIONES.find((d) => d[0] === dec)![2]} Colores frente a la media de la cuenta: verde igual o mejor, ámbar a partir de la mitad, rojo por debajo. Pulsa un encabezado para ordenar.</p>}

      {por === "personas" ? <Personas D={D} fs={fs} cs={cs} /> : <>
      <div className="ctw">
        <table className="ctab">
          <thead>
            <tr>
              <th>{POR.find((p) => p[0] === por)![1]}</th>
              {cols.map((c) => (
                <th key={c.k} className="n s" aria-sort={col.k === c.k ? (orden.d === 1 ? "ascending" : "descending") : "none"} onClick={() => pulsarCabecera(c.k)}>
                  {c.t}{col.k === c.k ? (orden.d === 1 ? " ↑" : " ↓") : ""}{c.sub && <small>{c.sub}</small>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordenar(grupos).map((g) => {
              const abre = abierto === g.k;
              return (
                <Fragment key={g.k}>
                  <tr className={`ktr${abre ? " on" : ""}`} onClick={() => setAbierto(abre ? null : g.k)}>
                    <td className="cn">{nombre(g)}</td>
                    {celdas(g)}
                  </tr>
                  {abre && por === "reel" && <tr className="cdet"><td colSpan={cols.length + 1}><Leads f={g.filas[0]} /></td></tr>}
                  {abre && por !== "reel" && ordenar(g.filas).map((f) => {
                    const abreSub = abiertoSub === f.m.ig_media_id;
                    return (
                      <Fragment key={f.m.ig_media_id}>
                        <tr className={`ksub${abreSub ? " on" : ""}`} onClick={() => setAbiertoSub(abreSub ? null : f.m.ig_media_id)}><td className="cn">{reel(f, true)}{editarSeg(f)}</td>{celdas(f)}</tr>
                        {abreSub && <tr className="cdet"><td colSpan={cols.length + 1}><Leads f={f} /></td></tr>}
                      </Fragment>
                    );
                  })}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr><td><b>Media de la cuenta</b><small>{fs.length} publicaciones</small></td>
              {cols.map((c) => <td key={c.k} className="n"><b>{c.txt(total)}</b>{c.peq && <small>{c.peq(total)}</small>}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
      </>}
      {sinClasificar > 0 && por !== "personas" && <p className="meta">{sinClasificar} de {fs.length} publicaciones no tienen idea asignada y salen como «{SIN}». Puedes elegirla en el desplegable de cada publicación; cuando conectemos la IA lo hará sola viendo el vídeo.</p>}
      <p className="meta">Alcance y views son los de Instagram. Cada reel cuenta solo a quien comentó su palabra después de publicarse. Sus pasos se miden en la conversación después de comentar y antes de su siguiente petición, así la agenda queda en el último reel antes de agendar. Quien escribe la palabra por DM sin comentar cuenta para su CTA, no para un reel. Las agendas salen por ahora del aviso de reserva en el chat; las ventas, cuando se conecte el CRM.</p>

      {por !== "personas" && <><h2 className="csub">¿Viral o vende?</h2><ViralVende fs={fs} /></>}

      <h2 className="csub">Setting</h2>
      <div className="cset">
        {set.map((s, i) => (
          <div key={s.p} className="cs">
            <span>{NOMBRE_PASO[s.p]}</span><b>{s.n}</b>
            <small>{i ? `${fPct(set[i - 1].n ? s.n / set[i - 1].n : null)} del paso anterior` : "en el periodo"}{s.horas != null ? ` · tardan ${horas(s.horas)}` : ""}</small>
          </div>
        ))}
      </div>
      <p className="meta">Todas las peticiones del periodo (comentarios y DM con palabra) y las conversaciones que empezaron por DM info, destacadas o el botón. «Tardan» es la mediana de tiempo desde el paso anterior.</p>
      </>}
    </section>
  );
}

function Leads({ f }: { f: Fila }) {
  if (!f.leads.length) return <p className="meta">Nadie ha comentado todavía la palabra de este reel.</p>;
  const fecha = (v: string | null) => (v ? diaCorto(v) : "");
  return (
    <table className="clt">
      <thead><tr><th>Persona</th>{PASOS.map((p) => <th key={p}>{NOMBRE_PASO[p]}</th>)}</tr></thead>
      <tbody>{[...f.leads].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).map((c) => (
        <tr key={c.k}>
          <td>{c.usuario ? <a href={`https://www.instagram.com/${encodeURIComponent(c.usuario)}/`} target="_blank" rel="noreferrer">@{c.usuario}</a> : "—"}</td>
          {PASOS.map((p) => { const v = fechaPaso(c, p); return <td key={p}>{v ? fecha(new Date(v).toISOString()) : ""}</td>; })}
        </tr>
      ))}</tbody>
      <caption>«Pide» = cuándo comentó la palabra. El resto de pasos, en su conversación después de comentar (si luego pidió por otro reel, lo siguiente cuenta para ese otro).</caption>
    </table>
  );
}

/** Cada punto es un reel: a la derecha, más views; arriba, más gente escribe por cada 1.000 de alcance. Líneas = medianas de la cuenta. */
function ViralVende({ fs }: { fs: Fila[] }) {
  const ps = fs.filter((f) => f.views && f.alcance).map((f) => ({ f, x: f.views!, y: por1000(f.n.resp, f.alcance) ?? 0 }));
  if (ps.length < 3) return <p className="meta">Faltan reels con datos.</p>;
  const mediana = (v: number[]) => { const o = [...v].sort((a, b) => a - b); return o[Math.floor(o.length / 2)]; };
  const mx = mediana(ps.map((p) => p.x)), my = mediana(ps.map((p) => p.y));
  const lx = (v: number) => Math.log10(Math.max(v, 1));
  const x0 = Math.min(...ps.map((p) => lx(p.x))), x1 = Math.max(...ps.map((p) => lx(p.x))) || 1;
  const y1 = Math.max(...ps.map((p) => p.y), my * 2) || 1;
  const W = 640, H = 260, m = 28;
  const X = (v: number) => m + ((lx(v) - x0) / (x1 - x0 || 1)) * (W - 2 * m), Y = (v: number) => H - m - (Math.min(v, y1) / y1) * (H - 2 * m);
  const vende = (y: number) => y > 0 && y >= my;
  const zona = (p: { x: number; y: number }) => (p.x >= mx ? (vende(p.y) ? "verde" : "ambar") : vende(p.y) ? "azul" : "gris");
  return (
    <>
      <svg className="cvv" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Views frente a conversaciones por reel">
        <line x1={X(mx)} x2={X(mx)} y1={m / 2} y2={H - m} /><line x1={m} x2={W - m / 2} y1={Y(my)} y2={Y(my)} />
        <text x={W - m} y={m / 2 + 8} textAnchor="end">Viral y vende: repetir</text>
        <text x={W - m} y={H - m - 6} textAnchor="end">Viral sin conversaciones</text>
        <text x={m + 4} y={m / 2 + 8}>Vende sin alcance: impulsar con anuncios</text>
        <text x={W / 2} y={H - 6} textAnchor="middle">Views →</text>
        <text x={10} y={H / 2} transform={`rotate(-90 10 ${H / 2})`} textAnchor="middle">Conversaciones por 1.000 →</text>
        {ps.map((p) => {
          const link = urlSegura(p.f.m.permalink);
          const c = <circle cx={X(p.x)} cy={Y(p.y)} r={5} className={zona(p)}><title>{`${nombreReel(p.f)}\n${igNum(p.x)} views · ${p.f.n.resp} conversaciones (${n1000(p.y)} por 1.000)`}</title></circle>;
          return link ? <a key={p.f.m.ig_media_id} href={link} target="_blank" rel="noreferrer">{c}</a> : <g key={p.f.m.ig_media_id}>{c}</g>;
        })}
      </svg>
      <p className="meta">Cada punto es un reel publicado en el periodo (pulsa para abrirlo). Las líneas son las medianas de la cuenta.</p>
    </>
  );
}

/** Personas: cada petición del periodo (comentario o DM con palabra) y cada conversación que empezó por otro origen, con sus pasos. */
function Personas({ D, fs, cs }: { D: DatosContenidos; fs: Fila[]; cs: Contacto[] }) {
  const [q, setQ] = useState("");
  const [max, setMax] = useState(100);
  const [orden, setOrden] = useState<{ k: Paso; d: 1 | -1 }>({ k: "conv", d: -1 });
  const media = useMemo(() => new Map(D.media.map((m) => [m.ig_media_id, m])), [D]);
  const fila = useMemo(() => new Map(fs.map((f) => [f.m.ig_media_id, f])), [fs]);
  const [solo, setSolo] = useState<"" | "agenda" | "venta">("");
  // Recorrido: todos los reels que comentó la persona (en cualquier fecha) hasta esta petición.
  const recorrido = useMemo(() => {
    const m = new Map<string, { id: string; at: number }[]>();
    for (const p of D.peticiones) if (p.ig_media_id) m.set(p.conv_id, [...(m.get(p.conv_id) ?? []), { id: p.ig_media_id, at: Date.parse(p.at) }]);
    for (const v of m.values()) v.sort((x, y) => x.at - y.at);
    return m;
  }, [D]);
  const t = q.trim().toLowerCase().replace(/^@/, "");
  const filas = cs.filter((c) => (!t || (c.usuario ?? "").toLowerCase().includes(t)) && (!solo || fechaPaso(c, solo) != null));
  const ord = [...filas].sort((x, y) => {
    const fx = fechaPaso(x, orden.k), fy = fechaPaso(y, orden.k);
    if (fx == null && fy == null) return 0;
    if (fx == null) return 1;
    if (fy == null) return -1;
    return (fx - fy) * orden.d;
  });
  const th = (k: Paso) => (
    <th key={k} className="s" aria-sort={orden.k === k ? (orden.d === 1 ? "ascending" : "descending") : "none"} onClick={() => setOrden(orden.k === k ? { k, d: orden.d === 1 ? -1 : 1 } : { k, d: -1 })}>
      {NOMBRE_PASO[k]}{orden.k === k ? (orden.d === 1 ? " ↑" : " ↓") : ""}
    </th>
  );
  const n = (p: Paso) => filas.filter((x) => fechaPaso(x, p) != null).length;
  const ORIGEN: Record<string, string> = { reels: "Comentó en reel", "dm-palabra": "Palabra por DM" };
  const pub = (c: Contacto) => {
    const hasta = Date.parse(c.at) + 60_000;
    const rs = (recorrido.get(c.conv_id) ?? []).filter((x) => x.at <= hasta);
    if (!rs.length) return <small>—</small>;
    const ver = rs.slice(-6);
    return (
      <span className="cpubs">
        {rs.length > 6 && <small>+{rs.length - 6}</small>}
        {ver.map((x, i) => {
          const m = media.get(x.id), img = urlSegura(m?.portada ?? null), link = urlSegura(m?.permalink ?? null), f = fila.get(x.id);
          const tit = `${f ? nombreReel(f) : (m?.caption ?? "").split("\n")[0].slice(0, 80)}\nComentó el ${diaCorto(new Date(x.at).toISOString())}`;
          const pic = img ? <img src={img} alt="" loading="lazy" /> : <span className="igph" />; // eslint-disable-line @next/next/no-img-element
          const cls = x.id === c.ig_media_id && i === ver.length - 1 ? "actual" : "";
          return link ? <a key={x.id + x.at} href={link} target="_blank" rel="noreferrer" title={tit} className={cls}>{pic}</a> : <span key={x.id + x.at} title={tit} className={cls}>{pic}</span>;
        })}
      </span>
    );
  };
  return (
    <>
      <div className="cbar">
        <input type="search" placeholder="Buscar @usuario" aria-label="Buscar persona" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Filtrar" value={solo} onChange={(e) => setSolo(e.target.value as "" | "agenda" | "venta")}>
          <option value="">Todas</option><option value="agenda">Solo las que agendan</option><option value="venta">Solo las que compran</option>
        </select>
        <span className="meta">{filas.length} peticiones · {n("resp")} responden · {n("prop")} propuesta · {n("agenda")} agendan · {n("venta")} compran</span>
      </div>
      <div className="ctw">
        <table className="ctab cper2">
          <thead><tr><th>Persona</th><th>Origen</th><th>Reels que ha comentado</th>{PASOS.map(th)}</tr></thead>
          <tbody>{ord.slice(0, max).map((c) => (
            <tr key={c.k}>
              <td className="cn">{c.usuario ? <a href={`https://www.instagram.com/${encodeURIComponent(c.usuario)}/`} target="_blank" rel="noreferrer"><b>@{c.usuario}</b></a> : "—"}</td>
              <td>{(c.origen === "reels" || c.origen === "dm-palabra" ? ORIGEN[c.origen] : nombreOrigen(c.origen))}{c.cta ? <small>{c.cta}</small> : null}</td>
              <td>{pub(c)}</td>
              {PASOS.map((p) => { const v = fechaPaso(c, p); return <td key={p}>{v ? diaCorto(new Date(v).toISOString()) : ""}</td>; })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {ord.length > max && <button type="button" className="btn" onClick={() => setMax(max + 200)}>Ver más ({ord.length - max} restantes)</button>}
      <p className="meta">Una fila por petición: si una persona comentó en dos reels, sale dos veces, cada una con lo que pasó después. «Pide» es la fecha del comentario o del primer mensaje. «Reels que ha comentado»: todo el contenido que consumió hasta esa petición, del más antiguo al más reciente; el de borde amarillo es el de esta petición, al que van su llamada y su agenda. Pulsa una portada para ver el reel.</p>
    </>
  );
}

/** Apuntar a mano los seguidores que trajo un reel y su alcance a no seguidores (se ven en las estadísticas del reel en Instagram). */
function EditarSeg({ f, onGuardado, onError }: { f: Fila; onGuardado: (seg: number | null, noSeg: number | null) => void; onError: (e: string) => void }) {
  const [seg, setSeg] = useState(f.seg == null ? "" : String(f.seg));
  const [noSeg, setNoSeg] = useState(f.noSeg == null ? "" : String(f.noSeg));
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.round(Number(v.replace(/\./g, "").replace(",", ".")))));
  const guardar = () => {
    const a = num(seg), b = num(noSeg);
    if ((a != null && isNaN(a)) || (b != null && isNaN(b))) { onError("pon solo números"); return; }
    if (a === f.seg && b === f.noSeg) return;
    guardarSeguidoresReel(f.m.ig_media_id, a, b).then(() => onGuardado(a, b), (e) => onError(e.message));
  };
  const [leyendo, setLeyendo] = useState(false);
  const captura = (files: FileList | null) => {
    if (!files?.length) return;
    setLeyendo(true);
    leerCapturaReel(f.m.ig_media_id, [...files]).then((r) => {
      const a = r.seguidores ?? f.seg, b = r.alcance_no_seg ?? f.noSeg;
      setSeg(a == null ? "" : String(a)); setNoSeg(b == null ? "" : String(b));
      onGuardado(a, b);
    }, (e) => onError(e.message)).finally(() => setLeyendo(false));
  };
  return (
    <span className="cseg" onClick={(e) => e.stopPropagation()}>
      <label className="ccap" title="Sube una o varias capturas de las estadísticas del reel: la IA lee los números y los guarda">
        {leyendo ? "Leyendo…" : "📷 Subir captura"}
        <input type="file" accept="image/*" multiple hidden disabled={leyendo} onChange={(e) => { captura(e.target.files); e.target.value = ""; }} />
      </label>
      <label>Seguidores <input inputMode="numeric" value={seg} onChange={(e) => setSeg(e.target.value)} onBlur={guardar} onKeyDown={(e) => e.key === "Enter" && guardar()} /></label>
      <label>Alcance no seguidores <input inputMode="numeric" value={noSeg} onChange={(e) => setNoSeg(e.target.value)} onBlur={guardar} onKeyDown={(e) => e.key === "Enter" && guardar()} /></label>
    </span>
  );
}
