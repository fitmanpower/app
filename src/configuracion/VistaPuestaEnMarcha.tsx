"use client";
// Configuración › Puesta en marcha: todo lo que falta conectar o configurar, con su estado real.
// Los pasos están en ./pasos.ts (añade ahí los de cada función nueva).
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { leerConexiones } from "@/marketing/embudos/datos";
import { leerAgendas, leerEquipo } from "@/ventas/datos";
import { AREAS, resumen, type DatosPM } from "./pasos";

export async function leerDatosPM(eid: string): Promise<DatosPM> {
  const [conexiones, equipo, agendas, app, sinGrabar] = await Promise.all([
    leerConexiones(eid).catch(() => []),
    leerEquipo(eid).catch(() => []),
    leerAgendas(eid).catch(() => []),
    supabase().functions.invoke("mkt-conexiones?accion=google_app_estado", { body: { empresa: eid } }).then((r) => !!(r.data as { configurada?: boolean } | null)?.configurada, () => false),
    // Llamadas próximas que no se grabarán solas (la app intentó activar la grabación y no pudo).
    Promise.resolve(supabase().from("mkt_grabaciones").select("equipo_id,motivo").eq("empresa_id", eid).eq("estado", "programada").eq("activacion->>ok", "false").limit(200))
      .then((r) => ((r.data ?? []) as { equipo_id: string; motivo: string }[]), () => []),
  ]);
  return { conexiones, equipo, agendas, googleApp: app, sinGrabar };
}

export function VistaPuestaEnMarcha() {
  const { sesion } = useMarketing();
  const [d, setD] = useState<DatosPM | null>(null);
  useEffect(() => { leerDatosPM(sesion.empresaId).then(setD); }, [sesion.empresaId]);

  if (!d) return <div className="empty">Comprobando…</div>;
  const { hechos, total } = resumen(d);
  return (
    <div className="pm">
      <div>
        <h1>Puesta en marcha</h1>
        <p className="meta">Todo lo que hay que conectar para que la app funcione al 100 %. Se comprueba solo con los datos reales: cuando algo esté hecho, se pone en verde.</p>
      </div>
      <div>
        <div className="pm-barra"><span style={{ width: `${Math.round((hechos / total) * 100)}%` }} /></div>
        <p className="meta" style={{ marginTop: 6 }}><b>{hechos} de {total}</b> pasos hechos{hechos === total ? " 🎉" : ""}</p>
      </div>
      {AREAS.map((a) => (
        <section key={a.id} className="gd-card pm-area">
          <h3>{a.titulo}</h3>
          {a.pasos.map((p) => {
            const e = p.comprobar(d);
            return (
              <div key={p.id} className={"pm-paso" + (e.ok ? " ok" : "")}>
                <span className="pm-ico" aria-hidden>{e.ok ? "✅" : p.opcional ? "⚪" : "🟡"}</span>
                <div>
                  <b>{p.titulo}{p.opcional && <span className="meta"> · opcional</span>}</b>
                  <small>{p.porque}</small>
                  {e.detalle && <small className="pm-det">{e.detalle}</small>}
                  {!e.ok && p.como && <ol>{p.como.map((c) => <li key={c}>{c}</li>)}</ol>}
                </div>
                {p.ir && !e.ok && <Link className="btn" href={p.ir.href}>{p.ir.t}</Link>}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
