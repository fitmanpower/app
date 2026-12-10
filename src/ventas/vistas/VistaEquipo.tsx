"use client";
// Equipo de ventas: quién atiende llamadas (closers) o settea, su horario y su Google Calendar.
// No hace falta que tengan cuenta en la app: para conectar Google se les pasa un enlace.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { borrarPersona, enlaceGoogle, guardarPersona, leerEquipo } from "../datos";
import type { Excepcion, Franja, Horario, Persona } from "../logica";

const DIAS: [keyof Horario, string][] = [["1", "Lunes"], ["2", "Martes"], ["3", "Miércoles"], ["4", "Jueves"], ["5", "Viernes"], ["6", "Sábado"], ["0", "Domingo"]];
const aTexto = (f: Franja[] | undefined) => (f ?? []).map(([a, b]) => `${a}-${b}`).join(", ");
const HORA = /^([01]?\d|2[0-3]):[0-5]\d$/;
/** «9:00-14:00, 16:00-20:00» → franjas; null si está mal escrito. */
function deTexto(t: string): Franja[] | null {
  if (!t.trim()) return [];
  const out: Franja[] = [];
  for (const parte of t.split(/[,;]/)) {
    const m = parte.trim().split(/\s*-\s*/);
    if (m.length !== 2 || !HORA.test(m[0]) || !HORA.test(m[1])) return null;
    const pad = (h: string) => h.padStart(5, "0");
    if (pad(m[0]) >= pad(m[1])) return null;
    out.push([pad(m[0]), pad(m[1])]);
  }
  return out;
}

export function VistaEquipo() {
  const { sesion, editor, aviso } = useMarketing();
  const [lista, setLista] = useState<Persona[] | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState("");
  const leer = () => leerEquipo(sesion.empresaId).then(setLista, (e) => aviso("No se pudo leer el equipo: " + e.message));
  useEffect(() => { leer(); }, [sesion.empresaId]); // eslint-disable-line react-hooks/exhaustive-deps

  const crear = async () => {
    if (!nuevo.trim()) return;
    try { await guardarPersona({ empresa_id: sesion.empresaId, nombre: nuevo.trim(), orden: lista?.length ?? 0 }); setNuevo(""); leer(); }
    catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
  };

  if (!lista) return <div className="empty">Cargando equipo…</div>;
  return (
    <>
      <h2>Disponibilidad del equipo</h2>
      <p className="sub">Quién atiende las llamadas y su horario. Cada closer conecta su Google Calendar con un enlace: así la agenda no ofrece horas en las que ya está ocupado y cada cita entra en su calendario con Meet.</p>
      <div className="ven-lista">
        {lista.map((p) => (
          <div key={p.id} className="con-card">
            <h3>
              <span>{p.nombre} {!p.activo && <span className="pill">Inactivo</span>}</span>
              <button className="btn ghost" type="button" onClick={() => setAbierta(abierta === p.id ? null : p.id)}>{abierta === p.id ? "Cerrar" : "Editar"}</button>
            </h3>
            <span className="meta">{p.roles.join(" · ") || "sin rol"} · {p.zona}</span>
            <span className="meta">{DIAS.filter(([d]) => p.horario?.[d]?.length).map(([d, t]) => `${t.slice(0, 3)} ${aTexto(p.horario[d])}`).join(" · ") || "Sin horario"}</span>
            <GoogleEstado p={p} aviso={aviso} />
            {abierta === p.id && <Ficha p={p} editor={editor} onGuardado={() => { setAbierta(null); leer(); }} onBorrado={leer} aviso={aviso} />}
          </div>
        ))}
      </div>
      {editor && (
        <div className="formrow">
          <label style={{ flex: "0 1 320px" }}>Añadir persona<input type="text" value={nuevo} placeholder="Nombre" onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && crear()} /></label>
          <button className="btn primary" type="button" onClick={crear}>Añadir</button>
        </div>
      )}
    </>
  );
}

function GoogleEstado({ p, aviso }: { p: Persona; aviso: (t: string) => void }) {
  if (p.google?.conectado) return <span className="pill good">✓ Google Calendar: {p.google.email}</span>;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(enlaceGoogle(p)); aviso("Enlace copiado: envíaselo para que conecte su Google Calendar"); }
    catch { window.prompt("Copia este enlace y envíaselo:", enlaceGoogle(p)); }
  };
  return (
    <span className="ven-google">
      <span className="pill warn">Google Calendar sin conectar</span>
      <button className="btn" type="button" onClick={copiar}>🔗 Copiar enlace para conectar</button>
    </span>
  );
}

