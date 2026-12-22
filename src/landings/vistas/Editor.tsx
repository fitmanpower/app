"use client";
// Editor visual de una landing: «Añadir» y «Capas» a la izquierda, la página en el centro (ordenador o móvil)
// y lo que se puede cambiar del elemento elegido a la derecha. Se guarda solo; la gente no ve nada hasta «Publicar».
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type DragEvent, type MouseEvent } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { crearFormularioLanding, enlaceLanding, guardarAB, guardarPagina, leerDestinos, leerEventos, leerPagina, leerPaginas, publicarPagina, quedarseCon, type Destinos, type Evento, type Pagina } from "../datos";
import { PanelAB } from "./PanelAB";
import { datosLanz } from "@/marketing/embudos/lanzamientos";
import { ConVariables } from "@/marketing/vistas/embudos/Variables";
import { CATALOGO, conLanzamiento, nombreBloque, nuevaSeccion, nuevoBloque, resumenBloque, revisar, type Ajustes, type Bloque, type Landing, type TestAB } from "../modelo";
import * as op from "../ops";
import { Render, urlFuente } from "../Render";
import { PropsAparecer, PropsBloque, PropsHitos, PropsPagina, PropsSeccion, type Lanz } from "./Propiedades";
import { LineasScroll, MapaCalor, resumen, Retencion } from "./Estadisticas";
import { PLANTILLAS } from "../plantillas";

type Sel = { t: "b" | "s" | "c"; id: string } | null;
type Marca = { id: string; pos: "antes" | "despues" | "dentro" } | null;
const MAX_HISTORIA = 80;

