"use client";
// Pestaña Contenidos: la base de datos para decidir qué mensajes repetir, qué reels impulsar y qué formatos funcionan.
// Todo sale solo de Instagram (alcance, views, comentarios) y de las conversaciones (quién escribe por cada reel).
import { Fragment, useEffect, useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import { cargarContenidos, type DatosContenidos } from "../../datos/contenidos";
import {
  agrupar, color, filas as calcFilas, NOMBRE_PASO, PASOS, ordenVenta, por1000, resumen, setting, type Fila, type Grupo,
} from "../../logica/contenidos";
import { diaCorto, euros, fPct, igNum, urlSegura } from "../../logica/formato";

type Decision = "venta" | "atencion" | "impacto";
type Por = "reel" | "idea" | "estilo";
const DECISIONES: [Decision, string, string][] = [
  ["venta", "Qué vende", "Qué mensajes y reels traen conversaciones, agendas y ventas por cada 1.000 de alcance."],
  ["atencion", "Qué atrae atención", "Views en orgánico. En grupos se usa la mediana (el reel típico), para que un viral no lo tape todo."],
  ["impacto", "Impacto", "Views ÷ alcance: cuántas veces lo ve cada persona alcanzada. Útil en contenido de autoridad y conexión."],
];
const POR: [Por, string][] = [["idea", "Idea"], ["estilo", "Gancho (formato)"], ["reel", "Reel"]];
const PERIODOS = [30, 90, 180, 365];
const SIN = "(sin clasificar)";

const clave = (por: Por) => (f: Fila): string[] =>
  por === "idea" ? [f.p?.tema || SIN] : por === "estilo" ? [f.p?.estilo || SIN] : [f.m.ig_media_id];

const nombreReel = (f: Fila) => f.p?.titulo || (f.m.caption ?? "").split("\n").find((l) => l.trim())?.slice(0, 80) || "Publicación";
const n1000 = (v: number | null) => (v == null ? "—" : v >= 10 ? Math.round(v).toString() : v.toFixed(v >= 1 ? 1 : 2).replace(".", ","));
const horas = (h: number | null) => (h == null ? "" : h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} días`);

export function VistaContenidos() {
  const { sesion, piezas } = useMarketing();
  const [D, setD] = useState<DatosContenidos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dias, setDias] = useState(90);
  const [dec, setDec] = useState<Decision>("venta");
  const [por, setPor] = useState<Por>("idea");
  const [abierto, setAbierto] = useState<string | null>(null);

  useEffect(() => { cargarContenidos(sesion.empresaId).then(setD, (e) => setError(String(e.message ?? e))); }, [sesion.empresaId]);

  const [ahora] = useState(() => Date.now());
  const desde = ahora - dias * 864e5;
  const fs = useMemo(() => (D ? calcFilas(D, piezas, desde) : []), [D, piezas, desde]);
  const total = useMemo(() => resumen("Cuenta", fs), [fs]);
  const sinClasificar = fs.filter((f) => !f.p?.tema).length;
  const grupos = useMemo(() => {
    const g = agrupar(fs, clave(por));
    if (dec === "venta") return g.sort(ordenVenta);
    if (dec === "atencion") return g.sort((a, b) => (b.medianaViews ?? -1) - (a.medianaViews ?? -1));
    return g.sort((a, b) => (b.impacto ?? -1) - (a.impacto ?? -1));
  }, [fs, por, dec]);
  const set = useMemo(() => (D ? setting(D.leads.filter((l) => l.fuente !== "bienvenida"), desde) : []), [D, desde]);
  const med = useMemo(() => new Map(fs.map((f) => [f.m.ig_media_id, f])), [fs]);

  if (error) return <section className="view"><div className="empty">No se pudieron cargar los contenidos: {error}</div></section>;
  if (!D) return <section className="view"><div className="empty">Cargando contenidos…</div></section>;

  // Medias de la cuenta para los colores.
  const M = {
    conv: por1000(total.n.conv, total.alcance), agenda: por1000(total.n.agenda, total.alcance), venta: por1000(total.n.venta, total.alcance),
    views: total.medianaViews, impacto: total.impacto,
  };
  const celda = (v: number | null, media: number | null, txt: string, sub?: string) => (
    <td className={`n ct ${color(v, media)}`}><b>{txt}</b>{sub && <small>{sub}</small>}</td>
  );
  const nombre = (g: Grupo) => {
    if (por !== "reel") return <><b>{g.k}</b><small>{g.filas.length} publicaciones</small></>;
    const f = med.get(g.k)!, img = urlSegura(f.m.portada), link = urlSegura(f.m.permalink);
    return (
      <span className="crl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img ? <img src={img} alt="" loading="lazy" /> : <span className="igph" />}
        <span><b>{nombreReel(f)}</b><small>{diaCorto(f.m.publicado)} · {f.p?.tema || SIN}{f.p?.formato ? " · " + f.p.formato : ""}{link && <> · <a href={link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>ver</a></>}</small></span>
      </span>
    );
  };

  return (
    <section className="view">
      <div className="hero"><h1>Contenidos</h1></div>

      <div className="cbar">
        <div className="seg" role="group" aria-label="Decisión">
          {DECISIONES.map(([k, t]) => <button key={k} type="button" aria-pressed={dec === k} onClick={() => setDec(k)}>{t}</button>)}
        </div>
        <label>Ver por <select value={por} onChange={(e) => { setPor(e.target.value as Por); setAbierto(null); }}>{POR.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label>Publicados en <select value={dias} onChange={(e) => setDias(Number(e.target.value))}>{PERIODOS.map((d) => <option key={d} value={d}>los últimos {d} días</option>)}</select></label>
      </div>
      <p className="meta">{DECISIONES.find((d) => d[0] === dec)![2]} Colores frente a la media de la cuenta: verde igual o mejor, ámbar a partir de la mitad, rojo por debajo.</p>

      <div className="ctw">
          <table className="ctab">
            <thead>
              <tr>
                <th>{POR.find((p) => p[0] === por)![1]}</th>
                <th className="n">Alcance</th>
                {dec === "venta" && <><th className="n">Escriben<small>por 1.000</small></th><th className="n">Agendan<small>por 1.000</small></th><th className="n">Compran<small>por 1.000</small></th></>}
                {dec === "atencion" && <th className="n">{por === "reel" ? "Views" : "Views del reel típico"}</th>}
                {dec === "impacto" && <th className="n">Views ÷ alcance</th>}
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => {
                const abre = abierto === g.k;
                return (
                  <Fragment key={g.k}>
                    <tr className={`ktr${abre ? " on" : ""}`} onClick={() => setAbierto(abre ? null : g.k)}>
                      <td className="cn">{nombre(g)}</td>
                      <td className="n">{igNum(g.alcance || null)}</td>
                      {dec === "venta" && <>
                        {celda(por1000(g.n.conv, g.alcance), M.conv, n1000(por1000(g.n.conv, g.alcance)), `${g.n.conv} personas`)}
                        {celda(por1000(g.n.agenda, g.alcance), M.agenda, n1000(por1000(g.n.agenda, g.alcance)), `${g.n.agenda} agendas`)}
                        {celda(por1000(g.n.venta, g.alcance), M.venta, n1000(por1000(g.n.venta, g.alcance)), g.n.venta ? `${g.n.venta} · ${euros(g.importe)}` : "0 ventas")}
                      </>}
                      {dec === "atencion" && celda(por === "reel" ? g.views : g.medianaViews, M.views, igNum(por === "reel" ? g.views : g.medianaViews))}
                      {dec === "impacto" && celda(g.impacto, M.impacto, g.impacto == null ? "—" : g.impacto.toFixed(2).replace(".", ",") + "×")}
                    </tr>
                    {abre && <tr className="cdet"><td colSpan={5}><Detalle g={g} por={por} /></td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr><td><b>Media de la cuenta</b><small>{fs.length} publicaciones</small></td><td className="n">{igNum(total.alcance || null)}</td>
                {dec === "venta" && <><td className="n">{n1000(M.conv)}</td><td className="n">{n1000(M.agenda)}</td><td className="n">{n1000(M.venta)}</td></>}
                {dec === "atencion" && <td className="n">{igNum(M.views)}</td>}
                {dec === "impacto" && <td className="n">{M.impacto == null ? "—" : M.impacto.toFixed(2).replace(".", ",") + "×"}</td>}
              </tr>
            </tfoot>
          </table>
        </div>
      {sinClasificar > 0 && <p className="meta">{sinClasificar} de {fs.length} publicaciones no tienen idea asignada (no están enlazadas a una ficha del calendario). Salen como «{SIN}».</p>}
      <p className="meta">Atribución: «Escriben» cuenta en cada reel por el que escribió la persona (comentando su palabra o escribiéndola por DM). Respuesta, propuesta, agenda y venta van al último reel por el que escribió antes de ese paso. Las agendas salen por ahora del aviso de reserva en el chat; las ventas, cuando se conecte el CRM.</p>

      <h2 className="csub">¿Viral o vende?</h2>
      <ViralVende fs={fs} />

      <h2 className="csub">Setting</h2>
      <div className="cset">
        {set.map((s, i) => (
          <div key={s.p} className="cs">
            <span>{NOMBRE_PASO[s.p]}</span><b>{s.n}</b>
            <small>{i ? `${fPct(set[i - 1].n ? s.n / set[i - 1].n : null)} del paso anterior` : `en los últimos ${dias} días`}{s.horas != null ? ` · tardan ${horas(s.horas)}` : ""}</small>
          </div>
        ))}
      </div>
      <p className="meta">Todas las conversaciones que empezaron en el periodo (menos las que abrimos nosotros con la bienvenida). «Tardan» es la mediana de tiempo desde el paso anterior.</p>
    </section>
  );
}

function Detalle({ g, por }: { g: Grupo; por: Por }) {
  if (por !== "reel") {
    const fs = [...g.filas].sort(ordenVenta).slice(0, 12);
    return (
      <div className="cdl">{fs.map((f) => (
        <div key={f.m.ig_media_id} className="cdi">
          <b>{nombreReel(f)}</b>
          <small>{diaCorto(f.m.publicado)} · {igNum(f.alcance)} alcance · {igNum(f.views)} views · {f.n.conv} escriben · {f.n.agenda} agendan · {f.n.venta} compran</small>
        </div>
      ))}{g.filas.length > 12 && <small>…y {g.filas.length - 12} más (cambia a «Ver por Reel» para verlas todas).</small>}</div>
    );
  }
  const f = g.filas[0];
  if (!f.leads.length) return <p className="meta">Nadie ha escrito todavía por este reel.</p>;
  const fecha = (v: string | null) => (v ? diaCorto(v) : "");
  return (
    <table className="clt">
      <thead><tr><th>Persona</th>{PASOS.map((p) => <th key={p}>{NOMBRE_PASO[p]}</th>)}<th>Reels</th></tr></thead>
      <tbody>{f.leads.sort((a, b) => Date.parse(b.l.primer_at) - Date.parse(a.l.primer_at)).map(({ l, pasos, toques }) => (
        <tr key={l.conv_id}>
          <td>{l.usuario ? "@" + l.usuario : "—"}</td>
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
  const ps = fs.filter((f) => f.views && f.alcance).map((f) => ({ f, x: f.views!, y: por1000(f.n.conv, f.alcance) ?? 0 }));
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
        <text x={10} y={H / 2} transform={`rotate(-90 10 ${H / 2})`} textAnchor="middle">Escriben por 1.000 →</text>
        {ps.map((p) => {
          const link = urlSegura(p.f.m.permalink);
          const c = <circle cx={X(p.x)} cy={Y(p.y)} r={5} className={zona(p)}><title>{`${nombreReel(p.f)}\n${igNum(p.x)} views · ${p.f.n.conv} escriben (${n1000(p.y)} por 1.000)`}</title></circle>;
          return link ? <a key={p.f.m.ig_media_id} href={link} target="_blank" rel="noreferrer">{c}</a> : <g key={p.f.m.ig_media_id}>{c}</g>;
        })}
      </svg>
      <p className="meta">Cada punto es un reel publicado en el periodo (pulsa para abrirlo). Las líneas son las medianas de la cuenta.</p>
    </>
  );
}
