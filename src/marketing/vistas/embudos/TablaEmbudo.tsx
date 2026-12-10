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

const fCorta = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit" }) : "sin fecha");
const fuenteTxt = (m: Metrica) => FUENTES.find((f) => f.k === m.fuente)?.t ?? m.fuente ?? "";

export function TablaEmbudo({ emb, eds, editor, onCambiar, onNueva, onBorrar, onRefrescar, irAMetricas }: Props) {
  const [meter, setMeter] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const ms = emb.metricas;
  const calc = useMemo(() => new Map(eds.map((e) => [e.id, calcular(ms, e)])), [eds, ms]);
  const usaAuto = ms.some((m) => m.origen === "auto");

  if (!ms.length) return (
    <div className="empty">
      Este embudo todavía no tiene métricas.{" "}
      {editor && <button className="btn primary" type="button" onClick={irAMetricas}>Crear métricas</button>}
    </div>
  );

  const valoresDe = (k: string, salvo?: string) => eds.filter((e) => e.id !== salvo).map((e) => calc.get(e.id)!.get(k)?.v).filter((v): v is number => v != null);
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
        <span>⚡ automática (conexión)</span><span>ƒ calculada con fórmula</span><span>✎ metida a mano</span>
        <span>Colores: frente al objetivo de la métrica, o si no tiene, frente a la mediana de las otras ediciones.</span>
        <span>Pulsa el nombre de una edición para cambiar fechas, notas o borrarla.</span>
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
              {grupos(ms).map((g) => (
                <Fragment key={g.g}>
                  <tr className="grp"><td className="nm">{g.g}</td><td colSpan={eds.length + (eds.length > 1 ? 1 : 0)} /></tr>
                  {g.ms.map((m) => {
                    const med = mediana(valoresDe(m.k));
                    return (
                      <tr key={m.k}>
                        <td className="nm" title={m.ayuda || undefined}>
                          {m.n}
                          <small>{m.origen === "formula" ? m.f : m.origen === "auto" ? fuenteTxt(m) : "a mano"}{m.obj != null ? ` · objetivo ${fmt(m.obj, m.fmt)}` : ""}</small>
                        </td>
                        {eds.map((e) => (
                          <Celda key={e.id} m={m} ed={e} val={calc.get(e.id)!} otras={valoresDe(m.k, e.id)} meter={meter} onCambiar={onCambiar} />
                        ))}
                        {eds.length > 1 && <td className="v med"><b>{fmt(med, m.fmt)}</b></td>}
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

function Celda({ m, ed, val, otras, meter, onCambiar }: { m: Metrica; ed: Edicion; val: Map<string, Valor>; otras: number[]; meter: boolean; onCambiar: Props["onCambiar"] }) {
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
    const ph = r.de && r.de !== "manual" ? aTexto(r.v, m.fmt) : "";
    return (
      <td className="v">
        <input type="text" inputMode="decimal" aria-label={`${m.n} · ${ed.nombre}`} className={(mal ? "mal " : "") + (m.origen !== "manual" ? "auto" : "")}
          value={txt ?? aTexto(manual, m.fmt)} placeholder={ph} onChange={(e) => setTxt(e.target.value)} onBlur={guardar}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setTxt(null); }}
          title={m.origen !== "manual" ? "Vacío = usar el dato automático o la fórmula. Lo que escribas manda." : undefined} />
        {m.fmt === "pct" && <i>%</i>}
      </td>
    );
  }

  const color = semaforo(r.v, m, otras);
  const marca = r.de === "auto" ? "⚡" : r.de === "formula" ? "ƒ" : r.de === "manual" && m.origen !== "manual" ? "✎" : "";
  return (
    <td className={"v " + color}>
      <b>{fmt(r.v, m.fmt)}</b>{marca && <i title={r.de === "auto" ? "Dato automático" : r.de === "formula" ? "Calculado" : "Metido a mano (sustituye al automático)"}>{marca}</i>}
      {r.v != null && m.rel?.map((x) => {
        const base = val.get(x.k)?.v;
        return base ? <small key={x.k}>{fmt(r.v! / base, "pct")} {x.t}</small> : null;
      })}
    </td>
  );
}

function PanelEdicion({ ed, emb, editor, onCambiar, onBorrar, onRefrescar, onCerrar }: {
  ed: Edicion; emb: Embudo; editor: boolean; onCambiar: Props["onCambiar"]; onBorrar: () => Promise<void>; onRefrescar: () => void; onCerrar: () => void;
}) {
  const [f, setF] = useState({ nombre: ed.nombre, inicio: ed.inicio ?? "", fin: ed.fin ?? "", fecha_clave: ed.fecha_clave ?? "", notas: ed.notas, filtro: ed.cfg?.meta?.filtro ?? "" });
  const [seguro, setSeguro] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const usaMeta = emb.metricas.some((m) => m.origen === "auto" && m.fuente?.startsWith("meta."));
  return (
    <section className="con-card" style={{ margin: "10px 0" }}>
      <h3>{ed.nombre}<button className="btn ghost" type="button" onClick={onCerrar}>Cerrar</button></h3>
      <div className="formrow">
        <label>Nombre<input type="text" value={f.nombre} onChange={set("nombre")} disabled={!editor} /></label>
        <label>Inicio captación<input type="date" value={f.inicio} onChange={set("inicio")} disabled={!editor} /></label>
        <label>Fin captación<input type="date" value={f.fin} onChange={set("fin")} disabled={!editor} /></label>
        <label>{emb.fecha_clave_nombre}<input type="date" value={f.fecha_clave} onChange={set("fecha_clave")} disabled={!editor} /></label>
      </div>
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
          <button className="btn primary" type="button" onClick={() => onCambiar(ed.id, {
            nombre: f.nombre.trim() || ed.nombre, inicio: f.inicio || null, fin: f.fin || null, fecha_clave: f.fecha_clave || null, notas: f.notas,
            cfg: { ...ed.cfg, meta: { ...(ed.cfg?.meta ?? {}), filtro: f.filtro.trim() || undefined } },
          }).then(onCerrar)}>Guardar</button>
          {usaMeta && <button className="btn" type="button" onClick={onRefrescar}>↻ Leer de Meta ahora</button>}
          <span className="sp" />
          {!seguro ? <button className="btn danger" type="button" onClick={() => setSeguro(true)}>Borrar</button>
            : <button className="btn danger" type="button" onClick={onBorrar}>Sí, borrar {ed.nombre}</button>}
        </div>
      )}
    </section>
  );
}
