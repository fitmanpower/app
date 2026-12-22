"use client";
// Soporte › 📅 en el chat de un grupo de clienta (solo lo ve el equipo, la clienta no ve el panel): pone en la caja de texto
// un mensaje para que agende su llamada de seguimiento, con su enlace personal al calendario de seguimiento. Al abrirlo
// ve el mes completo con solo los huecos de SU coach en la semana que le toca la llamada (?semana=<lunes>).
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { addD } from "@/clientes/base";
import { proximaLlamada, semanaDe } from "@/clientes/seguimiento";
import { today } from "@/clientes/base";

type Cl = { id: string; nombre: string; email: string | null; telefono: string | null; alta: string | null; coach_id: string | null; extra: Record<string, unknown> | null };
type Ag = { id: string; slug: string; nombre: string; duracion_min: number | null };

const codigo = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const fd = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" });
const clave = (jid: string) => `fmp-grupo-clienta-${jid}`;

/** La clienta del grupo: la que más palabras de su nombre tiene en el nombre del grupo. */
function adivinar(grupo: string, l: Cl[]): Cl | null {
  const g = new Set(norm(grupo).split(/[^a-z0-9]+/).filter((w) => w.length > 2));
  let mejor: Cl | null = null, pts = 0;
  for (const c of l) {
    const n = norm(c.nombre ?? "").split(/[^a-z0-9]+/).filter((w) => w.length > 2).filter((w) => g.has(w)).length;
    if (n > pts) { mejor = c; pts = n; }
  }
  return mejor;
}
/** Para seguimiento.ts, que lee la clienta con las claves del Planificador. */
const comoFicha = (c: Cl) => ({ start: c.alta, seguimientoCada: c.extra?.seguimientoCada });

export type DatosSeguimiento = { cls: Cl[] | null; ag: Ag | null | undefined; agIni: Ag | null; sel: Cl | null; elegir: (c: Cl) => void; prox: { semana: number; lunes: string } | null; reservada: boolean | null; nueva: boolean };
type Tipo = "inicio" | "seguimiento";
/** Clienta nueva: dada de alta hace menos de 5 semanas (o sin fecha). */
const esReciente = (c: Cl) => !c.alta || Date.now() - Date.parse(c.alta + "T00:00:00") < 35 * 864e5;
/** Citas que no cuentan como reservadas. */
const FUERA = "(cancelada,cancelado,no_show,no_asiste,pendiente_reagenda)";

