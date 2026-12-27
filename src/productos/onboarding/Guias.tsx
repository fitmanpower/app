"use client";
// Explicaciones gráficas: pantallas con una imagen, puntos numerados encima y un texto. Se usan como paso de un onboarding.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { useProductos } from "../Contexto";
import { SubMenu, useEdita } from "./Comun";
import { guardarGuia, leerGuias, leerPlantillas, subirImagen, type Guia } from "./datos";
import { GuiaVista } from "./GuiaVista";
import { nid, type Marca, type Pantalla } from "./onboarding";

export function VistaGuias() {
  const { eid } = useProductos(), { aviso } = useMarketing(), edita = useEdita(), router = useRouter(), [gs, setGs] = useState<Guia[] | null>(null), [usos, setUsos] = useState<Record<string, string[]>>({}), [yendo, setYendo] = useState(false);
  const leer = useCallback(() => Promise.all([leerGuias(eid), leerPlantillas(eid)]).then(([g, ps]) => { setGs(g); setUsos(Object.fromEntries(g.map((x) => [x.id, ps.filter((p) => p.contenido.pasos.some((s) => s.guia === x.id)).map((p) => p.nombre)]))); }, (e) => aviso("No se pudieron cargar: " + (e as Error).message)), [eid, aviso]);
  useEffect(() => { void leer(); }, [leer]);
  if (!edita) return <><SubMenu /><div className="empty">Las explicaciones las cambia quien lleva los productos.</div></>;
  const crear = async () => { setYendo(true); try { router.push(`/productos/onboarding/guias/${await guardarGuia({ empresa_id: eid, nombre: "Explicación nueva", pantallas: [{ id: nid(), titulo: "", texto: "", imagen: null, marcas: [] }] })}`); } catch (e) { aviso("No se pudo crear: " + (e as Error).message); } setYendo(false); };
  return <><div className="pr-cab"><h1>Onboarding</h1><button type="button" className="btn primary" disabled={yendo} onClick={() => void crear()}>＋ Explicación</button></div><SubMenu />
    {!gs ? <div className="empty">Cargando…</div> : !gs.length ? <div className="empty">Explica con imágenes cómo funciona algo: sube una captura o una foto, pon puntos numerados encima y escribe qué es cada uno.</div> : <div className="pr-lista">{gs.map((g) => <div key={g.id} className="pr-tarj"><Link href={`/productos/onboarding/guias/${g.id}`} className="ct-tarj-t"><b>{g.nombre}</b></Link>
      <small>{g.pantallas.length === 1 ? "1 pantalla" : `${g.pantallas.length} pantallas`}{usos[g.id]?.length ? ` · en ${usos[g.id].join(", ")}` : " · sin usar"}</small><div className="pr-acc"><Link className="btn mini primary" href={`/productos/onboarding/guias/${g.id}`}>Editar</Link>
        <button type="button" className="btn mini ghost danger" onClick={() => { if (usos[g.id]?.length) return aviso(`Se usa en ${usos[g.id].join(", ")}: quítala antes de ahí.`); if (window.confirm(`¿Borrar «${g.nombre}»?`)) void guardarGuia({ id: g.id, empresa_id: eid, archivada: true }).then(() => { aviso("Explicación borrada"); void leer(); }, (e) => aviso((e as Error).message)); }}>Borrar</button></div></div>)}</div>}</>;
}

