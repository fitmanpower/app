"use client";
// Usuarios de la app: cada persona entra con su cuenta (email + contraseña) y ve los apartados de su puesto.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { APARTADOS, NIVELES, PUESTOS, apartadosDe, type Nivel } from "./permisos";

type Usuario = { email: string; user_id: string | null; rol: Nivel; puesto: string | null; apartados: string[] | null; estado: "activo" | "pendiente"; ultimo_acceso: string | null };
type Edicion = { email: string; rol: Nivel; puesto: string; apartados: string[]; nuevo: boolean };

const nombrePuesto = (k: string | null) => PUESTOS.find((p) => p.k === k)?.t ?? "Sin puesto";

export function VistaUsuarios() {
  const { sesion, admin, aviso } = useMarketing();
  const [lista, setLista] = useState<Usuario[] | null>(null);
  const [ed, setEd] = useState<Edicion | null>(null);
  const [yendo, setYendo] = useState(false);

  const leer = useCallback(() => supabase().rpc("mkt_usuarios", { p_empresa: sesion.empresaId }).then(({ data, error }) => {
    if (error) aviso("No se pudieron leer los usuarios: " + error.message);
    else setLista(((data ?? []) as Usuario[]).sort((a, b) => a.estado.localeCompare(b.estado) || a.email.localeCompare(b.email)));
  }), [sesion.empresaId, aviso]);
  useEffect(() => { if (admin) leer(); }, [admin, leer]);

  if (!admin) return <div className="empty">Solo un administrador puede gestionar los usuarios.</div>;

  const abrir = (u?: Usuario) => setEd(u
    ? { email: u.email, rol: u.rol, puesto: u.puesto ?? "", apartados: apartadosDe(u.rol, u.puesto, u.apartados), nuevo: false }
    : { email: "", rol: "lector", puesto: "closer", apartados: PUESTOS.find((p) => p.k === "closer")!.apartados, nuevo: true });
  const elegirPuesto = (k: string) => {
    const p = PUESTOS.find((x) => x.k === k);
    if (ed && p) setEd({ ...ed, puesto: k, rol: p.nivel, apartados: p.apartados });
  };
  const guardar = async () => {
    if (!ed) return;
    setYendo(true);
    const p = PUESTOS.find((x) => x.k === ed.puesto);
    // Si los apartados son los del puesto, se guardan vacíos: así siguen al puesto si un día cambia.
    const iguales = p && [...p.apartados].sort().join() === [...ed.apartados].sort().join();
    const { error } = await supabase().rpc("mkt_guardar_usuario", { p_empresa: sesion.empresaId, p_email: ed.email, p_rol: ed.rol, p_puesto: ed.puesto || null, p_apartados: iguales ? null : ed.apartados });
    if (error) { setYendo(false); return aviso("No se pudo guardar: " + error.message); }
    if (ed.nuevo) await invitar(ed.email);
    else aviso("Cambios guardados");
    setYendo(false); setEd(null); leer();
  };
  // Email con el enlace para poner su contraseña (sirve también si ya tenía cuenta en la app antigua).
  const invitar = async (email: string) => {
    const { data, error } = await supabase().functions.invoke("mkt-agenda?accion=invitar", { body: { empresa: sesion.empresaId, email: email.trim().toLowerCase() } });
    const err = (data as { error?: string } | null)?.error;
    if (error || err) {
      let detalle = err;
      if (!detalle && error && "context" in error) detalle = await (error.context as Response).json().then((j: { error?: string }) => j.error, () => undefined);
      return aviso("No se pudo enviar la invitación: " + (detalle ?? error?.message ?? "error"));
    }
    aviso(`Invitación enviada a ${email}: le llega un email para poner su contraseña`);
  };
  const quitar = async (u: Usuario) => {
    if (!window.confirm(`¿Quitar el acceso de ${u.email}? Su cuenta seguirá existiendo, pero no podrá entrar en la app.`)) return;
    const { error } = await supabase().rpc("mkt_quitar_usuario", { p_empresa: sesion.empresaId, p_email: u.email });
    if (error) return aviso("No se pudo quitar: " + error.message);
    aviso("Acceso quitado"); setEd(null); leer();
  };
  const enlace = typeof window !== "undefined" ? window.location.origin + "/login" : "/login";

  return (
    <div className="usr">
      <div className="usr-cab">
        <div><h2>Usuarios</h2><p className="sub">Cada persona entra con su propia cuenta y ve solo los apartados de su puesto.</p></div>
        <button type="button" className="gl-nuevo" onClick={() => abrir()}>+ Añadir usuario</button>
      </div>
      <p className="meta">Para dar acceso: añade su email aquí y le llega un email para poner su contraseña. Después entra siempre en <b>{enlace}</b>. Si no le llega, ábrelo y pulsa «Reenviar invitación».</p>

      {!lista ? <div className="empty">Cargando…</div> : (
        <table className="usr-t">
          <thead><tr><th>Email</th><th>Puesto</th><th>Ve</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {lista.map((u) => {
              const aps = apartadosDe(u.rol, u.puesto, u.apartados);
              return (
                <tr key={u.email} onClick={() => abrir(u)}>
                  <td>{u.email}{u.user_id === sesion.userId && <span className="meta"> (tú)</span>}</td>
                  <td>{nombrePuesto(u.puesto)}{u.apartados?.length ? <span className="meta"> · ajustado</span> : null}<div className="meta">{NIVELES.find((n) => n.k === u.rol)?.t}</div></td>
                  <td className="usr-aps">{aps.map((a) => APARTADOS.find((x) => x.k === a)?.t).filter(Boolean).join(" · ")}</td>
                  <td>{u.estado === "activo" ? <span className="pill good">Activo</span> : <span className="pill">Invitado, sin entrar</span>}
                    {u.ultimo_acceso && <div className="meta">Entró {new Date(u.ultimo_acceso).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}</div>}</td>
                  <td><button type="button" className="ge-mas">Editar</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {ed && (
        <div className="usr-fondo" onClick={() => setEd(null)}>
          <div className="usr-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Usuario">
            <h3>{ed.nuevo ? "Añadir usuario" : ed.email}</h3>
            {ed.nuevo && <label className="ge-campo">Email<input type="email" value={ed.email} autoFocus onChange={(e) => setEd({ ...ed, email: e.target.value })} placeholder="nombre@fitmanpower.com" /></label>}
            <div className="ge-campo">Puesto
              <div className="usr-puestos">{PUESTOS.map((p) => <button key={p.k} type="button" className={ed.puesto === p.k ? "on" : ""} onClick={() => elegirPuesto(p.k)}>{p.t}</button>)}</div>
            </div>
            <div className="ge-campo">Qué apartados ve
              <div className="usr-checks">{APARTADOS.map((a) => (
                <label key={a.k}><input type="checkbox" checked={ed.rol === "admin" || ed.apartados.includes(a.k)} disabled={ed.rol === "admin"}
                  onChange={(e) => setEd({ ...ed, apartados: e.target.checked ? [...ed.apartados, a.k] : ed.apartados.filter((x) => x !== a.k) })} /> {a.t}</label>
              ))}</div>
            </div>
            <div className="ge-campo">Permiso
              <div className="ge-radios">{NIVELES.map((n) => (
                <label key={n.k}><input type="radio" checked={ed.rol === n.k} onChange={() => setEd({ ...ed, rol: n.k })} /> {n.t} <span className="meta">· {n.d}</span></label>
              ))}</div>
            </div>
            <div className="usr-acc">
              {!ed.nuevo && <button type="button" className="btn" onClick={() => { const u = lista?.find((x) => x.email === ed.email); if (u) quitar(u); }}>Quitar acceso</button>}
              {!ed.nuevo && <button type="button" className="btn" disabled={yendo} onClick={async () => { setYendo(true); await invitar(ed.email); setYendo(false); }}>Reenviar invitación</button>}
              <span />
              <button type="button" className="btn" onClick={() => setEd(null)}>Cancelar</button>
              <button type="button" className="btn primary" disabled={yendo || !ed.email.includes("@")} onClick={guardar}>{yendo ? "Guardando…" : "Guardar"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
