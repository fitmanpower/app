"use client";
// Panel CEO: lo esencial de cada área en una pantalla (tarjetas del mes con objetivo y su fila mes a mes del año).
// Cada cifra sale de la fuente de su panel: Finanzas, Servicio, Setting y Closing de los Sheets; Marketing de los embudos.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { panel as infoPanel, RESUMEN_CEO, type PanelId } from "./catalogo";
import { datosDe, datosEmbudos, leerFilas, leerObjetivos, type FilaMes } from "./datos";
import { Fuente, Pestanas, QueMirar, SelectorFecha, TablaAnual, Tarjetas, mesTexto, ultimoMes } from "./Comunes";
import type { Datos, Objetivos } from "./logica";
import "./metricas.css";

export function VistaCeo() {
  const { sesion } = useMarketing();
  const eid = sesion.empresaId;
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState<number | null>(null);
  const [filas, setFilas] = useState<FilaMes[] | null>(null);
  const [mkt, setMkt] = useState<Datos>(new Map());
  const [obj, setObj] = useState<Objetivos>({ mes: new Map(), anio: new Map() });
  const [error, setError] = useState<string | null>(null);

  const [vuelta, setVuelta] = useState(0);
  const cargar = () => setVuelta((x) => x + 1);
  useEffect(() => {
    let vivo = true;
    Promise.all([
        leerFilas(eid, ["finanzas", "servicio", "setting", "closing"], [anio - 1, anio], true),
        leerObjetivos(eid, [anio - 1, anio]),
        datosEmbudos(eid).catch(() => ({ total: new Map() as Datos })),
    ]).then(([f, o, e]) => { if (vivo) { setFilas(f); setObj(o); setMkt(e.total); setError(null); } },
      (e) => { if (vivo) setError((e as Error).message); });
    return () => { vivo = false; };
  }, [eid, anio, vuelta]);

  const datos = useMemo(() => {
    const d = datosDe(filas ?? []);
    return (p: PanelId) => (p === "marketing" ? mkt : d);
  }, [filas, mkt]);
  const anios = useMemo(() => { const s = new Set<number>([hoy.getFullYear(), anio]); for (const f of filas ?? []) s.add(f.anio); return [...s].sort((a, b) => b - a); }, [filas, anio]); // eslint-disable-line react-hooks/exhaustive-deps
  const mesVista = mes ?? (filas ? ultimoMes(infoPanel("finanzas").defs, datos("finanzas"), anio) || (anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 12) : 0);

  if (error) return <div className="empty">No se pudo cargar el panel: {error}</div>;
  return (
    <section className="mt">
      <Pestanas />
      <div className="mt-cab">
        <h1>CEO <span className="meta">· {mesTexto(anio, mesVista)}</span></h1>
        <SelectorFecha anios={anios} anio={anio} mes={mesVista} onAnio={(a) => { setAnio(a); setMes(null); }} onMes={setMes} />
      </div>
      {!filas ? <div className="empty">Cargando…</div> : RESUMEN_CEO.map(({ panel, ks }) => {
        const info = infoPanel(panel);
        const ctx = { defs: info.defs, datos: datos(panel), obj, anio, mes: mesVista };
        const ve = sesion.apartados.includes(`metricas_${panel}`);
        return (
          <div key={panel} className="mt-area">
            <div className="mt-cab">
              <h2 className="mt-h2">{ve ? <Link href={info.ruta}>{info.t} →</Link> : info.t}</h2>
              <span className="meta">{info.fuente}</span>
            </div>
            <Tarjetas ks={ks} {...ctx} />
            <QueMirar ks={ks} {...ctx} />
            <TablaAnual ks={ks} compacta onMes={setMes} {...ctx} />
          </div>
        );
      })}
      <Fuente texto="cada área, la de su panel (Sheets de Finanzas, Cuadro de mandos › CEO y Marketing y ventas; embudos de la app)" sheets alActualizar={cargar} />
    </section>
  );
}
