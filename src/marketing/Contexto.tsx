"use client";
// Estado compartido del módulo: sesión del equipo, piezas y lead magnets (en tiempo real),
// acciones de guardado con «Deshacer» y los diálogos (ficha, vista del reel, lead magnet).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { cargarSesion, puedeEditar, type Sesion } from "./datos/sesion";
import { borrarPieza, guardarPieza, leerPiezas, suscribirPiezas } from "./datos/piezas";
import { guardarLM, leerLMs, suscribirLMs } from "./datos/leadmagnets";
import { leerOrigenes } from "./datos/origenes";
import { claveCta, fCorta, idLM, listas, proceso, titulo, type ListasOk, type Proceso } from "./logica/contenido";
import type { LeadMagnet, Pieza } from "./tipos";

export type Preset = Partial<Pieza> & { _msg?: string };
export type Dialogo =
  | { tipo: "ficha"; id: string | null; fecha?: string; preset?: Preset }
  | { tipo: "ver"; id: string }
  | { tipo: "lm"; clave: string }
  | null;

type Ctx = {
  sesion: Sesion; /** Puede cambiar cosas en la pantalla en la que está. */ editor: boolean; admin: boolean;
  /** Puede cambiar cosas de ese apartado (para lo que se enseña dentro de la pantalla de otro). */
  edita: (apartado: string) => boolean; P: Proceso; L: ListasOk;
  piezas: Map<string, Pieza>; lista: Pieza[]; piezasListas: boolean; lms: Map<string, LeadMagnet>;
  /** Sube cada vez que se cargan los nombres de los orígenes de Instagram. */
  origenesV: number;
  aviso: (t: string, deshacer?: () => void) => void;
  actualizarSesion: (cambios: Partial<Sesion>) => void;
  guardar: (p: Partial<Pieza> & { id: string }) => Promise<void>;
  borrar: (id: string) => Promise<void>;
  cambiarEstado: (id: string, e: string) => Promise<void>;
  mover: (id: string, fecha: string) => Promise<void>;
  guardarLeadMagnet: (clave: string, cambios: Partial<LeadMagnet>) => Promise<void>;
  dialogo: Dialogo; abrir: (d: Dialogo) => void;
};
const C = createContext<Ctx | null>(null);

export function useMarketing() {
  const c = useContext(C);
  if (!c) throw new Error("useMarketing fuera de MarketingProvider");
  return c;
}

export const nuevoId = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const msgError = (e: unknown) => (e as Error)?.message || String(e);

