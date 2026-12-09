"use client";
// Pestaña Resultados: qué reels impulsar con anuncios y qué ideas funcionan, todo por visualización.
import { useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "../../Contexto";
import { Idea, PillVeredicto, Portada, PuntoVeredicto } from "../../componentes/Piezas";
import {
  agregar, claveCta, coste, dec, escalera, fMedia, fmt, luz, pct, peldano, porIdea, titulo, ultimosDias, unaCada, veredicto,
  type Agregado, type Veredicto,
} from "../../logica/contenido";
import type { Pieza } from "../../tipos";

const NOMBRES = { tema: "idea ganadora", cta: "CTA", formato: "formato", quien: "persona" } as const;
type Grupo = keyof typeof NOMBRES;
const clavesGrupo = (p: Pieza, g: Grupo) => (g === "quien" ? p.quien : [(g === "cta" ? claveCta(p.cta) : String(p[g] || "")).trim()]);
const leerNum = (k: string, d: number) => { try { const v = Number(localStorage.getItem(k)); return v > 0 ? v : d; } catch { return d; } };

export function VistaResultados() {
  const { lista, L, abrir } = useMarketing();
  const [dias, setDias] = useState(365);
  const [cpm, setCpmE] = useState(() => leerNum("fmpCPM", 0));
  const [todos, setTodos] = useState(false);
  const [grupo, setGrupo] = useState<Grupo>("tema");
  const setCpm = (v: number) => { setCpmE(v); try { localStorage.setItem("fmpCPM", v ? String(v) : ""); } catch {} };

  const list = useMemo(() => ultimosDias(lista, dias), [lista, dias]);
  const base = useMemo(() => agregar(list), [list]);
  const ideas = useMemo(() => porIdea(list, L.ideas, base), [list, L.ideas, base]);
  const top = useMemo(() => list.map((p) => ({ p, s: agregar([p]) })).filter((x) => x.s.fv).sort((a, b) => escalera(a.s, b.s)), [list]);
  const ver = (id: string) => abrir({ tipo: "ver", id });

  const lider = top[0];
  const kc = (n: number, l: string) => { const c = coste(cpm, n, base.fv); return c ? `unos ${c} cada ${l}` : `${fmt(n)} en total`; };
  const kpis: [string, string, string, boolean?][] = [
    ["Ventas", unaCada(base.fvV, base.fv), kc(base.fvV, "venta"), true],
    ["Llamadas", unaCada(base.fvL, base.fv), kc(base.fvL, "llamada"), true],
    ["Respuestas al CTA", unaCada(base.fvR, base.fv), kc(base.fvR, "respuesta")],
    ["% impacto (gancho)", pct(base.impacto), base.impacto == null ? "faltan inicios y retenidas" : "media de la cuenta"],
    ["Visualizaciones", fmt(base.suma.visualizaciones), `${fmt(list.filter((p) => p.estado === "Publicado" || p.visualizaciones != null).length)} piezas`],
  ];
  const celda = (t: string, n: number, d: number, rate: number | null, b: number | null, main: boolean) => {
    const c = coste(cpm, n, d);
    return (
      <div className={["mc", n > 0 ? luz(rate, b) : "", main ? "main" : ""].join(" ")}>
        <span>{t}</span><b>{unaCada(n, d)}</b><small>{c ? "≈ " + c + " cada una" : (n ? fmt(n) + " en " : "en ") + fmt(d) + " visualiz."}</small>
      </div>
    );
  };
  const tcelda = (n: number, d: number, rate: number | null, b: number | null) => (
    <td className={"n m " + (n > 0 ? luz(rate, b) : "")}><b>{unaCada(n, d)}</b><small>{d ? fmt(n) + " en total" : ""}</small></td>
  );

  const grupos = useMemo(() => {
    const m = new Map<string, Pieza[]>();
    for (const p of list) {
      let ks = clavesGrupo(p, grupo).filter(Boolean);
      if (!ks.length) ks = ["(sin " + NOMBRES[grupo] + ")"];
      for (const k of ks) { if (!m.has(k)) m.set(k, []); m.get(k)!.push(p); }
    }
    return [...m].map(([k, ps]) => { const s = agregar(ps); return { k, s, v: veredicto(s, base) }; }).sort((a, b) => escalera(a.s, b.s));
  }, [list, grupo, base]);
  const gc = (n: number, d: number, rate: number | null, b: number | null) => (
    <td className={"n " + (n > 0 ? luz(rate, b) : "")}>{d ? <>{unaCada(n, d)} <span className="meta">({fmt(n)})</span></> : "—"}</td>
  );

  const pasos: [string, number | null][] = [
    ["Visualizaciones", base.hay.visualizaciones ? base.suma.visualizaciones : null], ["Responden al CTA", base.hay.respuestas_cta ? base.suma.respuestas_cta : null],
    ["Siguen la conversación", base.hay.conversaciones ? base.suma.conversaciones : null], ["Agendan llamada", base.hay.llamadas ? base.suma.llamadas : null],
    ["Compran", base.hay.ventas ? base.suma.ventas : null],
  ];
  const lmx = Math.log10((pasos[0][1] || 10) + 1);

  return (
    <section className="view">
      <div className="bar">
        <h1>Resultados</h1><span className="sp" />
        <label className="ck">CPM de tus anuncios{" "}
          <input type="number" min={0} step={0.5} inputMode="decimal" placeholder="€" style={{ width: 92 }} aria-label="CPM en euros por 1.000 visualizaciones"
            defaultValue={cpm || ""} onChange={(e) => { const v = Number(String(e.target.value).replace(",", ".")); setCpm(v > 0 ? v : 0); }} />
        </label>
        <select aria-label="Periodo" value={dias} onChange={(e) => setDias(+e.target.value)}>
          <option value={90}>Últimos 3 meses</option><option value={365}>Últimos 12 meses</option><option value={0}>Todo</option>
        </select>
      </div>
      {lider ? <>
        <p className="lead">Impulsa <em>«{titulo(lider.p)}»</em></p>
        <p className="sub">Es el reel que mejor convierte por visualización: {peldano(lider.s)}
          {(() => { const c = coste(cpm, lider.s.fvV || lider.s.fvL || lider.s.fvR, lider.s.fv); return c ? ` (unos ${c} cada ${lider.s.fvV ? "venta" : lider.s.fvL ? "llamada" : "respuesta"} con tu CPM)` : ""; })()}
          . Idea: {lider.p.tema || "sin idea"} · CTA {lider.p.cta || "—"}.</p>
      </> : <>
        <p className="lead">Qué reel impulsar con anuncios</p>
        <p className="sub">Cuando los reels tengan visualizaciones y respuestas, llamadas o ventas apuntadas, aquí aparecerá el que más vende por visualización.</p>
      </>}
      <ol className="ladder" aria-label="Cómo se ordena">
        <li><b>1 · Ventas</b><span>por visualización</span></li><li><b>2 · Llamadas</b><span>si no hay ventas</span></li>
        <li><b>3 · Respuestas al CTA</b><span>si no hay llamadas</span></li><li className="low"><b>4 · Gancho</b><span>impacto y visualizaciones</span></li>
      </ol>
      <div className="kpis">
        {kpis.map(([t, v, sub, money]) => <div key={t} className={"kpi" + (money ? " money" : "")}><b>{v}</b><span>{t}{v.startsWith("1 cada") ? " (visualiz.)" : ""}</span><small>{sub}</small></div>)}
      </div>

      <h2>Qué reels impulsar en retargeting</h2>
      <p className="sub">Primero los que más venden por visualización; si no hay ventas, los que más llamadas agendan; después, los que más responden al CTA. «1 cada 12.000» quiere decir que de cada 12.000 visualizaciones sale una. Si pones tu CPM arriba, verás cuánto costaría cada venta o llamada al impulsarlo.</p>
      <div className="cand">
        {top.length ? (todos ? top : top.slice(0, 10)).map(({ p, s }, i) => {
          const v = veredicto(s, base), st = s.fvV ? "v" : s.fvL ? "l" : "r", pocos = (s.fvV || s.fvL || s.fvR) === 1;
          return (
            <div key={p.id} className={"cr " + v.c}>
              <span className="no">{i + 1}</span>
              <button className="th" type="button" aria-label={"Ver " + titulo(p)} onClick={() => ver(p.id)}><Portada p={p} /></button>
              <div className="ci">
                <button className="pt" type="button" onClick={() => ver(p.id)}>{titulo(p)}</button>
                <div className="meta"><Idea t={p.tema} /><span>{fMedia(p.fecha)} · {p.cta || "sin CTA"} · {fmt(p.visualizaciones)} visualiz.{s.impacto != null ? " · impacto " + pct(s.impacto) : ""}</span></div>
                <PuntoVeredicto v={v} />
                {pocos && v.c !== "rojo" && <span className="meta">Solo 1 dato: confírmalo con un presupuesto pequeño</span>}
              </div>
              <div className="mcs">
                {celda("Ventas", s.fvV, s.fv, s.v10k, base.v10k, st === "v")}{celda("Llamadas", s.fvL, s.fv, s.l10k, base.l10k, st === "l")}{celda("Respuestas CTA", s.fvR, s.fv, s.r10k, base.r10k, st === "r")}
              </div>
            </div>
          );
        }) : <div className="empty">Todavía ningún reel tiene visualizaciones con respuestas al CTA, llamadas o ventas apuntadas.</div>}
      </div>
      {top.length > 10 && <button className="btn more" type="button" onClick={() => setTodos(!todos)}>{todos ? "Ver menos" : `Ver los ${top.length} reels con datos`}</button>}

      <h2>Ideas ganadoras, con la misma escalera</h2>
      <p className="sub">Verde: mejor que la media de la cuenta; rojo: peor. Ordenadas por ventas, después llamadas, después respuestas al CTA.</p>
      <div className="scroll">
        <table className="itbl">
          <thead><tr><th>Idea ganadora</th><th>Veredicto</th><th className="n">Ventas</th><th className="n">Llamadas</th><th className="n">Respuestas CTA</th><th className="n">% impacto</th><th className="n">Visualiz.</th><th className="n">Piezas</th></tr></thead>
          <tbody>
            {[...ideas].sort((a, b) => escalera(a.s, b.s)).map((r) => (
              <tr key={r.k}>
                <td><Idea t={r.k} /></td><td><PillVeredicto v={r.v} /></td>
                {tcelda(r.s.fvV, r.s.fv, r.s.v10k, base.v10k)}{tcelda(r.s.fvL, r.s.fv, r.s.l10k, base.l10k)}{tcelda(r.s.fvR, r.s.fv, r.s.r10k, base.r10k)}
                <td className={"n " + luz(r.s.impacto, base.impacto)}>{pct(r.s.impacto)}</td>
                <td className="n">{fmt(r.s.hay.visualizaciones ? r.s.suma.visualizaciones : null)}</td><td className="n">{r.s.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="how">
        <summary>Más análisis: embudo, mapa de reels y tabla</summary>
        <div className="bar" style={{ marginTop: 14 }}>
          <span className="sp" />
          <select aria-label="Agrupar la tabla por" value={grupo} onChange={(e) => setGrupo(e.target.value as Grupo)}>
            <option value="tema">Tabla por idea ganadora</option><option value="cta">Tabla por CTA</option><option value="quien">Tabla por quién aparece</option><option value="formato">Tabla por formato</option>
          </select>
        </div>
        <div className="two">
          <div>
            <h2>El embudo de Instagram</h2>
            <p className="sub">De las visualizaciones, cuántos responden a la palabra clave, siguen la conversación, agendan y compran.</p>
            <div className="funnel">
              {pasos.map(([t, v], i) => {
                const w = v == null ? 0 : Math.max(14, (Math.log10(v + 1) / lmx) * 100), prev = i ? pasos[i - 1][1] : null, r = v != null && prev ? v / prev : null;
                return (
                  <div key={t} className={"fr" + (i === pasos.length - 1 ? " last" : "")}>
                    <span className="lb">{t}</span><span className="bw"><span className="b" style={{ width: w.toFixed(1) + "%" }}>{fmt(v)}</span></span>
                    <span className="rt">{i > 0 && <><b>{pct(r)}</b>del paso anterior</>}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div>
            <h2>¿Viral o vende?</h2>
            <p className="sub">Cada punto es un reel: a la derecha, más visualizaciones; arriba, más respuestas al CTA por visualización. Tamaño: llamadas y ventas.</p>
            <Mapa list={list} base={base} onVer={ver} />
            <div className="qleg"><span><i className="dot verde" />impulsar</span><span><i className="dot ambar" />probar</span><span><i className="dot rojo" />no impulsar</span><span>Líneas: mediana de visualizaciones y media de respuestas</span></div>
          </div>
        </div>
        <div className="scroll" style={{ marginTop: 20 }}>
          <table>
            <thead><tr><th>{NOMBRES[grupo].charAt(0).toUpperCase() + NOMBRES[grupo].slice(1)}</th><th className="n">Piezas</th><th className="n">Visualiz.</th><th className="n">Ventas</th><th className="n">Llamadas</th><th className="n">Resp. CTA</th><th className="n">% impacto</th><th className="n">Seguidores</th><th className="n">Conversac.</th><th>Veredicto</th></tr></thead>
            <tbody>
              {grupos.map((r) => (
                <tr key={r.k}>
                  <td className="tema">{r.k}</td><td className="n">{r.s.n}</td><td className="n">{fmt(r.s.hay.visualizaciones ? r.s.suma.visualizaciones : null)}</td>
                  {gc(r.s.fvV, r.s.fv, r.s.v10k, base.v10k)}{gc(r.s.fvL, r.s.fv, r.s.l10k, base.l10k)}{gc(r.s.fvR, r.s.fv, r.s.r10k, base.r10k)}
                  <td className={"n " + luz(r.s.impacto, base.impacto)}>{pct(r.s.impacto)}</td>
                  <td className="n">{fmt(r.s.hay.seguidores ? r.s.suma.seguidores : null)}</td><td className="n">{fmt(r.s.hay.conversaciones ? r.s.suma.conversaciones : null)}</td>
                  <td><PuntoVeredicto v={r.v} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <details className="how">
        <summary>Cómo se decide el color</summary>
        <p>Todo se mide <b>por visualización</b>, porque si un anuncio le da más visualizaciones a un reel, lo esperable es que mantenga esa proporción. Solo cuentan las visualizaciones de los reels que tienen apuntado algún dato del embudo (respuestas, conversaciones, llamadas o ventas).</p>
        <p><b>Por reel:</b> <b>verde · impulsar</b> si tiene ventas, o llamadas por encima de la media de la cuenta; <b>ámbar · probar</b> si agenda por debajo de la media, o no agenda pero responde al CTA más gente que la media; <b>rojo · no impulsar</b> si queda por debajo; <b>gris</b> si faltan datos.</p>
        <p><b>Por idea:</b> verde si vende por encima de la media, o agenda un 15 % o más por encima; ámbar si agenda cerca de la media, o comenta mucho pero agenda poco (toca mejorar el setting); rojo si queda un 25 % o más por debajo.</p>
        <p><b>Gancho</b> (lo último en importancia): % impacto = personas que ven más del X % del vídeo ÷ personas que inician la reproducción. Sirve para probar ganchos y ángulos, no para decidir qué impulsar. Coste estimado = visualizaciones que hacen falta para una venta × CPM ÷ 1.000.</p>
      </details>
    </section>
  );
}

const COLOR = { verde: "var(--g)", ambar: "var(--a)", rojo: "var(--r)", gris: "var(--gr)" };
type Punto = { p: Pieza; x: number; y: number; v: Veredicto; w: number };

/** Mapa de reels: visualizaciones (escala logarítmica) frente a respuestas al CTA por visualización. */
function Mapa({ list, base, onVer }: { list: Pieza[]; base: Agregado; onVer: (id: string) => void }) {
  const caja = useRef<HTMLDivElement>(null);
  const [tam, setTam] = useState({ W: 0, H: 0 });
  const [tip, setTip] = useState<{ p: Pieza; x: number; y: number } | null>(null);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTam({ W: el.clientWidth, H: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pts: Punto[] = useMemo(() => list.map((p) => ({ p, s: agregar([p]) })).filter(({ p, s }) => s.fv && p.visualizaciones)
    .map(({ p, s }) => ({ p, x: p.visualizaciones!, y: s.conv!, v: veredicto(s, base), w: (p.llamadas || 0) + 2 * (p.ventas || 0) })), [list, base]);
  const { W, H } = tam;
  let svg: React.ReactNode = null;
  if (W && H) {
    if (!pts.length) svg = <text x={W / 2} y={H / 2} textAnchor="middle">Faltan reels con visualizaciones y respuestas al CTA</text>;
    else {
      const sm = W < 520, Lm = sm ? 36 : 50, R = 12, TP = 14, B = 36;
      const xs = pts.map((d) => Math.log10(d.x)), x0 = Math.floor(Math.min(...xs) * 2) / 2, x1 = Math.ceil(Math.max(...xs) * 2) / 2 || x0 + 1;
      const ys = pts.map((d) => d.y).sort((a, b) => a - b), y1 = Math.max(ys[Math.floor(ys.length * 0.97)] || ys[ys.length - 1], 0.001) * 1.08;
      const X = (v: number) => Lm + ((Math.log10(v) - x0) / (x1 - x0 || 1)) * (W - Lm - R), Y = (v: number) => TP + (1 - Math.min(v, y1) / y1) * (H - TP - B);
      const medX = [...pts.map((d) => d.x)].sort((a, b) => a - b)[Math.floor(pts.length / 2)], avgY = base.conv ?? ys[Math.floor(ys.length / 2)];
      const vx: number[] = [];
      for (let e = Math.ceil(x0); e <= x1; e += 0.5) vx.push(10 ** e);
      svg = <>
        {vx.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={TP} y2={H - B} stroke="var(--line)" /><text x={X(v)} y={H - B + 16} textAnchor="middle">{v >= 1e6 ? dec(v / 1e6) + " M" : v >= 1e3 ? Math.round(v / 1e3) + " mil" : Math.round(v)}</text></g>)}
        {[0, 1, 2, 3, 4].map((i) => { const v = (y1 * i) / 4; return <g key={i}><line x1={Lm} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--line)" />{!(sm && i % 2) && <text x={Lm - 6} y={Y(v) + 4} textAnchor="end">{dec(v * 100)}%</text>}</g>; })}
        <line x1={X(medX)} x2={X(medX)} y1={TP} y2={H - B} stroke="var(--ink)" strokeDasharray="4 4" opacity=".5" />
        <line x1={Lm} x2={W - R} y1={Y(avgY)} y2={Y(avgY)} stroke="var(--ink)" strokeDasharray="4 4" opacity=".5" />
        {!sm && <>
          <text className="q" x={W - R - 6} y={TP + 16} textAnchor="end">Viral y vende: escalar</text><text className="q" x={Lm + 8} y={TP + 16}>Nicho que vende: anuncios</text>
          <text className="q" x={W - R - 6} y={H - B - 8} textAnchor="end">Viral sin conversión</text><text className="q" x={Lm + 8} y={H - B - 8}>Descartar</text>
        </>}
        <text x={W - R} y={H - 4} textAnchor="end">visualizaciones →</text>
        {[...pts].sort((a, b) => a.w - b.w).map((d) => (
          <circle key={d.p.id} cx={X(d.x).toFixed(1)} cy={Y(d.y).toFixed(1)} r={Math.min(4 + Math.sqrt(d.w) * 4.5, 24).toFixed(1)} fill={COLOR[d.v.c]} fillOpacity={d.v.c === "gris" ? 0.35 : 0.85}
            style={{ cursor: "pointer" }} onClick={() => onVer(d.p.id)}
            onMouseMove={(e) => { const bx = caja.current!.getBoundingClientRect(); setTip({ p: d.p, x: e.clientX - bx.left, y: e.clientY - bx.top }); }}
            onMouseLeave={() => setTip(null)} />
        ))}
      </>;
    }
  }
  const ts = tip ? agregar([tip.p]) : null;
  return (
    <div className="fig" ref={caja}>
      <svg role="img" aria-label="Mapa de reels por visualizaciones y respuestas al CTA por visualización">{svg}</svg>
      {tip && ts && (
        <div className="tip" style={{ left: Math.min(tip.x + 12, W - 260), top: Math.max(tip.y - 80, 0) }}>
          <b>{titulo(tip.p)}</b><br />{fMedia(tip.p.fecha)} · {tip.p.cta || ""}<br />
          {fmt(tip.p.visualizaciones)} visualiz. · respuestas al CTA {unaCada(ts.fvR, ts.fv)}<br />{fmt(tip.p.llamadas)} llamadas · {fmt(tip.p.ventas)} ventas
        </div>
      )}
    </div>
  );
}
