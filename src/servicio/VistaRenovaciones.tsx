"use client";
// Renovaciones: cuánto le queda a cada clienta, de la que antes acaba a la que más tarde. El coach ve las suyas; el head coach y el CEO, todas.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fdy, mon, today } from "@/clientes/base";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { BotonRenueva, QuitarReserva, Renovar, VerRenovada } from "./Renovar";
import { calcular, enMarcha, FUENTES, ordenar, textoQuedan, type Estado, type Fila, type Renovacion } from "./renovaciones";
import "@/metricas/metricas.css";
import "@/closer/closer.css";
import "./servicio.css";

type Filtro = "vencida" | "toca" | "pronto" | "bien" | "falta";
const FILTROS: { k: Filtro; t: string; d: string; color: string; es: Estado[] }[] = [
  { k: "vencida", t: "Ya acabaron", d: "sin renovar", color: "rojo", es: ["vencida"] },
  { k: "toca", t: "Toca renovar", d: "4 semanas o menos", color: "ambar", es: ["toca"] },
  { k: "pronto", t: "Pronto", d: "de 5 a 8 semanas", color: "", es: ["pronto"] },
  { k: "bien", t: "Con tiempo", d: "más de 8 semanas", color: "verde", es: ["bien"] },
  { k: "falta", t: "Falta un dato", d: "semana 0 o duración", color: "", es: ["sin0", "sinDuracion"] },
];
const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const SIN = "Sin coach";

