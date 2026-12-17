"use client";
// CRM › Grabaciones: todas las llamadas grabadas (Meet o Zoom), con buscador en lo que se dijo, filtros por tipo, closer/coach y estado,
// y las que se quedaron sin grabar. Cada fila abre la página de la llamada.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerEquipo } from "@/ventas/datos";
import type { Persona } from "@/ventas/logica";
import { duracion, ESTADOS_GRAB, leerGrabaciones, leerGrupos, leerTipos, POR_PAGINA_GRAB, TEMPERATURA, type FiltroGrab, type GrabacionFila, type GrupoEquipo, type TipoLlamada } from "../grabaciones";
import { fHora } from "../tipos";
import { Cabecera, Chip, Paginas, useRetraso } from "./Cabecera";

const PERIODOS: { k: NonNullable<FiltroGrab["periodo"]>; t: string }[] = [
  { k: "7", t: "Últimos 7 días" }, { k: "30", t: "Últimos 30 días" }, { k: "90", t: "Últimos 90 días" }, { k: "todas", t: "Todas" }, { k: "proximas", t: "Próximas" },
];

/** Puntuación como «72 / 100» con color. */
export function Nota({ total, max }: { total: number; max: number }) {
  if (!max) return null;
  const p = total / max, c = p >= 0.75 ? "#1d8a4b" : p >= 0.5 ? "#f47230" : "#d93025";
  return <span className="gr-nota" style={{ color: c, borderColor: c }}>{Math.round(total)}<small>/{max}</small></span>;
}