/** Imagen donde se pulsa para poner un punto y se arrastra para moverlo. */
function Marcar({ p, on }: { p: Pantalla; on: (m: Marca[]) => void }) {
  const caja = useRef<HTMLDivElement>(null), mueve = useRef<number | null>(null);
  const donde = (e: { clientX: number; clientY: number }) => { const r = caja.current!.getBoundingClientRect(), l = (n: number) => Math.round(Math.min(98, Math.max(2, n)) * 10) / 10; return { x: l(((e.clientX - r.left) / r.width) * 100), y: l(((e.clientY - r.top) / r.height) * 100) }; };
  return <div ref={caja} className="og-img og-ed" onClick={(e) => { if (e.target instanceof HTMLImageElement) on([...p.marcas, { ...donde(e), t: "" }]); }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={p.imagen!} alt="" draggable={false} />{p.marcas.map((m, i) => <button key={i} type="button" className="og-marca" style={{ left: m.x + "%", top: m.y + "%" }} aria-label={`Punto ${i + 1}. Arrástralo o muévelo con las flechas`}
      onPointerDown={(e) => { mueve.current = i; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (mueve.current === i) on(p.marcas.map((y, j) => (j === i ? { ...y, ...donde(e) } : y))); }} onPointerUp={() => { mueve.current = null; }}
      onKeyDown={(e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); on(p.marcas.map((y, j) => (j === i ? { ...y, x: Math.min(98, Math.max(2, y.x + d[0])), y: Math.min(98, Math.max(2, y.y + d[1])) } : y))); } }}>{i + 1}</button>)}</div>;
}
export function VistaGuia({ id }: { id: string }) {
  const { eid } = useProductos(), { aviso } = useMarketing(), edita = useEdita(), [g, setG] = useState<Guia | null | undefined>(undefined), [guardada, setGuardada] = useState(""), [yendo, setYendo] = useState<string | null>(null);
  const clave = (x: Guia) => JSON.stringify([x.nombre, x.pantallas]);
  useEffect(() => { leerGuias(eid).then((gs) => { const x = gs.find((y) => y.id === id) ?? null; if (x) setGuardada(clave(x)); setG(x); }, (e) => { aviso((e as Error).message); setG(null); }); }, [eid, id, aviso]);
  const cambiada = !!g && clave(g) !== guardada;
  useEffect(() => { if (!cambiada) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", f); return () => window.removeEventListener("beforeunload", f); }, [cambiada]);
  const atras = <Link href="/productos/onboarding/guias" className="pr-volver" onClick={(e) => { if (cambiada && !window.confirm("Hay cambios sin guardar. ¿Salir sin guardarlos?")) e.preventDefault(); }}>‹ Explicaciones gráficas</Link>;
  if (!edita || !g) return <>{atras}<div className="empty">{!edita ? "Las explicaciones las cambia quien lleva los productos." : g === undefined ? "Cargando…" : "Esa explicación ya no existe."}</div></>;
  // Con la última versión: la imagen tarda en subir y mientras se puede seguir escribiendo.
  const pan = (k: string, x: Partial<Pantalla>) => setG((v) => v && { ...v, pantallas: v.pantallas.map((y) => (y.id === k ? { ...y, ...x } : y)) }), poner = (pantallas: Pantalla[]) => setG({ ...g, pantallas });
  const subir = async (k: string, f: File | undefined) => { if (!f) return; setYendo(k); try { pan(k, { imagen: await subirImagen(eid, f) }); } catch (e) { aviso((e as Error).message); } setYendo(null); };
  const guardar = async () => { if (!g.nombre.trim()) return aviso("Ponle nombre."); setYendo("g"); try { await guardarGuia({ id: g.id, empresa_id: eid, nombre: g.nombre.trim(), pantallas: g.pantallas }); setGuardada(clave(g)); aviso("Guardada. Cambia también para quien ya tiene el enlace."); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); } setYendo(null); };
  return <>{atras}
    <div className="pr-cab ct-cab-ed"><input className="ct-nombre" value={g.nombre} onChange={(e) => setG({ ...g, nombre: e.target.value })} aria-label="Nombre de la explicación" /><button type="button" className="btn primary" disabled={!!yendo || !cambiada} onClick={() => void guardar()}>{yendo === "g" ? "Guardando…" : cambiada ? "Guardar" : "Guardada"}</button></div>
    <div className="ob-editor"><div className="ob-col">
      {g.pantallas.map((p, i) => <section key={p.id} className="pr-caja ob-sec"><header><h2>Pantalla {i + 1}</h2><span className="ob-orden"><button type="button" aria-label="Subir" disabled={!i} onClick={() => { const y = [...g.pantallas]; y.splice(i - 1, 0, ...y.splice(i, 1)); poner(y); }}>↑</button><button type="button" aria-label="Bajar" disabled={i === g.pantallas.length - 1} onClick={() => { const y = [...g.pantallas]; y.splice(i + 1, 0, ...y.splice(i, 1)); poner(y); }}>↓</button><button type="button" aria-label="Quitar pantalla" onClick={() => poner(g.pantallas.filter((y) => y.id !== p.id))}>✕</button></span></header>
        {p.imagen ? <><p className="pr-nota">Pulsa en la imagen para poner un punto. Arrástralo para moverlo.</p><Marcar p={p} on={(marcas) => pan(p.id, { marcas })} /><button type="button" className="fc-link" onClick={() => pan(p.id, { imagen: null, marcas: [] })}>Quitar imagen</button></>
          : <label className="pr-soltar" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void subir(p.id, e.dataTransfer.files[0]); }}>{yendo === p.id ? "Subiendo…" : "Suelta aquí una imagen o pulsa para elegirla"}<input type="file" accept="image/*" hidden onChange={(e) => void subir(p.id, e.target.files?.[0])} /></label>}
        {p.marcas.map((m, n) => <div key={n} className="ob-pieza"><b className="og-num">{n + 1}</b><input value={m.t} aria-label={`Qué es el punto ${n + 1}`} placeholder="Qué es" onChange={(e) => pan(p.id, { marcas: p.marcas.map((y, j) => (j === n ? { ...y, t: e.target.value } : y)) })} /><button type="button" className="btn mini ghost" aria-label={`Quitar punto ${n + 1}`} onClick={() => pan(p.id, { marcas: p.marcas.filter((_, j) => j !== n) })}>✕</button></div>)}
        <div className="cl-campos"><label className="cl-ancho">Título<input value={p.titulo} onChange={(e) => pan(p.id, { titulo: e.target.value })} /></label><label className="cl-ancho">Texto<textarea rows={3} value={p.texto} onChange={(e) => pan(p.id, { texto: e.target.value })} /></label></div></section>)}
      <button type="button" className="btn ob-izq" onClick={() => poner([...g.pantallas, { id: nid(), titulo: "", texto: "", imagen: null, marcas: [] }])}>＋ Pantalla</button></div>
      <aside className="ob-previa"><p className="pr-nota">Así lo ve el cliente</p><div className="ob-movil"><div className="cf ob"><main><GuiaVista pantallas={g.pantallas} fin={<button type="button" className="cf-boton">Entendido</button>} /></main></div></div></aside></div></>;
}
