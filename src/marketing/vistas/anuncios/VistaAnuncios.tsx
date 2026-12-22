"use client";
// Apartado Anuncios: todo lo de Meta Ads en un sitio. Resumen por embudo, campañas para gestionar (encender, apagar,
// presupuesto, duplicar, embudo), anuncios ganadores (también los ya apagados, para reutilizarlos) con sus clientes,
// y ángulos (qué mensaje funciona). Cada anuncio se asocia solo a su embudo (a mano › landing › nombre › Instagram).
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import { SelectorPeriodo, guardarPeriodo, periodoGuardado } from "../../componentes/SelectorPeriodo";
import { INICIO_HISTORICO, type Periodo } from "../../logica/perfil";
import { leerEmbudos } from "../../embudos/datos";
import { calcular, type Edicion, type Embudo } from "../../embudos/logica";
import { accionMeta, actualizar, guardarAnuncios, leerAnuncios, leerMeta, leerResultados, personasDe, type PersonaAnuncio } from "../../anuncios/datos";
import {
  activo, anguloDe, claveDe, destinoDe, edicionDe, esDeSeguidores, eur, fecha, num, pct, ratios, sumar, veredicto, xx,
  CERO, CRITERIOS, ESTADO, INSTAGRAM, type Anuncio, type Cifras, type Criterios, type Destino, type Meta, type Resultado, type Veredicto,
} from "../../anuncios/logica";
import { supabase } from "@/lib/supabase";
import "./anuncios.css";

type Tab = "resumen" | "campanas" | "ganadores" | "angulos";
const TABS: [Tab, string][] = [["resumen", "Resumen"], ["campanas", "Campañas"], ["ganadores", "🏆 Ganadores"], ["angulos", "Ángulos"]];
const hoy = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
const rango = (p: Periodo): [string, string] => {
  if ("desde" in p) return [p.desde, p.hasta];
  if ("todo" in p) return [INICIO_HISTORICO, hoy()];
  return [new Date(Date.now() - (p.dias - 1) * 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }), hoy()];
};

/** Una creatividad: los anuncios con el mismo nombre, en uno o varios conjuntos. */
export type Creatividad = {
  clave: string; nombre: string; ads: Anuncio[]; destino: Destino; angulo: string; c: Cifras;
  primer: string | null; ultimo: string | null; activa: boolean; img: string | null; seguidores: boolean; v: Veredicto;
};

function leerCriterios(): Criterios {
  try { return { ...CRITERIOS, ...JSON.parse(localStorage.getItem("fmpCriteriosAnuncios") ?? "{}") }; } catch { return CRITERIOS; }
}