export function VistaGrabaciones() {
  const { sesion, admin, aviso } = useMarketing();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState("");
  const [equipo, setEquipo] = useState("");
  const [estado, setEstado] = useState("");
  const [periodo, setPeriodo] = useState<FiltroGrab["periodo"]>("30");
  const [pagina, setPagina] = useState(0);
  const [tipos, setTipos] = useState<TipoLlamada[]>([]);
  const [eq, setEq] = useState<Persona[]>([]);
  const [grupos, setGrupos] = useState<GrupoEquipo[]>([]);
  const [res, setRes] = useState<{ filas: GrabacionFila[]; total: number } | null>(null);
  const qd = useRetraso(q, 450);

  useEffect(() => {
    leerTipos(sesion.empresaId).then(setTipos, () => {});
    leerGrupos(sesion.empresaId).then(setGrupos, () => {});
    leerEquipo(sesion.empresaId).then((l) => {
      setEq(l);
      // Un closer o coach empieza viendo sus llamadas.
      const yo = l.find((p) => p.user_id === sesion.userId);
      if (yo && !admin) setEquipo(yo.id);
    }, () => {});
  }, [sesion.empresaId, sesion.userId, admin]);

  useEffect(() => {
    let vivo = true;
    leerGrabaciones(sesion.empresaId, { q: qd, tipo, equipo, estado, periodo, pagina })
      .then((r) => vivo && setRes(r), (e) => aviso("No se pudieron leer las grabaciones: " + e.message));
    return () => { vivo = false; };
  }, [sesion.empresaId, qd, tipo, equipo, estado, periodo, pagina, aviso]);

  const tipoDe = useMemo(() => Object.fromEntries(tipos.map((t) => [t.id, t])), [tipos]);
  const nombreEq = (id: string) => eq.find((p) => p.id === id)?.nombre ?? "—";
  const reset = () => setPagina(0);

  return (
    <>
      <Cabecera extra={admin && <Link className="btn" href="/crm/grabaciones/tipos">⚙ Tipos de llamada y equipos</Link>} />
      <div className="crm-bar">
        <input type="search" placeholder="Buscar en lo que se dijo: «precio», «mi pareja», un nombre…" value={q} onChange={(e) => { reset(); setQ(e.target.value); }} style={{ minWidth: 300 }} />
        <select value={tipo} onChange={(e) => { reset(); setTipo(e.target.value); }} aria-label="Tipo">
          <option value="">Todos los tipos</option>
          {tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          <option value="_sin">Sin tipo</option>
        </select>
        <select value={equipo} onChange={(e) => { reset(); setEquipo(e.target.value); }} aria-label="Closer o coach">
          <option value="">Todo el equipo</option>
          {eq.filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
        <select value={estado} onChange={(e) => { reset(); setEstado(e.target.value); }} aria-label="Estado">
          <option value="">Todos los estados</option>
          {Object.entries(ESTADOS_GRAB).map(([k, v]) => <option key={k} value={k}>{v.t}</option>)}
        </select>
        <select value={periodo} onChange={(e) => { reset(); setPeriodo(e.target.value as FiltroGrab["periodo"]); }} aria-label="Periodo">{PERIODOS.map((p) => <option key={p.k} value={p.k}>{p.t}</option>)}</select>
        <span className="sp" />
        {res && <span className="crm-tot">{res.total.toLocaleString("es-ES")} llamadas</span>}
      </div>
      {!res ? <p className="crm-vacio">Cargando…</p> : !res.filas.length ? (
        <p className="crm-vacio">{q ? "Ninguna llamada dice eso." : "Aún no hay llamadas con esos filtros. Se apuntan solas al reservar o al crear una reunión de Meet o Zoom."}</p>
      ) : (
        <div className="crm-scroll">
          <table className="crm-tabla">
            <thead><tr><th>Llamada</th><th>Con</th><th>Tipo</th><th>Equipo</th><th>Estado</th><th>Resultado</th><th className="num">Nota</th></tr></thead>
            <tbody>
              {res.filas.map((g) => {
                const t = g.tipo_id ? tipoDe[g.tipo_id] : null, e = ESTADOS_GRAB[g.estado];
                return (
                  <tr key={g.id} className="clic" onClick={() => router.push(`/crm/grabacion/${g.id}`)}>
                    <td>{fHora(g.inicio)}<div className="m">{g.proveedor === "zoom" ? "Zoom" : "Meet"}{g.duracion_s ? " · " + duracion(g.duracion_s) : ""}</div></td>
                    <td className="n">
                      {g.es_equipo ? `Reunión de equipo${grupos.find((x) => x.id === g.grupo_id) ? " · " + grupos.find((x) => x.id === g.grupo_id)!.nombre : ""}` : g.mkt_personas?.nombre ?? g.invitados?.[0]?.nombre ?? g.invitados?.[0]?.email ?? g.titulo ?? "—"}
                      <div className="m">{[g.cliente_id && `Clienta${g.semana ? " · semana " + g.semana : ""}`, !g.es_equipo && g.titulo].filter(Boolean).join(" · ")}</div>
                      {g.trozo && <div className="gr-trozo">…{g.trozo.replace(/[«»]/g, "")}…</div>}
                    </td>
                    <td>{t ? <Chip t={t.nombre} c={t.color} /> : <span className="m">—</span>}</td>
                    <td>{g.equipo_ids?.length ? g.equipo_ids.map(nombreEq).join(", ") : g.equipo_id ? nombreEq(g.equipo_id) : "—"}</td>
                    <td><Chip t={e.t} c={e.c} />{g.estado === "sin_grabacion" && g.motivo && <div className="m">{g.motivo}</div>}{g.estado === "programada" && g.activacion?.ok === false && <div className="m" style={{ color: "#d93025" }}>⚠ No se grabará: {g.activacion.motivo}</div>}</td>
                    <td>{g.resumen?.resultado ?? <span className="m">—</span>}{g.resumen?.temperatura && <div className="m">{TEMPERATURA[g.resumen.temperatura]?.t}</div>}</td>
                    <td className="num">{g.analisis ? <Nota total={g.analisis.total} max={g.analisis.max} /> : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {res && <Paginas pagina={pagina} total={res.total} por={POR_PAGINA_GRAB} ir={setPagina} />}
    </>
  );
}
