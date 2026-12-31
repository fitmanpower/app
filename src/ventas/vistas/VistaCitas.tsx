"use client";
// Citas reservadas: próximas llamadas por día, con closer, si cualifica (y por qué no) y las respuestas del formulario.
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerAgendas, leerCitas, leerEquipo } from "../datos";
import { type Agenda, type Cita, type Persona } from "../logica";
import { FichaCita, faltasLlamada, tinte } from "./FichaCita";
import { BotonReagendar, usePuedeReagendar } from "./BotonReagendar";
import { tipoCita, tipoInfo } from "../tipos";
import { ChipsTipo, Filtros, estadoVisto, hayFiltros, pasaFiltros, useFiltros, useGrabs } from "./Filtros";
import { Leyenda } from "./Leyenda";
import { VerGrabacion } from "./VerGrabacion";

const diaTxt = (d: string) => new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
const horaTxt = (d: string) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

export function VistaCitas() {
  const { sesion, aviso } = useMarketing();
  const [citas, setCitas] = useState<Cita[] | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [vista, setVista] = useState<"proximas" | "pasadas">("proximas");
  const [abierta, setAbierta] = useState<string | null>(null);
  const [reag, setReag] = useState(false);
  const puedeReagendar = usePuedeReagendar();
  const [f, setF] = useFiltros();
  const grabs = useGrabs(citas);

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
    for (const c of (citas ?? []).filter((x) => x.estado !== "reagendada" && pasaFiltros(f, x, agendas, grabs))) { const k = new Date(c.inicio).toDateString(); m.set(k, [...(m.get(k) ?? []), c]); }
    return [...m.values()];
  }, [citas, f, agendas, grabs]);

  const sel = (citas ?? []).find((c) => c.id === abierta) ?? null;
  const cambio = (n: Cita) => setCitas((cs) => cs!.map((x) => (x.id === n.id ? n : x)));

  return (
    <>
      <h2>Lista de citas</h2>
      <p className="sub">Llamadas reservadas, por día. Las de venta llevan el color de su estado y el resto el de su tipo; pulsa una para abrir su ficha.</p>
      <div className="bar ven-lista-bar">
        <button className={"btn" + (vista === "proximas" ? " primary" : "")} type="button" onClick={() => setVista("proximas")}>Próximas</button>
        <button className={"btn" + (vista === "pasadas" ? " primary" : "")} type="button" onClick={() => setVista("pasadas")}>Últimos 30 días</button>
        <Filtros f={f} setF={setF} agendas={agendas} equipo={equipo} />
      </div>
      <div className="gc-fila2">
        <ChipsTipo f={f} setF={setF} citas={(citas ?? []).filter((c) => c.estado !== "reagendada")} agendas={agendas} grabs={grabs} />
        <Leyenda />
      </div>
      {!citas ? <div className="empty">Cargando citas…</div> : !porDia.length ? <div className="empty">No hay citas {vista === "proximas" ? "próximas" : "en los últimos 30 días"}{hayFiltros(f) ? " con estos filtros" : ""}.</div> : (
        porDia.map((dia) => (
          <section key={dia[0].inicio} className="ven-dia">
            <h3>{diaTxt(dia[0].inicio)} <span className="meta">· {dia.length} {dia.length === 1 ? "llamada" : "llamadas"}</span></h3>
            {dia.map((c) => {
              const g = grabs.get(c.id), k = tipoCita(c, agendas, g), t = tipoInfo(k), e = estadoVisto(c, k);
              const fl = faltasLlamada(c, agendas, g);
              return (
                <div key={c.id} className={"ven-cita" + (fl.length ? " con-falta" : "") + (k === "leads" && c.cualifica === false ? " no" : "") + (e.t === "Cancelada" ? " tachada" : "")}
                  style={{ borderLeftColor: k === "leads" ? e.color : t.color, background: tinte(e.color, 0.07) }}>
                  <button type="button" className="ven-cita-fila" onClick={() => setAbierta(c.id)}>
                    <b className="ven-hora">{horaTxt(c.inicio)}</b>
                    <span className="ven-quien"><b>{c.nombre ?? "Sin nombre"}</b><span className="meta">{agendas.find((a) => a.id === c.agenda_id)?.nombre ?? "—"}{c.setter ? ` · setter ${c.setter}` : ""}</span></span>
                    <span className="pill gc-tipo-pill" style={{ "--tc": t.color } as React.CSSProperties}>{t.i} {t.t}</span>
                    <span className="ven-closer">{equipo.find((p) => p.id === c.equipo_id)?.nombre ?? "Sin closer"}</span>
                    {k === "leads" && c.cualifica === false && <span className="pill warn" title={c.motivos.join("\n")}>No cualifica</span>}
                    {fl.map((f) => <span key={f.k} className="cl-falta">{f.t}</span>)}
                    <span className="pill" style={{ color: e.color, background: tinte(e.color), borderColor: e.color, textDecoration: e.t === "Cancelada" ? "line-through" : undefined }}>{e.t}</span>
                  </button>
                  {puedeReagendar(c) && <BotonReagendar className="btn mini ven-rec" onClick={() => { setReag(true); setAbierta(c.id); }} />}
                  <VerGrabacion g={g} className="btn mini ven-rec" />
                </div>
              );
            })}
          </section>
        ))
      )}
      {sel && <FichaCita key={sel.id} cita={sel} agendas={agendas} equipo={equipo} reagendar={reag ? "hora" : null} onCerrar={() => { setAbierta(null); setReag(false); }} onCambio={cambio} />}
    </>
  );
}
