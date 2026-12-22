"use client";
// Lista de secuencias (automatizaciones de email).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { nf } from "./datos";
import { crearSecuencia, leerSecuencias, resumenSecuencias, type EstadoSecuencia, type Secuencia } from "./datosSecuencias";
import { todos } from "./pasos";

export const ESTADOS_SEC: Record<EstadoSecuencia, { t: string; c: string }> = { borrador: { t: "Borrador", c: "" }, activa: { t: "Activa", c: "good" }, pausada: { t: "Pausada", c: "warn" }, archivada: { t: "Archivada", c: "" } };

export function Secuencias() {
  const { sesion, editor, aviso } = useMarketing();
  const eid = sesion.empresaId, router = useRouter();
  const [lista, setLista] = useState<Secuencia[] | null>(null);
  const [n, setN] = useState<Awaited<ReturnType<typeof resumenSecuencias>>>(new Map());
  const [nombre, setNombre] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  useEffect(() => {
    leerSecuencias(eid).then(setLista, (e) => { setLista([]); aviso("No se pudieron leer las secuencias: " + (e as Error).message); });
    resumenSecuencias(eid).then(setN, () => undefined);
  }, [eid, aviso]);
  if (!lista) return <p className="em-mut">Cargando…</p>;
  const crear = async () => { setCreando(true); try { router.push(`/emails/secuencias/${await crearSecuencia(eid, nombre!.trim())}`); setNombre(null); } catch (e) { aviso((e as Error).message); } setCreando(false); };
  return <section>
    <p className="em-mut">Emails que salen solos cuando alguien hace algo: se apunta a un webinar, reserva una llamada, hace clic… Tú decides los pasos, las esperas y las condiciones.</p>
    {editor && nombre === null && <button type="button" className="btn primary" onClick={() => setNombre("")}>+ Nueva secuencia</button>}
    {nombre !== null && <form className="em-caja" onSubmit={(e) => { e.preventDefault(); void crear(); }}>
      <label>Nombre (solo lo ves tú)<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Webinar" autoFocus /></label>
      <div className="em-fila"><button className="btn primary" disabled={!nombre.trim() || creando}>Crear y montar los pasos</button><button type="button" className="btn ghost" onClick={() => setNombre(null)}>Cancelar</button></div>
    </form>}
    {!lista.length ? nombre === null && <p className="em-vacio">Aún no hay secuencias.</p> : <div className="em-scroll"><table className="em-tabla">
      <thead><tr><th>Secuencia</th><th>Estado</th><th>Dentro ahora</th><th>Han entrado</th><th>Cumplen el objetivo</th></tr></thead>
      <tbody>{lista.map((s) => { const x = n.get(s.id), ps = todos(s.pasos); return <tr key={s.id}>
        <td><Link href={`/emails/secuencias/${s.id}`}><b>{s.nombre}</b></Link><small>{ps.length ? `${ps.length} pasos · ${ps.filter((p) => p.t === "email").length} emails` : "Sin pasos"}</small></td>
        <td><span className={"pill " + ESTADOS_SEC[s.estado].c}>{ESTADOS_SEC[s.estado].t}</span></td>
        <td>{nf(x?.dentro ?? 0)}</td><td>{nf(x?.total ?? 0)}</td><td>{s.salida.reglas.length ? nf(x?.cumplidos ?? 0) : "–"}</td></tr>; })}</tbody>
    </table></div>}
  </section>;
}
