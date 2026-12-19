"use client";
// Conversaciones › 📅: enlace de reserva personal para este lead. Se elige el calendario (o uno de sus enlaces; el
// momento del embudo es el que tenga puesto); se crea un código y la dirección se pone en la caja de texto para mandarla. Al abrirlo, la página
// rellena y no vuelve a pedir los datos que ya tenemos, deja nota en su conversación y la reserva queda unida a su ficha.
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Enlace } from "@/ventas/logica";
import { crearLlamada, FN_AGENDA } from "@/ventas/datos";

type Opcion = { slug: string; t: string; momento?: string | null };
const codigo = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");

/** Antes de enviar un mensaje desde el chat: cada enlace de reserva (/r/<calendario>) que no sea ya personal se cambia
 *  por el enlace personal de este lead (mismo calendario y parámetros, + ?l=<código>), para saber cuándo lo abre y que
 *  no tenga que volver a escribir sus datos. Si algo falla, el mensaje sale tal cual. */
export async function personalizarEnlaces(texto: string, d: { empresa: string; personaId: string; canal: "IG" | "WA" | null }): Promise<string> {
  const hosts = new Set([window.location.host, "agenda.fitmanpower.com"]);
  const re = /https?:\/\/([^\s/]+)\/r\/([a-z0-9-]+)(\?[^\s]*)?/gi;
  const encontrados = [...texto.matchAll(re)].filter((m) => hosts.has(m[1].toLowerCase()) && !new URLSearchParams(m[3] ?? "").has("l"));
  if (!encontrados.length) return texto;
  let momentos: Record<string, string> = {};
  try {
    const { data } = await supabase().from("mkt_agendas").select("enlaces").eq("empresa_id", d.empresa);
    for (const a of data ?? []) for (const e of (a.enlaces ?? []) as Enlace[]) if (e.momento) momentos = { ...momentos, [e.slug]: e.momento };
  } catch { /* sin momento */ }
  const { data: u } = await supabase().auth.getUser();
  let out = texto;
  for (const m of encontrados) {
    try {
      const q = new URLSearchParams(m[3] ?? "");
      const c = codigo();
      const slug = m[2].toLowerCase();
      const { error } = await supabase().from("mkt_enlaces_lead").insert({ codigo: c, empresa_id: d.empresa, persona_id: d.personaId, slug,
        momento: q.get("momento") || momentos[slug] || null, canal: d.canal, creado_por: u.user?.id });
      if (error) continue;
      q.set("l", c);
      out = out.replace(m[0], `https://${m[1]}/r/${slug}?${q.toString()}`);
    } catch { /* este se queda como estaba */ }
  }
  return out;
}

const claveFijos = (empresa: string) => `fmp-enlaces-fijos-${empresa}`;
const leerFijos = (empresa: string): string[] => { try { return JSON.parse(localStorage.getItem(claveFijos(empresa)) || "[]"); } catch { return []; } };

const IcoCal = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" />
  </svg>
);

/** 📅 en la barra del chat: lista de calendarios (y sus enlaces) con los fijados arriba; un clic pone el enlace
 *  personal del lead en el mensaje. El momento del embudo sale del propio enlace elegido. */
