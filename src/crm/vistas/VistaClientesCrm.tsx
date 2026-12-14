"use client";
// CRM › Clientes (coach): personas que han comprado, con su coach, fecha de venta y enlace a su ficha de cliente.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerPersonas, leerValores, miNombre, POR_PAGINA } from "../datos";
import { euros, fDia, nombreDe, type PersonaCrm } from "../tipos";
import { Cabecera, Paginas, useRetraso } from "./Cabecera";

export function VistaClientesCrm() {
  const { sesion, aviso } = useMarketing();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [coach, setCoach] = useState<string | null>(null);
  const [coaches, setCoaches] = useState<string[]>([]);
  const [pagina, setPagina] = useState(0);
  const [res, setRes] = useState<{ filas: PersonaCrm[]; total: number } | null>(null);
  const qd = useRetraso(q);

  useEffect(() => {
    Promise.all([leerValores(sesion.empresaId), miNombre(sesion.empresaId, sesion.userId)]).then(([v, yo]) => {
      setCoaches(v.coaches);
      setCoach(yo && v.coaches.includes(yo) ? yo : "");
    }, () => setCoach(""));
  }, [sesion.empresaId, sesion.userId]);
  useEffect(() => {
    if (coach === null) return;
    let vivo = true;
    leerPersonas(sesion.empresaId, { q: qd, soloClientes: true, coach: coach || undefined, orden: "venta", pagina })
      .then((r) => vivo && setRes(r), (e) => aviso("No se pudieron leer los clientes: " + e.message));
    return () => { vivo = false; };
  }, [sesion.empresaId, qd, coach, pagina, aviso]);

  return (
    <>
      <Cabecera />
      <p className="crm-aviso">Aquí irá todo lo de cada cliente (peso, entrenos, seguimientos y fotos) para enlazarlo con el contenido y los casos de éxito. Por ahora, desde la ficha se abre su ficha en Clientes.</p>
      <div className="crm-bar">
        <input type="search" placeholder="Buscar cliente" value={q} onChange={(e) => { setPagina(0); setQ(e.target.value); }} />
        <select value={coach ?? ""} onChange={(e) => { setPagina(0); setCoach(e.target.value); }} aria-label="Coach">
          <option value="">Todos los coaches</option>
          {coaches.map((c) => <option key={c}>{c}</option>)}
        </select>
        <span className="sp" />
        {res && <span className="crm-tot">{res.total.toLocaleString("es-ES")} clientes</span>}
      </div>
      {!res ? <p className="crm-vacio">Cargando…</p> : !res.filas.length ? <p className="crm-vacio">No hay clientes con esos filtros.</p> : (
        <div className="crm-scroll">
          <table className="crm-tabla">
            <thead><tr><th>Cliente</th><th>Coach</th><th>Compra</th><th>Closer</th><th>Origen</th><th className="num">Importe</th></tr></thead>
            <tbody>
              {res.filas.map((p) => (
                <tr key={p.id} className="clic" onClick={() => router.push(`/crm/persona/${p.id}`)}>
                  <td className="n">{nombreDe(p)}<div className="m">{p.email ?? (p.instagram ? "@" + p.instagram : "")}</div></td>
                  <td>{p.coach ?? "—"}</td>
                  <td>{fDia(p.venta_at)}</td>
                  <td>{p.closer ?? "—"}</td>
                  <td>{p.canal ?? "—"}<div className="m">{p.angulo ?? ""}</div></td>
                  <td className="num">{euros(p.importe)}</td>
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
