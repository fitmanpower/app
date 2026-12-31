"use client";
// Pipeline de llamadas: una columna por estado. Se ve un tipo cada vez: las de venta con sus estados y el resto con pendiente, realizada, no asiste o cancelada.
// Se arrastra una tarjeta a otra columna para cambiar el estado (pide confirmación)
// y al pulsarla se abre la ficha. Las llamadas terminadas (cerradas, perdidas o sin nada que hacer) desaparecen a los 7 días.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { cambiarCita, leerAgendas, leerCitas, leerEquipo } from "../datos";
import { estadoDe, POR_REAGENDAR, type Agenda, type Cita, type Persona } from "../logica";
import { ESTADOS_SIMPLES, tipoCita } from "../tipos";
import { ChipsTipo, Filtros, estadoVisto, pasaFiltros, useFiltros, useGrabs } from "./Filtros";
import { VerGrabacion } from "./VerGrabacion";
import { FichaCita, faltasLlamada, tinte } from "./FichaCita";
import { BotonReagendar, usePuedeReagendar } from "./BotonReagendar";

/** Orden de las columnas: primero lo que está en marcha, luego los resultados. */
const COLUMNAS = ["agendada", "pendiente_setteo", "confirmada", "contactada", "pendiente_reagenda", "realizada", "en_fup", "reserva", "cerrada", "no_cerrada", "devolucion", "realizada_no_cualifica", "no_cualifica_pre", "no_asiste", "cancelada"];
/** Estados en los que ya no hay nada que hacer: se ocultan pasados DIAS_VISIBLE días desde la llamada. */
const FINALES = ["cerrada", "no_cerrada", "devolucion", "realizada_no_cualifica", "no_cualifica_pre", "no_asiste", "cancelada"];
const DIAS_VISIBLE = 7;
const cuando = (d: string) => new Date(d).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(/\./g, "");

