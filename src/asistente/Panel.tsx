"use client";
// Panel del asistente de IA: pestaña ✨ a la derecha en todas las pantallas (o Ctrl/⌘ + J).
// La conversación sigue al cambiar de pantalla. Lo que cambia algo sale en una tarjeta con «Aplicar».
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { apartadoDeRuta, CRM_APARTADOS } from "@/configuracion/permisos";
import { llamarAsistente, type DefHerramienta, type Parte, type Pendiente, type RespuestaHablar, type Resultado, type Turno } from "./api";
import { useAsistente, type HerramientaPantalla } from "./Contexto";
import { Md } from "./Md";
import "./asistente.css";

type Estado = "espera" | "haciendo" | "hecho" | "no" | "error";
type Pend = Pendiente & { estado: Estado; res?: unknown; titulo?: string };
type Guardado = { historial: Turno[]; pendientes: Pend[]; parciales: Resultado[]; huella: string };

const VACIO: Guardado = { historial: [], pendientes: [], parciales: [], huella: "" };
const EJEMPLOS = [
  "¿Qué tengo pendiente hoy?",
  "¿Cuántas personas han agendado llamada esta semana?",
  "Explícame qué puedo hacer en esta pantalla",
];

/** Huella corta de un texto (para saber si lo que se ve ha cambiado y no mandarlo otra vez). */
function huella(s: string) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return `${s.length}:${h}`; }

const NOMBRES: Record<string, string> = { ver_tablas: "Mirando qué datos hay", consultar: "Consultando", contar: "Contando", ver_pantalla: "Mirando la pantalla", ir_a: "Abriendo", crear_formulario: "✓ Formulario creado:" };

