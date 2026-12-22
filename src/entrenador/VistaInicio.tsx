"use client";
// Inicio del entrenador: tareas del día según el marco semanal (se marcan al hacerlas) y avisos con datos reales de sus clientas.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { addD, daysBetween, fd, mon, today } from "@/clientes/base";
import { faltaProgramar, sinCompletar } from "@/clientes/avisos";
import { IconoWhatsapp } from "@/crm/IconoWhatsapp";
import { proximaLlamada } from "@/clientes/seguimiento";
import { leerHechas, leerInicio, marcar, type Clienta, type Datos, type Llamada } from "./datos";
import { AREAS, diaSemana, laborables, NOMBRE_DIA, progreso, tareasDe, type Area } from "./semana";

const ficha = (id: string, p = "") => `/clientes/ficha/${id}${p ? "/" + p : ""}`;
const hora = (s: string) => new Date(s).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const diaDe = (s: string) => new Date(s).toLocaleDateString("sv-SE");
const may = (s: string) => s[0].toUpperCase() + s.slice(1);
const n = (x: number, uno: string, varios: string) => `${x} ${x === 1 ? uno : varios}`;
const tel9 = (s: string | null) => (s ?? "").replace(/\D/g, "").slice(-9);
const esSuya = (l: Llamada, c: Clienta) =>
  (!!c.email && l.email?.toLowerCase() === c.email.toLowerCase()) || (tel9(c.telefono).length === 9 && tel9(l.telefono) === tel9(c.telefono));

/** La fecha de hoy, que cambia sola si la página se queda abierta de un día para otro. */
function useHoy() {
  const [hoy, setHoy] = useState(today);
  useEffect(() => {
    const ver = () => setHoy(today());
    const i = setInterval(ver, 60000);
    window.addEventListener("focus", ver);
    return () => { clearInterval(i); window.removeEventListener("focus", ver); };
  }, []);
  return hoy;
}

