"use client";
// Pestaña Hoy: qué sale hoy, qué falta en las próximas semanas y qué se quedó atrás.
import { useState } from "react";
import { useMarketing } from "../../Contexto";
import { Idea, Pasos, estiloIdea } from "../../componentes/Piezas";
import { claveCta, difDias, estadoDe, fCorta, fmt, hoy, lmDe, lunes, pasoDe, proximas, relativo, sumaDias, titulo } from "../../logica/contenido";
import type { Pieza } from "../../tipos";

const SEMANAS = 3;
const s = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

export function VistaHoy() {
  const { P, lista, lms, abrir, editor, guardar, aviso, cambiarEstado } = useMarketing();
  const [todasTarde, setTodasTarde] = useState(false);
  const [marcando, setMarcando] = useState<string | null>(null);
  const h = hoy(), listo = (p: Pieza) => pasoDe(P, p.estado) >= P.listo;
  const activas = lista.filter((p) => p.estado !== "Descartado");
  const deHoy = activas.filter((p) => p.fecha === h);
  const horizonte = proximas(lista, SEMANAS * 7).filter((p) => p.fecha! > h);
  const pend = horizonte.filter((p) => !listo(p)).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
  const hoyPend = deHoy.filter((p) => p.estado !== "Publicado" && !listo(p));
  const tarde = activas.filter((p) => p.fecha && p.fecha < h && p.fecha >= sumaDias(h, -45) && p.estado !== "Publicado").sort((a, b) => b.fecha!.localeCompare(a.fecha!));

  const claves = new Map<string, string>();
  for (const p of [...deHoy, ...horizonte]) {
    const k = claveCta(p.cta), l = lmDe(lms, p.cta);
    if (k && l && (l.estado === "Por preparar" || !l.estado) && !claves.has(k)) claves.set(k, p.fecha!);
  }
  const preparar = [...claves].filter(([k]) => lmDe(lms, k)!.estado === "Por preparar"), preguntar = [...claves].filter(([k]) => !lmDe(lms, k)!.estado);
  const urg = pend.filter((p) => difDias(p.fecha!, h) <= 2);

  const problemas: string[] = [];
  if (hoyPend.length) problemas.push(`${hoyPend.length} de hoy sin terminar`);
  if (urg.length) problemas.push(`${urg.length} ${s(urg.length, "sale", "salen")} en 2 días y no ${s(urg.length, "está lista", "están listas")}`);
  if (preparar.length) problemas.push(`${preparar.length} ${s(preparar.length, "lead magnet", "lead magnets")} por preparar`);
  const sub = (deHoy.length ? `Hoy ${s(deHoy.length, "sale", "salen")} ${deHoy.length}.` : "Hoy no sale nada.") + " " +
    (pend.length ? `${pend.length} ${s(pend.length, "pieza", "piezas")} por preparar en las próximas ${SEMANAS} semanas.` : `Todo lo de las próximas ${SEMANAS} semanas está listo.`);

  const esteLunes = lunes(h), grupos = new Map<string, Pieza[]>();
  for (const p of pend) { const k = lunes(p.fecha!); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k)!.push(p); }
  const listasEn = (k: string) => horizonte.filter((p) => lunes(p.fecha!) === k && listo(p)).length;
  const nombreSemana = (k: string) => { const n = Math.round(difDias(k, esteLunes) / 7); return n === 0 ? "Esta semana" : n === 1 ? "La semana que viene" : "Dentro de " + n + " semanas"; };

  const vistas = tarde.filter((p) => p.visitas || /instagram\.com/i.test(p.link_video || ""));
  async function marcarPublicadas() {
    let i = 0;
    try {
      for (const p of vistas) { setMarcando(`Guardando ${++i} de ${vistas.length}…`); await guardar({ id: p.id, estado: "Publicado", fuente: "web" }); }
      aviso(`${vistas.length} piezas marcadas como publicadas`);
    } catch (e) { aviso("Se paró: " + (e as Error).message); }
    setMarcando(null);
  }
  const fecha = new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });

  return (
    <section className="view">
      <div className="hero"><h1>Hoy, {fecha}</h1></div>
      {problemas.length
        ? <div className="status warn"><b>⚠ {problemas.join(" · ")}</b><span>{sub}</span></div>
        : <div className="status ok"><b>✓ Estás al día</b><span>{sub}</span></div>}
      <div className="hoy">
        {deHoy.length > 0 && <><h2>Hoy se publica</h2><div className="hl">{deHoy.map((p) => <Fila key={p.id} p={p} esHoy />)}</div></>}
        <h2>Lo que falta en las próximas semanas</h2>
        <p className="sub">Pulsa el paso en el que está cada pieza para marcarlo. Lo que ya está listo no sale aquí.</p>
        {preparar.length > 0 && (
          <div className="alert bad"><b>Prepara estos lead magnets:</b>{" "}
            {preparar.map(([k, f]) => <button key={k} className="lm warn" type="button" onClick={() => abrir({ tipo: "lm", clave: k })}>{k} · {fCorta(f)}</button>)}
          </div>
        )}
        {preguntar.length > 0 && (
          <div className="alert"><b>¿Existen estos lead magnets?</b>{" "}
            {preguntar.map(([k]) => <button key={k} className="lm ask" type="button" onClick={() => abrir({ tipo: "lm", clave: k })}>{k}</button>)}
          </div>
        )}
        {pend.length ? [...grupos].map(([k, ps]) => {
          const r = listasEn(k);
          return (
            <div className="wk" key={k}>
              <h3>{nombreSemana(k)} <span className="meta">· {fCorta(k)}{r ? ` · ✓ ${r} ${s(r, "lista", "listas")}` : ""}</span></h3>
              <div className="hl">{ps.map((p) => <Fila key={p.id} p={p} />)}</div>
            </div>
          );
        }) : <div className="empty">✓ No hay nada pendiente en las próximas {SEMANAS} semanas.</div>}
        {tarde.length > 0 && (
          <details className="box">
            <summary>Con la fecha pasada y sin marcar como publicadas ({tarde.length})</summary>
            {vistas.length > 0 && editor && (
              <div className="alert" style={{ marginTop: 10 }}>
                <span>{vistas.length} ya tienen visitas o enlace de Instagram: seguramente se publicaron.</span>
                <button className="btn primary" type="button" disabled={!!marcando} onClick={marcarPublicadas}>{marcando ?? `Marcar esas ${vistas.length} como publicadas`}</button>
              </div>
            )}
            <div className="late">
              {(todasTarde ? tarde : tarde.slice(0, 8)).map((p) => (
                <div className="lr" key={p.id}>
                  <Idea t={p.tema} /><span className="dd">{fCorta(p.fecha)}</span>
                  <span className="t">{titulo(p)} <span className="meta">· {estadoDe(P, p)}{p.visitas ? " · " + fmt(p.visitas) + " visitas" : ""}</span></span>
                  <span className="acts">
                    <button className="btn" type="button" disabled={!editor} onClick={() => cambiarEstado(p.id, "Publicado")}>✓ Publicado</button>
                    <button className="btn" type="button" onClick={() => abrir({ tipo: "ficha", id: p.id })}>Cambiar fecha</button>
                    <button className="btn ghost" type="button" disabled={!editor} onClick={() => cambiarEstado(p.id, "Descartado")}>Descartar</button>
                  </span>
                </div>
              ))}
            </div>
            {tarde.length > 8 && <button className="btn more" type="button" onClick={() => setTodasTarde(!todasTarde)}>{todasTarde ? "Ver menos" : "Ver las " + tarde.length}</button>}
          </details>
        )}
      </div>
    </section>
  );
}

function Fila({ p, esHoy }: { p: Pieza; esHoy?: boolean }) {
  const { P, L, abrir } = useMarketing();
  const h = hoy(), n = difDias(p.fecha!, h), e = estadoDe(P, p), st = pasoDe(P, e), pub = p.estado === "Publicado";
  const fl = pub ? <span className="fl good">✓ Publicado</span> : st >= P.listo ? <span className="fl good">✓ Listo</span>
    : !esHoy && n <= 2 ? <span className="fl bad">Sale {relativo(p.fecha!)}</span> : st < P.grab && n <= 7 ? <span className="fl warn">Toca grabar</span> : null;
  return (
    <div className="hr" style={estiloIdea(L.ideas, p.tema)}>
      <div className="hh"><span className="dd">{esHoy ? "Hoy" : fCorta(p.fecha)}</span>
        <button className="pt" type="button" onClick={() => abrir({ tipo: "ficha", id: p.id })}>{titulo(p)}</button>{fl}</div>
      <Pasos p={p} />
      {P.next[e] && !pub && st < P.listo && <div className="hn">Siguiente: <b>{P.todo[e]}</b>{p.cta && <span className="meta"> · CTA {p.cta}</span>}</div>}
    </div>
  );
}
