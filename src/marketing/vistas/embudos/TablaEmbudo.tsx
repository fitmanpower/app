"use client";
// Tabla de resultados de un embudo: una fila por métrica (agrupadas) y una columna por edición, con la mediana.
// En modo «Meter datos» cada celda es un cuadro: lo escrito a mano manda sobre lo automático y sobre la fórmula.
import { Fragment, useMemo, useState } from "react";
import { aTexto, calcular, fmt, grupos, leerNumero, mediana, semaforo, FUENTES, type Edicion, type Embudo, type Metrica, type Valor } from "../../embudos/logica";

type Props = {
  emb: Embudo; eds: Edicion[]; editor: boolean;
  onCambiar: (id: string, c: Partial<Edicion>) => Promise<void>;
  onNueva: () => Promise<string | null>;
  onBorrar: (id: string) => Promise<void>;
  onRefrescar: (id?: string) => Promise<void>;
  irAMetricas: () => void;
};
type Calc = Map<string, Valor>;

const fCorta = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit" }) : "sin fecha");
const HERR: Record<string, string> = { meta: "Meta Ads", ghl: "GoHighLevel", sendflow: "Sendflow", youtube: "YouTube", gemini: "IA", calendario: "Calendario de la app" };

/** «leads / visitas_landing» → «Registros ÷ Visitas a la página». */
function formulaLegible(f: string, ms: Metrica[]) {
  const nombre = new Map(ms.map((m) => [m.k, m.n]));
  return f.replace(/[a-z_][a-z0-9_]*/gi, (k) => nombre.get(k) ?? k).replace(/\//g, "÷").replace(/\*/g, "×");
}
function origenTxt(m: Metrica, ms: Metrica[]) {
  if (m.origen === "formula" && m.f) return formulaLegible(m.f, ms);
  if (m.origen === "auto") {
    const f = FUENTES.find((x) => x.k === m.fuente);
    if (!f) return m.fuente ?? "";
    const h = HERR[f.herramienta] ?? f.herramienta;
    return f.listo ? `⚡ ${h}` : `⏳ ${h} (aún sin conectar: mientras, a mano)`;
  }
  return "a mano";
}
/** Valor por el que se colorea: el número, o el % respecto a rel[0] si la métrica se juzga por %. */
function valorColor(m: Metrica, c: Calc): number | null {
  const v = c.get(m.k)?.v ?? null;
  if (m.color !== "pct" || !m.rel?.length) return v;
  const base = c.get(m.rel[0].k)?.v;
  return v != null && base ? v / base : null;
}
const videoId = (s: string) => s.match(/(?:v=|youtu\.be\/|live\/|video\/|shorts\/)([A-Za-z0-9_-]{11})/)?.[1] ?? (/^[A-Za-z0-9_-]{11}$/.test(s.trim()) ? s.trim() : null);
const urlStudio = (id: string) => `https://studio.youtube.com/video/${id}/analytics/tab-overview/period-default`;

export function TablaEmbudo({ emb, eds, editor, onCambiar, onNueva, onBorrar, onRefrescar, irAMetricas }: Props) {
  const [meter, setMeter] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const ms = emb.metricas;
  const calc = useMemo(() => new Map(eds.map((e) => [e.id, calcular(ms, e)])), [eds, ms]);
  const usaAuto = ms.some((m) => m.origen === "auto");
  const visibles = meter ? ms : ms.filter((m) => !m.oculta);

  if (!ms.length) return (
    <div className="empty">
      Este embudo todavía no tiene pasos.{" "}
      {editor && <button className="btn primary" type="button" onClick={irAMetricas}>Elegir pasos</button>}
    </div>
  );

  const colorDe = (m: Metrica, salvo?: string) => eds.filter((e) => e.id !== salvo).map((e) => valorColor(m, calc.get(e.id)!)).filter((v): v is number => v != null);
  const edAbierta = eds.find((e) => e.id === abierta) ?? null;

  return (
    <>
      <div className="bar">
        {editor && <button className="btn primary" type="button" onClick={async () => { const id = await onNueva(); if (id) setAbierta(id); }}>+ {emb.edicion_nombre}</button>}
        {editor && <button className="btn" type="button" aria-pressed={meter} onClick={() => setMeter(!meter)}>{meter ? "✓ Terminar de meter datos" : "✎ Meter datos"}</button>}
        {editor && usaAuto && <button className="btn" type="button" onClick={() => onRefrescar()}>↻ Actualizar automáticas</button>}
        <span className="sp" />
      </div>
      <div className="leyenda">
        <span>⚡ sale solo · ⏳ saldrá solo cuando conectes la herramienta</span>
        <span>Colores: frente al objetivo, o si no hay, frente a la mediana de las otras ediciones.</span>
        <span>Pulsa el nombre de una edición para cambiar fechas, vídeos de las clases o notas.</span>
      </div>

      {edAbierta && <PanelEdicion key={edAbierta.id} ed={edAbierta} emb={emb} editor={editor} onCambiar={onCambiar} onBorrar={async () => { await onBorrar(edAbierta.id); setAbierta(null); }}
        onRefrescar={() => onRefrescar(edAbierta.id)} onCerrar={() => setAbierta(null)} />}

      {!eds.length ? <div className="empty">Aún no hay ninguna edición. Pulsa «+ {emb.edicion_nombre}» para crear la primera.</div> : (
        <div className="ctw">
          <table className="emb-tab">
            <thead>
              <tr>
                <th className="nm">Métrica</th>
                {eds.map((e) => (
                  <th key={e.id}>
                    <button type="button" onClick={() => setAbierta(abierta === e.id ? null : e.id)} title="Editar edición">{e.nombre}</button>
                    <small>{fCorta(e.fecha_clave)}</small>
                    {e.auto_error && <small className="err" title={e.auto_error}>⚠ conexión</small>}
                  </th>
                ))}
                {eds.length > 1 && <th>Mediana<small>de todas</small></th>}
              </tr>
            </thead>
            <tbody>
              {grupos(visibles).map((g) => (
                <Fragment key={g.g}>
                  <tr className="grp"><td className="nm">{g.g}</td><td colSpan={eds.length + (eds.length > 1 ? 1 : 0)} /></tr>
                  {g.ms.map((m) => {
                    const med = mediana(eds.map((e) => calc.get(e.id)!.get(m.k)?.v).filter((v): v is number => v != null));
                    const medPct = m.color === "pct" ? mediana(colorDe(m)) : null;
                    const objTxt = m.obj != null ? (m.color === "pct" ? `objetivo ${fmt(m.obj, "pct")} ${m.rel?.[0]?.t ?? ""}` : `objetivo ${fmt(m.obj, m.fmt)}`) : "";
                    return (
                      <tr key={m.k}>
                        <td className="nm">
                          {m.n}
                          {m.ayuda && <small className="ayuda">{m.ayuda}</small>}
                          <small>{origenTxt(m, ms)}{objTxt ? ` · ${objTxt}` : ""}</small>
                        </td>
                        {eds.map((e) => (
                          <Celda key={e.id} m={m} ed={e} val={calc.get(e.id)!} otras={colorDe(m, e.id)} meter={meter} onCambiar={onCambiar} />
                        ))}
                        {eds.length > 1 && <td className="v med"><b>{fmt(med, m.fmt)}</b>{medPct != null && <small>{fmt(medPct, "pct")} {m.rel?.[0]?.t}</small>}</td>}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Celda({ m, ed, val, otras, meter, onCambiar }: { m: Metrica; ed: Edicion; val: Calc; otras: number[]; meter: boolean; onCambiar: Props["onCambiar"] }) {
  const r = val.get(m.k) ?? { v: null, de: null };
  const [txt, setTxt] = useState<string | null>(null);
  const mal = txt != null && Number.isNaN(leerNumero(txt, m.fmt));

  if (meter) {
    const manual = ed.valores?.[m.k];
    const guardar = () => {
      if (txt == null) return;
      const n = leerNumero(txt, m.fmt);
      if (Number.isNaN(n)) return;
      const v = { ...(ed.valores ?? {}) };
      if (n == null) delete v[m.k]; else v[m.k] = n;
      setTxt(null);
      if (n !== (manual ?? null)) onCambiar(ed.id, { valores: v });
    };
    const ph = r.de && r.de !== "manual" ? aTexto(r.v, m.fmt) : m.fmt === "tiempo" ? "h:mm:ss" : "";
    return (
      <td className="v">
        <input type="text" inputMode="decimal" aria-label={`${m.n} · ${ed.nombre}`} className={(mal ? "mal " : "") + (m.origen !== "manual" ? "auto" : "")}
          value={txt ?? aTexto(manual, m.fmt)} placeholder={ph} onChange={(e) => setTxt(e.target.value)} onBlur={guardar}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setTxt(null); }}
          title={m.origen !== "manual" ? "Vacío = usar el dato automático o el cálculo. Lo que escribas manda." : undefined} />
        {m.fmt === "pct" && <i>%</i>}
      </td>
    );
  }

  const color = semaforo(valorColor(m, val), m.color === "pct" ? { ...m, fmt: "pct" } : m, otras);
  const marca = r.de === "auto" ? "⚡" : r.de === "manual" && m.origen !== "manual" ? "✎" : "";
  const vid = m.clase && m.k.startsWith("asis_") ? ed.cfg?.videos?.[m.clase] : undefined;
  return (
    <td className={"v " + (m.color === "pct" ? "" : color)}>
      <b>{fmt(r.v, m.fmt)}</b>{marca && <i title={r.de === "auto" ? "Dato automático" : "Metido a mano (sustituye al automático)"}>{marca}</i>}
      {r.v != null && m.rel?.map((x, i) => {
        if (x.modo === "valor") {
          const o = val.get(x.k)?.v;
          return o == null ? null : <small key={x.k}>{fmt(o, "pct")} {x.t}</small>;
        }
        const base = val.get(x.k)?.v;
        if (!base) return null;
        if (x.modo === "caida") {
          const d = r.v! / base - 1;
          return <small key={x.k} className={d < 0 ? "baja" : ""}>{d > 0 ? "+" : ""}{fmt(d, "pct")} {x.t}</small>;
        }
        const pct = <>{fmt(r.v! / base, "pct")} {x.t}</>;
        return i === 0 && m.color === "pct" ? <small key={x.k} className={"pc " + color}><b>{pct}</b></small> : <small key={x.k}>{pct}</small>;
      })}
      {vid && <a className="vid" href={urlStudio(vid)} target="_blank" rel="noopener noreferrer" title="Abrir en YouTube Studio">▶ YouTube Studio</a>}
    </td>
  );
}

function PanelEdicion({ ed, emb, editor, onCambiar, onBorrar, onRefrescar, onCerrar }: {
  ed: Edicion; emb: Embudo; editor: boolean; onCambiar: Props["onCambiar"]; onBorrar: () => Promise<void>; onRefrescar: () => void; onCerrar: () => void;
}) {
  const clases = [...new Set(emb.metricas.filter((m) => m.clase).map((m) => m.clase!))];
  const nombreClase = (c: string) => emb.metricas.find((m) => m.k === `asis_${c}`)?.n.replace(/^Asistencia /, "") ?? c;
  const [f, setF] = useState({ nombre: ed.nombre, inicio: ed.inicio ?? "", fin: ed.fin ?? "", fecha_clave: ed.fecha_clave ?? "", notas: ed.notas, filtro: ed.cfg?.meta?.filtro ?? "" });
  const [videos, setVideos] = useState<Record<string, string>>(ed.cfg?.videos ?? {});
  const [seguro, setSeguro] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const usaMeta = emb.metricas.some((m) => m.origen === "auto" && m.fuente?.startsWith("meta."));
  const vidsLimpios = Object.fromEntries(Object.entries(videos).map(([k, v]) => [k, videoId(v) ?? ""]).filter(([, v]) => v));
  const malos = Object.entries(videos).filter(([, v]) => v.trim() && !videoId(v)).map(([k]) => k);
  return (
    <section className="con-card" style={{ margin: "10px 0" }}>
      <h3>{ed.nombre}<button className="btn ghost" type="button" onClick={onCerrar}>Cerrar</button></h3>
      <div className="formrow">
        <label>Nombre<input type="text" value={f.nombre} onChange={set("nombre")} disabled={!editor} /></label>
        <label>Empieza la captación<input type="date" value={f.inicio} onChange={set("inicio")} disabled={!editor} /></label>
        <label>Termina la captación<input type="date" value={f.fin} onChange={set("fin")} disabled={!editor} /></label>
        <label>{emb.fecha_clave_nombre}<input type="date" value={f.fecha_clave} onChange={set("fecha_clave")} disabled={!editor} /></label>
      </div>
      {clases.length > 0 && (
        <>
          <p className="meta" style={{ margin: 0 }}>Vídeo de YouTube de cada clase (enlace del directo). Con él, la tabla enlaza a YouTube Studio y la app podrá leer asistencia y retención solas.</p>
          <div className="formrow">
            {clases.map((c) => (
              <label key={c} style={{ flex: "1 1 220px" }}>{nombreClase(c)}
                <input type="url" value={videos[c] ?? ""} placeholder="https://youtube.com/live/…" disabled={!editor} className={malos.includes(c) ? "mal" : ""}
                  onChange={(e) => setVideos({ ...videos, [c]: e.target.value })} />
              </label>
            ))}
          </div>
        </>
      )}
      {usaMeta && (
        <div className="formrow">
          <label style={{ flex: 1 }}>Campañas de Meta de esta edición: el nombre contiene
            <input type="text" value={f.filtro} onChange={set("filtro")} disabled={!editor} placeholder={`Vacío = el del embudo (${emb.cfg?.meta?.filtro || "toda la cuenta"})`} />
          </label>
        </div>
      )}
      <label className="meta" style={{ display: "flex", flexDirection: "column", gap: 4 }}>Notas
        <textarea rows={2} value={f.notas} onChange={set("notas")} disabled={!editor} placeholder="Qué cambió en esta edición, qué falta…" />
      </label>
      {ed.auto_error && <p className="err">⚠ {ed.auto_error}</p>}
      {ed.auto_at && !ed.auto_error && <p className="meta">Datos automáticos leídos el {new Date(ed.auto_at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}.</p>}
      {editor && (
        <div className="bar">
          <button className="btn primary" type="button" disabled={malos.length > 0} onClick={() => onCambiar(ed.id, {
            nombre: f.nombre.trim() || ed.nombre, inicio: f.inicio || null, fin: f.fin || null, fecha_clave: f.fecha_clave || null, notas: f.notas,
            cfg: { ...ed.cfg, videos: vidsLimpios, meta: { ...(ed.cfg?.meta ?? {}), filtro: f.filtro.trim() || undefined } },
          }).then(onCerrar)}>Guardar</button>
          {malos.length > 0 && <span className="err">Algún enlace de YouTube no es válido</span>}
          {usaMeta && <button className="btn" type="button" onClick={onRefrescar}>↻ Leer de Meta ahora</button>}
          <span className="sp" />
          {!seguro ? <button className="btn danger" type="button" onClick={() => setSeguro(true)}>Borrar</button>
            : <button className="btn danger" type="button" onClick={onBorrar}>Sí, borrar {ed.nombre}</button>}
        </div>
      )}
    </section>
  );
}