export function VistaInicio() {
  const { sesion, admin, aviso } = useMarketing();
  const { empresaId: eid, userId: uid } = sesion;
  const hoy = useHoy();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [hechas, setHechas] = useState<Set<string> | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("");
  const dias = useMemo(() => laborables(hoy), [hoy]);
  const dia = elegido && dias.includes(elegido) ? elegido : hoy;

  useEffect(() => {
    let vivo = true;
    leerInicio(eid, hoy).then((d) => { if (vivo) { setDatos(d); setError(""); } }, (e) => vivo && setError(e.message));
    leerHechas(eid, uid, mon(hoy), addD(mon(hoy), 6)).then((h) => vivo && setHechas(h), (e) => vivo && aviso("No se pudieron leer tus tareas marcadas: " + e.message));
    return () => { vivo = false; };
  }, [eid, uid, hoy, aviso]);

  const cambiar = useCallback(async (fecha: string, k: string, si: boolean) => {
    const poner = (v: boolean) => setHechas((h) => { const x = new Set(h); if (v) x.add(`${fecha}|${k}`); else x.delete(`${fecha}|${k}`); return x; });
    poner(si);
    try { await marcar(eid, uid, fecha, k, si); } catch (e) { poner(!si); aviso("No se pudo guardar: " + (e as Error).message); }
  }, [eid, uid, aviso]);

  // Un entrenador ve lo de sus clientas; un administrador, lo de todas o lo del entrenador que elija.
  const mio = datos?.entrenadores.find((e) => e.email && e.email.toLowerCase() === datos.miEmail) ?? null;
  const quien = admin ? datos?.entrenadores.find((e) => e.id === filtro) ?? null : mio;
  const A = useMemo(() => {
    if (!datos) return null;
    const cls = quien ? datos.clientas.filter((c) => c.coach_id === quien.id) : datos.clientas;
    const correo = quien ? quien.email?.toLowerCase() : admin ? null : datos.miEmail;
    const llamadas = correo === null ? datos.llamadas : datos.llamadas.filter((l) => l.equipo_id && datos.emailEquipo[l.equipo_id] === correo);
    const sin = cls.map((c) => ({ c, xs: sinCompletar(c.tareas, hoy) })).filter((x) => x.xs.length).sort((a, b) => b.xs.length - a.xs.length);
    const falta = cls.map((c) => ({ c, ...faltaProgramar(c.tareas, hoy) })).filter((x) => x.f.length);
    // Le toca llamada esta semana o la que viene y aún no la ha reservado.
    const reservar = cls.map((c) => ({ c, p: proximaLlamada({ start: c.alta, seguimientoCada: c.seguimientoCada }) }))
      .filter((x) => x.p && x.p.lunes <= addD(mon(hoy), 7) && !datos.llamadas.some((l) => diaDe(l.inicio) >= x.p!.lunes && esSuya(l, x.c)));
    const nuevas = cls.filter((c) => c.alta && c.alta >= addD(hoy, -14) && !c.evaluada);
    return { llamadas, sin, falta, reservar, nuevas };
  }, [datos, quien, admin, hoy]);

  const tareas = tareasDe(dia), pr = progreso(dia, hechas ?? new Set());
  /** Lo que hay pendiente en cada apartado, al lado de su tarea. */
  const pendiente = (a: Area): string | null => {
    if (!A || !datos) return null;
    if (a === "llamadas") { const x = A.llamadas.filter((l) => diaDe(l.inicio) === dia).length; return x ? n(x, "llamada", "llamadas") : null; }
    if (a === "programar") return A.falta.length ? n(A.falta.length, "clienta sin programar", "clientas sin programar") : null;
    if (a === "seguimientos") return A.sin.length ? n(A.sin.length, "clienta con tareas sin hacer", "clientas con tareas sin hacer") : null;
    if (a === "onboarding") return A.nuevas.length ? n(A.nuevas.length, "clienta nueva", "clientas nuevas") : null;
    if (a === "soporte" && dia === hoy) return datos.gruposSinLeer ? n(datos.gruposSinLeer, "grupo sin leer", "grupos sin leer") : null;
    return null;
  };
  const deHoy = A?.llamadas.filter((l) => diaDe(l.inicio) === hoy) ?? [];
  const hayAvisos = !!A && !!datos && !!(deHoy.length || datos.gruposSinLeer || A.sin.length || A.falta.length || A.reservar.length || A.nuevas.length);

  return (
    <>
      <div className="ent-cab">
        <div>
          <h1>Tu día</h1>
          <p className="sub">{may(NOMBRE_DIA[diaSemana(hoy)])}, {fd(hoy)}</p>
        </div>
        {admin && !!datos?.entrenadores.length && (
          <label className="ck">Avisos de
            <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="">Todas las clientas</option>
              {datos.entrenadores.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="ent-semana" role="group" aria-label="Días de esta semana">
        {dias.map((f) => {
          const p = progreso(f, hechas ?? new Set());
          return (
            <button key={f} type="button" aria-pressed={f === dia} className={f === hoy ? "hoy" : ""} onClick={() => setElegido(f)}>
              <b>{may(NOMBRE_DIA[diaSemana(f)])}</b>
              <span>{hechas ? (p.hechas === p.total ? "✓ Hecho" : `${p.hechas} de ${p.total}`) : "…"}</span>
            </button>
          );
        })}
      </div>

      <div className="ent-cols">
        <section>
          <h2>Tareas {dia === hoy ? "de hoy" : `del ${NOMBRE_DIA[diaSemana(dia)]}`} {!!pr.total && hechas && <span className="ent-n">{pr.hechas} de {pr.total}</span>}</h2>
          {!tareas.length && <p className="empty">Hoy no tienes tareas fijas. Toca un día de la semana para verlo.</p>}
          <ul className="ent-tareas">
            {tareas.map((t) => {
              const a = AREAS[t.area], si = !!hechas?.has(`${dia}|${t.k}`), p = si ? null : pendiente(t.area);
              return (
                <li key={t.k} className={si ? "si" : ""}>
                  <label>
                    <input type="checkbox" checked={si} disabled={!hechas} onChange={(e) => cambiar(dia, t.k, e.target.checked)} />
                    <span className="ent-ico" aria-hidden>{t.area === "soporte" ? <IconoWhatsapp size={22} /> : a.ico}</span>
                    <span className="ent-t"><b>{t.t}</b>{t.d && <small>{t.d}</small>}{p && <em>{p}</em>}</span>
                  </label>
                  {a.ruta && <Link className="btn" href={a.ruta} aria-label={`${t.t}: abrir ${a.abrir}`}>{a.abrir}</Link>}
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h2>Avisos</h2>
          {error && <p className="alert">No se pudieron cargar los avisos: {error}</p>}
          {!datos && !error && <p className="meta">Cargando avisos…</p>}
          {datos && A && <>
            {!admin && !mio && <p className="alert">Tu email no está en Planificador › Equipo, así que ves los avisos de todas las clientas.</p>}
            {!hayAvisos && <p className="empty">No tienes avisos.</p>}
            <Aviso t="Llamadas de hoy" xs={deHoy.map((l) => ({ id: l.id, t: l.nombre || "Sin nombre", d: hora(l.inicio), href: l.meet_url || "/ventas/mi-agenda", fuera: !!l.meet_url, fin: l.meet_url ? "Entrar" : "Ver" }))} />
            {datos.gruposSinLeer > 0 && <Aviso t="Soporte" xs={[{ id: "s", t: n(datos.gruposSinLeer, "grupo con mensajes sin leer", "grupos con mensajes sin leer"), d: "Desde ayer, de todo el equipo", href: "/servicio/soporte", fin: "Abrir" }]} />}
            <Aviso t="Clientas nuevas sin evaluación inicial" xs={A.nuevas.map((c) => ({ id: c.id, t: c.nombre, d: `Alta: ${fd(c.alta)}`, href: ficha(c.id), fin: "Abrir" }))} />
            <Aviso t="Falta reservar la llamada de seguimiento" xs={A.reservar.map(({ c, p }) => ({ id: c.id, t: c.nombre, d: `Le toca la semana del ${fd(p!.lunes)}`, href: "/servicio/soporte", fin: "Soporte" }))} />
            <Aviso t="Sin completar hace 2 días o más" xs={A.sin.map(({ c, xs }) => ({ id: c.id, t: c.nombre, d: `${n(xs.length, "tarea", "tareas")}, la primera de hace ${daysBetween(xs[0].date, hoy)} días`, href: ficha(c.id), fin: "Ficha" }))} />
            <Aviso t="Falta programar la semana que viene" xs={A.falta.map(({ c, f, nada }) => ({ id: c.id, t: c.nombre, d: nada ? "No tiene nada programado" : "Sin " + f.join(", "), href: ficha(c.id, "planificacion"), fin: "Programar" }))} />
          </>}
        </section>
      </div>
    </>
  );
}

type FilaAviso = { id: string; t: string; d: string; href: string; fin: string; fuera?: boolean };
const MAX = 5;
/** Un grupo de avisos; si hay muchos enseña los primeros y el resto al pulsar. */
function Aviso({ t, xs }: { t: string; xs: FilaAviso[] }) {
  const [todo, setTodo] = useState(false);
  if (!xs.length) return null;
  return (
    <div className="ent-aviso">
      <h3>{t} {xs.length > 1 && <span className="ent-n">{xs.length}</span>}</h3>
      <ul>{(todo ? xs : xs.slice(0, MAX)).map((x) => (
        <li key={x.id}>
          <span className="ent-t"><b>{x.t}</b><small>{x.d}</small></span>
          {x.fuera ? <a className="btn" href={x.href} target="_blank" rel="noreferrer">{x.fin}</a> : <Link className="btn" href={x.href}>{x.fin}</Link>}
        </li>
      ))}</ul>
      {xs.length > MAX && <button type="button" className="btn ghost" aria-expanded={todo} onClick={() => setTodo(!todo)}>{todo ? "Ver menos" : `Ver las ${xs.length}`}</button>}
    </div>
  );
}
