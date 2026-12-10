"use client";
// Pestaña Contenidos: la base de datos para decidir qué mensajes repetir, qué reels impulsar y qué formatos funcionan.
// Todo sale solo de Instagram (alcance, views, comentarios) y de las conversaciones (quién escribe por cada reel).
import { Fragment, useEffect, useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import { cargarContenidos, type DatosContenidos, type Toque } from "../../datos/contenidos";
import { agrupar, color, fechaPaso, filas as calcFilas, NOMBRE_PASO, PASOS, por1000, resumen, setting, type Fila, type Grupo, type Paso } from "../../logica/contenidos";
import { rango, type Periodo } from "../../logica/perfil";
import { SelectorPeriodo, guardarPeriodo, periodoGuardado } from "../../componentes/SelectorPeriodo";
import { diaCorto, euros, fPct, igNum, urlSegura } from "../../logica/formato";

type Decision = "conversion" | "atencion" | "impacto";
type Por = "idea" | "reel" | "cta" | "personas";
const DECISIONES: [Decision, string, string][] = [
  ["conversion", "Conversión", "De cada idea o reel: cuántas personas inician conversación (comentan la palabra o la escriben por DM) sobre el alcance, cuántas responden al primer mensaje, cuántas agendan y cuántas compran."],
  ["atencion", "Qué atrae atención", "Views en orgánico. En grupos se usa la mediana (el reel típico), para que un viral no lo tape todo."],
  ["impacto", "Impacto", "Views ÷ alcance: cuántas veces lo ve cada persona alcanzada. Útil en contenido de autoridad y conexión."],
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

type X = Grupo | Fila;
const esGrupo = (x: X): x is Grupo => "filas" in x;
const viewsTipicas = (x: X) => (esGrupo(x) ? x.medianaViews : x.views);
/** Columna de la tabla: valor para ordenar y colorear, texto grande y texto pequeño. */
type Col = { k: string; t: string; sub?: string; val: (x: X) => number | null; txt: (x: X) => string; peq?: (x: X) => string; color?: boolean };
const ALCANCE: Col = { k: "alcance", t: "Alcance", sub: "cuentas alcanzadas", val: (x) => x.alcance ?? null, txt: (x) => igNum(x.alcance || null) };
const COLS: Record<Decision, Col[]> = {
  conversion: [
    ALCANCE,
    { k: "com", t: "Inician conversación", sub: "comentan o escriben la palabra · % del alcance", color: true, val: (x) => div(x.n.conv, x.alcance), txt: (x) => fPct(div(x.n.conv, x.alcance)), peq: (x) => `${x.porComentario} comentan · ${x.porDm} por DM` },
    { k: "conv", t: "Conversaciones", sub: "responden · % de los que inician", color: true, val: (x) => div(x.n.resp, x.n.conv), txt: (x) => String(x.n.resp), peq: (x) => fPct(div(x.n.resp, x.n.conv)) },
    { k: "agenda", t: "Agendas", sub: "% de conversaciones", color: true, val: (x) => div(x.n.agenda, x.n.resp), txt: (x) => String(x.n.agenda), peq: (x) => fPct(div(x.n.agenda, x.n.resp)) },
    { k: "venta", t: "Ventas", sub: "% de agendas", color: true, val: (x) => div(x.n.venta, x.n.agenda), txt: (x) => String(x.n.venta), peq: (x) => (x.n.venta ? `${fPct(div(x.n.venta, x.n.agenda))} · ${euros(x.importe)}` : fPct(div(x.n.venta, x.n.agenda))) },
  ],
  atencion: [
    ALCANCE,
    { k: "views", t: "Views", sub: "en grupos, la del reel típico", color: true, val: viewsTipicas, txt: (x) => igNum(viewsTipicas(x)) },
    { k: "vtot", t: "Views totales", val: (x) => x.views, txt: (x) => igNum(x.views) },
  ],
  impacto: [
    ALCANCE,
    { k: "views", t: "Views", val: (x) => x.views, txt: (x) => igNum(x.views) },
    { k: "impacto", t: "Views ÷ alcance", color: true, val: (x) => x.impacto, txt: (x) => veces(x.impacto) },
  ],
};
const ORDEN_DEF: Record<Decision, string> = { conversion: "conv", atencion: "views", impacto: "impacto" };

export function VistaContenidos() {
  const { sesion, piezas, aviso, editor, L, guardar } = useMarketing();
  const [D, setD] = useState<DatosContenidos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoGuardado(CLAVE_PERIODO, { dias: 90 }));
  const [dec, setDec] = useState<Decision>("conversion");
  const [por, setPor] = useState<Por>("idea");
  const [orden, setOrden] = useState<{ k: string; d: 1 | -1 }>({ k: "conv", d: -1 });
  const [abierto, setAbierto] = useState<string | null>(null);
  const [abiertoSub, setAbiertoSub] = useState<string | null>(null);

  useEffect(() => { cargarContenidos(sesion.empresaId).then(setD, (e) => setError(String(e.message ?? e))); }, [sesion.empresaId]);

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
  const set = useMemo(() => (D ? setting(D.leads.filter((l) => l.fuente !== "bienvenida"), r.a, r.b) : []), [D, r]);
  const med = useMemo(() => new Map(fs.map((f) => [f.m.ig_media_id, f])), [fs]);

  if (error) return <section className="view"><div className="empty">No se pudieron cargar los contenidos: {error}</div></section>;
  if (!D) return <section className="view"><div className="empty">Cargando contenidos…</div></section>;

  const cambiarDec = (d: Decision) => { setDec(d); setOrden({ k: ORDEN_DEF[d], d: -1 }); };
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
  const nombre = (g: Grupo) => (por === "reel" ? reel(med.get(g.k)!) : <><b>{abierto === g.k ? "▾ " : "▸ "}{g.k}</b><small>{g.filas.length} publicaciones</small></>);

  return (
    <section className="view">
      <div className="hero"><h1>Contenidos</h1></div>

      <div className="cbar">
        <div className="seg" role="group" aria-label="Decisión">
          {DECISIONES.map(([k, t]) => <button key={k} type="button" aria-pressed={dec === k} onClick={() => cambiarDec(k)}>{t}</button>)}
        </div>
        <label>Ver por <select value={por} onChange={(e) => { setPor(e.target.value as Por); setAbierto(null); setAbiertoSub(null); }}>{POR.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      </div>
      <div className="cper"><span className="meta">{por === "personas" ? "Escribieron en" : "Publicados en"}</span><SelectorPeriodo valor={periodo} onCambio={cambiarPeriodo} onError={aviso} opciones={[30, 90, 180, 365]} /></div>
      {por !== "personas" && <p className="meta">{DECISIONES.find((d) => d[0] === dec)![2]} Colores frente a la media de la cuenta: verde igual o mejor, ámbar a partir de la mitad, rojo por debajo. Pulsa un encabezado para ordenar.</p>}

      {por === "personas" ? <Personas D={D} fs={fs} a={r.a} b={r.b} /> : <>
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
                        <tr className={`ksub${abreSub ? " on" : ""}`} onClick={() => setAbiertoSub(abreSub ? null : f.m.ig_media_id)}><td className="cn">{reel(f, true)}</td>{celdas(f)}</tr>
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
      <p className="meta">Alcance y views son los de Instagram. «Por DM» = escribió la palabra por privado sin comentar: se asigna al último reel que pedía esa palabra (60 días como máximo). Atribución: la respuesta, la agenda y la venta van al último reel por el que escribió antes de ese paso. Las agendas salen por ahora del aviso de reserva en el chat; las ventas, cuando se conecte el CRM.</p>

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
      <p className="meta">Todas las conversaciones que empezaron en el periodo (menos las que abrimos nosotros con la bienvenida). «Tardan» es la mediana de tiempo desde el paso anterior.</p>
    </section>
  );
}

function Leads({ f }: { f: Fila }) {
  if (!f.leads.length) return <p className="meta">Nadie ha escrito todavía por este reel.</p>;
  const fecha = (v: string | null) => (v ? diaCorto(v) : "");
  return (
    <table className="clt">
      <thead><tr><th>Persona</th>{PASOS.map((p) => <th key={p}>{NOMBRE_PASO[p]}</th>)}<th>Reels</th></tr></thead>
      <tbody>{f.leads.sort((a, b) => Date.parse(b.l.primer_at) - Date.parse(a.l.primer_at)).map(({ l, pasos, toques }) => (
        <tr key={l.conv_id}>
          <td>{l.usuario ? <a href={`https://www.instagram.com/${encodeURIComponent(l.usuario)}/`} target="_blank" rel="noreferrer">@{l.usuario}</a> : "—"}</td>
          <td>{fecha(l.primer_at)}</td>
          <td>{fecha(l.respuesta_at)}</td>
          <td>{fecha(l.propuesta_at)}</td>
          <td>{fecha(l.enlace_at)}</td>
          <td className={pasos.includes("agenda") ? "" : "otro"}>{fecha(l.agenda_at ?? l.agenda_aviso_at)}</td>
          <td className={pasos.includes("venta") ? "" : "otro"}>{fecha(l.venta_at)}</td>
          <td>{toques > 1 ? `${toques} reels` : "solo este"}</td>
        </tr>
      ))}</tbody>
      <caption>En gris, pasos que se atribuyen a otro reel (escribió después por otro).</caption>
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

/** Personas: cada una que comentó o escribió en el periodo, con la fecha de cada paso y las publicaciones por las que llegó. */
function Personas({ D, fs, a, b }: { D: DatosContenidos; fs: Fila[]; a: number; b: number }) {
  const [q, setQ] = useState("");
  const [max, setMax] = useState(100);
  const [orden, setOrden] = useState<{ k: string; d: 1 | -1 }>({ k: "conv", d: -1 });
  const media = useMemo(() => new Map(D.media.map((m) => [m.ig_media_id, m])), [D]);
  const piezaDe = useMemo(() => new Map(fs.map((f) => [f.m.ig_media_id, f])), [fs]);
  const filas = useMemo(() => {
    const toques = new Map<string, Toque[]>();
    for (const t of D.toques) toques.set(t.conv_id, [...(toques.get(t.conv_id) ?? []), t]);
    const t = q.trim().toLowerCase().replace(/^@/, "");
    return D.leads.filter((l) => l.fuente !== "bienvenida" && (() => { const x = Date.parse(l.primer_at); return x >= a && x < b; })() && (!t || (l.usuario ?? "").toLowerCase().includes(t)))
      .map((l) => ({ l, ts: [...new Map((toques.get(l.conv_id) ?? []).sort((x, y) => Date.parse(x.at) - Date.parse(y.at)).map((x) => [x.ig_media_id, x])).values()] }));
  }, [D, a, b, q]);
  const PASO_K: Record<string, Paso> = { conv: "conv", resp: "resp", prop: "prop", enlace: "enlace", agenda: "agenda", venta: "venta" };
  const ord = [...filas].sort((x, y) => {
    if (orden.k === "reels") return (x.ts.length - y.ts.length) * orden.d;
    if (orden.k === "importe") return ((Number(x.l.importe) || 0) - (Number(y.l.importe) || 0)) * orden.d;
    const fx = fechaPaso(x.l, PASO_K[orden.k]), fy = fechaPaso(y.l, PASO_K[orden.k]);
    if (fx == null && fy == null) return 0;
    if (fx == null) return 1;
    if (fy == null) return -1;
    return (fx - fy) * orden.d;
  });
  const th = (k: string, t: string) => (
    <th key={k} className="s" aria-sort={orden.k === k ? (orden.d === 1 ? "ascending" : "descending") : "none"} onClick={() => setOrden(orden.k === k ? { k, d: orden.d === 1 ? -1 : 1 } : { k, d: -1 })}>
      {t}{orden.k === k ? (orden.d === 1 ? " ↑" : " ↓") : ""}
    </th>
  );
  const fecha = (v: string | null) => (v ? diaCorto(v) : "");
  const n = (p: Paso) => filas.filter((x) => fechaPaso(x.l, p) != null).length;
  const ORIGEN: Record<string, string> = { reels: "Reel", anclados: "Reel anclado", dm: "DM info", destacadas: "Destacada", stories: "Story", boton: "Botón", otros: "Otros" };
  return (
    <>
      <div className="cbar">
        <input type="search" placeholder="Buscar @usuario" aria-label="Buscar persona" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="meta">{filas.length} personas · {n("resp")} responden · {n("agenda")} agendan · {n("venta")} compran</span>
      </div>
      <div className="ctw">
        <table className="ctab cper2">
          <thead><tr><th>Persona</th><th>Origen</th>{th("reels", "Publicaciones")}{th("conv", "Escribe")}{th("resp", "Responde")}{th("prop", "Propuesta")}{th("enlace", "Enlace")}{th("agenda", "Agenda")}{th("venta", "Compra")}{th("importe", "Importe")}</tr></thead>
          <tbody>{ord.slice(0, max).map(({ l, ts }) => (
            <tr key={l.conv_id}>
              <td className="cn">{l.usuario ? <a href={`https://www.instagram.com/${encodeURIComponent(l.usuario)}/`} target="_blank" rel="noreferrer"><b>@{l.usuario}</b></a> : "—"}</td>
              <td>{ORIGEN[l.fuente] ?? l.fuente}{l.subtipo ? <small>{l.subtipo}</small> : null}</td>
              <td><span className="cpubs">{ts.slice(-4).map((t, i) => {
                const m = media.get(t.ig_media_id), img = urlSegura(m?.portada ?? null), link = urlSegura(m?.permalink ?? null), f = piezaDe.get(t.ig_media_id);
                const tit = `${f ? nombreReel(f) : (m?.caption ?? "").slice(0, 60)}\n${t.via === "comentario" ? "Comentó" : "Escribió por DM"} el ${diaCorto(t.at)}${i === Math.min(ts.length, 4) - 1 ? " (el último antes de agendar cuenta para la agenda)" : ""}`;
                const pic = img ? <img src={img} alt="" loading="lazy" /> : <span className="igph" />; // eslint-disable-line @next/next/no-img-element
                return link ? <a key={t.ig_media_id} href={link} target="_blank" rel="noreferrer" title={tit} className={t.via}>{pic}</a> : <span key={t.ig_media_id} title={tit} className={t.via}>{pic}</span>;
              })}{ts.length > 4 && <small>+{ts.length - 4}</small>}{!ts.length && <small>—</small>}</span></td>
              <td>{fecha(l.primer_at)}</td><td>{fecha(l.respuesta_at)}</td><td>{fecha(l.propuesta_at)}</td><td>{fecha(l.enlace_at)}</td>
              <td>{fecha(l.agenda_at ?? l.agenda_aviso_at)}</td><td>{fecha(l.venta_at)}</td><td className="n">{l.importe ? euros(Number(l.importe)) : ""}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {ord.length > max && <button type="button" className="btn" onClick={() => setMax(max + 200)}>Ver más ({ord.length - max} restantes)</button>}
      <p className="meta">Personas que empezaron a escribir en el periodo (sin las conversaciones que abrimos nosotros con la bienvenida). Publicaciones: las portadas por las que comentó (borde amarillo) o escribió la palabra por DM; pulsa para ver el reel.</p>
    </>
  );
}
