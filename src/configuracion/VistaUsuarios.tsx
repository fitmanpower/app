"use client";
// Usuarios de la app: cada persona entra con su cuenta (email + contraseña), tiene un puesto y puede estar en uno o varios equipos.
// · Puestos: los crea el admin; todos los del mismo puesto tienen el mismo permiso y ven los mismos apartados.
// · Equipos: grupos de personas (Ventas, Coaches…). Deciden, por ejemplo, quién ve cada reunión de equipo grabada.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { borrarGrupo, guardarGrupo, leerGrupos, type GrupoEquipo } from "@/crm/grabaciones";
import { guardarFichaUsuario, leerEquipo } from "@/ventas/datos";
import { AjustesCloser } from "@/closer/AjustesCloser";
import { PUESTOS_COACH } from "@/ventas/ficha-usuario";
import { APARTADOS, NIVELES, PUESTOS, apartadosDe, borrarPuesto, guardarPuesto, leerPuestos, slugPuesto, type Nivel, type Puesto } from "./permisos";

type Usuario = { email: string; user_id: string | null; rol: Nivel; puesto: string | null; apartados: string[] | null; estado: "activo" | "pendiente"; ultimo_acceso: string | null; equipos: string[] | null };
type Edicion = { nombre: string; email: string; puesto: string; equipos: string[]; nuevo: boolean };
type Pestana = "personas" | "puestos" | "equipos" | "closers";

