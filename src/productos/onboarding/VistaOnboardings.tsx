"use client";
// Lista de onboardings.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { useProductos } from "../Contexto";
import { SubMenu, useEdita } from "./Comun";
import { guardarPlantilla, leerPlantillas, type Plantilla } from "./datos";
import { contenidoNuevo, TIPOS_PASO } from "./onboarding";
import { VistaClientes } from "./VistaClientes";

export function VistaOnboardings() {
  const { eid, productos } = useProductos(), { aviso } = useMarketing(), edita = useEdita(), router = useRouter();
  const [ps, setPs] = useState<Plantilla[] | null>(null), [yendo, setYendo] = useState(false);
  const leer = useCallback(() => leerPlantillas(eid).then(setPs, (e) => aviso("No se pudieron cargar: " + (e as Error).message)), [eid, aviso]);
  useEffect(() => { if (edita) void leer(); }, [leer, edita]);
  if (!edita) return <VistaClientes />;
  const crear = async (p?: Plantilla) => { setYendo(true); try { router.push(`/productos/onboarding/${await guardarPlantilla({ empresa_id: eid, nombre: p ? `${p.nombre} (copia)` : "Onboarding nuevo", contenido: p?.contenido ?? contenidoNuevo() })}`); } catch (e) { aviso("No se pudo crear: " + (e as Error).message); } setYendo(false); };
  return <>
    <div className="pr-cab"><h1>Onboarding</h1><button type="button" className="btn primary" disabled={yendo} onClick={() => void crear()}>＋ Onboarding</button></div><SubMenu />
    {!ps ? <div className="empty">Cargando…</div> : !ps.length ? <div className="empty">Crea el primero: grupo de WhatsApp, los pasos del cliente y lo que pasa al acabar. Después se asocia a uno o varios productos.</div> : <div className="pr-lista">
      {ps.map((p) => { const de = p.productos.map((x) => productos.find((y) => y.id === x)?.nombre).filter(Boolean); return <div key={p.id} className="pr-tarj">
        <div className="pr-tarj-cab"><Link href={`/productos/onboarding/${p.id}`} className="ct-tarj-t"><b>{p.nombre}</b></Link><span className={"pr-chip" + (p.activa ? " verde" : "")}>{p.activa ? "Activo" : "Sin activar"}</span></div>
        <small>{de.length ? `Para ${de.join(", ")}` : "Sin asociar a ningún producto"}</small>
        <small>{p.contenido.grupo.activo && "💬 "}{p.contenido.pasos.map((x) => TIPOS_PASO.find((t) => t.k === x.tipo)?.i).join(" ")} · {p.contenido.pasos.length === 1 ? "1 paso" : `${p.contenido.pasos.length} pasos`}</small>
        <div className="pr-acc"><Link className="btn mini primary" href={`/productos/onboarding/${p.id}`}>Editar</Link><button type="button" className="btn mini ghost" disabled={yendo} onClick={() => void crear(p)}>Duplicar</button>
          <button type="button" className="btn mini ghost danger" onClick={() => window.confirm(`¿Borrar «${p.nombre}»? Los clientes que ya lo han empezado siguen igual.`) && void guardarPlantilla({ id: p.id, empresa_id: eid, archivada: true, activa: false }).then(() => { aviso("Onboarding borrado"); void leer(); }, (e) => aviso((e as Error).message))}>Borrar</button></div></div>; })}
    </div>}
  </>;
}
