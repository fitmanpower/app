"use client";
// Panel general de Instagram en forma de embudo: visualizaciones → visitas al perfil → seguidores → conversaciones
// (inbound, outbound y lead magnet) → agendas → llamadas hechas → ventas, con ticket medio, inversión del periodo y ROAS.
// Cada número se compara con el periodo anterior de la misma duración.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "../../Contexto";
import { SelectorPeriodo, guardarPeriodo, periodoGuardado } from "../../componentes/SelectorPeriodo";
import { rango, semaforo, type Periodo } from "../../logica/perfil";
import { fallo } from "../../datos/sesion";
import { leerAnuncios, leerMeta } from "../../anuncios/datos";
import { destinoDe, eur, num, pct, xx, INSTAGRAM } from "../../anuncios/logica";
import { leerEmbudos } from "../../embudos/datos";
import "../anuncios/anuncios.css";
import "./panel.css";

type Dia = { fecha: string; fuente: string; sistema: string | null; contactos: number | null; conversaciones: number | null; agendas: number | null; realizadas: number | null; ventas: number | null; importe: number | null };
type Cuenta = { fecha: string; visualizaciones: number | null; alcance: number | null; visitas_perfil: number | null; seguidores_nuevos: number | null; dejan_seguir: number | null };
type Totales = {
  vis: number; alcance: number; visitas: number; seguidores: number; netos: number;
  inbound: number; outbound: number; lm: number; agendas: number; realizadas: number; ventas: number; importe: number; inversion: number;
};
const CERO: Totales = { vis: 0, alcance: 0, visitas: 0, seguidores: 0, netos: 0, inbound: 0, outbound: 0, lm: 0, agendas: 0, realizadas: 0, ventas: 0, importe: 0, inversion: 0 };
const iso = (t: number) => new Date(t).toLocaleDateString("sv-SE");
/** Tipo de conversación según cómo empieza (orígenes de Configuración › Orígenes): outbound = Bienvenida (la abrimos nosotros). */
const tipoDe = (d: Dia): "inbound" | "outbound" | "lm" | null => {
  const s = (d.sistema ?? "").toUpperCase();
  if (d.fuente === "bienvenida" || s === "BIENV") return "outbound";
  if (s === "LM") return "lm";
  if (["INB", "DM", "BOTON"].includes(s) || ["dm", "boton"].includes(d.fuente)) return "inbound";
  return null;
};

