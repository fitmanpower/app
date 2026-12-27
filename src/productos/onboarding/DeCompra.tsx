"use client";
// En el programa de una persona: cómo va su onboarding, o empezarlo.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerOnboardings, leerVentas, type Onboarding, type VentaOnb } from "./datos";
import { EmpezarOnboarding } from "./Empezar";
import { avance } from "./onboarding";
import "./onboarding.css";

export function OnboardingDeCompra({ eid, compraId, activa }: { eid: string; compraId: string; activa: boolean }) {
  const { aviso } = useMarketing(), [o, setO] = useState<Onboarding | null | undefined>(undefined), [venta, setVenta] = useState<VentaOnb | null>(null);
  const leer = useCallback(() => leerOnboardings(eid, { compras: [compraId] }).then((x) => setO(x[0] ?? null), () => {}), [eid, compraId]);
  useEffect(() => { void leer(); }, [leer]);
  if (o === undefined || (!o && !activa)) return null;
  if (o) { const a = avance(o.contenido, o.pasos); return <Link href={`/productos/onboarding/clientes?ver=${o.id}`} className={"pr-chip ct-chip" + (o.estado === "terminado" ? " verde" : " ambar")}>🚀 Onboarding: {o.estado === "terminado" ? "terminado" : `${a.hechos} de ${a.total}`}</Link>; }
  return <><button type="button" className="btn mini" onClick={() => void leerVentas(eid, { compra: compraId }).then(([v]) => (v ? setVenta(v) : aviso("No tienes permiso para esta venta.")), (e) => aviso((e as Error).message))}>🚀 Empezar onboarding</button>
    {venta && <EmpezarOnboarding eid={eid} venta={venta} onCerrar={() => setVenta(null)} onHecho={() => { setVenta(null); void leer(); }} />}</>;
}
