"use client";
// Citas reservadas: próximas llamadas por día, con closer, si cualifica (y por qué no) y las respuestas del formulario.
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { cambiarCita, leerAgendas, leerCitas, leerEquipo } from "../datos";
import { ESTADOS_CITA, type Agenda, type Cita, type Persona } from "../logica";

const diaTxt = (d: string) => new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
const horaTxt = (d: string) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

export function VistaCitas() {
  const { sesion, editor, aviso } = useMarketing();
  const [citas, setCitas] = useState<Cita[] | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [vista, setVista] = useState<"proximas" | "pasadas">("proximas");
  const [abierta, setAbierta] = useState<string | null>(null);

  useEffect(() => {
    const ahora = Date.now();
    const [desde, hasta] = vista === "proximas"
      ? [new Date(ahora - 2 * 3600e3), new Date(ahora + 60 * 864e5)]
      : [new Date(ahora - 30 * 864e5), new Date(ahora)];
    Promise.all([leerCitas(sesion.empresaId, desde.toISOString(), hasta.toISOString()), leerAgendas(sesion.empresaId), leerEquipo(sesion.empresaId)])
      .then(([c, a, e]) => { setCitas(vista === "pasadas" ? c.reverse() : c); setAgendas(a); setEquipo(e); }, (e) => aviso("No se pudieron leer las citas: " + e.message));
  }, [sesion.empresaId, vista, aviso]);

  const porDia = useMemo(() => {
    const m = new Map<string, Cita[]>();
    for (const c of citas ?? []) { const k = new Date(c.inicio).toDateString(); m.set(k, [...(m.get(k) ?? []), c]); }
    return [...m.values()];
  }, [citas]);

  const estado = async (c: Cita, e: string) => {
    try { await cambiarCita(c.id, { estado: e }); setCitas((cs) => cs!.map((x) => (x.id === c.id ? { ...x, estado: e } : x))); }
    catch (err) { aviso("No se pudo cambiar: " + (err as Error).message); }
  };

  return (
    <>
      <h2>Lista de citas</h2>
      <p className="sub">Llamadas reservadas desde las agendas. Las que no cualifican aparecen en naranja con el motivo.</p>
      <div className="bar">
        <button className={"btn" + (vista === "proximas" ? " primary" : "")} type="button" onClick={() => setVista("proximas")}>Próximas</button>
        <button className={"btn" + (vista === "pasadas" ? " primary" : "")} type="button" onClick={() => setVista("pasadas")}>Últimos 30 días</button>
      </div>
      {!citas ? <div className="empty">Cargando citas…</div> : !citas.length ? <div className="empty">No hay citas {vista === "proximas" ? "próximas" : "en los últimos 30 días"}.</div> : (
        porDia.map((dia) => (
          <section key={dia[0].inicio} className="ven-dia">
            <h3>{diaTxt(dia[0].inicio)}</h3>
            {dia.map((c) => {
              const e = ESTADOS_CITA.find((x) => x.k === c.estado);
              return (
                <div key={c.id} className={"ven-cita" + (c.cualifica === false ? " no" : "")}>
                  <button type="button" className="ven-cita-fila" onClick={() => setAbierta(abierta === c.id ? null : c.id)}>
                    <b className="ven-hora">{horaTxt(c.inicio)}</b>
                    <span className="ven-quien"><b>{c.nombre ?? "Sin nombre"}</b><span className="meta">{agendas.find((a) => a.id === c.agenda_id)?.nombre ?? "—"} · {equipo.find((p) => p.id === c.equipo_id)?.nombre ?? "sin closer"}{c.setter ? ` · setter ${c.setter}` : ""}</span></span>
                    {c.cualifica === false && <span className="pill warn" title={c.motivos.join("\n")}>No cualifica</span>}
                    <span className="pill" style={{ color: e?.color }}>{e?.t ?? c.estado}</span>
                  </button>
                  {abierta === c.id && (
                    <div className="ven-cita-det">
                      {c.motivos.length > 0 && <p className="err">Motivos: {c.motivos.join(" · ")}</p>}
                      <p className="meta">{[c.email, c.telefono, c.instagram && `IG ${c.instagram}`].filter(Boolean).join(" · ")}</p>
                      {c.meet_url && <p><a href={c.meet_url} target="_blank" rel="noreferrer">Abrir Google Meet ↗</a></p>}
                      <dl>{c.respuestas.map((r) => <div key={r.id}><dt>{r.titulo}</dt><dd>{Array.isArray(r.valor) ? r.valor.join(", ") : r.valor || "—"}</dd></div>)}</dl>
                      {Object.keys(c.atribucion ?? {}).length > 0 && <p className="meta">Origen: {Object.entries(c.atribucion).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>}
                      {editor && (
                        <div className="bar">
                          {ESTADOS_CITA.filter((x) => x.k !== c.estado && x.k !== "reagendada").map((x) => (
                            <button key={x.k} className="btn" type="button" onClick={() => estado(c, x.k)}>{x.t}</button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        ))
      )}
    </>
  );
}
