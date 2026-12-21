"use client";
// Panel de Marketing: sale de los embudos de la app. Arriba, la suma de todos (inversión, agendas, cierres, CAC, ROAS);
// debajo, cada embudo mes a mes (cada edición cuenta en el mes de su fecha clave) con su vista Resumen o la completa.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { panel as infoPanel } from "./catalogo";
import { datosEmbudos, leerObjetivos, type EmbudoMes } from "./datos";
import { Fuente, Pestanas, QueMirar, SelectorFecha, TablaAnual, Tarjetas, mesTexto, ultimoMes } from "./Comunes";
import type { Datos, Objetivos } from "./logica";
import "./metricas.css";

export function VistaMarketing() {
  const { sesion } = useMarketing();
  const eid = sesion.empresaId, info = infoPanel("marketing");
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState<number | null>(null);
  const [d, setD] = useState<{ embudos: EmbudoMes[]; total: Datos } | null>(null);
  const [obj, setObj] = useState<Objetivos>({ mes: new Map(), anio: new Map() });
  const [completa, setCompleta] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    Promise.all([datosEmbudos(eid), leerObjetivos(eid, [anio - 1, anio])]).then(([x, o]) => { if (vivo) { setD(x); setObj(o); setError(null); } },
      (e) => { if (vivo) setError((e as Error).message); });
    return () => { vivo = false; };
  }, [eid, anio]);

  const anios = useMemo(() => {
    const s = new Set<number>([hoy.getFullYear(), anio]);
    for (const k of d?.total.keys() ?? []) s.add(Number(k.split("|")[1]));
    return [...s].sort((a, b) => b - a);
  }, [d, anio]); // eslint-disable-line react-hooks/exhaustive-deps
  const mesVista = mes ?? (d ? ultimoMes(info.defs, d.total, anio) || (anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 12) : 0);

  if (error) return <div className="empty">No se pudo cargar el panel: {error}</div>;
  const ctx = d ? { defs: info.defs, datos: d.total, obj, anio, mes: mesVista } : null;
  return (
    <section className="mt">
      <Pestanas />
      <div className="mt-cab">
        <h1>{info.t} <span className="meta">· {mesTexto(anio, mesVista)}</span></h1>
        <SelectorFecha anios={anios} anio={anio} mes={mesVista} onAnio={(a) => { setAnio(a); setMes(null); }} onMes={setMes} />
        <Link className="btn ghost" href="/marketing/instagram">Panel de Instagram →</Link>
        <Link className="btn ghost" href="/marketing/anuncios">Anuncios →</Link>
      </div>
      {!d || !ctx ? <div className="empty">Cargando…</div> : (
        <>
          <Tarjetas ks={info.defs.filter((x) => x.tarjeta).map((x) => x.k)} {...ctx} />
          <QueMirar ks={info.defs.map((x) => x.k)} {...ctx} />
          <h2 className="mt-h2">Todos los embudos · {anio} mes a mes</h2>
          <TablaAnual ks={info.defs.map((x) => x.k)} onMes={setMes} {...ctx} />
          {d.embudos.map((e) => (
            <div key={e.id} className="mt-embudo">
              <div className="mt-cab">
                <h2 className="mt-h2"><Link href={`/marketing/embudos/${e.id}`}>{e.nombre}</Link> <span className="meta">· {e.ediciones} ediciones</span></h2>
                <label className="meta"><input type="checkbox" checked={!!completa[e.id]} onChange={(x) => setCompleta({ ...completa, [e.id]: x.target.checked })} /> Ver todas las filas</label>
              </div>
              {e.ediciones ? (
                <TablaAnual ks={completa[e.id] ? e.visibles : e.resumen} defs={e.defs} datos={e.datos} obj={obj} anio={anio} mes={mesVista} onMes={setMes} />
              ) : <p className="meta">Este embudo aún no tiene ediciones con fecha.</p>}
            </div>
          ))}
          {!d.embudos.length && <div className="empty">No hay embudos. Créalos en <Link href="/marketing/embudos">Embudos</Link>.</div>}
        </>
      )}
      <Fuente texto={info.fuente + ". Las filas de cada embudo son las de su vista «Resumen» (se cambian en el propio embudo)."} />
    </section>
  );
}
