"use client";
// Ficha de una clienta: cabecera con su programa y pestañas (Resumen, Evolución, Pagos, Llamadas y menús, Fotos).
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerFicha, urlFoto, type Ficha, type Semana } from "./datos";
import { euros, fecha, iniciales, nombreDe } from "./logica";

const PESTANAS = [["resumen", "Resumen"], ["evolucion", "Evolución"], ["pagos", "Pagos"], ["llamadas", "Llamadas y menús"], ["fotos", "Fotos"]] as const;
type Pest = (typeof PESTANAS)[number][0];
const DIAS = ["L", "M", "X", "J", "V", "S", "D"];
const si = (b: boolean | null | undefined) => (b == null ? "—" : b ? "Sí" : "No");

export function VistaFicha({ id }: { id: number }) {
  const { sesion, aviso } = useMarketing();
  const [f, setF] = useState<Ficha | null | "error">(null);
  const [pest, setPest] = useState<Pest>("resumen");
  const [ahora] = useState(() => Date.now());

  useEffect(() => {
    leerFicha(sesion.empresaId, id).then(setF, (e) => { setF("error"); aviso("No se pudo abrir la ficha: " + e.message); });
  }, [sesion.empresaId, id, aviso]);

  if (f === null) return <div className="empty">Cargando ficha…</div>;
  if (f === "error") return <div className="empty">No se pudo abrir esta clienta. <Link href="/clientes">Volver al listado</Link></div>;

  const c = f.cliente, nom = nombreDe(c);
  const pausas = f.pausas.filter((p) => p.estado === "activa" || p.estado === "finalizada").reduce((s, p) => s + (p.semanas ?? 0), 0);
  const fin = c.inicio && c.semanas ? new Date(new Date(c.inicio + "T12:00").getTime() + (c.semanas + pausas) * 7 * 864e5).toISOString().slice(0, 10) : null;
  const sem = c.inicio && c.semanas ? Math.min(c.semanas, Math.max(0, Math.floor((ahora - new Date(c.inicio + "T12:00").getTime()) / 6048e5) + 1 - pausas)) : null;

  return (
    <>
      <Link href="/clientes" className="meta cli-volver">← Clientes</Link>
      <header className="cli-ficha-cab">
        <span className="cli-av grande" aria-hidden>{iniciales(nom)}</span>
        <div className="cli-ficha-t">
          <h1>{nom}</h1>
          <p className="meta">{[c.coach ?? "Sin coach", c.telefono, c.sin_gym ? "Entrena en casa" : "Entrena en gimnasio"].filter(Boolean).join(" · ")}</p>
        </div>
        <span className={"pill " + (c.estado === "activo" ? "good" : "")}>{c.estado === "activo" ? "Activa" : "Archivada"}</span>
        {f.pausas.some((p) => p.estado === "activa") && <span className="pill warn">En pausa</span>}
        {sem != null && c.semanas && (
          <div className="cli-ficha-prog">
            <span className="meta">Semana {sem} de {c.semanas} · termina {fecha(fin)}</span>
            <span className="cli-prog ancho" aria-hidden><i style={{ width: `${(sem / c.semanas) * 100}%` }} /></span>
          </div>
        )}
      </header>

      <nav className="ven-tabs" aria-label="Secciones de la ficha">
        {PESTANAS.map(([k, t]) => <button key={k} type="button" className={"ven-tab cli-tabbtn" + (pest === k ? " on" : "")} onClick={() => setPest(k)}>{t}</button>)}
      </nav>

      {pest === "resumen" && <Resumen f={f} fin={fin} pausas={pausas} ahora={ahora} />}
      {pest === "evolucion" && <Evolucion f={f} />}
      {pest === "pagos" && <Pagos f={f} />}
      {pest === "llamadas" && <Llamadas f={f} />}
      {pest === "fotos" && <Fotos f={f} />}
    </>
  );
}

function Dato({ t, v }: { t: string; v: React.ReactNode }) {
  return <div><dt>{t}</dt><dd>{v ?? "—"}</dd></div>;
}