export function BotonEnlaceReserva({ empresa, personaId, canal, alCrear, disabled }: { empresa: string; personaId: string; canal: "IG" | "WA" | null; alCrear: (url: string) => void; disabled?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [ops, setOps] = useState<Opcion[] | null>(null);
  const [fijos, setFijos] = useState<string[]>([]);
  const [buscar, setBuscar] = useState("");
  const [error, setError] = useState("");
  const [creando, setCreando] = useState("");
  const [modo, setModo] = useState<"enlace" | "agendar">("enlace");
  const [cal, setCal] = useState<Opcion | null>(null);
  const [cita, setCita] = useState<CitaLead | null | undefined>(undefined);
  const [cambiando, setCambiando] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto]);

  useEffect(() => {
    if (!abierto || ops) return;
    supabase().from("mkt_agendas").select("nombre,slug,activo,enlaces").eq("empresa_id", empresa).eq("activo", true).order("nombre").then(({ data }) => {
      const l: Opcion[] = [];
      for (const a of data ?? []) {
        l.push({ slug: a.slug, t: a.nombre });
        for (const e of (a.enlaces ?? []) as Enlace[]) if (e.activo !== false) l.push({ slug: e.slug, t: `${a.nombre} › ${e.nombre}`, momento: e.momento });
      }
      setOps(l);
    });
  }, [abierto, ops, empresa]);

  const abrir = () => {
    if (!abierto) {
      setFijos(leerFijos(empresa)); setBuscar(""); setError(""); setCal(null); setCambiando(false); setCita(undefined);
      // ¿Ya tiene llamada? Entonces se puede cambiar la fecha o mandarle su enlace para cambiarla, sin volver al formulario.
      supabase().from("mkt_citas").select("id,token,inicio,estado,agenda_id,mkt_agendas(nombre),mkt_equipo(nombre)").eq("persona_id", personaId)
        .in("estado", ["agendada", "pendiente_setteo", "confirmada", "contactada", "pendiente_reagenda"]).order("inicio", { ascending: true })
        .then(({ data }) => {
          const l = (data ?? []) as unknown as CitaLead[];
          setCita(l.find((c) => c.estado === "pendiente_reagenda" || Date.parse(c.inicio) > Date.now()) ?? null);
        }, () => setCita(null));
    }
    setAbierto(!abierto);
  };

  const fijar = (slug: string) => {
    const n = fijos.includes(slug) ? fijos.filter((x) => x !== slug) : [...fijos, slug];
    setFijos(n);
    try { localStorage.setItem(claveFijos(empresa), JSON.stringify(n)); } catch { /* sin guardar */ }
  };

  const crear = async (o: Opcion) => {
    setCreando(o.slug); setError("");
    const c = codigo();
    const { data: u } = await supabase().auth.getUser();
    const { error: e } = await supabase().from("mkt_enlaces_lead").insert({ codigo: c, empresa_id: empresa, persona_id: personaId, slug: o.slug, momento: o.momento || null, canal, creado_por: u.user?.id });
    setCreando("");
    if (e) { setError("No se pudo crear: " + e.message); return; }
    alCrear(`${window.location.origin}/r/${o.slug}?l=${c}`);
    setAbierto(false);
  };

  const q = buscar.trim().toLowerCase();
  const visibles = (ops ?? []).filter((o) => !q || o.t.toLowerCase().includes(q));
  const arriba = visibles.filter((o) => fijos.includes(o.slug)).sort((a, b) => fijos.indexOf(a.slug) - fijos.indexOf(b.slug));
  const resto = visibles.filter((o) => !fijos.includes(o.slug));
  const fila = (o: Opcion) => (
    <div key={o.slug} className="crm-enl-op">
      <button type="button" className="crm-enl-t" disabled={!!creando} onClick={() => (modo === "agendar" ? setCal(o) : void crear(o))} title={modo === "agendar" ? "Elegir día y hora" : "Poner su enlace personal en el mensaje"}>
        {creando === o.slug ? "Creando…" : o.t}{o.momento && <small>{o.momento}</small>}
      </button>
      <button type="button" className={"crm-enl-pin" + (fijos.includes(o.slug) ? " on" : "")} onClick={() => fijar(o.slug)}
        title={fijos.includes(o.slug) ? "Quitar de fijados" : "Fijar arriba"} aria-label="Fijar">★</button>
    </div>
  );

  return (
    <div className="crm-enl" ref={caja}>
      <button type="button" className="wa-icono crm-enl-btn" disabled={disabled} onClick={abrir} title="Enlace de reserva personal para este lead" aria-label="Enlace de reserva"><IcoCal /></button>
      {abierto && (
        <div className={"crm-enl-pop" + (modo === "agendar" && cal ? " ancho" : "")}>
          <div className="crm-enl-modos">
            <button type="button" className={modo === "enlace" ? "on" : ""} onClick={() => { setModo("enlace"); setCal(null); }}>Enviar enlace</button>
            <button type="button" className={modo === "agendar" ? "on" : ""} onClick={() => setModo("agendar")}>Agendar yo</button>
          </div>
          {cita && !cambiando && <div className="crm-ag-cita">
            <b>📅 Ya tiene llamada{cita.estado === "pendiente_reagenda" ? " (pendiente de nueva hora)" : ""}</b>
            <small>{cita.estado === "pendiente_reagenda" ? "Tenía" : ""} {fechaCita(cita.inicio)}{cita.mkt_equipo?.nombre ? ` con ${cita.mkt_equipo.nombre.split(" ")[0]}` : ""}{cita.mkt_agendas?.nombre ? ` · ${cita.mkt_agendas.nombre}` : ""}</small>
            <div className="crm-ag-cita-b">
              <button type="button" className="btn mini primario" onClick={() => setCambiando(true)}>Cambiar fecha</button>
              <button type="button" className="btn mini" onClick={() => { alCrear(`${window.location.origin}/c/${cita.token}?a=cambiar`); setAbierto(false); }} title="Pone en el mensaje su enlace para elegir otra hora (sin formulario)">Enviarle enlace para cambiarla</button>
            </div>
          </div>}
          {cita && cambiando ? <ReagendarYo cita={cita} volver={() => setCambiando(false)} hecho={() => setAbierto(false)} />
            : modo === "agendar" && cal ? <AgendarYo empresa={empresa} personaId={personaId} cal={cal} volver={() => setCal(null)} hecho={() => setAbierto(false)} />
            : !ops ? <small>Cargando…</small> : !ops.length ? <small>No hay calendarios activos.</small> : <>
            {ops.length > 6 && <input type="search" value={buscar} placeholder="Buscar calendario" onChange={(e) => setBuscar(e.target.value)} autoFocus />}
            <div className="crm-enl-lista">
              {arriba.length > 0 && <><small className="crm-enl-g">Fijados</small>{arriba.map(fila)}</>}
              {resto.length > 0 && <>{arriba.length > 0 && <small className="crm-enl-g">Todos</small>}{resto.map(fila)}</>}
              {!visibles.length && <small>Nada con ese nombre.</small>}
            </div>
            <small>{modo === "agendar" ? "Elige el calendario y luego el día y la hora: la llamada se crea ya, sin formulario." : "Pulsa ★ para fijar los que más uses. Se rellena con lo que ya sabemos y verás en su conversación cuándo lo abre."}</small>
          </>}
          {error && <small className="err">{error}</small>}
        </div>
      )}
    </div>
  );
}

