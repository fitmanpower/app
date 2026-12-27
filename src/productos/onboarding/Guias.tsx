"use client";
// Explicaciones gráficas: pantallas que se diseñan aquí con piezas (bien y mal, imagen con puntos, lista, texto, recuadro). Se usan como paso de un onboarding.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { useProductos } from "../Contexto";
import { SubMenu, useEdita } from "./Comun";
import { useAsistente } from "@/asistente/Contexto";
import { ConVariables, EdVideo, VAR_PAGINA } from "./Campos";
import { pantallaGuia, pantallaListaGuias, PideIA } from "./asistenteOnb";
import { guardarGuia, ilustrar, leerGuias, leerPlantillas, subirImagen, type Guia } from "./datos";
import { Dibujo, DIBUJOS } from "./Dibujo";
import { GuiaVista, Ima } from "./GuiaVista";
import { EJEMPLO, rellenarPantallas, COLORES_AVISO, nid, TIPOS_BLOQUE, type Bloque, type ColorAviso, type Imagen, type Marca, type Pantalla } from "./onboarding";
import { pantallaNueva, PLANTILLAS_GUIA } from "./plantillasGuia";

export function VistaGuias() {
  const { eid } = useProductos(), { aviso } = useMarketing(), edita = useEdita(), router = useRouter(), [gs, setGs] = useState<Guia[] | null>(null), [usos, setUsos] = useState<Record<string, string[]>>({}), [yendo, setYendo] = useState(false), [nueva, setNueva] = useState(false);
  const leer = useCallback(() => Promise.all([leerGuias(eid), leerPlantillas(eid)]).then(([g, ps]) => { setGs(g); setUsos(Object.fromEntries(g.map((x) => [x.id, ps.filter((p) => p.contenido.pasos.some((s) => s.guia === x.id)).map((p) => p.nombre)]))); }, (e) => aviso("No se pudieron cargar: " + (e as Error).message)), [eid, aviso]);
  useEffect(() => { void leer(); }, [leer]);
  const { registrar } = useAsistente();
  useEffect(() => { registrar(edita ? pantallaListaGuias({ eid, gs: gs ?? [], abrir: (id) => router.push(`/productos/onboarding/guias/${id}`) }) : null); });
  useEffect(() => () => registrar(null), [registrar]);
  if (!edita) return <><SubMenu /><div className="empty">Las explicaciones las cambia quien lleva los productos.</div></>;
  const crear = async (x: { t: string; pantallas: Pantalla[] }) => { setYendo(true); try { router.push(`/productos/onboarding/guias/${await guardarGuia({ empresa_id: eid, nombre: x.t, pantallas: x.pantallas })}`); setNueva(false); } catch (e) { aviso("No se pudo crear: " + (e as Error).message); } setYendo(false); };
  return <><div className="pr-cab"><h1>Onboarding</h1><button type="button" className="btn primary" disabled={yendo} aria-expanded={nueva} onClick={() => setNueva(!nueva)}>＋ Explicación</button></div><SubMenu />
    {(nueva || gs?.length === 0) && <section className="pr-caja ob-sec ob-nuevo"><header><h2>¿Qué quieres explicar?</h2></header><PideIA t="Cuéntaselo a la IA y te la hace, con dibujos" ej="Cómo pesar la comida en crudo y qué pasa si se cocina antes" pide={(x) => `Crea una explicación gráfica: ${x}`} /><p className="cl-lbl">O empieza con una hecha</p><div className="ob-elige">{PLANTILLAS_GUIA.map((t) => <button key={t.k} type="button" disabled={yendo} onClick={() => void crear({ t: t.k === "blanco" ? "Explicación nueva" : t.t, pantallas: t.hacer() })}><i aria-hidden="true">{t.i}</i><span><b>{t.t}</b><small>{t.d}</small></span></button>)}</div><p className="pr-nota">Salen ya hechas: cambias los textos y pones tus fotos si quieres.</p></section>}
    {!gs ? <div className="empty">Cargando…</div> : !gs.length ? null : <div className="pr-lista">{gs.map((g) => <div key={g.id} className="pr-tarj"><Link href={`/productos/onboarding/guias/${g.id}`} className="ct-tarj-t"><b>{g.nombre}</b></Link>
      <small>{g.pantallas.length === 1 ? "1 pantalla" : `${g.pantallas.length} pantallas`}{usos[g.id]?.length ? ` · en ${usos[g.id].join(", ")}` : " · sin usar"}</small><div className="pr-acc"><Link className="btn mini primary" href={`/productos/onboarding/guias/${g.id}`}>Editar</Link><button type="button" className="btn mini ghost" disabled={yendo} onClick={() => void crear({ t: `${g.nombre} (copia)`, pantallas: g.pantallas })}>Duplicar</button>
        <button type="button" className="btn mini ghost danger" onClick={() => { if (usos[g.id]?.length) return aviso(`Se usa en ${usos[g.id].join(", ")}: quítala antes de ahí.`); if (window.confirm(`¿Borrar «${g.nombre}»?`)) void guardarGuia({ id: g.id, empresa_id: eid, archivada: true }).then(() => { aviso("Explicación borrada"); void leer(); }, (e) => aviso((e as Error).message)); }}>Borrar</button></div></div>)}</div>}</>;
}

