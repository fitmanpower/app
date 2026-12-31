"use client";
// «Mi agenda»: lo que ve cada closer o coach al entrar con su usuario, pensado para el móvil.
//  - Abrir o cerrar un día con un toque (próximos 21 días).
//  - Sus próximas llamadas, con WhatsApp, Meet y estado.
//  - Su horario semanal y su Google Calendar.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { leerAgendas, leerCitas, leerEquipo } from "../datos";
import { ACTIVAS, ESTADOS_CITA, POR_REAGENDAR, franjasDia, type Agenda, type Cita, type Franja, type Horario, type Persona } from "../logica";
import { ESTADOS_SIMPLES, estadoSimple, tipoCita, tipoInfo } from "../tipos";
import { MisConexiones } from "@/ventas/MisConexiones";
import { MiWhatsapp } from "@/crm/vistas/MiWhatsapp";
import { ContratosPersona } from "@/productos/contratos/ContratosPersona";
import { NuevaLlamada } from "./NuevaLlamada";
import { BotonReagendar } from "./BotonReagendar";
import { FichaCita } from "./FichaCita";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const ORDEN_SEMANA = ["1", "2", "3", "4", "5", "6", "0"] as const;
const DEF: Franja = ["10:00", "20:00"];

const hoyMas = (n: number) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const txtFranjas = (fs: Franja[]) => (fs.length ? fs.map(([a, b]) => `${a}–${b}`).join(", ") : "Cerrado");
const wa = (t: string) => `https://wa.me/${t.replace(/[^\d]/g, "")}`;

