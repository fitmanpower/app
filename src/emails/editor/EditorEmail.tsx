"use client";
// Editor de un email: 1) diseño, escribiendo sobre el propio email, 2) a quién, 3) revisar, probar y enviar. En una secuencia no hay paso 2.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { subirImagen } from "@/landings/datos";
import { lanzActual } from "@/marketing/embudos/lanzamientos";
import { ConVariables } from "@/marketing/vistas/embudos/Variables";
import { borrarCampana, contar, diasPara, fecha, guardarCampana, llamar, madridAIso, nf, programar, type Ajustes, type Campana, type Lista, type Resumen } from "../datos";
import { unirEmbudo, type Secuencia, type Segmento } from "../datosSecuencias";
import { estiloDe, revisar, type Bloque, type Estilo, type Evento } from "../email";
import { bloquesDe, bloqueEstilo, nuevoId, PLANTILLAS, vacioDe } from "../plantillas";
import { Formato } from "./Formato";
import { Icono } from "./Icono";
import { Lienzo } from "./Lienzo";
import { Diseno, Opciones, Panel } from "./Panel";
import { Buzon, Galeria, marcaDe, Vista } from "./Vista";
import "./editor.css";

type Paso = "diseno" | "quien" | "envio";
type Contenido = Pick<Campana, "nombre" | "asunto" | "previo" | "bloques" | "listas" | "segmento" | "segmento_id">;
const nuevo = (t: string): Bloque => {
  const id = nuevoId();
  switch (t) {
    case "boton": return { id, t, texto: "", url: "", alin: "centro" };
    case "imagen": return { id, t, url: "", alt: "" };
    case "video": return { id, t, url: "", portada: "", texto: "" };
    case "lado": return { id, t, url: "", alt: "", texto: "" };
    case "testimonio": return { id, t, texto: "", autor: "" };
    case "redes": return { id, t, redes: [{ n: "Instagram", url: "" }, { n: "YouTube", url: "" }] };
    case "linea": case "espacio": return { id, t };
    case "titulo": case "destacado": return { id, t, texto: "" };
    default: return { id, t: "texto", texto: "" };
  }
};
/** La próxima fecha de la secuencia, o una de ejemplo para la vista previa. */
const eventoDe = (sec: Secuencia | null, ahora: number): Evento | null => (sec ? sec.eventos.find((e) => Date.parse(e.at) > ahora) ?? { at: "2027-01-19T18:00:00Z", enlace: "https://ejemplo.com/directo" } : null);

