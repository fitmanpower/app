"use client";
// Ficha de una clienta, con la misma organización que un panel de entrenador:
// Planificación, Información (datos, pagos, historial), Nutrición, Archivos, Evolución y Chat.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { guardarCliente, guardarPago, guardarSemana, leerFicha, urlFoto, type Ficha, type Pago, type Semana } from "./datos";
import { euros, fecha, iniciales, nombreDe } from "./logica";
import { FormCliente, FormPago, FormSemana, Modal, lunes } from "./Formularios";

const PESTANAS = [
  ["planificacion", "Planificación", "Entrenos, tareas y programas"],
  ["informacion", "Información", "Datos, pagos e historial"],
  ["nutricion", "Nutrición", "Menús y planes"],
  ["archivos", "Archivos", "Documentos compartidos"],
  ["evolucion", "Evolución", "Peso, seguimiento y fotos"],
  ["chat", "Chat", "Mensajes con la clienta"],
] as const;
type Pest = (typeof PESTANAS)[number][0];
const DIAS = ["L", "M", "X", "J", "V", "S", "D"];
const si = (b: boolean | null | undefined) => (b == null ? "—" : b ? "Sí" : "No");

type Edicion = { tipo: "cliente" } | { tipo: "semana"; s?: Semana } | { tipo: "pago"; p?: Pago } | null;
type Acciones = { editor: boolean; editar: (e: Edicion) => void };

export function VistaFicha({ id }: { id: number }) {
  const { sesion, aviso, editor } = useMarketing();
  const [f, setF] = useState<Ficha | null | "error">(null);
  const [pest, setPest] = useState<Pest>("informacion");
  const [ahora] = useState(() => Date.now());
  const [edicion, setEdicion] = useState<Edicion>(null);
  const [guardando, setGuardando] = useState(false);

  const recargar = useCallback(() => leerFicha(sesion.empresaId, id).then(setF, (e) => { setF("error"); aviso("No se pudo abrir la ficha: " + e.message); }), [sesion.empresaId, id, aviso]);
  useEffect(() => { recargar(); }, [recargar]);

  const guardar = async (fn: () => Promise<unknown>, ok: string) => {
    setGuardando(true);
    try { await fn(); await recargar(); setEdicion(null); aviso(ok); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
    finally { setGuardando(false); }
  };

  if (f === null) return <div className="empty">Cargando ficha…</div>;
  if (f === "error") return <div className="empty">No se pudo abrir esta clienta. <Link href="/clientes">Volver al listado</Link></div>;

  const c = f.cliente, nom = nombreDe(c);
  const pausas = f.pausas.filter((p) => p.estado === "activa" || p.estado === "finalizada").reduce((s, p) => s + (p.semanas ?? 0), 0);
  const fin = c.inicio && c.semanas ? new Date(new Date(c.inicio + "T12:00").getTime() + (c.semanas + pausas) * 7 * 864e5).toISOString().slice(0, 10) : null;
  const sem = c.inicio && c.semanas ? Math.min(c.semanas, Math.max(0, Math.floor((ahora - new Date(c.inicio + "T12:00").getTime()) / 6048e5) + 1 - pausas)) : null;
  const acc: Acciones = { editor, editar: setEdicion };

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
        {editor && <button type="button" className="btn" onClick={() => setEdicion({ tipo: "cliente" })}>Editar datos</button>}
        {sem != null && c.semanas && (
          <div className="cli-ficha-prog">
            <span className="meta">Semana {sem} de {c.semanas} · termina {fecha(fin)}</span>
            <span className="cli-prog ancho" aria-hidden><i style={{ width: `${(sem / c.semanas) * 100}%` }} /></span>
          </div>
        )}
      </header>

      <nav className="cli-secciones" aria-label="Secciones de la ficha">
        {PESTANAS.map(([k, t, d]) => (
          <button key={k} type="button" className={"cli-seccion" + (pest === k ? " on" : "")} aria-current={pest === k ? "page" : undefined} onClick={() => setPest(k)}>
            <b>{t}</b><span>{d}</span>
          </button>
        ))}
      </nav>

      {pest === "planificacion" && <Proximamente t="Planificación" d="Calendario de tareas de la clienta: workouts, pasos, fotos de comida, formularios, mensajes y vídeos programados, y programas de varias semanas. Llega en la fase de Librería y planificación." />}
      {pest === "informacion" && <Informacion f={f} fin={fin} pausas={pausas} ahora={ahora} acc={acc} />}
      {pest === "nutricion" && <Nutricion f={f} />}
      {pest === "archivos" && <Proximamente t="Archivos" d="Documentos que compartes con la clienta (contrato, guías, PDF). Llega con la app de la clienta." />}
      {pest === "evolucion" && <Evolucion f={f} acc={acc} ahora={ahora} />}
      {pest === "chat" && <Proximamente t="Chat" d="Mensajes directos con la clienta desde la app. Llega con la app de la clienta." />}

      {edicion?.tipo === "cliente" && (
        <Modal titulo="Editar datos" onCerrar={() => setEdicion(null)}>
          <FormCliente empresaId={sesion.empresaId} inicial={c} guardando={guardando} onCancelar={() => setEdicion(null)}
            onGuardar={(d) => guardar(() => guardarCliente(sesion.empresaId, id, d), "Datos guardados")} />
        </Modal>
      )}
      {edicion?.tipo === "semana" && (
        <Modal titulo={edicion.s ? `Semana del ${fecha(edicion.s.semana)}` : "Apuntar semana"} onCerrar={() => setEdicion(null)}>
          <FormSemana inicial={edicion.s} semana={edicion.s?.semana ?? lunes(new Date(ahora))} guardando={guardando} onCancelar={() => setEdicion(null)}
            onGuardar={(s, d) => guardar(() => guardarSemana(sesion.empresaId, id, s, d), "Semana guardada")} />
        </Modal>
      )}
      {edicion?.tipo === "pago" && (
        <Modal titulo={edicion.p ? "Editar pago" : "Nuevo pago"} onCerrar={() => setEdicion(null)}>
          <FormPago inicial={edicion.p} guardando={guardando} onCancelar={() => setEdicion(null)}
            onGuardar={(d) => guardar(() => guardarPago(sesion.empresaId, id, edicion.p?.id ?? null, d), "Pago guardado")}
            onBorrar={edicion.p ? () => { if (confirm("¿Eliminar este pago?")) guardar(() => guardarPago(sesion.empresaId, id, edicion.p!.id, { borrar: true }), "Pago eliminado"); } : undefined} />
        </Modal>
      )}
    </>
  );
}