/** Clientas, calendario de seguimiento y la clienta de este grupo (la elegida a mano o la que encaja con el nombre). */
export function useSeguimientoGrupo(empresa: string, grupo: { jid: string; nombre: string } | undefined): DatosSeguimiento {
  const [cls, setCls] = useState<Cl[] | null>(null);
  const [ag, setAg] = useState<Ag | null | undefined>(undefined);
  const [agIni, setAgIni] = useState<Ag | null>(null);
  const [conInicio, setConInicio] = useState<boolean | null>(null);
  const [sel, setSel] = useState<Cl | null>(null);
  const [reservada, setReservada] = useState<boolean | null>(null);
  const jid = grupo?.jid, gnombre = grupo?.nombre ?? "";
  useEffect(() => {
    if (!jid) return;
    let vivo = true;
    const sb = supabase();
    Promise.all([
      sb.from("mkt_cl_clientes").select("id,nombre,email,telefono,alta,coach_id,extra").eq("empresa_id", empresa).order("nombre"),
      sb.from("mkt_agendas").select("id,slug,nombre,duracion_min").eq("empresa_id", empresa).eq("tipo", "clientes").eq("activo", true),
    ]).then(([c, a]) => {
      if (!vivo) return;
      const l = ((c.data ?? []) as Cl[]).filter((x) => x.extra?.archivada !== true);
      setCls(l);
      // El de seguimiento es el corto (30 min); el de 1 h es el de inicio del programa.
      const ags = (a.data ?? []) as Ag[];
      setAg(ags.find((x) => (x.duracion_min ?? 30) < 60) ?? null);
      setAgIni(ags.find((x) => (x.duracion_min ?? 0) >= 60) ?? null);
      let guardada: string | null = null;
      try { guardada = localStorage.getItem(clave(jid)); } catch { /* */ }
      setSel(l.find((x) => x.id === guardada) ?? adivinar(gnombre, l));
    }, () => { if (vivo) { setCls([]); setAg(null); } });
    return () => { vivo = false; };
  }, [empresa, jid, gnombre]);

  const prox = sel ? proximaLlamada(comoFicha(sel)) : null;

  // Clienta nueva: ¿tiene ya (o tuvo) su llamada de valoración inicial?
  useEffect(() => {
    if (!sel || !agIni || !esReciente(sel)) return;
    let vivo = true;
    const sb = supabase();
    const base = () => sb.from("mkt_citas").select("id").eq("agenda_id", agIni.id).not("estado", "in", FUERA).limit(1);
    const tel9 = (sel.telefono ?? "").replace(/\D/g, "").slice(-9);
    Promise.all([sel.email ? base().ilike("email", sel.email) : Promise.resolve({ data: [] }), tel9.length === 9 ? base().ilike("telefono", `%${tel9}`) : Promise.resolve({ data: [] })])
      .then(([a, b]) => { if (vivo) setConInicio(!!(a.data?.length || b.data?.length)); }, () => { if (vivo) setConInicio(true); });
    return () => { vivo = false; };
  }, [sel, agIni]);

  // ¿Ya tiene reservada la llamada de esa semana (o después)?
  useEffect(() => {
    if (!sel || !ag || !prox) return;
    let vivo = true;
    const sb = supabase();
    const desde = new Date(prox.lunes + "T00:00:00").toISOString();
    const base = () => sb.from("mkt_citas").select("id").eq("agenda_id", ag.id).gte("inicio", desde).not("estado", "in", FUERA).limit(1);
    const tel9 = (sel.telefono ?? "").replace(/\D/g, "").slice(-9);
    Promise.all([sel.email ? base().ilike("email", sel.email) : Promise.resolve({ data: [] }), tel9.length === 9 ? base().ilike("telefono", `%${tel9}`) : Promise.resolve({ data: [] })])
      .then(([a, b]) => { if (vivo) setReservada(!!(a.data?.length || b.data?.length)); }, () => { if (vivo) setReservada(false); });
    return () => { vivo = false; };
  }, [sel, ag, prox?.lunes]); // eslint-disable-line react-hooks/exhaustive-deps

  const elegir = (c: Cl) => {
    setSel(c); setReservada(null); setConInicio(null);
    try { if (jid) localStorage.setItem(clave(jid), c.id); } catch { /* */ }
  };
  const nueva = !!sel && !!agIni && esReciente(sel) && conInicio === false;
  return { cls, ag, agIni, sel, elegir, prox, reservada, nueva };
}

const claveAviso = (jid: string, lunes: string) => `fmp-aviso-seg-${jid}-${lunes}`;