/** Imagen donde se pulsa para poner un punto y se arrastra para moverlo. */
function Marcar({ p, on }: { p: Extract<Bloque, { tipo: "imagen" }>; on: (m: Marca[]) => void }) {
  const caja = useRef<HTMLDivElement>(null), mueve = useRef<number | null>(null);
  const donde = (e: { clientX: number; clientY: number }) => { const r = caja.current!.getBoundingClientRect(), l = (n: number) => Math.round(Math.min(98, Math.max(2, n)) * 10) / 10; return { x: l(((e.clientX - r.left) / r.width) * 100), y: l(((e.clientY - r.top) / r.height) * 100) }; };
  return <div ref={caja} className={"og-img og-ed" + (p.movil ? " movil" : "")} onClick={(e) => { if (!(e.target as Element).closest("button")) on([...p.marcas, { ...donde(e), t: "" }]); }}>
    <Ima i={p} />{p.marcas.map((m, i) => <button key={i} type="button" className="og-marca" style={{ left: m.x + "%", top: m.y + "%" }} aria-label={`Punto ${i + 1}. Arrástralo o muévelo con las flechas`}
      onPointerDown={(e) => { mueve.current = i; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (mueve.current === i) on(p.marcas.map((y, j) => (j === i ? { ...y, ...donde(e) } : y))); }} onPointerUp={() => { mueve.current = null; }}
      onKeyDown={(e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); on(p.marcas.map((y, j) => (j === i ? { ...y, x: Math.min(98, Math.max(2, y.x + d[0])), y: Math.min(98, Math.max(2, y.y + d[1])) } : y))); } }}>{i + 1}</button>)}</div>;
}
/** Una foto propia o un dibujo de la app. */
function Elegir({ i, on, eid }: { i: Imagen; on: (x: Imagen) => void; eid: string }) {
  const { aviso } = useMarketing(), [yendo, setYendo] = useState(false), [dib, setDib] = useState(false), [pide, setPide] = useState<string | null>(null), ult = useRef(on);
  // La foto tarda en subir y mientras se puede seguir escribiendo: se guarda con lo último.
  useEffect(() => { ult.current = on; });
  const subir = async (f: File | undefined) => { if (!f) return; setYendo(true); try { const url = await subirImagen(eid, f); ult.current({ url, dibujo: null }); setDib(false); } catch (e) { aviso((e as Error).message); } setYendo(false); };
  const pinta = async () => { const que = (pide ?? "").trim(); if (que.length < 4) return aviso("Di qué quieres que dibuje."); setYendo(true); try { const url = await ilustrar(eid, que); ult.current({ url, dibujo: null, pide: que }); setPide(null); } catch (e) { aviso((e as Error).message); } setYendo(false); };
  return <div className="og-elegir" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void subir(e.dataTransfer.files[0]); }}>
    <div className="pr-acc"><label className="btn mini">{yendo && pide === null ? "Subiendo…" : i.url ? "Cambiar foto" : "Subir foto"}<input type="file" accept="image/*" hidden disabled={yendo} onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} /></label><button type="button" className="btn mini" aria-expanded={dib} onClick={() => setDib(!dib)}>{i.dibujo ? "Cambiar dibujo" : "Usar un dibujo"}</button><button type="button" className="btn mini" aria-expanded={pide !== null} disabled={yendo} onClick={() => setPide(pide === null ? i.pide ?? "" : null)}>✨ Dibujar con IA</button></div>
    {pide !== null && <div className="ob-pieza"><input value={pide} autoFocus aria-label="Qué tiene que dibujar" placeholder="Una mujer pesando arroz crudo en una báscula" disabled={yendo} onChange={(e) => setPide(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void pinta(); }} /><button type="button" className="btn mini primary" disabled={yendo} onClick={() => void pinta()}>{yendo ? "Dibujando…" : "Dibujar"}</button><small className="pr-nota">Tarda unos segundos y cuesta unos céntimos de Gemini.</small></div>}
    {dib && <div className="og-dibujos">{DIBUJOS.map((d) => <button key={d.k} type="button" title={d.t} aria-label={d.t} aria-pressed={i.dibujo === d.k} className={d.g} onClick={() => { on({ dibujo: d.k, url: null }); setDib(false); }}><Dibujo k={d.k} /></button>)}</div>}</div>;
}
const VALE = [{ k: "bien", t: "✓ Bien" }, { k: "mal", t: "✗ Mal" }, { k: "", t: "Sin marca" }] as const;
function EdBloque({ b, on, eid }: { b: Bloque; on: (x: Bloque) => void; eid: string }) {
  if (b.tipo === "texto") return <ConVariables etiqueta="Texto" vars={VAR_PAGINA} v={b.t} on={(t) => on({ ...b, t })} />;
  if (b.tipo === "video") return <EdVideo v={b.url} eid={eid} on={(url) => on({ ...b, url })} />;
  if (b.tipo === "aviso") return <div className="ob-pieza"><input className="og-emoji" value={b.emoji} aria-label="Emoji" onChange={(e) => on({ ...b, emoji: e.target.value.slice(0, 8) })} /><ConVariables corto filas={1} vars={VAR_PAGINA} v={b.t} etiqueta="Texto del recuadro" placeholder="El consejo" on={(t) => on({ ...b, t })} /><select aria-label="Color" value={b.color} onChange={(e) => on({ ...b, color: e.target.value as ColorAviso })}>{COLORES_AVISO.map((c) => <option key={c.k} value={c.k}>{c.t}</option>)}</select></div>;
  if (b.tipo === "lista") return <><select className="og-estilo" aria-label="Tipo de lista" value={b.estilo} onChange={(e) => on({ ...b, estilo: e.target.value as "numeros" })}><option value="numeros">1, 2, 3 (pasos)</option><option value="bien">✓ Lo que sí</option><option value="mal">✗ Lo que no</option></select>
    {b.items.map((x, i) => <div key={i} className="ob-pieza"><ConVariables corto filas={1} vars={VAR_PAGINA} v={x} etiqueta={`Línea ${i + 1}`} on={(t) => on({ ...b, items: b.items.map((y, j) => (j === i ? t : y)) })} /><button type="button" className="btn mini ghost" aria-label={`Quitar línea ${i + 1}`} onClick={() => on({ ...b, items: b.items.filter((_, j) => j !== i) })}>✕</button></div>)}
    <button type="button" className="fc-link ob-izq" onClick={() => on({ ...b, items: [...b.items, ""] })}>＋ Línea</button></>;
  if (b.tipo === "imagen") return <>{(b.url || b.dibujo) && <><p className="pr-nota">Pulsa en la imagen para poner un punto. Arrástralo para moverlo.</p><Marcar p={b} on={(marcas) => on({ ...b, marcas })} /></>}
    <Elegir i={b} eid={eid} on={(x) => on({ ...b, ...x })} /><label className="cl-check"><input type="checkbox" checked={!!b.movil} onChange={(e) => on({ ...b, movil: e.target.checked })} /> Dentro de un móvil (para capturas)</label>
    {b.marcas.map((m, n) => <div key={n} className="ob-pieza"><b className="og-num">{n + 1}</b><ConVariables corto filas={1} vars={VAR_PAGINA} v={m.t} etiqueta={`Qué es el punto ${n + 1}`} placeholder="Qué es" on={(t) => on({ ...b, marcas: b.marcas.map((y, j) => (j === n ? { ...y, t } : y)) })} /><button type="button" className="btn mini ghost" aria-label={`Quitar punto ${n + 1}`} onClick={() => on({ ...b, marcas: b.marcas.filter((_, j) => j !== n) })}>✕</button></div>)}</>;
  return <><div className="og-ed-comp">{b.items.map((x, i) => { const pon = (y: Partial<typeof x>) => on({ ...b, items: b.items.map((z) => (z.id === x.id ? { ...z, ...y } : z)) }); return <div key={x.id} className={x.vale}><div className="og-mini"><Ima i={x} /></div><div>
      <div className="ob-pieza"><select aria-label={`Foto ${i + 1}: bien o mal`} value={x.vale} onChange={(e) => pon({ vale: e.target.value as typeof x.vale })}>{VALE.map((v) => <option key={v.k} value={v.k}>{v.t}</option>)}</select><button type="button" className="btn mini ghost" aria-label={`Quitar foto ${i + 1}`} onClick={() => on({ ...b, items: b.items.filter((z) => z.id !== x.id) })}>✕</button></div>
      <div className="ob-pieza"><ConVariables corto filas={1} vars={VAR_PAGINA} v={x.t} etiqueta={`Texto de la foto ${i + 1}`} placeholder="Qué se ve" on={(t) => pon({ t })} /></div><Elegir i={x} eid={eid} on={pon} /></div></div>; })}</div>
    <div className="pr-acc"><button type="button" className="btn mini" onClick={() => on({ ...b, items: [...b.items, { id: nid(), vale: "bien", t: "", dibujo: null }] })}>＋ ✓ Bien</button><button type="button" className="btn mini" onClick={() => on({ ...b, items: [...b.items, { id: nid(), vale: "mal", t: "", dibujo: null }] })}>＋ ✗ Mal</button></div></>;
}
const bloqueNuevo = (k: Bloque["tipo"]): Bloque => { const id = nid(); return k === "texto" ? { id, tipo: k, t: "" } : k === "video" ? { id, tipo: k, url: "" } : k === "aviso" ? { id, tipo: k, emoji: "💡", t: "", color: "amarillo" } : k === "lista" ? { id, tipo: k, estilo: "numeros", items: [""] } : k === "imagen" ? { id, tipo: k, marcas: [], dibujo: null } : { id, tipo: k, items: [{ id: nid(), vale: "bien", t: "", dibujo: null }, { id: nid(), vale: "mal", t: "", dibujo: null }] }; };
const Orden = ({ i, n, mueve, quita, que }: { i: number; n: number; mueve: (a: number) => void; quita: () => void; que: string }) => <span className="ob-orden"><button type="button" aria-label={`Subir ${que}`} disabled={!i} onClick={() => mueve(-1)}>↑</button><button type="button" aria-label={`Bajar ${que}`} disabled={i === n - 1} onClick={() => mueve(1)}>↓</button><button type="button" aria-label={`Quitar ${que}`} onClick={quita}>✕</button></span>;
const mover = <T,>(xs: T[], i: number, a: number) => { const y = [...xs]; y.splice(i + a, 0, ...y.splice(i, 1)); return y; };