export function PanelInstagram() {
  const { sesion, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoGuardado("fmpPerPanelIg", { dias: 30 }));
  const r = useMemo(() => rango(periodo), [periodo]);
  const [dat, setDat] = useState<{ c: Totales; p: Totales | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const conPrevio = r.pa < r.a;
    const desde = iso(conPrevio ? r.pa : r.a), hasta = iso(r.b - 864e5);
    (async () => {
      const sb = supabase();
      const [dias, cuenta, ads, embs] = await Promise.all([
        sb.from("mkt_embudo_dia").select("fecha,fuente,sistema,contactos,conversaciones,agendas,realizadas,ventas,importe").eq("empresa_id", eid).gte("fecha", desde).lte("fecha", hasta).limit(20000),
        sb.from("mkt_ig_cuenta_dia").select("fecha,visualizaciones,alcance,visitas_perfil,seguidores_nuevos,dejan_seguir").eq("empresa_id", eid).gte("fecha", desde).lte("fecha", hasta).limit(5000),
        leerAnuncios(eid).catch(() => []), leerEmbudos(eid).catch(() => []),
      ]);
      fallo(dias.error); fallo(cuenta.error);
      // Inversión en anuncios de Instagram (seguidores, lead magnets…): los que el apartado Anuncios asocia a Instagram.
      const ig = new Set(ads.filter((a) => destinoDe(a, embs).k === INSTAGRAM).map((a) => a.ad_id));
      const [mc, mp] = await Promise.all([
        ig.size ? leerMeta(eid, iso(r.a), hasta).catch(() => new Map()) : Promise.resolve(new Map()),
        ig.size && conPrevio ? leerMeta(eid, iso(r.pa), iso(r.pb - 864e5)).catch(() => new Map()) : Promise.resolve(new Map()),
      ]);
      const gasto = (m: Map<string, { gasto: number }>) => [...m.entries()].filter(([k]) => ig.has(k)).reduce((s, [, v]) => s + v.gasto, 0);
      const tot = (a: number, b: number, inversion: number): Totales => {
        const t = { ...CERO, inversion };
        const dentro = (f: string) => { const x = +new Date(f + "T12:00"); return x >= a && x < b; };
        for (const c of (cuenta.data ?? []) as Cuenta[]) if (dentro(c.fecha)) {
          t.vis += c.visualizaciones ?? 0; t.alcance += c.alcance ?? 0; t.visitas += c.visitas_perfil ?? 0;
          t.seguidores += c.seguidores_nuevos ?? 0; t.netos += (c.seguidores_nuevos ?? 0) - (c.dejan_seguir ?? 0);
        }
        for (const d of (dias.data ?? []) as Dia[]) if (dentro(d.fecha)) {
          const k = tipoDe(d);
          // Conversación: inbound y lead magnet = nos escriben; outbound = responden a nuestro mensaje de bienvenida.
          if (k === "outbound") t.outbound += d.conversaciones ?? 0;
          else if (k) t[k] += d.contactos ?? 0;
          t.agendas += d.agendas ?? 0; t.realizadas += d.realizadas ?? 0; t.ventas += d.ventas ?? 0; t.importe += Number(d.importe) || 0;
        }
        return t;
      };
      if (vivo) setDat({ c: tot(r.a, r.b, gasto(mc)), p: conPrevio ? tot(r.pa, r.pb, gasto(mp)) : null });
    })().catch((e) => vivo && setError(String(e.message ?? e)));
    return () => { vivo = false; };
  }, [eid, r]);

  if (error) return <div className="empty">No se pudo cargar el panel: {error}</div>;
  const c = dat?.c, p = dat?.p ?? null;
  const conv = (t: Totales | null) => (t ? t.inbound + t.outbound + t.lm : null);
  const pasos: { k: string; t: string; v: number | null; pv: number | null; color: string; sub?: React.ReactNode; partes?: { t: string; v: number; color: string }[] }[] = c ? [
    { k: "vis", t: "Visualizaciones", v: c.vis, pv: p?.vis ?? null, color: "var(--i0)", sub: `${num(c.alcance)} cuentas alcanzadas` },
    { k: "visitas", t: "Visitas al perfil", v: c.visitas, pv: p?.visitas ?? null, color: "var(--i6)", sub: `${pct(c.vis ? c.visitas / c.vis : null)} de las visualizaciones` },
    { k: "seg", t: "Seguidores nuevos", v: c.seguidores, pv: p?.seguidores ?? null, color: "var(--i4)", sub: `${num(c.netos)} netos · ${pct(c.visitas ? c.seguidores / c.visitas : null)} de las visitas` },
    {
      k: "conv", t: "Conversaciones", v: conv(c), pv: conv(p), color: "var(--i2)",
      sub: <>{pct(c.seguidores ? (c.inbound + c.lm) / c.seguidores : null)} de los seguidores nuevos nos escriben (objetivo 3-5 %)</>,
      partes: [{ t: "Inbound", v: c.inbound, color: "var(--i2)" }, { t: "Outbound", v: c.outbound, color: "var(--i8)" }, { t: "Lead magnet", v: c.lm, color: "var(--i5)" }],
    },
    { k: "ag", t: "Agendas", v: c.agendas, pv: p?.agendas ?? null, color: "var(--i3)", sub: `${pct(conv(c) ? c.agendas / conv(c)! : null)} de las conversaciones` },
    { k: "re", t: "Llamadas hechas", v: c.realizadas, pv: p?.realizadas ?? null, color: "var(--i1)", sub: `${pct(c.agendas ? c.realizadas / c.agendas : null)} de las agendas` },
    { k: "ve", t: "Ventas", v: c.ventas, pv: p?.ventas ?? null, color: "var(--g)", sub: `Cierre ${pct(c.realizadas ? c.ventas / c.realizadas : null)}` },
  ] : [];
  const max = Math.max(1, ...pasos.map((x) => x.v ?? 0));
  const ancho = (v: number | null) => (v ? 22 + 78 * (Math.log10(v + 1) / Math.log10(max + 1)) : 22);

  return (
    <section className="pig">
      <div className="pig-cab">
        <h1>Panel general</h1>
        <div className="cper"><SelectorPeriodo valor={periodo} onCambio={(x) => { setPeriodo(x); guardarPeriodo("fmpPerPanelIg", x); }} onError={aviso} opciones={[7, 30, 90, 365]} /></div>
      </div>
      {!c ? <div className="empty">Cargando…</div> : (
        <div className="pig-grid">
          <div className="pig-embudo" role="list" aria-label="Embudo de Instagram">
            {pasos.map((x) => {
              const sem = semaforo(x.v, x.pv);
              const vari = x.v != null && x.pv ? Math.round(((x.v - x.pv) * 100) / x.pv) : null;
              return (
                <div key={x.k} className="pig-paso" role="listitem">
                  <div className="pig-barra" style={{ width: `${ancho(x.v)}%`, background: x.partes ? undefined : x.color }}>
                    {x.partes ? x.partes.map((q) => <span key={q.t} style={{ flex: Math.max(q.v, (x.v ?? 0) * 0.04 + 0.001), background: q.color }} title={`${q.t}: ${num(q.v)}`} />) : null}
                  </div>
                  <div className="pig-txt">
                    <span className="pig-t">{x.t}</span>
                    <b>{num(x.v)}</b>
                    {vari != null && <span className={"pig-var " + sem}>{vari > 0 ? "▲" : vari < 0 ? "▼" : "="} {Math.abs(vari)} %</span>}
                    <span className="meta pig-sub">{x.sub}</span>
                    {x.partes && (
                      <span className="pig-partes">{x.partes.map((q) => <span key={q.t}><i style={{ background: q.color }} />{q.t} <b>{num(q.v)}</b></span>)}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <aside className="pig-lado">
            <Dato t="Ticket medio" v={eur(c.ventas ? c.importe / c.ventas : null)} pv={p && p.ventas ? eur(p.importe / p.ventas) : null} />
            <Dato t="Vendido" v={eur(c.importe)} pv={p ? eur(p.importe) : null} />
            <Dato t="Inversión en anuncios" v={eur(c.inversion)} pv={p ? eur(p.inversion) : null} sub={<Link href="/marketing/anuncios">Ver anuncios de Instagram</Link>} />
            <Dato t="ROAS" v={xx(c.inversion ? c.importe / c.inversion : null)} pv={p && p.inversion ? xx(p.importe / p.inversion) : null} />
            <Dato t="Coste por seguidor" v={eur(c.seguidores && c.inversion ? c.inversion / c.seguidores : null)} />
            <Dato t="CAC" v={eur(c.ventas && c.inversion ? c.inversion / c.ventas : null)} />
          </aside>
        </div>
      )}
      <p className="meta">Visualizaciones, visitas y seguidores salen de Instagram. Las conversaciones salen de los mensajes directos (outbound = responden a nuestro mensaje de bienvenida). Agendas, llamadas y ventas, del calendario y del CRM de la app: si salen a 0, es que aún no se están apuntando ahí. La inversión es la de los anuncios que el apartado Anuncios asocia a Instagram (seguidores, lead magnets…).</p>
    </section>
  );
}

function Dato({ t, v, pv, sub }: { t: string; v: string; pv?: string | null; sub?: React.ReactNode }) {
  return <div className="an-kpi"><span className="meta">{t}</span><b>{v}</b>{pv != null && <span className="meta">Antes: {pv}</span>}{sub && <span className="meta">{sub}</span>}</div>;
}
