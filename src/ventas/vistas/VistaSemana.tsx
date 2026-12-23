"use client";
// Vista de calendario al estilo Google Calendar: día / semana / mes. Ocupa toda la pantalla; cada hora tiene un alto mínimo
// para que se lean los nombres y, si no cabe el día entero, se desplaza por dentro (los días quedan fijos arriba),
// línea de «ahora», bloques de color por calendario y ficha de la cita al pulsar.
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { leerAgendas, leerCitas, leerEquipo, revisarCalendario, type Revision } from "../datos";
import { carriles } from "../carriles";
import { aUtc, franjasDia, type Agenda, type Cita, type HuecoRevisado, type Persona } from "../logica";
import { conVideo, tipoCita, tipoInfo } from "../tipos";
import { ChipsTipo, Filtros, estadoVisto, pasaFiltros, useFiltros, useGrabs, verBloqueos } from "./Filtros";
import { FichaCita, faltasLlamada } from "./FichaCita";
import { VerGrabacion } from "./VerGrabacion";
import { Leyenda } from "./Leyenda";
import { NuevaLlamada } from "./NuevaLlamada";

/** Bloqueo: hora ocupada en el Google Calendar de un closer, o día que ha cerrado. */
type Bloqueo = { equipo_id: string; inicio: string; fin: string; tipo: "google" | "cerrado" };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type Modo = "dia" | "semana" | "mes";
/** Alto mínimo de una hora, en píxeles. */
const ALTO_HORA = 54;
const COLORES = ["#f9b900", "#039be5", "#33b679", "#8e24aa", "#e67c73", "#f4511e", "#3f51b5", "#616161"];
const inicioDia = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const lunesDe = (d: Date) => { const x = inicioDia(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const sumar = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const horaTxt = (d: string | Date) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const claro = (hex: string) => { const n = parseInt(hex.replace("#", "").slice(0, 6), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 160; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function rango(modo: Modo, ref: Date): [Date, Date] {
  if (modo === "dia") return [inicioDia(ref), sumar(inicioDia(ref), 1)];
  if (modo === "semana") return [lunesDe(ref), sumar(lunesDe(ref), 7)];
  const primero = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const ini = lunesDe(primero);
  return [ini, sumar(ini, 42)];
}

export function VistaSemana() {
  const { sesion, aviso } = useMarketing();
  const [modo, setModo] = useState<Modo>(() => (typeof window !== "undefined" && window.innerWidth < 700 ? "dia" : "semana"));
  const [ref, setRef] = useState(() => new Date());
  const [citas, setCitas] = useState<Cita[] | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [f, setF] = useFiltros();
  const grabs = useGrabs(citas);
  const quien = f.quien;
  const [verFiltros, setVerFiltros] = useState(false);
  const rej = useRef<HTMLDivElement>(null);
  const colocado = useRef("");
  const [verDisp, setVerDisp] = useState(false);
  const [sel, setSel] = useState<Cita | null>(null);
  const [nueva, setNueva] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const [google, setGoogle] = useState<Bloqueo[]>([]);
  const [ahora, setAhora] = useState(() => new Date());
  const [desde, hasta] = useMemo(() => rango(modo, ref), [modo, ref]);
  // «Ver huecos de»: un calendario (o uno de sus enlaces) y, en cada hora, qué closer está libre, ocupado o sin abrir.
  const [verHuecos, setVerHuecos] = useState("");
  const [rev, setRev] = useState<{ k: string; r: Revision | null; error?: string } | null>(null);
  const claveRev = verHuecos ? `${verHuecos}|${iso(desde)}|${iso(hasta)}` : "";

  useEffect(() => { const t = setInterval(() => setAhora(new Date()), 60e3); return () => clearInterval(t); }, []);
  useEffect(() => {
    Promise.all([leerCitas(sesion.empresaId, desde.toISOString(), hasta.toISOString()), leerAgendas(sesion.empresaId), leerEquipo(sesion.empresaId)])
      .then(([c, a, e]) => { setCitas(c); setAgendas(a); setEquipo(e); }, (e) => aviso("No se pudieron leer las citas: " + e.message));
    // Horas ocupadas en el Google Calendar de cada closer conectado.
    supabase().functions.invoke("mkt-conexiones?accion=ocupado", { body: { empresa: sesion.empresaId, desde: desde.toISOString(), hasta: hasta.toISOString() } })
      .then(({ data }) => setGoogle(((data as { ocupado?: Omit<Bloqueo, "tipo">[] } | null)?.ocupado ?? []).map((o) => ({ ...o, tipo: "google" as const }))), () => setGoogle([]));
  }, [sesion.empresaId, desde, hasta, aviso, recarga]);

  useEffect(() => {
    if (!claveRev) return;
    const [aid, enl] = verHuecos.split("|");
    const dias = Math.min(42, Math.round((hasta.getTime() - desde.getTime()) / 864e5) + 1);
    let vivo = true;
    revisarCalendario(sesion.empresaId, aid, enl || null, dias, iso(desde))
      .then((r) => { if (vivo) setRev({ k: claveRev, r }); }, (e) => { if (vivo) setRev({ k: claveRev, r: null, error: (e as Error).message }); });
    return () => { vivo = false; };
  }, [claveRev, verHuecos, desde, hasta, sesion.empresaId]);
  const revision = rev && rev.k === claveRev ? rev : null;
  const cargandoHuecos = !!claveRev && !revision;
  // Horas que se ven: las que algún closer tiene abiertas (las demás no aportan) y que no han pasado.
  const huecosDia = (d: Date): HuecoRevisado[] => !revision?.r ? [] : revision.r.dias.flatMap((x) => x.horas)
    .filter((h) => new Date(h.inicio).toDateString() === d.toDateString() && h.motivo !== "Ya ha pasado" && (h.libre || h.detalle.some((x) => x.estado !== "cerrado")));
  const durHueco = revision?.r?.reglas.duracion_min ?? 60;

  const color = (aid: string | null) => { const i = agendas.findIndex((x) => x.id === aid); return (i >= 0 && agendas[i].color) || COLORES[Math.max(0, i) % COLORES.length]; };
  const enPie = (citas ?? []).filter((c) => c.estado !== "reagendada");
  const visibles = enPie.filter((c) => pasaFiltros(f, c, agendas, grabs));
  const delDia = (d: Date) => visibles.filter((c) => new Date(c.inicio).toDateString() === d.toDateString());
  const nombre = (id: string) => equipo.find((p) => p.id === id)?.nombre.split(" ")[0] ?? "";
  // Bloqueos: lo ocupado en Google que no es una llamada de la app, y los días cerrados (excepción sin horas).
  const bloqueos: Bloqueo[] = [
    ...google.filter((g) => !(citas ?? []).some((c) => c.equipo_id === g.equipo_id && Date.parse(c.inicio) === Date.parse(g.inicio) && Date.parse(c.fin) === Date.parse(g.fin))),
    ...equipo.filter((p) => p.activo && p.roles.includes("closer")).flatMap((p) => (p.excepciones ?? []).filter((x) => !x.franjas?.length).map((x) => ({ equipo_id: p.id, inicio: x.fecha, fin: x.fecha, tipo: "cerrado" as const }))),
  ].filter((b) => verBloqueos(f) && (!quien.length || quien.includes(b.equipo_id)));
  const bloqDia = (d: Date) => bloqueos.filter((b) => (b.tipo === "cerrado" ? b.inicio === iso(d) : new Date(b.inicio).toDateString() === d.toDateString()));
  const hoy = ahora.toDateString();
  // Disponibilidad: las franjas de trabajo de cada closer activo (horario semanal o día abierto a mano), en la hora de este navegador.
  const closersDisp = equipo.filter((p) => p.activo && p.roles.includes("closer") && (!quien.length || quien.includes(p.id)));
  const dispDia = (d: Date) => !verDisp ? [] : closersDisp.flatMap((p, n) => franjasDia(p, iso(d)).map(([a, b]) => ({ p, n, ini: aUtc(iso(d), a, p.zona), fin: aUtc(iso(d), b, p.zona) })));

  // Horas visibles: de 8 a 22 como mínimo, ampliadas si hay citas fuera. Se reparten en toda la altura (sin scroll).
  let H0 = 8, H1 = 22;
  {
    let a = 8, b = 22;
    const tramos = [...visibles.map((c) => [new Date(c.inicio), new Date(c.fin)]), ...(modo === "mes" ? [] : (modo === "dia" ? [inicioDia(ref)] : Array.from({ length: 7 }, (_, i) => sumar(desde, i))).flatMap((d) => [...dispDia(d).map((x) => [x.ini, x.fin]), ...huecosDia(d).map((h) => [new Date(h.inicio), new Date(Date.parse(h.inicio) + durHueco * 60e3)])]))];
    for (const [i, fi] of tramos) { a = Math.min(a, i.getHours()); b = Math.max(b, fi.getHours() + (fi.getMinutes() ? 1 : 0)); }
    H0 = a; H1 = Math.min(24, b);
  }
  const pct = (d: Date) => ((d.getHours() + d.getMinutes() / 60 - H0) / (H1 - H0)) * 100;

  // Al abrir o cambiar de día o semana se coloca en la hora útil: poco antes de ahora si se ve hoy; si no, en la primera llamada.
  const clave = `${modo}|${iso(desde)}`;
  const primera = Math.min(...visibles.map((c) => new Date(c.inicio).getHours()), 24);
  const objetivo = ahora >= desde && ahora < hasta ? ahora.getHours() - 2 : primera < 24 ? primera : 9;
  useEffect(() => {
    const caja = rej.current;
    if (!citas || colocado.current === clave || !caja) return;
    colocado.current = clave;
    if (modo === "mes") {
      // En el mes, la semana de hoy (si se ve) queda a la vista con la anterior encima.
      const dia = caja.querySelector(".gc-mes-n.hoy")?.parentElement;
      caja.scrollTop = dia ? Math.max(0, dia.getBoundingClientRect().top - caja.getBoundingClientRect().top - dia.offsetHeight - 30) : 0;
      return;
    }
    caja.scrollTop = Math.max(0, (objetivo - H0) * ALTO_HORA - 10);
  }, [citas, modo, clave, objetivo, H0]);

  const nFiltros = f.origen.length + f.quien.length + f.estado.length + (verDisp ? 1 : 0) + (verHuecos ? 1 : 0);
  const mover = (n: number) => { setSel(null); setRef((r) => modo === "mes" ? new Date(r.getFullYear(), r.getMonth() + n, 1) : sumar(r, n * (modo === "dia" ? 1 : 7))); };
  const titulo = modo === "mes" || modo === "semana"
    ? cap(ref.toLocaleDateString("es-ES", { month: "long", year: "numeric" }))
    : cap(ref.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
  const dias = modo === "dia" ? [inicioDia(ref)] : Array.from({ length: 7 }, (_, i) => sumar(desde, i));

  // Cambios hechos en la ficha: si la llamada se mueve fuera del rango visible, deja de verse aquí.
  const cambio = (n: Cita) => setCitas((cs) => cs!.map((x) => (x.id === n.id ? n : x)));

  // Las de venta van en color lleno (el de su estado) y la raya de la izquierda es el color del calendario.
  // El resto va en fondo claro con el color de su tipo (contratación, equipo…) y solo dice si está pendiente o realizada.
  const evento = (c: Cita, estilo: React.CSSProperties, compacto = false) => {
    const g = grabs.get(c.id), k = tipoCita(c, agendas, g), t = tipoInfo(k), venta = k === "leads", e = estadoVisto(c, k);
    const fl = faltasLlamada(c, agendas, g);
    const rec = conVideo(g);
    const corta = !compacto && Date.parse(c.fin) - Date.parse(c.inicio) < 40 * 60e3;
    const boton = (
      <button type="button" key={c.id} className={"gc-ev" + (compacto ? " mini" : "") + (venta ? "" : " otra") + (e.t === "Cancelada" ? " tachada" : "") + (fl.length ? " con-falta" : "") + (rec ? " con-rec" : "") + (corta ? " corta" : "")}
        style={{ ...(compacto ? {} : estilo), ...(venta ? { background: e.color, color: compacto ? undefined : claro(e.color) ? "#1d1d1d" : "#fff", borderLeft: compacto ? undefined : `4px solid ${color(c.agenda_id)}` }
          : { "--tc": t.color, borderLeft: compacto ? undefined : `4px solid ${t.color}` }) } as React.CSSProperties} onClick={(ev) => { ev.stopPropagation(); setSel(c); }}
        title={`${t.t} · ${e.t} · ${c.nombre ?? "Sin nombre"} · ${horaTxt(c.inicio)}${fl.length ? " · ⚠ " + fl.map((f) => f.t).join(" · ") : ""}`}>
        {fl.length > 0 && <span className="gc-falta" aria-label={fl.map((f) => f.t).join(", ")}>!</span>}
        {compacto ? <><i style={{ background: venta ? e.color : t.color }} />{!venta && <span aria-hidden>{t.i}</span>}{horaTxt(c.inicio)} <b>{c.nombre ?? "Sin nombre"}</b><em className="gc-tag" style={{ color: e.color }}>{e.t}</em></>
          : <><b>{!venta && <span aria-hidden>{t.i} </span>}{c.nombre ?? "Sin nombre"}</b><small>{e.k === "s_realizada" ? "✓ " : ""}{e.t} · {horaTxt(c.inicio)}</small></>}
      </button>
    );
    if (!rec) return boton;
    // El botón de la grabación va encima de la llamada (un enlace no puede ir dentro de un botón).
    return compacto ? <div key={c.id} className="gc-ev-fila">{boton}<VerGrabacion g={g} corto className="gc-rec" /></div>
      : <Fragment key={c.id}>{boton}<VerGrabacion g={g} corto className={"gc-rec suelto" + (corta && fl.length && modo === "dia" ? " tras-falta" : "")} style={{ top: `calc(${estilo.top} + ${estilo.height} - 20px)`, right: `calc(100% - ${estilo.left} - ${estilo.width} + 3px)` }} /></Fragment>;
  };
  const bloque = (b: Bloqueo, i: number, estilo: React.CSSProperties, compacto = false) => (
    <div key={"b" + i} className={"gc-bloq" + (b.tipo === "cerrado" ? " cerrado" : "") + (compacto ? " mini" : "")} style={estilo}
      onClick={() => aviso(b.tipo === "cerrado" ? "Día cerrado: no es una llamada" : "Es una hora ocupada en Google Calendar, no una llamada de la app: aquí no se puede rellenar")}
      title={b.tipo === "cerrado" ? `${nombre(b.equipo_id)}: día cerrado` : `${nombre(b.equipo_id)}: ocupado en Google Calendar · ${horaTxt(b.inicio)} – ${horaTxt(b.fin)}`}>
      <em className="gc-tag">Bloqueo</em>{nombre(b.equipo_id)}{b.tipo === "cerrado" ? " · día cerrado" : compacto ? ` ${horaTxt(b.inicio)}` : ` · ${horaTxt(b.inicio)} – ${horaTxt(b.fin)}`}
    </div>
  );

  // Un hueco del calendario elegido: verde si se puede reservar; dentro, cada closer con su estado.
  const hueco = (h: HuecoRevisado, estilo: React.CSSProperties) => {
    const per = h.detalle.length ? h.detalle : h.libres.map((id) => ({ equipo_id: id, motivo: "Libre", estado: "libre" as const }));
    const titulo = `${horaTxt(h.inicio)} · ${h.libre ? "Se puede reservar" : "No se ofrece: " + h.motivo}\n` + per.map((x) => `${nombre(x.equipo_id) || "Closer"}: ${x.estado === "libre" ? (h.libre && h.libres.includes(x.equipo_id) ? "libre" : x.motivo) : x.motivo}`).join("\n");
    return (
      <div key={"h" + h.inicio} className={"gc-hu" + (h.libre ? " libre" : "")} style={estilo} title={titulo}>
        <span className="gc-hu-h">{horaTxt(h.inicio)}{!h.libre && <em> · {h.motivo}</em>}</span>
        {per.map((x) => {
          const e = x.estado === "libre" && h.libre && h.libres.includes(x.equipo_id) ? "libre" : x.estado === "libre" ? "cerrado" : x.estado ?? "cerrado";
          return <span key={x.equipo_id} className="gc-hu-p"><b className={"gc-hu-c " + e}>{e === "libre" ? "✓" : e === "ocupado" ? "●" : "–"}</b>{nombre(x.equipo_id) || "?"}</span>;
        })}
      </div>
    );
  };

  return (
    <div className="gc">
      <div className="gc-bar">
        <button type="button" className="gc-hoy" onClick={() => { setRef(new Date()); setSel(null); }}>Hoy</button>
        <button type="button" className="gc-fl" aria-label="Anterior" onClick={() => mover(-1)}>‹</button>
        <button type="button" className="gc-fl" aria-label="Siguiente" onClick={() => mover(1)}>›</button>
        <h2 className="gc-tit">{titulo}</h2>
        <span className="gc-hueco" />
        <button type="button" className={"gc-sel gc-filtrar" + (nFiltros ? " on" : "")} aria-expanded={verFiltros} onClick={() => setVerFiltros((v) => !v)}>Filtros{nFiltros ? <b>{nFiltros}</b> : null} {verFiltros ? "▴" : "▾"}</button>
        <div className="gc-modos">
          {(["dia", "semana", "mes"] as Modo[]).map((m) => <button type="button" key={m} className={modo === m ? "on" : ""} onClick={() => { setModo(m); setSel(null); }}>{m === "dia" ? "Día" : m === "semana" ? "Semana" : "Mes"}</button>)}
        </div>
        <button type="button" className="btn primary gc-nueva" onClick={() => setNueva(true)}>＋ Llamada</button>
      </div>

      {verFiltros && <div className="gc-mas-filtros">
        <Filtros f={f} setF={setF} agendas={agendas} equipo={equipo} conBloqueo />
        <label className={"gc-sel gc-disp" + (verDisp ? " on" : "")} title="Ver las franjas horarias en las que trabaja cada closer">
          <input type="checkbox" checked={verDisp} onChange={(e) => setVerDisp(e.target.checked)} /> Disponibilidad
        </label>
        <select className={"gc-sel gc-huecos-sel" + (verHuecos ? " on" : "")} value={verHuecos} onChange={(e) => setVerHuecos(e.target.value)}
          title="Elige un calendario para ver sus huecos y qué closer está libre, ocupado o sin abrir en cada uno">
          <option value="">Ver huecos de…</option>
          {agendas.filter((a) => a.activo).map((a) => [
            <option key={a.id} value={a.id}>{a.nombre}</option>,
            ...(a.enlaces ?? []).filter((e) => e.activo !== false).map((e) => <option key={a.id + e.slug} value={`${a.id}|${e.slug}`}>{"\u00a0\u00a0"}{a.nombre} · {e.nombre}</option>),
          ])}
        </select>
        {nFiltros > 0 && <button type="button" className="gc-quitar" onClick={() => { setF({ ...f, origen: [], quien: [], estado: [] }); setVerDisp(false); setVerHuecos(""); }}>Quitar filtros</button>}
      </div>}

      <div className="gc-fila2">
        <ChipsTipo f={f} setF={setF} citas={enPie} agendas={agendas} grabs={grabs} />
        <Leyenda calendario />
      </div>
      {verHuecos && <div className="gc-ley">
        {verHuecos && <span className="gc-ley-hu">
          {cargandoHuecos ? "Buscando huecos…" : revision?.error ? `No se pudieron leer los huecos: ${revision.error}` : <>
            <i className="gc-ley-libre" />Hueco que se puede reservar <i className="gc-ley-nolibre" />Hora que no se ofrece
            <b className="gc-hu-c libre">✓</b>libre <b className="gc-hu-c ocupado">●</b>ocupado <b className="gc-hu-c cerrado">–</b>sin abrir</>}
        </span>}
      </div>}

      {modo !== "mes" ? (
        <div key="horas" className="gc-rej" ref={rej} style={{ gridTemplateColumns: `52px repeat(${dias.length}, minmax(${modo === "dia" ? 0 : 104}px, 1fr))`, gridTemplateRows: `auto minmax(${(H1 - H0) * ALTO_HORA}px, 1fr)` }}>
          <div className="gc-esq" />
          {dias.map((d) => (
            <div key={"c" + d.toISOString()} className={"gc-cab" + (d.toDateString() === hoy ? " hoy" : "")}>
              <span>{d.toLocaleDateString("es-ES", { weekday: "short" }).replace(".", "").toUpperCase()}</span>
              <button type="button" onClick={() => { setRef(d); setModo("dia"); }}>{d.getDate()}</button>
            </div>
          ))}
          <div className="gc-horas">
            {Array.from({ length: H1 - H0 }, (_, i) => <div key={i} style={{ top: `${(i / (H1 - H0)) * 100}%` }}>{i ? `${String(H0 + i).padStart(2, "0")}:00` : ""}</div>)}
          </div>
          {dias.map((d) => (
            <div key={d.toISOString()} className="gc-col" style={{ backgroundSize: `100% ${100 / (H1 - H0)}%` }}>
              {dispDia(d).map((x, i) => {
                const top = Math.max(0, pct(x.ini)), bot = Math.min(100, x.ini.toDateString() === x.fin.toDateString() ? pct(x.fin) : 100), w = 100 / closersDisp.length;
                return bot > top ? (
                  <div key={"d" + i} className="gc-disp-bl" style={{ top: `${top}%`, height: `${bot - top}%`, left: `${x.n * w}%`, width: `${w}%` }}
                    title={`${x.p.nombre}: disponible ${horaTxt(x.ini)} – ${horaTxt(x.fin)}`}>{nombre(x.p.id)}</div>
                ) : null;
              })}
              {huecosDia(d).map((h) => {
                const i = new Date(h.inicio), f = new Date(i.getTime() + durHueco * 60e3);
                const top = Math.max(0, pct(i)), bot = Math.min(100, pct(f));
                return bot > top ? hueco(h, { top: `${top}%`, height: `calc(${bot - top}% - 2px)` }) : null;
              })}
              {bloqDia(d).map((b, i) => {
                if (b.tipo === "cerrado") return bloque(b, i, { top: `${i * 24}px`, height: "22px" });
                const ini = new Date(b.inicio), fin = new Date(b.fin);
                const top = Math.max(0, pct(ini)), bot = Math.min(100, ini.toDateString() === fin.toDateString() ? pct(fin) : 100);
                return bot > top ? bloque(b, i, { top: `${top}%`, height: `calc(${bot - top}% - 2px)` }) : null;
              })}
              {(() => {
                const lista = delDia(d), car = carriles(lista);
                return lista.map((c) => {
                  const i = new Date(c.inicio), f = new Date(c.fin), { c: k, n } = car.get(c.id)!;
                  return evento(c, { top: `${pct(i)}%`, height: `max(calc(${pct(f) - pct(i)}% - 2px), 22px)`, left: `calc(${(k * 100) / n}% + 2px)`, width: `calc(${100 / n}% - ${n > 1 ? 3 : 6}px)` });
                });
              })()}
              {d.toDateString() === hoy && pct(ahora) >= 0 && pct(ahora) <= 100 && <div className="gc-ahora" style={{ top: `${pct(ahora)}%` }} />}
            </div>
          ))}
        </div>
      ) : (
        <div key="mes" className="gc-mes" ref={rej}>
          {["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"].map((d) => <div key={d} className="gc-mes-cab">{d}</div>)}
          {Array.from({ length: 42 }, (_, i) => sumar(desde, i)).map((d) => {
            const lista = delDia(d), bl = bloqDia(d);
            return (
              <div key={d.toISOString()} className={"gc-mes-dia" + (d.getMonth() !== ref.getMonth() ? " fuera" : "")}>
                <button type="button" className={"gc-mes-n" + (d.toDateString() === hoy ? " hoy" : "")} onClick={() => { setRef(d); setModo("dia"); }}>{d.getDate()}</button>
                {dispDia(d).length > 0 && <div className="gc-disp-mes" title={dispDia(d).map((x) => `${x.p.nombre}: ${horaTxt(x.ini)} – ${horaTxt(x.fin)}`).join("\n")}>
                  {closersDisp.filter((p) => dispDia(d).some((x) => x.p.id === p.id)).map((p) => nombre(p.id)).join(", ")} disponible</div>}
                {verHuecos && revision?.r && (() => {
                  const hs = huecosDia(d), n = hs.filter((h) => h.libre).length;
                  return hs.length ? <button type="button" className={"gc-hu-mes" + (n ? "" : " no")} onClick={() => { setRef(d); setModo("dia"); }}
                    title={hs.map((h) => `${horaTxt(h.inicio)} ${h.libre ? "libre" : "· " + h.motivo}`).join("\n")}>{n ? `${n} hueco${n === 1 ? "" : "s"} libre${n === 1 ? "" : "s"}` : "Sin huecos"}</button> : null;
                })()}
                {lista.slice(0, 3).map((c) => evento(c, {}, true))}
                {bl.slice(0, Math.max(0, 3 - lista.length)).map((b, i) => bloque(b, i, {}, true))}
                {lista.length + bl.length > 3 && <button type="button" className="gc-mas" onClick={() => { setRef(d); setModo("dia"); }}>{lista.length + bl.length - 3} más</button>}
              </div>
            );
          })}
        </div>
      )}

      {nueva && <NuevaLlamada agendas={agendas} equipo={equipo} dia={modo === "dia" ? ref : undefined} onCerrar={() => setNueva(false)} onCreada={() => { setNueva(false); setRecarga((n) => n + 1); }} />}
      {sel && <FichaCita key={sel.id} cita={sel} agendas={agendas} equipo={equipo} onCerrar={() => setSel(null)} onCambio={cambio} />}
    </div>
  );
}
