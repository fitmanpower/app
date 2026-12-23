"use client";
// Resultados de cada fecha: cuántas entran, cuánto aguantan, quién llega al botón y quién lo pulsa.
import { useEffect, useMemo, useState } from "react";
import { leerVisitas, type Sala, type SesionFecha } from "../datos";
import { cuando, curva, hms, type Visita } from "../modelo";
import { fechaCorta } from "./VistaSalas";

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "–");
export function Resultados({ sala, sesiones }: { sala: Sala; sesiones: SesionFecha[] }) {
  const [ahora] = useState(() => Date.now());
  const dadas = sesiones.filter((s) => Date.parse(s.empieza) <= ahora);
  const [sel, setSel] = useState<string | null>(null);
  const s = dadas.find((x) => x.id === sel) ?? dadas[0];
  if (!s) return <p className="empty">Aquí verás la asistencia cuando se dé la primera clase.</p>;
  return <>
    <label className="sl-sel">Fecha <select value={s.id} onChange={(e) => setSel(e.target.value)}>{dadas.map((x) => <option key={x.id} value={x.id}>{fechaCorta(x.empieza)}</option>)}</select></label>
    <Fecha key={s.id} sala={sala} s={s} />
  </>;
}
function Fecha({ sala, s }: { sala: Sala; s: SesionFecha }) {
  const [vs, setVs] = useState<Visita[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { leerVisitas(s.id).then(setVs, (e) => setError(String(e.message ?? e))); }, [s.id]);
  const c = useMemo(() => curva(vs ?? []), [vs]);
  if (error) return <p className="err">No se pudo leer: {error}</p>;
  if (!vs) return <div className="center">Cargando…</div>;
  const ven = vs.filter((v) => v.s_entra != null), pico = Math.max(0, ...c), media = ven.length ? ven.reduce((a, v) => a + v.visto_s, 0) / ven.length : 0;
  const boton = [...sala.guion].filter((x) => x.tipo === "boton").map((x) => cuando(x, s.lanzados ?? {})).sort((a, b) => a - b)[0];
  const llegan = boton === undefined ? null : ven.filter((v) => v.s_ult! >= boton).length, clics = vs.filter((v) => v.clic_at).length;
  const datos: [string, string, string?][] = [
    ["Ven la clase", String(ven.length), `${vs.length} entraron en la sala`], ["Pico", String(pico), "a la vez"], ["Tiempo medio", hms(media), sala.duracion_s && sala.modo === "video" ? `${pct(media, sala.duracion_s)} de la clase` : undefined],
    ...(llegan === null ? [] : [["Llegan al botón", String(llegan), pct(llegan, ven.length)] as [string, string, string]]), ["Pulsan", String(clics), pct(clics, llegan ?? ven.length)],
  ];
  const W = 600, H = 150, px = (i: number) => (c.length > 1 ? (i / (c.length - 1)) * W : 0), py = (n: number) => H - (pico ? (n / pico) * (H - 8) : 0);
  return <>
    <div className="sl-kpis">{datos.map(([t, n, d]) => <div key={t}><span>{t}</span><b>{n}</b>{d && <small>{d}</small>}</div>)}</div>
    {c.length > 1 && <figure className="sl-curva"><figcaption>Personas dentro, minuto a minuto</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`De ${c[0]} al empezar a ${c[c.length - 1]} al final, con un pico de ${pico}`}>
        <path d={`M0,${H} ${c.map((n, i) => `L${px(i)},${py(n)}`).join(" ")} L${W},${H}Z`} fill="var(--y)" opacity=".25" /><path d={c.map((n, i) => `${i ? "L" : "M"}${px(i)},${py(n)}`).join(" ")} fill="none" stroke="var(--y)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        {boton !== undefined && boton / 60 < c.length && <line x1={px(boton / 60)} x2={px(boton / 60)} y1="0" y2={H} stroke="var(--ink)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
      </svg><div className="sl-eje"><span>0 min</span>{boton !== undefined && <span>┆ sale el botón ({hms(boton)})</span>}<span>{c.length} min</span></div></figure>}
    <h2>Quién ha venido</h2>
    <div className="sl-tabla"><table><thead><tr><th>Nombre</th><th>Ha visto</th><th>Hasta</th><th>Botón</th></tr></thead>
      <tbody>{[...vs].sort((a, b) => b.visto_s - a.visto_s).slice(0, 300).map((v) => <tr key={v.id}><td><b>{v.nombre || "Sin nombre"}</b>{v.email && <small>{v.email}</small>}</td><td>{hms(v.visto_s)}</td><td>{v.s_ult != null ? hms(v.s_ult) : "–"}</td><td>{v.clic_at ? "✓" : ""}</td></tr>)}</tbody></table></div>
  </>;
}
