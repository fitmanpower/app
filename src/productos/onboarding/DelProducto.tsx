"use client";
// Onboardings asociados a un producto, en su página.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useProductos } from "../Contexto";
import { asociar, leerPlantillas, type Plantilla } from "./datos";

export function OnboardingDelProducto({ producto }: { producto: string }) {
  const { eid, hacer } = useProductos(), [ps, setPs] = useState<Plantilla[] | null>(null), [yendo, setYendo] = useState(false);
  const leer = useCallback(() => leerPlantillas(eid).then(setPs, () => {}), [eid]);
  useEffect(() => { void leer(); }, [leer]);
  if (!ps) return null;
  const n = ps.filter((p) => p.activa && p.productos.includes(producto)).length;
  const marcar = async (id: string, si: boolean) => { setYendo(true); await hacer(() => asociar(eid, id, producto, si), si ? "Onboarding asociado" : "Onboarding quitado de este producto"); await leer(); setYendo(false); };
  return <section className="pr-caja"><header><h2>Onboarding</h2><Link className="btn mini" href="/productos/onboarding">Ver onboardings</Link></header>
    {!ps.length ? <p className="pr-nota">Aún no hay ninguno creado.</p> : <><p className="pr-nota">{!n ? "Ninguno activo: al cerrar la venta no empieza nada solo." : n === 1 ? "Al cerrar la venta empieza solo." : "Al cerrar la venta se elige entre los activos."}</p>
      {ps.map((p) => <label key={p.id} className="ct-check"><input type="checkbox" disabled={yendo} checked={p.productos.includes(producto)} onChange={(e) => void marcar(p.id, e.target.checked)} /><span>{p.nombre}{!p.activa && <small className="pr-nota"> · sin activar</small>}</span></label>)}</>}</section>;
}
