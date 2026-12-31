"use client";
// Por dónde va cada cliente, quién está atascado y a qué ventas no se les ha empezado.
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { contratosDeCompras } from "../contratos/datos";
import { SubMenu } from "./Comun";
import { leerOnboardings, leerVentas, type Onboarding, type VentaOnb } from "./datos";
import { Detalle, necesita } from "./Detalle";
import { EmpezarOnboarding } from "./Empezar";
import { SacarEnlace } from "./SacarEnlace";
import { avance } from "./onboarding";

const dia = (s: string) => new Date(s.length === 10 ? s + "T12:00" : s).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
type Filtro = "marcha" | "mirar" | "listos" | "sin";
export function VistaClientes() {
  const { sesion, aviso } = useMarketing(), eid = sesion.empresaId, [d, setD] = useState<{ os: Onboarding[]; vs: VentaOnb[]; /** Tienen que firmar y su contrato no existe. */ sinCt: Set<string> } | null>(null), [error, setError] = useState<string | null>(null), [f, setF] = useState<Filtro>("marcha"), [q, setQ] = useState(""), [venta, setVenta] = useState<VentaOnb | null>(null), [suelto, setSuelto] = useState(false);
  const [ver, setVer] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("ver")));
  const leer = useCallback(() => Promise.all([leerOnboardings(eid), leerVentas(eid)]).then(async ([todos, vs]) => {
    const os = todos.filter((o) => o.estado !== "anulado"), firman = os.filter((o) => o.compra_id && o.estado === "en_curso" && !o.contenido.soloGrupo && o.contenido.pasos.some((p) => p.tipo === "contrato" && !o.pasos[p.id]));
    const cs = firman.length ? await contratosDeCompras(firman.map((o) => o.compra_id!)) : [], vivos = new Set(cs.filter((c) => ["enviado", "visto", "firmado"].includes(c.estado)).map((c) => c.compra_id));
    setD({ os, vs, sinCt: new Set(firman.filter((o) => !vivos.has(o.compra_id)).map((o) => o.id)) }); setError(null); }, (e) => setError((e as Error).message)), [eid]);
  useEffect(() => { void leer(); const i = setInterval(() => { if (!document.hidden) void leer(); }, 30_000); return () => clearInterval(i); }, [leer]);
  const cab = <><div className="pr-cab"><h1>Onboarding</h1><button type="button" className="btn primary" onClick={() => setSuelto(true)}>🔗 Sacar un enlace</button></div><SubMenu /></>;
  if (!d) return <>{cab}<div className="empty">{error ? `No se pudo cargar: ${error}` : "Cargando…"}</div></>;
  const b = norm(q.trim()), busca = (...xs: (string | null)[]) => !b || xs.some((x) => x && norm(x).includes(b));
  const de = { marcha: d.os.filter((o) => o.estado === "en_curso"), mirar: d.os.filter((o) => necesita(o, d.sinCt.has(o.id)).length), listos: d.os.filter((o) => o.estado === "terminado") };
  const fs: { k: Filtro; t: string; n: number; rojo?: boolean }[] = [{ k: "marcha", t: "En marcha", n: de.marcha.length }, { k: "mirar", t: "Necesitan algo tuyo", n: de.mirar.length, rojo: true }, { k: "listos", t: "Terminados", n: de.listos.length }, { k: "sin", t: "Ventas sin empezar", n: d.vs.length }];
  const os = f === "sin" ? [] : de[f].filter((o) => busca(o.cliente_nombre, o.programa, o.coach, o.titulo)), vs = f === "sin" ? d.vs.filter((v) => busca(v.nombre, v.programa, v.coach)) : [], sel = d.os.find((o) => o.id === ver);
  return <>{cab}
    <div className="ct-filtros"><div role="group" aria-label="Filtrar">{fs.map((x) => <button key={x.k} type="button" aria-pressed={f === x.k} onClick={() => setF(x.k)}>{x.t} <b className={x.rojo && x.n ? "rojo" : ""}>{x.n}</b></button>)}</div><input className="cl-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, programa o coach" aria-label="Buscar" /></div>
    {f === "sin" ? vs.length ? <table className="ct-tabla"><thead><tr><th>Cliente</th><th>Programa</th><th>Vendido</th><th>Coach</th><th /></tr></thead><tbody>{vs.map((v) => <tr key={v.compra_id}><td data-t="Cliente"><b>{v.nombre || "Sin nombre"}</b><small>{v.telefono ?? "sin teléfono"}</small></td><td data-t="Programa">{v.programa}</td><td data-t="Vendido">{dia(v.fecha)}</td><td data-t="Coach">{v.coach ?? "—"}</td><td className="ct-acc"><button type="button" className="btn mini primary" onClick={() => setVenta(v)}>Empezar</button></td></tr>)}</tbody></table> : <div className="empty">{b ? "Nada con esa búsqueda." : "Todas las ventas tienen su onboarding."}</div>
      : os.length ? <table className="ct-tabla"><thead><tr><th>Cliente</th><th>Va por</th><th>Grupo de WhatsApp</th><th>Coach</th><th>Empezó</th></tr></thead><tbody>{os.map((o) => { const a = avance(o.contenido, o.pasos), s = o.contenido.pasos.find((p) => !o.pasos[p.id] && !p.opcional), n = necesita(o, d.sinCt.has(o.id)); return <tr key={o.id} className="ob-tr" onClick={() => setVer(o.id)}>
        <td data-t="Cliente"><button type="button" className="ob-nombre" onClick={() => setVer(o.id)}>{o.cliente_nombre}</button><small>{[o.programa, !o.compra_id && "Sin venta"].filter(Boolean).join(" · ")}</small></td><td data-t="Va por">{o.estado === "terminado" ? <span className="pr-chip verde">Terminado</span> : o.contenido.soloGrupo ? <span className="pr-chip">Reserva: solo el grupo</span> : <><b>{a.hechos} de {a.total}</b> · {s?.titulo ?? "—"}</>}{!!n.length && <small className="rojo">{n[0]}</small>}{o.estado === "en_curso" && !o.visto_at && !o.contenido.soloGrupo && <small>Aún no ha abierto su enlace</small>}</td>
        <td data-t="Grupo de WhatsApp"><Chip o={o} /></td><td data-t="Coach">{o.coach ?? "—"}</td><td data-t="Empezó">{dia(o.created_at)}</td></tr>; })}</tbody></table>
        : <div className="empty">{b ? "Nada con esa búsqueda." : f === "marcha" ? "No hay ninguno en marcha." : f === "mirar" ? "Nada pendiente por tu parte." : "Aún no ha terminado nadie."}</div>}
    {sel && <Detalle o={sel} sinCt={d.sinCt.has(sel.id)} onCerrar={() => setVer(null)} onCambio={leer} aviso={aviso} />}
    {suelto && <SacarEnlace eid={eid} onCerrar={(hecho) => { setSuelto(false); if (hecho) { setF("marcha"); void leer(); } }} />}
    {venta && <EmpezarOnboarding eid={eid} venta={venta} onCerrar={() => setVenta(null)} onHecho={() => { setVenta(null); setF("marcha"); void leer(); }} />}
  </>;
}
const G: Record<string, [string, string]> = { creando: ["Creándose…", ""], esperando: ["Falta que entre", "ambar"], listo: ["Dentro", "verde"], error: ["No se ha creado", "rojo"] };
function Chip({ o }: { o: Onboarding }) { const g = o.grupo.estado ? G[o.grupo.estado] : null; return g ? <span className={"pr-chip " + g[1]}>{g[0]}</span> : <>—</>; }
