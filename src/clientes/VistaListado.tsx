"use client";
// Listado de clientas: resumen arriba, filtros y una fila por clienta con programa, peso, cumplimiento, pagos y avisos.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { guardarCliente, leerClientes, type ClienteFila } from "./datos";
import { FormCliente, Modal } from "./Formularios";
import { alertas, cumplimiento, dias, fecha, iniciales, nombreDe, semanaPrograma } from "./logica";

type Pest = "activo" | "inactivo" | "todas";

export function VistaListado() {
  const { sesion, aviso, editor } = useMarketing();
  const router = useRouter();
  const [nueva, setNueva] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const crear = async (d: Parameters<typeof guardarCliente>[2]) => {
    setGuardando(true);
    try { const id = await guardarCliente(sesion.empresaId, null, d); router.push(`/clientes/${id}`); }
    catch (e) { aviso("No se pudo crear: " + (e as Error).message); setGuardando(false); }
  };
  const [lista, setLista] = useState<ClienteFila[] | null>(null);
  const [pest, setPest] = useState<Pest>("activo");
  const [q, setQ] = useState("");
  const [coach, setCoach] = useState("");
  const [soloAvisos, setSoloAvisos] = useState(false);

  useEffect(() => {
    leerClientes(sesion.empresaId).then(setLista, (e) => { setLista([]); aviso("No se pudieron leer las clientas: " + e.message); });
  }, [sesion.empresaId, aviso]);

  const activas = useMemo(() => (lista ?? []).filter((c) => c.estado === "activo"), [lista]);
  const coaches = useMemo(() => [...new Set((lista ?? []).map((c) => c.coach ?? "Sin coach"))].sort(), [lista]);
  const resumen = useMemo(() => ({
    activas: activas.length,
    pausa: activas.filter((c) => c.en_pausa).length,
    sinSeg: activas.filter((c) => { const d = dias(c.ult_semana); return d == null || d > 14; }).length,
    terminan: activas.filter((c) => { if (!c.fin) return false; const f = -dias(c.fin)!; return f >= 0 && f <= 28; }).length,
    pendientes: activas.filter((c) => c.pendientes > 0).length,
  }), [activas]);

  const filas = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (lista ?? []).filter((c) =>
      (pest === "todas" || c.estado === pest) &&
      (!coach || (c.coach ?? "Sin coach") === coach) &&
      (!t || nombreDe(c).toLowerCase().includes(t) || (c.telefono ?? "").includes(t)) &&
      (!soloAvisos || alertas(c).length > 0));
  }, [lista, pest, q, coach, soloAvisos]);

  const n = (k: Pest) => (lista ?? []).filter((c) => k === "todas" || c.estado === k).length;

  return (
    <>
      <div className="cli-cab">
        <h1>Clientes</h1>
        <nav className="ven-tabs" aria-label="Estado">
          {([["activo", "Activas"], ["inactivo", "Archivadas"], ["todas", "Todas"]] as [Pest, string][]).map(([k, t]) => (
            <button key={k} type="button" className={"ven-tab cli-tabbtn" + (pest === k ? " on" : "")} onClick={() => setPest(k)}>{t} <span className="cli-n">{lista ? n(k) : "…"}</span></button>
          ))}
        </nav>
        <span className="sp" />
        {editor && <button type="button" className="btn primary cli-nueva" onClick={() => setNueva(true)}>+ Añadir clienta</button>}
      </div>
      {nueva && <Modal titulo="Nueva clienta" onCerrar={() => setNueva(false)}><FormCliente empresaId={sesion.empresaId} guardando={guardando} onGuardar={crear} onCancelar={() => setNueva(false)} /></Modal>}

      <div className="cli-kpis">
        <div className="cli-kpi"><b>{resumen.activas}</b><span>Activas</span></div>
        <button type="button" className="cli-kpi" onClick={() => { setPest("activo"); setSoloAvisos(true); }}><b className={resumen.sinSeg ? "r" : ""}>{resumen.sinSeg}</b><span>Sin seguimiento +2 sem</span></button>
        <div className="cli-kpi"><b className={resumen.terminan ? "a" : ""}>{resumen.terminan}</b><span>Terminan en 4 sem</span></div>
        <div className="cli-kpi"><b className={resumen.pendientes ? "r" : ""}>{resumen.pendientes}</b><span>Con pagos pendientes</span></div>
        <div className="cli-kpi"><b>{resumen.pausa}</b><span>En pausa</span></div>
      </div>

      <div className="bar">
        <input className="cli-buscar" type="search" placeholder="Buscar por nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar clienta" />
        <select className="gc-sel cli-sel" value={coach} onChange={(e) => setCoach(e.target.value)} aria-label="Coach">
          <option value="">Todos los coaches</option>
          {coaches.map((c) => <option key={c}>{c}</option>)}
        </select>
        <label className="cli-check"><input type="checkbox" checked={soloAvisos} onChange={(e) => setSoloAvisos(e.target.checked)} /> Solo con avisos</label>
        <span className="sp" />
        <span className="meta">{filas.length} clienta{filas.length === 1 ? "" : "s"}</span>
      </div>

      {!lista ? <div className="empty">Cargando clientas…</div> : !filas.length ? <div className="empty">No hay clientas con estos filtros.</div> : (
        <div className="cli-tabla-wrap">
          <table className="cli-tabla">
            <thead><tr><th>Clienta</th><th>Programa</th><th>Peso</th><th>Entrenos 4 sem</th><th>Último seguimiento</th><th>Último pago</th><th>Avisos</th></tr></thead>
            <tbody>
              {filas.map((c) => {
                const nom = nombreDe(c), sp = semanaPrograma(c), cu = cumplimiento(c), al = alertas(c);
                const dif = c.peso_ini != null && c.peso_ult != null ? +(c.peso_ult - c.peso_ini).toFixed(1) : null;
                return (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/clientes/${c.id}`} className="cli-quien">
                        <span className="cli-av" aria-hidden>{iniciales(nom)}</span>
                        <span><b>{nom}</b><span className="meta">{c.coach ?? "Sin coach"}{c.sin_gym ? " · en casa" : ""}</span></span>
                      </Link>
                    </td>
                    <td>{sp ? <><span className="cli-prog" aria-hidden><i style={{ width: `${(sp.actual / sp.total) * 100}%` }} /></span><span className="meta">Sem {sp.actual} de {sp.total}</span></> : <span className="meta">—</span>}</td>
                    <td>{c.peso_ult ?? c.peso_ini ?? "—"}{(c.peso_ult ?? c.peso_ini) != null && " kg"}{dif != null && dif !== 0 && <span className={"cli-dif " + (dif < 0 ? "g" : "r")}> {dif > 0 ? "+" : ""}{dif}</span>}</td>
                    <td>{cu == null ? <span className="meta">—</span> : <span className={"pill " + (cu >= 75 ? "good" : cu >= 40 ? "warn" : "bad")}>{cu}%</span>}</td>
                    <td>{fecha(c.ult_semana)}</td>
                    <td>{fecha(c.ult_pago)}</td>
                    <td><div className="cli-avisos">{al.map((a) => <span key={a.t} className={"pill " + a.nivel}>{a.t}</span>)}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