/** Texto del mensaje con su enlace personal: valoración inicial (1 h) o seguimiento en la semana que le toca. */
async function mensajeLlamada(empresa: string, sel: Cl, ag: Ag, prox: DatosSeguimiento["prox"], tipo: Tipo): Promise<string> {
  const sb = supabase();
  // Enlace personal (?l=) si está en el CRM: así no escribe sus datos y la reserva queda en su ficha.
  const tel9 = (sel.telefono ?? "").replace(/\D/g, "").slice(-9);
  let { data: p } = await sb.from("mkt_personas").select("id").eq("empresa_id", empresa).eq("cliente_id", sel.id).limit(1).maybeSingle();
  if (!p && sel.email) ({ data: p } = await sb.from("mkt_personas").select("id").eq("empresa_id", empresa).ilike("email", sel.email).limit(1).maybeSingle());
  if (!p && tel9.length === 9) ({ data: p } = await sb.from("mkt_personas").select("id").eq("empresa_id", empresa).eq("tel9", tel9).limit(1).maybeSingle());
  const q = new URLSearchParams();
  if (p) {
    const c = codigo();
    const { data: u } = await sb.auth.getUser();
    const { error: e } = await sb.from("mkt_enlaces_lead").insert({ codigo: c, empresa_id: empresa, persona_id: p.id, slug: ag.slug, canal: "WA", creado_por: u.user?.id });
    if (e) throw new Error(e.message);
    q.set("l", c);
  } else {
    q.set("nombre", sel.nombre);
    if (sel.email) q.set("email", sel.email);
    if (sel.telefono) q.set("telefono", sel.telefono);
  }
  if (prox && tipo === "seguimiento") q.set("semana", prox.lunes);
  const url = `${window.location.origin}/r/${ag.slug}?${q.toString()}`;
  const nombre = (sel.nombre ?? "").split(" ")[0];
  if (tipo === "inicio") return `¡Hola ${nombre}! 😊 Para arrancar tu programa vamos a hacer una llamada de valoración inicial de 1 hora para conocerte bien y marcar tus objetivos. Elige el hueco que mejor te venga aquí 👇\n${url}`;
  const cuando = prox ? ` Te toca la semana del ${fd(prox.lunes)} al ${fd(addD(prox.lunes, 6))}: elige el hueco que mejor te venga aquí 👇` : " Elige el hueco que mejor te venga aquí 👇";
  return `¡Hola ${nombre}! 😊 Me gustaría agendar una llamadita de seguimiento contigo para hablar de tu progreso y ponernos nuevas metas.${cuando}\n${url}`;
}

/** Aviso arriba de la caja de texto: la semana antes de su llamada (y la misma semana), si aún no la ha reservado. */
export function AvisoSeguimiento({ empresa, grupo, d, alCrear }: { empresa: string; grupo: { jid: string; nombre: string }; d: DatosSeguimiento; alCrear: (texto: string) => void }) {
  const [quitado, setQuitado] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState("");
  const { sel, ag, agIni, prox, reservada, nueva } = d;
  if (!sel) return null;
  const tipo: Tipo = nueva ? "inicio" : "seguimiento";
  const cal = nueva ? agIni : ag;
  const hoy = semanaDe(comoFicha(sel), today());
  if (!cal) return null;
  if (!nueva && (!prox || reservada !== false || hoy == null || hoy < prox.semana - 1)) return null;
  const k = nueva ? claveAviso(grupo.jid, "inicio-" + sel.id) : claveAviso(grupo.jid, prox!.lunes);
  let hecho = quitado === k;
  try { hecho = hecho || !!localStorage.getItem(k); } catch { /* */ }
  if (hecho) return null;
  const quitar = () => { try { localStorage.setItem(k, "1"); } catch { /* */ } setQuitado(k); };
  const poner = async () => {
    setCreando(true); setError("");
    try { alCrear(await mensajeLlamada(empresa, sel, cal, prox, tipo)); quitar(); } catch (e) { setError("No se pudo crear el enlace: " + (e as Error).message); }
    setCreando(false);
  };
  return (
    <div className="seg-aviso">
      {nueva ? <span>👋 <b>{sel.nombre.split(" ")[0]} es nueva</b> y aún no ha reservado su llamada de valoración inicial (1 h).</span>
        : <span>📅 <b>{hoy! < prox!.semana ? "La semana que viene" : "Esta semana"}</b> le toca a {sel.nombre.split(" ")[0]} su llamada de seguimiento (semana {prox!.semana}) y aún no la ha reservado.</span>}
      <button type="button" className="btn mini primary" disabled={creando} onClick={() => void poner()}>{creando ? "Creando…" : "Poner el mensaje con el enlace"}</button>
      <button type="button" className="btn mini" onClick={quitar} title="No volver a avisar de esta llamada">Ya está</button>
      {error && <small className="err">{error}</small>}
    </div>
  );
}

