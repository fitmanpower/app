"use client";
// Lista de onboardings.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { useProductos } from "../Contexto";
import { SubMenu, useEdita } from "./Comun";
import { useAsistente } from "@/asistente/Contexto";
import { pantallaListaOnb, PideIA } from "./asistenteOnb";
import { guardarGuia, guardarPlantilla, leerGuias, leerPlantillas, type Plantilla } from "./datos";
import { bienvenidaCompleta, GUIAS_BIENVENIDA } from "./plantillaBienvenida";
import { accionesDe, CANALES, contenidoNuevo, TIPOS_ACCION, TIPOS_PASO, type Canal } from "./onboarding";
import { SacarEnlace } from "./SacarEnlace";
import { VistaClientes } from "./VistaClientes";

export function VistaOnboardings() {
  const { eid, productos } = useProductos(), { aviso } = useMarketing(), edita = useEdita(), router = useRouter();
  const [ps, setPs] = useState<Plantilla[] | null>(null), [yendo, setYendo] = useState(false), [nuevo, setNuevo] = useState(false), [suelto, setSuelto] = useState<string | null>(null);
  const leer = useCallback(() => leerPlantillas(eid).then(setPs, (e) => aviso("No se pudieron cargar: " + (e as Error).message)), [eid, aviso]);
  useEffect(() => { if (edita) void leer(); }, [leer, edita]);
  const { registrar } = useAsistente();
  useEffect(() => { registrar(edita ? pantallaListaOnb({ eid, ps: ps ?? [], abrir: (id) => router.push(`/productos/onboarding/${id}`) }) : null); });
  useEffect(() => () => registrar(null), [registrar]);
  if (!edita) return <VistaClientes />;
  const completa = async () => {
    setYendo(true);
    try {
      const ya = await leerGuias(eid), ids = {} as Record<"fotos" | "grabarse" | "app", string>;
      for (const g of GUIAS_BIENVENIDA) ids[g.k] = ya.find((x) => x.nombre === g.nombre)?.id ?? await guardarGuia({ empresa_id: eid, nombre: g.nombre, pantallas: g.hacer() });
      router.push(`/productos/onboarding/${await guardarPlantilla({ empresa_id: eid, nombre: "Bienvenida completa", contenido: bienvenidaCompleta(ids) })}`); setNuevo(false);
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
    setYendo(false);
  };
  const crear = async (p: Plantilla | Canal) => { setYendo(true); try { router.push(`/productos/onboarding/${await guardarPlantilla({ empresa_id: eid, nombre: typeof p === "string" ? "Onboarding nuevo" : `${p.nombre} (copia)`, contenido: typeof p === "string" ? contenidoNuevo(p) : p.contenido })}`); setNuevo(false); } catch (e) { aviso("No se pudo crear: " + (e as Error).message); } setYendo(false); };
  return <>
    <div className="pr-cab"><h1>Onboarding</h1><button type="button" className="btn primary" disabled={yendo} aria-expanded={nuevo} onClick={() => setNuevo(!nuevo)}>＋ Onboarding</button></div><SubMenu />
    {nuevo && <section className="pr-caja ob-sec ob-nuevo"><header><h2>Empieza con todo hecho</h2></header><div className="ob-elige ob-una"><button type="button" disabled={yendo} onClick={() => void completa()}><i aria-hidden="true">🚀</i><span><b>Bienvenida completa</b><small>Grupo con el closer y el head coach, mensajes y vídeo de bienvenida; contrato, evaluación, fotos, test de ejercicios, llamada y app, con sus explicaciones. Te dice lo que falta por poner.</small></span></button></div>
      <header><h2>O móntalo con la IA</h2></header><PideIA t="¿Cómo quieres que sea?" ej="Sin grupo, con un WhatsApp privado; que firme, rellene el formulario y vea cómo pesar la comida…" pide={(x) => `Crea un onboarding nuevo: ${x}`} />
      <header><h2>O desde lo básico: ¿cómo vas a hablar con el cliente?</h2></header><div className="ob-elige">{CANALES.map((c) => <button key={c.k} type="button" disabled={yendo} onClick={() => void crear(c.k)}><i aria-hidden="true">{c.i}</i><span><b>{c.t}</b><small>{c.d}</small></span></button>)}</div><p className="pr-nota">Es solo el punto de partida: después puedes cambiar, quitar o añadir lo que quieras.</p></section>}
    {!ps ? <div className="empty">Cargando…</div> : !ps.length ? <div className="empty">Crea el primero: los pasos del cliente y lo que se hace solo en cada momento. Después se asocia a uno o varios productos.</div> : <div className="pr-lista">
      {ps.map((p) => { const de = p.productos.map((x) => productos.find((y) => y.id === x)?.nombre).filter(Boolean); return <div key={p.id} className="pr-tarj">
        <div className="pr-tarj-cab"><Link href={`/productos/onboarding/${p.id}`} className="ct-tarj-t"><b>{p.nombre}</b></Link><span className={"pr-chip" + (p.activa ? " verde" : "")}>{p.activa ? "Activo" : "Sin activar"}</span></div>
        <small>{de.length ? `Para ${de.join(", ")}` : "Sin asociar a ningún producto"}</small>
        <small>{p.contenido.pasos.map((x) => TIPOS_PASO.find((t) => t.k === x.tipo)?.i).join(" ")} · {p.contenido.pasos.length === 1 ? "1 paso" : `${p.contenido.pasos.length} pasos`}</small>
        <small>Se hace solo: {[...new Set(accionesDe(p.contenido).map((a) => TIPOS_ACCION.find((t) => t.k === a.tipo)!.i))].join(" ") || "nada"}</small>
        <div className="pr-acc"><Link className="btn mini primary" href={`/productos/onboarding/${p.id}`}>Editar</Link><button type="button" className="btn mini" onClick={() => setSuelto(p.id)}>🔗 Sacar enlace</button><button type="button" className="btn mini ghost" disabled={yendo} onClick={() => void crear(p)}>Duplicar</button>
          <button type="button" className="btn mini ghost danger" onClick={() => window.confirm(`¿Borrar «${p.nombre}»? Los clientes que ya lo han empezado siguen igual.`) && void guardarPlantilla({ id: p.id, empresa_id: eid, archivada: true, activa: false }).then(() => { aviso("Onboarding borrado"); void leer(); }, (e) => aviso((e as Error).message))}>Borrar</button></div></div>; })}
    </div>}
    {suelto && <SacarEnlace eid={eid} plantilla={suelto} onCerrar={() => setSuelto(null)} />}
  </>;
}
