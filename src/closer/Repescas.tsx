"use client";
// Repescas: volver a escribir, meses después, a quien no cerró (p. ej. para invitarle a un lanzamiento elegido según su tipo de lead).
// Cada repesca dice a quién (estados, motivos de no cierre, tipos de lead y antigüedad de la llamada) y para qué.
// Cada closer ve sus leads y cuántos le faltan. «Escrito» sale solo cuando hay mensaje desde la app después de crear la repesca;
// el resto (interesada, no interesada, descartada) se marca a mano.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { estadoDe, VENTAS } from "@/ventas/logica";
import type { NumeroUso } from "@/crm/datos";
import ChatWhatsApp from "@/formularios/vistas/ChatWhatsApp";
import { leerConversacionesTel, tel9De, type ConvTel } from "@/formularios/datos";
import { FichaCita } from "@/ventas/vistas/FichaCita";
import {
  borrarRepesca, guardarRepesca, leerLlamadasCloser, leerMarcas, leerRepescas, marcarRepesca,
  type Agenda, type LlamadaCloser, type MarcaRepesca, type Persona, type Repesca, type RepescaCfg, type Visibles,
} from "./datos";
import { fechaCorta } from "./logica";

/** Estados de la llamada que se pueden repescar. */
const ESTADOS_REPESCA = ["no_cerrada", "en_fup", "no_asiste", "realizada_no_cualifica", "pendiente_reagenda", "cancelada"];
type EstadoRep = "pendiente" | "escrito" | "te_escribio" | MarcaRepesca["estado"];
const ESTADO_REP: Record<EstadoRep, { t: string; c: string }> = {
  pendiente: { t: "Pendiente", c: "#b42318" },
  escrito: { t: "Escrito", c: "#2563eb" },
  te_escribio: { t: "Te ha escrito", c: "#c2410c" },
  interesada: { t: "Interesada", c: "#15803d" },
  no_interesada: { t: "No interesada", c: "#6b7280" },
  descartada: { t: "Descartada", c: "#6b7280" },
};
const MARCAS: MarcaRepesca["estado"][] = ["escrito", "interesada", "no_interesada", "descartada"];

type Lead = { l: LlamadaCloser; estado: EstadoRep; marca: MarcaRepesca | null; conv: ConvTel | null };
const clave = (l: LlamadaCloser) => l.persona_id || tel9De(l.telefono) || l.email || l.id;
const haceMeses = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() - n); return d; };

/** Leads de una repesca: la última llamada de cada persona que cumple, sin quien ya compró. */
export function leadsDe(r: Pick<Repesca, "estados" | "motivos" | "tipos" | "meses_min">, ls: LlamadaCloser[]): LlamadaCloser[] {
  const compro = new Set(ls.filter((l) => VENTAS.includes(l.estado)).map(clave));
  const ultima = new Map<string, LlamadaCloser>();
  for (const l of ls) { const k = clave(l), u = ultima.get(k); if (!u || new Date(l.inicio) > new Date(u.inicio)) ultima.set(k, l); }
  const limite = haceMeses(r.meses_min || 0);
  return [...ultima.values()].filter((l) => !compro.has(clave(l)) && r.estados.includes(l.estado)
    && (r.tipos.length > 0 || !/^no repescar/i.test(l.tipo_lead ?? ""))
    && (!r.motivos.length || r.motivos.includes(l.resultado_motivo ?? ""))
    && (!r.tipos.length || r.tipos.includes(l.tipo_lead ?? ""))
    && new Date(l.inicio) <= limite);
}

