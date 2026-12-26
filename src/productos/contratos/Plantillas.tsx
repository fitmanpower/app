"use client";
// Plantillas de contrato: lista y editor.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { useProductos } from "../Contexto";
import { EJEMPLO, importar, PLANTILLA_BASE, usadas, VARIABLES, type Ajustes, type Grupo, type Para } from "./contrato";
import { guardarPlantilla, leerAjustes, leerPlantillas, leerVentas, type Plantilla, type VentaContrato } from "./datos";
import { Documento } from "./Documento";
import { EditorTexto, type EditorRef } from "./EditorTexto";
import { EnviarContrato } from "./Enviar";
import { useEditaContratos } from "./VistaContratos";

const volver = <Link href="/productos/contratos" className="pr-volver">‹ Contratos</Link>;
const SoloEditores = () => <>{volver}<div className="empty">Las plantillas y los avisos los cambia quien lleva los productos.</div></>;

export function VistaPlantillas() {
  const { eid, productos } = useProductos(), { aviso } = useMarketing(), edita = useEditaContratos(), router = useRouter();
  const [ps, setPs] = useState<Plantilla[] | null>(null);
  const [yendo, setYendo] = useState(false);
  const [manda, setManda] = useState<{ id: string; ventas: VentaContrato[] } | null>(null);
  const abrir = async (id: string) => { setYendo(true); try { setManda({ id, ventas: await leerVentas(eid) }); } catch (e) { aviso((e as Error).message); } setYendo(false); };
  const leer = useCallback(() => leerPlantillas(eid).then(setPs, (e) => aviso("No se pudieron cargar: " + (e as Error).message)), [eid, aviso]);
  useEffect(() => { void leer(); }, [leer]);
  if (!edita) return <SoloEditores />;
  const crear = async (nombre: string, texto: string, garantia?: boolean | null, para?: Para) => { setYendo(true); try { router.push(`/productos/contratos/plantillas/${await guardarPlantilla({ empresa_id: eid, nombre, texto, ...(garantia == null ? {} : { garantia }), ...(para === "equipo" ? { para } : {}) })}`); } catch (e) { aviso("No se pudo crear: " + (e as Error).message); setYendo(false); } };
  return (
    <>
      {volver}
      <div className="pr-cab"><h1>Plantillas de contrato</h1><button type="button" className="btn primary" disabled={yendo} onClick={() => void crear("Plantilla nueva", PLANTILLA_BASE)}>＋ Plantilla</button></div>
      {!ps ? <div className="empty">Cargando…</div> : !ps.length ? <div className="empty">Crea la primera. Puedes pegar tu contrato desde Word y poner las variables donde toque.</div> : <div className="pr-lista">
        {ps.map((p) => <div key={p.id} className="pr-tarj"><Link href={`/productos/contratos/plantillas/${p.id}`} className="ct-tarj-t"><b>{p.nombre}</b></Link>
          <small>{p.para === "equipo" ? "Para el equipo" : p.productos.length ? `Para ${p.productos.map((x) => productos.find((y) => y.id === x)?.nombre).filter(Boolean).join(", ")}` : "Para cualquier producto"}{p.para !== "equipo" && p.garantia != null && (p.garantia ? " · con garantía" : " · sin garantía")}</small>
          <div className="pr-acc"><button type="button" className="btn mini primary" disabled={yendo} onClick={() => void abrir(p.id)}>Enviar</button><Link className="btn mini" href={`/productos/contratos/plantillas/${p.id}`}>Editar</Link>
            <button type="button" className="btn mini ghost" disabled={yendo} onClick={() => void crear(`${p.nombre} (copia)`, p.texto, p.garantia, p.para)}>Duplicar</button>
            <button type="button" className="btn mini ghost danger" onClick={() => window.confirm(`¿Borrar «${p.nombre}»? Los contratos ya enviados no cambian.`) && void guardarPlantilla({ id: p.id, empresa_id: eid, archivada: true }).then(() => { aviso("Plantilla borrada"); void leer(); }, (e) => aviso((e as Error).message))}>Borrar</button></div></div>)}
      </div>}
      {manda && <EnviarContrato eid={eid} ventas={manda.ventas} plantilla={manda.id} onCerrar={() => setManda(null)} onHecho={(id) => router.push(`/productos/contratos/${id}`)} />}
    </>
  );
}

