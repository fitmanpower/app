"use client";
// Vista de calendario al estilo Google Calendar: día / semana / mes, ocupa toda la pantalla sin scroll,
// línea de «ahora», bloques de color por calendario y ficha de la cita al pulsar.
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { cambiarCita, leerAgendas, leerCitas, leerEquipo } from "../datos";
import { ESTADOS_CITA, type Agenda, type Cita, type Persona } from "../logica";

type Modo = "dia" | "semana" | "mes";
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
  const { sesion, editor, aviso } = useMarketing();
  const [modo, setModo] = useState<Modo>("semana");
  const [ref, setRef] = useState(() => new Date());
  const [citas, setCitas] = useState<Cita[] | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [quien, setQuien] = useState("");
  const [sel, setSel] = useState<Cita | null>(null);
  const [ahora, setAhora] = useState(() => new Date());
  const [desde, hasta] = useMemo(() => rango(modo, ref), [modo, ref]);

  useEffect(() => { const t = setInterval(() => setAhora(new Date()), 60e3); return () => clearInterval(t); }, []);
  useEffect(() => {
    Promise.all([leerCitas(sesion.empresaId, desde.toISOString(), hasta.toISOString()), leerAgendas(sesion.empresaId), leerEquipo(sesion.empresaId)])
      .then(([c, a, e]) => { setCitas(c); setAgendas(a); setEquipo(e); }, (e) => aviso("No se pudieron leer las citas: " + e.message));
  }, [sesion.empresaId, desde, hasta, aviso]);

  const color = (aid: string | null) => { const i = agendas.findIndex((x) => x.id === aid); return (i >= 0 && agendas[i].color) || COLORES[Math.max(0, i) % COLORES.length]; };
  const visibles = (citas ?? []).filter((c) => (!quien || c.equipo_id === quien) && c.estado !== "cancelada" && c.estado !== "reagendada");
  const delDia = (d: Date) => visibles.filter((c) => new Date(c.inicio).toDateString() === d.toDateString());
  const hoy = ahora.toDateString();

  // Horas visibles: de 8 a 22 como mínimo, ampliadas si hay citas fuera. Se reparten en toda la altura (sin scroll).
  let H0 = 8, H1 = 22;
  {
    let a = 8, b = 22;
    for (const c of visibles) { const i = new Date(c.inicio), f = new Date(c.fin); a = Math.min(a, i.getHours()); b = Math.max(b, f.getHours() + (f.getMinutes() ? 1 : 0)); }
    H0 = a; H1 = Math.min(24, b);
  }
  const pct = (d: Date) => ((d.getHours() + d.getMinutes() / 60 - H0) / (H1 - H0)) * 100;

  const mover = (n: number) => { setSel(null); setRef((r) => modo === "mes" ? new Date(r.getFullYear(), r.getMonth() + n, 1) : sumar(r, n * (modo === "dia" ? 1 : 7))); };
  const titulo = modo === "mes" || modo === "semana"
    ? cap(ref.toLocaleDateString("es-ES", { month: "long", year: "numeric" }))
    : cap(ref.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
  const dias = modo === "dia" ? [inicioDia(ref)] : Array.from({ length: 7 }, (_, i) => sumar(desde, i));

  const estado = async (c: Cita, e: string) => {
    try { await cambiarCita(c.id, { estado: e }); setCitas((cs) => cs!.map((x) => (x.id === c.id ? { ...x, estado: e } : x))); setSel({ ...c, estado: e }); }
    catch (err) { aviso("No se pudo cambiar: " + (err as Error).message); }
  };

  const evento = (c: Cita, estilo: React.CSSProperties, compacto = false) => (
    <button type="button" key={c.id} className={"gc-ev" + (c.cualifica === false ? " no" : "") + (compacto ? " mini" : "")}
      style={{ ...estilo, background: color(c.agenda_id), color: claro(color(c.agenda_id)) ? "#1d1d1d" : "#fff" }} onClick={(e) => { e.stopPropagation(); setSel(c); }}
      title={`${c.nombre ?? "Sin nombre"} · ${horaTxt(c.inicio)}`}>
      {compacto ? <><i style={{ background: color(c.agenda_id) }} />{horaTxt(c.inicio)} <b>{c.nombre ?? "Sin nombre"}</b></>
        : <><b>{c.cualifica === false ? "⚠ " : ""}{c.nombre ?? "Sin nombre"}</b><span>, {horaTxt(c.inicio)} – {horaTxt(c.fin)}</span></>}
    </button>
  );

  return (
    <div className="gc">
      <div className="gc-bar">
        <button type="button" className="gc-hoy" onClick={() => { setRef(new Date()); setSel(null); }}>Hoy</button>
        <button type="button" className="gc-fl" aria-label="Anterior" onClick={() => mover(-1)}>‹</button>
        <button type="button" className="gc-fl" aria-label="Siguiente" onClick={() => mover(1)}>›</button>
        <h2 className="gc-tit">{titulo}</h2>
        <select className="gc-sel" value={quien} onChange={(e) => setQuien(e.target.value)} aria-label="Filtrar por closer">
          <option value="">Todos los closers</option>
          {equipo.filter((p) => p.roles.includes("closer")).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
        <div className="gc-modos">
          {(["dia", "semana", "mes"] as Modo[]).map((m) => <button type="button" key={m} className={modo === m ? "on" : ""} onClick={() => { setModo(m); setSel(null); }}>{m === "dia" ? "Día" : m === "semana" ? "Semana" : "Mes"}</button>)}
        </div>
      </div>

      {modo !== "mes" ? (
        <div className="gc-rej" style={{ gridTemplateColumns: `56px repeat(${dias.length}, 1fr)` }}>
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
              {delDia(d).map((c) => {
                const i = new Date(c.inicio), f = new Date(c.fin);
                return evento(c, { top: `${pct(i)}%`, height: `calc(${pct(f) - pct(i)}% - 2px)` });
              })}
              {d.toDateString() === hoy && pct(ahora) >= 0 && pct(ahora) <= 100 && <div className="gc-ahora" style={{ top: `${pct(ahora)}%` }} />}
            </div>
          ))}
        </div>
      ) : (
        <div className="gc-mes">
          {["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"].map((d) => <div key={d} className="gc-mes-cab">{d}</div>)}
          {Array.from({ length: 42 }, (_, i) => sumar(desde, i)).map((d) => {
            const lista = delDia(d);
            return (
              <div key={d.toISOString()} className={"gc-mes-dia" + (d.getMonth() !== ref.getMonth() ? " fuera" : "")}>
                <button type="button" className={"gc-mes-n" + (d.toDateString() === hoy ? " hoy" : "")} onClick={() => { setRef(d); setModo("dia"); }}>{d.getDate()}</button>
                {lista.slice(0, 3).map((c) => evento(c, {}, true))}
                {lista.length > 3 && <button type="button" className="gc-mas" onClick={() => { setRef(d); setModo("dia"); }}>{lista.length - 3} más</button>}
              </div>
            );
          })}
        </div>
      )}

      {sel && (
        <div className="gc-velo" onClick={() => setSel(null)}>
          <aside className="gc-ficha" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="gc-cerrar" aria-label="Cerrar" onClick={() => setSel(null)}>×</button>
            <div className="gc-ficha-t"><i style={{ background: color(sel.agenda_id) }} /><h3>{sel.nombre ?? "Sin nombre"}</h3></div>
            <p className="meta">{cap(new Date(sel.inicio).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }))} · {horaTxt(sel.inicio)} – {horaTxt(sel.fin)}</p>
            <p className="meta">{agendas.find((a) => a.id === sel.agenda_id)?.nombre ?? "—"}</p>
            <p className="meta">Closer: <b>{equipo.find((p) => p.id === sel.equipo_id)?.nombre ?? "—"}</b>{sel.setter ? ` · Setter: ${sel.setter}` : ""}</p>
            <p><span className="pill" style={{ color: ESTADOS_CITA.find((x) => x.k === sel.estado)?.color }}>{ESTADOS_CITA.find((x) => x.k === sel.estado)?.t ?? sel.estado}</span></p>
            {sel.motivos.length > 0 && <p className="err">No cualifica: {sel.motivos.join(" · ")}</p>}
            <p className="meta">{[sel.email, sel.telefono, sel.instagram && `IG ${sel.instagram}`].filter(Boolean).join(" · ")}</p>
            {sel.meet_url && <p><a className="btn primary" href={sel.meet_url} target="_blank" rel="noreferrer">Unirse con Google Meet</a></p>}
            <dl>{sel.respuestas.map((r) => <div key={r.id}><dt>{r.titulo}</dt><dd>{Array.isArray(r.valor) ? r.valor.join(", ") : r.valor || "—"}</dd></div>)}</dl>
            {editor && <div className="bar">{ESTADOS_CITA.filter((x) => x.k !== sel.estado && x.k !== "reagendada").map((x) => <button key={x.k} type="button" className="btn" onClick={() => estado(sel, x.k)}>{x.t}</button>)}</div>}
          </aside>
        </div>
      )}
    </div>
  );
}
