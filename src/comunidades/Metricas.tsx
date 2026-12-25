"use client";
// Pestaña Métricas y embudo: embudo por campaña cruzado con el CRM (agendas y ventas), desglose por origen,
// fotos de cada hito, ranking de mensajes (CTR y bajas) y evolución de miembros con los hitos marcados.
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { cfgMeta, fechaHora, leerEmbudo, leerOrigenes, num, pct, type Campana, type Embudo, type Origen } from "./datos";
import type { Datos } from "./VistaComunidades";

export function Metricas({ c }: { d: Datos; c: Campana }) {
  const { sesion, aviso } = useMarketing();
  const cid = c.id;
  const [datos, setDatos] = useState<{ cid: string; emb: Embudo | null; ori: Origen[] | null } | null>(null);
  useEffect(() => {
    Promise.all([leerEmbudo(sesion.empresaId, cid), leerOrigenes(sesion.empresaId, cid)])
      .then(([emb, ori]) => setDatos({ cid, emb, ori }), (e) => { setDatos({ cid, emb: null, ori: null }); aviso((e as Error).message); });
  }, [cid, sesion.empresaId, aviso]);
  const ori = datos?.cid === cid ? datos.ori : null;
  const conMeta = !!cfgMeta(c).activo || !!ori?.some((o) => o.meta_ok || o.meta_error);
  const cargando = datos?.cid !== cid;
  const emb = datos?.cid === cid ? datos.emb : null;
  const m = emb?.metricas;
  const pasos = m ? [
    { t: "Clics en enlace", n: m.clics },
    { t: "Entradas reales en WhatsApp", n: m.entradas, extra: m.iniciales ? `+ ${num(m.iniciales)} que ya estaban` : undefined },
    ...(emb?.hitos ?? []).map((h) => ({ t: `Activos en ${h.nombre}`, n: h.activos, extra: `retención ${pct(h.retencion)}` })),
    { t: "Activos ahora", n: m.activos },
    { t: "Clics en enlaces enviados", n: m.clics_mensajes },
    { t: "Agendas", n: m.agendas },
    { t: "Ventas", n: m.ventas, extra: m.importe ? `${num(Math.round(m.importe))} €` : undefined },
  ] : [];
  const max = Math.max(1, ...pasos.map((p) => p.n));
  return (
    <section className="com-met">
      <div className="com-fila">
        {m?.congelada && <span className="sis-chip">❄ Métricas congeladas al mover sus grupos</span>}
        {cargando && <span className="sis-mut">Cargando…</span>}
      </div>
      {m && emb && (
        <>
          <div className="sis-sec">
            <h3>Embudo</h3>
            <div className="com-embudo">
              {pasos.map((p, i) => {
                const prev = i > 0 ? pasos[i - 1].n : null;
                return (
                  <div key={i} className="paso">
                    <span className="t">{p.t}</span>
                    <span className="barra"><i style={{ width: `${(p.n / max) * 100}%` }} /></span>
                    <b>{num(p.n)}</b>
                    <small>{p.extra ?? (prev ? pct(p.n / prev) : "")}</small>
                  </div>
                );
              })}
            </div>
            <p className="sis-mut">Agendas y ventas = personas que entraron en la campaña y después reservaron una llamada o compraron (cruzado por teléfono y email con el CRM).</p>
          </div>

          <div className="com-dos">
            <div className="sis-sec">
              <h3>Por origen</h3>
              {ori ? (
                <table className="com-tabla">
                  <thead><tr><th>Enlace</th><th>Clics</th><th>Entradas</th><th>Clic → entrada</th><th>Siguen</th><th>Agendas</th><th>Ventas</th>{conMeta && <th>A Meta</th>}</tr></thead>
                  <tbody>{ori.map((o) => (
                    <tr key={o.id}><td>{o.origen}</td><td>{num(o.clics)}</td><td>{num(o.entradas)}</td><td>{pct(o.clics ? o.entradas / o.clics : null)}</td>
                      <td>{num(o.siguen)}<small>{pct(o.entradas ? o.siguen / o.entradas : null)}</small></td>
                      <td>{num(o.agendas)}<small>{pct(o.entradas ? o.agendas / o.entradas : null)}</small></td>
                      <td>{num(o.ventas)}<small>{pct(o.entradas ? o.ventas / o.entradas : null)}</small></td>
                      {conMeta && <td>{num(o.meta_ok)}{o.meta_error ? <small>{num(o.meta_error)} con error</small> : null}</td>}</tr>
                  ))}</tbody>
                </table>
              ) : (
                <table className="com-tabla">
                  <thead><tr><th>Origen</th><th>Clics</th><th>Entradas</th><th>Clic → entrada</th></tr></thead>
                  <tbody>{emb.origenes.map((o) => <tr key={o.origen}><td>{o.origen}</td><td>{num(o.clics)}</td><td>{num(o.entradas)}</td><td>{pct(o.clics ? o.entradas / o.clics : null)}</td></tr>)}</tbody>
                </table>
              )}
              <small className="sis-mut">WhatsApp no dice de qué enlace viene cada persona: cada entrada se asigna al clic más reciente sin asignar (estimado). Siguen = aún en el grupo. Agendas y ventas = de esas personas, después de entrar. Crea un enlace por origen (Email, Anuncios…) en la pestaña Grupos.</small>
            </div>
            <div className="sis-sec">
              <h3>Fotos en cada hito</h3>
              {!emb.hitos.length ? <p className="sis-mut">Se guardan solas al llegar la fecha y hora de cada hito.</p> : (
                <table className="com-tabla">
                  <thead><tr><th>Hito</th><th>Activos</th><th>Entradas</th><th>Bajas</th><th>Retención</th></tr></thead>
                  <tbody>{emb.hitos.map((h) => <tr key={h.hito}><td>{h.nombre}<small>{fechaHora(h.at)}</small></td><td>{num(h.activos)}</td><td>{num(h.entradas)}</td><td>{num(h.bajas)}</td><td>{pct(h.retencion)}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          </div>

          <div className="sis-sec">
            <h3>Evolución de miembros</h3>
            <Evolucion emb={emb} hitos={c?.hitos ?? []} />
          </div>

          <div className="com-dos">
            <Ranking titulo="Mensajes con más clics (CTR)" filas={emb.top_ctr.map((r) => ({ id: r.id, texto: r.texto, tipo: r.tipo, at: r.programado_at, v: pct(r.ctr) }))} />
            <Ranking titulo="Mensajes con más bajas en las 2 h siguientes" rojo filas={emb.top_bajas.map((r) => ({ id: r.id, texto: r.texto, tipo: r.tipo, at: r.programado_at, v: `${r.bajas} · ${pct(r.tasa)}` }))} />
          </div>
        </>
      )}
    </section>
  );
}

function Ranking({ titulo, filas, rojo }: { titulo: string; filas: { id: string; texto: string; tipo: string; at: string; v: string }[]; rojo?: boolean }) {
  return (
    <div className="sis-sec">
      <h3>{titulo}</h3>
      {!filas.length ? <p className="sis-mut">Aún no hay envíos.</p> : (
        <ol className="com-rank">
          {filas.map((f) => <li key={f.id}><span className="txt">{f.tipo === "audio" ? "🎤 " : f.tipo === "imagen" ? "📷 " : f.tipo === "video" ? "🎥 " : ""}{f.texto || "(sin texto)"}<small>{fechaHora(f.at)}</small></span><b className={rojo ? "r" : ""}>{f.v}</b></li>)}
        </ol>
      )}
    </div>
  );
}

/** Altas (arriba) y bajas (abajo) por día, línea de activos y los hitos marcados. */
function Evolucion({ emb, hitos }: { emb: Embudo; hitos: { k: string; nombre: string; at?: string | null }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const dias = useMemo(() => {
    if (!emb.dias.length) return [];
    const ini = new Date(emb.dias[0].dia), fin = new Date(emb.dias[emb.dias.length - 1].dia);
    const mapa = new Map(emb.dias.map((x) => [x.dia, x]));
    const out: { dia: string; altas: number; bajas: number; activos: number }[] = [];
    let act = emb.iniciales;
    for (let t = ini.getTime(); t <= fin.getTime(); t += 86400000) {
      const k = new Date(t).toISOString().slice(0, 10);
      const x = mapa.get(k) ?? { altas: 0, bajas: 0 };
      act += x.altas - x.bajas;
      out.push({ dia: k, altas: x.altas, bajas: x.bajas, activos: act });
    }
    return out;
  }, [emb]);
  if (!dias.length) return <p className="sis-mut">Aún no hay altas ni bajas registradas.</p>;
  // Dos gráficas con el mismo eje de días (una sola escala cada una): activos arriba, altas y bajas abajo.
  const W = 1000, P = 40, n = dias.length, paso = (W - P * 2) / n, bw = Math.max(3, Math.min(22, paso - 4));
  const x = (i: number) => P + paso * (i + 0.5);
  const ini = new Date(dias[0].dia).getTime(), fin = new Date(dias[n - 1].dia).getTime() + 86400000;
  const marcas = hitos.filter((hh) => hh.at && Date.parse(hh.at) >= ini && Date.parse(hh.at) <= fin)
    .map((hh) => ({ ...hh, px: P + ((W - P * 2) * (Date.parse(hh.at!) - ini)) / (fin - ini) }));
  const H1 = 150, maxAct = Math.max(1, ...dias.map((dd) => dd.activos));
  const yAct = (v: number) => H1 - 22 - (v / maxAct) * (H1 - 44);
  const linea = dias.map((dd, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${yAct(dd.activos).toFixed(1)}`).join(" ");
  const H2 = 170, mid = H2 / 2, maxBar = Math.max(1, ...dias.map((dd) => Math.max(dd.altas, dd.bajas)));
  const yBar = (v: number) => (v / maxBar) * (mid - 18);
  const h = hover != null ? dias[hover] : null;
  const hitosSvg = (alto: number) => marcas.map((mk) => <g key={mk.k}><line x1={mk.px} x2={mk.px} y1={18} y2={alto - 18} className="hito" /><text x={mk.px + 4} y={14} className="hito-t">{mk.nombre}</text></g>);
  const zonas = (alto: number) => dias.map((dd, i) => <rect key={dd.dia} x={x(i) - paso / 2} y={0} width={paso} height={alto} fill="transparent" onMouseEnter={() => setHover(i)} />);
  const fechaCorta = (k: string) => new Date(k).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  return (
    <div className="com-graf" onMouseLeave={() => setHover(null)}>
      <div className="com-leyenda"><span><i className="k" />Miembros activos</span><span><i className="y" />Hitos</span></div>
      <svg viewBox={`0 0 ${W} ${H1}`} role="img" aria-label="Miembros activos por día">
        <line x1={P} x2={W - P} y1={H1 - 22} y2={H1 - 22} className="eje" />
        <text x={P - 6} y={yAct(maxAct) + 4} textAnchor="end" className="eje-t">{num(maxAct)}</text>
        {hitosSvg(H1)}
        <path d={linea} className="activos" />
        {h && hover != null && <circle cx={x(hover)} cy={yAct(h.activos)} r={5} className="punto" />}
        {zonas(H1)}
      </svg>
      <div className="com-leyenda"><span><i className="g" />Altas</span><span><i className="r" />Bajas</span></div>
      <svg viewBox={`0 0 ${W} ${H2}`} role="img" aria-label="Altas y bajas por día">
        <line x1={P} x2={W - P} y1={mid} y2={mid} className="eje" />
        <text x={P - 6} y={mid - yBar(maxBar) + 4} textAnchor="end" className="eje-t">{num(maxBar)}</text>
        {hitosSvg(H2)}
        {dias.map((dd, i) => (
          <g key={dd.dia} opacity={hover == null || hover === i ? 1 : 0.55}>
            {dd.altas > 0 && <rect x={x(i) - bw / 2} y={mid - 1 - yBar(dd.altas)} width={bw} height={yBar(dd.altas)} rx={3} className="alta" />}
            {dd.bajas > 0 && <rect x={x(i) - bw / 2} y={mid + 1} width={bw} height={yBar(dd.bajas)} rx={3} className="baja" />}
          </g>
        ))}
        <text x={P} y={H2 - 2} className="eje-t">{fechaCorta(dias[0].dia)}</text>
        <text x={W - P} y={H2 - 2} textAnchor="end" className="eje-t">{fechaCorta(dias[n - 1].dia)}</text>
        {zonas(H2)}
      </svg>
      <div className="com-tip" aria-live="polite">{h ? <>{new Date(h.dia).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })}: <b>+{h.altas}</b> altas · <b>−{h.bajas}</b> bajas · <b>{num(h.activos)}</b> activos</> : "Pasa el ratón por un día para ver sus cifras."}</div>
      <details><summary>Ver como tabla</summary>
        <table className="com-tabla"><thead><tr><th>Día</th><th>Altas</th><th>Bajas</th><th>Activos</th></tr></thead>
          <tbody>{dias.filter((dd) => dd.altas || dd.bajas).map((dd) => <tr key={dd.dia}><td>{dd.dia}</td><td>{dd.altas}</td><td>{dd.bajas}</td><td>{dd.activos}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}