function Proximamente({ t, d }: { t: string; d: string }) {
  return <div className="empty cli-prox"><b>{t}</b><br />{d}</div>;
}

function Dato({ t, v }: { t: string; v: React.ReactNode }) {
  return <div><dt>{t}</dt><dd>{v ?? "—"}</dd></div>;
}

function Informacion({ f, fin, pausas, ahora, acc }: { f: Ficha; fin: string | null; pausas: number; ahora: number; acc: Acciones }) {
  const [sub, setSub] = useState<"general" | "pagos" | "historial">("general");
  return (
    <>
      <nav className="ven-subtabs" aria-label="Información">
        {([["general", "General"], ["pagos", "Pagos"], ["historial", "Historial"]] as const).map(([k, t]) => (
          <button key={k} type="button" className={"ven-subtab cli-tabbtn" + (sub === k ? " on" : "")} onClick={() => setSub(k)}>{t}</button>
        ))}
      </nav>
      {sub === "general" && <General f={f} fin={fin} pausas={pausas} ahora={ahora} />}
      {sub === "pagos" && <Pagos f={f} acc={acc} />}
      {sub === "historial" && <Historial f={f} />}
    </>
  );
}

function General({ f, fin, pausas, ahora }: { f: Ficha; fin: string | null; pausas: number; ahora: number }) {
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

function Evolucion({ f, acc, ahora }: { f: Ficha; acc: Acciones; ahora: number }) {
  const actual = lunes(new Date(ahora));
  const hay = f.seguimiento.some((s) => s.semana === actual);
  return (
    <>
      {acc.editor && (
        <div className="bar">
          <button type="button" className="btn primary" onClick={() => acc.editar({ tipo: "semana", s: f.seguimiento.find((s) => s.semana === actual) })}>{hay ? "Editar esta semana" : "Apuntar esta semana"}</button>
          <button type="button" className="btn" onClick={() => acc.editar({ tipo: "semana" })}>Apuntar otra semana</button>
        </div>
      )}
      <section className="cli-caja"><h2>Peso</h2><GraficaPeso datos={f.seguimiento} objetivo={f.cliente.peso_obj} /></section>
      <section className="cli-caja">
        <h2>Seguimiento semanal</h2>
        {!f.seguimiento.length ? <p className="meta">Sin semanas registradas.</p> : (
          <div className="cli-tabla-wrap">
            <table className="cli-tabla">
              <thead><tr><th>Semana</th><th>Peso</th><th>Pasos</th><th>Entrenos</th><th>Formulario</th><th>Notas</th>{acc.editor && <th />}</tr></thead>
              <tbody>
                {f.seguimiento.map((s) => (
                  <tr key={s.semana}>
                    <td>{fecha(s.semana)}</td>
                    <td>{s.peso ?? "—"}{s.nota_peso && <span className="meta"> · {s.nota_peso}</span>}</td>
                    <td>{s.pasos?.toLocaleString("es-ES") ?? "—"}</td>
                    <td><span className="cli-dias" aria-label={`${s.entrenos} entrenos`}>{s.dias.map((d, i) => <i key={i} className={d ? "on" : ""}>{DIAS[i]}</i>)}</span></td>
                    <td>{s.formulario ? "✓" : "—"}</td>
                    <td className="cli-nota-c">{[s.problemas && `⚠ ${s.problemas}`, s.notas].filter(Boolean).join(" · ") || <span className="meta">—</span>}</td>
                    {acc.editor && <td><button type="button" className="btn small" onClick={() => acc.editar({ tipo: "semana", s })}>Editar</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <h2 className="cli-h2">Imágenes de progreso</h2>
      <Fotos f={f} />
    </>
  );
}

function Pagos({ f, acc }: { f: Ficha; acc: Acciones }) {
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
        <div className="cli-caja-cab"><h2>Pagos</h2>{acc.editor && <button type="button" className="btn primary" onClick={() => acc.editar({ tipo: "pago" })}>Añadir pago</button>}</div>
        {!f.pagos.length ? <p className="meta">Sin pagos registrados.</p> : (
          <div className="cli-tabla-wrap">
            <table className="cli-tabla">
              <thead><tr><th>Fecha</th><th>Concepto</th><th>Fase</th><th>Importe</th><th>Método</th><th>Estado</th>{acc.editor && <th />}</tr></thead>
              <tbody>
                {f.pagos.map((p) => (
                  <tr key={p.id}>
                    <td>{fecha(p.fecha)}</td>
                    <td>{p.concepto || p.tipo_venta || (p.cuota ? `Cuota ${p.cuota}` : "—")}{(p.closer || p.setter) && <span className="meta"> · {[p.closer && `closer ${p.closer}`, p.setter && `setter ${p.setter}`].filter(Boolean).join(", ")}</span>}</td>
                    <td>{p.fase ?? "—"}</td>
                    <td>{euros(p.importe)}</td>
                    <td>{p.metodo ?? "—"}</td>
                    <td><span className={"pill " + (p.estado === "pagado" ? "good" : "bad")}>{p.estado === "pagado" ? "Pagado" : "Pendiente"}</span></td>
                    {acc.editor && <td><button type="button" className="btn small" onClick={() => acc.editar({ tipo: "pago", p })}>Editar</button></td>}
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

function Historial({ f }: { f: Ficha }) {
  return (
    <>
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
      </div>
    </>
  );
}

function Nutricion({ f }: { f: Ficha }) {
  return (
    <div className="cli-grid">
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