export function VistaAnuncios() {
  const { sesion, editor, aviso } = useMarketing();
  const eid = sesion.empresaId;
  // Desde el mapa de un embudo se llega con ?embudo=<id>: se abren sus campañas ya filtradas.
  const deUrl = (k: string) => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(k));
  const [tab, setTab] = useState<Tab>(() => (deUrl("tab") as Tab | null) ?? (deUrl("embudo") ? "campanas" : "resumen"));
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoGuardado("fmpPerAnuncios", { dias: 30 }));
  const [ads, setAds] = useState<Anuncio[] | null>(null);
  const [meta, setMeta] = useState<Map<string, Meta>>(new Map());
  const [res, setRes] = useState<Map<string, Resultado>>(new Map());
  const [embudos, setEmbudos] = useState<Embudo[]>([]);
  const [eds, setEds] = useState<Edicion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [criterios, setCriterios] = useState<Criterios>(leerCriterios);
  const [ficha, setFicha] = useState<string | null>(null);
  const [filtroDestino, setFiltroDestino] = useState<string>(() => deUrl("embudo") ?? "todos");
  const [desde, hasta] = rango(periodo);

  const cargarAds = useCallback(() => Promise.all([
    leerAnuncios(eid), leerEmbudos(eid),
    supabase().from("mkt_embudo_ediciones").select("id,embudo_id,empresa_id,nombre,inicio,fin,fecha_clave,valores,valores_auto").eq("empresa_id", eid),
  ]).then(([a, e, { data }]) => { setAds(a); setEmbudos(e.filter((x) => !x.archivado)); setEds((data ?? []) as Edicion[]); }, (e) => setError(String(e.message ?? e))), [eid]);
  useEffect(() => { cargarAds(); }, [cargarAds]);
  const cargando = listo !== desde + hasta;
  useEffect(() => {
    let vivo = true;
    Promise.all([leerMeta(eid, desde, hasta), leerResultados(eid, desde, hasta)])
      .then(([m, r]) => { if (vivo) { setMeta(m); setRes(r); setListo(desde + hasta); } }, (e) => vivo && setError(String(e.message ?? e)));
    return () => { vivo = false; };
  }, [eid, desde, hasta]);

  // Destino (embudo) de cada anuncio y cifras de cada uno: lo de Meta es por anuncio; registros, agendas y ventas llegan
  // por el nombre de la creatividad y se reparten entre sus anuncios según lo que gastó cada uno.
  const destinos = useMemo(() => new Map((ads ?? []).map((a) => [a.ad_id, destinoDe(a, embudos)])), [ads, embudos]);
  const porAd = useMemo(() => {
    const m = new Map<string, Cifras>();
    const grupos = new Map<string, Anuncio[]>();
    for (const a of ads ?? []) { const k = claveDe(a.nombre); grupos.set(k, [...(grupos.get(k) ?? []), a]); }
    for (const [k, l] of grupos) {
      const r = res.get(k);
      const total = l.reduce((s, a) => s + (meta.get(a.ad_id)?.gasto ?? 0), 0);
      for (const a of l) {
        const mm = meta.get(a.ad_id);
        const parte = total > 0 ? (mm?.gasto ?? 0) / total : 1 / l.length;
        m.set(a.ad_id, sumar(sumar(CERO, mm ?? {}), r ? { leads: r.leads * parte, agendas: r.agendas * parte, realizadas: r.realizadas * parte, ventas: r.ventas * parte, importe: r.importe * parte } : {}));
      }
    }
    return m;
  }, [ads, meta, res]);

  const creatividades = useMemo<Creatividad[]>(() => {
    const g = new Map<string, Anuncio[]>();
    for (const a of ads ?? []) { const k = claveDe(a.nombre); g.set(k, [...(g.get(k) ?? []), a]); }
    const base = [...g.entries()].map(([clave, l]) => {
      const c = l.reduce((s, a) => sumar(s, porAd.get(a.ad_id) ?? {}), CERO);
      const ord = [...l].sort((a, b) => (b.gasto_total ?? 0) - (a.gasto_total ?? 0));
      const primer = l.map((a) => a.primer_dia).filter(Boolean).sort()[0] ?? null;
      const ultimo = l.map((a) => a.ultimo_dia).filter(Boolean).sort().reverse()[0] ?? null;
      return { clave, nombre: ord[0].nombre, ads: ord, destino: destinos.get(ord[0].ad_id)!, angulo: anguloDe(ord[0]), c, primer, ultimo,
        activa: l.some(activo), img: ord.find((a) => a.imagen || a.miniatura)?.imagen ?? ord.find((a) => a.miniatura)?.miniatura ?? null, seguidores: esDeSeguidores(ord[0]) };
    });
    // Medias para comparar: coste por seguidor (anuncios de seguidores) y coste por registro (el resto).
    const tot = (f: (x: typeof base[number]) => boolean) => base.filter(f).reduce((s, x) => sumar(s, x.c), CERO);
    const seg = tot((x) => x.seguidores), otros = tot((x) => !x.seguidores);
    const medias = { cps: ratios(seg).cps, cpl: ratios(otros).cpl };
    return base.map((x) => ({ ...x, v: veredicto(x.c, x.seguidores ? "seguidores" : "atribuible", criterios, medias) }));
  }, [ads, porAd, destinos, criterios]);

  const ultimaLectura = useMemo(() => (ads ?? []).reduce<string | null>((m, a) => ((a as Anuncio & { actualizado?: string }).actualizado ?? "") > (m ?? "") ? (a as Anuncio & { actualizado?: string }).actualizado! : m, null), [ads]);

  const refrescar = async () => {
    try { await actualizar(eid); aviso("Pidiendo los anuncios a Meta… en un minuto se actualiza"); setTimeout(() => { cargarAds(); setPeriodo({ ...periodo }); }, 60000); }
    catch (e) { aviso("No se pudo: " + (e as Error).message); }
  };
  /** Cambio en Meta (encender, apagar, presupuesto…) y lo deja así en pantalla. */
  const enMeta = async (a: "estado" | "presupuesto" | "duplicar", body: Record<string, unknown>, ok: string) => {
    try { await accionMeta(a, { empresa: eid, ...body }); aviso(ok); await cargarAds(); }
    catch (e) { aviso("Meta no lo ha aceptado: " + (e as Error).message); }
  };
  const asignar = async (ids: string[], valor: string) => {
    const c = valor === INSTAGRAM ? { destino: INSTAGRAM, embudo_id: null } : valor === "auto" ? { destino: null, embudo_id: null } : { destino: null, embudo_id: valor || null };
    try { await guardarAnuncios(eid, ids, c); setAds((l) => l!.map((a) => (ids.includes(a.ad_id) ? { ...a, ...c } : a))); aviso("Embudo guardado"); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
  };

  if (error) return <div className="empty">No se pudieron cargar los anuncios: {error}</div>;
  if (!ads) return <div className="empty">Cargando anuncios…</div>;

  const opcionesDestino = [{ k: INSTAGRAM, t: "Instagram" }, ...embudos.map((e) => ({ k: e.id, t: e.nombre }))];
  const ctx = { ads, porAd, destinos, creatividades, embudos, eds, desde, hasta, editor, criterios, opcionesDestino, enMeta, asignar, abrir: setFicha, filtroDestino, setFiltroDestino };

  return (
    <div className="an">
      <div className="bar">
        <h1>Anuncios</h1>
        <span className="sp" />
        <div className="seg" role="group" aria-label="Vista">
          {TABS.map(([k, t]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>)}
        </div>
      </div>
      <div className="an-cab">
        <div className="cper"><SelectorPeriodo valor={periodo} onCambio={(p) => { setPeriodo(p); guardarPeriodo("fmpPerAnuncios", p); }} onError={aviso} opciones={[7, 30, 90, 365]} /></div>
        <span className="meta">{cargando ? "Cargando cifras…" : ads.length ? `${ads.length} anuncios · leído de Meta ${ultimaLectura ? new Date(ultimaLectura).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}` : ""}</span>
        <button className="btn small" type="button" onClick={refrescar}>↻ Actualizar</button>
      </div>

      {ads.length === 0 ? (
        <div className="empty">
          Todavía no se han leído los anuncios de Meta. Pulsa <b>↻ Actualizar</b> y en un par de minutos aparecerán todos (con los últimos 4 meses de cifras).
          {" "}Si no sale nada, revisa la conexión en <Link href="/configuracion/conexiones?h=meta_ads">Configuración › Conexiones</Link>.
        </div>
      ) : (
        <>
          {tab === "resumen" && <Resumen {...ctx} irA={(t, f) => { setTab(t); if (f) setFiltroDestino(f); }} />}
          {tab === "campanas" && <Campanas {...ctx} />}
          {tab === "ganadores" && <Ganadores {...ctx} periodo={periodo} onHistorico={() => { const p = { todo: true } as const; setPeriodo(p); guardarPeriodo("fmpPerAnuncios", p); }} criteriosSet={(c) => { setCriterios(c); try { localStorage.setItem("fmpCriteriosAnuncios", JSON.stringify(c)); } catch { /* sin almacenamiento */ } }} />}
          {tab === "angulos" && <Angulos {...ctx} />}
        </>
      )}
      {ficha && <Ficha cr={creatividades.find((c) => c.clave === ficha)!} {...ctx} eid={eid} onCerrar={() => setFicha(null)} />}
    </div>
  );
}

type Ctx = {
  ads: Anuncio[]; porAd: Map<string, Cifras>; destinos: Map<string, Destino>; creatividades: Creatividad[]; embudos: Embudo[]; eds: Edicion[];
  desde: string; hasta: string; editor: boolean; criterios: Criterios; opcionesDestino: { k: string; t: string }[];
  enMeta: (a: "estado" | "presupuesto" | "duplicar", b: Record<string, unknown>, ok: string) => Promise<void>;
  asignar: (ids: string[], v: string) => Promise<void>; abrir: (clave: string) => void;
  filtroDestino: string; setFiltroDestino: (v: string) => void;
};

// ───────────── Resumen ─────────────
function Resumen({ ads, porAd, destinos, creatividades, embudos, eds, desde, hasta, irA, abrir }: Ctx & { irA: (t: Tab, f?: string) => void }) {
  const total = ads.reduce((s, a) => sumar(s, porAd.get(a.ad_id) ?? {}), CERO);
  const filas = new Map<string, { d: Destino; c: Cifras; activos: number }>();
  for (const a of ads) {
    const d = destinos.get(a.ad_id)!;
    const f = filas.get(d.k) ?? { d, c: CERO, activos: 0 };
    f.c = sumar(f.c, porAd.get(a.ad_id) ?? {}); if (activo(a)) f.activos++;
    filas.set(d.k, f);
  }
  // Ventas e importe de cada embudo: de sus ediciones del periodo (lo que se apunta en el embudo), si el CRM aún no las atribuye.
  const delEmbudo = (id: string) => {
    const e = embudos.find((x) => x.id === id);
    if (!e) return null;
    const suyas = eds.filter((x) => x.embudo_id === id && x.fecha_clave && x.fecha_clave >= desde && x.fecha_clave <= hasta);
    if (!suyas.length) return null;
    let ventas = 0, importe = 0, agendas = 0;
    for (const x of suyas) { const c = calcular(e.metricas, x); ventas += c.get("cierres")?.v ?? c.get("ventas")?.v ?? 0; importe += c.get("contratado")?.v ?? 0; agendas += c.get("agendas")?.v ?? 0; }
    return { ventas, importe, agendas, n: suyas.length };
  };
  const lista = [...filas.values()].filter((f) => f.c.gasto > 0 || f.activos > 0).sort((a, b) => b.c.gasto - a.c.gasto);
  const r = ratios(total);
  const top = creatividades.filter((c) => c.activa && (c.v.k === "ganador" || c.v.k === "promete")).sort((a, b) => b.c.gasto - a.c.gasto).slice(0, 4);
  const sinEmbudo = filas.get("");
  return (
    <>
      <div className="an-kpis">
        <Kpi t="Inversión" v={eur(total.gasto)} s={`${ads.filter(activo).length} anuncios activos`} />
        <Kpi t="Registros" v={num(total.leads || total.registros_meta)} s={`CPL ${eur(r.cpl)}`} />
        <Kpi t="Seguidores" v={num(total.seguidores)} s={`${eur(r.cps)} por seguidor`} />
        <Kpi t="Agendas" v={num(total.agendas)} s={`${eur(r.cpa)} por agenda`} />
        <Kpi t="Ventas" v={num(total.ventas)} s={`CAC ${eur(r.cac)}`} />
        <Kpi t="ROAS" v={xx(r.roas)} s={`${eur(total.importe)} vendido`} />
      </div>

      {sinEmbudo && sinEmbudo.c.gasto > 0 && (
        <div className="alert">❔ {eur(sinEmbudo.c.gasto)} en anuncios que la app no ha sabido asociar a ningún embudo.
          <button className="btn small" type="button" onClick={() => irA("campanas", "")}>Asignarlos</button></div>
      )}

      <h2>Por embudo</h2>
      <div className="tabla-wrap">
        <table className="an-tab">
          <thead><tr><th>Embudo</th><th>Inversión</th><th>Registros</th><th>CPL</th><th>Agendas</th><th>Coste/agenda</th><th>Ventas</th><th>CAC</th><th>ROAS</th><th /></tr></thead>
          <tbody>
            {lista.map(({ d, c, activos }) => {
              const e = d.k && d.k !== INSTAGRAM ? delEmbudo(d.k) : null;
              const ventas = c.ventas || e?.ventas || 0, importe = c.importe || e?.importe || 0, agendas = c.agendas || e?.agendas || 0;
              const rr = ratios({ ...c, ventas, importe, agendas });
              return (
                <tr key={d.k}>
                  <td><b>{d.ico} {d.t}</b><div className="meta">{activos} activos · {pct(total.gasto ? c.gasto / total.gasto : null)} de la inversión</div></td>
                  <td>{eur(c.gasto)}</td>
                  <td>{d.k === INSTAGRAM ? <span title="Seguidores">{num(c.seguidores)} seg.</span> : num(c.leads || c.registros_meta)}</td>
                  <td>{d.k === INSTAGRAM ? <span title="Coste por seguidor">{eur(rr.cps)}/seg.</span> : eur(rr.cpl)}</td>
                  <td>{num(agendas)}</td><td>{eur(rr.cpa)}</td>
                  <td>{num(ventas)}{!c.ventas && e ? <span className="meta" title="Cierres apuntados en las ediciones del embudo de este periodo"> *</span> : null}</td>
                  <td>{eur(rr.cac)}</td><td>{xx(rr.roas)}</td>
                  <td>{d.k && d.k !== INSTAGRAM ? <Link className="btn small" href={`/marketing/embudos/${d.k}`}>Ver embudo</Link> : d.k === INSTAGRAM ? <Link className="btn small" href="/marketing/instagram">Panel</Link> : <button className="btn small" type="button" onClick={() => irA("campanas", "")}>Asignar</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="meta">* Ventas y dinero de las ediciones del embudo de este periodo, mientras el CRM no atribuya cada venta a su anuncio.</p>

      {top.length > 0 && (
        <>
          <div className="bar"><h2>Funcionando ahora</h2><span className="sp" /><button className="btn small" type="button" onClick={() => irA("ganadores")}>Ver todos los ganadores</button></div>
          <div className="an-cards">{top.map((c) => <Tarjeta key={c.clave} c={c} onClick={() => abrir(c.clave)} />)}</div>
        </>
      )}
    </>
  );
}
const Kpi = ({ t, v, s }: { t: string; v: string; s?: string }) => <div className="an-kpi"><span className="meta">{t}</span><b>{v}</b>{s && <span className="meta">{s}</span>}</div>;

// ───────────── Campañas ─────────────
type Nodo = { id: string; nombre: string; estado: string | null; presupuesto: number | null; ads: Anuncio[] };
function Campanas({ ads, porAd, destinos, editor, opcionesDestino, enMeta, asignar, abrir, filtroDestino, setFiltroDestino }: Ctx) {
  const [ver, setVer] = useState<"activas" | "todas" | "apagadas">("activas");
  const [q, setQ] = useState("");
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  const alternar = (id: string) => setAbiertas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const campanas = useMemo(() => {
    const m = new Map<string, Nodo & { conjuntos: Map<string, Nodo> }>();
    for (const a of ads) {
      const ck = a.campana_id ?? "—";
      const c = m.get(ck) ?? { id: ck, nombre: a.campana ?? "Sin campaña", estado: a.campana_estado, presupuesto: a.presupuesto_de === "campana" ? a.presupuesto_diario : null, ads: [] as Anuncio[], conjuntos: new Map<string, Nodo>() };
      c.ads.push(a);
      const jk = a.conjunto_id ?? "—";
      const j = c.conjuntos.get(jk) ?? { id: jk, nombre: a.conjunto ?? "Sin conjunto", estado: a.conjunto_estado, presupuesto: a.presupuesto_de === "conjunto" ? a.presupuesto_diario : null, ads: [] as Anuncio[] };
      j.ads.push(a); c.conjuntos.set(jk, j); m.set(ck, c);
    }
    return [...m.values()];
  }, [ads]);
  const cif = (l: Anuncio[]) => l.reduce((s, a) => sumar(s, porAd.get(a.ad_id) ?? {}), CERO);
  const visibles = campanas.filter((c) => {
    const act = c.estado === "ACTIVE" && c.ads.some(activo);
    if (ver === "activas" && !act) return false;
    if (ver === "apagadas" && act) return false;
    if (filtroDestino !== "todos" && !c.ads.some((a) => destinos.get(a.ad_id)!.k === filtroDestino)) return false;
    if (q && !`${c.nombre} ${c.ads.map((a) => a.nombre + " " + (a.conjunto ?? "")).join(" ")}`.toLowerCase().includes(q.toLowerCase())) return false;
    return ver !== "todas" || cif(c.ads).gasto > 0 || act;
  }).map((c) => ({ c, x: cif(c.ads) })).sort((a, b) => b.x.gasto - a.x.gasto);

  const Fila = ({ n, x, nivel, abierta, onAbrir, destino, ids }: { n: Nodo; x: Cifras; nivel: 0 | 1 | 2; abierta?: boolean; onAbrir?: () => void; destino?: Destino; ids: string[] }) => {
    const r = ratios(x);
    const ad = nivel === 2 ? n.ads[0] : null;
    const tipo = nivel === 0 ? "campaign" : nivel === 1 ? "adset" : "ad";
    const encendido = n.estado === "ACTIVE";
    return (
      <tr className={`an-n${nivel}`}>
        <td>
          <div className="an-nom">
            {onAbrir ? <button type="button" className="an-pleg" onClick={onAbrir} aria-expanded={abierta} aria-label={abierta ? "Plegar" : "Desplegar"}>{abierta ? "▾" : "▸"}</button> : <span className="an-pleg" />}
            {editor && n.id !== "—" ? (
              <button type="button" className={"an-int" + (encendido ? " on" : "")} role="switch" aria-checked={encendido} title={encendido ? "Apagar en Meta" : "Encender en Meta"}
                onClick={() => enMeta("estado", { id: n.id, estado: encendido ? "PAUSED" : "ACTIVE" }, encendido ? "Apagado en Meta" : "Encendido en Meta")}><span /></button>
            ) : <span className={"an-punto" + (encendido ? " on" : "")} />}
            {ad && (ad.miniatura ? <img className="an-mini" src={ad.miniatura} alt="" loading="lazy" /> : <span className="an-mini" />)}
            <span className="an-t">
              {ad ? <button type="button" className="an-link" onClick={() => abrir(claveDe(ad.nombre))}>{n.nombre}</button> : <b>{n.nombre}</b>}
              {ad && ad.estado_real && ad.estado_real !== "ACTIVE" && <span className="meta"> · {ESTADO[ad.estado_real] ?? ad.estado_real}</span>}
              {ad && <span className="meta"> · {fecha(ad.primer_dia)} → {activo(ad) ? "hoy" : fecha(ad.ultimo_dia)}</span>}
            </span>
          </div>
        </td>
        <td>
          {destino && (editor ? (
            <select className="an-dest" value={destino.como === "a mano" ? destino.k : "auto"} onChange={(e) => asignar(ids, e.target.value)} title={destino.como ? `Asociado por ${destino.como}` : "Sin asociar"}>
              <option value="auto">{destino.ico} {destino.t}{destino.como && destino.como !== "a mano" ? " (auto)" : ""}</option>
              {opcionesDestino.map((o) => <option key={o.k} value={o.k}>{o.k === INSTAGRAM ? "📸" : "🔻"} {o.t}</option>)}
            </select>
          ) : <span>{destino.ico} {destino.t}</span>)}
        </td>
        <td>{n.presupuesto != null ? (editor ? <Presupuesto v={n.presupuesto} onGuardar={(euros) => enMeta("presupuesto", { id: n.id, euros }, "Presupuesto cambiado en Meta")} /> : eur(n.presupuesto) + "/día") : <span className="meta">—</span>}</td>
        <td>{eur(x.gasto)}</td><td>{num(x.leads || x.registros_meta)}</td><td>{eur(r.cpl)}</td><td>{num(x.agendas)}</td><td>{num(x.ventas)}</td><td>{eur(r.cac)}</td><td>{xx(r.roas)}</td>
        <td>{editor && n.id !== "—" && <button className="btn ghost small" type="button" title="Duplicar en Meta (la copia queda apagada)" onClick={() => enMeta("duplicar", { id: n.id, nivel: tipo }, "Duplicado en Meta (apagado)")}>⧉</button>}</td>
      </tr>
    );
  };

  return (
    <>
      <div className="an-filtros">
        <div className="seg" role="group">
          {([["activas", "Activas"], ["todas", "Con gasto en el periodo"], ["apagadas", "Apagadas"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={ver === k} onClick={() => setVer(k)}>{t}</button>)}
        </div>
        <select value={filtroDestino} onChange={(e) => setFiltroDestino(e.target.value)} aria-label="Embudo">
          <option value="todos">Todos los embudos</option><option value="">❔ Sin embudo</option>
          {opcionesDestino.map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}
        </select>
        <input type="search" placeholder="Buscar campaña, conjunto o anuncio" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="tabla-wrap">
        <table className="an-tab an-arbol">
          <thead><tr><th>Campaña › conjunto › anuncio</th><th>Embudo</th><th>Presupuesto</th><th>Inversión</th><th>Registros</th><th>CPL</th><th>Agendas</th><th>Ventas</th><th>CAC</th><th>ROAS</th><th /></tr></thead>
          <tbody>
            {visibles.map(({ c, x }) => {
              const destC = destinos.get(c.ads[0].ad_id)!;
              return (
                <Fragment key={c.id}>
                  <Fila n={c} x={x} nivel={0} abierta={abiertas.has(c.id)} onAbrir={() => alternar(c.id)} destino={destC} ids={c.ads.map((a) => a.ad_id)} />
                  {abiertas.has(c.id) && [...c.conjuntos.values()].map((j) => (
                    <Fragment key={j.id}>
                      <Fila n={j} x={cif(j.ads)} nivel={1} abierta={abiertas.has(j.id)} onAbrir={() => alternar(j.id)} ids={j.ads.map((a) => a.ad_id)} />
                      {abiertas.has(j.id) && j.ads.map((a) => (
                        <Fila key={a.ad_id} n={{ id: a.ad_id, nombre: a.nombre, estado: a.estado, presupuesto: null, ads: [a] }} x={porAd.get(a.ad_id) ?? CERO} nivel={2} destino={destinos.get(a.ad_id)} ids={[a.ad_id]} />
                      ))}
                    </Fragment>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {visibles.length === 0 && <div className="empty">No hay campañas con ese filtro.</div>}
      </div>
      <p className="meta">Encender, apagar, presupuesto y duplicar cambian la campaña en Meta al momento. El embudo de cada anuncio se pone solo (por la landing a la que lleva o por el nombre de la campaña); si no acierta, elígelo en la columna «Embudo».</p>
    </>
  );
}

function Presupuesto({ v, onGuardar }: { v: number; onGuardar: (n: number) => void }) {
  const [t, setT] = useState<string | null>(null);
  return (
    <span className="an-pres">
      <input type="text" inputMode="decimal" value={t ?? String(v).replace(".", ",")} onChange={(e) => setT(e.target.value)} aria-label="Presupuesto diario en euros"
        onBlur={() => { if (t == null) return; const n = Number(t.replace(",", ".")); setT(null); if (n >= 1 && n !== v) onGuardar(n); }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
      <span className="meta">€/día</span>
    </span>
  );
}

// ───────────── Ganadores ─────────────
function Ganadores({ creatividades, opcionesDestino, abrir, filtroDestino, setFiltroDestino, criterios, criteriosSet, periodo, onHistorico, editor }: Ctx & { criteriosSet: (c: Criterios) => void; periodo: Periodo; onHistorico: () => void }) {
  const [ver, setVer] = useState<"ahora" | "antes" | "promete" | "todos">("ahora");
  const [orden, setOrden] = useState<"gasto" | "roas" | "cac" | "ventas" | "cpl">("gasto");
  const [ajustes, setAjustes] = useState(false);
  const l = creatividades.filter((c) => {
    if (filtroDestino !== "todos" && c.destino.k !== filtroDestino) return false;
    if (ver === "ahora") return c.v.k === "ganador" && c.activa;
    if (ver === "antes") return c.v.k === "ganador" && !c.activa;
    if (ver === "promete") return c.v.k === "promete";
    return c.c.gasto > 0;
  }).sort((a, b) => {
    const ra = ratios(a.c), rb = ratios(b.c);
    if (orden === "roas") return (rb.roas ?? -1) - (ra.roas ?? -1);
    if (orden === "cac") return (ra.cac ?? 1e9) - (rb.cac ?? 1e9);
    if (orden === "cpl") return (ra.cpl ?? ra.cps ?? 1e9) - (rb.cpl ?? rb.cps ?? 1e9);
    if (orden === "ventas") return b.c.ventas - a.c.ventas;
    return b.c.gasto - a.c.gasto;
  });
  const cuenta = (f: (c: Creatividad) => boolean) => creatividades.filter((c) => (filtroDestino === "todos" || c.destino.k === filtroDestino) && f(c)).length;
  return (
    <>
      <div className="an-filtros">
        <div className="seg" role="group">
          <button type="button" aria-pressed={ver === "ahora"} onClick={() => setVer("ahora")}>🏆 Ganadores ahora ({cuenta((c) => c.v.k === "ganador" && c.activa)})</button>
          <button type="button" aria-pressed={ver === "antes"} onClick={() => setVer("antes")}>♻️ Ganaron antes ({cuenta((c) => c.v.k === "ganador" && !c.activa)})</button>
          <button type="button" aria-pressed={ver === "promete"} onClick={() => setVer("promete")}>👍 Prometen ({cuenta((c) => c.v.k === "promete")})</button>
          <button type="button" aria-pressed={ver === "todos"} onClick={() => setVer("todos")}>Todos</button>
        </div>
        <select value={filtroDestino} onChange={(e) => setFiltroDestino(e.target.value)} aria-label="Embudo">
          <option value="todos">Todos los embudos</option>{opcionesDestino.map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}
        </select>
        <select value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)} aria-label="Ordenar">
          <option value="gasto">Más inversión</option><option value="ventas">Más ventas</option><option value="roas">Mejor ROAS</option><option value="cac">Mejor CAC</option><option value="cpl">Más barato por registro o seguidor</option>
        </select>
        <button className="btn small ghost" type="button" onClick={() => setAjustes(!ajustes)}>⚙ Criterios</button>
      </div>
      {!("todo" in periodo) && ver === "antes" && <p className="meta">Para ver los que ganaron hace tiempo, mira el <button className="btn small" type="button" onClick={onHistorico}>Histórico</button>.</p>}
      {ajustes && <AjustesCriterios c={criterios} onCambio={criteriosSet} editor={editor} />}
      {l.length === 0 ? <div className="empty">Ningún anuncio en este grupo con el periodo elegido.</div>
        : <div className="an-cards">{l.map((c) => <Tarjeta key={c.clave} c={c} onClick={() => abrir(c.clave)} />)}</div>}
    </>
  );
}

function AjustesCriterios({ c, onCambio, editor }: { c: Criterios; onCambio: (c: Criterios) => void; editor: boolean }) {
  const campo = (k: keyof Criterios, t: string, u: string) => (
    <label>{t}<span className="an-pres"><input type="number" value={c[k]} disabled={!editor} onChange={(e) => onCambio({ ...c, [k]: Number(e.target.value) || 0 })} /><span className="meta">{u}</span></span></label>
  );
  return (
    <section className="an-crit">
      <p className="meta">Un anuncio con ventas es <b>ganador</b> si cumple el CAC y el ROAS. Sin ventas todavía, <b>promete</b> si el coste por llamada hecha, por agenda o por registro es bueno. Los de <b>seguidores</b> (no se sabe quién compra) ganan si su coste por seguidor está claramente por debajo de la media.</p>
      <div className="formrow">
        {campo("cac", "CAC máximo", "€")}{campo("roas", "ROAS mínimo", "x")}{campo("costeLlamada", "Coste por llamada hecha", "€")}
        {campo("costeAgenda", "Coste por agenda", "€")}{campo("gastoMin", "Inversión mínima para juzgar", "€")}{campo("seguidorVsMedia", "Seguidor: ≤ media ×", "")}
      </div>
      <button className="btn small" type="button" onClick={() => onCambio(CRITERIOS)}>Volver a los de partida</button>
    </section>
  );
}

function Tarjeta({ c, onClick }: { c: Creatividad; onClick: () => void }) {
  const r = ratios(c.c);
  return (
    <button type="button" className={"an-card v-" + c.v.k} onClick={onClick}>
      <span className="an-img">{c.img ? <img src={c.img} alt="" loading="lazy" /> : <span>📣</span>}
        <span className={"an-estado" + (c.activa ? " on" : "")}>{c.activa ? "● Activo" : "Apagado"}</span>
        <span className="an-v">{c.v.k === "ganador" ? "🏆 Ganador" : c.v.k === "promete" ? "👍 Promete" : c.v.t}</span>
      </span>
      <span className="an-cuerpo">
        <b className="an-nombre">{c.nombre}</b>
        <span className="meta">{c.destino.ico} {c.destino.t} · {c.angulo}</span>
        <span className="an-mini-kpis">
          <span><small>Inversión</small><b>{eur(c.c.gasto)}</b></span>
          {c.seguidores ? <span><small>Seguidores</small><b>{num(c.c.seguidores)}</b></span> : <span><small>Registros</small><b>{num(c.c.leads || c.c.registros_meta)}</b></span>}
          {c.seguidores ? <span><small>€/seguidor</small><b>{eur(r.cps)}</b></span> : <span><small>CPL</small><b>{eur(r.cpl)}</b></span>}
          <span><small>Ventas</small><b>{num(c.c.ventas)}</b></span>
          <span><small>CAC</small><b>{eur(r.cac)}</b></span>
          <span><small>ROAS</small><b>{xx(r.roas)}</b></span>
        </span>
        <span className="meta">{fecha(c.primer)} → {c.activa ? "hoy" : fecha(c.ultimo)} · {c.ads.length} {c.ads.length === 1 ? "anuncio" : "anuncios"}</span>
      </span>
    </button>
  );
}

// ───────────── Ángulos ─────────────
function Angulos({ creatividades, abrir, filtroDestino, setFiltroDestino, opcionesDestino }: Ctx) {
  const [orden, setOrden] = useState<{ k: string; asc: boolean }>({ k: "gasto", asc: false });
  const g = new Map<string, { angulo: string; cs: Creatividad[]; c: Cifras }>();
  for (const cr of creatividades) {
    if (filtroDestino !== "todos" && cr.destino.k !== filtroDestino) continue;
    if (cr.c.gasto <= 0) continue;
    const x = g.get(cr.angulo) ?? { angulo: cr.angulo, cs: [], c: CERO };
    x.cs.push(cr); x.c = sumar(x.c, cr.c); g.set(cr.angulo, x);
  }
  const val = (x: { c: Cifras }, k: string): number => {
    const r = ratios(x.c) as Record<string, number | null>;
    const v = k in r ? r[k] : (x.c as unknown as Record<string, number>)[k];
    return v ?? (orden.asc ? 1e12 : -1);
  };
  const filas = [...g.values()].sort((a, b) => (orden.asc ? val(a, orden.k) - val(b, orden.k) : val(b, orden.k) - val(a, orden.k)));
  const th = (k: string, t: string) => <th><button type="button" onClick={() => setOrden({ k, asc: orden.k === k ? !orden.asc : ["cpl", "cac", "cpa", "cps"].includes(k) })}>{t}{orden.k === k ? (orden.asc ? " ▲" : " ▼") : ""}</button></th>;
  return (
    <>
      <div className="an-filtros">
        <select value={filtroDestino} onChange={(e) => setFiltroDestino(e.target.value)} aria-label="Embudo">
          <option value="todos">Todos los embudos</option>{opcionesDestino.map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}
        </select>
        <span className="meta">El ángulo sale del nombre del anuncio (p. ej. «ESCALADO - <b>TALLAS MENOPAUSIA</b> - WEBINAR - FRIO»). Puedes cambiarlo en la ficha del anuncio.</span>
      </div>
      <div className="tabla-wrap">
        <table className="an-tab">
          <thead><tr><th>Ángulo</th>{th("gasto", "Inversión")}{th("leads", "Registros")}{th("cpl", "CPL")}{th("agendas", "Agendas")}{th("ventas", "Ventas")}{th("cac", "CAC")}{th("roas", "ROAS")}<th>Anuncios</th></tr></thead>
          <tbody>
            {filas.map((x) => {
              const r = ratios(x.c);
              const mejor = [...x.cs].sort((a, b) => (ratios(a.c).cpl ?? 1e9) - (ratios(b.c).cpl ?? 1e9))[0];
              return (
                <tr key={x.angulo}>
                  <td><b>{x.angulo}</b><div className="meta">{x.cs.filter((c) => c.activa).length} activos · {x.cs.filter((c) => c.v.k === "ganador").length} ganadores</div></td>
                  <td>{eur(x.c.gasto)}</td><td>{num(x.c.leads || x.c.registros_meta)}</td><td>{eur(r.cpl)}</td><td>{num(x.c.agendas)}</td><td>{num(x.c.ventas)}</td><td>{eur(r.cac)}</td><td>{xx(r.roas)}</td>
                  <td>{x.cs.length} · <button type="button" className="an-link" onClick={() => abrir(mejor.clave)}>el mejor</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ───────────── Ficha de una creatividad ─────────────
function Ficha({ cr, eid, editor, embudos, eds, opcionesDestino, enMeta, asignar, onCerrar, porAd }: Ctx & { cr: Creatividad; eid: string; onCerrar: () => void }) {
  const [personas, setPersonas] = useState<PersonaAnuncio[] | null>(null);
  const [angulo, setAngulo] = useState(cr.angulo);
  useEffect(() => { let v = true; personasDe(eid, cr.nombre).then((p) => v && setPersonas(p), () => v && setPersonas([])); return () => { v = false; }; }, [eid, cr.nombre]);
  const r = ratios(cr.c);
  const a0 = cr.ads[0];
  const emb = cr.destino.k && cr.destino.k !== INSTAGRAM ? embudos.find((e) => e.id === cr.destino.k) : null;
  const ed = emb ? edicionDe(cr.primer, cr.ultimo, eds.filter((e) => e.embudo_id === emb.id)) : null;
  const act = a0.cuenta.replace("act_", "");
  return (
    <aside className="an-ficha" aria-label={cr.nombre}>
      <div className="mp-panel-cab"><b>{cr.nombre}</b><button className="btn ghost" type="button" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
      <div className={"an-veredicto v-" + cr.v.k}><b>{cr.v.k === "ganador" ? "🏆 Ganador" : cr.v.k === "promete" ? "👍 Promete" : cr.v.t}</b>{cr.v.por.map((p) => <span key={p}>{p}</span>)}</div>
      {cr.img && <img className="an-grande" src={cr.img} alt="" />}
      {a0.texto && <p className="an-texto">{a0.texto}</p>}
      {a0.url_destino && <p className="meta">Lleva a <a href={a0.url_destino} target="_blank" rel="noreferrer">{a0.url_destino.replace(/^https?:\/\//, "").slice(0, 60)}</a></p>}
      <div className="an-kpis an-kpis-s">
        <Kpi t="Inversión" v={eur(cr.c.gasto)} />
        {cr.seguidores ? <Kpi t="Seguidores" v={num(cr.c.seguidores)} s={`${eur(r.cps)} cada uno`} /> : <Kpi t="Registros" v={num(cr.c.leads || cr.c.registros_meta)} s={`CPL ${eur(r.cpl)}`} />}
        <Kpi t="Agendas" v={num(cr.c.agendas)} s={eur(r.cpa) + " cada una"} />
        <Kpi t="Llamadas hechas" v={num(cr.c.realizadas)} s={eur(r.cpr) + " cada una"} />
        <Kpi t="Ventas" v={num(cr.c.ventas)} s={`CAC ${eur(r.cac)}`} />
        <Kpi t="ROAS" v={xx(r.roas)} s={eur(cr.c.importe) + " vendido"} />
      </div>
      <p className="meta">CTR {pct(r.ctr)} · CPM {eur(r.cpm)} · encendido {fecha(cr.primer)} → {cr.activa ? "hoy" : `apagado el ${fecha(cr.ultimo)}`}{ed ? ` · ${emb!.nombre} ${ed.nombre}` : ""}</p>

      <label>Embudo
        <select value={cr.destino.como === "a mano" ? cr.destino.k : "auto"} disabled={!editor} onChange={(e) => asignar(cr.ads.map((a) => a.ad_id), e.target.value)}>
          <option value="auto">{cr.destino.ico} {cr.destino.t}{cr.destino.como && cr.destino.como !== "a mano" ? ` (automático, por ${cr.destino.como})` : ""}</option>
          {opcionesDestino.map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}
        </select>
      </label>
      <label>Ángulo
        <input type="text" value={angulo} disabled={!editor} onChange={(e) => setAngulo(e.target.value)}
          onBlur={() => { if (angulo !== cr.angulo) guardarAnuncios(eid, cr.ads.map((a) => a.ad_id), { angulo: angulo.trim() || null }).catch(() => {}); }} />
      </label>

      <h3>Dónde está ({cr.ads.length})</h3>
      {cr.ads.map((a) => {
        const x = porAd.get(a.ad_id) ?? CERO;
        return (
          <div key={a.ad_id} className="an-donde">
            {editor ? <button type="button" className={"an-int" + (a.estado === "ACTIVE" ? " on" : "")} role="switch" aria-checked={a.estado === "ACTIVE"} title="Encender o apagar en Meta"
              onClick={() => enMeta("estado", { id: a.ad_id, estado: a.estado === "ACTIVE" ? "PAUSED" : "ACTIVE" }, a.estado === "ACTIVE" ? "Apagado en Meta" : "Encendido en Meta")}><span /></button> : null}
            <span><b>{a.conjunto}</b><span className="meta"> · {a.campana}</span><br /><span className="meta">{ESTADO[a.estado_real ?? ""] ?? a.estado_real} · {eur(x.gasto)} · {fecha(a.primer_dia)} → {activo(a) ? "hoy" : fecha(a.ultimo_dia)}</span></span>
            <a className="btn ghost small" href={`https://adsmanager.facebook.com/adsmanager/manage/ads?act=${act}&selected_ad_ids=${a.ad_id}`} target="_blank" rel="noreferrer" title="Abrir en el Administrador de anuncios">↗</a>
          </div>
        );
      })}
      {editor && (
        <div className="bar">
          <button className="btn" type="button" onClick={() => enMeta("duplicar", { id: a0.ad_id, nivel: "ad" }, "Duplicado en Meta (queda apagado para que lo revises)")}>⧉ Duplicar para reutilizarlo</button>
        </div>
      )}

      <h3>Personas que vienen de este anuncio</h3>
      {personas === null ? <p className="meta">Cargando…</p> : personas.length === 0 ? (
        <p className="meta">Aún no hay personas del CRM con este anuncio. Se enlazan cuando el lead llega con la UTM del anuncio o el closer lo apunta al cerrar.</p>
      ) : (
        <ul className="an-personas">
          {personas.map((p) => (
            <li key={p.id}><Link href={`/crm/persona/${p.id}`}>{p.nombre || "Sin nombre"}</Link>
              <span className="meta">{p.venta_at ? `💶 cliente · ${eur(p.importe)}` : p.llamada_at ? "📞 llamada" : p.etapa ?? ""}</span></li>
          ))}
        </ul>
      )}
    </aside>
  );
}
