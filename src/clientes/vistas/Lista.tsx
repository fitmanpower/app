"use client";
// Clientes › Mis clientes: activos, pausados, archivados y leads, con su plan, pagos y cumplimiento.
import { fd } from "../base";
import { clientForm } from "../acciones";
import { R, useKit } from "../kit";
import { useProgramas } from "../programas";
import { Pagina } from "../Marco";
import { Icono, Meter, Pestanas, Tabla, Who } from "../ui";
import { Vacio } from "./Inicio";
import { TablaLeads } from "./Leads";

export default function Lista() {
  const k = useKit();
  const { d, S, ui, setUi } = k;
  const programas = useProgramas(k.empresaId);
  const prof = (c: { id: string; coachId?: unknown }) => S.team[c.coachId as string]?.name || programas.get(c.id)?.[0]?.coach || "";
  const all = d.arr("clients");
  const groups: Record<string, ReturnType<typeof d.arr>> = {
    activos: all.filter((c) => !c.status || c.status === "activo"),
    pausados: all.filter((c) => c.status === "pausado"),
    archivados: all.filter((c) => c.status === "archivado"),
    leads: d.arr("leads").filter((l) => l.status !== "ganado" && l.status !== "perdido"),
  };
  const tab: string = ui.cTab;
  const tabs = <Pestanas on={tab} set={(x) => setUi({ cTab: x })}
    tabs={([["activos", "Activos"], ["pausados", "Pausados"], ["archivados", "Archivados"], ["leads", "Leads"]] as [string, string][]).map(([x, l]) => [x, <>{l} <sup>{groups[x].length}</sup></>])} />;
  let cuerpo: React.ReactNode;
  if (!all.length && !groups.leads.length) cuerpo = <><div className="head"><h1>Mis clientes</h1></div><Vacio k={k} /></>;
  else if (tab === "leads") cuerpo = <><div className="head"><h1>Mis clientes</h1></div>{tabs}<TablaLeads k={k} ls={groups.leads} /></>;
  else cuerpo = <>
    <div className="head"><h1>Mis clientes <sup>{groups[tab].length}</sup></h1></div>{tabs}
    <Tabla rows={groups[tab]} find={(c) => c.name + " " + (c.email || "") + " " + (c.tags || []).join(" ")} ph="Buscar cliente por nombre o email…"
      href={(c) => R.ficha(c.id)} empty="No hay clientes en esta pestaña."
      actions={<button className="p" onClick={() => clientForm(k)}><Icono k="plus" />Añadir nuevo cliente</button>}
      cols={[
        { l: "Cliente", v: (c) => <Who c={c} sub={c.email} />, s: (c) => c.name.toLowerCase() },
        { l: "Etiquetas", v: (c) => (c.tags || []).length ? (c.tags as string[]).map((t) => <span key={t} className="pill">{t}</span>) : <span className="muted">—</span> },
        { l: "Profesional", v: (c) => prof(c) || "Sin asignar", s: prof },
        { l: "Plan", v: (c) => { const lp = d.lastPay(c.id); return lp ? S.products[lp.productId]?.name || lp.concept : programas.get(c.id)?.[0]?.programa || "—"; } },
        { l: "Estado del plan", v: (c) => { const [s, x] = d.planState(c); return <span className={"pill " + x}>{s}</span>; }, s: (c) => d.planState(c)[0] },
        { l: "Último pago", v: (c) => fd(d.lastPay(c.id)?.date), s: (c) => d.lastPay(c.id)?.date || "" },
        { l: "Cumplimiento", v: (c) => <Meter v={d.compliance(c.id)} />, s: (c) => d.compliance(c.id) ?? -1 },
        { l: "Última actividad", v: (c) => { const a = d.lastAct(c.id); return a ? fd(a.slice(0, 10)) : "—"; }, s: (c) => d.lastAct(c.id) },
      ]} />
  </>;
  return <Pagina sec="clientes" sub="lista">{cuerpo}</Pagina>;
}
