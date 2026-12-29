"use client";
// CRM › Todas las personas: cada persona que nos ha escrito o ha reservado, con su etapa, origen y quién la lleva.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { actualizarCrm, leerLeadMagnets, leerPersonas, POR_PAGINA } from "../datos";
import { ETAPAS, euros, fCorta, nombreDe, origenPersona, QUIERE_CONTACTO, viaTxt, type PersonaCrm } from "../tipos";
import { origenesActuales, sistemasDe, subsDe } from "@/marketing/logica/origenes";
import { Cabecera, Etapa, Paginas, useRetraso } from "./Cabecera";
import { Duplicados } from "./Duplicados";

export function VistaTodos() {
  const { sesion, admin, aviso } = useMarketing();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [etapa, setEtapa] = useState("");
  const [canal, setCanal] = useState("");
  const [lm, setLm] = useState(""), [lms, setLms] = useState<{ id: string; nombre: string; slug: string }[]>([]), [contacto, setContacto] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [res, setRes] = useState<{ filas: PersonaCrm[]; total: number } | null>(null);
  const [ocupado, setOcupado] = useState("");
  const [dup, setDup] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const qd = useRetraso(q);

  useEffect(() => { leerLeadMagnets(sesion.empresaId).then(setLms, () => {}); }, [sesion.empresaId]);
  useEffect(() => {
    let vivo = true;
    leerPersonas(sesion.empresaId, { q: qd, etapas: etapa ? [etapa] : [], captacion: canal.split("|")[0] || undefined, subsistema: canal.split("|")[1] || undefined, leadMagnet: lm || undefined, etiqueta: contacto ? QUIERE_CONTACTO : undefined, pagina })
      .then((r) => vivo && setRes(r), (e) => aviso("No se pudo leer el CRM: " + e.message));
    return () => { vivo = false; };
  }, [sesion.empresaId, qd, etapa, canal, lm, contacto, pagina, aviso, ocupado, recarga]);

  const accion = async (k: string, f: () => Promise<unknown>, ok: (r: any) => string) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    setOcupado(k);
    try { aviso(ok(await f())); } catch (e) { aviso((e as Error).message); }
    setOcupado("");
  };

  return (
    <>
      <Cabecera extra={admin && (
        <>
          <button className="btn" onClick={() => setDup(!dup)}>🔗 Duplicados</button>
          <button className="btn" disabled={!!ocupado} onClick={() => accion("enl", () => actualizarCrm(sesion.empresaId), (r) => `Actualizado: ${r.conversaciones} conversaciones, ${r.llamadas} llamadas y ${r.citas} citas nuevas enlazadas`)}>{ocupado === "enl" ? "Actualizando…" : "Actualizar"}</button>
        </>
      )} />
      {dup && <Duplicados empresa={sesion.empresaId} aviso={aviso} alCerrar={() => setDup(false)} alUnir={() => setRecarga((n) => n + 1)} />}
      <div className="crm-bar">
        <input type="search" placeholder="Buscar por nombre, @instagram, email o teléfono" value={q} onChange={(e) => { setPagina(0); setQ(e.target.value); }} />
        <select value={etapa} onChange={(e) => { setPagina(0); setEtapa(e.target.value); }} aria-label="Etapa">
          <option value="">Todas las etapas</option>
          {ETAPAS.map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}
        </select>
        <select value={canal} onChange={(e) => { setPagina(0); setCanal(e.target.value); }} aria-label="Origen">
          <option value="">Todos los orígenes</option>
          {sistemasDe(origenesActuales()).filter((x) => x.activo !== false).map((x) => [
            <option key={x.k} value={x.k}>{x.icono} {x.nombre}</option>,
            ...subsDe(origenesActuales()).filter((u) => u.sistema === x.k).map((u) => <option key={`${x.k}|${u.k}`} value={`${x.k}|${u.k}`}>{"\u00a0\u00a0\u00a0"}› {u.nombre}</option>),
          ])}
        </select>
        {lms.length > 0 && <select value={lm} onChange={(e) => { setPagina(0); setLm(e.target.value); }} aria-label="Lead magnet">
          <option value="">Todos los lead magnets</option>
          {lms.map((x) => <option key={x.id} value={x.id}>{x.nombre || x.slug}</option>)}
        </select>}
        {(lms.length > 0 || contacto) && <button type="button" className={`btn ${contacto ? "primary" : ""}`} aria-pressed={contacto} onClick={() => { setPagina(0); setContacto(!contacto); }}>{QUIERE_CONTACTO}</button>}
        <span className="sp" />
        {res && <span className="crm-tot">{res.total.toLocaleString("es-ES")} personas</span>}
      </div>
      {!res ? <p className="crm-vacio">Cargando…</p> : !res.filas.length ? <p className="crm-vacio">No hay nadie con esos filtros.</p> : (
        <div className="crm-scroll">
          <table className="crm-tabla">
            <thead><tr><th>Persona</th><th>Etapa</th><th>Origen</th><th>Anuncio · ángulo</th><th>Primer contacto</th><th>Último movimiento</th><th>Closer</th><th className="num">Importe</th></tr></thead>
            <tbody>
              {res.filas.map((p) => (
                <tr key={p.id} className="clic" onClick={() => router.push(`/crm/persona/${p.id}`)}>
                  <td><Link href={`/crm/persona/${p.id}`} className="n" onClick={(e) => e.stopPropagation()} style={{ color: "inherit", textDecoration: "none" }}>{nombreDe(p)}</Link>
                    {p.instagram && p.nombre !== p.instagram && <div className="m">@{p.instagram}</div>}</td>
                  <td><Etapa k={p.etapa} /></td>
                  <td>{origenPersona(p)}{p.canal && <div className="m">{p.canal}</div>}{p.momento_embudo && <div className="m">📍 {p.momento_embudo}</div>}{p.agenda_via && <div className="m">Agendó por: {viaTxt({ tipo: p.agenda_via.split(": ")[0], detalle: p.agenda_via.split(": ").slice(1).join(": ") || null })}</div>}</td>
                  <td>{p.angulo ?? "—"}{p.anuncio && <div className="m" title={p.anuncio}>{p.anuncio.length > 40 ? p.anuncio.slice(0, 40) + "…" : p.anuncio}</div>}</td>
                  <td>{fCorta(p.primer_at)}</td>
                  <td>{fCorta(p.ultimo_at)}</td>
                  <td>{p.closer ?? "—"}</td>
                  <td className="num">{p.importe ? euros(p.importe) : "—"}</td>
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