export function VistaRenovaciones() {
  const { sesion, aviso } = useMarketing(), eid = sesion.empresaId;
  const [datos, setDatos] = useState<{ todas: boolean; filas: Fila[] } | null>(null);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState<Filtro | null>(null);
  const [coach, setCoach] = useState("");
  const [q, setQ] = useState("");
  const [ed, setEd] = useState<Renovacion | null>(null);
  const [renueva, setRenueva] = useState<{ r: Renovacion; que: "renovar" | "quitar" | "ver" } | null>(null);
  const leer = useCallback(async () => {
    const r = await supabase().rpc("mkt_renovaciones", { p_empresa: eid });
    if (r.error) setError(r.error.code === "PGRST202" ? "Se está terminando de publicar. Vuelve a entrar en un par de minutos." : r.error.message);
    else { setError(""); setDatos(r.data as { todas: boolean; filas: Fila[] }); }
  }, [eid]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura al entrar
  useEffect(() => { void leer(); }, [leer]);

  const hoy = today();
  const todo = useMemo(() => ordenar((datos?.filas ?? []).map((f) => calcular(f, hoy))), [datos, hoy]);
  const coaches = useMemo(() => [...new Set(todo.map((r) => r.coach ?? SIN))].sort((a, b) => Number(a === SIN) - Number(b === SIN) || a.localeCompare(b, "es")), [todo]);
  const suyas = todo.filter((r) => (!coach || (r.coach ?? SIN) === coach) && plano(r.nombre).includes(plano(q.trim())));
  const lista = filtro ? suyas.filter((r) => FILTROS.find((f) => f.k === filtro)!.es.includes(r.estado)) : suyas;

  if (error) return <main className="rn"><h1>Renovaciones</h1><p className="mt-mal" role="alert">{error}</p></main>;
  if (!datos) return <main className="rn"><h1>Renovaciones</h1><p className="meta">Cargando…</p></main>;
  return (
    <main className="rn">
      <h1>Renovaciones <span className="meta">· {datos.todas ? "todo el equipo" : "tus clientas"}</span></h1>
      {!todo.length ? <p className="mt-mirar">{datos.todas ? "Todavía no hay clientas activas." : "Todavía no tienes clientas asignadas."}</p> : <>
        <div className="mt-kpis">{FILTROS.map((f) => (
          <button key={f.k} type="button" className={`mt-kpi rn-kpi ${f.color}`} aria-pressed={filtro === f.k} onClick={() => setFiltro(filtro === f.k ? null : f.k)}>
            <span className="mt-kpi-t">{f.t}</span><b>{suyas.filter((r) => f.es.includes(r.estado)).length}</b><span className="mt-var">{f.d}</span>
          </button>
        ))}</div>
        <div className="rn-filtros">
          <input type="search" className="cl-input" placeholder="Buscar clienta" aria-label="Buscar clienta" value={q} onChange={(e) => setQ(e.target.value)} />
          {datos.todas && <select className="cl-input" aria-label="Coach" value={coach} onChange={(e) => setCoach(e.target.value)}><option value="">Todos los coaches</option>{coaches.map((c) => <option key={c}>{c}</option>)}</select>}
        </div>
        <div className="mt-tabla-caja">
          <table className="mt-tabla rn-tabla">
            <thead><tr><th>Clienta</th>{datos.todas && <th>Coach</th>}<th>Le queda</th><th>Acaba</th><th>Semana 0</th><th>Renovación</th><th><span className="rn-oculto">Corregir</span></th></tr></thead>
            <tbody>{lista.map((r, i) => (
              <tr key={r.cliente_id ?? `a${i}${r.nombre}`}>
                <td className="rn-nom">{r.cliente_id ? <Link href={`/clientes/ficha/${r.cliente_id}/planificacion`}>{r.nombre}</Link> : <span title="Está en la app anterior; aquí todavía no tiene ficha">{r.nombre}</span>}</td>
                {datos.todas && <td data-t="Coach">{r.coach ?? <span className="meta">{SIN}</span>}</td>}
                <td data-t="Le queda"><span className={`rn-queda ${r.estado}`}>{r.estado === "sin0" ? "Falta la semana 0" : r.estado === "sinDuracion" ? "Falta la duración" : textoQuedan(r.quedan)}</span></td>
                <td data-t="Acaba" title={[r.fuente && FUENTES[r.fuente], r.nota].filter(Boolean).join(" · ") || undefined}>{r.fin ? fdy(r.fin) : "—"}</td>
                <td data-t="Semana 0">{r.l0 ? fdy(r.l0) : "—"}</td>
                <td data-t="Renovación">{(r.cliente_id || r.anterior_id) && <BotonRenueva r={r} hoy={hoy} abrir={() => setRenueva({ r, que: enMarcha(r, hoy)?.estado === "activa" ? "ver" : "renovar" })} />}</td>
                <td className="rn-acc">{r.cliente_id && <button type="button" className="rn-lapiz" title="Corregir semana 0, duración o nota" aria-label={`Corregir ${r.nombre}`} onClick={() => setEd(r)}>✎</button>}</td>
              </tr>
            ))}</tbody>
          </table>
          {!lista.length && <p className="meta rn-nada">Ninguna clienta con ese filtro.</p>}
        </div>
      </>}
      {renueva?.que === "renovar" && <Renovar eid={eid} r={renueva.r} cerrar={() => setRenueva(null)} quitar={() => setRenueva({ r: renueva.r, que: "quitar" })} hecho={async (t) => { setRenueva(null); await leer(); aviso(t ?? "Guardado"); }} />}
      {renueva?.que === "quitar" && <QuitarReserva r={renueva.r} cerrar={() => setRenueva(null)} hecho={async (t) => { setRenueva(null); await leer(); aviso(t); }} />}
      {renueva?.que === "ver" && <VerRenovada eid={eid} r={renueva.r} hoy={hoy} cerrar={() => setRenueva(null)} releer={async () => { setRenueva(null); await leer(); }} />}
      {ed && <Corregir r={ed} cerrar={() => setEd(null)} hecho={async () => { setEd(null); await leer(); aviso("Guardado"); }} />}
    </main>
  );
}

function Corregir({ r, cerrar, hecho }: { r: Renovacion; cerrar: () => void; hecho: () => Promise<void> }) {
  const [dia, setDia] = useState(r.semana0 ?? ""), [semanas, setSemanas] = useState(r.semanas ? String(r.semanas) : ""), [nota, setNota] = useState(r.nota ?? "");
  const [ocupado, setOcupado] = useState(false), [mal, setMal] = useState("");
  const n = semanas.trim() ? Number(semanas) : null;
  const guardar = async () => {
    if (n != null && (!Number.isInteger(n) || n < 1 || n > 520)) { setMal("Las semanas tienen que ser un número entero, de 1 a 520."); return; }
    setOcupado(true);
    const { error } = await supabase().rpc("mkt_renovacion_ajustar", { p_cliente: r.cliente_id, p_semana0: dia ? mon(dia) : null, p_semanas: n, p_nota: nota });
    if (error) { setMal(error.message); setOcupado(false); } else await hecho();
  };
  return (
    <div className="cl-modal" role="presentation" onKeyDown={(e) => { if (e.key === "Escape") cerrar(); }}>
      <form className="cl-modal-c rn-modal" role="dialog" aria-modal="true" aria-label={`Corregir ${r.nombre}`} onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
        <h2>{r.nombre}</h2>
        <label>Semana 0<input type="date" className="cl-input" autoFocus value={dia} onChange={(e) => setDia(e.target.value)} />
          <span className="meta">{dia ? `Cuenta desde el lunes ${fdy(mon(dia))}` : r.l0 ? `Vacío: ${fdy(r.l0)}, de su primera planificación` : "Todavía no tiene planificación"}</span></label>
        <label>Duración total en semanas<input type="number" min={1} max={520} step={1} inputMode="numeric" className="cl-input" value={semanas} onChange={(e) => setSemanas(e.target.value)} />
          <span className="meta">{!semanas && r.total && r.fuente ? `Vacío: ${r.total}, con la semana 0. ${FUENTES[r.fuente]}` : "Contando la semana 0, sus pausas y sus renovaciones de antes. Las que apuntas con «Renueva» se suman solas"}</span></label>
        <label>Nota<input className="cl-input" maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
        {mal && <p className="mt-mal" role="alert">{mal}</p>}
        <div className="rn-pie"><button type="button" className="btn" onClick={cerrar}>Cancelar</button><button type="submit" className="btn primary" disabled={ocupado}>Guardar</button></div>
      </form>
    </div>
  );
}
