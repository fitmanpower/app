"use client";
// Apartado Productos: pestañas (Precios y enlaces · Configurar) y el catálogo cargado una vez para las dos.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerCatalogo } from "./datos";
import type { Catalogo } from "./logica";

export const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

type Ctx = Catalogo & { eid: string; hoy: string; edita: boolean; hacer: (fn: () => Promise<unknown>, ok?: string) => Promise<boolean> };
const C = createContext<Ctx | null>(null);
export function useProductos() {
  const c = useContext(C);
  if (!c) throw new Error("useProductos fuera de ProductosProvider");
  return c;
}

export function ProductosProvider({ children }: { children: React.ReactNode }) {
  const { sesion, editor, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const ruta = usePathname();
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hoy] = useState(hoyLocal);
  const leer = useCallback(() => leerCatalogo(eid).then((c) => { setCat(c); setError(null); }, (e) => setError((e as Error).message)), [eid]);
  useEffect(() => { void leer(); }, [leer]);
  const valor = useMemo<Ctx | null>(() => cat && {
    ...cat, eid, hoy, edita: editor,
    hacer: async (fn, ok) => {
      try { await fn(); await leer(); if (ok) aviso(ok); return true; } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); return false; }
    },
  }, [cat, eid, hoy, editor, leer, aviso]);
  return (
    <main className="pr">
      <div className="pr-cab">
        <h1>Productos</h1>
        {editor && <nav className="frm-seg" aria-label="Partes de Productos">
          <Link href="/productos" aria-current={ruta === "/productos" ? "page" : undefined}>Precios y enlaces</Link>
          <Link href="/productos/catalogo" aria-current={ruta.startsWith("/productos/catalogo") ? "page" : undefined}>Configurar</Link>
        </nav>}
      </div>
      {error ? <div className="empty">No se pudieron cargar los productos: {error}</div> : !valor ? <div className="empty">Cargando…</div> : <C.Provider value={valor}>{children}</C.Provider>}
    </main>
  );
}
