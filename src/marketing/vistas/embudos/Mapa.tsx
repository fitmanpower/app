"use client";
// Mapa del embudo: los pasos de izquierda a derecha con sus caminos paralelos y condiciones, y en cada paso
// las cifras de la edición elegida. En «Editar» se añaden pasos con el «+», se conectan y se configura cada uno.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { calcular, fmt, semaforo, type Edicion, type Embudo, type Metrica, type Valor } from "../../embudos/logica";
import {
  colocar, crearPaso, CORTO, desdeBloques, metricasPaso, textoCuando, textoRepite,
  CONDICIONES, DIAS, PLATAFORMAS, TIPOS, type Cuando, type Flujo, type Paso, type Repite, type TipoPaso,
} from "../../embudos/flujo";
import "./mapa.css";

const W = 250, H = 158, GX = 36, GY = 64, PAD = 24;
type Calc = Map<string, Valor>;

const fCorta = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "sin fecha");

type Props = { emb: Embudo; eds: Edicion[]; editor: boolean; onGuardar: (f: Flujo) => Promise<void>; irATabla: () => void };

export function Mapa({ emb, eds, editor, onGuardar, irATabla }: Props) {
  const inicial = useMemo<Flujo>(() => emb.cfg?.flujo ?? desdeBloques(emb.cfg?.bloques ?? {}), [emb.cfg?.flujo, emb.cfg?.bloques]);
  const [f, setF] = useState<Flujo>(inicial);
  const [editando, setEditando] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null); // paso desde el que se añade («+»), o "inicio"
  const [guardando, setGuardando] = useState(false);
  const cambiado = JSON.stringify(f) !== JSON.stringify(inicial);

  // Edición que se ve: la última con fecha (o la elegida). «mediana» = lo normal de todas.
  const ordenadas = useMemo(() => [...eds].sort((a, b) => (b.fecha_clave ?? b.inicio ?? "").localeCompare(a.fecha_clave ?? a.inicio ?? "")), [eds]);
  const [edId, setEdId] = useState<string>(() => ordenadas[0]?.id ?? "");
  const calcs = useMemo(() => new Map(eds.map((e) => [e.id, calcular(emb.metricas, e)])), [eds, emb.metricas]);
  const calc: Calc | null = calcs.get(edId) ?? null;

  const pos = useMemo(() => colocar(f), [f]);
  // Primera clase de cada paso «Clase en directo», por orden de columnas: así cada tarjeta enseña sus clases.
  const primeraClase = useMemo(() => {
    const m = new Map<string, number>(); let n = 1;
    for (const p of [...f.pasos].filter((x) => x.tipo === "directo").sort((a, b) => (pos.col.get(a.id)! - pos.col.get(b.id)!) || (pos.fila.get(a.id)! - pos.fila.get(b.id)!))) {
      m.set(p.id, n); n += Math.max(1, Number(p.cfg.clases) || 1);
    }
    return m;
  }, [f.pasos, pos]);

  // De arriba abajo: cada nivel es una fila; los caminos paralelos van uno al lado del otro.
  const x = (id: string) => PAD + pos.fila.get(id)! * (W + GX);
  const y = (id: string) => PAD + pos.col.get(id)! * (H + GY);
  const ancho = PAD * 2 + pos.filas * W + (pos.filas - 1) * GX + 60;
  const alto = PAD * 2 + pos.cols * H + (pos.cols - 1) * GY + (editando ? 60 : 20);

  const cambiarPaso = (p: Paso) => setF({ ...f, pasos: f.pasos.map((q) => (q.id === p.id ? p : q)) });
  const quitarPaso = (id: string) => {
    // Lo que entraba al paso pasa a sus siguientes, para no romper el camino.
    const p = f.pasos.find((q) => q.id === id)!;
    setF({ ...f, pasos: f.pasos.filter((q) => q.id !== id).map((q) => ({ ...q, sal: q.sal.flatMap((s) => (s.a === id ? p.sal.map((ps) => ({ a: ps.a, t: s.t })) : [s])).filter((s, i, l) => s.a !== q.id && l.findIndex((o) => o.a === s.a) === i) })) });
    setSel(null);
  };
  const anadir = (desde: string | null, tipo: TipoPaso) => {
    const nuevo = crearPaso(tipo);
    if (tipo === "condicion") nuevo.sal = [];
    const pasos = f.pasos.map((q) => (q.id === desde ? { ...q, sal: [...q.sal, { a: nuevo.id, t: q.tipo === "condicion" ? (q.sal.length === 0 ? "Sí" : q.sal.length === 1 ? "No" : "") : undefined }] } : q));
    setF({ ...f, pasos: [...pasos, nuevo] });
    setMenu(null); setSel(nuevo.id);
  };

  const guardar = async () => {
    setGuardando(true);
    try { await onGuardar(f); setEditando(false); setSel(null); } finally { setGuardando(false); }
  };

  const paso = f.pasos.find((p) => p.id === sel) ?? null;

  return (
    <div className="mapa">
      <div className="bar">
        {!editando && eds.length > 0 && (
          <label className="meta" style={{ display: "flex", alignItems: "center", gap: 6 }}>Cifras de
            <select value={edId} onChange={(e) => setEdId(e.target.value)}>
              {ordenadas.map((e) => <option key={e.id} value={e.id}>{e.nombre} · {fCorta(e.fecha_clave ?? e.inicio)}</option>)}
            </select>
          </label>
        )}
        {!editando && eds.length === 0 && <span className="meta">Aún no hay ediciones: las cifras saldrán aquí en cuanto crees la primera en «Resultados».</span>}
        <span className="sp" />
        {!editando && <button className="btn ghost small" type="button" onClick={irATabla}>Ver tabla completa</button>}
        {editor && !editando && <button className="btn" type="button" onClick={() => setEditando(true)}>✏️ Editar el mapa</button>}
        {editando && (
          <>
            {cambiado && <span className="meta">Cambios sin guardar</span>}
            <button className="btn ghost" type="button" onClick={() => { setF(inicial); setEditando(false); setSel(null); }}>Cancelar</button>
            <button className="btn primary" type="button" disabled={!cambiado || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar mapa"}</button>
          </>
        )}
      </div>
      {editando && <p className="meta mapa-ayuda">Pulsa <b>+</b> debajo de un paso para añadir el siguiente. Pulsa <b>+</b> otra vez en el mismo paso y tendrás dos caminos a la vez (p. ej. WhatsApp y emails). Pulsa un paso para configurarlo.</p>}
      {editando && <Repeticion f={f} fecha={emb.fecha_clave_nombre} onCambio={setF} />}
      {!editando && textoRepEmbudo(f, emb.fecha_clave_nombre) && <p className="meta">{textoRepEmbudo(f, emb.fecha_clave_nombre)}</p>}

      <div className="mapa-lienzo" style={{ minHeight: f.pasos.length ? alto : 160 }}>
        <div style={{ position: "relative", width: ancho, height: alto, margin: "0 auto" }}>
          <svg className="mapa-flechas" width={ancho} height={alto} aria-hidden>
            <defs><marker id="mp-punta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor" /></marker></defs>
            {f.pasos.flatMap((p) => p.sal.filter((s) => pos.col.has(s.a)).map((s) => {
              const x1 = x(p.id) + W / 2, y1 = y(p.id) + H, x2 = x(s.a) + W / 2, y2 = y(s.a);
              const atras = y2 <= y1;
              const d = atras
                ? `M${x1} ${y1} C${x1} ${y1 + 50}, ${ancho - 14} ${y1 + 50}, ${ancho - 14} ${(y1 + y2) / 2} S${x2} ${y2 - 50}, ${x2} ${y2}`
                : `M${x1} ${y1} C${x1} ${y1 + GY / 2}, ${x2} ${y2 - GY / 2}, ${x2} ${y2}`;
              return (
                <g key={p.id + s.a}>
                  <path d={d} className={"mp-linea" + (p.tipo === "condicion" ? " cond" : "")} markerEnd="url(#mp-punta)" />
                  {s.t && (
                    <foreignObject x={atras ? ancho - 84 : (x1 + x2) / 2 - 70} y={atras ? (y1 + y2) / 2 - 13 : y2 - 34} width={140} height={26}>
                      <div className="mp-etq" title={s.t}>{s.t}</div>
                    </foreignObject>
                  )}
                </g>
              );
            }))}
          </svg>

          {f.pasos.map((p) => (
            <Tarjeta key={p.id} p={p} x={x(p.id)} y={y(p.id)} ms={emb.metricas} calc={calc} calcs={calcs} edId={edId}
              primera={primeraClase.get(p.id) ?? 1} fecha={emb.fecha_clave_nombre} editando={editando} activo={sel === p.id}
              onClick={() => (editando ? setSel(p.id) : setSel(sel === p.id ? null : p.id))}
              onMas={() => setMenu(menu === p.id ? null : p.id)} menuAbierto={menu === p.id} onElegir={(t) => anadir(p.id, t)} />
          ))}

          {f.pasos.length === 0 && (
            <div className="mapa-vacio">
              <p>El mapa está vacío.</p>
              {editor && <button className="btn primary" type="button" onClick={() => { setEditando(true); setMenu("inicio"); }}>+ Primer paso</button>}
              {menu === "inicio" && <MenuTipos onElegir={(t) => anadir(null, t)} />}
            </div>
          )}
        </div>
      </div>

      {editando && paso && (
        <PanelPaso key={paso.id} p={paso} f={f} emb={emb} onCambio={cambiarPaso} onQuitar={() => quitarPaso(paso.id)} onCerrar={() => setSel(null)} />
      )}
      {!editando && paso && <DetallePaso p={paso} emb={emb} calc={calc} primera={primeraClase.get(paso.id) ?? 1} onCerrar={() => setSel(null)} />}
    </div>
  );
}