type Hueco = { inicio: string };
const diaDe = (iso: string) => new Date(iso).toLocaleDateString("sv-SE");
const horaDe = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const diaTxt = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });

/** 📅 › Agendar yo: el setter elige día y hora libres del calendario y crea la llamada para este lead, sin formulario.
 *  Nombre, teléfono y email salen de su ficha; el closer lo pone el reparto del calendario. */
function AgendarYo({ empresa, personaId, cal, volver, hecho }: { empresa: string; personaId: string; cal: Opcion; volver: () => void; hecho: () => void }) {
  const [huecos, setHuecos] = useState<Hueco[] | null>(null);
  const [sinCoach, setSinCoach] = useState(false);
  const [dia, setDia] = useState("");
  const [hora, setHora] = useState("");
  const [ct, setCt] = useState({ nombre: "", telefono: "", email: "" });
  const [avisar, setAvisar] = useState(true);
  const [nota, setNota] = useState("");
  const [estado, setEstado] = useState<{ t: "" | "enviando" | "ok" | "error"; msg?: string }>({ t: "" });

  useEffect(() => {
    let vivo = true;
    // Primero su ficha: en un calendario de clientes con «solo su coach», sus datos dicen de quién son los huecos.
    Promise.resolve(supabase().from("mkt_personas").select("nombre,telefono,email").eq("id", personaId).maybeSingle()).then(({ data }) => {
      if (vivo && data) setCt({ nombre: data.nombre ?? "", telefono: data.telefono ?? "", email: data.email ?? "" });
      return fetch(`${FN_AGENDA}?accion=huecos`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: cal.slug, email: data?.email ?? null, telefono: data?.telefono ?? null }) });
    }).then((r) => r.json()).then((j) => { if (vivo) { setHuecos(Array.isArray(j.huecos) ? j.huecos : []); setSinCoach(!!j.sin_coach); } }).catch(() => { if (vivo) setHuecos([]); });
    return () => { vivo = false; };
  }, [cal.slug, personaId]);

  const dias = [...new Set((huecos ?? []).map((h) => diaDe(h.inicio)))];
  const diaSel = dia && dias.includes(dia) ? dia : dias[0] ?? "";
  const horas = (huecos ?? []).filter((h) => diaDe(h.inicio) === diaSel);

  const agendar = async () => {
    if (!hora) return;
    if (ct.telefono.replace(/\D/g, "").length < 8) { setEstado({ t: "error", msg: "Falta su teléfono" }); return; }
    setEstado({ t: "enviando" });
    try {
      const r = await crearLlamada(empresa, { slug: cal.slug, inicio: hora, duracion_min: 0, persona_id: personaId, nombre: ct.nombre.trim(), telefono: ct.telefono.trim(), email: ct.email.trim(), nota: nota.trim(), avisar });
      setEstado({ t: "ok", msg: `Agendada: ${diaTxt(diaDe(hora))} a las ${horaDe(hora)}${r.closer ? ` con ${r.closer.split(" ")[0]}` : ""}.` });
    } catch (e) { setEstado({ t: "error", msg: (e as Error).message }); }
  };

  if (estado.t === "ok") return <div className="crm-ag-ok"><b>✓ {estado.msg}</b><small>Queda como «Confirmada por setter» y con nota en su conversación.</small><button type="button" className="btn mini primario" onClick={hecho}>Cerrar</button></div>;
  return (
    <div className="crm-ag">
      <button type="button" className="crm-ag-volver" onClick={volver}>‹ {cal.t}</button>
      {!huecos ? <small>Buscando horas libres…</small> : !huecos.length ? <small>{sinCoach ? "No encontramos el coach de este cliente: ponle uno en su ficha de Clientes." : "No quedan horas libres en este calendario."}</small> : <>
        <div className="crm-ag-dias">{dias.slice(0, 14).map((d) => <button type="button" key={d} className={d === diaSel ? "on" : ""} onClick={() => { setDia(d); setHora(""); }}>{diaTxt(d)}</button>)}</div>
        <div className="crm-ag-horas">{horas.map((h) => <button type="button" key={h.inicio} className={h.inicio === hora ? "on" : ""} onClick={() => setHora(h.inicio)}>{horaDe(h.inicio)}</button>)}</div>
      </>}
      {hora && <>
        <label>Nombre<input value={ct.nombre} onChange={(e) => setCt({ ...ct, nombre: e.target.value })} /></label>
        <label>Teléfono<input value={ct.telefono} onChange={(e) => setCt({ ...ct, telefono: e.target.value })} placeholder="+34…" /></label>
        <label>Email<input type="email" value={ct.email} onChange={(e) => setCt({ ...ct, email: e.target.value })} /></label>
        <label>Nota para el closer (opcional)<input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Lo que habéis hablado" /></label>
        <label className="crm-ag-chk"><input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} /> Mandarle la confirmación y los recordatorios del calendario</label>
        <button type="button" className="btn mini primario" disabled={estado.t === "enviando"} onClick={() => void agendar()}>{estado.t === "enviando" ? "Agendando…" : `Agendar ${diaTxt(diaDe(hora))} · ${horaDe(hora)}`}</button>
      </>}
      {estado.t === "error" && <small className="err">{estado.msg}</small>}
    </div>
  );
}

