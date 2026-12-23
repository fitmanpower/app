"use client";
// Añadir una llamada a mano desde el calendario o desde Mi agenda: cualquier día y hora (no mira huecos),
// con quién (una persona del CRM o datos sueltos), tipo de llamada y, si se elige calendario, sus avisos.
// Se crea el evento en el Google del closer o coach con Meet/Zoom y la grabación automática, igual que una reserva.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerTipos, type TipoLlamada } from "@/crm/grabaciones";
import { buscarPersonas, crearLlamada } from "../datos";
import type { Agenda, Persona } from "../logica";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
type PersonaCrm = Awaited<ReturnType<typeof buscarPersonas>>[number];

export function NuevaLlamada({ agendas, equipo, soloYo, dia, onCerrar, onCreada }: {
  agendas: Agenda[]; equipo: Persona[]; soloYo?: Persona | null; dia?: Date; onCerrar: () => void; onCreada: () => void;
}) {
  const { sesion, aviso } = useMarketing();
  const activos = soloYo ? [soloYo] : equipo.filter((p) => p.activo);
  const [quien, setQuien] = useState(soloYo?.id ?? activos.find((p) => p.user_id === sesion.userId)?.id ?? activos[0]?.id ?? "");
  const [fecha, setFecha] = useState(iso(dia ?? new Date()));
  const [hora, setHora] = useState(() => { const d = new Date(Date.now() + 3600e3); return `${String(d.getHours()).padStart(2, "0")}:00`; });
  const [dur, setDur] = useState(60);
  const [agenda, setAgenda] = useState("");
  const [tipos, setTipos] = useState<TipoLlamada[]>([]);
  const [tipo, setTipo] = useState("");
  const [q, setQ] = useState("");
  const [encontradas, setEncontradas] = useState<PersonaCrm[]>([]);
  const [persona, setPersona] = useState<PersonaCrm | null>(null);
  const [datos, setDatos] = useState({ nombre: "", email: "", telefono: "" });
  const [nota, setNota] = useState("");
  const [avisar, setAvisar] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { leerTipos(sesion.empresaId).then((t) => setTipos(t.filter((x) => x.activo)), () => {}); }, [sesion.empresaId]);
  useEffect(() => {
    if (persona) return;
    let vivo = true;
    const t = setTimeout(() => buscarPersonas(sesion.empresaId, q).then((l) => vivo && setEncontradas(l), () => {}), 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [q, persona, sesion.empresaId]);
  // Al elegir calendario, la duración y el tipo de llamada son los suyos (se pueden cambiar).
  const elegirAgenda = (id: string) => {
    setAgenda(id);
    const [aid] = id.split("|");
    const a = agendas.find((x) => x.id === aid);
    if (a) { setDur(a.duracion_min); if (a.tipo_llamada) setTipo(a.tipo_llamada); }
    else setAvisar(false);
  };

  const guardar = async () => {
    if (!quien) return aviso("Elige quién hace la llamada");
    if (!persona && !datos.nombre.trim()) return aviso("Pon con quién es la llamada (búscala en el CRM o escribe su nombre)");
    const inicio = new Date(`${fecha}T${hora}:00`);
    if (isNaN(+inicio)) return aviso("Fecha u hora no válidas");
    const [aid, enl] = agenda.split("|");
    setGuardando(true);
    try {
      const r = await crearLlamada(sesion.empresaId, {
        equipo_id: quien, inicio: inicio.toISOString(), duracion_min: dur, agenda: aid || null, enlace: enl || null, tipo: tipo || null,
        persona_id: persona?.id ?? null, ...(persona ? {} : datos), nota, avisar,
      });
      aviso(r.sin_google ? "Llamada añadida. Esa persona no tiene Google conectado: no se ha creado el evento ni se grabará." : r.meet_url ? "Llamada añadida con su videollamada y la grabación automática" : "Llamada añadida");
      onCreada();
    } catch (e) { aviso((e as Error).message); setGuardando(false); }
  };

  return (
    <div className="gc-velo" onClick={onCerrar}>
      <aside className="gc-ficha fc nl" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="gc-cerrar" aria-label="Cerrar" onClick={onCerrar}>×</button>
        <div className="gc-ficha-t"><h3>Añadir llamada</h3></div>
        <p className="fc-nota">Para cualquier día y hora, aunque no haya hueco. Se crea en su Google Calendar con la videollamada y se graba sola.</p>

        <div className="fc-sec">
          <h4>Cuándo y quién</h4>
          <div className="nl-fila">
            <label>Día<input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
            <label>Hora<input type="time" value={hora} step={300} onChange={(e) => setHora(e.target.value)} /></label>
            <label>Duración<select value={dur} onChange={(e) => setDur(Number(e.target.value))}>
              {[...new Set([15, 20, 30, 45, 60, 75, 90, 120, dur])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} min</option>)}
            </select></label>
          </div>
          {!soloYo && (
            <label>Closer o coach<select value={quien} onChange={(e) => setQuien(e.target.value)}>
              {activos.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.google?.conectado ? "" : " (sin Google conectado)"}</option>)}
            </select></label>
          )}
        </div>

        <div className="fc-sec">
          <h4>Con quién</h4>
          {persona ? (
            <p className="nl-elegida"><b>{persona.nombre ?? persona.instagram ?? "Sin nombre"}</b> <span>{[persona.email, persona.telefono].filter(Boolean).join(" · ")}</span>
              <button type="button" className="btn mini" onClick={() => { setPersona(null); setQ(""); }}>Cambiar</button></p>
          ) : (
            <>
              <input type="search" placeholder="Buscar en el CRM: nombre, email, teléfono o @instagram" value={q} onChange={(e) => setQ(e.target.value)} />
              {!!encontradas.length && (
                <ul className="nl-lista">
                  {encontradas.map((p) => <li key={p.id}><button type="button" onClick={() => setPersona(p)}><b>{p.nombre ?? p.instagram ?? "Sin nombre"}</b> <span>{[p.email, p.telefono].filter(Boolean).join(" · ")}</span></button></li>)}
                </ul>
              )}
              <p className="fc-nota">O escribe sus datos (si su email o teléfono ya están en el CRM, se une solo):</p>
              <div className="nl-fila">
                <input placeholder="Nombre" value={datos.nombre} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} />
                <input type="email" placeholder="Email (recibe la invitación)" value={datos.email} onChange={(e) => setDatos({ ...datos, email: e.target.value })} />
                <input type="tel" placeholder="Teléfono" value={datos.telefono} onChange={(e) => setDatos({ ...datos, telefono: e.target.value })} />
              </div>
            </>
          )}
        </div>

        <div className="fc-sec">
          <h4>Llamada</h4>
          <label>Tipo de llamada<select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Que lo decida la IA al analizarla</option>
            {tipos.map((t) => <option key={t.id} value={t.clave}>{t.nombre}</option>)}
          </select></label>
          <label>Calendario (opcional)<select value={agenda} onChange={(e) => elegirAgenda(e.target.value)}>
            <option value="">Ninguno (llamada suelta)</option>
            {agendas.filter((a) => a.activo).map((a) => [
              <option key={a.id} value={a.id}>{a.nombre}</option>,
              ...(a.enlaces ?? []).map((e) => <option key={a.id + e.slug} value={`${a.id}|${e.slug}`}>{"\u00a0\u00a0"}{a.nombre} · {e.nombre}</option>),
            ])}
          </select></label>
          {agenda && <label className="nl-check"><input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} /> Enviar los avisos de ese calendario (confirmación, Slack…)</label>}
          <label>Nota (opcional)<textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Para qué es la llamada, acuerdos previos…" /></label>
        </div>

        <div className="nl-pie">
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="btn primary" disabled={guardando} onClick={guardar}>{guardando ? "Añadiendo…" : "Añadir llamada"}</button>
        </div>
      </aside>
    </div>
  );
}