function Resumen({ f, fin, pausas, ahora }: { f: Ficha; fin: string | null; pausas: number; ahora: number }) {
  const c = f.cliente, o = f.onboarding;
  const ult = f.seguimiento.find((s) => s.peso != null);
  const ent4 = f.seguimiento.filter((s) => (ahora - new Date(s.semana + "T12:00").getTime()) / 864e5 <= 28).reduce((s, x) => s + x.entrenos, 0);
  const pagado = f.pagos.filter((p) => p.estado === "pagado").reduce((s, p) => s + (p.importe ?? 0), 0);
  return (
    <div className="cli-grid">
      <section className="cli-caja cli-kpis-f">
        <div className="cli-kpi"><b>{c.peso_ini ?? "—"}</b><span>Peso inicial</span></div>
        <div className="cli-kpi"><b>{ult?.peso ?? "—"}</b><span>Peso actual</span></div>
        <div className="cli-kpi"><b>{c.peso_obj ?? "—"}</b><span>Objetivo</span></div>
        <div className="cli-kpi"><b>{ent4}</b><span>Entrenos últimas 4 sem</span></div>
        <div className="cli-kpi"><b>{euros(pagado)}</b><span>Pagado en total</span></div>
      </section>
      <section className="cli-caja">
        <h2>Programa</h2>
        <dl className="cli-dl">
          <Dato t="Inicio" v={fecha(c.inicio)} />
          <Dato t="Duración" v={c.semanas ? `${c.semanas} semanas` : null} />
          <Dato t="Semanas en pausa" v={pausas || "0"} />
          <Dato t="Fin previsto" v={fecha(fin)} />
          <Dato t="Primer menú" v={fecha(c.menu1)} />
          <Dato t="Primer plan" v={fecha(c.plan1)} />
          <Dato t="Llamada cada" v={c.llamada_cada ? `${c.llamada_cada} semanas` : null} />
          <Dato t="Alta" v={fecha(c.alta.slice(0, 10))} />
        </dl>
      </section>
      <section className="cli-caja">
        <h2>Ficha inicial</h2>
        {!o ? <p className="meta">Sin datos de onboarding.</p> : (
          <dl className="cli-dl">
            <Dato t="Objetivo" v={o.objetivo} />
            <Dato t="Patologías" v={o.patologias ? o.patologia || "Sí" : si(o.patologias)} />
            <Dato t="Contrato firmado" v={si(o.contrato)} />
            <Dato t="Reserva pagada" v={si(o.reserva_pagada)} />
            <Dato t="Permiso de imagen" v={o.permiso_imagen} />
          </dl>
        )}
      </section>
      <section className="cli-caja">
        <h2>Notas</h2>
        <p className="cli-notas">{c.notas || <span className="meta">Sin notas.</span>}</p>
      </section>
    </div>
  );
}

/** Gráfica de peso por semana (de más antigua a más reciente). */
function GraficaPeso({ datos, objetivo }: { datos: Semana[]; objetivo: number | null }) {
  const pts = useMemo(() => datos.filter((s) => s.peso != null).slice().reverse(), [datos]);
  if (pts.length < 2) return <p className="meta">Aún no hay pesos suficientes para la gráfica.</p>;
  const W = 640, H = 200, P = 34;
  const vals = pts.map((p) => p.peso!).concat(objetivo != null ? [objetivo] : []);
  const min = Math.floor(Math.min(...vals) - 1), max = Math.ceil(Math.max(...vals) + 1);
  const x = (i: number) => P + (i / (pts.length - 1)) * (W - P - 10);
  const y = (v: number) => 10 + (1 - (v - min) / (max - min)) * (H - 40);
  const linea = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.peso!).toFixed(1)}`).join("");
  return (
    <svg className="cli-graf" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Peso de ${pts[0].peso} a ${pts[pts.length - 1].peso} kg en ${pts.length} semanas`}>
      {[min, (min + max) / 2, max].map((v) => <g key={v}><line x1={P} x2={W - 10} y1={y(v)} y2={y(v)} className="cli-graf-rej" /><text x={P - 6} y={y(v) + 4} textAnchor="end">{v.toFixed(0)}</text></g>)}
      {objetivo != null && <><line x1={P} x2={W - 10} y1={y(objetivo)} y2={y(objetivo)} className="cli-graf-obj" /><text x={W - 12} y={y(objetivo) - 5} textAnchor="end">Objetivo {objetivo}</text></>}
      <path d={linea} className="cli-graf-l" />
      {pts.map((p, i) => <circle key={p.semana} cx={x(i)} cy={y(p.peso!)} r={3.5} className="cli-graf-p"><title>{fecha(p.semana)}: {p.peso} kg</title></circle>)}
      <text x={P} y={H - 6}>{fecha(pts[0].semana)}</text>
      <text x={W - 10} y={H - 6} textAnchor="end">{fecha(pts[pts.length - 1].semana)}</text>
    </svg>
  );
}