export function EditorEmail({ c: ini, aj, listas, segs, sec, vars, ponerVars, res, releer, resultados }: { c: Campana; aj: Ajustes | null; listas: Lista[]; segs: Segmento[]; sec: Secuencia | null; vars?: Record<string, string>; ponerVars: (v: Record<string, string>) => void; res: Resumen | null; releer: () => Promise<void>; /** Cifras de un email de secuencia que ya se ha enviado. */ resultados?: React.ReactNode }) {
  const { sesion, aviso } = useMarketing();
  const router = useRouter();
  const [c, setC] = useState<Contenido>(() => ({ nombre: ini.nombre, asunto: ini.asunto, previo: ini.previo, bloques: ini.bloques, listas: ini.listas, segmento: ini.segmento, segmento_id: ini.segmento_id }));
  const [paso, setPaso] = useState<Paso>("diseno"), [vista, setVista] = useState<"editar" | "movil" | "pc">("editar");
  const [sel, setSel] = useState<string | null>(null), [tab, setTab] = useState<"bloques" | "diseno">("bloques"), [hoja, setHoja] = useState(false), [ficha, setFicha] = useState<HTMLElement | null>(null);
  const [embudo, setEmbudo] = useState(sec ? sec.embudo_id : ini.embudo_id ?? null);
  const [base] = useState<Evento | null>(() => eventoDe(sec, Date.now()));
  const evento = useMemo<Evento | null>(() => (vars ? { ...(base ?? { at: "" }), vars } : base), [base, vars]);
  const elegirEmbudo = async (id: string) => {
    if (sec && !window.confirm("Las fechas y las variables de toda la secuencia saldrán de los lanzamientos de ese embudo, en lugar de las que tenga escritas. ¿Seguimos?")) return;
    try { if (sec) await unirEmbudo(sec.id, id); else await guardarCampana(ini.id, { embudo_id: id }); ponerVars((await lanzActual(id))?.vars ?? {}); setEmbudo(id); } catch (e) { aviso((e as Error).message); }
  };
  const [guardado, setGuardado] = useState<"si" | "no" | "error">("si");
  const [n, setN] = useState<number | null>(null);
  const [cuando, setCuando] = useState(""), [despues, setDespues] = useState(false), [prueba, setPrueba] = useState(""), [ocupado, setOcupado] = useState(false);

  // Deshacer: se guardan los bloques de antes de cada cambio; escribir seguido en el mismo sitio cuenta como uno solo.
  const atras = useRef<Bloque[][]>([]), alante = useRef<Bloque[][]>([]), junto = useRef({ k: "", t: 0 }), [hist, setHist] = useState({ a: 0, d: 0 });
  const cambiar = (x: Partial<Contenido>) => { setC((y) => ({ ...y, ...x })); setGuardado("no"); };
  const poner = (f: (bs: Bloque[]) => Bloque[], junta = "") => {
    const antes = ultimo.current.bloques, ahora = Date.now(), sigue = junta && junto.current.k === junta && ahora - junto.current.t < 1200;
    const bs = f(antes); if (bs === antes) return;
    if (!sigue) atras.current = [...atras.current.slice(-79), antes];
    junto.current = { k: junta, t: ahora }; alante.current = []; setHist({ a: atras.current.length, d: 0 });
    ultimo.current = { ...ultimo.current, bloques: bs }; cambiar({ bloques: bs });
  };
  const historia = (de: typeof atras, a: typeof atras) => {
    const x = de.current.at(-1); if (!x) return;
    de.current = de.current.slice(0, -1); a.current = [...a.current, ultimo.current.bloques]; junto.current = { k: "", t: 0 };
    ultimo.current = { ...ultimo.current, bloques: x }; cambiar({ bloques: x }); setHist({ a: atras.current.length, d: alante.current.length }); setFicha(null);
  };

  // Se guarda solo al parar de escribir. «ultimo» evita dar por guardado algo que cambió mientras tanto.
  const ultimo = useRef(c), sucio = useRef(false);
  useEffect(() => { ultimo.current = c; sucio.current = guardado !== "si"; }, [c, guardado]);
  const guardar = useCallback(async () => {
    const x = ultimo.current;
    try { await guardarCampana(ini.id, x); if (ultimo.current === x) { sucio.current = false; setGuardado("si"); } } catch (e) { setGuardado("error"); throw e; }
  }, [ini.id]);
  useEffect(() => { if (guardado !== "no") return; const t = setTimeout(() => guardar().catch((e) => aviso("No se pudo guardar: " + (e as Error).message)), 900); return () => clearTimeout(t); }, [c, guardado, guardar, aviso]);
  useEffect(() => {
    const f = (e: BeforeUnloadEvent) => { if (guardado !== "si") e.preventDefault(); };
    window.addEventListener("beforeunload", f); return () => window.removeEventListener("beforeunload", f);
  }, [guardado]);
  useEffect(() => () => { if (sucio.current) void guardar().catch(() => undefined); }, [guardar]);   // al salir por un enlace
  const claveListas = c.listas.join();
  useEffect(() => { if (sec) return; let vivo = true; contar(sesion.empresaId, claveListas ? claveListas.split(",") : [], c.segmento, c.segmento_id).then((x) => { if (vivo) setN(x); }, () => { if (vivo) setN(null); }); return () => { vivo = false; }; }, [sesion.empresaId, claveListas, c.segmento, c.segmento_id, sec]);

  const estilo = estiloDe(c.bloques), visibles = c.bloques.filter((b) => b.t !== "estilo"), bSel = visibles.find((b) => b.id === sel) ?? null, marca = marcaDe(aj);
  const uno = (id: string, x: object, junta?: string) => poner((bs) => bs.map((b) => (b.id === id ? { ...b, ...x } as Bloque : b)), junta);
  const ponerEstilo = (x: Estilo, junta?: string) => poner((bs) => (bs.some((b) => b.t === "estilo") ? bs.map((b) => (b.t === "estilo" ? { ...b, ...x } : b)) : [bloqueEstilo(x), ...bs]), junta && "estilo" + junta);
  /** El bloque de diseño va siempre el primero; en[i] cuenta solo los que se ven. */
  const conVisibles = (f: (vs: Bloque[]) => Bloque[]) => poner((bs) => [...bs.filter((b) => b.t === "estilo"), ...f(bs.filter((b) => b.t !== "estilo"))]);
  const enfocar = (id: string) => setTimeout(() => { const el = document.querySelector<HTMLElement>(`[data-b="${id}"]`); el?.scrollIntoView({ block: "nearest" }); el?.querySelector<HTMLElement>(".ee-edit")?.focus(); }, 30);
  const soltar = (que: string, en: number) => {
    if (que.startsWith("#")) { const id = que.slice(1); conVisibles((vs) => { const i = vs.findIndex((b) => b.id === id); if (i < 0) return vs; const r = vs.filter((b) => b.id !== id); r.splice(en > i ? en - 1 : en, 0, vs[i]); return r; }); return; }
    const b = nuevo(que); conVisibles((vs) => [...vs.slice(0, en), b, ...vs.slice(en)]); setSel(b.id); setHoja("url" in b || "redes" in b); enfocar(b.id);
  };
  const mover = (id: string, d: number) => conVisibles((vs) => { const i = vs.findIndex((b) => b.id === id), r = [...vs]; if (!r[i + d]) return vs; [r[i], r[i + d]] = [r[i + d], r[i]]; return r; });
  const subir = async (f: File): Promise<string | null> => {
    if (!/^image\/(png|jpe?g|gif)$/.test(f.type)) { aviso("Usa una imagen JPG, PNG o GIF: los demás formatos no se ven en todos los buzones."); return null; }
    if (f.size > 2 * 1024 * 1024) { aviso("Usa una imagen de menos de 2 MB para que el email cargue rápido."); return null; }
    try { return await subirImagen(sesion.empresaId, f); } catch (e) { aviso((e as Error).message); return null; }
  };
  const subirA = async (id: string, campo: string, f: File) => { const u = await subir(f); if (u) uno(id, { [campo]: u }); };

  const fallos = revisar(c, !!sec, vars), mal = fallos.filter((f) => f.nivel === "mal");
  const dias = n && res && aj ? diasPara(n + res.pendientes, res.hueco, res.cupo, aj.objetivo, aj.calentar) : 1;
  const probar = async () => {
    setOcupado(true);
    try { await guardar(); await llamar("prueba", sesion.empresaId, { campana: ini.id, email: prueba }); aviso(`Prueba enviada a ${prueba}`); } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };
  const enviar = async () => {
    const f = despues && cuando ? new Date(madridAIso(cuando)) : null;
    if (!window.confirm(`${f ? `Se enviará el ${fecha(f.toISOString())}` : "Se empezará a enviar ahora"} a ${nf(n ?? 0)} personas.${dias > 1 ? `\n\nCon el máximo diario actual tardará unos ${dias} días.` : ""}\n\nLo enviado no se puede recuperar. ¿Seguimos?`)) return;
    setOcupado(true);
    try { await guardar(); await programar(ini.id, f?.toISOString()); await releer(); aviso(f ? "Newsletter programada" : "Newsletter en marcha"); } catch (e) { aviso((e as Error).message); setOcupado(false); }
  };
  const salir = async () => { try { if (guardado !== "si") await guardar(); router.push(sec ? `/emails/secuencias/${sec.id}` : "/emails"); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); } };
  const borrar = async () => { if (!window.confirm("¿Borrar este borrador?")) return; try { await borrarCampana(ini.id); sucio.current = false; router.push("/emails"); } catch (e) { aviso((e as Error).message); } };

  const PASOS: { k: Paso; t: string; ok: boolean }[] = [{ k: "diseno", t: "Diseño", ok: !mal.length }, ...(sec ? [] : [{ k: "quien" as Paso, t: "A quién", ok: !!n }]), { k: "envio", t: sec ? "Revisar" : "Enviar", ok: false }];
  const i = PASOS.findIndex((x) => x.k === paso), ir = (p: Paso) => { setPaso(p); setFicha(null); setHoja(false); };
  const tecla = (e: React.KeyboardEvent) => {
    if (paso !== "diseno" || !(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase(), t = e.target as HTMLElement;
    if ((k !== "z" && k !== "y") || (/^(INPUT|TEXTAREA)$/.test(t.tagName) && !t.closest(".ee-panel"))) return;
    e.preventDefault(); if (k === "y" || e.shiftKey) historia(alante, atras); else historia(atras, alante);
  };
  const diseno = <Diseno e={estilo} poner={ponerEstilo} subir={subir} />;

  return <div className={"ee" + (hoja ? " con-hoja" : "")} onKeyDown={tecla}>
    <header className="ee-cab">
      <button type="button" className="ee-ico" aria-label={sec ? `Volver a ${sec.nombre}` : "Volver a Newsletters"} title={sec ? `Volver a ${sec.nombre}` : "Volver a Newsletters"} onClick={salir}><Icono n="volver" /></button>
      <div className="ee-titulo"><input type="text" aria-label="Nombre del email" title="Este nombre solo lo ves tú" value={c.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
        <small role="status">{guardado === "si" ? "Guardado" : guardado === "no" ? "Guardando…" : <button type="button" className="em-enlace" onClick={() => guardar().catch((e) => aviso((e as Error).message))}>Sin guardar. Reintentar</button>}</small></div>
      <nav className="ee-pasos" aria-label="Pasos">{PASOS.map((x, j) => <button key={x.k} type="button" aria-current={paso === x.k ? "step" : undefined} onClick={() => ir(x.k)}><i>{x.ok && paso !== x.k ? <Icono n="ok" s={13} /> : j + 1}</i>{x.t}</button>)}</nav>
      <div className="ee-acc">
        {paso === "diseno" && <><button type="button" className="ee-ico" aria-label="Deshacer" title="Deshacer (Ctrl+Z)" disabled={!hist.a} onClick={() => historia(atras, alante)}><Icono n="deshacer" /></button><button type="button" className="ee-ico" aria-label="Rehacer" title="Rehacer (Ctrl+Y)" disabled={!hist.d} onClick={() => historia(alante, atras)}><Icono n="rehacer" /></button></>}
        {PASOS[i + 1] ? <button type="button" className="btn primary" onClick={() => ir(PASOS[i + 1].k)}>Siguiente</button> : sec && <button type="button" className="btn primary" onClick={salir}>Listo</button>}
      </div>
    </header>
    {sec?.estado === "activa" && <div className="ee-aviso">Esta secuencia está activa: lo que cambies aquí vale para los siguientes envíos.</div>}

    {paso === "diseno" && <div className="ee-cuerpo"><ConVariables embudo={embudo} alElegir={(id) => void elegirEmbudo(id)} alCambiar={ponerVars}>
      <aside className="ee-panel" aria-label="Bloques y diseño">
        <button type="button" className="ee-cerrar-hoja" aria-label="Cerrar" onClick={() => setHoja(false)}><Icono n="cerrar" /></button>
        <Panel b={bSel} tab={tab} setTab={setTab} soltarSel={() => { setSel(null); setHoja(false); }} anadir={(t) => soltar(t, visibles.length)}
          opciones={bSel && <Opciones b={bSel} sec={!!sec} vars={vars} poner={(x, j) => uno(bSel.id, x, j && bSel.id + j)} subir={(campo, f) => subirA(bSel.id, campo, f)} />}>{diseno}</Panel>
      </aside>
      <section className="ee-centro">
        <div className="ee-barra">
          {vista === "editar" ? <Formato sec={!!sec} vars={vars} ficha={ficha} soltarFicha={() => setFicha(null)} /> : <span className="ee-ve">Así lo verá Ana</span>}
          <div className="ee-seg" role="radiogroup" aria-label="Vista">{([["editar", "lapiz", "Editar"], ["movil", "movil", "Ver en móvil"], ["pc", "pantalla", "Ver en ordenador"]] as const).map(([k, ic, t]) => <button key={k} type="button" role="radio" aria-checked={vista === k} aria-label={t} title={t} onClick={() => { setVista(k); setSel(null); setFicha(null); setHoja(false); }}><Icono n={ic} s={17} /></button>)}</div>
        </div>
        <div className="ee-fondo" onClick={(e) => { if (e.target === e.currentTarget) { setSel(null); setFicha(null); } }}>
          {vista !== "editar" ? <Vista c={c} aj={aj} evento={evento} movil={vista === "movil"} /> : <>
            <div className="ee-asunto">
              <div><label htmlFor="ee-as">Asunto</label><input id="ee-as" type="text" value={c.asunto} placeholder="Lo primero que leen: corto y claro" onChange={(e) => cambiar({ asunto: e.target.value })} />
                <button type="button" title="Poner su nombre" onClick={() => cambiar({ asunto: `{{nombre|Hola}}, ${c.asunto}` })} disabled={/\{\{\s*nombre/.test(c.asunto)}>+ Nombre</button><small className={c.asunto.length > 60 ? "largo" : ""}>{c.asunto.length}/60</small></div>
              <div><label htmlFor="ee-pr">Avance</label><input id="ee-pr" type="text" value={c.previo} placeholder="La frase que se ve junto al asunto en el buzón" onChange={(e) => cambiar({ previo: e.target.value })} /></div>
            </div>
            {vacioDe(c.bloques) && <div className="ee-vacio"><b>¿Con qué empezamos?</b><Galeria aj={aj} estilo={estilo.logo ? estilo : null} elegir={(k) => { const p = PLANTILLAS.find((x) => x.k === k)!; poner(() => bloquesDe(p, estilo.logo ? estilo : null)); if (!c.asunto && p.asunto) cambiar({ asunto: p.asunto, previo: c.previo || p.previo }); setSel(null); }} /></div>}
            <Lienzo bloques={visibles} estilo={estilo} marca={marca} m={{ sel, elegir: (id) => { if (id !== sel) { setSel(id); setFicha(null); setHoja(false); } }, cambiar: uno, mover, soltar, subir: subirA, ficha: setFicha,
              duplicar: (id) => conVisibles((vs) => vs.flatMap((b) => (b.id === id ? [b, { ...structuredClone(b), id: nuevoId() }] : [b]))), quitar: (id) => { conVisibles((vs) => vs.filter((b) => b.id !== id)); setSel(null); setHoja(false); },
              verDiseno: () => { setSel(null); setTab("diseno"); setHoja(true); }, verAjustes: () => setHoja(true) }} />
            {embudo && !sec && <p className="ee-embudo">Las fechas y variables son las del próximo lanzamiento de su embudo en el momento de enviarlo. <button type="button" className="em-enlace" onClick={async () => { try { await guardarCampana(ini.id, { embudo_id: null }); setEmbudo(null); ponerVars({}); } catch (e) { aviso((e as Error).message); } }}>Quitar el embudo</button></p>}</>}
        </div>
        {vista === "editar" && <div className="ee-pulgar"><button type="button" onClick={() => { setSel(null); setTab("bloques"); setHoja(true); }}><Icono n="mas" />Bloque</button><button type="button" onClick={() => { setSel(null); setTab("diseno"); setHoja(true); }}><Icono n="paleta" />Diseño</button></div>}
      </section>
    </ConVariables></div>}

    {paso === "quien" && <div className="ee-fondo em"><div className="ee-hojas una">
      <div className="ee-tarj"><h2>¿Quién lo recibe?</h2>
        {!listas.length && <p className="em-mut">Aún no hay listas. <Link href="/emails?v=contactos">Añadir contactos</Link></p>}
        <div className="ee-listas">{listas.map((l) => { const on = c.listas.includes(l.id); return <label key={l.id} className={on ? "on" : ""}><input type="checkbox" checked={on} onChange={(e) => cambiar({ listas: e.target.checked ? [...c.listas, l.id] : c.listas.filter((x) => x !== l.id) })} /><b>{l.nombre}</b><span>{nf(l.activos)}</span></label>; })}</div>
        {(segs.length > 0 || c.segmento_id) && <label>{c.listas.length ? "Y que además cumplan el segmento" : "O un segmento"}<select value={c.segmento_id ?? ""} onChange={(e) => cambiar({ segmento_id: e.target.value || null })}><option value="">{c.listas.length ? "Ninguno: toda la lista" : "Elige un segmento…"}</option>{segs.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label>}
        <label className="em-check"><input type="checkbox" checked={c.segmento === "activos"} onChange={(e) => cambiar({ segmento: e.target.checked ? "activos" : "todos" })} />Solo a quien abrió o hizo clic en los últimos 90 días, y a los nuevos (llega mejor)</label>
      </div>
      <div className="ee-total"><b>{n === null ? "…" : nf(n)}</b><span>personas lo recibirán{dias > 1 && aj && `. El máximo de hoy es ${nf(res?.cupo ?? 0)}, así que tardará unos ${dias} días. Primero sale a quien más te lee`}.</span></div>
    </div></div>}

    {paso === "envio" && <div className="ee-fondo em"><div className="ee-hojas">
      <div>
        <div className="ee-tarj"><h2>Revisión</h2>{fallos.length ? <ul className="ee-fallos">{fallos.map((f) => <li key={f.t} className={f.nivel}><i>{f.nivel === "mal" ? "!" : "i"}</i>{f.t}</li>)}</ul> : <p className="ee-bien"><Icono n="ok" /> No hay nada que corregir.</p>}
          {fallos.length > 0 && <button type="button" className="btn mini" onClick={() => ir("diseno")}>Volver al diseño</button>}</div>
        <div className="ee-tarj"><h2>Mándate una prueba</h2><div className="ee-junto"><input type="email" aria-label="Email para la prueba" placeholder="tu@email.com" value={prueba} onChange={(e) => setPrueba(e.target.value)} /><button type="button" className="btn" disabled={ocupado || !prueba} onClick={probar}>Enviar prueba</button></div></div>
        {!sec && <div className="ee-tarj"><h2>¿Cuándo sale?</h2>
          <div className="ee-cuando"><label className={despues ? "" : "on"}><input type="radio" name="cuando" checked={!despues} onChange={() => setDespues(false)} /><b>Ahora</b><small>Empieza a salir al momento</small></label><label className={despues ? "on" : ""}><input type="radio" name="cuando" checked={despues} onChange={() => setDespues(true)} /><b>Programarlo</b><small>Eliges día y hora</small></label></div>
          {despues && <label>Día y hora (de España)<input type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} /></label>}
          <p className="ee-resumen">Para <b>{n === null ? "…" : nf(n)}</b> personas. <button type="button" className="em-enlace" onClick={() => ir("quien")}>Cambiar</button></p>
          <button type="button" className="btn primary ee-enviar" disabled={ocupado || !!mal.length || !n || !aj?.listo || (despues && !cuando)} onClick={enviar}><Icono n="enviar" />{despues ? "Programar" : "Enviar ahora"}</button>
          {mal.length > 0 ? <p className="em-mut">Corrige antes lo marcado en rojo.</p> : !n && <p className="em-mut">Elige antes a quién se lo mandas.</p>}
          {!aj?.listo && <p className="em-mut">Para enviar falta terminar la conexión con Amazon. <Link href="/emails?v=ajustes">Ver qué falta</Link></p>}
          <button type="button" className="btn danger ghost mini" onClick={borrar}>Borrar este borrador</button></div>}
        {resultados && <div className="ee-tarj"><h2>Resultados</h2>{resultados}</div>}
      </div>
      <div className="ee-lateral"><Buzon c={c} aj={aj} evento={evento} /><Vista c={c} aj={aj} evento={evento} movil /></div>
    </div></div>}
  </div>;
}
