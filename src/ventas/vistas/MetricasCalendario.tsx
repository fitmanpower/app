"use client";
// Métricas de los calendarios (fuera del editor, en la lista): hasta dónde llega la gente en la página de reserva,
// entre las fechas que elijas.
import { useEffect, useState } from "react";
import { leerFormularios as leerFrm, type Formulario as Frm } from "@/formularios/datos";
import type { Agenda } from "../logica";
import { Embudo } from "./FormularioCalendario";

const hoy = () => new Date().toLocaleDateString("sv-SE");
const haceDias = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv-SE");
const RAPIDOS = [{ t: "Hoy", d: 0 }, { t: "7 días", d: 6 }, { t: "30 días", d: 29 }, { t: "90 días", d: 89 }];

export function MetricasCalendario({ agendas, inicial, onCerrar }: { agendas: Agenda[]; inicial: string; onCerrar: () => void }) {
  const [id, setId] = useState(inicial);
  // "*" = todos los enlaces, "" = el principal, slug = ese enlace.
  const [enl, setEnl] = useState("*");
  const [desde, setDesde] = useState(haceDias(29));
  const [hasta, setHasta] = useState(hoy());
  const [forms, setForms] = useState<Frm[] | null>(null);
  const a = agendas.find((x) => x.id === id) ?? agendas[0];
  useEffect(() => { leerFrm(a.empresa_id).then(setForms, () => setForms([])); }, [a.empresa_id]);
  // Un enlace con formulario propio mide con sus preguntas.
  const frmId = enl !== "*" && enl ? a.enlaces?.find((e) => e.slug === enl)?.frm_id || a.frm_id : a.frm_id;
  const f = forms?.find((x) => x.id === frmId) ?? null;
  return (
    <div className="gc-velo" onClick={onCerrar}>
      <div className="rv gmc" role="dialog" aria-label="Métricas del calendario" onClick={(e) => e.stopPropagation()}>
        <header className="rv-cab">
          <div><h3>📊 Métricas del calendario</h3><p className="meta">Cuánta gente abre la página, hasta qué paso llega y cuántos reservan.</p></div>
          <button type="button" className="btn ghost" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </header>
        <div className="gmc-filtros">
          <select value={a.id} onChange={(e) => { setId(e.target.value); setEnl("*"); }} aria-label="Calendario">
            {agendas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
          {!!a.enlaces?.length && <select value={enl} onChange={(e) => setEnl(e.target.value)} aria-label="Enlace">
            <option value="*">Todos los enlaces</option>
            <option value="">Principal · /r/{a.slug}</option>
            {a.enlaces.map((e) => <option key={e.slug} value={e.slug}>{e.nombre} · /r/{e.slug}</option>)}
          </select>}
          <span className="gmc-rap">{RAPIDOS.map((r) => {
            const d = haceDias(r.d), on = desde === d && hasta === hoy();
            return <button key={r.t} type="button" className={"btn ghost" + (on ? " on" : "")} onClick={() => { setDesde(d); setHasta(hoy()); }}>{r.t}</button>;
          })}</span>
          <label>Desde <input type="date" value={desde} max={hasta} onChange={(e) => e.target.value && setDesde(e.target.value)} /></label>
          <label>Hasta <input type="date" value={hasta} min={desde} onChange={(e) => e.target.value && setHasta(e.target.value)} /></label>
        </div>
        {!a.frm_id && <p className="gfc-warn">Este calendario aún usa el formulario antiguo: solo se cuentan visitas y reservas.</p>}
        {forms ? <Embudo agenda={a} f={f} desde={desde} hasta={hasta} enlace={enl === "*" ? undefined : enl} /> : <p className="meta">Cargando…</p>}
      </div>
    </div>
  );
}
