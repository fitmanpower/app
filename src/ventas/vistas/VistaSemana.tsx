"use client";
// Vista de calendario (semana) con las citas de todas las agendas, filtrable por closer. Como la de GHL.
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { cambiarCita, leerAgendas, leerCitas, leerEquipo } from "../datos";
import { ESTADOS_CITA, type Agenda, type Cita, type Persona } from "../logica";

const H0 = 7, H1 = 23, ALTO = 48; // px por hora
const lunesDe = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const horaTxt = (d: string | Date) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const COLORES = ["#f9b900", "#2563eb", "#16a34a", "#9333ea", "#db2777", "#0891b2", "#ea580c", "#4b5563"];

export function VistaSemana() {
  const { sesion, editor, aviso } = useMarketing();
  const [lunes, setLunes] = useState(() => lunesDe(new Date()));
  const [citas, setCitas] = useState<Cita[] | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [quien, setQuien] = useState("");
  const [sel, setSel] = useState<Cita | null>(null);

  useEffect(() => {
    const fin = new Date(lunes); fin.setDate(fin.getDate() + 7);
    Promise.all([leerCitas(sesion.empresaId, lunes.toISOString(), fin.toISOString()), leerAgendas(sesion.empresaId), leerEquipo(sesion.empresaId)])
      .then(([c, a, e]) => { setCitas(c); setAgendas(a); setEquipo(e); }, (e) => aviso("No se pudieron leer las citas: " + e.message));
  }, [sesion.empresaId, lunes, aviso]);

  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = new Date(lunes); d.setDate(d.getDate() + i); return d; }), [lunes]);
  const color = (aid: string) => { const a = agendas.find((x) => x.id === aid); return a?.color || COLORES[Math.max(0, agendas.indexOf(a!)) % COLORES.length]; };
  const visibles = (citas ?? []).filter((c) => (!quien || c.equipo_id === quien) && c.estado !== "cancelada" && c.estado !== "reagendada");
  const mover = (n: number) => { const d = new Date(lunes); d.setDate(d.getDate() + 7 * n); setLunes(d); setSel(null); };
  const hoy = new Date().toDateString();
  const fin = dias[6];
  const titulo = `${lunes.toLocaleDateString("es-ES", { day: "numeric", month: "short" })} – ${fin.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })}`;

  const estado = async (c: Cita, e: string) => {
    try { await cambiarCita(c.id, { estado: e }); setCitas((cs) => cs!.map((x) => (x.id === c.id ? { ...x, estado: e } : x))); setSel({ ...c, estado: e }); }
    catch (err) { aviso("No se pudo cambiar: " + (err as Error).message); }
  };

  return (
    <>
      <div className="ven-sem-bar">
        <button type="button" className="btn" onClick={() => { setLunes(lunesDe(new Date())); setSel(null); }}>Hoy</button>
        <button type="button" className="btn" aria-label="Semana anterior" onClick={() => mover(-1)}>‹</button>
        <button type="button" className="btn" aria-label="Semana siguiente" onClick={() => mover(1)}>›</button>
        <b className="ven-sem-t">{titulo}</b>
        <select value={quien} onChange={(e) => setQuien(e.target.value)} aria-label="Filtrar por closer">
          <option value="">Todos los usuarios</option>
          {equipo.filter((p) => p.roles.includes("closer")).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
      </div>
      <div className="ven-sem-cont">
        <div className="ven-sem">
          <div className="ven-sem-cab">
            <div />
            {dias.map((d) => (
              <div key={d.toISOString()} className={"ven-sem-dia" + (d.toDateString() === hoy ? " hoy" : "")}>
                <span>{d.toLocaleDateString("es-ES", { weekday: "short" })}</span><b>{d.getDate()}</b>
              </div>
            ))}
          </div>
          <div className="ven-sem-cuerpo" style={{ height: (H1 - H0) * ALTO }}>
            <div className="ven-sem-horas">{Array.from({ length: H1 - H0 }, (_, i) => <div key={i} style={{ height: ALTO }}>{String(H0 + i).padStart(2, "0")}:00</div>)}</div>
            {dias.map((d) => (
              <div key={d.toISOString()} className="ven-sem-col" style={{ backgroundSize: `100% ${ALTO}px` }}>
                {visibles.filter((c) => new Date(c.inicio).toDateString() === d.toDateString()).map((c) => {
                  const i = new Date(c.inicio), f = new Date(c.fin);
                  const top = Math.max(0, (i.getHours() + i.getMinutes() / 60 - H0) * ALTO);
                  const alto = Math.max(22, ((f.getTime() - i.getTime()) / 3600e3) * ALTO - 2);
                  const col = color(c.agenda_id ?? "");
                  return (
                    <button type="button" key={c.id} className={"ven-ev" + (c.cualifica === false ? " no" : "") + (sel?.id === c.id ? " on" : "")}
                      style={{ top, height: alto, borderLeftColor: col, background: col + "22" }} onClick={() => setSel(c)}>
                      <b>{c.nombre ?? "Sin nombre"}</b><span>{horaTxt(c.inicio)} - {horaTxt(c.fin)}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        {sel && (
          <aside className="ven-sem-det">
            <button type="button" className="ven-cerrar" aria-label="Cerrar" onClick={() => setSel(null)}>×</button>
            <h3>{sel.nombre ?? "Sin nombre"}</h3>
            <p className="meta">{new Date(sel.inicio).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })} · {horaTxt(sel.inicio)} - {horaTxt(sel.fin)}</p>
            <p className="meta">{agendas.find((a) => a.id === sel.agenda_id)?.nombre ?? "—"}</p>
            <p className="meta">Closer: <b>{equipo.find((p) => p.id === sel.equipo_id)?.nombre ?? "—"}</b>{sel.setter ? ` · Setter: ${sel.setter}` : ""}</p>
            <p><span className="pill" style={{ color: ESTADOS_CITA.find((x) => x.k === sel.estado)?.color }}>{ESTADOS_CITA.find((x) => x.k === sel.estado)?.t ?? sel.estado}</span></p>
            {sel.motivos.length > 0 && <p className="err">No cualifica: {sel.motivos.join(" · ")}</p>}
            <p className="meta">{[sel.email, sel.telefono, sel.instagram && `IG ${sel.instagram}`].filter(Boolean).join(" · ")}</p>
            {sel.meet_url && <p><a href={sel.meet_url} target="_blank" rel="noreferrer">Abrir Google Meet ↗</a></p>}
            <dl>{sel.respuestas.map((r) => <div key={r.id}><dt>{r.titulo}</dt><dd>{Array.isArray(r.valor) ? r.valor.join(", ") : r.valor || "—"}</dd></div>)}</dl>
            {editor && <div className="bar">{ESTADOS_CITA.filter((x) => x.k !== sel.estado && x.k !== "reagendada").map((x) => <button key={x.k} type="button" className="btn" onClick={() => estado(sel, x.k)}>{x.t}</button>)}</div>}
          </aside>
        )}
      </div>
      {citas && !visibles.length && <p className="meta">No hay citas esta semana.</p>}
    </>
  );
}