export function VistaGuia({ id }: { id: string }) {
  const { eid } = useProductos(), { aviso } = useMarketing(), { registrar, abrir } = useAsistente(), edita = useEdita(), [g, setG] = useState<Guia | null | undefined>(undefined), [guardada, setGuardada] = useState(""), [yendo, setYendo] = useState(false), [toca, setToca] = useState(0), [mas, setMas] = useState<string | null>(null), [ver, setVer] = useState(false);
  const clave = (x: Guia) => JSON.stringify([x.nombre, x.pantallas]);
  useEffect(() => { leerGuias(eid).then((gs) => { const x = gs.find((y) => y.id === id) ?? null; if (x) setGuardada(clave(x)); setG(x); }, (e) => { aviso((e as Error).message); setG(null); }); }, [eid, id, aviso]);
  const cambiada = !!g && clave(g) !== guardada;
  useEffect(() => { if (!cambiada) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", f); return () => window.removeEventListener("beforeunload", f); }, [cambiada]);
  const gRef = useRef(g); useEffect(() => { gRef.current = g; });
  useEffect(() => { registrar(g && edita ? pantallaGuia({ eid, g: () => gRef.current ?? g, poner: setG, aviso }) : null); });
  useEffect(() => () => registrar(null), [registrar]);
  const atras = <Link href="/productos/onboarding/guias" className="pr-volver" onClick={(e) => { if (cambiada && !window.confirm("Hay cambios sin guardar. ¿Salir sin guardarlos?")) e.preventDefault(); }}>‹ Explicaciones gráficas</Link>;
  if (!edita || !g) return <>{atras}<div className="empty">{!edita ? "Las explicaciones las cambia quien lleva los productos." : g === undefined ? "Cargando…" : "Esa explicación ya no existe."}</div></>;
  // Con la última versión: la imagen tarda en subir y mientras se puede seguir escribiendo.
  const pan = (k: string, x: (p: Pantalla) => Partial<Pantalla>) => setG((v) => v && { ...v, pantallas: v.pantallas.map((y) => (y.id === k ? { ...y, ...x(y) } : y)) }), poner = (pantallas: Pantalla[]) => setG({ ...g, pantallas });
  const guardar = async () => { if (!g.nombre.trim()) return aviso("Ponle nombre."); setYendo(true); try { await guardarGuia({ id: g.id, empresa_id: eid, nombre: g.nombre.trim(), pantallas: g.pantallas }); setGuardada(clave(g)); aviso("Guardada. Cambia también para quien ya tiene el enlace."); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); } setYendo(false); };
  return <>{atras}
    <div className="pr-cab ct-cab-ed"><input className="ct-nombre" value={g.nombre} onChange={(e) => setG({ ...g, nombre: e.target.value })} aria-label="Nombre de la explicación" /><button type="button" className="btn" onClick={() => abrir()} title="Puede escribir y cambiar toda la explicación y hacer los dibujos. Tú la revisas y la guardas.">✨ IA</button><button type="button" className="btn ob-ver" aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? "Seguir editando" : "Ver como cliente"}</button><button type="button" className="btn primary" disabled={yendo || !cambiada} onClick={() => void guardar()}>{yendo ? "Guardando…" : cambiada ? "Guardar" : "Guardada"}</button></div>
    <div className={"ob-editor" + (ver ? " ver" : "")}><div className="ob-col">
      {g.pantallas.map((p, i) => <section key={p.id} className="pr-caja ob-sec" onFocusCapture={() => setToca(i)} onPointerDownCapture={() => setToca(i)}><header><h2>Pantalla {i + 1}</h2><Orden i={i} n={g.pantallas.length} que="pantalla" mueve={(a) => { poner(mover(g.pantallas, i, a)); setToca(i + a); }} quita={() => { if (!p.bloques.length || window.confirm("¿Quitar esta pantalla?")) poner(g.pantallas.filter((y) => y.id !== p.id)); }} /></header>
        <div className="cl-campos"><ConVariables t="Título" filas={1} vars={VAR_PAGINA} v={p.titulo} on={(titulo) => pan(p.id, () => ({ titulo }))} /></div>
        {p.bloques.map((b, n) => <div key={b.id} className="og-bloque"><header><b>{TIPOS_BLOQUE.find((t) => t.k === b.tipo)!.i} {TIPOS_BLOQUE.find((t) => t.k === b.tipo)!.t}</b><Orden i={n} n={p.bloques.length} que="pieza" mueve={(a) => pan(p.id, (y) => ({ bloques: mover(y.bloques, n, a) }))} quita={() => pan(p.id, (y) => ({ bloques: y.bloques.filter((z) => z.id !== b.id) }))} /></header><EdBloque b={b} eid={eid} on={(x) => pan(p.id, (y) => ({ bloques: y.bloques.map((z) => (z.id === b.id ? x : z)) }))} /></div>)}
        {mas === p.id || !p.bloques.length ? <div className="ob-elige">{TIPOS_BLOQUE.map((t) => <button key={t.k} type="button" onClick={() => { pan(p.id, (y) => ({ bloques: [...y.bloques, bloqueNuevo(t.k)] })); setMas(null); }}><i aria-hidden="true">{t.i}</i><span><b>{t.t}</b><small>{t.d}</small></span></button>)}</div> : <button type="button" className="btn" onClick={() => setMas(p.id)}>＋ Pieza</button>}</section>)}
      <button type="button" className="btn ob-izq" onClick={() => { poner([...g.pantallas, pantallaNueva()]); setToca(g.pantallas.length); }}>＋ Pantalla</button></div>
      <aside className="ob-previa"><p className="pr-nota">Así lo ve el cliente</p><div className="ob-movil"><div className="cf ob"><main><GuiaVista pantallas={rellenarPantallas(g.pantallas, EJEMPLO)} ver={toca} fin={<button type="button" className="cf-boton">Entendido</button>} /></main></div></div></aside></div></>;
}