function Ficha({ p, editor, onGuardado, onBorrado, aviso }: { p: Persona; editor: boolean; onGuardado: () => void; onBorrado: () => void; aviso: (t: string) => void }) {
  const [f, setF] = useState({ nombre: p.nombre, email: p.email ?? "", zona: p.zona, activo: p.activo, closer: p.roles.includes("closer"), setter: p.roles.includes("setter") });
  const [dias, setDias] = useState<Record<string, string>>(Object.fromEntries(DIAS.map(([d]) => [d, aTexto(p.horario?.[d])])));
  const [ex, setEx] = useState<{ fecha: string; t: string }[]>((p.excepciones ?? []).map((e) => ({ fecha: e.fecha, t: aTexto(e.franjas) })));
  const [seguro, setSeguro] = useState(false);
  const malos = DIAS.filter(([d]) => deTexto(dias[d] ?? "") === null).map(([, t]) => t);
  const exMal = ex.some((e) => !e.fecha || deTexto(e.t) === null);

  const guardar = async () => {
    const horario: Horario = {};
    for (const [d] of DIAS) { const fr = deTexto(dias[d] ?? ""); if (fr?.length) horario[d] = fr; }
    const excepciones: Excepcion[] = ex.filter((e) => e.fecha).map((e) => ({ fecha: e.fecha, franjas: deTexto(e.t) ?? [] })).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const roles = [f.closer && "closer", f.setter && "setter"].filter(Boolean) as string[];
    try {
      await guardarPersona({ id: p.id, empresa_id: p.empresa_id, nombre: f.nombre.trim() || p.nombre, email: f.email.trim() || null, zona: f.zona, activo: f.activo, roles, horario, excepciones });
      onGuardado();
    } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
  };

  return (
    <div className="ven-ficha">
      <div className="formrow">
        <label>Nombre<input type="text" value={f.nombre} disabled={!editor} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></label>
        <label>Email<input type="email" value={f.email} disabled={!editor} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label>Zona horaria
          <select value={f.zona} disabled={!editor} onChange={(e) => setF({ ...f, zona: e.target.value })}>
            {["Europe/Madrid", "Atlantic/Canary", "Europe/Lisbon", "Europe/Bucharest", "Asia/Nicosia", "America/Bogota", "America/Mexico_City", "America/Argentina/Buenos_Aires"].map((z) => <option key={z}>{z}</option>)}
          </select>
        </label>
      </div>
      <div className="bar">
        <label className="ck"><input type="checkbox" checked={f.closer} disabled={!editor} onChange={(e) => setF({ ...f, closer: e.target.checked })} /> Closer (atiende llamadas)</label>
        <label className="ck"><input type="checkbox" checked={f.setter} disabled={!editor} onChange={(e) => setF({ ...f, setter: e.target.checked })} /> Setter</label>
        <label className="ck"><input type="checkbox" checked={f.activo} disabled={!editor} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Activo</label>
      </div>
      <b>Horario semanal</b>
      <p className="meta" style={{ margin: 0 }}>Escribe las franjas así: <code>09:00-14:00, 16:00-20:00</code>. Vacío = no trabaja ese día.</p>
      <div className="ven-dias">
        {DIAS.map(([d, t]) => (
          <label key={d}>{t}<input type="text" value={dias[d] ?? ""} disabled={!editor} className={deTexto(dias[d] ?? "") === null ? "mal" : ""} placeholder="Libre" onChange={(e) => setDias({ ...dias, [d]: e.target.value })} /></label>
        ))}
      </div>
      <b>Días especiales</b>
      <p className="meta" style={{ margin: 0 }}>Vacaciones o días con otro horario. Franjas vacías = ese día no trabaja.</p>
      {ex.map((e, i) => (
        <div className="formrow" key={i} style={{ margin: 0 }}>
          <input type="date" value={e.fecha} disabled={!editor} onChange={(v) => setEx(ex.map((x, j) => (j === i ? { ...x, fecha: v.target.value } : x)))} />
          <input type="text" value={e.t} disabled={!editor} placeholder="Libre todo el día" className={deTexto(e.t) === null ? "mal" : ""} onChange={(v) => setEx(ex.map((x, j) => (j === i ? { ...x, t: v.target.value } : x)))} />
          {editor && <button className="btn ghost" type="button" onClick={() => setEx(ex.filter((_, j) => j !== i))}>✕</button>}
        </div>
      ))}
      {editor && <div className="bar"><button className="btn" type="button" onClick={() => setEx([...ex, { fecha: "", t: "" }])}>+ Día especial</button></div>}
      {editor && (
        <div className="bar">
          <button className="btn primary" type="button" disabled={malos.length > 0 || exMal} onClick={guardar}>Guardar</button>
          {(malos.length > 0 || exMal) && <span className="err">Revisa el horario {malos.length ? `(${malos.join(", ")})` : ""}</span>}
          <span className="sp" />
          {!seguro ? <button className="btn danger" type="button" onClick={() => setSeguro(true)}>Borrar</button>
            : <button className="btn danger" type="button" onClick={async () => { try { await borrarPersona(p.id); onBorrado(); } catch (e) { aviso("No se pudo borrar: " + (e as Error).message); } }}>Sí, borrar a {p.nombre}</button>}
        </div>
      )}
    </div>
  );
}