/** 📅 en la barra del chat de Soporte: elegir la clienta (si no se acierta sola) y poner el mensaje con su enlace. */
export function BotonSeguimiento({ empresa, d, alCrear, disabled }: { empresa: string; d: DatosSeguimiento; alCrear: (texto: string) => void; disabled?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [buscar, setBuscar] = useState("");
  const [cambiar, setCambiar] = useState(false);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState("");
  const caja = useRef<HTMLDivElement>(null);
  const { cls, ag, agIni, sel, prox, nueva } = d;

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto]);

  const elegir = (c: Cl) => { d.elegir(c); setCambiar(false); setBuscar(""); };
  const crear = async (tipo: Tipo) => {
    const cal = tipo === "inicio" ? agIni : ag;
    if (!sel || !cal) return;
    setCreando(true); setError("");
    try { alCrear(await mensajeLlamada(empresa, sel, cal, prox, tipo)); setAbierto(false); } catch (e) { setError("No se pudo crear el enlace: " + (e as Error).message); }
    setCreando(false);
  };

  const qb = norm(buscar.trim());
  const lista = (cls ?? []).filter((c) => !qb || norm(`${c.nombre} ${c.email ?? ""}`).includes(qb)).slice(0, 30);

  return (
    <div className="crm-enl" ref={caja}>
      <button type="button" className="wa-icono crm-enl-btn" disabled={disabled} onClick={() => { setAbierto(!abierto); setError(""); }}
        title="Mensaje para agendar su llamada de seguimiento (solo lo ve el equipo)" aria-label="Llamada de seguimiento">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
      </button>
      {abierto && (
        <div className="crm-enl-pop">
          <b>Enlace para reservar llamada</b>
          {!cls || ag === undefined ? <small>Cargando…</small> : !ag && !agIni ? (
            <small>Aún no hay calendarios de clientas: crea en Calendarios uno de tipo «Clientes» con «solo su coach» de 30 min (seguimiento) y otro de 1 h (valoración inicial).</small>
          ) : !sel || cambiar ? <>
            <input type="search" autoFocus value={buscar} placeholder="Busca la clienta de este grupo" onChange={(e) => setBuscar(e.target.value)} />
            <div className="crm-enl-lista">
              {lista.map((c) => <div key={c.id} className="crm-enl-op"><button type="button" className="crm-enl-t" onClick={() => elegir(c)}>{c.nombre}{c.email && <small>{c.email}</small>}</button></div>)}
              {!lista.length && <small>Ninguna clienta con ese nombre en el Planificador.</small>}
            </div>
          </> : <>
            <div className="crm-ag-cita">
              <b>{sel.nombre}</b>
              <small>{nueva ? "Clienta nueva: aún no tiene su valoración inicial."
                : prox ? `Próxima llamada: semana ${prox.semana}, del ${fd(prox.lunes)} al ${fd(addD(prox.lunes, 6))}`
                : "Sin frecuencia de seguimiento en su ficha: verá todos los huecos de su coach."}</small>
              <button type="button" className="btn mini" onClick={() => setCambiar(true)}>No es ella</button>
            </div>
            {agIni && <button type="button" className={"btn mini" + (nueva ? " primary" : "")} disabled={creando} onClick={() => void crear("inicio")}>Valoración inicial (1 h)</button>}
            {ag && <button type="button" className={"btn mini" + (nueva ? "" : " primary")} disabled={creando} onClick={() => void crear("seguimiento")}>Seguimiento (30 min)</button>}
            <small>{creando ? "Creando…" : "El mensaje queda en la caja para que lo revises antes de enviarlo. En el enlace verá el mes con los huecos de su coach (en el seguimiento, solo la semana que le toca)."}</small>
          </>}
          {error && <small className="err">{error}</small>}
        </div>
      )}
    </div>
  );
}