type CitaLead = { id: string; token: string; inicio: string; estado: string; agenda_id: string | null; mkt_agendas?: { nombre: string } | null; mkt_equipo?: { nombre: string } | null };
const fechaCita = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** 📅 › Cambiar fecha: el setter mueve la llamada que ya tiene el lead a otra hora libre (sin formulario). Usa el mismo
 *  camino que el enlace del lead (/c/<token>), pero con la sesión: queda como cambio del equipo, con nota en su conversación. */
function ReagendarYo({ cita, volver, hecho }: { cita: CitaLead; volver: () => void; hecho: () => void }) {
  const [huecos, setHuecos] = useState<Hueco[] | null>(null);
  const [dia, setDia] = useState("");
  const [hora, setHora] = useState("");
  const [motivo, setMotivo] = useState("Cambio pedido por chat");
  const [estado, setEstado] = useState<{ t: "" | "enviando" | "ok" | "error"; msg?: string }>({ t: "" });
  useEffect(() => {
    let vivo = true;
    fetch(`${FN_AGENDA}?accion=cita_huecos`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: cita.token }) })
      .then((r) => r.json()).then((j) => { if (vivo) setHuecos(Array.isArray(j.huecos) ? j.huecos : []); }).catch(() => { if (vivo) setHuecos([]); });
    return () => { vivo = false; };
  }, [cita.token]);
  const dias = [...new Set((huecos ?? []).map((h) => diaDe(h.inicio)))];
  const diaSel = dia && dias.includes(dia) ? dia : dias[0] ?? "";
  const horas = (huecos ?? []).filter((h) => diaDe(h.inicio) === diaSel);
  const cambiar = async () => {
    if (!hora) return;
    setEstado({ t: "enviando" });
    try {
      const { data: s } = await supabase().auth.getSession();
      const r = await fetch(`${FN_AGENDA}?accion=reagendar`, { method: "POST", headers: { "content-type": "application/json", ...(s.session ? { authorization: `Bearer ${s.session.access_token}` } : {}) },
        body: JSON.stringify({ token: cita.token, inicio: hora, motivo }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j.error ?? `Error ${r.status}`);
      setEstado({ t: "ok", msg: `Cambiada al ${diaTxt(diaDe(hora))} a las ${horaDe(hora)}${j.closer ? ` con ${j.closer}` : ""}.` });
    } catch (e) { setEstado({ t: "error", msg: (e as Error).message }); }
  };
  if (estado.t === "ok") return <div className="crm-ag-ok"><b>✓ {estado.msg}</b><small>Se le avisa como en cualquier cambio de hora y queda nota en su conversación.</small><button type="button" className="btn mini primario" onClick={hecho}>Cerrar</button></div>;
  return (
    <div className="crm-ag">
      <button type="button" className="crm-ag-volver" onClick={volver}>‹ Cambiar la llamada del {fechaCita(cita.inicio)}</button>
      {!huecos ? <small>Buscando horas libres…</small> : !huecos.length ? <small>No quedan horas libres en su calendario.</small> : <>
        <div className="crm-ag-dias">{dias.slice(0, 14).map((d) => <button type="button" key={d} className={d === diaSel ? "on" : ""} onClick={() => { setDia(d); setHora(""); }}>{diaTxt(d)}</button>)}</div>
        <div className="crm-ag-horas">{horas.map((h) => <button type="button" key={h.inicio} className={h.inicio === hora ? "on" : ""} onClick={() => setHora(h.inicio)}>{horaDe(h.inicio)}</button>)}</div>
      </>}
      {hora && <>
        <label>Motivo<input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
        <button type="button" className="btn mini primario" disabled={estado.t === "enviando" || motivo.trim().length < 3} onClick={() => void cambiar()}>{estado.t === "enviando" ? "Cambiando…" : `Pasar al ${diaTxt(diaDe(hora))} · ${horaDe(hora)}`}</button>
      </>}
      {estado.t === "error" && <small className="err">{estado.msg}</small>}
    </div>
  );
}
