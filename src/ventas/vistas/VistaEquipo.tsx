"use client";
// Configuración › Disponibilidad, como en GHL: se elige la persona arriba y se edita su horario laboral
// semanal (casilla por día con franjas) y los horarios específicos por fecha. Sin cuenta en la app.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { borrarPersona, enlaceGoogle, guardarPersona, leerEquipo } from "../datos";
import type { Excepcion, Franja, Horario, Persona } from "../logica";
import { ContratosPersona } from "@/productos/contratos/ContratosPersona";
import { MisConexiones } from "@/ventas/MisConexiones";

const DIAS: [keyof Horario, string][] = [["1", "Lun"], ["2", "Mar"], ["3", "Mié"], ["4", "Jue"], ["5", "Vie"], ["6", "Sáb"], ["0", "Dom"]];
const ZONAS = ["Europe/Madrid", "Atlantic/Canary", "Europe/Lisbon", "Europe/London", "Europe/Bucharest", "Asia/Nicosia", "America/Bogota", "America/Mexico_City", "America/Argentina/Buenos_Aires"];
const desfase = (z: string) => { try { return new Intl.DateTimeFormat("en-US", { timeZone: z, timeZoneName: "shortOffset" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName")?.value ?? ""; } catch { return ""; } };
const fechaTxt = (f: string) => new Date(f + "T12:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

export function Franjas({ v, set, editor }: { v: Franja[]; set: (f: Franja[]) => void; editor: boolean }) {
  return (
    <div className="gd-franjas">
      {v.map(([a, b], i) => (
        <div key={i} className="gd-franja">
          <input type="time" value={a} disabled={!editor} onChange={(e) => set(v.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
          <span>–</span>
          <input type="time" value={b} disabled={!editor} onChange={(e) => set(v.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
          {editor && <button type="button" className="ge-ico" aria-label="Quitar franja" onClick={() => set(v.filter((_, j) => j !== i))}>🗑</button>}
          {editor && i === v.length - 1 && <button type="button" className="ge-ico" aria-label="Añadir franja" onClick={() => set([...v, [b < "20:00" ? b : "16:00", "20:00"]])}>＋</button>}
        </div>
      ))}
    </div>
  );
}

export function VistaEquipo() {
  const { sesion, editor, aviso } = useMarketing();
  const [lista, setLista] = useState<Persona[] | null>(null);
  const [selId, setSelId] = useState<string | null>(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("p") : null));
  const [nuevo, setNuevo] = useState<string | null>(null);
  const leer = () => leerEquipo(sesion.empresaId).then((l) => { setLista(l); return l; }, (e) => { aviso("No se pudo leer el equipo: " + e.message); return [] as Persona[]; });
  useEffect(() => { leer(); }, [sesion.empresaId]); // eslint-disable-line react-hooks/exhaustive-deps

  const crear = async () => {
    if (!nuevo?.trim()) return;
    try { await guardarPersona({ empresa_id: sesion.empresaId, nombre: nuevo.trim(), roles: ["closer"], orden: lista?.length ?? 0 }); setNuevo(null); const l = await leer(); setSelId(l[l.length - 1]?.id ?? null); }
    catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
  };

  if (!lista) return <div className="empty">Cargando disponibilidad…</div>;
  const p = lista.find((x) => x.id === selId) ?? lista[0];
  return (
    <div className="gd">
      <div className="gd-top">
        <div>
          <h3>Programaciones</h3>
          <p className="ge-sub-t">Gestiona la disponibilidad de cada persona del equipo; se aplica a todos los calendarios en los que está.</p>
          <div className="gd-quien">
            <select value={p?.id ?? ""} onChange={(e) => setSelId(e.target.value)} aria-label="Persona">
              {lista.map((x) => <option key={x.id} value={x.id}>{x.nombre}{x.activo ? "" : " (inactivo)"}</option>)}
            </select>
            {editor && (nuevo === null ? <button type="button" className="ge-mas" onClick={() => setNuevo("")}>+ Añadir persona</button> : (
              <span className="gd-nuevo"><input autoFocus type="text" placeholder="Nombre" value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && crear()} />
                <button type="button" className="gl-nuevo" onClick={crear}>Añadir</button><button type="button" className="btn ghost" onClick={() => setNuevo(null)}>Cancelar</button></span>
            ))}
          </div>
        </div>
      </div>
      {p ? <Ficha key={p.id} p={p} editor={editor} aviso={aviso} onGuardado={leer} onBorrado={async () => { setSelId(null); await leer(); }} /> : <div className="empty">Añade a la primera persona del equipo.</div>}
    </div>
  );
}

function Ficha({ p, editor, aviso, onGuardado, onBorrado }: { p: Persona; editor: boolean; aviso: (t: string) => void; onGuardado: () => void; onBorrado: () => void }) {
  const { admin, sesion } = useMarketing();
  const [f, setF] = useState({ nombre: p.nombre, email: p.email ?? "", zona: p.zona, activo: p.activo, closer: p.roles.includes("closer"), setter: p.roles.includes("setter"), coach: p.roles.includes("coach"), titulo: p.gcal_titulo ?? "", telefono: p.telefono ?? "" });
  const [horario, setHorario] = useState<Horario>(p.horario ?? {});
  const [ex, setEx] = useState<Excepcion[]>(p.excepciones ?? []);
  const [cambios, setCambios] = useState(false);
  const [seguro, setSeguro] = useState(false);
  const mod = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setCambios(true); };
  const mal = [...Object.values(horario), ...ex.map((e) => e.franjas)].some((fr) => (fr ?? []).some(([a, b]) => !a || !b || a >= b)) || ex.some((e) => !e.fecha);

  const guardar = async () => {
    const roles = [f.closer && "closer", f.setter && "setter", f.coach && "coach"].filter(Boolean) as string[];
    const limpio: Horario = {};
    for (const [d] of DIAS) if (horario[d]?.length) limpio[d] = horario[d];
    try {
      await guardarPersona({ id: p.id, empresa_id: p.empresa_id, nombre: f.nombre.trim() || p.nombre, email: f.email.trim() || null, zona: f.zona, activo: f.activo, roles, gcal_titulo: f.titulo.trim() || null, telefono: f.telefono.trim() || null, horario: limpio, excepciones: [...ex].sort((a, b) => a.fecha.localeCompare(b.fecha)) });
      if (p.google?.conectado) supabase().functions.invoke("mkt-conexiones?accion=disponible", { body: { empresa: p.empresa_id, persona: p.id } }).catch(() => {});
      aviso("Disponibilidad guardada"); setCambios(false); onGuardado();
    } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(enlaceGoogle(p)); aviso("Enlace copiado: envíaselo para que conecte su Google Calendar"); }
    catch { window.prompt("Copia este enlace y envíaselo:", enlaceGoogle(p)); }
  };

  return (
    <div className="gd-card">
      <div className="gd-card-cab">
        <label className="ge-campo">Nombre<input type="text" value={f.nombre} disabled={!editor} onChange={(e) => { setF({ ...f, nombre: e.target.value }); setCambios(true); }} /></label>
        <label className="ge-campo">Email (el de su usuario de la app)<input type="email" value={f.email} disabled={!editor} onChange={(e) => { setF({ ...f, email: e.target.value }); setCambios(true); }} /></label>
        <label className="ge-campo">WhatsApp (con prefijo, p. ej. +34…)<input type="tel" value={f.telefono} disabled={!editor} placeholder="+34 600 000 000" onChange={(e) => { setF({ ...f, telefono: e.target.value }); setCambios(true); }} /></label>
        <label className="ge-campo">Zona horaria<select value={f.zona} disabled={!editor} onChange={(e) => { setF({ ...f, zona: e.target.value }); setCambios(true); }}>
          {(ZONAS.includes(f.zona) ? ZONAS : [f.zona, ...ZONAS]).map((z) => <option key={z} value={z}>{desfase(z)} {z}</option>)}</select></label>
        <label className="ge-campo">Nombre de su horario en Google Calendar<input type="text" maxLength={80} value={f.titulo} placeholder="🟢 Disponible para llamadas" disabled={!editor} onChange={(e) => { setF({ ...f, titulo: e.target.value }); setCambios(true); }} /></label>
        <div className="gd-acc">
          {p.google?.conectado ? <span className="pill good">✓ Google: {p.google.email}</span> : <button type="button" className="btn" onClick={copiar}>🔗 Enlace para conectar Google</button>}
          {editor && <button type="button" className="gl-nuevo" disabled={!cambios || mal} onClick={guardar}>Guardar cambios</button>}
        </div>
      </div>
      {p.google?.conectado && p.token_google && <details className="gd-gcal"><summary>Conexiones de Google{p.google.calendario_nombre ? ` · llamadas en «${p.google.calendario_nombre}»` : ""}{p.google.meet === false ? " · sin Meet" : ""}</summary>
        <MisConexiones token={p.token_google} nombrePersona={p.nombre} onAviso={aviso} /></details>}
      <div className="gd-roles">
        <label className="ge-switch"><input type="checkbox" checked={f.closer} disabled={!editor} onChange={(e) => { setF({ ...f, closer: e.target.checked }); setCambios(true); }} /><span />Closer</label>
        <label className="ge-switch"><input type="checkbox" checked={f.setter} disabled={!editor} onChange={(e) => { setF({ ...f, setter: e.target.checked }); setCambios(true); }} /><span />Setter</label>
        <label className="ge-switch"><input type="checkbox" checked={f.coach} disabled={!editor} onChange={(e) => { setF({ ...f, coach: e.target.checked }); setCambios(true); }} /><span />Coach</label>
        <label className="ge-switch"><input type="checkbox" checked={f.activo} disabled={!editor} onChange={(e) => { setF({ ...f, activo: e.target.checked }); setCambios(true); }} /><span />Activo</label>
        {mal && <span className="err">Revisa las horas: la de inicio tiene que ser antes que la de fin.</span>}
      </div>
      <div className="gd-cols">
        <div className="gd-col">
          <h4>Horario laboral semanal</h4>
          <p className="ge-sub-t">Configure aquí los días y horas laborables para determinar cuándo se muestra la disponibilidad en los calendarios.</p>
          {DIAS.map(([d, t]) => {
            const v = horario[d] ?? [];
            return (
              <div key={d} className="gd-dia">
                <label className="gd-ck"><input type="checkbox" checked={v.length > 0} disabled={!editor} onChange={(e) => mod(setHorario)({ ...horario, [d]: e.target.checked ? [["09:00", "17:00"]] : [] })} />{t}</label>
                {v.length ? <Franjas v={v} editor={editor} set={(fr) => mod(setHorario)({ ...horario, [d]: fr })} /> : <span className="gd-no">No disponible</span>}
              </div>
            );
          })}
        </div>
        <div className="gd-col">
          <h4>Horarios específicos por fecha</h4>
          <p className="ge-sub-t">Anule las horas semanales marcando la disponibilidad para fechas específicas.</p>
          {editor && <button type="button" className="ge-mas gd-btn" onClick={() => mod(setEx)([...ex, { fecha: new Date().toLocaleDateString("sv-SE"), franjas: [["09:00", "17:00"]] }])}>+ Añadir horas específicas para una fecha</button>}
          {ex.map((e, i) => (
            <div key={i} className="gd-fecha">
              <div className="gd-fecha-top">
                <input type="date" value={e.fecha} disabled={!editor} onChange={(v) => mod(setEx)(ex.map((y, j) => (j === i ? { ...y, fecha: v.target.value } : y)))} />
                {e.fecha && <span className="meta">{fechaTxt(e.fecha)}</span>}
                <label className="gd-ck"><input type="checkbox" checked={!e.franjas.length} disabled={!editor} onChange={(v) => mod(setEx)(ex.map((y, j) => (j === i ? { ...y, franjas: v.target.checked ? [] : [["09:00", "17:00"]] } : y)))} />No disponible</label>
                {editor && <button type="button" className="ge-ico" aria-label="Quitar fecha" onClick={() => mod(setEx)(ex.filter((_, j) => j !== i))}>🗑</button>}
              </div>
              {e.franjas.length > 0 && <Franjas v={e.franjas} editor={editor} set={(fr) => mod(setEx)(ex.map((y, j) => (j === i ? { ...y, franjas: fr } : y)))} />}
            </div>
          ))}
          {!ex.length && <p className="meta">Sin fechas especiales.</p>}
        </div>
      </div>
      {(admin || p.user_id === sesion.userId) && <div className="gd-contratos"><h4>Contratos</h4><p className="ge-sub-t">Los ven {p.nombre} y los administradores.</p>
        <ContratosPersona eid={p.empresa_id} equipo={p.id} nombre={p.nombre} email={p.email} telefono={p.telefono} /></div>}
      {editor && (
        <div className="ge-borrar">
          {!seguro ? <button className="btn danger" type="button" onClick={() => setSeguro(true)}>Quitar a {p.nombre}</button>
            : <button className="btn danger" type="button" onClick={async () => { try { await borrarPersona(p.id); onBorrado(); } catch (e) { aviso("No se pudo borrar: " + (e as Error).message); } }}>Sí, quitar a {p.nombre}</button>}
        </div>
      )}
    </div>
  );
}
