"use client";
// Conversaciones › 📅: enlace de reserva personal para este lead. Se elige el calendario (o uno de sus enlaces) y el
// momento del embudo; se crea un código y la dirección se pone en la caja de texto para mandarla. Al abrirlo, la página
// rellena y no vuelve a pedir los datos que ya tenemos, deja nota en su conversación y la reserva queda unida a su ficha.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { MOMENTOS_EMBUDO, type Enlace } from "@/ventas/logica";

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

export function BotonEnlaceReserva({ empresa, personaId, canal, alCrear, disabled }: { empresa: string; personaId: string; canal: "IG" | "WA" | null; alCrear: (url: string) => void; disabled?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [ops, setOps] = useState<Opcion[] | null>(null);
  const [slug, setSlug] = useState("");
  const [momento, setMomento] = useState("");
  const [error, setError] = useState("");
  const [creando, setCreando] = useState(false);

  useEffect(() => {
    if (!abierto || ops) return;
    supabase().from("mkt_agendas").select("nombre,slug,activo,enlaces").eq("empresa_id", empresa).eq("activo", true).order("nombre").then(({ data }) => {
      const l: Opcion[] = [];
      for (const a of data ?? []) {
        l.push({ slug: a.slug, t: a.nombre });
        for (const e of (a.enlaces ?? []) as Enlace[]) if (e.activo !== false) l.push({ slug: e.slug, t: `${a.nombre} › ${e.nombre}`, momento: e.momento });
      }
      setOps(l);
      if (l[0]) { setSlug(l[0].slug); setMomento(l[0].momento ?? ""); }
    });
  }, [abierto, ops, empresa]);

  const crear = async () => {
    setCreando(true); setError("");
    const c = codigo();
    const { data: u } = await supabase().auth.getUser();
    const { error: e } = await supabase().from("mkt_enlaces_lead").insert({ codigo: c, empresa_id: empresa, persona_id: personaId, slug, momento: momento.trim() || null, canal, creado_por: u.user?.id });
    setCreando(false);
    if (e) { setError("No se pudo crear: " + e.message); return; }
    alCrear(`${window.location.origin}/r/${slug}?l=${c}`);
    setAbierto(false);
  };

  return (
    <div className="crm-enl">
      <button type="button" className="wa-icono" disabled={disabled} onClick={() => setAbierto(!abierto)} title="Enlace de reserva personal para este lead" aria-label="Enlace de reserva">📅</button>
      {abierto && (
        <div className="crm-enl-pop">
          <b>Enlace de reserva para este lead</b>
          <small>Se rellena con lo que ya sabemos (nombre, teléfono, email) y no se lo vuelve a pedir. Verás en su conversación cuándo lo abre y la reserva queda en su ficha.</small>
          {!ops ? <small>Cargando…</small> : !ops.length ? <small>No hay calendarios activos.</small> : <>
            <label>Calendario<select value={slug} onChange={(e) => { setSlug(e.target.value); const o = ops.find((x) => x.slug === e.target.value); if (o?.momento) setMomento(o.momento); }}>
              {ops.map((o) => <option key={o.slug} value={o.slug}>{o.t}</option>)}</select></label>
            <label>Momento del embudo<input type="text" list="crm-momentos" value={momento} placeholder="Ej.: Setter por DM" onChange={(e) => setMomento(e.target.value)} /></label>
            <datalist id="crm-momentos">{MOMENTOS_EMBUDO.map((m) => <option key={m} value={m} />)}</datalist>
            <div className="crm-enl-b">
              <button type="button" className="btn mini" onClick={() => setAbierto(false)}>Cancelar</button>
              <button type="button" className="btn mini primario" disabled={!slug || creando} onClick={crear}>{creando ? "Creando…" : "Poner en el mensaje"}</button>
            </div>
          </>}
          {error && <small className="err">{error}</small>}
        </div>
      )}
    </div>
  );
}
