"use client";
// Catálogo cargado una vez para lo que haya dentro: el apartado Productos y las listas de precios de Llamadas de venta y Servicio.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerCatalogo } from "./datos";
import type { Catalogo } from "./logica";

export const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

type Ctx = Catalogo & { eid: string; hoy: string; /** Puede definir productos. */ edita: boolean; hacer: (fn: () => Promise<unknown>, ok?: string) => Promise<boolean> };
const C = createContext<Ctx | null>(null);
export function useProductos() {
  const c = useContext(C);
  if (!c) throw new Error("useProductos fuera de ProductosProvider");
  return c;
}

export function ProductosProvider({ children }: { children: React.ReactNode }) {
  const { sesion, editor, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const edita = editor && sesion.apartados.includes("productos");
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hoy] = useState(hoyLocal);
  const leer = useCallback(() => leerCatalogo(eid).then((c) => { setCat(c); setError(null); }, (e) => setError((e as Error).message)), [eid]);
  useEffect(() => { void leer(); }, [leer]);
  const valor = useMemo<Ctx | null>(() => cat && {
    ...cat, eid, hoy, edita,
    hacer: async (fn, ok) => {
      try { await fn(); await leer(); if (ok) aviso(ok); return true; } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); return false; }
    },
  }, [cat, eid, hoy, edita, leer, aviso]);
  if (error) return <div className="empty">No se pudieron cargar los productos: {error}</div>;
  if (!valor) return <div className="empty">Cargando productos…</div>;
  return <C.Provider value={valor}>{children}</C.Provider>;
}
