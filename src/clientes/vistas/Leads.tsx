"use client";
// Marketing › Leads: personas interesadas, su estado y paso a cliente.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fd, today } from "../base";
import { uid } from "../datos";
import { R, useKit, type Kit } from "../kit";
import { Pagina } from "../Marco";
import { Fld, Icono, Sel, Ta, Tabla } from "../ui";

export const LST: [string, string][] = [["nuevo", "Nuevo"], ["contactado", "Contactado"], ["prueba", "Sesión de prueba"], ["ganado", "Cliente"], ["perdido", "Perdido"]];

export function leadForm(k: Kit, l0?: any) {
  const isNew = !l0;
  const l = l0 || { id: uid(), status: "nuevo", date: today(), source: "Instagram" };
  k.form({
    titulo: isNew ? "Nuevo lead" : "Editar lead",
    cuerpo: <>
      <div className="f2">
        <Fld n="name" l="Nombre" v={l.name} req />
        <Fld n="email" l="Email" v={l.email} t="email" />
        <Fld n="phone" l="Teléfono" v={l.phone} t="tel" />
        <Sel n="source" l="Origen" v={l.source} opts={["Instagram", "Web", "Recomendación", "Google", "WhatsApp", "Otro"]} />
        <Sel n="status" l="Estado" v={l.status} opts={LST} />
        <Sel n="productId" l="Interesado en" v={l.productId || ""} opts={[["", "—"], ...k.d.arr("products").map((p) => [p.id, p.name] as [string, string])]} />
      </div>
      <Ta n="notes" l="Notas" v={l.notes} />
    </>,
    guardar: (f) => { k.put("leads", { ...l, ...f }); k.toast("Lead guardado"); },
    borrar: isNew ? null : () => k.del("leads", l.id, "Lead"),
  });
}

function pasarACliente(k: Kit, id: string) {
  const l = k.S.leads[id];
  const c = { id: uid(), name: l.name, email: l.email, phone: l.phone, status: "activo", start: today(), metrics: [], checkins: [], tags: [l.source].filter(Boolean) };
  k.put("clients", c, true);
  k.put("leads", { ...l, status: "ganado", clientId: c.id }, true);
  k.toast("Lead convertido en cliente");
  k.go(R.ficha(c.id, "informacion"));
}

export function TablaLeads({ k, ls }: { k: Kit; ls: any[] }) {
  return (
    <Tabla rows={ls} find={(l) => l.name + " " + (l.email || "") + " " + (l.source || "")} ph="Busca por nombre"
      actions={<button className="p" onClick={() => leadForm(k)}><Icono k="plus" />Añadir lead</button>}
      empty="Sin leads. Añade aquí a las personas interesadas en tus servicios."
      cols={[
        { l: "Nombre", v: (l) => <div className="who"><span className="av">{(l.name || "?").slice(0, 2).toUpperCase()}</span><div><b>{l.name}</b>{l.email && <small>{l.email}</small>}</div></div>, s: (l) => l.name },
        { l: "Teléfono", v: (l) => l.phone || "—" },
        { l: "Origen", v: (l) => l.source || "—" },
        { l: "Interés", v: (l) => k.S.products[l.productId]?.name || "—" },
        { l: "Estado", v: (l) => <span className={"pill " + (l.status === "ganado" ? "ok" : l.status === "perdido" ? "bad" : l.status === "nuevo" ? "y" : "")}>{(LST.find((x) => x[0] === l.status) || LST[0])[1]}</span>, s: (l) => LST.findIndex((x) => x[0] === l.status) },
        { l: "Alta", v: (l) => fd(l.date), s: (l) => l.date },
        { l: "", v: (l) => <div className="row"><button className="s" onClick={(e) => { e.stopPropagation(); leadForm(k, l); }}>Editar</button>
          {l.status !== "ganado" && <button className="s y" onClick={(e) => { e.stopPropagation(); pasarACliente(k, l.id); }}>Pasar a cliente</button>}</div> },
      ]} />
  );
}

export default function Leads() {
  const k = useKit();
  const ls = k.d.arr("leads");
  const cnt = (s: string) => ls.filter((l) => l.status === s).length;
  return (
    <Pagina sec="marketing" sub="leads">
      <div className="head"><h1>Leads <sup>{ls.length}</sup></h1></div>
      <div className="grid g4" style={{ marginBottom: 16, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,140px),1fr))" }}>
        {LST.map(([s, l]) => <div key={s} className={"card kpi " + (s === "ganado" ? "y" : "")}><b>{cnt(s)}</b><span>{l}</span></div>)}
      </div>
      <div className="card f" style={{ marginBottom: 16 }}><b>Conversión</b> <span className="muted">{ls.length ? Math.round((cnt("ganado") / ls.length) * 100) : 0} % de los leads se han convertido en clientes.</span></div>
      <TablaLeads k={k} ls={ls} />
    </Pagina>
  );
}