export function VistaPipeline() {
  const { sesion, editor, aviso } = useMarketing();
  const [citas, setCitas] = useState<Cita[] | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [f, setF] = useFiltros(["leads"]);
  const grabs = useGrabs(citas);
  const venta = f.tipo[0] === "leads";
  const [todas, setTodas] = useState(false);
  const [sel, setSel] = useState<Cita | null>(null);
  const [reag, setReag] = useState<"hora" | "luego" | null>(null);
  const puedeReagendar = usePuedeReagendar();
  const [arrastro, setArrastro] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [pend, setPend] = useState<{ cita: Cita; estado: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  // Fecha a partir de la cual las llamadas terminadas dejan de verse (se fija al cargar la vista).
  const [limite] = useState(() => Date.now() - DIAS_VISIBLE * 864e5);

  useEffect(() => {
    const ahora = Date.now();
    Promise.all([leerCitas(sesion.empresaId, new Date(ahora - 90 * 864e5).toISOString(), new Date(ahora + 90 * 864e5).toISOString()), leerAgendas(sesion.empresaId), leerEquipo(sesion.empresaId)])
      .then(([c, a, e]) => { setCitas(c); setAgendas(a); setEquipo(e); }, (e) => aviso("No se pudieron leer las llamadas: " + e.message));
  }, [sesion.empresaId, aviso]);

  // El filtro de estado oculta las columnas no elegidas.
  const pasa = (c: Cita) => pasaFiltros({ ...f, estado: [] }, c, agendas, grabs);
  const estadosTipo = venta ? COLUMNAS : ESTADOS_SIMPLES.map((e) => e.k);
  const columnas = f.estado.length ? estadosTipo.filter((k) => f.estado.includes(k)) : estadosTipo;
  const info = (k: string) => ESTADOS_SIMPLES.find((e) => e.k === k) ?? estadoDe(k);
  const vistoDe = (c: Cita) => estadoVisto(c, tipoCita(c, agendas, grabs.get(c.id)));
  const terminada = (c: Cita) => (venta ? FINALES.includes(c.estado) : vistoDe(c).k !== "s_pendiente");
  const visibles = (citas ?? []).filter((c) => c.estado !== "reagendada" && pasa(c)
    && (todas || !terminada(c) || Math.max(Date.parse(c.inicio), Date.parse(c.updated_at ?? c.inicio)) >= limite));
  const ocultas = (citas ?? []).filter((c) => pasa(c) && terminada(c) && Math.max(Date.parse(c.inicio), Date.parse(c.updated_at ?? c.inicio)) < limite).length;
  const columna = (k: string) => visibles.filter((c) => vistoDe(c).k === k).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const cambio = (n: Cita) => setCitas((cs) => cs!.map((x) => (x.id === n.id ? n : x)));

  const soltar = (estado: string) => {
    const c = (citas ?? []).find((x) => x.id === arrastro);
    setArrastro(null); setSobre(null);
    // Pendiente de reagenda pide el día para volver a escribirle, igual que en Llamadas de venta.
    if (c && estado === POR_REAGENDAR && vistoDe(c).k !== estado) { setReag("luego"); setSel(c); return; }
    if (c && vistoDe(c).k !== estado) setPend({ cita: c, estado: ESTADOS_SIMPLES.find((e) => e.k === estado)?.guarda ?? estado });
  };
  const confirmar = async () => {
    if (!pend) return;
    setGuardando(true);
    try {
      await cambiarCita(pend.cita.id, { estado: pend.estado });
      cambio({ ...pend.cita, estado: pend.estado, updated_at: new Date().toISOString() });
      aviso(`${pend.cita.nombre ?? "Llamada"}: ${vistoDe({ ...pend.cita, estado: pend.estado }).t}`);
      setPend(null);
    } catch (e) { aviso("No se pudo cambiar: " + (e as Error).message); }
    setGuardando(false);
  };

  return (
    <div className="pl">
      <div className="pl-bar">
        <Filtros f={f} setF={setF} agendas={agendas} equipo={equipo} />
        <ChipsTipo f={f} setF={setF} citas={(citas ?? []).filter((c) => c.estado !== "reagendada")} agendas={agendas} grabs={grabs} unico />
        <label className="pl-chk"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Ver también las terminadas hace más de {DIAS_VISIBLE} días{ocultas ? ` (${ocultas})` : ""}</label>
        {editor && <span className="meta">Arrastra una tarjeta a otra columna para cambiar su estado.</span>}
      </div>
      {!citas ? <div className="empty">Cargando llamadas…</div> : (
        <div className="pl-cols">
          {columnas.map((k) => {
            const e = info(k), lista = columna(k);
            return (
              <section key={k} className={"pl-col" + (sobre === k ? " sobre" : "")}
                onDragOver={(ev) => { if (arrastro) { ev.preventDefault(); setSobre(k); } }} onDragLeave={() => setSobre((s) => (s === k ? null : s))} onDrop={(ev) => { ev.preventDefault(); soltar(k); }}>
                <h3 style={{ background: tinte(e.color, 0.18), color: e.color, borderColor: e.color }}>
                  <span style={{ textDecoration: e.t === "Cancelada" ? "line-through" : undefined }}>{e.t}</span><b>{lista.length}</b>
                </h3>
                <div className="pl-lista">
                  {lista.map((c) => (
                    <div key={c.id} className="pl-card-caja">
                    <button type="button" className={"pl-card" + (e.t === "Cancelada" ? " tachada" : "") + (venta && c.cualifica === false ? " no" : "")} style={{ borderLeftColor: e.color }}
                      draggable={editor} onDragStart={(ev) => { ev.dataTransfer.setData("text/plain", c.id); setArrastro(c.id); }} onDragEnd={() => { setArrastro(null); setSobre(null); }}
                      onClick={() => setSel(c)}>
                      <b>{c.nombre ?? "Sin nombre"}</b>
                      <span>{cuando(c.inicio)}</span>
                      <span className="meta">{agendas.find((a) => a.id === c.agenda_id)?.nombre ?? "—"} · {equipo.find((p) => p.id === c.equipo_id)?.nombre.split(" ")[0] ?? "sin closer"}</span>
                      {venta && c.cualifica === false && <em className="pill warn">No cualifica</em>}
                      {faltasLlamada(c, agendas, grabs.get(c.id)).map((f) => <em key={f.k} className="cl-falta">{f.t}</em>)}
                    </button>
                    {puedeReagendar(c) && <BotonReagendar onClick={() => { setReag("hora"); setSel(c); }} />}
                    <VerGrabacion g={grabs.get(c.id)} />
                    </div>
                  ))}
                  {!lista.length && <p className="pl-vacia">—</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {pend && (
        <div className="gc-velo" onClick={() => !guardando && setPend(null)}>
          <div className="pl-conf" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <p>¿Cambiar <b>{pend.cita.nombre ?? "esta llamada"}</b> de <b style={{ color: vistoDe(pend.cita).color }}>{vistoDe(pend.cita).t}</b> a <b style={{ color: vistoDe({ ...pend.cita, estado: pend.estado }).color }}>{vistoDe({ ...pend.cita, estado: pend.estado }).t}</b>?</p>
            {pend.estado === "cancelada" && <p className="fc-nota">Se avisará según los avisos del calendario y saldrá tachada en Google Calendar.</p>}
            {pend.estado === "no_asiste" && <p className="fc-nota">Se mandará el aviso de «No se presenta» si está activo en el calendario.</p>}
            <div className="bar">
              <button type="button" className="btn primary" disabled={guardando} onClick={confirmar}>{guardando ? "Guardando…" : "Sí, cambiar"}</button>
              <button type="button" className="btn" disabled={guardando} onClick={() => setPend(null)}>No</button>
            </div>
          </div>
        </div>
      )}
      {sel && <FichaCita key={sel.id} cita={sel} agendas={agendas} equipo={equipo} reagendar={reag} onCerrar={() => { setSel(null); setReag(null); }} onCambio={(n) => { cambio(n); setSel(n); }} />}
    </div>
  );
}
