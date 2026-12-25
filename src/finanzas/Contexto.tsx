"use client";
// Datos de Finanzas compartidos por sus páginas (Pagos, Clientes, LTV): se leen una vez y se recalculan al corregir algo.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { puedeEditar } from "@/marketing/datos/sesion";
import { Fuente } from "@/metricas/Comunes";
import { leerFinanzas, type DatosFin } from "./datos";
import { fichas, PROGRAMAS, type Compra, type Ficha } from "./logica";
import "@/metricas/metricas.css";
import "./finanzas.css";

type Ctx = DatosFin & { fichas: Ficha[]; compraDe: Map<string, Compra>; programas: string[]; hoy: string; edita: boolean; recargar: () => Promise<void>; hacer: (fn: () => Promise<void>, ok: string) => Promise<void> };
const C = createContext<Ctx | null>(null);
export function useFinanzas() {
  const c = useContext(C);
  if (!c) throw new Error("useFinanzas fuera de FinanzasProvider");
  return c;
}
export const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const TABS = [{ h: "/finanzas", t: "Pagos" }, { h: "/finanzas/clientes", t: "Clientes" }, { h: "/finanzas/ltv", t: "LTV y métricas" }];

export function FinanzasProvider({ children }: { children: React.ReactNode }) {
  const { sesion, aviso } = useMarketing();
  const ruta = usePathname();
  const eid = sesion.empresaId;
  const [datos, setDatos] = useState<DatosFin | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hoy] = useState(hoyLocal);
  const recargar = useCallback(() => leerFinanzas(eid).then((d) => { setDatos(d); setError(null); }, (e) => setError((e as Error).message)), [eid]);
  useEffect(() => { void recargar(); }, [recargar]);

  const valor = useMemo<Ctx | null>(() => {
    if (!datos) return null;
    const fs = fichas(datos.clientes, datos.pagos);
    const compraDe = new Map<string, Compra>();
    for (const f of fs) for (const c of f.compras) for (const p of c.pagos) compraDe.set(p.id, c);
    const programas = [...new Set([...datos.ofertas, ...PROGRAMAS, ...datos.pagos.flatMap((p) => p.programa_manual ?? [])])];
    return { ...datos, fichas: fs, compraDe, programas, hoy, edita: puedeEditar(sesion), recargar,
      hacer: async (fn, ok) => { try { await fn(); await recargar(); aviso(ok); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); } } };
  }, [datos, hoy, sesion, recargar, aviso]);

  return (
    <main className="mt fin">
      <nav className="mt-tabs" aria-label="Finanzas">
        {TABS.map((t) => <Link key={t.h} href={t.h} aria-current={ruta === t.h || (t.h !== "/finanzas" && ruta.startsWith(t.h + "/")) ? "page" : undefined}>{t.t}</Link>)}
        {sesion.apartados.includes("metricas_finanzas") && <Link href="/metricas/finanzas">Balance ↗</Link>}
      </nav>
      {error ? <div className="empty">No se pudo cargar Finanzas: {error}</div>
        : !valor ? <div className="empty">Cargando…</div>
        : !valor.pagos.length ? <div className="empty">Aún no se ha leído ningún pago del Sheet. Pulsa «Actualizar» aquí abajo.</div>
        : <C.Provider value={valor}>{children}</C.Provider>}
      <Fuente texto="Sheet «FINANZAS FITMANPOWER (OFICIAL)» › Ingresos (se lee cada hora; desde aquí no se cambia)" sheets alActualizar={() => void recargar()} />
    </main>
  );
}