export function PanelAsistente() {
  const { sesion, editor } = useMarketing();
  const { abierto, cerrar, alternar, pedido, consumirPedido, pantalla, meta } = useAsistente();
  const ruta = usePathname();
  const router = useRouter();
  const clave = `fmpAsis:${sesion.userId}`;
  // El panel solo se pinta en el navegador (la app espera a la sesión): se puede leer el almacenamiento al empezar.
  const [g, setG] = useState<Guardado>(() => { try { const x = sessionStorage.getItem(clave); return x ? JSON.parse(x) as Guardado : VACIO; } catch { return VACIO; } });
  const gRef = useRef<Guardado>(g);
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sinPreguntar, setSinPreguntar] = useState(() => { try { return localStorage.getItem("fmpAsisSinPreguntar") === "1"; } catch { return false; } });
  const fondo = useRef<HTMLDivElement | null>(null);
  const caja = useRef<HTMLTextAreaElement | null>(null);
  const [reintento, setReintento] = useState<Turno[] | null>(null);
  /** Cuántas veces seguidas se ha seguido solo (la IA no terminó en una llamada); se pone a 0 con cada mensaje. */
  const seguidas = useRef(0);
  /** Pantalla de la que la IA ya sabe lo que se ve. */
  const rutaContexto = useRef(ruta);
  const [atascado, setAtascado] = useState(false);
  const rutaRef = useRef(ruta);
  useEffect(() => { rutaRef.current = ruta; }, [ruta]);

  const poner = useCallback((n: Guardado) => {
    gRef.current = n; setG(n);
    try { sessionStorage.setItem(clave, JSON.stringify(n)); } catch { /* demasiado grande o sin almacenamiento */ }
  }, [clave]);

  useEffect(() => { fondo.current?.scrollTo({ top: fondo.current.scrollHeight, behavior: "smooth" }); }, [g.historial.length, g.pendientes, cargando, abierto]);
  useEffect(() => { if (abierto) setTimeout(() => caja.current?.focus(), 50); }, [abierto]);

  // ───── Herramientas que se hacen en el navegador ─────
  const puedeVer = (r: string) => {
    const a = apartadoDeRuta(r);
    if (r.startsWith("/configuracion/") && r !== "/configuracion/conexiones") return sesion.rol === "admin";
    if (!a) return true;
    if (a === "crm") return CRM_APARTADOS.some((k) => sesion.apartados.includes(k));
    return sesion.apartados.includes(a);
  };

  const globales = (): HerramientaPantalla[] => [
    {
      nombre: "ir_a", descripcion: "Abre otra pantalla de la app (ruta del mapa, p. ej. /formularios o /crm/persona/<id>). La conversación sigue abierta.",
      parametros: { type: "object", properties: { ruta: { type: "string" } }, required: ["ruta"] },
      ejecutar: (a) => {
        const r = String(a.ruta ?? "");
        if (!r.startsWith("/") || r.startsWith("//")) throw new Error("Ruta no válida");
        if (!puedeVer(r.split("?")[0])) throw new Error("Esta persona no tiene acceso a esa pantalla");
        router.push(r);
        return { abierta: r };
      },
    },
    {
      nombre: "ver_pantalla", descripcion: "Devuelve lo que se ve ahora mismo en la pantalla de la persona (útil tras aplicar cambios o cambiar de pantalla).",
      parametros: { type: "object", properties: {} },
      ejecutar: () => ({ ruta: rutaRef.current, titulo: pantalla.current?.titulo ?? document.title, datos: pantalla.current?.datos?.() ?? null }),
    },
  ];

  const todas = () => [...globales(), ...(pantalla.current?.herramientas ?? [])];
  const defs = (): DefHerramienta[] => todas().map((h) => ({ nombre: h.nombre, descripcion: h.descripcion + (h.cambia ? " (La persona lo verá en una tarjeta y lo aplicará ella.)" : ""), parametros: h.parametros }));

  // ───── Conversación ─────
  const contexto = (): { parte: Parte | null; huella: string } => {
    const p = pantalla.current;
    let datos = "";
    try { const d = p?.datos?.(); if (d != null) datos = JSON.stringify(d); } catch { /* sin datos */ }
    const r = rutaRef.current;
    const h = huella(r + "|" + datos);
    const cab = `[Pantalla: ${p?.titulo ?? (typeof document !== "undefined" ? document.title : "")} · ${r}]`;
    if (!datos) return { parte: { t: "texto", texto: cab, oculto: true }, huella: h };
    if (h === gRef.current.huella) return { parte: { t: "texto", texto: cab + " (lo que se ve no ha cambiado desde el último mensaje)", oculto: true }, huella: h };
    return { parte: { t: "texto", texto: `${cab}\nLo que se ve ahora:\n${datos.slice(0, 80000)}${datos.length > 80000 ? "\n(recortado)" : ""}`, oculto: true }, huella: h };
  };

  /** Tras abrir otra pantalla, espera a que esa pantalla diga qué herramientas tiene (como mucho unos segundos). */
  const esperarPantalla = async (rutaAntes: string, idAntes: string | undefined) => {
    const dormir = (ms: number) => new Promise((x) => setTimeout(x, ms));
    for (let i = 0; i < 15 && rutaRef.current === rutaAntes; i++) await dormir(200);
    if (rutaRef.current === rutaAntes) return;
    for (let i = 0; i < 20; i++) {
      const p = pantalla.current;
      if (p && p.id !== idAntes) return;
      await dormir(200);
    }
  };

  const pedir = async (historial: Turno[], h = gRef.current.huella) => {
    setCargando(true); setError(null); setAtascado(false); setReintento(historial);
    poner({ historial, pendientes: [], parciales: [], huella: h });
    try {
      const p = pantalla.current;
      const r = await llamarAsistente<RespuestaHablar>("hablar", {
        empresa: sesion.empresaId, historial, pantalla: { id: p?.id, ruta: rutaRef.current, titulo: p?.titulo }, herramientas: defs(),
      });
      setReintento(null);
      const hs = todas();
      const pend: Pend[] = (r.pendientes ?? []).map((x) => {
        const h = hs.find((t) => t.nombre === x.nombre);
        let titulo: string | undefined;
        try { titulo = h?.resumen?.(x.args ?? {}); } catch { /* sin resumen */ }
        return { ...x, estado: "espera" as Estado, ...(titulo ? { titulo } : {}) };
      });
      poner({ historial: r.historial, pendientes: pend, parciales: r.parciales ?? [], huella: h });
      if (r.seguir && !pend.length) {
        // La IA no ha terminado en esta llamada: sigue sola un par de veces y luego pregunta.
        if (seguidas.current < 2) { seguidas.current++; return pedir(r.historial, h); }
        setCargando(false); setAtascado(true); setReintento(r.historial);
        return;
      }
      setCargando(false);
      // Lo que no cambia nada (o se puede deshacer, si así lo quiere la persona) se hace solo.
      for (const x of pend) {
        const hh = todas().find((t) => t.nombre === x.nombre);
        if (!x.servidor && hh && (!hh.cambia || (sinPreguntarRef.current && hh.reversible))) await hacer(x.id);
      }
    } catch (e) {
      setError((e as Error).message); setCargando(false);
    }
  };
  const sinPreguntarRef = useRef(sinPreguntar);
  useEffect(() => { sinPreguntarRef.current = sinPreguntar; }, [sinPreguntar]);

  /** Cuando ya no queda ninguna tarjeta por decidir, se le devuelven los resultados a la IA. */
  const siTodoListo = () => {
    const cur = gRef.current;
    if (!cur.pendientes.length || cur.pendientes.some((x) => x.estado === "espera" || x.estado === "haciendo")) return;
    const res: Parte[] = [...cur.parciales, ...cur.pendientes.map((x) => resultadoDe(x))];
    // Si lo que se ve ha cambiado (p. ej. se ha abierto otra pantalla), va con los resultados.
    const c = contexto();
    const nuevo = rutaRef.current !== rutaContexto.current && c.huella !== cur.huella && c.parte;
    if (nuevo) rutaContexto.current = rutaRef.current;
    pedir([...cur.historial, { rol: "user", partes: nuevo ? [...res, c.parte!] : res }], nuevo ? c.huella : cur.huella);
  };
  const resultadoDe = (x: Pend): Resultado => ({
    t: "resultado", id: x.id, nombre: x.nombre,
    datos: x.estado === "hecho" ? (x.res ?? "Hecho") : x.estado === "no" ? "La persona NO lo ha aplicado." : (x.estado === "error" ? String(x.res ?? "Error") : "La persona no lo aplicó y escribió otra cosa."),
    ...(x.estado === "hecho" ? {} : { error: true }),
  });
  const marcar = (id: string, estado: Estado, res?: unknown) => {
    const cur = gRef.current;
    poner({ ...cur, pendientes: cur.pendientes.map((x) => (x.id === id ? { ...x, estado, res } : x)) });
  };

  const hacer = async (id: string) => {
    const x = gRef.current.pendientes.find((p) => p.id === id);
    if (!x || x.estado !== "espera") return;
    marcar(id, "haciendo");
    try {
      let res: unknown;
      if (x.servidor) res = await llamarAsistente("aplicar", { empresa: sesion.empresaId, args: x.args });
      else {
        const h = todas().find((t) => t.nombre === x.nombre);
        if (!h) throw new Error("Esa acción ya no está disponible: la pantalla ha cambiado.");
        const rutaAntes = rutaRef.current, idAntes = pantalla.current?.id;
        res = await h.ejecutar(x.args ?? {});
        if (h.cambia) window.dispatchEvent(new Event("fmp-asistente-cambio"));
        // Si ha abierto otra pantalla, la IA sigue con las herramientas de la nueva.
        await esperarPantalla(rutaAntes, idAntes);
      }
      marcar(id, "hecho", res ?? "Hecho");
    } catch (e) { marcar(id, "error", (e as Error).message); }
    siTodoListo();
  };
  const noHacer = (id: string) => { marcar(id, "no"); siTodoListo(); };

  const enviar = (t = texto) => {
    const m = t.trim();
    if (!m || cargando) return;
    const cur = gRef.current;
    // Lo que quedó sin decidir se da por no aplicado.
    const previos: Parte[] = cur.pendientes.length ? [...cur.parciales, ...cur.pendientes.map((x) => resultadoDe(x.estado === "espera" || x.estado === "haciendo" ? { ...x, estado: "espera" } : x))] : [];
    const c = contexto();
    rutaContexto.current = rutaRef.current;
    const turno: Turno = { rol: "user", partes: [...previos, ...(c.parte ? [c.parte] : []), { t: "texto", texto: m }] };
    setTexto("");
    seguidas.current = 0;
    pedir([...cur.historial, turno], c.huella);
  };

  // Mensajes que llegan desde una pantalla (p. ej. «Crear con el asistente»).
  useEffect(() => {
    if (abierto && pedido && !cargando) { const m = pedido; consumirPedido(); setTimeout(() => enviar(m), 300); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, pedido, cargando, meta]);

  const nueva = () => { poner(VACIO); setError(null); setReintento(null); setAtascado(false); };

  // ───── Pintar ─────
  const resultados = new Map<string, Resultado>();
  for (const t of g.historial) for (const p of t.partes) if (p.t === "resultado") resultados.set(p.id, p);
  const pendPorId = new Map(g.pendientes.map((p) => [p.id, p]));
  const NO_CAMBIAN = ["ir_a", "ver_pantalla"];
  const herr = meta.herramientas;

  const tarjeta = (l: Extract<Parte, { t: "llamada" }>) => {
    const p = pendPorId.get(l.id);
    const r = resultados.get(l.id);
    const h = herr.find((x) => x.nombre === l.nombre);
    const esCambio = l.nombre === "cambiar_datos" || h?.cambia || (!h && !NOMBRES[l.nombre] && !NO_CAMBIAN.includes(l.nombre) && !r) || (!!p && !NO_CAMBIAN.includes(l.nombre) && !h);
    if (!esCambio) {
      const que = NOMBRES[l.nombre] ?? l.nombre.replace(/_/g, " ");
      const det = l.nombre === "ir_a" ? String(l.args.ruta ?? "") : l.nombre === "crear_formulario" ? String(l.args.nombre ?? "") : (l.args.tabla ? String(l.args.tabla).replace(/^mkt_(frm_|cl_|ig_|crm_)?/, "").replace(/_/g, " ") : "");
      return <div key={l.id} className={"asis-uso" + (r?.error ? " mal" : "")}>{r?.error ? "⚠" : "·"} {que}{det && ` ${det}`}{r?.error && <span> · {String(r.datos).slice(0, 140)}</span>}</div>;
    }
    const resumen = String(l.args.resumen ?? "") || p?.titulo || l.nombre.replace(/_/g, " ");
    const estado: Estado = p?.estado ?? (r ? (r.error ? (/NO lo ha aplicado|no lo aplicó/.test(String(r.datos)) ? "no" : "error") : "hecho") : "no");
    const v = p?.vista;
    return (
      <div key={l.id} className={"asis-card " + estado}>
        <div className="asis-card-t">{l.nombre === "cambiar_datos" ? "✏️" : "✨"} {resumen}</div>
        {v && <div className="asis-card-d">{v.accion === "crear" ? `Crear ${v.filas} ${v.filas === 1 ? "fila" : "filas"}` : v.accion === "cambiar" ? `Cambiar ${v.filas} ${v.filas === 1 ? "registro" : "registros"}` : `Borrar ${v.filas} ${v.filas === 1 ? "registro" : "registros"}`} en {v.tabla.replace(/^mkt_(frm_|cl_|ig_|crm_)?/, "").replace(/_/g, " ")}</div>}
        <details className="asis-card-x"><summary>Ver detalle</summary><pre>{JSON.stringify(l.args, null, 1).slice(0, 6000)}</pre>{v?.ejemplo?.length ? <pre>{JSON.stringify(v.ejemplo, null, 1).slice(0, 2000)}</pre> : null}</details>
        {estado === "espera" && (
          <div className="asis-card-b">
            <button type="button" className="btn primary mini" disabled={!editor && l.nombre === "cambiar_datos"} onClick={() => hacer(l.id)}>Aplicar</button>
            <button type="button" className="btn ghost mini" onClick={() => noHacer(l.id)}>No</button>
          </div>
        )}
        {estado === "haciendo" && <div className="asis-card-e">Aplicando…</div>}
        {estado === "hecho" && <div className="asis-card-e ok">✓ Aplicado{h?.reversible ? " (en el borrador; puedes deshacerlo)" : ""}</div>}
        {estado === "no" && <div className="asis-card-e">No aplicado</div>}
        {estado === "error" && <div className="asis-card-e mal">⚠ {String(p?.res ?? r?.datos ?? "Error")}</div>}
      </div>
    );
  };

  const titulo = meta.titulo;
  return (
    <>
      {!abierto && <button type="button" className="asis-pestana" onClick={alternar} title="Asistente de IA (Ctrl/⌘ + J)" aria-label="Abrir el asistente de IA">✨<span>IA</span></button>}
      {abierto && (
        <aside className="asis" aria-label="Asistente de IA">
          <div className="asis-top">
            <b>✨ Asistente</b>
            <span className="asis-donde" title={titulo || ruta}>{titulo || ruta}</span>
            <span className="sp" />
            {g.historial.length > 0 && <button type="button" className="btn ghost mini" onClick={nueva} disabled={cargando}>Nueva</button>}
            <button type="button" className="asis-x" onClick={cerrar} aria-label="Cerrar">×</button>
          </div>
          <div className="asis-msgs" ref={fondo}>
            {!g.historial.length && (
              <div className="asis-hola">
                <p><b>¡Hola!</b> Puedo buscar y explicarte datos de la app, analizar resultados, redactar textos y cambiar cosas{meta.herramientas.some((h) => h.cambia) ? " de esta pantalla" : ""}. Lo que cambie te lo enseño antes en una tarjeta para que lo apliques tú.</p>
                <div className="asis-ej">{EJEMPLOS.map((e) => <button key={e} type="button" className="btn mini" onClick={() => enviar(e)}>{e}</button>)}</div>
              </div>
            )}
            {g.historial.map((t, i) => {
              const visibles = t.partes.filter((p) => (p.t === "texto" && !p.oculto && p.texto.trim()) || (t.rol === "assistant" && p.t === "llamada"));
              if (!visibles.length) return null;
              return (
                <div key={i} className={"asis-m " + (t.rol === "user" ? "yo" : "ia")}>
                  {visibles.map((p, j) => p.t === "texto" ? (t.rol === "user" ? <div key={j} className="pre">{p.texto}</div> : <div key={j} className="asis-md"><Md texto={p.texto} /></div>) : p.t === "llamada" ? tarjeta(p) : null)}
                </div>
              );
            })}
            {cargando && <div className="asis-m ia"><span className="asis-pensando">Pensando<i>.</i><i>.</i><i>.</i></span></div>}
            {atascado && reintento && !cargando && (
              <div className="asis-err">Llevo muchos pasos y aún no he terminado.
                <button type="button" className="btn mini" onClick={() => { seguidas.current = 0; pedir(reintento); }}>Seguir</button>
              </div>
            )}
            {error && (
              <div className="asis-err">⚠ {error}
                {reintento && <button type="button" className="btn mini" onClick={() => pedir(reintento)}>Reintentar</button>}
              </div>
            )}
          </div>
          {g.pendientes.some((p) => p.estado === "espera" && meta.herramientas.find((h) => h.nombre === p.nombre)?.reversible) && (
            <label className="asis-sin"><input type="checkbox" checked={sinPreguntar} onChange={(e) => { setSinPreguntar(e.target.checked); try { localStorage.setItem("fmpAsisSinPreguntar", e.target.checked ? "1" : "0"); } catch { /* nada */ } }} /> Aplicar sin preguntar los cambios que se pueden deshacer</label>
          )}
          <div className="asis-caja">
            <textarea ref={caja} rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Pídeme lo que necesites…"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
            <button type="button" className="btn primary" disabled={cargando || !texto.trim()} onClick={() => enviar()}>Enviar</button>
          </div>
        </aside>
      )}
    </>
  );
}