export function MarketingProvider({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<"cargando" | "sin-acceso" | "error" | Sesion>("cargando");
  const ruta = usePathname();
  const [piezas, setPiezas] = useState<Map<string, Pieza>>(new Map());
  const [piezasListas, setPiezasListas] = useState(false);
  const [origenesV, setOrigenesV] = useState(0); // cambia al cargar los nombres de los orígenes (CRM, Contenidos…)
  const [lms, setLms] = useState<Map<string, LeadMagnet>>(new Map());
  const [msg, setMsg] = useState<{ t: string; deshacer?: () => void } | null>(null);
  const [dialogo, abrir] = useState<Dialogo>(null);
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
    const leerL = () => leerLMs(empresaId).then((ls) => { if (vivo) setLms(new Map(ls.map((l) => [l.id, l]))); }, () => {});
    leer(); leerL();
    leerOrigenes(empresaId).then(() => vivo && setOrigenesV((v) => v + 1), () => {});
    const q1 = suscribirPiezas(empresaId, leer), q2 = suscribirLMs(empresaId, leerL);
    return () => { vivo = false; q1(); q2(); };
  }, [empresaId]);

  const aviso = useCallback((s: string, deshacer?: () => void) => {
    setMsg({ t: s, deshacer });
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(null), 6000);
  }, []);
  const actualizarSesion = useCallback((c: Partial<Sesion>) => setEstado((e) => (typeof e === "object" ? { ...e, ...c } : e)), []);

  const piezasRef = useRef(piezas);
  useEffect(() => { piezasRef.current = piezas; }, [piezas]);

  const guardar = useCallback(async (p: Partial<Pieza> & { id: string }) => {
    if (!empresaId) throw new Error("Sin conexión a los datos");
    const antes = piezasRef.current.get(p.id);
    const nueva = { ...(antes ?? {}), ...p } as Pieza;
    setPiezas((m) => new Map(m).set(p.id, nueva));
    try { await guardarPieza(empresaId, nueva); }
    catch (e) { setPiezas((m) => { const n = new Map(m); if (antes) n.set(p.id, antes); else n.delete(p.id); return n; }); throw e; }
  }, [empresaId]);

  const borrar = useCallback(async (id: string) => {
    if (!empresaId) return;
    await borrarPieza(empresaId, id);
    setPiezas((m) => { const n = new Map(m); n.delete(id); return n; });
  }, [empresaId]);

  const P = useMemo(() => proceso(typeof estado === "object" ? estado.estados : null), [estado]);

  const cambiarEstado = useCallback(async (id: string, e: string) => {
    const p = piezasRef.current.get(id);
    if (!p || !e) return;
    const prev = p.estado || P.pipe[0];
    try {
      await guardar({ id, estado: e, fuente: "web" });
      aviso(`«${titulo(p).slice(0, 38)}»: ${e}`, () => { guardar({ id, estado: prev }).catch(() => {}); });
    } catch (err) { aviso("No se pudo guardar: " + msgError(err)); }
  }, [guardar, aviso, P]);

  const mover = useCallback(async (id: string, fecha: string) => {
    const p = piezasRef.current.get(id);
    if (!p || p.fecha === fecha) return;
    const prev = p.fecha;
    try {
      await guardar({ id, fecha, fuente: "web" });
      aviso(`Movido al ${fCorta(fecha)}`, () => { guardar({ id, fecha: prev }).catch(() => {}); });
    } catch (err) { aviso("No se pudo mover: " + msgError(err)); }
  }, [guardar, aviso]);

  const lmsRef = useRef(lms);
  useEffect(() => { lmsRef.current = lms; }, [lms]);
  const guardarLeadMagnet = useCallback(async (clave: string, cambios: Partial<LeadMagnet>) => {
    if (!empresaId) return;
    const k = claveCta(clave), id = idLM(k), actual = lmsRef.current.get(id) ?? null;
    await guardarLM(empresaId, actual, k, cambios);
    setLms((m) => new Map(m).set(id, { id, cta: k, estado: "", nombre: "", link: "", ...(actual ?? {}), ...cambios } as LeadMagnet));
  }, [empresaId]);

  const lista = useMemo(() => [...piezas.values()], [piezas]);
  const L = useMemo(() => listas(typeof estado === "object" ? estado.listas : null), [estado]);

  const valor = useMemo<Ctx | null>(() => (typeof estado === "object"
    ? {
      sesion: estado, editor: puedeEditar(estado, ruta), admin: estado.rol === "admin", edita: (a: string) => estado.editables.includes(a), P, L, piezas, lista, piezasListas, lms, origenesV,
      aviso, actualizarSesion, guardar, borrar, cambiarEstado, mover, guardarLeadMagnet, dialogo, abrir,
    } : null),
  [estado, ruta, P, L, piezas, lista, piezasListas, lms, origenesV, aviso, actualizarSesion, guardar, borrar, cambiarEstado, mover, guardarLeadMagnet, dialogo]);

  if (estado === "cargando") return <div className="center">Cargando…</div>;
  if (estado === "error") return <div className="center"><p>No se pudo conectar. Recarga la página.</p></div>;
  if (estado === "sin-acceso")
    return <div className="center"><p>Tu cuenta todavía no tiene acceso. Pide a Carlos que te invite y vuelve a entrar.<br /><a href="/salir">Salir</a></p></div>;
  return (
    <C.Provider value={valor!}>
      {children}
      {msg && (
        <div className="toast" role="status">
          <span>{msg.t}</span>
          {msg.deshacer && <button className="btn" type="button" onClick={() => { msg.deshacer!(); setMsg(null); }}>Deshacer</button>}
        </div>
      )}
    </C.Provider>
  );
}
