"use client";
// CRM › Llamadas (closer): cada llamada con su origen, estado, resultado e importe. Por defecto, las del closer que ha entrado.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerLlamadas, leerValores, miNombre, POR_PAGINA, type FiltroLlamadas } from "../datos";
import { cerradaSi, colorEstado, euros, fHora, type LlamadaCrm } from "../tipos";
import { Cabecera, Chip, Paginas, useRetraso } from "./Cabecera";

const PERIODOS: { k: NonNullable<FiltroLlamadas["periodo"]>; t: string }[] = [
  { k: "proximas", t: "Próximas" }, { k: "30", t: "Últimos 30 días" }, { k: "90", t: "Últimos 90 días" }, { k: "todas", t: "Todas" },
];

export function VistaLlamadas() {
  const { sesion, aviso } = useMarketing();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [closer, setCloser] = useState<string | null>(null);
  const [estado, setEstado] = useState("");
  const [periodo, setPeriodo] = useState<FiltroLlamadas["periodo"]>("30");
  const [pagina, setPagina] = useState(0);
  const [vals, setVals] = useState<{ closers: string[]; estados: string[] }>({ closers: [], estados: [] });
  const [res, setRes] = useState<{ filas: LlamadaCrm[]; total: number } | null>(null);
  const qd = useRetraso(q);

  // Si quien entra es closer y aparece en la hoja, empieza viendo solo sus llamadas.
  useEffect(() => {
    Promise.all([leerValores(sesion.empresaId), miNombre(sesion.empresaId, sesion.userId)]).then(([v, yo]) => {
      setVals(v);
      setCloser(yo && v.closers.includes(yo) ? yo : "");
    }, () => setCloser(""));
  }, [sesion.empresaId, sesion.userId]);

  useEffect(() => {
    if (closer === null) return;
    let vivo = true;
    leerLlamadas(sesion.empresaId, { q: qd, closer: closer || undefined, estado: estado || undefined, periodo, pagina })
      .then((r) => vivo && setRes(r), (e) => aviso("No se pudieron leer las llamadas: " + e.message));
    return () => { vivo = false; };
  }, [sesion.empresaId, qd, closer, estado, periodo, pagina, aviso]);

  return (
    <>
      <Cabecera />
      <div className="crm-bar">
        <input type="search" placeholder="Buscar por nombre, email o teléfono" value={q} onChange={(e) => { setPagina(0); setQ(e.target.value); }} />
        <select value={closer ?? ""} onChange={(e) => { setPagina(0); setCloser(e.target.value); }} aria-label="Closer">
          <option value="">Todos los closers</option>
          {vals.closers.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={estado} onChange={(e) => { setPagina(0); setEstado(e.target.value); }} aria-label="Estado">
          <option value="">Todos los estados</option>
          {vals.estados.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={periodo} onChange={(e) => { setPagina(0); setPeriodo(e.target.value as FiltroLlamadas["periodo"]); }} aria-label="Periodo">{PERIODOS.map((p) => <option key={p.k} value={p.k}>{p.t}</option>)}</select>
        <span className="sp" />
        {res && <span className="crm-tot">{res.total.toLocaleString("es-ES")} llamadas</span>}
      </div>
      {!res ? <p className="crm-vacio">Cargando…</p> : !res.filas.length ? <p className="crm-vacio">No hay llamadas con esos filtros.</p> : (
        <div className="crm-scroll">
          <table className="crm-tabla">
            <thead><tr><th>Llamada</th><th>Persona</th><th>Origen</th><th>Closer</th><th>Setter</th><th>Estado</th><th>Resultado</th><th className="num">Importe</th></tr></thead>
            <tbody>
              {res.filas.map((l) => (
                <tr key={l.id} className={l.persona_id ? "clic" : ""} onClick={() => l.persona_id && router.push(`/crm/persona/${l.persona_id}`)}>
                  <td>{fHora(l.llamada_at)}<div className="m">Reservó {fHora(l.agenda_at)}</div></td>
                  <td className="n">{l.nombre ?? "—"}<div className="m">{l.instagram ? "@" + l.instagram.replace(/^@/, "") : l.telefono ?? ""}</div></td>
                  <td>{l.atribucion?.Canal ?? l.sistema ?? "—"}<div className="m">{l.atribucion?.["Ángulo anuncio"] ?? l.atribucion?.["Ángulo"] ?? l.subtipo ?? ""}</div></td>
                  <td>{l.closer ?? "—"}</td>
                  <td>{l.setter ?? "—"}</td>
                  <td><Chip t={l.estado} c={colorEstado(l.estado)} /></td>
                  <td>{cerradaSi(l) ? <Chip t={l.cerrada === "Depósito" ? "Depósito" : "Cerrada"} c="#1d8a4b" /> : l.cerrada ? <span>{l.cerrada}</span> : <span className="m">—</span>}{l.oferta && <div className="m">{l.oferta}</div>}</td>
                  <td className="num">{l.contratado ? euros(l.contratado) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {res && <Paginas pagina={pagina} total={res.total} por={POR_PAGINA} ir={setPagina} />}
    </>
  );
}