const GRUPOS: Grupo[] = ["Cliente", "Programa", "Pago", "Fechas", "Equipo"];
export function VistaPlantilla({ id }: { id: string }) {
  const { eid, productos } = useProductos(), { aviso } = useMarketing(), edita = useEditaContratos();
  const [todas, setTodas] = useState<Plantilla[] | null>(null);
  const [aj, setAj] = useState<Ajustes | null>(null);
  const [p, setP] = useState<Plantilla | null>(null);
  const [guardada, setGuardada] = useState("");
  const [ver, setVer] = useState(false);
  const [yendo, setYendo] = useState(false);
  const ed = useRef<EditorRef>(null);
  const clave = (x: Plantilla) => JSON.stringify([x.nombre, x.texto, x.productos, x.garantia ?? null, x.para ?? "cliente"]);
  useEffect(() => { Promise.all([leerPlantillas(eid), leerAjustes(eid)]).then(([ps, a]) => { const x = ps.find((y) => y.id === id) ?? null; setTodas(ps); setAj(a); setP(x); if (x) setGuardada(clave(x)); }, (e) => aviso("No se pudo cargar: " + (e as Error).message)); }, [eid, id, aviso]);
  const cambiada = !!p && clave(p) !== guardada;
  useEffect(() => { if (!cambiada) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", f); return () => window.removeEventListener("beforeunload", f); }, [cambiada]);
  if (!edita) return <SoloEditores />;
  const atras = <Link href="/productos/contratos/plantillas" className="pr-volver" onClick={(e) => { if (cambiada && !window.confirm("Hay cambios sin guardar. ¿Salir sin guardarlos?")) e.preventDefault(); }}>‹ Plantillas</Link>;
  if (!todas) return <>{atras}<div className="empty">Cargando…</div></>;
  if (!p) return <>{atras}<div className="empty">Esa plantilla ya no existe.</div></>;
  const puestas = usadas(p.texto), raras = puestas.filter((k) => !VARIABLES.some((v) => v.k === k));
  const guardar = async () => {
    if (!p.nombre.trim()) return aviso("Ponle nombre a la plantilla.");
    setYendo(true);
    try { await guardarPlantilla({ id: p.id, empresa_id: eid, nombre: p.nombre.trim(), texto: p.texto, productos: p.productos, ...("garantia" in p ? { garantia: p.garantia } : {}), ...(p.para ? { para: p.para } : {}) }); setGuardada(clave(p)); aviso("Plantilla guardada. Los contratos ya enviados no cambian."); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
    setYendo(false);
  };
  const deOtra = (pid: string) => todas.find((x) => x.id !== p.id && x.para !== "equipo" && (x.garantia ?? null) === (p.garantia ?? null) && x.productos.includes(pid));
  return (
    <>
      {atras}
      <div className="pr-cab ct-cab-ed"><input className="ct-nombre" value={p.nombre} onChange={(e) => setP({ ...p, nombre: e.target.value })} aria-label="Nombre de la plantilla" />
        <div className="pr-acc"><button type="button" className="btn" aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? "Seguir editando" : "Ver con un ejemplo"}</button>
          <button type="button" className="btn primary" disabled={yendo || !cambiada} onClick={() => void guardar()}>{yendo ? "Guardando…" : cambiada ? "Guardar" : "Guardada"}</button></div></div>
      <div className="ct-plantilla">
        <div>{ver ? <div className="ct-previa"><Documento texto={p.texto} valores={EJEMPLO} empresa={aj ?? undefined} cliente={{ nombre: EJEMPLO.nombre, cuando: `Firmado el ${EJEMPLO.fecha}` }} para={p.para} /></div>
          : <EditorTexto ref={ed} value={p.texto} onChange={(t) => setP((x) => x && { ...x, texto: /^#{1,3}\s|^\[SALTO\]/m.test(t) ? importar(t) : t })} />}</div>
        <aside>
          {!ver && <section className="pr-caja"><h2>Variables</h2><p className="pr-nota">Pulsa una para ponerla donde está el cursor.</p>
            {GRUPOS.map((g) => <div key={g} className="ct-grupo"><h4>{g}</h4>{VARIABLES.filter((v) => v.g === g).map((v) => <button key={v.k} type="button" className={"ct-var" + (puestas.includes(v.k) ? " puesta" : "")} title={`Ejemplo: ${v.ej}`} onMouseDown={(e) => e.preventDefault()} onClick={() => ed.current?.meter(v.k)}>{v.t}</button>)}</div>)}
            {!!raras.length && <p className="cl-aviso">No se rellenan solas: {raras.join(", ")}. Habrá que escribirlas en cada contrato.</p>}
            <p className="pr-nota">Nombre, DNI y domicilio los completa el cliente al firmar; los comentarios, solo si quiere. Las firmas van solas al final.</p></section>}
          {p.para && <section className="pr-caja"><h2>¿Para quién es?</h2>
            <div className="cl-pagos" role="radiogroup" aria-label="Para quién">{([["cliente", "Para clientes"], ["equipo", "Para alguien del equipo"]] as const).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={p.para === k} onClick={() => setP({ ...p, para: k })}>{t}</button>)}</div>
            {p.para === "equipo" && <p className="pr-nota">No sale en las ventas. Se envía desde la ficha de la persona o desde Contratos, y solo la ven esa persona y los administradores una vez enviada.</p>}</section>}
          {p.para !== "equipo" && <><section className="pr-caja"><h2>¿Lleva garantía de resultado?</h2><p className="pr-nota">Al cerrar una venta se marca «con garantía» o «sin garantía» y sale la que toca.</p>
            <div className="cl-pagos" role="radiogroup" aria-label="Garantía">{([[true, "Con garantía"], [false, "Sin garantía"], [null, "No depende"]] as const).map(([g, t]) => <button key={t} type="button" role="radio" aria-checked={(p.garantia ?? null) === g} onClick={() => setP({ ...p, garantia: g })}>{t}</button>)}</div></section>
          <section className="pr-caja"><h2>¿Para qué productos?</h2><p className="pr-nota">Se elige sola al enviar el contrato de esos productos. Sin marcar ninguno, vale para los que no tengan la suya.</p>
            {productos.filter((x) => x.tipo !== "reserva" && (x.activo || p.productos.includes(x.id))).map((x) => { const otra = deOtra(x.id); return <label key={x.id} className="ct-check"><input type="checkbox" checked={p.productos.includes(x.id)} disabled={!!otra} onChange={(e) => setP({ ...p, productos: e.target.checked ? [...p.productos, x.id] : p.productos.filter((y) => y !== x.id) })} /><span>{x.nombre}{otra && <small>Usa «{otra.nombre}»</small>}</span></label>; })}</section></>}
        </aside>
      </div>
    </>
  );
}
