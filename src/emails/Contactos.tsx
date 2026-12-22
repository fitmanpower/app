"use client";
// Listas y contactos: importar, entrada automática desde formularios, bajas y rebotes.
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import {
  accionContacto, borrarLista, crearLista, etiquetar, fecha, guardarLista, importar, leerContactos, leerCsv, leerEtiquetas, leerFormularios, leerListas, nf, POR_PAGINA,
  type Contacto, type FilaCsv, type Lista,
} from "./datos";

const ESTADOS: Record<Contacto["estado"], { t: string; c: string }> = {
  activo: { t: "Activo", c: "good" }, dormido: { t: "Dormido: no abre", c: "warn" }, baja: { t: "Se dio de baja", c: "" }, rebote: { t: "No existe o rebota", c: "bad" }, queja: { t: "Marcó spam", c: "bad" },
};

export function Contactos({ alCambiar }: { alCambiar: () => void }) {
  const { sesion, editor, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [listas, setListas] = useState<Lista[] | null>(null);
  const [forms, setForms] = useState<{ id: string; nombre: string }[]>([]);
  const [lista, setLista] = useState("");
  const pedido0 = useSearchParams().get("estado") ?? "";
  const [estado, setEstado] = useState(pedido0);
  const [etiqueta, setEtiqueta] = useState("");
  const [etiquetas, setEtiquetas] = useState<{ etiqueta: string; n: number }[]>([]);
  const [buscar, setBuscar] = useState("");
  const [pagina, setPagina] = useState(0);
  const [datos, setDatos] = useState<{ filas: Contacto[]; total: number } | null>(null);
  const [panel, setPanel] = useState<"importar" | "ajustes" | null>(null);

  const leerL = useCallback(() => leerListas(eid).then(setListas, (e) => { setListas([]); aviso((e as Error).message); }), [eid, aviso]);
  useEffect(() => { void leerL(); void leerFormularios(eid).then(setForms); leerEtiquetas(eid).then(setEtiquetas, () => undefined); }, [eid, leerL]);
  const pedido = useRef(0);
  const leerC = useCallback(() => {
    const n = ++pedido.current;
    return leerContactos(eid, { lista, estado, etiqueta, buscar, pagina }).then((d) => { if (n === pedido.current) setDatos(d); }, (e) => aviso((e as Error).message));
  }, [eid, lista, estado, etiqueta, buscar, pagina, aviso]);
  useEffect(() => { const t = setTimeout(leerC, 250); return () => clearTimeout(t); }, [leerC]);
  const todo = async () => { await Promise.all([leerL(), leerC()]); alCambiar(); };
  const accion = async (c: Contacto, a: "quitar_lista" | "baja" | "reactivar") => {
    if (a === "reactivar" && c.estado === "baja" && !window.confirm(`${c.email} se dio de baja. Reactívalo solo si te lo ha pedido.`)) return;
    try { await accionContacto(eid, [c.id], a, lista || undefined); await todo(); } catch (e) { aviso((e as Error).message); }
  };
  const etiquetarA = async (c: Contacto) => {
    const t = window.prompt(`Etiqueta para ${c.email}. Escribe una que ya tenga para quitársela.${c.etiquetas.length ? `\n\nTiene: ${c.etiquetas.join(", ")}` : ""}`)?.trim();
    if (!t) return;
    try { await etiquetar(eid, [c.id], t, !c.etiquetas.includes(t)); await leerC(); setEtiquetas(await leerEtiquetas(eid)); } catch (e) { aviso((e as Error).message); }
  };
  const actual = listas?.find((l) => l.id === lista);

  if (!listas) return <p className="em-mut">Cargando…</p>;
  return (
    <section>
      <div className="em-fila">
        <select aria-label="Lista" value={lista} onChange={(e) => { setLista(e.target.value); setPagina(0); setPanel(null); }}>
          <option value="">Todas las listas</option>{listas.map((l) => <option key={l.id} value={l.id}>{l.nombre} ({nf(l.activos)})</option>)}
        </select>
        <select aria-label="Estado" value={estado} onChange={(e) => { setEstado(e.target.value); setPagina(0); }}>
          <option value="">Cualquier estado</option>{Object.entries(ESTADOS).map(([k, x]) => <option key={k} value={k}>{x.t}</option>)}
        </select>
        {etiquetas.length > 0 && <select aria-label="Etiqueta" value={etiqueta} onChange={(e) => { setEtiqueta(e.target.value); setPagina(0); }}><option value="">Cualquier etiqueta</option>{etiquetas.map((x) => <option key={x.etiqueta} value={x.etiqueta}>{x.etiqueta} ({nf(x.n)})</option>)}</select>}
        <input type="search" aria-label="Buscar por email" placeholder="Buscar por email…" value={buscar} onChange={(e) => { setBuscar(e.target.value); setPagina(0); }} />
        <span className="sp" />
        {editor && actual && <button type="button" className="btn ghost" onClick={() => setPanel(panel === "ajustes" ? null : "ajustes")}>⚙ Lista</button>}
        {editor && <button type="button" className="btn primary" onClick={() => setPanel(panel === "importar" ? null : "importar")}>+ Añadir contactos</button>}
      </div>
      {panel === "importar" && <Importar listas={listas} inicial={lista} cerrar={() => setPanel(null)} alTerminar={async (l) => { setLista(l); setPagina(0); await leerL(); await leerC(); alCambiar(); }} />}
      {panel === "ajustes" && actual && <AjustesLista key={actual.id} l={actual} forms={forms} alGuardar={leerL} alBorrar={async () => { setLista(""); setPanel(null); await leerL(); alCambiar(); }} />}
      {!datos ? <p className="em-mut">Cargando…</p> : !datos.total ? <p className="em-vacio">{lista || estado || etiqueta || buscar ? "Nadie con estos filtros." : "Aún no hay contactos. Exporta tus contactos de GHL en CSV y añádelos aquí."}</p> : <>
        <div className="em-scroll"><table className="em-tabla">
          <thead><tr><th>Contacto</th><th>Estado</th><th>Listas</th><th>De dónde salió</th><th>Último clic o apertura</th><th /></tr></thead>
          <tbody>{datos.filas.map((c) => { const act = c.clic_at ?? c.abierto_at; return <tr key={c.id}>
            <td><b>{c.email}</b><small>{c.nombre}</small>{c.etiquetas.length > 0 && <small>🏷️ {c.etiquetas.join(", ")}</small>}</td>
            <td><span className={"pill " + ESTADOS[c.estado].c}>{ESTADOS[c.estado].t}</span>{c.estado !== "activo" && c.motivo && <small>{c.motivo}</small>}</td>
            <td>{c.listas.map((id) => listas.find((l) => l.id === id)?.nombre).filter(Boolean).join(", ")}</td>
            <td>{c.origen}</td><td>{act ? fecha(act) : "–"}</td>
            <td>{editor && <span className="em-acc">
              {lista && <button type="button" className="btn mini ghost" onClick={() => accion(c, "quitar_lista")}>Quitar de la lista</button>}
              {c.estado === "activo" && <button type="button" className="btn mini ghost" onClick={() => accion(c, "baja")}>Dar de baja</button>}
              <button type="button" className="btn mini ghost" onClick={() => etiquetarA(c)}>Etiqueta</button>
              {(c.estado === "baja" || c.estado === "dormido") && <button type="button" className="btn mini ghost" onClick={() => accion(c, "reactivar")}>{c.estado === "dormido" ? "Volver a escribirle" : "Reactivar"}</button>}
            </span>}</td>
          </tr>; })}</tbody>
        </table></div>
        <div className="em-fila"><span className="em-mut">{nf(datos.total)} contactos</span><span className="sp" />
          <button type="button" className="btn mini" disabled={!pagina} onClick={() => setPagina(pagina - 1)}>← Anterior</button>
          <button type="button" className="btn mini" disabled={(pagina + 1) * POR_PAGINA >= datos.total} onClick={() => setPagina(pagina + 1)}>Siguiente →</button></div>
      </>}
    </section>
  );
}

function AjustesLista({ l, forms, alGuardar, alBorrar }: { l: Lista; forms: { id: string; nombre: string }[]; alGuardar: () => void; alBorrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [nombre, setNombre] = useState(l.nombre);
  const [fs, setFs] = useState(l.formularios);
  return <div className="em-caja">
    <label>Nombre de la lista<input value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
    <fieldset><legend>Entran solos los que completen</legend>
      {!forms.length && <span className="em-mut">Aún no hay formularios.</span>}
      {forms.map((f) => <label key={f.id} className="em-check"><input type="checkbox" checked={fs.includes(f.id)} onChange={(e) => setFs(e.target.checked ? [...fs, f.id] : fs.filter((x) => x !== f.id))} />{f.nombre}</label>)}
      <small className="em-mut">El formulario tiene que avisar de que recibirán emails tuyos. Cuenta a partir de ahora, no las respuestas antiguas.</small>
    </fieldset>
    <div className="em-fila">
      <button type="button" className="btn primary" disabled={!nombre.trim()} onClick={async () => { try { await guardarLista(l.id, { nombre: nombre.trim(), formularios: fs }); aviso("Lista guardada"); alGuardar(); } catch (e) { aviso((e as Error).message); } }}>Guardar</button>
      <span className="sp" />
      <button type="button" className="btn danger" onClick={async () => { if (!window.confirm(`¿Borrar la lista «${l.nombre}»? Los contactos se quedan guardados, pero sin esta lista.`)) return; try { await borrarLista(sesion.empresaId, l.id); aviso("Lista borrada"); alBorrar(); } catch (e) { aviso((e as Error).message); } }}>Borrar lista</button>
    </div>
  </div>;
}

function Importar({ listas, inicial, cerrar, alTerminar }: { listas: Lista[]; inicial: string; cerrar: () => void; alTerminar: (lista: string) => Promise<void> }) {
  const { sesion, aviso } = useMarketing();
  const [lista, setLista] = useState(inicial || listas[0]?.id || "nueva");
  const [nombre, setNombre] = useState("");
  const [origen, setOrigen] = useState("");
  const [txt, setTxt] = useState("");
  const [filas, setFilas] = useState<FilaCsv[]>([]);
  const [permiso, setPermiso] = useState(false);
  const [prog, setProg] = useState<number | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const leer = (t: string) => { setTxt(t.length > 20000 ? "" : t); setFilas(leerCsv(t)); setHecho(null); };
  const enviar = async () => {
    setProg(0);
    try {
      let l = lista;
      if (l === "nueva") { l = await crearLista(sesion.empresaId, nombre); setLista(l); }
      const r = await importar(sesion.empresaId, l, filas, origen, setProg);
      const malos = r.recibidos - r.validos;
      setHecho(`Hecho: ${nf(r.validos)} contactos en la lista, ${nf(r.nuevos)} nuevos.${malos ? ` ${nf(malos)} no entraron por repetidos o mal escritos.` : ""}${r.excluidos ? ` A ${nf(r.excluidos)} no se les escribirá porque se dieron de baja, rebotan o marcaron spam.` : ""}`);
      setFilas([]); setTxt("");
      await alTerminar(l);
    } catch (e) { aviso("No se pudo importar: " + (e as Error).message); }
    setProg(null);
  };
  return <div className="em-caja">
    <h2>Añadir contactos</h2>
    <div className="em-dos">
      <label>Lista<select value={lista} onChange={(e) => setLista(e.target.value)}>{listas.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}<option value="nueva">+ Lista nueva…</option></select></label>
      {lista === "nueva" && <label>Nombre de la lista<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Webinar enero" /></label>}
      <label>¿De dónde salen?<input value={origen} onChange={(e) => setOrigen(e.target.value)} placeholder="Registro del webinar en GHL, 2026" /></label>
    </div>
    <label>Archivo CSV (con una columna de email y, si quieres, otra de nombre)
      <input type="file" accept=".csv,.txt,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) leer(await f.text()); }} /></label>
    <label>O pega los emails, uno por línea<textarea rows={3} value={txt} onChange={(e) => leer(e.target.value)} placeholder={"ana@ejemplo.com, Ana\nluis@ejemplo.com, Luis"} /></label>
    {filas.length > 0 && <p><b>{nf(filas.length)} contactos leídos.</b> <span className="em-mut">Por ejemplo: {filas.slice(0, 3).map((f) => `${f.nombre ? f.nombre + " · " : ""}${f.email}`).join(" / ")}</span></p>}
    <label className="em-check"><input type="checkbox" checked={permiso} onChange={(e) => setPermiso(e.target.checked)} />Estas personas dieron su email y aceptaron recibir mis emails. No son listas compradas ni sacadas de internet.</label>
    {hecho && <p className="em-ok">{hecho}</p>}
    <div className="em-fila">
      <button type="button" className="btn primary" disabled={!filas.length || !permiso || !origen.trim() || (lista === "nueva" && !nombre.trim()) || prog !== null} onClick={enviar}>{prog !== null ? `Añadiendo… ${Math.round(prog * 100)} %` : "Añadir"}</button>
      <button type="button" className="btn ghost" onClick={cerrar}>Cerrar</button>
    </div>
  </div>;
}
