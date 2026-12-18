"use client";
// Asistente de IA presente en todas las pantallas del panel.
// Cada pantalla puede decirle qué tiene delante (datos) y darle herramientas propias registrándose en un efecto:
//   const { registrar } = useAsistente();
//   useEffect(() => { registrar({ id: "formulario_editor", titulo: "Formulario «X»", datos: () => ({…}), herramientas: [...] }); });
//   useEffect(() => () => registrar(null), [registrar]);
// Las herramientas con `cambia` enseñan una tarjeta y solo se hacen cuando la persona pulsa «Aplicar».
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type HerramientaPantalla = {
  nombre: string;                                  // en minúsculas_con_guiones_bajos
  descripcion: string;                             // para la IA: qué hace y cuándo usarla
  parametros: Record<string, unknown>;             // JSON Schema de los argumentos
  cambia?: boolean;                                // cambia algo: pide «Aplicar» antes
  reversible?: boolean;                            // se puede deshacer (p. ej. el borrador): con «aplicar sin preguntar» se hace sola
  resumen?: (args: Record<string, unknown>) => string; // texto de la tarjeta
  ejecutar: (args: Record<string, unknown>) => unknown | Promise<unknown>;
};
export type PantallaAsistente = {
  id?: string;                                     // si hay una guía para esta pantalla en la función (guias.ts)
  titulo: string;                                  // «Formulario «Selección de setter»»
  datos?: () => unknown;                           // lo que se ve: se manda a la IA cuando cambia
  herramientas?: HerramientaPantalla[];
};

type Ctx = {
  abierto: boolean;
  abrir: (mensaje?: string) => void;
  cerrar: () => void;
  alternar: () => void;
  /** Mensaje que el panel enviará al abrirse (lo consume el panel). */
  pedido: string | null;
  consumirPedido: () => void;
  pantalla: React.RefObject<PantallaAsistente | null>;   // la última versión (para usarla en acciones, no al pintar)
  registrar: (p: PantallaAsistente | null) => void;
  meta: MetaPantalla;                              // lo que se pinta: título y qué herramientas hay
};
export type MetaPantalla = { id?: string; titulo?: string; herramientas: { nombre: string; cambia?: boolean; reversible?: boolean }[] };
const C = createContext<Ctx | null>(null);

export function useAsistente() {
  const c = useContext(C);
  if (!c) throw new Error("useAsistente fuera de AsistenteProvider");
  return c;
}

export function AsistenteProvider({ children }: { children: React.ReactNode }) {
  // El panel solo se pinta en el navegador (el panel de la app espera a la sesión), así que se puede leer el almacenamiento al empezar.
  const [abierto, setAbierto] = useState(() => { try { return sessionStorage.getItem("fmpAsisAbierto") === "1"; } catch { return false; } });
  const [pedido, setPedido] = useState<string | null>(null);
  const [meta, setMeta] = useState<MetaPantalla>({ herramientas: [] });
  const pantalla = useRef<PantallaAsistente | null>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("asis-abierto", abierto);
    try { sessionStorage.setItem("fmpAsisAbierto", abierto ? "1" : "0"); } catch { /* sin almacenamiento */ }
  }, [abierto]);

  const abrir = useCallback((m?: string) => { setAbierto(true); if (m) setPedido(m); }, []);
  const cerrar = useCallback(() => setAbierto(false), []);
  const alternar = useCallback(() => setAbierto((a) => !a), []);
  const consumirPedido = useCallback(() => setPedido(null), []);
  const registrar = useCallback((p: PantallaAsistente | null) => {
    pantalla.current = p;
    const m: MetaPantalla = { id: p?.id, titulo: p?.titulo, herramientas: (p?.herramientas ?? []).map((h) => ({ nombre: h.nombre, cambia: h.cambia, reversible: h.reversible })) };
    setMeta((a) => (JSON.stringify(a) === JSON.stringify(m) ? a : m));
  }, []);

  // Atajo: Ctrl/⌘ + J abre o cierra el asistente.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setAbierto((a) => !a); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const valor = useMemo<Ctx>(() => ({ abierto, abrir, cerrar, alternar, pedido, consumirPedido, pantalla, registrar, meta }),
    [abierto, abrir, cerrar, alternar, pedido, consumirPedido, registrar, meta]);
  return <C.Provider value={valor}>{children}</C.Provider>;
}