export function Editor({ id }: { id: string }) {
  const { sesion, editor, aviso } = useMarketing();
  const [p, setP] = useState<Pagina | null>(null);
  const [l, setL] = useState<Landing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [izq, setIzq] = useState<"anadir" | "capas">("anadir");
  const [movil, setMovil] = useState(false);
  const [estado, setEstado] = useState<"guardado" | "pendiente" | "guardando" | "error">("guardado");
  const [confirmar, setConfirmar] = useState<string[] | null>(null);
  const [destinos, setDestinos] = useState<Destinos>({ formularios: [], calendarios: [] });
  const [grupos, setGrupos] = useState<string[]>([]);
  const [marca, setMarca] = useState<Marca>(null);
  const atras = useRef<Landing[]>([]), alante = useRef<Landing[]>([]);
  const [nHist, setNHist] = useState({ a: 0, b: 0 });
  const contarHist = () => setNHist({ a: atras.current.length, b: alante.current.length });
  const lRef = useRef<Landing | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const arrastre = useRef<{ nuevo?: string; mover?: string } | null>(null);
  const lienzo = useRef<HTMLDivElement>(null);
  const [verDatos, setVerDatos] = useState(false);
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [diasDatos, setDiasDatos] = useState(30);
  // Test A/B: «ver» es la versión que se edita ("a" = la página; las demás viven en ab.variantes).
  const [ab, setAb] = useState<TestAB | null>(null);
  const abRef = useRef<TestAB | null>(null);
  const [ver, setVer] = useState("a");
  const verRef = useRef("a");
  const aRef = useRef<Landing | null>(null);
  const [contA, setContA] = useState<Landing | null>(null);
  const ponerA = (c: Landing | null) => { aRef.current = c; setContA(c); };
  const [verAB, setVerAB] = useState(false);
  // Fechas y variables del lanzamiento, si la página va con un embudo (se piden otra vez al cambiar una variable).
  const [lz, setLz] = useState<{ de: string; d: Lanz } | null>(null), [vezLanz, setVezLanz] = useState(0);
  const emb = l?.ajustes.embudo, qLanz = l?.ajustes.lanz, lanz = lz && lz.de === `${emb}|${qLanz}` ? lz.d : null;
  useEffect(() => { if (!emb) return; let vivo = true; datosLanz(emb, qLanz).then((d) => { if (vivo) setLz({ de: `${emb}|${qLanz}`, d }); }, (e) => aviso((e as Error).message)); return () => { vivo = false; }; }, [emb, qLanz, vezLanz, aviso]);
  const ponerAB = (x: TestAB | null) => { abRef.current = x; setAb(x); };
  useEffect(() => {
    if (!verDatos) return;
    const d = new Date(); d.setDate(d.getDate() - diasDatos);
    leerEventos(id, d.toISOString()).then(setEventos, () => setEventos([]));
  }, [verDatos, diasDatos, id]);

  useEffect(() => {
    leerPagina(id).then((x) => {
      if (!x) { setError("Esta landing no existe o no es de tu empresa."); return; }
      setP(x); setL(x.borrador); lRef.current = x.borrador; ponerA(x.borrador); ponerAB(x.ab);
    }, (e) => setError(String(e.message ?? e)));
    leerDestinos(sesion.empresaId).then(setDestinos, () => {});
    leerPaginas(sesion.empresaId).then((ps) => setGrupos([...new Set(ps.map((x) => x.grupo).filter(Boolean))]), () => {});
  }, [id, sesion.empresaId]);

  /** Formulario de registro nuevo desde el editor: se crea publicado y pasa a la lista para elegirlo. */
  const nuevoForm = async (nombre: string) => {
    const f = await crearFormularioLanding(sesion.empresaId, nombre);
    setDestinos((d) => ({ ...d, formularios: [...d.formularios, f].sort((x, y) => x.nombre.localeCompare(y.nombre)) }));
    return f.slug;
  };

  const guardar = useCallback(async () => {
    if (!lRef.current) return;
    setEstado("guardando");
    try {
      const v = verRef.current, a0 = abRef.current;
      if (v === "a" || !a0) { ponerA(lRef.current); await guardarPagina(id, { borrador: lRef.current }); }
      else {
        const n = { ...a0, variantes: a0.variantes.map((x) => x.id === v ? { ...x, borrador: lRef.current! } : x) };
        abRef.current = n; setAb(n);
        await guardarAB(id, n);
      }
      setEstado("guardado");
    }
    catch { setEstado("error"); }
  }, [id]);
  /** Guarda ya lo pendiente (antes de cambiar de versión o publicar). */
  const vaciar = async () => { if (t.current) { clearTimeout(t.current); t.current = null; await guardar(); } };
  /** Pasa a editar otra versión del test. */
  const irA = async (v: string) => {
    await vaciar();
    if (verRef.current === "a") ponerA(lRef.current);
    const c = v === "a" ? aRef.current : abRef.current?.variantes.find((x) => x.id === v)?.borrador;
    if (!c) return;
    verRef.current = v; setVer(v); lRef.current = c; setL(c);
    atras.current = []; alante.current = []; contarHist(); setSel(null);
  };
  useEffect(() => () => { if (t.current) { clearTimeout(t.current); guardar(); } }, [guardar]);
  useEffect(() => {
    const f = (e: BeforeUnloadEvent) => { if (t.current) e.preventDefault(); };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, []);

  /** Aplica un cambio, lo apunta para deshacer y programa el guardado. */
  const cambiar = useCallback((f: (x: Landing) => Landing, juntar = false) => {
    const prev = lRef.current; if (!prev) return;
    const n = f(prev); if (n === prev) return;
    if (!juntar || !atras.current.length) { atras.current.push(prev); if (atras.current.length > MAX_HISTORIA) atras.current.shift(); }
    alante.current = [];
    lRef.current = n; setL(n); setEstado("pendiente"); contarHist();
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => { t.current = null; guardar(); }, 800);
  }, [guardar]);
  // Escribir en un campo: junta las pulsaciones seguidas en un solo «deshacer».
  const ultimoCampo = useRef<{ k: string; at: number }>({ k: "", at: 0 });
  const cambiarCampo = (k: string, f: (x: Landing) => Landing) => {
    const ahora = Date.now(), juntar = ultimoCampo.current.k === k && ahora - ultimoCampo.current.at < 1200;
    ultimoCampo.current = { k, at: ahora };
    cambiar(f, juntar);
  };
  const ponerAjustes = (c: Partial<Ajustes>) => cambiarCampo("ajustes" + Object.keys(c).join(), (x) => ({ ...x, ajustes: { ...x.ajustes, ...c } }));
  const historia = (de: React.RefObject<Landing[]>, a: React.RefObject<Landing[]>) => {
    const x = de.current.pop(); if (!x || !lRef.current) return;
    a.current.push(lRef.current); lRef.current = x; setL(x); setEstado("pendiente"); contarHist();
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => { t.current = null; guardar(); }, 800);
  };
  const deshacer = () => historia(atras, alante), rehacer = () => historia(alante, atras);

  const borrarSel = (sl: Sel) => {
    const x0 = lRef.current; if (!sl || !x0) return;
    if (sl.t === "b") cambiar((x) => op.borrarBloque(x, sl.id));
    else if (sl.t === "s") { const s = x0.secciones.find((x) => x.id === sl.id); if (s && s.columnas.some((c) => c.bloques.length) && !window.confirm(`¿Borrar la sección «${s.nombre}» con todo lo que tiene?`)) return; cambiar((x) => op.borrarSeccion(x, sl.id)); }
    setSel(null);
  };

  // Teclado: Ctrl+Z / Ctrl+Y, Supr para borrar lo elegido (fuera de los campos de texto), Esc para soltar.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const enCampo = (e.target as HTMLElement).closest("input,textarea,select,[contenteditable]");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !enCampo) { e.preventDefault(); if (e.shiftKey) rehacer(); else deshacer(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !enCampo) { e.preventDefault(); rehacer(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && !enCampo && sel) { e.preventDefault(); borrarSel(sel); }
      else if (e.key === "Escape") setSel(null);
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  });

  if (error) return <div className="lpe-error-pag"><p>{error}</p><Link className="btn" href="/landings">← Volver a Landings</Link></div>;
  if (!p || !l) return <div className="center">Cargando…</div>;

  const bSel = sel?.t === "b" ? op.bloqueDe(l, sel.id) : null;
  const sSel = sel?.t === "s" ? l.secciones.find((s) => s.id === sel.id) ?? null : sel?.t === "b" ? op.seccionDeBloque(l, sel.id) : null;

  // ── Añadir ───────────────────────────────────────────────────────────────────────────────────────────────────
  const anadir = (k: string) => {
    const it = CATALOGO.flatMap((g) => g.items).find((x) => x.k === k); if (!it) return;
    const b = nuevoBloque(it.tipo, it.variante);
    cambiar((x) => op.anadirBloque(x, b, sel));
    setSel({ t: "b", id: b.id });
    setTimeout(() => document.querySelector(`[data-lp-b="${b.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };
  const anadirSec = (cols: number) => {
    const s = nuevaSeccion(`Sección ${l.secciones.length + 1}`, cols);
    cambiar((x) => op.anadirSeccion(x, s, sSel?.id));
    setSel({ t: "s", id: s.id });
    setTimeout(() => document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };
  const usarPlantilla = (k: string) => {
    const pl = PLANTILLAS.find((x) => x.k === k); if (!pl) return;
    if (l.secciones.length && !window.confirm(`¿Cambiar toda la página por la plantilla «${pl.t}»?\n\nPuedes volver atrás con Deshacer.`)) return;
    cambiar(() => pl.crear()); setSel(null);
  };

  // ── Acciones sobre lo elegido ──────────────────────────────────────────────────────────────────────────────────
  const borrar = () => borrarSel(sel);
  const duplicar = () => {
    if (sel?.t === "b") { const r = op.duplicarBloque(l, sel.id); cambiar(() => r.l); setSel({ t: "b", id: r.id }); }
    else if (sel?.t === "s") { const r = op.duplicarSeccion(l, sel.id); cambiar(() => r.l); setSel({ t: "s", id: r.id }); }
  };
  const mover = (paso: -1 | 1) => {
    if (sel?.t === "b") cambiar((x) => op.moverBloque(x, sel.id, paso));
    else if (sel?.t === "s") cambiar((x) => op.moverSeccion(x, sel.id, paso));
  };

  // ── Lienzo: elegir y arrastrar ───────────────────────────────────────────────────────────────────────────────────
  const clicLienzo = (e: MouseEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest("a,summary")) e.preventDefault();
    const b = el.closest<HTMLElement>("[data-lp-b]"), c = el.closest<HTMLElement>("[data-lp-c]"), s = el.closest<HTMLElement>("[data-lp-s]");
    if (b) setSel({ t: "b", id: b.dataset.lpB! });
    else if (c && !c.querySelector("[data-lp-b]")) setSel({ t: "c", id: c.dataset.lpC! });
    else if (s) setSel({ t: "s", id: s.dataset.lpS! });
    else setSel(null);
  };
  const destinoDe = (e: DragEvent): Marca => {
    const el = e.target as HTMLElement;
    const b = el.closest<HTMLElement>("[data-lp-b]");
    if (b) { const r = b.getBoundingClientRect(); return { id: b.dataset.lpB!, pos: e.clientY < r.top + r.height / 2 ? "antes" : "despues" }; }
    const c = el.closest<HTMLElement>("[data-lp-c]");
    if (c) return { id: c.dataset.lpC!, pos: "dentro" };
    const s = el.closest<HTMLElement>("[data-lp-s]");
    if (s) { const c0 = s.querySelector<HTMLElement>("[data-lp-c]"); if (c0) return { id: c0.dataset.lpC!, pos: "dentro" }; }
    return null;
  };
  const soltar = (e: DragEvent) => {
    e.preventDefault();
    const m = destinoDe(e), a = arrastre.current;
    setMarca(null); arrastre.current = null;
    if (!a) return;
    let b: Bloque | null = null;
    if (a.nuevo) { const it = CATALOGO.flatMap((g) => g.items).find((x) => x.k === a.nuevo); if (it) b = nuevoBloque(it.tipo, it.variante); }
    else if (a.mover) b = op.bloqueDe(l, a.mover);
    if (!b) return;
    const bloque = b;
    if (!m) {
      if (a.nuevo) { cambiar((x) => op.anadirBloque(x, bloque, null)); setSel({ t: "b", id: bloque.id }); }
      return;
    }
    if (m.id === bloque.id) return;
    cambiar((x) => {
      if (m.pos === "dentro") return op.ponerBloque(x, bloque, m.id);
      const d = op.donde(x, m.id); if (!d) return x;
      return op.ponerBloque(x, bloque, x.secciones[d.s].columnas[d.c].id, d.b + (m.pos === "despues" ? 1 : 0));
    });
    setSel({ t: "b", id: bloque.id });
  };

  // ── Publicar ─────────────────────────────────────────────────────────────────────────────────────────────────────
  const publicar = async () => {
    await vaciar();
    const a0 = verRef.current === "a" ? lRef.current! : aRef.current!;
    try {
      await publicarPagina(id, a0, abRef.current);
      if (abRef.current) ponerAB({ ...abRef.current, variantes: abRef.current.variantes.map((x) => ({ ...x, publicado: x.borrador })) });
      setP({ ...p, publicado: a0, publicado_at: new Date().toISOString(), activo: true });
      setConfirmar(null); aviso("¡Publicada! Ya se ve en " + enlaceLanding(p.slug));
    } catch (e) { aviso("No se pudo publicar: " + (e as Error).message); }
  };
  const contenidoA = ver === "a" ? l : contA ?? l;
  const cambiosSinPublicar = !p.publicado || JSON.stringify(p.publicado) !== JSON.stringify(contenidoA)
    || !!ab?.variantes.some((x) => JSON.stringify(x.publicado ?? null) !== JSON.stringify(ver === x.id ? l : x.borrador));

  // ── Test A/B ─────────────────────────────────────────────────────────────────────────────────────────────────────
  const repartoIgual = (ids: string[]) => {
    const base = Math.floor(10 / ids.length) * 10; let extra = 100 - base * ids.length;
    return Object.fromEntries(ids.map((x) => { const n = base + (extra > 0 ? 10 : 0); extra -= 10; return [x, n]; }));
  };
  const guardarTest = async (n: TestAB | null, fuera: boolean) => {
    const antes = abRef.current; ponerAB(n);
    try { await guardarAB(id, n, fuera); } catch (e) { ponerAB(antes); aviso("No se pudo guardar el test: " + (e as Error).message); throw e; }
  };
  const crearVersion = async () => {
    await vaciar();
    const a0 = abRef.current, usados = new Set(a0?.variantes.map((x) => x.id) ?? []);
    const nid = ["b", "c", "d"].find((x) => !usados.has(x)); if (!nid) return;
    const copia = structuredClone(verRef.current === "a" ? lRef.current! : aRef.current!);
    const variantes = [...(a0?.variantes ?? []), { id: nid, nombre: `Versión ${nid.toUpperCase()}`, borrador: copia, publicado: null }];
    try { await guardarTest({ activo: a0?.activo ?? false, desde: a0?.desde, pesos: repartoIgual(["a", ...variantes.map((x) => x.id)]), variantes }, false); }
    catch { return; }
    await irA(nid); setVerAB(true);
    aviso(`Versión ${nid.toUpperCase()} creada como copia: cambia lo que quieras probar.`);
  };
  const ponerPesos = (pesos: Record<string, number>) => { const a0 = abRef.current; if (a0) guardarTest({ ...a0, pesos }, a0.activo).catch(() => {}); };
  const ponerActivo = (activo: boolean) => {
    const a0 = abRef.current; if (!a0) return;
    guardarTest({ ...a0, activo, desde: activo && !a0.desde ? new Date().toISOString() : a0.desde }, true)
      .then(() => aviso(activo ? "Test en marcha: las visitas se reparten entre las versiones (en menos de 1 minuto)." : "Test en pausa: todos ven la versión A."), () => {});
  };
  const borrarVersion = async (v: string) => {
    const a0 = abRef.current; if (!a0 || v === "a") return;
    if (!window.confirm(`¿Borrar «${a0.variantes.find((x) => x.id === v)?.nombre}»? Sus resultados dejan de verse.`)) return;
    await irA("a");
    const variantes = a0.variantes.filter((x) => x.id !== v);
    guardarTest(variantes.length ? { ...a0, variantes, pesos: repartoIgual(["a", ...variantes.map((x) => x.id)]) } : null, true).catch(() => {});
  };
  const quedarse = async (v: string) => {
    const a0 = abRef.current; if (!a0) return;
    const nom = v === "a" ? "la versión A" : `«${a0.variantes.find((x) => x.id === v)?.nombre}»`;
    if (!window.confirm(`¿Terminar el test y quedarte con ${nom}?\n\nPasa a ser la página para todos (se publica tal como está ahora) y las demás versiones se borran.`)) return;
    await vaciar();
    const c = v === "a" ? (verRef.current === "a" ? lRef.current! : aRef.current!) : (verRef.current === v ? lRef.current! : a0.variantes.find((x) => x.id === v)!.borrador);
    try {
      await quedarseCon(id, c);
      ponerAB(null); ponerA(c); verRef.current = "a"; setVer("a"); lRef.current = c; setL(c);
      atras.current = []; alante.current = []; contarHist(); setSel(null);
      setP({ ...p, borrador: c, publicado: c, publicado_at: new Date().toISOString(), ab: null });
      aviso(`Listo: ${nom} es ahora la página.`);
    } catch (e) { aviso("No se pudo: " + (e as Error).message); }
  };
  const evs = (eventos ?? []).filter((e) => !ab || (e.variante || "a") === ver);
  const nombreVer = (v: string) => v === "a" ? "A" : v.toUpperCase();

  const guardarDatos = async (cambios: Partial<Pick<Pagina, "nombre" | "grupo" | "slug">>) => {
    setP({ ...p, ...cambios });
    try { await guardarPagina(id, cambios); if (cambios.slug) aviso("Dirección cambiada: " + enlaceLanding(cambios.slug)); }
    catch (e) { aviso((e as Error).message); if (cambios.slug) setP(p); }
  };

  // Resaltado de lo elegido y de dónde caerá lo que se arrastra.
  const css = [
    sel?.t === "b" ? `.lpe-lienzo [data-lp-b="${sel.id}"]{outline:2px solid #2563eb;outline-offset:2px;border-radius:4px}.lpe-lienzo [data-lp-b="${sel.id}"]::after{content:"${bSel ? nombreBloque(bSel) : ""}"}` : "",
    sel?.t === "s" ? `.lpe-lienzo [data-lp-s="${sel.id}"]{outline:2px solid #7c3aed;outline-offset:-2px}` : "",
    sel?.t === "c" ? `.lpe-lienzo [data-lp-c="${sel.id}"]{outline:2px dashed #2563eb}` : "",
    marca?.pos === "antes" ? `.lpe-lienzo [data-lp-b="${marca.id}"]{box-shadow:0 -3px 0 #2563eb}` : "",
    marca?.pos === "despues" ? `.lpe-lienzo [data-lp-b="${marca.id}"]{box-shadow:0 3px 0 #2563eb}` : "",
    marca?.pos === "dentro" ? `.lpe-lienzo [data-lp-c="${marca.id}"]{background:rgb(37 99 235/.08);outline:2px dashed #2563eb}` : "",
  ].join("");

  const etiquetaSel = sel?.t === "b" && bSel ? nombreBloque(bSel) : sel?.t === "s" && sSel ? `Sección · ${sSel.nombre}` : sel?.t === "c" ? "Columna" : "Página";

  return (
    <div className="lpe">
      <link rel="stylesheet" href={urlFuente(l.ajustes.fuente)} />
      <style>{css}</style>
      <header className="lpe-cab">
        <Link href="/landings" className="btn mini ghost">← Landings</Link>
        <input className="frm-nombre" value={p.nombre} onChange={(e) => setP({ ...p, nombre: e.target.value })} onBlur={(e) => guardarDatos({ nombre: e.target.value.trim() || "Landing" })} aria-label="Nombre" disabled={!editor} />
        <span className={"frm-guardado" + (estado === "error" ? " error" : "")}>{{ guardado: "Guardado", pendiente: "Sin guardar…", guardando: "Guardando…", error: "No se pudo guardar" }[estado]}</span>
        <span className="sp" />
        <button type="button" className="frm-x" title="Deshacer (Ctrl+Z)" disabled={!nHist.a} onClick={deshacer}>↶</button>
        <button type="button" className="frm-x" title="Rehacer (Ctrl+Y)" disabled={!nHist.b} onClick={rehacer}>↷</button>
        <span className="lpe-seg">
          <button type="button" aria-pressed={!movil} onClick={() => setMovil(false)} title="Ordenador">🖥️</button>
          <button type="button" aria-pressed={movil} onClick={() => setMovil(true)} title="Móvil">📱</button>
        </span>
        {ab && ab.variantes.length > 0 && <span className="lpe-seg" title="Versión del test A/B que estás editando">
          {["a", ...ab.variantes.map((x) => x.id)].map((v) => <button key={v} type="button" aria-pressed={ver === v} onClick={() => irA(v)}>{nombreVer(v)}</button>)}
        </span>}
        <button type="button" className={"btn mini" + (verAB ? " on" : "")} onClick={() => { setVerAB(!verAB); setSel(null); }} title="Probar dos versiones de la página y ver cuál consigue más">🧪 A/B{ab?.activo ? " ●" : ""}</button>
        <button type="button" className={"btn mini" + (verDatos ? " on" : "")} onClick={() => setVerDatos(!verDatos)} title="Mapa de calor, hasta dónde bajan y cuánto ven del vídeo">📊 Datos</button>
        <a className="btn mini" href={`/p/${p.slug}?prueba=1${ver !== "a" ? "&v=" + ver : ""}`} target="_blank" rel="noopener">👁 Vista previa</a>
        {p.publicado && p.activo && <a className="btn mini ghost" href={`/p/${p.slug}`} target="_blank" rel="noopener" title={enlaceLanding(p.slug)}>↗ Publicada</a>}
        {editor && (confirmar ? <span className="frm-confirmar">
          <button type="button" className="btn mini primary" onClick={publicar}>Sí, publicar</button>
          <button type="button" className="btn mini ghost" onClick={() => setConfirmar(null)}>Cancelar</button>
        </span> : <button type="button" className="btn mini primary" disabled={!cambiosSinPublicar && p.activo} onClick={() => setConfirmar(revisar(l, lanz?.vars))}>{p.publicado ? (cambiosSinPublicar ? "Publicar cambios" : "Publicada ✓") : "Publicar"}</button>)}
      </header>
      {confirmar && confirmar.length > 0 && <ul className="frm-avisos">{confirmar.map((a, i) => <li key={i}>{a}</li>)}</ul>}

      <aside className="lpe-izq">
        <div className="lpe-tabs">
          <button type="button" aria-pressed={izq === "anadir"} onClick={() => setIzq("anadir")}>+ Añadir</button>
          <button type="button" aria-pressed={izq === "capas"} onClick={() => setIzq("capas")}>☰ Capas</button>
        </div>
        {izq === "anadir" ? <div className="lpe-anadir">
          <p className="frm-mut">Arrastra un bloque a la página o púlsalo para ponerlo debajo de lo elegido.</p>
          <h4>Secciones</h4>
          <div className="lpe-grid">
            {[1, 2, 3, 4].map((n) => <button key={n} type="button" className="lpe-pieza" onClick={() => anadirSec(n)} disabled={!editor}>
              <span className="lpe-cols">{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>{n === 1 ? "1 columna" : `${n} columnas`}
            </button>)}
          </div>
          {CATALOGO.map((g) => <div key={g.grupo}>
            <h4>{g.grupo}</h4>
            <div className="lpe-grid">
              {g.items.map((it) => <button key={it.k} type="button" className="lpe-pieza" draggable={editor} disabled={!editor}
                onDragStart={(e) => { arrastre.current = { nuevo: it.k }; e.dataTransfer.effectAllowed = "copy"; e.dataTransfer.setData("text/plain", it.k); }}
                onDragEnd={() => { arrastre.current = null; setMarca(null); }}
                onClick={() => anadir(it.k)}>
                <span className="lpe-ico">{it.ico}</span>{it.t}
              </button>)}
            </div>
          </div>)}
          <h4>Plantillas</h4>
          <div className="lpe-plantillas">
            {PLANTILLAS.filter((x) => x.k !== "blanco").map((pl) => <button key={pl.k} type="button" className="lpe-plantilla" onClick={() => usarPlantilla(pl.k)} disabled={!editor}>
              <b>{pl.ico} {pl.t}</b><span>{pl.d}</span>
            </button>)}
          </div>
        </div> : <div className="lpe-capas">
          {!l.secciones.length && <p className="frm-mut">Aún no hay nada en la página.</p>}
          {l.secciones.map((s) => <div key={s.id} className="lpe-capa-s">
            <button type="button" aria-current={sel?.t === "s" && sel.id === s.id} onClick={() => { setSel({ t: "s", id: s.id }); document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
              <b>▤ {s.nombre}</b>{s.columnas.length > 1 && <small>{s.columnas.length} col.</small>}
            </button>
            {s.columnas.map((c, ci) => <div key={c.id} className="lpe-capa-c">
              {s.columnas.length > 1 && <small className="lpe-capa-col">Columna {ci + 1}</small>}
              {c.bloques.map((b) => <button key={b.id} type="button" aria-current={sel?.t === "b" && sel.id === b.id} draggable={editor}
                onDragStart={(e) => { arrastre.current = { mover: b.id }; e.dataTransfer.setData("text/plain", b.id); }}
                onClick={() => { setSel({ t: "b", id: b.id }); document.querySelector(`[data-lp-b="${b.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>
                <span>{nombreBloque(b)}</span><small>{resumenBloque(b)}</small>
              </button>)}
            </div>)}
          </div>)}
        </div>}
      </aside>

      <div className="lpe-centro" onClick={(e) => { if (e.target === e.currentTarget) setSel(null); }}>
        <div ref={lienzo} className={"lpe-lienzo" + (movil ? " movil" : "")}
          onClick={clicLienzo}
          onDragStart={(e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-lp-b]"); if (b && editor) { arrastre.current = { mover: b.dataset.lpB! }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.dataset.lpB!); } else e.preventDefault(); }}
          onDragOver={(e) => { if (!arrastre.current) return; e.preventDefault(); const m = destinoDe(e); if (m?.id !== marca?.id || m?.pos !== marca?.pos) setMarca(m); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setMarca(null); }}
          onDrop={soltar}>
          <Render landing={lanz ? conLanzamiento(l, lanz) : l} editor />
          {verDatos && eventos && <>
            <MapaCalor lienzo={lienzo} eventos={evs.filter((e) => e.tipo === "clic" && e.movil === movil)} version={l} />
            <LineasScroll eventos={evs.filter((e) => e.movil === movil)} />
          </>}
        </div>
      </div>

      <aside className="lpe-der">
        <div className="lpe-der-cab">
          <b>{etiquetaSel}</b>
          <span className="sp" />
          {(sel?.t === "b" || sel?.t === "s") && editor && <>
            <button type="button" className="frm-x" title="Subir" onClick={() => mover(-1)}>↑</button>
            <button type="button" className="frm-x" title="Bajar" onClick={() => mover(1)}>↓</button>
            <button type="button" className="frm-x" title="Duplicar" onClick={duplicar}>⧉</button>
            <button type="button" className="frm-x" title="Borrar (Supr)" onClick={borrar}>🗑</button>
          </>}
          {sel && <button type="button" className="frm-x" title="Ver ajustes de la página" onClick={() => setSel(null)}>✕</button>}
        </div>
        <div className="lpe-der-cuerpo" key={sel ? sel.id : "pagina"}>
          <fieldset disabled={!editor}><ConVariables embudo={l.ajustes.embudo} modo={l.ajustes.lanz} alElegir={(embudo) => ponerAjustes({ embudo })} alCambiar={() => setVezLanz((n) => n + 1)}>
            {sel?.t === "b" && bSel ? <>
              <PropsBloque b={bSel} l={l} eid={sesion.empresaId} destinos={destinos} secciones={l.secciones} nuevoForm={nuevoForm} lanz={lanz} ponerAjustes={ponerAjustes}
                on={(c) => cambiarCampo(bSel.id + Object.keys(c).join(), (x) => op.cambiarBloque(x, bSel.id, c))} />
              {bSel.tipo === "video" ? <PropsHitos b={bSel} on={(hitos) => cambiar((x) => op.cambiarBloque(x, bSel.id, { hitos }))} />
                : <PropsAparecer b={bSel} l={l} on={(estilo) => cambiar((x) => op.cambiarBloque(x, bSel.id, { estilo }))} />}
              {bSel.tipo === "video" && verDatos && eventos && <div className="lpe-datos"><b>Cuánto lo ven ({diasDatos} días)</b><Retencion eventos={evs} bloque={bSel.id} /></div>}
              {sSel && <button type="button" className="btn mini ghost lpe-ir-sec" onClick={() => setSel({ t: "s", id: sSel.id })}>Ajustes de la sección «{sSel.nombre}» →</button>}
            </> : sel?.t === "s" && sSel ? <PropsSeccion s={sSel} eid={sesion.empresaId} nCols={sSel.columnas.length}
                on={(c) => cambiarCampo(sSel.id + Object.keys(c).join(), (x) => op.cambiarSeccion(x, sSel.id, c))}
                onCols={(n) => cambiar((x) => op.columnas(x, sSel.id, n))} />
            : sel?.t === "c" ? <p className="frm-mut">Columna vacía: pulsa un bloque de «+ Añadir» para ponerlo aquí, o arrástralo.</p>
            : <>{verAB && <PanelAB pid={id} ab={ab} ver={ver} editor={editor} publicadas={!cambiosSinPublicar && p.activo}
                onVer={irA} onPesos={ponerPesos} onActivo={ponerActivo} onQuedarse={quedarse} onBorrar={borrarVersion} onCrear={crearVersion} />}
              {verDatos && <div className="lpe-datos">
                <div className="lpe-fila"><b>Datos de la página</b><span className="sp" style={{ flex: 1 }} />
                  <select value={diasDatos} onChange={(e) => setDiasDatos(Number(e.target.value))} style={{ width: "auto" }}><option value={7}>7 días</option><option value={30}>30 días</option><option value={90}>90 días</option></select></div>
                {!eventos ? <p className="frm-mut">Cargando…</p> : (() => { const r = resumen(evs.filter((e) => e.movil === movil)); return <>
                  <div className="lpe-datos-n">
                    <span><b>{r.visitas}</b>visitas medidas</span><span><b>{r.clics}</b>clics</span>
                    <span><b>{r.medio} %</b>de la página de media</span><span><b>{r.final} %</b>llega al final</span>
                  </div>
                  <small className="frm-mut">{ab ? `Versión ${nombreVer(ver)} · ` : ""}En {movil ? "📱 móvil" : "🖥️ ordenador"} (cambia arriba para ver el otro). Los colores sobre la página son los clics: azul pocos, rojo muchos. Elige un vídeo para ver cuánto lo ven.</small>
                </>; })()}
              </div>}
              <PropsPagina a={l.ajustes} eid={sesion.empresaId} destinos={destinos} grupos={grupos} nuevoForm={nuevoForm}
                nombre={p.nombre} slug={p.slug} grupo={p.grupo}
                onNombre={(nombre) => guardarDatos({ nombre })} onGrupo={(grupo) => { setP({ ...p, grupo }); guardarDatos({ grupo }); }} onSlug={(slug) => guardarDatos({ slug })}
                on={ponerAjustes} /></>}
          </ConVariables></fieldset>
        </div>
      </aside>
    </div>
  );
}
