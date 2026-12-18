"use client";
// Conversaciones › 📅: enlace de reserva personal para este lead. Se elige el calendario (o uno de sus enlaces; el
// momento del embudo es el que tenga puesto); se crea un código y la dirección se pone en la caja de texto para mandarla. Al abrirlo, la página
// rellena y no vuelve a pedir los datos que ya tenemos, deja nota en su conversación y la reserva queda unida a su ficha.
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Enlace } from "@/ventas/logica";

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

  const abrir = () => { if (!abierto) { setFijos(leerFijos(empresa)); setBuscar(""); setError(""); } setAbierto(!abierto); };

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
      <button type="button" className="crm-enl-t" disabled={!!creando} onClick={() => void crear(o)} title="Poner su enlace personal en el mensaje">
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
        <div className="crm-enl-pop">
          <b>Enlace de reserva para este lead</b>
          {!ops ? <small>Cargando…</small> : !ops.length ? <small>No hay calendarios activos.</small> : <>
            {ops.length > 6 && <input type="search" value={buscar} placeholder="Buscar calendario" onChange={(e) => setBuscar(e.target.value)} autoFocus />}
            <div className="crm-enl-lista">
              {arriba.length > 0 && <><small className="crm-enl-g">Fijados</small>{arriba.map(fila)}</>}
              {resto.length > 0 && <>{arriba.length > 0 && <small className="crm-enl-g">Todos</small>}{resto.map(fila)}</>}
              {!visibles.length && <small>Nada con ese nombre.</small>}
            </div>
            <small>Pulsa ★ para fijar los que más uses. Se rellena con lo que ya sabemos y verás en su conversación cuándo lo abre.</small>
          </>}
          {error && <small className="err">{error}</small>}
        </div>
      )}
    </div>
  );
}