export function Repescas({ eid, vis, agendas, ventas, equipo, cfg, numeros }: {
  eid: string; vis: Visibles; agendas: Agenda[]; ventas: string[]; equipo: Persona[]; cfg: RepescaCfg; numeros: NumeroUso[];
}) {
  const { editor, aviso } = useMarketing();
  const puedeCrear = editor || vis.admin;
  const [reps, setReps] = useState<Repesca[] | null>(null);
  const [ls, setLs] = useState<LlamadaCloser[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [marcas, setMarcas] = useState<MarcaRepesca[]>([]);
  const [convs, setConvs] = useState<Map<string, ConvTel>>(new Map());
  const [editando, setEditando] = useState<Partial<Repesca> | null>(null);
  const [filtro, setFiltro] = useState<"pendientes" | "hechos" | "todos">("pendientes");
  const [fCloser, setFCloser] = useState("");
  const [ficha, setFicha] = useState<LlamadaCloser | null>(null);
  const [chat, setChat] = useState<LlamadaCloser | null>(null);

  const leer = useCallback(() => {
    leerRepescas(eid).then((r) => { setReps(r); setSel((s) => s ?? r.find((x) => x.activa)?.id ?? r[0]?.id ?? null); }, () => setReps([]));
    leerLlamadasCloser(eid, ventas, null).then((x) => setLs(vis.admin ? x : x.filter((l) => l.equipo_id && vis.ids.includes(l.equipo_id))), (e) => aviso(e.message));
  }, [eid, ventas, vis, aviso]);
  useEffect(() => { leer(); }, [leer]);

  const rep = reps?.find((r) => r.id === sel) ?? null;
  const candidatos = useMemo(() => (rep && ls ? leadsDe(rep, ls) : []), [rep, ls]);
  const telsClave = useMemo(() => [...new Set(candidatos.map((l) => tel9De(l.telefono)).filter(Boolean))].sort().join(","), [candidatos]);
  const leerConvs = useCallback(() => { if (telsClave) leerConversacionesTel(eid, telsClave.split(",")).then(setConvs, () => {}); }, [eid, telsClave]);
  useEffect(() => { leerConvs(); }, [leerConvs]);
  const leerMs = useCallback(() => { if (sel) leerMarcas(sel).then(setMarcas, () => setMarcas([])); }, [sel]);
  useEffect(() => { leerMs(); }, [leerMs]);

  const leads: Lead[] = useMemo(() => candidatos.map((l) => {
    const marca = marcas.find((m) => m.cita_id === l.id) ?? null;
    const conv = convs.get(tel9De(l.telefono) ?? "") ?? null;
    const tras = !!rep && !!conv?.msg_at && new Date(conv.msg_at) >= new Date(rep.created_at);
    const estado: EstadoRep = marca ? marca.estado : tras ? (conv!.msg_nos === false ? "te_escribio" : "escrito") : "pendiente";
    return { l, estado, marca, conv };
  }), [candidatos, marcas, convs, rep]);
  const nombreCloser = (id: string | null) => equipo.find((p) => p.id === id)?.nombre ?? "Sin closer";
  const porCloser = useMemo(() => {
    const m = new Map<string, { total: number; hechos: number }>();
    for (const x of leads) { const k = x.l.equipo_id ?? ""; const v = m.get(k) ?? { total: 0, hechos: 0 }; v.total++; if (x.estado !== "pendiente") v.hechos++; m.set(k, v); }
    return [...m.entries()].sort((a, b) => nombreCloser(a[0]).localeCompare(nombreCloser(b[0])));
  }, [leads]); // eslint-disable-line react-hooks/exhaustive-deps
  const hechos = leads.filter((x) => x.estado !== "pendiente").length;
  const lista = leads.filter((x) => (!fCloser || x.l.equipo_id === fCloser) && (filtro === "todos" || (filtro === "pendientes" ? x.estado === "pendiente" : x.estado !== "pendiente")))
    .sort((a, b) => new Date(a.l.inicio).getTime() - new Date(b.l.inicio).getTime());

  const marcar = async (x: Lead, e: EstadoRep) => {
    if (!rep) return;
    try { await marcarRepesca(rep.id, x.l.id, e === "pendiente" || e === "te_escribio" ? "" : e); leerMs(); }
    catch (err) { aviso("No se pudo marcar: " + (err as Error).message); }
  };
  const filtroNum = (l: LlamadaCloser) => {
    const cl = numeros.filter((n) => n.uso === "closer");
    const suyos = cl.filter((n) => n.equipo_id === l.equipo_id);
    return { solo: (suyos.length ? suyos : cl).map((n) => n.numero) };
  };
  const copiar = (t: string) => { navigator.clipboard?.writeText(t); aviso("Mensaje copiado"); };

  if (!reps || !ls) return <div className="empty">Cargando repescas…</div>;
  return (
    <div className="rp">
      <div className="rp-lista">
        {reps.map((r) => {
          const n = r.id === sel ? leads.length : leadsDe(r, ls).length;
          const h = r.id === sel ? hechos : null;
          return (
            <button key={r.id} type="button" className={"rp-card" + (r.id === sel ? " on" : "") + (r.activa ? "" : " archivada")} onClick={() => { setSel(r.id); setFiltro("pendientes"); }}>
              <b>{r.nombre}</b>
              {r.objetivo && <small>{r.objetivo}</small>}
              <span className="rp-num">{h != null ? `${h} de ${n} repescados` : `${n} ${n === 1 ? "lead" : "leads"}`}{!r.activa && " · archivada"}</span>
              {h != null && n > 0 && <span className="rp-barra"><i style={{ width: `${Math.round((h / n) * 100)}%` }} /></span>}
            </button>
          );
        })}
        {puedeCrear && <button type="button" className="rp-card rp-nueva" onClick={() => setEditando({ estados: ["no_cerrada"], motivos: [], tipos: [], meses_min: 3, activa: true })}>+ Nueva repesca</button>}
      </div>

      {!reps.length ? <div className="empty">Aún no hay repescas. {puedeCrear ? "Crea una: eliges a quién (motivo de no cierre, tipo de lead y hace cuánto fue la llamada) y para qué." : "Las crea un admin."}</div>
        : rep && <>
          <div className="rp-cab">
            <div>
              <h2>{rep.nombre}</h2>
              <p className="mut">{[rep.objetivo, `${rep.estados.map((e) => estadoDe(e).t).join(", ")}`, rep.motivos.length ? "Motivo: " + rep.motivos.join(", ") : null,
                rep.tipos.length ? "Tipo: " + rep.tipos.join(", ") : null, rep.meses_min ? `llamada hace más de ${rep.meses_min} ${rep.meses_min === 1 ? "mes" : "meses"}` : null].filter(Boolean).join(" · ")}</p>
            </div>
            <span className="sp" />
            {puedeCrear && <button type="button" className="btn mini" onClick={() => setEditando(rep)}>Editar</button>}
          </div>
          {rep.mensaje && <div className="rp-msg"><p>{rep.mensaje}</p><button type="button" className="btn mini" onClick={() => copiar(rep.mensaje!)}>Copiar mensaje</button></div>}
          <div className="rp-progreso">
            <div className="rp-total"><b>{hechos}</b> de <b>{leads.length}</b> repescados{leads.length > hechos ? <> · <span className="rp-faltan">faltan {leads.length - hechos}</span></> : leads.length ? " · ✓ todos" : ""}
              {leads.length > 0 && <span className="rp-barra grande"><i style={{ width: `${Math.round((hechos / leads.length) * 100)}%` }} /></span>}</div>
            {porCloser.length > 1 && <div className="rp-closers">{porCloser.map(([k, v]) => (
              <button key={k} type="button" aria-pressed={fCloser === k} onClick={() => setFCloser((x) => (x === k ? "" : k))}
                className={v.hechos < v.total ? "falta" : "ok"}>{nombreCloser(k || null)} <b>{v.hechos}/{v.total}</b></button>
            ))}</div>}
          </div>
          <div className="frm-filtros">
            <div className="frm-seg">
              {(["pendientes", "hechos", "todos"] as const).map((f) => <button key={f} type="button" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
                {f === "pendientes" ? "Pendientes" : f === "hechos" ? "Repescados" : "Todos"}<span>{f === "pendientes" ? leads.length - hechos : f === "hechos" ? hechos : leads.length}</span></button>)}
            </div>
          </div>
          {!lista.length ? <div className="empty">{filtro === "pendientes" && leads.length ? "¡No falta nadie por repescar!" : "No hay leads que cumplan esta repesca."}</div> : (
            <div className="frm-tabla-w">
              <table className="frm-tabla cl-tabla rp-tabla">
                <thead><tr><th>Lead</th><th>Tipo de lead</th><th>Motivo</th><th>Última llamada</th><th>WhatsApp</th><th>Repesca</th></tr></thead>
                <tbody>{lista.map((x) => {
                  const e = ESTADO_REP[x.estado];
                  return (
                    <tr key={x.l.id} className={x.estado === "pendiente" ? "cl-con-falta" : ""}>
                      <td><button type="button" className="cl-lead" onClick={() => setFicha(x.l)}><b className="cl-lead-nombre">{x.l.nombre || x.l.email || "Sin nombre"}</b><span>{x.l.telefono}</span></button></td>
                      <td>{x.l.tipo_lead ? <>{x.l.tipo_lead}{cfg.lanzamientos[x.l.tipo_lead] && <small className="mut rp-por">→ {cfg.lanzamientos[x.l.tipo_lead]}</small>}</> : <span className="mut">—</span>}</td>
                      <td>{x.l.resultado_motivo || <span className="mut">{estadoDe(x.l.estado).t}</span>}</td>
                      <td>{fechaCorta(x.l.inicio)} {new Date(x.l.inicio).getFullYear() !== new Date().getFullYear() ? new Date(x.l.inicio).getFullYear() : ""}<small className="mut"> · {nombreCloser(x.l.equipo_id)}</small></td>
                      <td>{x.l.telefono ? <button type="button" className="btn mini frm-wa" onClick={() => { if (rep.mensaje) copiar(rep.mensaje.replace(/\{nombre\}/gi, (x.l.nombre ?? "").split(" ")[0])); setChat(x.l); }}>💬 WhatsApp</button> : <span className="mut">—</span>}</td>
                      <td><select className="frm-ll-sel rp-sel" style={{ color: e.c, borderColor: e.c + "66", background: e.c + "14" }} value={x.marca ? x.marca.estado : x.estado} onChange={(ev) => marcar(x, ev.target.value as EstadoRep)}>
                        {!x.marca && <option value={x.estado}>{e.t}{x.estado !== "pendiente" ? " (automático)" : ""}</option>}
                        {x.marca && <option value="pendiente">Quitar marca</option>}
                        {MARCAS.map((k) => <option key={k} value={k}>{ESTADO_REP[k].t}</option>)}
                      </select>{x.marca?.por_nombre && <small className="mut rp-por">{x.marca.por_nombre}</small>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
        </>}

      {editando && <EditarRepesca eid={eid} r={editando} cfg={cfg} ls={ls} onCerrar={() => setEditando(null)}
        onGuardada={(r) => { setEditando(null); setSel(r?.id ?? null); leer(); }} />}
      {ficha && <FichaCita key={ficha.id} cita={ficha} agendas={agendas} equipo={equipo} onCerrar={() => { setFicha(null); leer(); leerConvs(); }} onCambio={() => {}} />}
      {chat?.telefono && <ChatWhatsApp empresa={eid} telefono={chat.telefono} nombre={chat.nombre} conv={convs.get(tel9De(chat.telefono) ?? "") ?? null}
        uso="closer" filtroNum={filtroNum(chat)} verSetter onCerrar={() => { setChat(null); leerConvs(); }} />}
    </div>
  );
}

function EditarRepesca({ eid, r, cfg, ls, onCerrar, onGuardada }: {
  eid: string; r: Partial<Repesca>; cfg: RepescaCfg; ls: LlamadaCloser[]; onCerrar: () => void; onGuardada: (r: Repesca | null) => void;
}) {
  const [x, setX] = useState<Partial<Repesca>>(r);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const usados = (k: "resultado_motivo" | "tipo_lead") => [...new Set(ls.map((l) => l[k]).filter((v): v is string => !!v))];
  const motivos = [...new Set([...cfg.motivos, ...usados("resultado_motivo")])];
  const tipos = [...new Set([...cfg.tipos, ...usados("tipo_lead")])];
  const n = leadsDe({ estados: x.estados ?? [], motivos: x.motivos ?? [], tipos: x.tipos ?? [], meses_min: x.meses_min ?? 0 }, ls).length;
  const alternar = (k: "estados" | "motivos" | "tipos", v: string) => setX((y) => ({ ...y, [k]: (y[k] ?? []).includes(v) ? (y[k] ?? []).filter((z) => z !== v) : [...(y[k] ?? []), v] }));
  const guardar = async () => {
    setError(null);
    if (!x.nombre?.trim()) return setError("Ponle un nombre (p. ej. «Lanzamiento febrero»).");
    if (!x.estados?.length) return setError("Elige al menos un estado de llamada.");
    setGuardando(true);
    try {
      onGuardada(await guardarRepesca({ id: x.id, empresa_id: eid, nombre: x.nombre.trim(), objetivo: x.objetivo?.trim() || null, mensaje: x.mensaje?.trim() || null,
        estados: x.estados, motivos: x.motivos ?? [], tipos: x.tipos ?? [], meses_min: Math.max(0, Number(x.meses_min) || 0), activa: x.activa ?? true }));
    } catch (e) { setError((e as Error).message); setGuardando(false); }
  };
  const chips = (k: "estados" | "motivos" | "tipos", opciones: string[], txt: (v: string) => string = (v) => v) => (
    <div className="rp-chips">{opciones.map((v) => <button key={v} type="button" aria-pressed={(x[k] ?? []).includes(v)} onClick={() => alternar(k, v)}>{txt(v)}</button>)}
      {!opciones.length && <span className="mut">Aún no hay ninguno (se configuran en «Ofertas y equipo»).</span>}</div>
  );
  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !guardando) onCerrar(); }}>
      <div className="cl-modal-c" role="dialog" aria-label="Repesca">
        <div className="cl-modal-cab"><h2>{x.id ? "Editar repesca" : "Nueva repesca"}</h2><button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
        {!x.id && cfg.tipos.some((t) => cfg.lanzamientos[t]) && <div className="rp-desde">
          <span>Empezar desde un lanzamiento:</span>
          {cfg.tipos.filter((t) => cfg.lanzamientos[t] && !/^no repescar/i.test(t)).map((t) => <button key={t} type="button" onClick={() => setX({ ...x, nombre: cfg.lanzamientos[t], objetivo: `Repescar a «${t}»`, tipos: [t],
            estados: ["no_cerrada", "en_fup", "no_asiste", "realizada_no_cualifica"] })}>{cfg.lanzamientos[t]}<small>{t}</small></button>)}
        </div>}
        <div className="cl-campos">
          <label className="cl-ancho">Nombre *<input value={x.nombre ?? ""} onChange={(e) => setX({ ...x, nombre: e.target.value })} placeholder="Lanzamiento febrero" autoFocus /></label>
          <label className="cl-ancho">Para qué<input value={x.objetivo ?? ""} onChange={(e) => setX({ ...x, objetivo: e.target.value })} placeholder="Invitarlas al lanzamiento del programa de diabetes" /></label>
          <label className="cl-ancho">Mensaje para escribirles (opcional)<textarea rows={3} value={x.mensaje ?? ""} onChange={(e) => setX({ ...x, mensaje: e.target.value })} placeholder="Hola {nombre}, ¿te acuerdas de que hablamos hace unos meses?…" />
            <small className="mut">Se copia al abrir el WhatsApp de cada lead. {"{nombre}"} se cambia por su nombre.</small></label>
        </div>
        <h3 className="rp-h">Llamadas que acabaron en</h3>{chips("estados", ESTADOS_REPESCA, (v) => estadoDe(v).t)}
        <h3 className="rp-h">Motivo de no cierre <small className="mut">(ninguno = todos)</small></h3>{chips("motivos", motivos)}
        <h3 className="rp-h">Tipo de lead <small className="mut">(ninguno = todos)</small></h3>{chips("tipos", tipos)}
        <label className="rp-meses">Llamada hace al menos <input type="number" min={0} max={36} value={x.meses_min ?? 0} onChange={(e) => setX({ ...x, meses_min: Number(e.target.value) })} /> meses</label>
        {x.id && <label className="rp-meses"><input type="checkbox" checked={x.activa ?? true} onChange={(e) => setX({ ...x, activa: e.target.checked })} /> Activa (si no, queda archivada)</label>}
        <p className="rp-preview">Ahora mismo entran <b>{n}</b> {n === 1 ? "lead" : "leads"} (sin contar a quien ya compró).</p>
        {error && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie">
          {x.id && <button type="button" className="btn ghost danger" disabled={guardando} onClick={async () => {
            if (!window.confirm(`¿Borrar la repesca «${x.nombre}»? Se pierden las marcas a mano.`)) return;
            try { await borrarRepesca(x.id!); onGuardada(null); } catch (e) { setError((e as Error).message); }
          }}>Borrar</button>}
          <span className="sp" />
          <button type="button" className="btn ghost" onClick={onCerrar} disabled={guardando}>Cancelar</button>
          <button type="button" className="btn primary" onClick={guardar} disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
        </div>
      </div>
    </div>
  );
}