function Evolucion({ f }: { f: Ficha }) {
  return (
    <>
      <section className="cli-caja"><h2>Peso</h2><GraficaPeso datos={f.seguimiento} objetivo={f.cliente.peso_obj} /></section>
      <section className="cli-caja">
        <h2>Seguimiento semanal</h2>
        {!f.seguimiento.length ? <p className="meta">Sin semanas registradas.</p> : (
          <div className="cli-tabla-wrap">
            <table className="cli-tabla">
              <thead><tr><th>Semana</th><th>Peso</th><th>Pasos</th><th>Entrenos</th><th>Formulario</th><th>Notas</th></tr></thead>
              <tbody>
                {f.seguimiento.map((s) => (
                  <tr key={s.semana}>
                    <td>{fecha(s.semana)}</td>
                    <td>{s.peso ?? "—"}{s.nota_peso && <span className="meta"> · {s.nota_peso}</span>}</td>
                    <td>{s.pasos?.toLocaleString("es-ES") ?? "—"}</td>
                    <td><span className="cli-dias" aria-label={`${s.entrenos} entrenos`}>{s.dias.map((d, i) => <i key={i} className={d ? "on" : ""}>{DIAS[i]}</i>)}</span></td>
                    <td>{s.formulario ? "✓" : "—"}</td>
                    <td className="cli-nota-c">{[s.problemas && `⚠ ${s.problemas}`, s.notas].filter(Boolean).join(" · ") || <span className="meta">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Pagos({ f }: { f: Ficha }) {
  const pagado = f.pagos.filter((p) => p.estado === "pagado").reduce((s, p) => s + (p.importe ?? 0), 0);
  const pend = f.pagos.filter((p) => p.estado === "pendiente");
  return (
    <>
      <section className="cli-caja cli-kpis-f">
        <div className="cli-kpi"><b>{euros(pagado)}</b><span>Pagado</span></div>
        <div className="cli-kpi"><b className={pend.length ? "r" : ""}>{euros(pend.reduce((s, p) => s + (p.importe ?? 0), 0))}</b><span>{pend.length} pendiente{pend.length === 1 ? "" : "s"}</span></div>
        <div className="cli-kpi"><b>{f.renovaciones.filter((r) => r.estado === "renovada").length}</b><span>Renovaciones</span></div>
      </section>
      <section className="cli-caja">
        <h2>Pagos</h2>
        {!f.pagos.length ? <p className="meta">Sin pagos registrados.</p> : (
          <div className="cli-tabla-wrap">
            <table className="cli-tabla">
              <thead><tr><th>Fecha</th><th>Concepto</th><th>Fase</th><th>Importe</th><th>Método</th><th>Estado</th></tr></thead>
              <tbody>
                {f.pagos.map((p) => (
                  <tr key={p.id}>
                    <td>{fecha(p.fecha)}</td>
                    <td>{p.concepto || p.tipo_venta || (p.cuota ? `Cuota ${p.cuota}` : "—")}{(p.closer || p.setter) && <span className="meta"> · {[p.closer && `closer ${p.closer}`, p.setter && `setter ${p.setter}`].filter(Boolean).join(", ")}</span>}</td>
                    <td>{p.fase ?? "—"}</td>
                    <td>{euros(p.importe)}</td>
                    <td>{p.metodo ?? "—"}</td>
                    <td><span className={"pill " + (p.estado === "pagado" ? "good" : "bad")}>{p.estado === "pagado" ? "Pagado" : "Pendiente"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <div className="cli-grid">
        <section className="cli-caja">
          <h2>Renovaciones</h2>
          {!f.renovaciones.length ? <p className="meta">Ninguna.</p> : f.renovaciones.map((r) => (
            <div key={r.creada} className="cli-linea">
              <span className={"pill " + (r.estado === "renovada" ? "good" : r.estado === "baja" ? "bad" : "")}>{r.estado ?? "—"}</span>
              <span>{r.estado === "baja" ? `${fecha(r.fecha_baja)}${r.motivo_baja ? " · " + r.motivo_baja : ""}` : `${fecha(r.fecha)} · ${r.semanas ?? "?"} sem · ${euros(r.importe)}${r.ticket ? " · " + r.ticket : ""}`}</span>
            </div>
          ))}
        </section>
        <section className="cli-caja">
          <h2>Pausas</h2>
          {!f.pausas.length ? <p className="meta">Ninguna.</p> : f.pausas.map((p, i) => (
            <div key={i} className="cli-linea">
              <span className={"pill " + (p.estado === "activa" ? "warn" : "")}>{p.estado}</span>
              <span>{fecha(p.inicio)} → {fecha(p.fin)}{p.semanas ? ` · ${p.semanas} sem` : ""}{p.motivo ? ` · ${p.motivo}` : ""}</span>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

function Llamadas({ f }: { f: Ficha }) {
  return (
    <div className="cli-grid">
      <section className="cli-caja">
        <h2>Llamadas de seguimiento</h2>
        {!f.llamadas.length ? <p className="meta">Sin llamadas.</p> : f.llamadas.map((l) => (
          <div key={l.numero} className="cli-linea">
            <span className={"pill " + (l.agendada ? "good" : "")}>Nº {l.numero}</span>
            <span>{l.agendada ? `Agendada ${fecha(l.agendada)}${l.hora ? " " + l.hora.slice(0, 5) : ""}` : `Toca ${fecha(l.programada)}`}{l.tipo ? ` · ${l.tipo}` : ""}{l.notas ? ` · ${l.notas}` : ""} {l.grabacion && <a href={l.grabacion} target="_blank" rel="noreferrer">Grabación ↗</a>}</span>
          </div>
        ))}
      </section>
      <section className="cli-caja">
        <h2>Menús</h2>
        {!f.menus.length ? <p className="meta">Sin menús.</p> : f.menus.map((m) => (
          <div key={m.numero} className="cli-linea">
            <span className={"pill " + (m.entrega ? "good" : "warn")}>Menú {m.numero}</span>
            <span>{m.entrega ? `Entregado ${fecha(m.entrega)}` : `Límite ${fecha(m.limite)}`}{m.notas ? ` · ${m.notas}` : ""} {m.enlace && <a href={m.enlace} target="_blank" rel="noreferrer">Abrir ↗</a>}</span>
          </div>
        ))}
      </section>
    </div>
  );
}

function Fotos({ f }: { f: Ficha }) {
  const semanas = useMemo(() => {
    const m = new Map<number, Ficha["fotos"]>();
    for (const x of f.fotos) m.set(x.semana, [...(m.get(x.semana) ?? []), x]);
    return [...m.entries()];
  }, [f.fotos]);
  if (!semanas.length) return <div className="empty">Sin fotos de progreso.</div>;
  return (
    <>
      {semanas.map(([s, fs]) => (
        <section key={s} className="cli-caja">
          <h2>Semana {s}</h2>
          <div className="cli-fotos">
            {fs.map((x) => (
              <a key={x.ruta} href={urlFoto(x.ruta)} target="_blank" rel="noreferrer" className="cli-foto">
                <img src={urlFoto(x.ruta)} alt={`${x.tipo}, semana ${s}`} loading="lazy" />
                <span className="meta">{x.etiqueta || x.tipo}</span>
              </a>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
