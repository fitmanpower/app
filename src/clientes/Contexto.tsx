"use client";
// Estado del módulo Clientes: todas las colecciones de la empresa en memoria, guardado en Supabase
// (tablas mkt_cl_*) con aviso y «Deshacer», y el diálogo de formularios.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useMarketing } from "@/marketing/Contexto";
import { borrar as borrarBD, cargar, guardar as guardarBD, sembrarEjemplo, type Datos } from "./datos";
import { COLS, type Col, type Doc } from "./modelo";

export type Campos = Record<string, any>;
export type DefFormulario = {
  titulo: React.ReactNode;
  cuerpo: React.ReactNode;
  guardar?: (f: Campos, fd: FormData) => boolean | void | Promise<boolean | void>;
  borrar?: (() => void) | null;
  ok?: string;
  extra?: React.ReactNode;
  ancho?: boolean;
  /** La ventana pone su propia cabecera y sus botones. */
  propia?: boolean;
};

type Ctx = {
  S: Datos;
  v: number;
  editor: boolean;
  empresaId: string;
  arr: (c: Col) => Doc[];
  put: (c: Col, d: Doc, quiet?: boolean) => void;
  del: (c: Col, id: string, label?: string) => Doc | undefined;
  refrescar: () => void;
  pintar: () => void;
  toast: (msg: string, deshacer?: () => void) => void;
  form: (d: DefFormulario) => void;
  cerrarForm: () => void;
  /** Abre algo grande (el editor de workouts) encima de la página, sin salir de ella ni perder lo que esté a medias. null = cerrar. */
  capa: (n: React.ReactNode) => void;
  ui: Record<string, any>;
  setUi: (cambios: Record<string, any>) => void;
};

const C = createContext<Ctx | null>(null);
export function useClientes() {
  const c = useContext(C);
  if (!c) throw new Error("useClientes fuera de ClientesProvider");
  return c;
}

const vacio = () => Object.fromEntries(COLS.map((c) => [c, {}])) as Datos;
const almacenes = new Map<string, { current: Datos }>();
function almacen(empresaId: string) {
  let a = almacenes.get(empresaId);
  if (!a) { a = { current: vacio() }; almacenes.set(empresaId, a); }
  return a;
}
const fijar = (eid: string, d: Datos) => { almacen(eid).current = d; };
const poner = (eid: string, c: Col, d: Doc) => { almacen(eid).current[c][d.id] = d; };
const quitar = (eid: string, c: Col, id: string) => { delete almacen(eid).current[c][id]; };
const uno = (eid: string, c: Col, id: string) => almacen(eid).current[c][id];

