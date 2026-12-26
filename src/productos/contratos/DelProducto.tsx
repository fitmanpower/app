"use client";
// Contratos vinculados a un producto, en su página. Con uno, sale solo al cerrar la venta; con varios, se elige.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useProductos } from "../Contexto";
import { leerPlantillas, vincular, type Plantilla } from "./datos";
import "./contratos.css";

export function ContratosDelProducto({ producto }: { producto: string }) {
  const { eid, hacer } = useProductos();
  const [ps, setPs] = useState<Plantilla[] | null>(null);
  const [yendo, setYendo] = useState(false);
  const leer = useCallback(() => leerPlantillas(eid).then((xs) => setPs(xs.filter((x) => x.para !== "equipo")), () => {}), [eid]);
  useEffect(() => { void leer(); }, [leer]);
  if (!ps) return null;
  const n = ps.filter((p) => p.productos.includes(producto)).length;
  const marcar = async (id: string, si: boolean) => { setYendo(true); await hacer(() => vincular(eid, id, producto, si), si ? "Contrato vinculado" : "Contrato quitado de este producto"); await leer(); setYendo(false); };
  return (
    <section className="pr-caja"><header><h2>Contratos</h2><Link className="btn mini" href="/productos/contratos/plantillas">Ver plantillas</Link></header>
      {!ps.length ? <p className="pr-nota">Aún no hay plantillas de contrato.</p> : <>
        <p className="pr-nota">{!n ? "Ninguno vinculado: al cerrar la venta no se manda contrato." : n === 1 ? "Al cerrar la venta sale este, sin preguntar." : "Al cerrar la venta se elige entre estos."}</p>
        {ps.map((p) => <label key={p.id} className="ct-check"><input type="checkbox" disabled={yendo} checked={p.productos.includes(producto)} onChange={(e) => void marcar(p.id, e.target.checked)} /><span>{p.nombre}</span></label>)}</>}
    </section>
  );
}