function textoRepEmbudo(f: Flujo, fecha: string) {
  const r = f.repite;
  if (!r || r.cada === "no") return "";
  const c = r.cada === "semana" ? "cada semana" : r.cada === "dos_semanas" ? "cada dos semanas" : "cada mes";
  return `🔁 El embudo se repite ${c}${r.dia != null ? `, ${fecha.toLowerCase()} los ${["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"][r.dia]}` : ""}${r.hora ? ` a las ${r.hora}` : ""}.`;
}

function Repeticion({ f, fecha, onCambio }: { f: Flujo; fecha: string; onCambio: (f: Flujo) => void }) {
  const r = f.repite ?? { cada: "no" as const };
  return (
    <div className="mapa-rep">
      <b>¿Se repite?</b>
      <div className="seg" role="group">
        {([["no", "Una vez"], ["semana", "Cada semana"], ["dos_semanas", "Cada 2 semanas"], ["mes", "Cada mes"]] as const).map(([k, t]) => (
          <button key={k} type="button" aria-pressed={r.cada === k} onClick={() => onCambio({ ...f, repite: { ...r, cada: k } })}>{t}</button>
        ))}
      </div>
      {r.cada !== "no" && (
        <>
          <label className="meta">{fecha} el
            <select value={r.dia ?? ""} onChange={(e) => onCambio({ ...f, repite: { ...r, dia: e.target.value === "" ? undefined : Number(e.target.value) } })}>
              <option value="">—</option>
              {["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"].map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
          <label className="meta">a las<input type="time" value={r.hora ?? ""} onChange={(e) => onCambio({ ...f, repite: { ...r, hora: e.target.value } })} /></label>
        </>
      )}
    </div>
  );
}

function MenuTipos({ onElegir }: { onElegir: (t: TipoPaso) => void }) {
  const grupos = ["Atraer", "Captar", "Calentar", "Vender", "Lógica"] as const;
  return (
    <div className="mp-menu" role="menu" onClick={(e) => e.stopPropagation()}>
      {grupos.map((g) => (
        <div key={g}>
          <div className="mp-menu-g">{g}</div>
          {(Object.keys(TIPOS) as TipoPaso[]).filter((k) => TIPOS[k].grupo === g).map((k) => (
            <button key={k} type="button" role="menuitem" onClick={() => onElegir(k)}>
              <span aria-hidden>{TIPOS[k].ico}</span><span><b>{TIPOS[k].t}</b><small>{TIPOS[k].sub}</small></span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Valor, % sobre el paso anterior y color (frente al objetivo o a lo normal de las otras ediciones). */
function cifra(m: Metrica, calc: Calc, calcs: Map<string, Calc>, edId: string) {
  const v = calc.get(m.k)?.v ?? null;
  const base = m.rel?.[0] && m.rel[0].modo !== "valor" && m.rel[0].modo !== "caida" ? calc.get(m.rel[0].k)?.v ?? null : null;
  const pct = v != null && base ? v / base : null;
  const deColor = m.color === "pct" ? pct : v;
  const otras = [...calcs.entries()].filter(([id]) => id !== edId).map(([, c]) => {
    const vv = c.get(m.k)?.v ?? null, bb = m.color === "pct" && m.rel?.[0] ? c.get(m.rel[0].k)?.v : null;
    return m.color === "pct" ? (vv != null && bb ? vv / bb : null) : vv;
  }).filter((n): n is number => n != null);
  return { v, pct, color: semaforo(deColor, m, otras) };
}

function Tarjeta({ p, x, y, ms, calc, calcs, edId, primera, fecha, editando, activo, onClick, onMas, menuAbierto, onElegir }: {
  p: Paso; x: number; y: number; ms: Metrica[]; calc: Calc | null; calcs: Map<string, Calc>; edId: string; primera: number; fecha: string;
  editando: boolean; activo: boolean; onClick: () => void; onMas: () => void; menuAbierto: boolean; onElegir: (t: TipoPaso) => void;
}) {
  const tipo = TIPOS[p.tipo];
  const def = new Map(ms.map((m) => [m.k, m]));
  const ks = metricasPaso(p, ms, primera).slice(0, 3);
  const plat = p.cfg.plataforma ? String(p.cfg.plataforma) : "";
  const cuando = textoCuando(p.cuando, fecha);
  const extra = p.tipo === "condicion" ? CONDICIONES.find((c) => c.k === p.cfg.pregunta)?.t : p.tipo === "espera" ? `${p.cfg.n ?? 1} ${p.cfg.unidad === "horas" ? "horas" : "días"}` : "";
  return (
    <div className={"mp-paso" + (activo ? " activo" : "") + (p.tipo === "condicion" ? " cond" : "")} style={{ left: x, top: y, width: W, height: H, "--pc": tipo.color } as React.CSSProperties}>
      <button type="button" className="mp-cuerpo" onClick={onClick} aria-label={`${p.t}: ${editando ? "configurar" : "ver detalle"}`}>
        <span className="mp-cab"><span className="mp-ico" aria-hidden>{tipo.ico}</span><b>{p.t}</b></span>
        <span className="mp-sub">{[plat, extra, cuando].filter(Boolean).join(" · ") || tipo.sub}</span>
        {calc && ks.length > 0 ? (
          <span className="mp-cifras">
            {ks.map((k) => {
              const m = def.get(k)!;
              const c = cifra(m, calc, calcs, edId);
              return (
                <span key={k} className="mp-cifra">
                  <span className="n" title={m.n}>{CORTO[k] ?? m.n.replace(/ \(.*\)$/, "")}</span>
                  <span className={"v " + c.color}>{fmt(c.v, m.fmt)}{c.pct != null && <small> · {fmt(c.pct, "pct")}</small>}</span>
                </span>
              );
            })}
          </span>
        ) : (
          <span className="mp-sub">{textoRepite(p.repite) || (p.nota ?? "")}</span>
        )}
      </button>
      {editando && (
        <>
          <button type="button" className="mp-mas" onClick={onMas} aria-label={`Añadir un paso después de ${p.t}`} title={p.sal.length ? "Añadir otro camino a la vez" : "Añadir el siguiente paso"}>+</button>
          {menuAbierto && <MenuTipos onElegir={onElegir} />}
        </>
      )}
    </div>
  );
}

// ───────────── Detalle (modo ver) ─────────────
function DetallePaso({ p, emb, calc, primera, onCerrar }: { p: Paso; emb: Embudo; calc: Calc | null; primera: number; onCerrar: () => void }) {
  const ks = metricasPaso(p, emb.metricas, primera);
  const def = new Map(emb.metricas.map((m) => [m.k, m]));
  return (
    <aside className="mp-panel" aria-label={p.t}>
      <div className="mp-panel-cab"><span aria-hidden>{TIPOS[p.tipo].ico}</span><b>{p.t}</b><span className="sp" /><button className="btn ghost" type="button" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
      <Resumen p={p} emb={emb} />
      {calc && ks.length > 0 && (
        <table className="mp-tabla"><tbody>
          {ks.map((k) => { const m = def.get(k)!; return <tr key={k}><td>{m.n}</td><td style={{ textAlign: "right" }}><b>{fmt(calc.get(k)?.v ?? null, m.fmt)}</b></td></tr>; })}
        </tbody></table>
      )}
      <Enlaces p={p} />
    </aside>
  );
}

function Resumen({ p, emb }: { p: Paso; emb: Embudo }) {
  const l: string[] = [];
  if (p.cfg.plataforma) l.push(`Plataforma: ${p.cfg.plataforma}`);
  if (p.cfg.url) l.push(`Dirección: ${p.cfg.url}`);
  if (p.cfg.filtro) l.push(`Campañas cuyo nombre contiene «${p.cfg.filtro}»`);
  if (p.tipo === "directo") l.push(`${p.cfg.clases ?? 1} ${(Number(p.cfg.clases) || 1) === 1 ? "clase" : "clases"}${p.cfg.hora ? ` a las ${p.cfg.hora}` : ""}`);
  const c = textoCuando(p.cuando, emb.fecha_clave_nombre); if (c) l.push(c);
  const r = textoRepite(p.repite); if (r) l.push(r);
  if (Array.isArray(p.cfg.emails) && p.cfg.emails.length) l.push(`${p.cfg.emails.length} emails`);
  if (p.nota) l.push(p.nota);
  return l.length ? <ul className="mp-lista">{l.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="meta">Sin configurar todavía.</p>;
}

function Enlaces({ p }: { p: Paso }) {
  const ir: { href: string; t: string }[] = [];
  if (p.tipo === "whatsapp") ir.push({ href: p.cfg.campana ? `/comunidades?c=${p.cfg.campana}` : "/comunidades", t: "Abrir en Comunidades de WhatsApp" });
  if (p.tipo === "llamada") ir.push({ href: "/ventas/calendario", t: "Abrir Calendarios" });
  if (p.tipo === "formulario" && p.cfg.formulario) ir.push({ href: `/formularios/${p.cfg.formulario}`, t: "Abrir el formulario" });
  if (p.tipo === "email") ir.push({ href: "/configuracion/conexiones", t: "Gestor de envíos de email" });
  if (p.tipo === "anuncios") ir.push({ href: "/marketing/anuncios", t: "Ver estos anuncios" });
  if (!ir.length) return null;
  return <div className="mp-enlaces">{ir.map((e) => <Link key={e.href} className="btn small" href={e.href}>{e.t} →</Link>)}</div>;
}

// ───────────── Configurar un paso (modo editar) ─────────────
type Opcion = { id: string; nombre: string };
function useOpciones(empresaId: string, tabla: string | null) {
  const [ops, setOps] = useState<Opcion[] | null>(null);
  useEffect(() => {
    if (!tabla) return;
    let vivo = true;
    supabase().from(tabla).select("id,nombre").eq("empresa_id", empresaId).order("nombre").limit(300)
      .then(({ data }) => { if (vivo) setOps((data as Opcion[] | null) ?? []); });
    return () => { vivo = false; };
  }, [empresaId, tabla]);
  return ops;
}

function PanelPaso({ p, f, emb, onCambio, onQuitar, onCerrar }: { p: Paso; f: Flujo; emb: Embudo; onCambio: (p: Paso) => void; onQuitar: () => void; onCerrar: () => void }) {
  const set = (k: string, v: Paso["cfg"][string]) => onCambio({ ...p, cfg: { ...p.cfg, [k]: v } });
  const tabla = p.tipo === "whatsapp" ? "mkt_com_campanas" : p.tipo === "llamada" ? "mkt_agendas" : p.tipo === "formulario" || p.tipo === "landing" ? "mkt_frm_formularios" : null;
  const ops = useOpciones(emb.empresa_id, tabla);
  const plats = PLATAFORMAS[p.tipo];
  const otros = f.pasos.filter((q) => q.id !== p.id);
  const txt = (k: string) => (p.cfg[k] == null ? "" : String(p.cfg[k]));
  return (
    <aside className="mp-panel" aria-label={`Configurar ${p.t}`}>
      <div className="mp-panel-cab"><span aria-hidden>{TIPOS[p.tipo].ico}</span><b>{TIPOS[p.tipo].t}</b><span className="sp" /><button className="btn ghost" type="button" onClick={onCerrar} aria-label="Cerrar">✕</button></div>

      <label>Nombre del paso<input type="text" value={p.t} onChange={(e) => onCambio({ ...p, t: e.target.value })} /></label>
      {plats && (
        <label>Plataforma
          <select value={txt("plataforma")} onChange={(e) => set("plataforma", e.target.value)}>
            <option value="">Elige…</option>{plats.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
      )}

      {p.tipo === "anuncios" && (
        <label>El nombre de la campaña contiene
          <input type="text" value={txt("filtro")} onChange={(e) => set("filtro", e.target.value)} placeholder="WEBINAR" />
          <small className="meta">Así la app sabe qué anuncios son de este embudo. También se asocian por la landing a la que llevan.</small>
        </label>
      )}
      {(p.tipo === "landing" || p.tipo === "gracias" || p.tipo === "vsl" || p.tipo === "otro") && (
        <label>Dirección (URL)<input type="url" value={txt("url")} onChange={(e) => set("url", e.target.value)} placeholder="https://…" /></label>
      )}
      {(p.tipo === "formulario" || (p.tipo === "landing" && p.cfg.plataforma === "Formulario de la app")) && (
        <label>Formulario
          <select value={txt("formulario")} onChange={(e) => set("formulario", e.target.value)}>
            <option value="">{ops === null ? "Cargando…" : "Elige un formulario"}</option>{(ops ?? []).map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
        </label>
      )}
      {p.tipo === "whatsapp" && (
        <label>Campaña de Comunidades
          <select value={txt("campana")} onChange={(e) => set("campana", e.target.value)}>
            <option value="">{ops === null ? "Cargando…" : "La de cada edición (por fechas)"}</option>{(ops ?? []).map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
          <small className="meta">Los mensajes y automatizaciones del grupo se preparan en Comunidades, dentro de la campaña.</small>
        </label>
      )}
      {p.tipo === "llamada" && (
        <label>Calendario
          <select value={txt("agenda")} onChange={(e) => set("agenda", e.target.value)}>
            <option value="">{ops === null ? "Cargando…" : "Elige un calendario"}</option>{(ops ?? []).map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
        </label>
      )}
      {p.tipo === "directo" && (
        <>
          <div className="formrow">
            <label>Número de clases<input type="number" min={1} max={8} value={txt("clases") || "1"} onChange={(e) => set("clases", Math.max(1, Math.min(8, Number(e.target.value) || 1)))} /></label>
            <label>Hora<input type="time" value={txt("hora")} onChange={(e) => set("hora", e.target.value)} /></label>
          </div>
          <label>Enlace del directo<input type="url" value={txt("url")} onChange={(e) => set("url", e.target.value)} placeholder="https://youtube.com/live/… (cambia en cada edición)" /></label>
        </>
      )}
      {p.tipo === "email" && <Emails p={p} fecha={emb.fecha_clave_nombre} onCambio={(v) => set("emails", v)} />}
      {p.tipo === "venta" && (
        <div className="formrow">
          <label>Oferta<input type="text" value={txt("oferta")} onChange={(e) => set("oferta", e.target.value)} placeholder="Adelgaza Sin Ansiedad" /></label>
          <label>Precio (€)<input type="number" value={txt("precio")} onChange={(e) => set("precio", Number(e.target.value) || undefined)} /></label>
        </div>
      )}
      {p.tipo === "espera" && (
        <div className="formrow">
          <label>Esperar<input type="number" min={1} value={txt("n") || "1"} onChange={(e) => set("n", Number(e.target.value) || 1)} /></label>
          <label>&nbsp;<select value={txt("unidad") || "dias"} onChange={(e) => set("unidad", e.target.value)}><option value="horas">horas</option><option value="dias">días</option></select></label>
        </div>
      )}
      {p.tipo === "condicion" && (
        <label>¿Qué se mira?
          <select value={txt("pregunta")} onChange={(e) => set("pregunta", e.target.value)}>{CONDICIONES.map((c) => <option key={c.k} value={c.k}>{c.t}</option>)}</select>
          {p.cfg.pregunta === "fecha" && <small className="meta">Pon en cada camino de abajo la fecha que lleva a cada lado, p. ej. «Hasta el miércoles» y «Desde el jueves».</small>}
        </label>
      )}

      {p.tipo !== "condicion" && p.tipo !== "espera" && <CuandoPasa c={p.cuando} fecha={emb.fecha_clave_nombre} onCambio={(c) => onCambio({ ...p, cuando: c })} />}
      {(p.tipo === "email" || p.tipo === "directo" || p.tipo === "whatsapp" || p.tipo === "otro" || p.tipo === "organico") && <Repetir r={p.repite} onCambio={(r) => onCambio({ ...p, repite: r })} />}

      <label>Notas<textarea value={p.nota ?? ""} onChange={(e) => onCambio({ ...p, nota: e.target.value })} placeholder="Lo que haga falta recordar de este paso" /></label>

      <h3>Después de este paso</h3>
      {p.sal.length === 0 && <p className="meta">Es el final del camino. Usa el + de la tarjeta para seguir.</p>}
      {p.sal.map((s, i) => (
        <div key={i} className="mp-salida">
          <select value={s.a} onChange={(e) => onCambio({ ...p, sal: p.sal.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} aria-label="Va a">
            {otros.map((q) => <option key={q.id} value={q.id}>{TIPOS[q.tipo].ico} {q.t}</option>)}
          </select>
          <input type="text" value={s.t ?? ""} placeholder={p.tipo === "condicion" ? "Sí / No / Hasta el miércoles…" : "Condición (opcional)"}
            onChange={(e) => onCambio({ ...p, sal: p.sal.map((x, j) => (j === i ? { ...x, t: e.target.value || undefined } : x)) })} aria-label="Condición del camino" />
          <button className="btn ghost danger" type="button" onClick={() => onCambio({ ...p, sal: p.sal.filter((_, j) => j !== i) })} aria-label="Quitar este camino">✕</button>
        </div>
      ))}
      {otros.some((q) => !p.sal.some((s) => s.a === q.id)) && (
        <select value="" onChange={(e) => e.target.value && onCambio({ ...p, sal: [...p.sal, { a: e.target.value }] })} aria-label="Conectar con un paso que ya existe">
          <option value="">+ Conectar con un paso que ya existe…</option>
          {otros.filter((q) => !p.sal.some((s) => s.a === q.id)).map((q) => <option key={q.id} value={q.id}>{TIPOS[q.tipo].ico} {q.t}</option>)}
        </select>
      )}
      <Enlaces p={p} />
      <div className="bar" style={{ marginTop: 14 }}><button className="btn danger" type="button" onClick={onQuitar}>Quitar este paso</button></div>
    </aside>
  );
}

function CuandoPasa({ c, fecha, onCambio }: { c?: Cuando; fecha: string; onCambio: (c: Cuando) => void }) {
  const v: Cuando = c ?? { modo: "seguido" };
  const conN = v.modo === "antes_clave" || v.modo === "despues_clave" || v.modo === "despues_anterior";
  return (
    <fieldset className="mp-campo">
      <legend>¿Cuándo pasa?</legend>
      <select value={v.modo} onChange={(e) => onCambio({ ...v, modo: e.target.value as Cuando["modo"], n: v.n ?? 1, unidad: v.unidad ?? "dias" })}>
        <option value="seguido">Justo después del paso anterior</option>
        <option value="despues_anterior">Un tiempo después del paso anterior</option>
        <option value="antes_clave">Antes de {fecha.toLowerCase()}</option>
        <option value="despues_clave">Después de {fecha.toLowerCase()}</option>
        <option value="dias_clases">En los días de las clases</option>
      </select>
      {conN && (
        <div className="formrow">
          <input type="number" min={0} value={v.n ?? 1} onChange={(e) => onCambio({ ...v, n: Number(e.target.value) || 0 })} aria-label="Cuánto" style={{ width: 80 }} />
          <select value={v.unidad ?? "dias"} onChange={(e) => onCambio({ ...v, unidad: e.target.value as "horas" | "dias" })} aria-label="Unidad"><option value="horas">horas</option><option value="dias">días</option></select>
        </div>
      )}
      {v.modo !== "seguido" && <label className="meta">a las <input type="time" value={v.hora ?? ""} onChange={(e) => onCambio({ ...v, hora: e.target.value })} /></label>}
    </fieldset>
  );
}

function Repetir({ r, onCambio }: { r?: Repite; onCambio: (r: Repite) => void }) {
  const v: Repite = r ?? { cada: "no" };
  return (
    <fieldset className="mp-campo">
      <legend>¿Se repite?</legend>
      <div className="seg" role="group">
        {([["no", "No"], ["dia", "Cada día"], ["semana", "Cada semana"], ["mes", "Cada mes"]] as const).map(([k, t]) => (
          <button key={k} type="button" aria-pressed={v.cada === k} onClick={() => onCambio({ ...v, cada: k })}>{t}</button>
        ))}
      </div>
      {v.cada === "semana" && (
        <div className="mp-dias" role="group" aria-label="Días">
          {DIAS.map((d, i) => (
            <button key={d} type="button" aria-pressed={!!v.dias?.includes(i)} onClick={() => onCambio({ ...v, dias: v.dias?.includes(i) ? v.dias.filter((x) => x !== i) : [...(v.dias ?? []), i].sort() })}>{d}</button>
          ))}
        </div>
      )}
      {v.cada !== "no" && (
        <div className="formrow">
          <label className="meta">a las <input type="time" value={v.hora ?? ""} onChange={(e) => onCambio({ ...v, hora: e.target.value })} /></label>
          <label className="meta">veces <input type="number" min={0} value={v.veces ?? ""} placeholder="sin fin" onChange={(e) => onCambio({ ...v, veces: Number(e.target.value) || undefined })} style={{ width: 80 }} /></label>
        </div>
      )}
    </fieldset>
  );
}

function Emails({ p, fecha, onCambio }: { p: Paso; fecha: string; onCambio: (v: { dia: number; asunto: string }[]) => void }) {
  const l = Array.isArray(p.cfg.emails) ? p.cfg.emails : [];
  return (
    <fieldset className="mp-campo">
      <legend>Emails de la secuencia</legend>
      <small className="meta">Día respecto a {fecha.toLowerCase()} (−2 = dos días antes, 0 = ese día).</small>
      {l.map((e, i) => (
        <div key={i} className="mp-salida">
          <input type="number" value={e.dia} onChange={(ev) => onCambio(l.map((x, j) => (j === i ? { ...x, dia: Number(ev.target.value) || 0 } : x)))} aria-label="Día" style={{ width: 70 }} />
          <input type="text" value={e.asunto} placeholder="Asunto" onChange={(ev) => onCambio(l.map((x, j) => (j === i ? { ...x, asunto: ev.target.value } : x)))} aria-label="Asunto" />
          <button className="btn ghost danger" type="button" onClick={() => onCambio(l.filter((_, j) => j !== i))} aria-label="Quitar email">✕</button>
        </div>
      ))}
      <div><button className="btn small" type="button" onClick={() => onCambio([...l, { dia: l.length ? l[l.length - 1].dia + 1 : -3, asunto: "" }])}>+ Añadir email</button></div>
    </fieldset>
  );
}