export function VistaMiAgenda() {
  const { sesion, aviso } = useMarketing();
  const [yo, setYo] = useState<Persona | null | undefined>(undefined);
  const [citas, setCitas] = useState<Cita[]>([]);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [semana, setSemana] = useState(false);
  const [nueva, setNueva] = useState(false);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [ficha, setFicha] = useState<{ cita: Cita; reag: "hora" | "luego" | null } | null>(null);

  const cargar = useCallback(() => {
    const e = sesion.empresaId;
    // Enlaza la ficha por email si aún no lo estaba, y luego lee equipo, calendarios y llamadas.
    supabase().functions.invoke("mkt-conexiones?accion=gcal_yo", { body: { empresa: e } }).catch(() => null)
      .then(() => Promise.all([leerEquipo(e), leerAgendas(e), leerCitas(e, new Date(Date.now() - 864e5).toISOString(), hoyMas(30).toISOString())]))
      .then(([eq, ag, cs]) => {
        const p = eq.find((x) => x.user_id === sesion.userId) ?? null;
        setYo(p); setAgendas(ag); setEquipo(eq);
        setCitas(p ? cs.filter((c) => c.equipo_id === p.id && ACTIVAS.includes(c.estado)) : []);
      }, (x) => aviso("No se pudo cargar tu agenda: " + x.message));
  }, [sesion.empresaId, sesion.userId, aviso]);
  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("conectado")) aviso("✓ Google Calendar conectado");
    if (q.get("error")) aviso("No se pudo conectar Google: " + q.get("error"));
    if (q.get("conectado") || q.get("error")) window.history.replaceState(null, "", window.location.pathname);
  }, [aviso]);

  const guardar = async (horario: Horario | null, excepciones: Persona["excepciones"] | null) => {
    if (!yo) return;
    const antes = yo;
    setYo({ ...yo, horario: horario ?? yo.horario, excepciones: excepciones ?? yo.excepciones });
    const { error } = await supabase().rpc("mkt_mi_disponibilidad", { p_horario: horario, p_excepciones: excepciones, p_zona: null });
    if (error) { setYo(antes); aviso("No se pudo guardar: " + error.message); return; }
    aviso(yo.google?.conectado ? "Guardado · actualizando tu Google Calendar…" : "Guardado");
    // Su horario aparece en su Google Calendar como eventos «Disponible para llamadas».
    if (yo.google?.conectado) supabase().functions.invoke("mkt-conexiones?accion=disponible", { body: { empresa: sesion.empresaId, persona: yo.id } }).catch(() => {});
  };

  /** Abrir o cerrar un día concreto (excepción sobre el horario semanal). */
  const cambiarDia = (fecha: string, abrir: boolean) => {
    if (!yo) return;
    const sin = (yo.excepciones ?? []).filter((x) => x.fecha !== fecha && x.fecha >= iso(hoyMas(-1)));
    const semanal = yo.horario?.[String(new Date(fecha + "T12:00:00").getDay()) as keyof Horario] ?? [];
    // Si el horario semanal ya dice lo que se pide, basta con quitar la excepción.
    const nuevas = abrir ? (semanal.length ? sin : [...sin, { fecha, franjas: [DEF] }]) : (semanal.length ? [...sin, { fecha, franjas: [] }] : sin);
    guardar(null, nuevas);
  };
  const horasDia = (fecha: string, f: Franja) => {
    if (!yo) return;
    guardar(null, [...(yo.excepciones ?? []).filter((x) => x.fecha !== fecha), { fecha, franjas: [f] }]);
  };

  const estadoCita = async (c: Cita, estado: string) => {
    const { error } = await supabase().rpc("mkt_mi_cita", { p_id: c.id, p_estado: estado });
    if (error) return aviso("No se pudo cambiar: " + error.message);
    aviso(`Llamada: ${tipoCita(c, agendas) === "leads" ? ESTADOS_CITA.find((e) => e.k === estado)?.t : estadoSimple(estado).t}`);
    if (yo?.google?.conectado) supabase().functions.invoke("mkt-conexiones?accion=cita", { body: { empresa: sesion.empresaId, cita: c.id } }).catch(() => {});
    setCitas((cs) => (ACTIVAS.includes(estado) ? cs.map((x) => (x.id === c.id ? { ...x, estado } : x)) : cs.filter((x) => x.id !== c.id)));
  };

  const guardarTitulo = async (t: string) => {
    if (!yo || (yo.gcal_titulo ?? "") === t.trim()) return;
    const { error } = await supabase().rpc("mkt_mi_titulo", { p_titulo: t });
    if (error) return aviso("No se pudo guardar: " + error.message);
    setYo({ ...yo, gcal_titulo: t.trim() || null });
    aviso("Nombre guardado · actualizando tu Google Calendar…");
    supabase().functions.invoke("mkt-conexiones?accion=disponible", { body: { empresa: sesion.empresaId, persona: yo.id } }).catch(() => {});
  };


  if (yo === undefined) return <div className="empty">Cargando…</div>;
  if (!yo) return (
    <div className="mia"><div className="gd-card"><h3>Tu usuario no está en el equipo de calendarios</h3>
      <p className="ge-sub-t">Pide a un administrador que te añada en Calendarios › Configuración › Disponibilidad con el mismo email con el que entras en la app. Después vuelve a esta pantalla.</p></div></div>
  );

  const dias = Array.from({ length: 21 }, (_, i) => iso(hoyMas(i)));
  const nombreAgenda = (id: string | null) => agendas.find((a) => a.id === id)?.nombre ?? "";
  const ex = (f: string) => yo.excepciones?.find((x) => x.fecha === f);
  const setSemanal = (d: keyof Horario, fs: Franja[]) => guardar({ ...yo.horario, [d]: fs }, null);

  return (
    <div className="mia">
      <div className="mia-cab">
        <div><h2>Hola, {yo.nombre.split(" ")[0]}</h2><p className="meta">Tu disponibilidad y tus llamadas. Los cambios se aplican al momento en todos los enlaces de reserva.</p></div>
        {yo.google?.conectado && <span className="pill good" title="La agenda no ofrece horas en las que estés ocupado en Google">✓ Google: {yo.google.email}</span>}
      </div>
      {yo.token_google && (yo.google?.conectado
        ? <details className="gd-card mia-con"><summary><b>Mis conexiones</b> · Google, calendarios y Meet</summary><MisConexiones token={yo.token_google} nombrePersona={yo.nombre} onAviso={aviso} onCambio={cargar} /></details>
        : <section className="gd-card"><h3>Conecta tu Google</h3><MisConexiones token={yo.token_google} nombrePersona={yo.nombre} onAviso={aviso} onCambio={cargar} /></section>)}
      {yo.google?.conectado && (
        <label className="mia-titulo">Nombre de tu horario en Google Calendar
          <input type="text" maxLength={80} defaultValue={yo.gcal_titulo ?? ""} placeholder="🟢 Disponible para llamadas"
            onBlur={(e) => guardarTitulo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        </label>
      )}

      <MiWhatsapp empresa={sesion.empresaId} />

      {yo.token_google && (
        <details className="gd-card mia-con">
          <summary><b>🎙️ Extensión de Chrome</b> · graba también los Meet que no están en el calendario</summary>
          <ol className="mia-ext">
            <li><a className="btn" href="/extension/fitmanpower-grabador.zip" download>Descargar la extensión</a> y descomprime el archivo en una carpeta que no vayas a borrar.</li>
            <li>En Chrome abre <code>chrome://extensions</code>, activa «Modo de desarrollador» (arriba a la derecha) y pulsa «Cargar descomprimida». Elige esa carpeta.</li>
            <li>Pulsa el icono de la extensión (la pieza de puzle › FitManPower Grabador), pega tu código y dale a Guardar:
              <div className="mia-codigo"><code>{yo.token_google}</code><button type="button" className="btn mini" onClick={() => { void navigator.clipboard.writeText(yo.token_google!); aviso("Código copiado"); }}>Copiar</button></div>
            </li>
            <li>Listo: cuando entres a un Meet en Chrome sale «🔴 Grabando para FitManPower» abajo a la izquierda. Al colgar, la llamada aparece en Llamadas › Grabaciones con transcripción y resumen (solo audio).</li>
          </ol>
          <p className="meta">Tu código es personal: no lo compartas. Las llamadas que ya graba Meet (las del calendario de la app) no se graban dos veces.</p>
        </details>
      )}

      <section className="gd-card">
        <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>Mis próximas llamadas<span style={{ flex: 1 }} /><button type="button" className="btn primary" onClick={() => setNueva(true)}>＋ Añadir llamada</button></h3>
        {nueva && <NuevaLlamada agendas={agendas} equipo={[yo]} soloYo={yo} onCerrar={() => setNueva(false)} onCreada={() => { setNueva(false); cargar(); }} />}
        {!citas.length ? <p className="meta">No tienes llamadas en los próximos 30 días.</p> : (
          <div className="mia-citas">
            {citas.map((c) => {
              const d = new Date(c.inicio), tipo = tipoInfo(tipoCita(c, agendas)), venta = tipo.k === "leads";
              const est = venta ? ESTADOS_CITA.find((e) => e.k === c.estado) : estadoSimple(c.estado);
              return (
                <div key={c.id} className="mia-cita">
                  <div className="mia-cita-h"><b>{d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })}</b><span>{d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span></div>
                  <div className="mia-cita-d">
                    <button type="button" className="mia-cita-n" title="Abrir su ficha" onClick={() => setFicha({ cita: c, reag: null })}>{c.nombre ?? "Sin nombre"}</button>
                    <small>{nombreAgenda(c.agenda_id)}{c.setter ? ` · setter ${c.setter}` : ""}</small>
                    {c.estado === "pendiente_setteo" && <small className="mia-aviso">⚠️ No cualifica: {c.motivos.join(" · ")}</small>}
                    <span className="pill gc-tipo-pill" style={{ "--tc": tipo.color } as React.CSSProperties}>{tipo.i} {tipo.t}</span> <span className="mia-est" style={{ color: est?.color }}>{est?.t}</span>
                  </div>
                  <div className="mia-cita-b">
                    {c.telefono && <a className="btn ghost" href={wa(c.telefono)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                    {c.meet_url && <a className="btn ghost" href={c.meet_url} target="_blank" rel="noopener noreferrer">Meet</a>}
                    <BotonReagendar className="btn ghost" onClick={() => setFicha({ cita: c, reag: "hora" })} />
                    <select value="" onChange={(e) => { if (e.target.value === POR_REAGENDAR) setFicha({ cita: c, reag: "luego" }); else if (e.target.value) estadoCita(c, e.target.value); }} aria-label="Cambiar estado">
                      <option value="">Cambiar…</option>
                      {!venta ? ESTADOS_SIMPLES.filter((e) => e.k !== estadoSimple(c.estado).k).map((e) => <option key={e.k} value={e.guarda}>{e.t}</option>) : ESTADOS_CITA.filter((e) => e.k !== c.estado && !e.oculto).map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="gd-card">
        <h3>Abrir o cerrar días</h3>
        <p className="ge-sub-t">Un toque para cerrar un día (vacaciones, médico…) o abrir uno que normalmente no trabajas.</p>
        <div className="mia-dias">
          {dias.map((f) => {
            const fs = franjasDia(yo, f), abierto = fs.length > 0, d = new Date(f + "T12:00:00"), e = ex(f);
            return (
              <div key={f} className={"mia-dia" + (abierto ? " on" : "")}>
                <span className="mia-dia-f"><b>{DIAS[d.getDay()].slice(0, 3)} {d.getDate()}</b><small>{d.toLocaleDateString("es-ES", { month: "short" })}</small></span>
                <span className="mia-dia-h">
                  {abierto && e ? (
                    <><input type="time" value={fs[0][0]} onChange={(v) => horasDia(f, [v.target.value, fs[0][1]])} />–<input type="time" value={fs[0][1]} onChange={(v) => horasDia(f, [fs[0][0], v.target.value])} /></>
                  ) : txtFranjas(fs)}
                  {e && <small> · cambiado</small>}
                </span>
                <label className="mia-sw" aria-label={abierto ? "Cerrar este día" : "Abrir este día"}>
                  <input type="checkbox" checked={abierto} onChange={(v) => cambiarDia(f, v.target.checked)} /><span />
                </label>
              </div>
            );
          })}
        </div>
      </section>

      <section className="gd-card">
        <div className="mia-sec"><h3>Mi horario semanal</h3><button type="button" className="ge-mas" onClick={() => setSemana(!semana)}>{semana ? "Cerrar" : "Cambiar"}</button></div>
        {!semana ? (
          <p className="meta">{ORDEN_SEMANA.map((d) => `${DIAS[+d].slice(0, 3)} ${txtFranjas(yo.horario?.[d] ?? [])}`).join(" · ")}</p>
        ) : (
          <div className="mia-dias">
            {ORDEN_SEMANA.map((d) => {
              const fs = yo.horario?.[d] ?? [];
              return (
                <div key={d} className={"mia-dia" + (fs.length ? " on" : "")}>
                  <span className="mia-dia-f"><b>{DIAS[+d]}</b></span>
                  <span className="mia-dia-h">{fs.length ? (
                    <><input type="time" value={fs[0][0]} onChange={(v) => setSemanal(d, [[v.target.value, fs[0][1]], ...fs.slice(1)])} />–<input type="time" value={fs[0][1]} onChange={(v) => setSemanal(d, [[fs[0][0], v.target.value], ...fs.slice(1)])} />{fs.length > 1 && <small> +{fs.length - 1} franja</small>}</>
                  ) : "Cerrado"}</span>
                  <label className="mia-sw"><input type="checkbox" checked={fs.length > 0} onChange={(v) => setSemanal(d, v.target.checked ? [DEF] : [])} /><span /></label>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ContratosPersona eid={sesion.empresaId} equipo={yo.id} nombre={yo.nombre} email={yo.email} titulo="Mis contratos" />
      {ficha && <FichaCita key={ficha.cita.id} cita={ficha.cita} agendas={agendas} equipo={equipo} reagendar={ficha.reag} onCerrar={() => { setFicha(null); cargar(); }} onCambio={() => {}} />}
    </div>
  );
}
