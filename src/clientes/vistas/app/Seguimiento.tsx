"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
// App de la clienta › Seguimiento: reservar llamada con su coach (calendario de tipo «clientes», crea el Meet que se graba),
// sus próximas llamadas y, de las ya hechas, el resumen y el acuerdo que sacó la IA de la grabación.

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { addD, DIA, fd, pd } from "../../base";
import { proximaLlamada } from "../../seguimiento";
import type { Kit } from "../../kit";
import { Icono } from "../../ui";

type Cita = { id: string; inicio: string; estado: string; meet_url: string | null; token: string | null };
type Grab = { id: string; inicio: string | null; titulo: string | null; estado: string; resumen: any };
type Datos = { slug: string | null; inicio: string | null; citas: Cita[]; grabs: Grab[] };

const FUERA = ["cancelada", "pendiente_reagenda", "no_asiste"];
const tel9 = (t: string) => String(t || "").replace(/\D/g, "").slice(-9);
const cuando = (iso: string) => { const d = new Date(iso); const s = d.toISOString().slice(0, 10); return `${DIA[pd(s).getDay()]} ${fd(s)} · ${d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`; };

async function leer(eid: string, c: any): Promise<Datos> {
  const sb = supabase();
  const { data: ags } = await sb.from("mkt_agendas").select("id,slug,duracion_min").eq("empresa_id", eid).eq("tipo", "clientes").eq("activo", true).order("orden");
  const ids = (ags ?? []).map((a: any) => a.id);
  let citas: Cita[] = [];
  const quien = [c.email && `email.ilike.${String(c.email).trim()}`, tel9(c.phone).length === 9 && `telefono.ilike.%${tel9(c.phone)}`].filter(Boolean).join(",");
  if (ids.length && quien) {
    const { data } = await sb.from("mkt_citas").select("id,inicio,estado,meet_url,token").eq("empresa_id", eid).in("agenda_id", ids).or(quien).order("inicio", { ascending: false }).limit(60);
    citas = (data ?? []) as Cita[];
  }
  const cids = citas.map((x) => x.id);
  const filtro = [`cliente_id.eq.${c.id}`, cids.length && `cita_id.in.(${cids.join(",")})`].filter(Boolean).join(",");
  const { data: gs } = await sb.from("mkt_grabaciones").select("id,inicio,titulo,estado,resumen,es_equipo").eq("empresa_id", eid).or(filtro).order("inicio", { ascending: false }).limit(40);
  // Llamada de inicio del programa = calendario de 60 min o más; seguimiento = el más corto.
  const lista = (ags ?? []) as any[];
  const ini = lista.find((a) => +a.duracion_min >= 60) ?? null;
  const seg = lista.find((a) => +a.duracion_min < 60) ?? (ini ? null : lista[0]) ?? null;
  return { slug: seg?.slug ?? null, inicio: ini?.slug ?? null, citas, grabs: ((gs ?? []) as any[]).filter((g) => !g.es_equipo) };
}

export function SeguimientoApp({ c }: { k: Kit; c: any }) {
  const { sesion } = useMarketing();
  const [d, setD] = useState<Datos | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let vivo = true;
    leer(sesion.empresaId, c).then((x) => vivo && setD(x), () => vivo && setErr(true));
    return () => { vivo = false; };
  }, [sesion.empresaId, c]);

  if (err) return <p className="muted">No se pudieron cargar tus llamadas.</p>;
  if (!d) return <p className="muted">Cargando…</p>;
  const ahora = new Date().toISOString();
  const prox = proximaLlamada(c);
  const proximas = d.citas.filter((x) => x.inicio >= ahora && !FUERA.includes(x.estado)).reverse();
  const q = new URLSearchParams({ nombre: c.name || "", ...(c.email ? { email: c.email } : {}), ...(c.phone ? { telefono: c.phone } : {}) });
  return (
    <>
      {d.inicio && !d.citas.length && !d.grabs.length && <div className="card f">
        <b>Llamada de inicio del programa</b>
        <span className="muted" style={{ fontSize: 13 }}>Una hora con tu entrenador para arrancar tu programa.</span>
        <a className="p btn-link" href={`/r/${d.inicio}?${q}`} target="_blank" rel="noopener noreferrer"><Icono k="cal" />Reservar llamada de inicio</a>
      </div>}
      <div className="card f">
        <b>Llamadas de seguimiento</b>
        {prox ? <span style={{ fontSize: 14 }}>Tu próxima llamada toca en la <b>semana {prox.semana}</b>, del {fd(prox.lunes)} al {fd(addD(prox.lunes, 6))}.</span>
          : <span className="muted" style={{ fontSize: 13 }}>Tu entrenador te dirá cada cuántas semanas hacéis la llamada.</span>}
        <span className="muted" style={{ fontSize: 13 }}>Después de cada llamada verás aquí el resumen y lo que acordasteis.</span>
        {d.slug ? <a className="p btn-link" href={`/r/${d.slug}?${q}${prox ? `&semana=${prox.lunes}` : ""}`} target="_blank" rel="noopener noreferrer"><Icono k="cal" />Reservar llamada de seguimiento</a>
          : <span className="muted" style={{ fontSize: 13 }}>Tu entrenador aún no tiene abierta la agenda de seguimiento.</span>}
      </div>

      <b>Próximas llamadas</b>
      {proximas.length ? proximas.map((x) => (
        <div key={x.id} className="ses">
          <b>{cuando(x.inicio)}</b>
          <div className="row" style={{ gap: 6 }}>
            {x.meet_url && <a className="s btn-link" href={x.meet_url} target="_blank" rel="noopener noreferrer"><Icono k="video" />Entrar a la llamada</a>}
            {x.token && <a className="s g btn-link" href={`/c/${x.token}?a=cambiar`} target="_blank" rel="noopener noreferrer">Cambiar hora</a>}
          </div>
        </div>
      )) : <p className="muted" style={{ margin: 0 }}>No tienes ninguna llamada reservada.</p>}

      <b>Llamadas hechas</b>
      {d.grabs.length ? d.grabs.map((g) => {
        const r = g.resumen || {};
        const acuerdos: string[] = [r.resultado, ...(Array.isArray(r.siguientes) ? r.siguientes : [])].filter(Boolean);
        return (
          <div key={g.id} className="card f seg-llamada">
            <b>{g.inicio ? cuando(g.inicio) : g.titulo || "Llamada"}</b>
            {r.resumen || acuerdos.length ? <>
              {acuerdos.length > 0 && <div><span className="seg-et">Acuerdo</span><ul>{acuerdos.map((a, i) => <li key={i}>{a}</li>)}</ul></div>}
              {r.resumen && <details><summary>Lo que hablasteis</summary><p>{r.resumen}</p></details>}
            </> : <span className="muted" style={{ fontSize: 13 }}>Estamos preparando el resumen de esta llamada.</span>}
          </div>
        );
      }) : <p className="muted" style={{ margin: 0 }}>Aún no hay llamadas hechas.</p>}
    </>
  );
}
