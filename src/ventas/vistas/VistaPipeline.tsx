"use client";
// Pipeline de llamadas: una columna por estado. Se arrastra una tarjeta a otra columna para cambiar el estado (pide confirmación)
// y al pulsarla se abre la ficha. Las llamadas terminadas (cerradas, perdidas o sin nada que hacer) desaparecen a los 7 días.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { cambiarCita, leerAgendas, leerCitas, leerEquipo } from "../datos";
import { FUENTES_AGENDA, estadoDe, type Agenda, type Cita, type Persona } from "../logica";
import { FiltroMulti } from "./FiltroMulti";
import { FichaCita, tinte } from "./FichaCita";

/** Orden de las columnas: primero lo que está en marcha, luego los resultados. */
const COLUMNAS = ["agendada", "pendiente_setteo", "confirmada", "contactada", "pendiente_reagenda", "realizada", "cerrada", "no_cerrada", "realizada_no_cualifica", "no_cualifica_pre", "no_asiste", "cancelada"];
/** Estados en los que ya no hay nada que hacer: se ocultan pasados DIAS_VISIBLE días desde la llamada. */
const FINALES = ["cerrada", "no_cerrada", "realizada_no_cualifica", "no_cualifica_pre", "no_asiste", "cancelada"];
const DIAS_VISIBLE = 7;
const cuando = (d: string) => new Date(d).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(/\./g, "");

export function VistaPipeline() {
  const { sesion, editor, aviso } = useMarketing();
  const [citas, setCitas] = useState<Cita[] | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [quien, setQuien] = useState<string[]>([]);
  const [origen, setOrigen] = useState<string[]>([]);
  const [todas, setTodas] = useState(false);
  const [sel, setSel] = useState<Cita | null>(null);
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

  // Filtros: closers y orígenes elegidos (vacío = todos). El origen es el grupo del calendario (webinar, orgánico…).
  const pasa = (c: Cita) => (!quien.length || quien.includes(c.equipo_id ?? ""))
    && (!origen.length || origen.includes(agendas.find((a) => a.id === c.agenda_id)?.fuente ?? "otra"));
  const visibles = (citas ?? []).filter((c) => c.estado !== "reagendada" && pasa(c)
    && (todas || !FINALES.includes(c.estado) || Math.max(Date.parse(c.inicio), Date.parse(c.updated_at ?? c.inicio)) >= limite));
  const ocultas = (citas ?? []).filter((c) => pasa(c) && FINALES.includes(c.estado) && Math.max(Date.parse(c.inicio), Date.parse(c.updated_at ?? c.inicio)) < limite).length;
  const columna = (k: string) => visibles.filter((c) => c.estado === k).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const cambio = (n: Cita) => setCitas((cs) => cs!.map((x) => (x.id === n.id ? n : x)));

  const soltar = (estado: string) => {
    const c = (citas ?? []).find((x) => x.id === arrastro);
    setArrastro(null); setSobre(null);
    if (c && c.estado !== estado) setPend({ cita: c, estado });
  };
  const confirmar = async () => {
    if (!pend) return;
    setGuardando(true);
    try {
      await cambiarCita(pend.cita.id, { estado: pend.estado });
      cambio({ ...pend.cita, estado: pend.estado, updated_at: new Date().toISOString() });
      aviso(`${pend.cita.nombre ?? "Llamada"}: ${estadoDe(pend.estado).t}`);
      setPend(null);
    } catch (e) { aviso("No se pudo cambiar: " + (e as Error).message); }
    setGuardando(false);
  };

  return (
    <div className="pl">
      <div className="pl-bar">
        <div className="gc-filtros">
          <FiltroMulti todos="Todos los orígenes" etiqueta="Filtrar por origen" valor={origen} onCambio={setOrigen}
            opciones={FUENTES_AGENDA.filter((f) => agendas.some((a) => a.fuente === f.k)).map((f) => ({ k: f.k, t: f.t.replace(/ \(.*\)$/, "") }))} />
          <FiltroMulti todos="Todos los closers" etiqueta="Filtrar por closer" valor={quien} onCambio={setQuien}
            opciones={equipo.filter((p) => p.roles.includes("closer")).map((p) => ({ k: p.id, t: p.nombre }))} />
        </div>
        <label className="pl-chk"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Ver también las terminadas hace más de {DIAS_VISIBLE} días{ocultas ? ` (${ocultas})` : ""}</label>
        {editor && <span className="meta">Arrastra una tarjeta a otra columna para cambiar su estado.</span>}
      </div>
      {!citas ? <div className="empty">Cargando llamadas…</div> : (
        <div className="pl-cols">
          {COLUMNAS.map((k) => {
            const e = estadoDe(k), lista = columna(k);
            return (
              <section key={k} className={"pl-col" + (sobre === k ? " sobre" : "")}
                onDragOver={(ev) => { if (arrastro) { ev.preventDefault(); setSobre(k); } }} onDragLeave={() => setSobre((s) => (s === k ? null : s))} onDrop={(ev) => { ev.preventDefault(); soltar(k); }}>
                <h3 style={{ background: tinte(e.color, 0.18), color: e.color, borderColor: e.color }}>
                  <span style={{ textDecoration: k === "cancelada" ? "line-through" : undefined }}>{e.t}</span><b>{lista.length}</b>
                </h3>
                <div className="pl-lista">
                  {lista.map((c) => (
                    <button key={c.id} type="button" className={"pl-card" + (k === "cancelada" ? " tachada" : "") + (c.cualifica === false ? " no" : "")} style={{ borderLeftColor: e.color }}
                      draggable={editor} onDragStart={(ev) => { ev.dataTransfer.setData("text/plain", c.id); setArrastro(c.id); }} onDragEnd={() => { setArrastro(null); setSobre(null); }}
                      onClick={() => setSel(c)}>
                      <b>{c.nombre ?? "Sin nombre"}</b>
                      <span>{cuando(c.inicio)}</span>
                      <span className="meta">{agendas.find((a) => a.id === c.agenda_id)?.nombre ?? "—"} · {equipo.find((p) => p.id === c.equipo_id)?.nombre.split(" ")[0] ?? "sin closer"}</span>
                      {c.cualifica === false && <em className="pill warn">No cualifica</em>}
                    </button>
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
            <p>¿Cambiar <b>{pend.cita.nombre ?? "esta llamada"}</b> de <b style={{ color: estadoDe(pend.cita.estado).color }}>{estadoDe(pend.cita.estado).t}</b> a <b style={{ color: estadoDe(pend.estado).color }}>{estadoDe(pend.estado).t}</b>?</p>
            {pend.estado === "cancelada" && <p className="fc-nota">Se avisará según los avisos del calendario y saldrá tachada en Google Calendar.</p>}
            {pend.estado === "no_asiste" && <p className="fc-nota">Se mandará el aviso de «No se presenta» si está activo en el calendario.</p>}
            <div className="bar">
              <button type="button" className="btn primary" disabled={guardando} onClick={confirmar}>{guardando ? "Guardando…" : "Sí, cambiar"}</button>
              <button type="button" className="btn" disabled={guardando} onClick={() => setPend(null)}>No</button>
            </div>
          </div>
        </div>
      )}
      {sel && <FichaCita key={sel.id} cita={sel} agendas={agendas} equipo={equipo} onCerrar={() => setSel(null)} onCambio={(n) => { cambio(n); setSel(n); }} />}
    </div>
  );
}
