"use client";
// «Revisar calendario» (como en GHL): las horas de los próximos días de un calendario o enlace.
// Verde = se ofrece a los leads; gris = no, y al pulsarla se ve el porqué (por closer) para poder corregirlo.
import { useEffect, useState } from "react";
import { revisarCalendario, type Revision } from "../datos";
import type { Agenda, HuecoRevisado } from "../logica";

const horaTxt = (d: string) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const diaTxt = (f: string) => new Date(f + "T12:00:00").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");

export function RevisarCalendario({ eid, agenda, enlace, onCerrar }: { eid: string; agenda: Agenda; enlace: string | null; onCerrar: () => void }) {
  const [cual, setCual] = useState<string | null>(enlace);
  const [dias, setDias] = useState(7);
  // El resultado lleva la clave de lo pedido: si no coincide con lo elegido ahora, aún está cargando.
  const clave = `${cual ?? ""}|${dias}`;
  const [res, setRes] = useState<{ k: string; r?: Revision; error?: string } | null>(null);
  const r = res?.k === clave ? res.r ?? null : null, error = res?.k === clave ? res.error ?? null : null;
  const [sel, setSel] = useState<HuecoRevisado | null>(null);
  const [soloOcupadas, setSoloOcupadas] = useState(false);

  useEffect(() => {
    let vivo = true;
    revisarCalendario(eid, agenda.id, cual, dias).then((x) => vivo && setRes({ k: clave, r: x }), (e) => vivo && setRes({ k: clave, error: (e as Error).message }));
    return () => { vivo = false; };
  }, [eid, agenda.id, cual, dias, clave]);

  const nombre = (id: string) => r?.closers.find((c) => c.id === id)?.nombre ?? "Closer";
  const libres = r?.dias.reduce((n, d) => n + d.horas.filter((h) => h.libre).length, 0) ?? 0;

  return (
    <div className="gc-velo" onClick={onCerrar}>
      <div className="rv" role="dialog" aria-label="Revisar calendario" onClick={(e) => e.stopPropagation()}>
        <header className="rv-cab">
          <div>
            <h3>🧰 Revisar calendario</h3>
            <p className="meta">Verde = la ve el lead y puede reservarla. Gris = no se ofrece: pulsa para ver por qué.</p>
          </div>
          <button type="button" className="ge-ico" aria-label="Cerrar" onClick={onCerrar}>✕</button>
        </header>
        <div className="rv-bar">
          <select value={cual ?? ""} onChange={(e) => { setCual(e.target.value || null); setSel(null); }} aria-label="Enlace">
            <option value="">{agenda.nombre} · principal</option>
            {(agenda.enlaces ?? []).map((e) => <option key={e.slug} value={e.slug}>{agenda.nombre} · {e.nombre}</option>)}
          </select>
          <select value={dias} onChange={(e) => { setDias(Number(e.target.value)); setSel(null); }} aria-label="Días">
            {[3, 7, 14, 21].map((n) => <option key={n} value={n}>Próximos {n} días</option>)}
          </select>
          <label className="gd-ck"><input type="checkbox" checked={soloOcupadas} onChange={(e) => setSoloOcupadas(e.target.checked)} />Ocultar las que ya pasaron</label>
          {r && <span className="meta">{libres} {libres === 1 ? "hora libre" : "horas libres"} · llamadas de {r.reglas.duracion_min} min cada {r.reglas.intervalo_min} min</span>}
        </div>
        {r?.avisos.map((a) => <p key={a} className="fc-nota">⚠️ {a}</p>)}
        {error && <p className="fc-nota">No se pudo revisar: {error}</p>}
        {!r && !error && <div className="empty">Revisando horarios, Google Calendar y llamadas…</div>}
        {r && (
          <div className="rv-cuerpo">
            <div className="rv-dias">
              {r.dias.map((d) => (
                <div key={d.fecha} className="rv-dia">
                  <h4>{diaTxt(d.fecha)}<small>{d.horas.filter((h) => h.libre).length} libres</small></h4>
                  {d.horas.filter((h) => !soloOcupadas || h.motivo !== "Ya ha pasado").map((h) => (
                    <button type="button" key={h.inicio} className={"rv-h" + (h.libre ? " libre" : "") + (sel?.inicio === h.inicio ? " on" : "")} onClick={() => setSel(h)}
                      title={h.libre ? `Libre: ${h.libres.map(nombre).join(", ")}` : h.motivo}>
                      {horaTxt(h.inicio)}{!h.libre && <span>{h.motivo}</span>}
                    </button>
                  ))}
                  {!d.horas.length && <p className="meta">—</p>}
                </div>
              ))}
            </div>
            <aside className="rv-det">
              {!sel ? <p className="meta">Pulsa una hora para ver el detalle.</p> : <>
                <h4>{new Date(sel.inicio).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</h4>
                {sel.libre ? <p className="rv-ok">✅ Libre. La pueden reservar con: {sel.libres.map(nombre).join(", ")}.</p> : <>
                  <p className="rv-no">⛔ {sel.motivo}</p>
                  {sel.detalle.length > 0 && <ul>{sel.detalle.map((x) => <li key={x.equipo_id}><b>{nombre(x.equipo_id)}:</b> {x.motivo}</li>)}</ul>}
                  <p className="meta">{consejo(sel)}</p>
                </>}
              </>}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

/** Qué tocar para que esa hora se ofrezca. */
function consejo(h: HuecoRevisado): string {
  const m = h.motivo + " " + h.detalle.map((x) => x.motivo).join(" ");
  if (m.includes("aviso mínimo")) return "Se cambia en Reglas de reserva (o en el enlace) › Aviso mínimo.";
  if (m.includes("horario de este enlace")) return "Se cambia en Enlaces de reserva › Horario de este enlace.";
  if (m.includes("días vista")) return "Se cambia en Reglas de reserva › Intervalo de fechas (o «Días vista» del enlace).";
  if (m.includes("No trabaja") || m.includes("cerrado")) return "Se cambia en Disponibilidad (horario del closer o días abiertos/cerrados).";
  if (m.includes("Google")) return "Está ocupado en su Google Calendar. Si no debería contar, quita ese evento o márcalo como «Disponible» en Google.";
  if (m.includes("Llamada con")) return "Tiene otra llamada a esa hora.";
  if (m.includes("lleno")) return "Se cambia en Reglas de reserva › Máximo de reservas por franja.";
  if (m.includes("intervalo")) return "Las horas salen cada «Intervalo» desde el inicio del horario del closer.";
  if (m.includes("desactivado")) return "Actívalo en Configuración › Calendarios o en Disponibilidad.";
  return "";
}
