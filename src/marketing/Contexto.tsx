"use client";
// Estado compartido del módulo: sesión del equipo, piezas (en tiempo real) y avisos.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cargarSesion, puedeEditar, type Sesion } from "./datos/sesion";
import { leerPiezas, suscribirPiezas } from "./datos/piezas";
import type { Pieza } from "./tipos";

type Ctx = {
  sesion: Sesion; editor: boolean; piezas: Map<string, Pieza>; piezasListas: boolean;
  aviso: (t: string) => void; actualizarSesion: (cambios: Partial<Sesion>) => void;
};
const C = createContext<Ctx | null>(null);

export function useMarketing() {
  const c = useContext(C);
  if (!c) throw new Error("useMarketing fuera de MarketingProvider");
  return c;
}

export function MarketingProvider({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<"cargando" | "sin-acceso" | "error" | Sesion>("cargando");
  const [piezas, setPiezas] = useState<Map<string, Pieza>>(new Map());
  const [piezasListas, setPiezasListas] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let vivo = true;
    cargarSesion().then((r) => {
      if (!vivo) return;
      if (r.tipo === "sin-sesion") window.location.replace("/login");
      else if (r.tipo === "sin-acceso") setEstado("sin-acceso");
      else setEstado(r.sesion);
    }, () => vivo && setEstado("error"));
    return () => { vivo = false; };
  }, []);

  const empresaId = typeof estado === "object" ? estado.empresaId : null;
  useEffect(() => {
    if (!empresaId) return;
    let vivo = true;
    const leer = () => leerPiezas(empresaId).then((ps) => { if (vivo) { setPiezas(new Map(ps.map((p) => [p.id, p]))); setPiezasListas(true); } }, () => {});
    leer();
    const quitar = suscribirPiezas(empresaId, leer);
    return () => { vivo = false; quitar(); };
  }, [empresaId]);

  const aviso = useCallback((s: string) => {
    setMsg(s);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(null), 6000);
  }, []);
  const actualizarSesion = useCallback((c: Partial<Sesion>) => setEstado((e) => (typeof e === "object" ? { ...e, ...c } : e)), []);

  const valor = useMemo(() => (typeof estado === "object"
    ? { sesion: estado, editor: puedeEditar(estado), piezas, piezasListas, aviso, actualizarSesion } : null), [estado, piezas, piezasListas, aviso, actualizarSesion]);

  if (estado === "cargando") return <div className="center">Cargando…</div>;
  if (estado === "error") return <div className="center"><p>No se pudo conectar. Recarga la página.</p></div>;
  if (estado === "sin-acceso")
    return <div className="center"><p>Tu cuenta todavía no tiene acceso. Pide a Carlos que te invite y vuelve a entrar.<br /><a href="/salir">Salir</a></p></div>;
  return (
    <C.Provider value={valor!}>
      {children}
      {msg && <div className="toast" role="status"><span>{msg}</span></div>}
    </C.Provider>
  );
}