export function VistaUsuarios() {
  const { sesion, admin, aviso } = useMarketing();
  const [lista, setLista] = useState<Usuario[] | null>(null);
  const [puestos, setPuestos] = useState<Puesto[]>(PUESTOS);
  const [grupos, setGrupos] = useState<GrupoEquipo[]>([]);
  const [nombres, setNombres] = useState<Map<string, string>>(new Map());
  const [ed, setEd] = useState<Edicion | null>(null);
  const [yendo, setYendo] = useState(false);
  const [pest, setPest] = useState<Pestana>("personas");

  const leer = useCallback(() => Promise.all([
    supabase().rpc("mkt_usuarios", { p_empresa: sesion.empresaId }),
    leerPuestos(sesion.empresaId),
    leerGrupos(sesion.empresaId).catch(() => [] as GrupoEquipo[]),
    leerEquipo(sesion.empresaId).catch(() => []),
  ]).then(([{ data, error }, ps, gs, eq]) => {
    setNombres(new Map(eq.filter((p) => p.email).map((p) => [p.email!.trim().toLowerCase(), p.nombre])));
    if (error) aviso("No se pudieron leer los usuarios: " + error.message);
    else setLista(((data ?? []) as Usuario[]).sort((a, b) => a.estado.localeCompare(b.estado) || a.email.localeCompare(b.email)));
    setPuestos(ps); setGrupos(gs);
  }), [sesion.empresaId, aviso]);
  useEffect(() => { if (admin) leer(); }, [admin, leer]);

  if (!admin) return <div className="empty">Solo un administrador puede gestionar los usuarios.</div>;

  const nombrePuesto = (k: string | null) => puestos.find((p) => p.k === k)?.t ?? "Sin puesto";
  const abrir = (u?: Usuario) => setEd(u
    ? { nombre: nombres.get(u.email) ?? "", email: u.email, puesto: u.puesto ?? "", equipos: u.equipos ?? [], nuevo: false }
    : { nombre: "", email: "", puesto: puestos.find((p) => p.k === "closer")?.k ?? puestos[0]?.k ?? "", equipos: [], nuevo: true });
  const guardar = async () => {
    if (!ed) return;
    const p = puestos.find((x) => x.k === ed.puesto);
    if (!p) return aviso("Elige un puesto");
    setYendo(true);
    // Los apartados salen siempre del puesto (todos los del puesto ven lo mismo).
    const { error } = await supabase().rpc("mkt_guardar_usuario", { p_empresa: sesion.empresaId, p_email: ed.email, p_rol: p.nivel, p_puesto: p.k, p_apartados: null, p_equipos: ed.equipos });
    if (error) { setYendo(false); return aviso("No se pudo guardar: " + error.message); }
    // Su ficha del equipo: con ella sale en los calendarios y, si es coach, al asignar clientas.
    let fallo = "";
    if (ed.nombre.trim()) await guardarFichaUsuario(sesion.empresaId, { email: ed.email, nombre: ed.nombre, puesto: p.k }).catch((e: Error) => { fallo = e.message; });
    if (ed.nuevo) await invitar(ed.email);
    if (fallo) aviso("Tiene acceso, pero no se pudo guardar su nombre: " + fallo);
    else if (!ed.nuevo) aviso("Cambios guardados");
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
  const faltaNombre = !!ed && PUESTOS_COACH.includes(ed.puesto) && !ed.nombre.trim();
  const puestoEd = ed ? puestos.find((p) => p.k === ed.puesto) : null;

  return (
    <div className="usr">
      <div className="usr-cab">
        <div><h2>Usuarios</h2><p className="sub">Cada persona entra con su propia cuenta, tiene un puesto (que decide qué ve) y puede estar en uno o varios equipos.</p></div>
        {pest === "personas" && <button type="button" className="gl-nuevo" onClick={() => abrir()}>+ Añadir usuario</button>}
      </div>
      <div className="usr-pest" role="tablist">
        {([["personas", "Personas"], ["puestos", "Puestos"], ["equipos", "Equipos"], ["closers", "Closers"]] as [Pestana, string][]).map(([k, t]) => (
          <button key={k} type="button" role="tab" aria-selected={pest === k} className={pest === k ? "on" : ""} onClick={() => setPest(k)}>{t}</button>
        ))}
      </div>

      {pest === "personas" && <>
        <p className="meta">Para dar acceso: añade su email aquí y le llega un email para poner su contraseña. Después entra siempre en <b>{enlace}</b>. Si no le llega, ábrelo y pulsa «Reenviar invitación».</p>
        {!lista ? <div className="empty">Cargando…</div> : (
          <table className="usr-t">
            <thead><tr><th>Email</th><th>Puesto</th><th>Equipos</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {lista.map((u) => (
                <tr key={u.email} onClick={() => abrir(u)}>
                  <td>{nombres.has(u.email) && <div>{nombres.get(u.email)}</div>}{u.email}{u.user_id === sesion.userId && <span className="meta"> (tú)</span>}</td>
                  <td>{nombrePuesto(u.puesto)}<div className="meta">{NIVELES.find((n) => n.k === u.rol)?.t}</div></td>
                  <td>{(u.equipos ?? []).map((id) => grupos.find((g) => g.id === id)).filter(Boolean).map((g) => <span key={g!.id} className="usr-eq" style={{ borderColor: g!.color, color: g!.color }}>{g!.nombre}</span>)}
                    {!(u.equipos ?? []).length && <span className="meta">—</span>}</td>
                  <td>{u.estado === "activo" ? <span className="pill good">Activo</span> : <span className="pill">Invitado, sin entrar</span>}
                    {u.ultimo_acceso && <div className="meta">Entró {new Date(u.ultimo_acceso).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}</div>}</td>
                  <td><button type="button" className="ge-mas">Editar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </>}

      {pest === "puestos" && <Puestos puestos={puestos} usados={(lista ?? []).map((u) => u.puesto ?? "")} alCambiar={(ps) => { setPuestos(ps); leer(); }} />}
      {pest === "equipos" && <Equipos grupos={grupos} lista={lista ?? []} alCambiar={setGrupos} />}
      {pest === "closers" && <AjustesCloser eid={sesion.empresaId} />}

      {ed && (
        <div className="usr-fondo" onClick={() => setEd(null)}>
          <div className="usr-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Usuario">
            <h3>{ed.nuevo ? "Añadir usuario" : ed.email}</h3>
            {ed.nuevo && <label className="ge-campo">Email<input type="email" value={ed.email} autoFocus onChange={(e) => setEd({ ...ed, email: e.target.value })} placeholder="nombre@fitmanpower.com" /></label>}
            <label className="ge-campo">Nombre<input type="text" value={ed.nombre} onChange={(e) => setEd({ ...ed, nombre: e.target.value })} placeholder="Nombre y apellido" />
              {PUESTOS_COACH.includes(ed.puesto) && <small>Con este nombre se le asignan clientas en el Planificador.</small>}</label>
            <div className="ge-campo">Puesto
              <div className="usr-puestos">{puestos.map((p) => <button key={p.k} type="button" className={ed.puesto === p.k ? "on" : ""} onClick={() => setEd({ ...ed, puesto: p.k })}>{p.t}</button>)}</div>
              {puestoEd && <small>{NIVELES.find((n) => n.k === puestoEd.nivel)?.t} · ve {apartadosDe(puestoEd.nivel, puestoEd.k, null, puestos).map((a) => APARTADOS.find((x) => x.k === a)?.t).filter(Boolean).join(", ")}.
                {" "}Para cambiar lo que ve, edita el puesto en la pestaña Puestos (cambia para todos los que lo tienen).</small>}
            </div>
            <div className="ge-campo">Equipos
              {grupos.length ? <div className="usr-checks">{grupos.map((g) => (
                <label key={g.id}><input type="checkbox" checked={ed.equipos.includes(g.id)}
                  onChange={(e) => setEd({ ...ed, equipos: e.target.checked ? [...ed.equipos, g.id] : ed.equipos.filter((x) => x !== g.id) })} /> <span className="usr-punto" style={{ background: g.color }} /> {g.nombre}</label>
              ))}</div> : <small>Aún no hay equipos: créalos en la pestaña Equipos.</small>}
            </div>
            <div className="usr-acc">
              {!ed.nuevo && <button type="button" className="btn" onClick={() => { const u = lista?.find((x) => x.email === ed.email); if (u) quitar(u); }}>Quitar acceso</button>}
              {!ed.nuevo && <button type="button" className="btn" disabled={yendo} onClick={async () => { setYendo(true); await invitar(ed.email); setYendo(false); }}>Reenviar invitación</button>}
              <span />
              <button type="button" className="btn" onClick={() => setEd(null)}>Cancelar</button>
              <button type="button" className="btn primary" disabled={yendo || !ed.email.includes("@") || !puestoEd || faltaNombre} onClick={guardar}>{yendo ? "Guardando…" : "Guardar"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Puestos de la empresa: nombre, permiso y apartados. Todos los del mismo puesto ven lo mismo. */
function Puestos({ puestos, usados, alCambiar }: { puestos: Puesto[]; usados: string[]; alCambiar: (p: Puesto[]) => void }) {
  const { sesion, aviso } = useMarketing();
  const [ed, setEd] = useState<Puesto | null>(null);
  const [yendo, setYendo] = useState(false);
  const guardar = async () => {
    if (!ed) return;
    setYendo(true);
    try {
      const k = ed.k || slugPuesto(ed.t, puestos.map((p) => p.k));
      const x = await guardarPuesto(sesion.empresaId, { ...ed, k, orden: ed.orden ?? puestos.length });
      alCambiar(ed.id ? puestos.map((p) => (p.id === x.id ? x : p)) : [...puestos, x]);
      setEd(null); aviso("Puesto guardado");
    } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
    setYendo(false);
  };
  const quitar = async (p: Puesto) => {
    if (!p.id || !window.confirm(`¿Borrar el puesto «${p.t}»?`)) return;
    try { await borrarPuesto(p.id); alCambiar(puestos.filter((x) => x.id !== p.id)); setEd(null); } catch (e) { aviso((e as Error).message); }
  };
  const sinGuardar = puestos.some((p) => !p.id);
  return (
    <div className="usr-sec">
      <p className="meta">Crea los puestos que necesites. Todas las personas de un puesto tienen el mismo permiso y ven los mismos apartados: si cambias el puesto, cambia para todas.</p>
      {sinGuardar && <p className="meta">Estos son los puestos de partida. Se guardan en cuanto edites uno.</p>}
      <table className="usr-t">
        <thead><tr><th>Puesto</th><th>Permiso</th><th>Ve</th><th>Personas</th><th /></tr></thead>
        <tbody>
          {puestos.map((p) => (
            <tr key={p.k} onClick={() => setEd({ ...p })}>
              <td><b>{p.t}</b></td>
              <td>{NIVELES.find((n) => n.k === p.nivel)?.t}</td>
              <td className="usr-aps">{apartadosDe(p.nivel, p.k, null, puestos).map((a) => APARTADOS.find((x) => x.k === a)?.t).filter(Boolean).join(" · ")}</td>
              <td>{usados.filter((u) => u === p.k).length}</td>
              <td><button type="button" className="ge-mas">Editar</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="crm-mas" onClick={() => setEd({ k: "", t: "", nivel: "lector", apartados: ["mi_agenda"] })}>+ Crear puesto</button>

      {ed && (
        <div className="usr-fondo" onClick={() => setEd(null)}>
          <div className="usr-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Puesto">
            <h3>{ed.id || ed.k ? ed.t || "Puesto" : "Nuevo puesto"}</h3>
            <label className="ge-campo">Nombre<input value={ed.t} autoFocus onChange={(e) => setEd({ ...ed, t: e.target.value })} placeholder="Por ejemplo: Coach senior" /></label>
            <div className="ge-campo">Permiso
              <div className="ge-radios">{NIVELES.map((n) => (
                <label key={n.k}><input type="radio" disabled={ed.k === "admin"} checked={ed.nivel === n.k} onChange={() => setEd({ ...ed, nivel: n.k })} /> {n.t} <span className="meta">· {n.d}</span></label>
              ))}</div>
            </div>
            <div className="ge-campo">Qué apartados ve
              <div className="usr-checks">{APARTADOS.map((a) => (
                <label key={a.k}><input type="checkbox" checked={ed.nivel === "admin" || ed.apartados.includes(a.k)} disabled={ed.nivel === "admin"}
                  onChange={(e) => setEd({ ...ed, apartados: e.target.checked ? [...ed.apartados, a.k] : ed.apartados.filter((x) => x !== a.k) })} /> {a.t}</label>
              ))}</div>
            </div>
            <div className="usr-acc">
              {ed.id && ed.k !== "admin" && <button type="button" className="btn" onClick={() => quitar(ed)}>Borrar puesto</button>}
              <span />
              <button type="button" className="btn" onClick={() => setEd(null)}>Cancelar</button>
              <button type="button" className="btn primary" disabled={yendo || !ed.t.trim()} onClick={guardar}>{yendo ? "Guardando…" : "Guardar"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Equipos: nombre, color y quién está (una persona puede estar en varios). */
function Equipos({ grupos, lista, alCambiar }: { grupos: GrupoEquipo[]; lista: Usuario[]; alCambiar: (g: GrupoEquipo[]) => void }) {
  const { sesion, aviso } = useMarketing();
  const guardar = async (g: GrupoEquipo) => {
    try { const x = await guardarGrupo({ id: g.id, empresa_id: g.empresa_id, nombre: g.nombre, color: g.color, emails: g.emails, orden: g.orden }); alCambiar(grupos.map((y) => (y.id === x.id ? x : y))); }
    catch (e) { aviso((e as Error).message); }
  };
  const cambiar = (id: string, c: Partial<GrupoEquipo>) => alCambiar(grupos.map((y) => (y.id === id ? { ...y, ...c } : y)));
  return (
    <div className="usr-sec">
      <p className="meta">Equipos de personas (una persona puede estar en varios). Las reuniones de equipo grabadas dicen de qué equipo son y solo las ven sus miembros, quienes estuvieron y los administradores.</p>
      {grupos.map((g) => (
        <div key={g.id} className="usr-equipo">
          <div className="usr-equipo-cab">
            <input type="color" value={g.color} onChange={(e) => cambiar(g.id, { color: e.target.value })} onBlur={() => guardar(g)} aria-label="Color" />
            <input value={g.nombre} onChange={(e) => cambiar(g.id, { nombre: e.target.value })} onBlur={() => guardar(g)} aria-label="Nombre del equipo" />
            <button type="button" className="btn" onClick={async () => {
              if (!window.confirm(`¿Borrar el equipo «${g.nombre}»? Sus reuniones grabadas quedarán sin equipo.`)) return;
              try { await borrarGrupo(g.id); alCambiar(grupos.filter((y) => y.id !== g.id)); } catch (e) { aviso((e as Error).message); }
            }}>Borrar</button>
          </div>
          <div className="usr-checks usr-checks-fila">{lista.map((u) => (
            <label key={u.email}><input type="checkbox" checked={(g.emails ?? []).includes(u.email)} onChange={(e) => {
              const x = { ...g, emails: e.target.checked ? [...(g.emails ?? []), u.email] : (g.emails ?? []).filter((m) => m !== u.email) };
              cambiar(g.id, x); void guardar(x);
            }} /> {u.email}</label>
          ))}</div>
        </div>
      ))}
      <button type="button" className="crm-mas" onClick={async () => {
        try { alCambiar([...grupos, await guardarGrupo({ empresa_id: sesion.empresaId, nombre: "Nuevo equipo", color: "#8a8a8a", emails: [], orden: grupos.length + 1 })]); }
        catch (e) { aviso((e as Error).message); }
      }}>+ Crear equipo</button>
    </div>
  );
}