export function ClientesProvider({ children }: { children: React.ReactNode }) {
  const { sesion, editor } = useMarketing();
  const empresaId = sesion.empresaId;
  // Las colecciones viven en un almacén por empresa que se modifica al guardar; «v» fuerza el repintado.
  const S = almacen(empresaId);
  const [v, setV] = useState(0);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [aviso, setAviso] = useState<{ msg: string; deshacer?: () => void } | null>(null);
  const [dlg, setDlg] = useState<DefFormulario | null>(null);
  const [capa, setCapa] = useState<React.ReactNode>(null);
  const ruta = usePathname();
  const [rutaCapa, setRutaCapa] = useState(ruta);
  // Lo abierto encima pertenece a su página: si se cambia de página, se cierra.
  if (rutaCapa !== ruta) { setRutaCapa(ruta); setCapa(null); }
  const [ui, setUiState] = useState<Record<string, any>>({ t: {}, calM: 0, week: 0, calView: "mes", calF: "", ctab: {}, per: "mes", cTab: "activos", col: true });
  const cola = useRef<Record<string, Promise<void>>>({});
  const tAviso = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bump = useCallback(() => setV((x) => x + 1), []);
  const toast = useCallback((msg: string, deshacer?: () => void) => {
    setAviso({ msg, deshacer });
    if (tAviso.current) clearTimeout(tAviso.current);
    tAviso.current = setTimeout(() => setAviso(null), 6000);
  }, []);

  const leer = useCallback(async () => {
    let d = await cargar(empresaId);
    if (COLS.every((c) => !Object.keys(d[c]).length) && editor) {
      try {
        const ej = await (await fetch("/fitmanpower/datos-ejemplo.json")).json();
        await sembrarEjemplo(empresaId, ej);
        d = await cargar(empresaId);
      } catch { /* sin datos de ejemplo: se empieza vacío */ }
    }
    fijar(empresaId, d);
  }, [empresaId, editor]);

  useEffect(() => {
    let vivo = true;
    leer().then(() => { if (vivo) { setEstado("listo"); bump(); } }, () => vivo && setEstado("error"));
    return () => { vivo = false; };
  }, [leer, bump]);

  const fallo = useCallback((e: unknown) => {
    console.error(e);
    toast(!editor ? "Solo tienes permiso para ver" : "No se pudo guardar: " + ((e as Error)?.message || "error"));
  }, [editor, toast]);

  const put = useCallback((c: Col, d: Doc, quiet?: boolean) => {
    const o = { ...d };
    poner(empresaId, c, o);
    if (!quiet) bump();
    if (!editor) { toast("Solo tienes permiso para ver"); return; }
    const k = c + o.id;
    cola.current[k] = (cola.current[k] || Promise.resolve()).then(() => guardarBD(empresaId, c, JSON.parse(JSON.stringify(uno(empresaId, c, o.id) ?? o)))).catch(fallo);
  }, [bump, editor, empresaId, fallo, toast]);

  const del = useCallback((c: Col, id: string, label?: string) => {
    const old = uno(empresaId, c, id);
    if (!old) return;
    quitar(empresaId, c, id);
    bump();
    if (!editor) { toast("Solo tienes permiso para ver"); return old; }
    const k = c + id;
    cola.current[k] = (cola.current[k] || Promise.resolve()).then(() => borrarBD(empresaId, c, old)).catch(fallo);
    if (label) toast(label + " eliminado", () => put(c, old));
    return old;
  }, [bump, editor, empresaId, fallo, put, toast]);

  const arr = useCallback((c: Col) => Object.values(almacen(empresaId).current[c]), [empresaId]);
  const refrescar = useCallback(() => { leer().then(bump, fallo); }, [leer, bump, fallo]);
  const setUi = useCallback((cambios: Record<string, any>) => setUiState((u) => ({ ...u, ...cambios })), []);

  const valor: Ctx = {
    S: S.current, v, editor, empresaId, arr, put, del, refrescar, pintar: bump, toast,
    form: setDlg, cerrarForm: () => setDlg(null), capa: setCapa, ui, setUi,
  };

  if (estado === "cargando") return <div className="fpm fpm-raiz"><div className="fpm-carga muted">Cargando tus clientes…</div></div>;
  if (estado === "error") return <div className="fpm fpm-raiz"><div className="fpm-carga">No se pudieron cargar los datos. <button onClick={() => location.reload()}>Reintentar</button></div></div>;

  return (
    <C.Provider value={valor}>
      <div style={{ display: "contents" }} inert={!!capa}>{children}</div>
      {capa && <div className="fpm fpm-raiz fpm-capa" role="dialog" aria-modal="true" aria-label="Editor de workout">{capa}</div>}
      <Dialogo def={dlg} cerrar={() => setDlg(null)} />
      {aviso && (
        <div className="fpm fpm-toast" role="status">
          <span>{aviso.msg}</span>
          {aviso.deshacer && <button type="button" onClick={() => { aviso.deshacer?.(); setAviso(null); }}>Deshacer</button>}
        </div>
      )}
    </C.Provider>
  );
}

function Dialogo({ def, cerrar }: { def: DefFormulario | null; cerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (def && !d.open) d.showModal();
    if (!def && d.open) d.close();
    if (def) {
      const f = d.querySelector<HTMLElement>(def.propia ? "[data-foco]" : "input:not([type=radio]):not([type=hidden]):not([type=checkbox]),select,textarea");
      f?.focus();
    }
  }, [def]);
  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!def?.guardar) { cerrar(); return; }
    const fd = new FormData(e.currentTarget);
    const o: Campos = {};
    for (const [k, val] of fd) o[k] = k in o ? [].concat(o[k], val as any) : val;
    if ((await def.guardar(o, fd)) !== false) cerrar();
  };
  return (
    <div className="fpm fpm-dlg">
      <dialog ref={ref} onClose={cerrar} className={def?.ancho ? "ancho" : ""}>
        {def && (
          <form onSubmit={enviar} key={String(def.titulo)}>
            {!def.propia && <h2>{def.titulo}<button type="button" className="g ic" onClick={cerrar} aria-label="Cerrar">✕</button></h2>}
            {def.cuerpo}
            {!def.propia && <div className="row" style={{ justifyContent: "space-between" }}>
              <div className="row">
                {def.borrar && <button type="button" className="g" onClick={() => { const b = def.borrar; cerrar(); b?.(); }}>Eliminar</button>}
                {def.extra}
              </div>
              <div className="row">
                {def.ok !== "Cerrar" && <button type="button" onClick={cerrar}>Cancelar</button>}
                <button className="p" type="submit">{def.ok || "Guardar"}</button>
              </div>
            </div>}
          </form>
        )}
      </dialog>
    </div>
  );
}
