"use client";
// Una newsletter o un email de una secuencia: editor con vista previa mientras es borrador; después, resultados y quién hizo qué.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { subirImagen } from "@/landings/datos";
import {
  accionCampana, borrarCampana, clicsDe, contar, crearCampana, diasPara, fecha, FILTROS, guardarCampana, leerAjustes, leerCampana, leerListas, leerPersonas, leerResumen, llamar, madridAIso, nf, pct, POR_PAGINA, programar,
  type Ajustes, type Campana as TCampana, type Lista, type Persona, type Resumen,
} from "./datos";
import { leerSecuencia, leerSegmentos, unirEmbudo, type Secuencia, type Segmento } from "./datosSecuencias";
import { conEvento, enlaceWa, leerWa, renderizar, revisar, variables, VARIABLES_EVENTO, type Bloque, type Evento } from "./email";
import { nuevoId } from "./plantillas";
import { lanzActual } from "@/marketing/embudos/lanzamientos";
import { ConVariables } from "@/marketing/vistas/embudos/Variables";
import { ESTADOS } from "./VistaEmails";

export function Campana({ id }: { id: string }) {
  const { sesion, editor } = useMarketing();
  const eid = sesion.empresaId;
  const [c, setC] = useState<TCampana | null | "no">(null);
  const [aj, setAj] = useState<Ajustes | null>(null);
  const [listas, setListas] = useState<Lista[]>([]);
  const [segs, setSegs] = useState<Segmento[]>([]);
  const [sec, setSec] = useState<Secuencia | null>(null);
  const [vars, setVars] = useState<Record<string, string> | undefined>();   // las del lanzamiento, si la secuencia va con un embudo
  const [res, setRes] = useState<Resumen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const leer = useCallback(() => leerCampana(id).then(async (x) => { if (x?.secuencia_id) { const s = await leerSecuencia(x.secuencia_id); if (s?.embudo_id) setVars((await lanzActual(s.embudo_id))?.vars ?? {}); setSec(s); } else if (x?.embudo_id) setVars((await lanzActual(x.embudo_id))?.vars ?? {}); setC(x ?? "no"); }, (e) => setError((e as Error).message)), [id]);
  useEffect(() => {
    void leer();
    Promise.all([leerAjustes(eid), leerListas(eid), leerResumen(eid)]).then(([a, l, r]) => { setAj(a); setListas(l); setRes(r); }, (e) => setError((e as Error).message));
    leerSegmentos(eid).then(setSegs, () => undefined);
  }, [leer, eid]);
  const viva = c && c !== "no" && c.estado !== "borrador";
  useEffect(() => { if (!viva) return; const t = setInterval(leer, 20000); return () => clearInterval(t); }, [viva, leer]);
  if (error && !c) return <main className="em"><p>No se pudo abrir: {error}</p></main>;
  if (!c) return <div className="center">Cargando…</div>;
  if (c === "no") return <main className="em"><p>Este email no existe. <Link href="/emails">Volver</Link></p></main>;
  return <main className="em">{!sec && <p className="em-volver"><Link href="/emails">← Newsletters</Link></p>}
    {c.estado === "borrador" && editor ? <Editor key={c.id} c={c} aj={aj} listas={listas} segs={segs} sec={sec} vars={vars} ponerVars={setVars} res={res} releer={leer} /> : <>{sec && <VolverSec sec={sec} />}<Resultados c={c} aj={aj} listas={listas} segs={segs} releer={leer} /></>}
  </main>;
}

const VolverSec = ({ sec }: { sec: Secuencia }) => <p className="em-volver"><Link href={`/emails/secuencias/${sec.id}`}>← {sec.nombre}</Link></p>;
/** La próxima fecha de la secuencia, o una de ejemplo para la vista previa. */
const eventoDe = (sec: Secuencia | null, ahora: number): Evento | null => (sec ? sec.eventos.find((e) => Date.parse(e.at) > ahora) ?? { at: "2027-01-19T18:00:00Z", enlace: "https://ejemplo.com/directo" } : null);

const TIPOS: { t: Bloque["t"]; n: string }[] = [{ t: "titulo", n: "Título" }, { t: "texto", n: "Texto" }, { t: "boton", n: "Botón" }, { t: "imagen", n: "Imagen" }, { t: "linea", n: "Línea" }];
const vacio = (t: Bloque["t"]): Bloque => {
  const id = nuevoId();
  return t === "boton" ? { id, t, texto: "", url: "" } : t === "imagen" ? { id, t, url: "", alt: "" } : t === "linea" ? { id, t } : { id, t, texto: "" };
};
const marcaDe = (aj: Ajustes | null) => ({ remitente: aj?.remitente || "Tu nombre", direccion: aj?.direccion || "Tu dirección postal" });

function Previa({ c, aj, evento = null }: { c: Pick<TCampana, "nombre" | "asunto" | "previo" | "bloques">; aj: Ajustes | null; evento?: Evento | null }) {
  const [movil, setMovil] = useState(true);
  const m = useMemo(() => renderizar(conEvento(c, evento), { nombre: "Ana", email: "ana@ejemplo.com", evento }, marcaDe(aj), { baja: "#" }), [c, aj, evento]);
  return <div className="em-previa">
    <div className="em-fila"><b>Vista previa</b><span className="sp" /><button type="button" className="btn mini" onClick={() => setMovil(!movil)}>{movil ? "Ver en ordenador" : "Ver en móvil"}</button></div>
    <div className="em-buzon"><b>{aj?.remitente || "Tu nombre"}</b><span>{m.asunto || "Sin asunto"}</span><small>{variables(c.previo, { nombre: "Ana", evento })}</small></div>
    <iframe title="Vista previa del email" sandbox="" srcDoc={m.html} style={{ maxWidth: movil ? 375 : undefined }} />
  </div>;
}

function Editor({ c: ini, aj, listas, segs, sec, vars, ponerVars, res, releer }: { c: TCampana; aj: Ajustes | null; listas: Lista[]; segs: Segmento[]; sec: Secuencia | null; vars?: Record<string, string>; ponerVars: (v: Record<string, string>) => void; res: Resumen | null; releer: () => Promise<void> }) {
  const { sesion, aviso } = useMarketing();
  const router = useRouter();
  const [c, setC] = useState(() => ({ nombre: ini.nombre, asunto: ini.asunto, previo: ini.previo, bloques: ini.bloques, listas: ini.listas, segmento: ini.segmento, segmento_id: ini.segmento_id }));
  const [embudo, setEmbudo] = useState(sec ? sec.embudo_id : ini.embudo_id ?? null);
  const [base] = useState<Evento | null>(() => eventoDe(sec, Date.now()));
  const evento = useMemo<Evento | null>(() => (vars ? { ...(base ?? { at: "" }), vars } : base), [base, vars]);
  const elegirEmbudo = async (id: string) => {
    if (sec && !window.confirm("Las fechas y las variables de toda la secuencia saldrán de los lanzamientos de ese embudo, en lugar de las que tenga escritas. ¿Seguimos?")) return;
    try { if (sec) await unirEmbudo(sec.id, id); else await guardarCampana(ini.id, { embudo_id: id }); ponerVars((await lanzActual(id))?.vars ?? {}); setEmbudo(id); } catch (e) { aviso((e as Error).message); }
  };
  const [guardado, setGuardado] = useState<"si" | "no" | "error">("si");
  const [n, setN] = useState<number | null>(null);
  const [cuando, setCuando] = useState("");
  const [prueba, setPrueba] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (x: Partial<typeof c>) => { setC({ ...c, ...x }); setGuardado("no"); };
  const bloque = (i: number, x: object) => cambiar({ bloques: c.bloques.map((b, j) => (j === i ? { ...b, ...x } as Bloque : b)) });
  const mover = (i: number, d: number) => { const b = [...c.bloques]; [b[i], b[i + d]] = [b[i + d], b[i]]; cambiar({ bloques: b }); };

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

  const fallos = revisar(c, !!sec, vars), mal = fallos.some((f) => f.nivel === "mal");
  const dias = n && res && aj ? diasPara(n + res.pendientes, res.hueco, res.cupo, aj.objetivo, aj.calentar) : 1;
  const probar = async () => {
    setOcupado(true);
    try { await guardar(); await llamar("prueba", sesion.empresaId, { campana: ini.id, email: prueba }); aviso(`Prueba enviada a ${prueba}`); } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };
  const enviar = async () => {
    const f = cuando ? new Date(madridAIso(cuando)) : null;
    if (!window.confirm(`${f ? `Se enviará el ${fecha(f.toISOString())}` : "Se empezará a enviar ahora"} a ${nf(n ?? 0)} personas.${dias > 1 ? `\n\nCon el máximo diario actual tardará unos ${dias} días.` : ""}\n\nLo enviado no se puede recuperar. ¿Seguimos?`)) return;
    setOcupado(true);
    try { await guardar(); await programar(ini.id, f?.toISOString()); await releer(); aviso(f ? "Newsletter programada" : "Newsletter en marcha"); } catch (e) { aviso((e as Error).message); setOcupado(false); }
  };

  const volver = async () => { try { if (guardado !== "si") await guardar(); router.push(`/emails/secuencias/${sec!.id}`); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); } };
  return <>
    {sec && <p className="em-volver"><button type="button" className="em-enlace" onClick={volver}>← {sec.nombre}</button></p>}
    <div className="em-cab"><input className="em-nombre" aria-label="Nombre del email" value={c.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
      <span className="em-mut" role="status">{guardado === "si" ? "Guardado" : guardado === "no" ? "Guardando…" : "Sin guardar"}</span>
      {guardado === "error" && <button type="button" className="btn mini" onClick={() => guardar().catch((e) => aviso((e as Error).message))}>Reintentar</button>}
      <span className="sp" />{sec ? <button type="button" className="btn primary" onClick={volver}>Listo</button> : <button type="button" className="btn danger ghost" onClick={async () => { if (!window.confirm("¿Borrar este borrador?")) return; try { await borrarCampana(ini.id); sucio.current = false; router.push("/emails"); } catch (e) { aviso((e as Error).message); } }}>Borrar</button>}</div>
    {sec?.estado === "activa" && <div className="em-alerta">Esta secuencia está activa: lo que cambies aquí vale para los siguientes envíos.</div>}
    <div className="em-editor">
      <div><ConVariables embudo={embudo} alElegir={(id) => void elegirEmbudo(id)} alCambiar={ponerVars}>
        <label>Asunto<input value={c.asunto} onChange={(e) => cambiar({ asunto: e.target.value })} placeholder="{{nombre|Hola}}, …" /></label>
        <label>Texto de vista previa (se lee junto al asunto)<input value={c.previo} onChange={(e) => cambiar({ previo: e.target.value })} /></label>
        {c.bloques.map((b, i) => <div key={b.id} className="em-bloque">
          <div className="em-bloque-cab"><b>{TIPOS.find((x) => x.t === b.t)?.n}</b><span className="sp" />
            <button type="button" className="btn mini ghost" aria-label="Subir" disabled={!i} onClick={() => mover(i, -1)}>↑</button>
            <button type="button" className="btn mini ghost" aria-label="Bajar" disabled={i === c.bloques.length - 1} onClick={() => mover(i, 1)}>↓</button>
            <button type="button" className="btn mini ghost" aria-label="Quitar" onClick={() => cambiar({ bloques: c.bloques.filter((_, j) => j !== i) })}>✕</button></div>
          {b.t === "titulo" && <input aria-label="Título" value={b.texto} onChange={(e) => bloque(i, { texto: e.target.value })} />}
          {b.t === "texto" && <><textarea aria-label="Texto" rows={Math.min(14, Math.max(4, b.texto.split("\n").length + 1))} value={b.texto} onChange={(e) => bloque(i, { texto: e.target.value })} />
            <small className="em-mut">**negrita** · *cursiva* · [texto](https://enlace) · «- » para listas · {"{{nombre|amiga}}"}{sec && VARIABLES_EVENTO.map((v) => ` · {{${v.k}}}`).join("")}</small></>}
          {b.t === "boton" && <Boton b={b} evento={!!sec} vars={vars} cambiar={(x) => bloque(i, x)} />}
          {b.t === "imagen" && <>
            {b.url && <img src={b.url} alt="" />}
            <input type="file" aria-label="Subir imagen" accept="image/png,image/jpeg,image/gif" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 2 * 1024 * 1024) { aviso("Usa una imagen de menos de 2 MB para que el email cargue rápido."); return; } const bid = b.id; try { const url = await subirImagen(sesion.empresaId, f); setC((x) => ({ ...x, bloques: x.bloques.map((y) => (y.id === bid ? { ...y, url } as Bloque : y)) })); setGuardado("no"); } catch (x) { aviso((x as Error).message); } }} />
            <input aria-label="Descripción" placeholder="Qué se ve en la imagen" value={b.alt} onChange={(e) => bloque(i, { alt: e.target.value })} />
            <input aria-label="Enlace" placeholder="Enlace al pulsarla (opcional)" value={b.enlace ?? ""} onChange={(e) => bloque(i, { enlace: e.target.value })} /></>}
        </div>)}
        <div className="em-fila">{TIPOS.map((t) => <button key={t.t} type="button" className="btn mini" onClick={() => cambiar({ bloques: [...c.bloques, vacio(t.t)] })}>+ {t.n}</button>)}</div>
        {embudo && !sec && <p className="em-mut">Las fechas y variables son las del próximo lanzamiento de su embudo en el momento de enviarlo. <button type="button" className="em-enlace" onClick={async () => { try { await guardarCampana(ini.id, { embudo_id: null }); setEmbudo(null); ponerVars({}); } catch (e) { aviso((e as Error).message); } }}>Quitar el embudo</button></p>}
        </ConVariables>

        {!sec && <div className="em-caja"><h2>A quién</h2>
          {!listas.length && <p className="em-mut">Aún no hay listas. <Link href="/emails?v=contactos">Añadir contactos</Link></p>}
          {listas.map((l) => <label key={l.id} className="em-check"><input type="checkbox" checked={c.listas.includes(l.id)} onChange={(e) => cambiar({ listas: e.target.checked ? [...c.listas, l.id] : c.listas.filter((x) => x !== l.id) })} />{l.nombre} <span className="em-mut">{nf(l.activos)}</span></label>)}
          {(segs.length > 0 || c.segmento_id) && <label>{c.listas.length ? "Y que además cumplan el segmento" : "O un segmento"}<select value={c.segmento_id ?? ""} onChange={(e) => cambiar({ segmento_id: e.target.value || null })}><option value="">{c.listas.length ? "Ninguno: toda la lista" : "Elige un segmento…"}</option>{segs.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label>}
          <label className="em-check"><input type="checkbox" checked={c.segmento === "activos"} onChange={(e) => cambiar({ segmento: e.target.checked ? "activos" : "todos" })} />Solo a quien abrió o hizo clic en los últimos 90 días, y a los nuevos (llega mejor)</label>
          <p><b>{n === null ? "…" : nf(n)}</b> personas lo recibirán.{dias > 1 && aj && ` El máximo de hoy es ${nf(res?.cupo ?? 0)}, así que tardará unos ${dias} días. Primero sale a quien más te lee.`}</p>
        </div>}
        <div className="em-caja"><h2>{sec ? "Revisión y prueba" : "Revisión y envío"}</h2>
          {fallos.length ? <ul className="em-fallos">{fallos.map((f) => <li key={f.t} className={f.nivel}>{f.nivel === "mal" ? "🔴" : "🟡"} {f.t}</li>)}</ul> : <p className="em-ok">✅ No hay nada que corregir.</p>}
          <div className="em-fila"><input type="email" aria-label="Email para la prueba" placeholder="tu@email.com" value={prueba} onChange={(e) => setPrueba(e.target.value)} /><button type="button" className="btn" disabled={ocupado || !prueba} onClick={probar}>Enviarme una prueba</button></div>
          {!sec && <><div className="em-fila"><label>Enviar el (hora de España; vacío = ahora)<input type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} /></label>
            <button type="button" className="btn primary" disabled={ocupado || mal || !n || !aj?.listo} onClick={enviar}>{cuando ? "Programar" : "Enviar ahora"}</button></div>
          {!aj?.listo && <p className="em-mut">Para enviar falta terminar la conexión con Amazon. <Link href="/emails?v=ajustes">Ver qué falta</Link></p>}</>}
        </div>
      </div>
      <Previa c={c} aj={aj} evento={evento} />
    </div>
    {sec && ini.total > 0 && <><h2>Resultados</h2><Cifras c={ini} /></>}
  </>;
}

const ENLACE_EVENTO = "{{enlace_evento}}";
function Boton({ b, evento, vars, cambiar }: { b: Extract<Bloque, { t: "boton" }>; evento: boolean; vars?: Record<string, string>; cambiar: (x: object) => void }) {
  const wa = leerWa(b.url);
  return <>
    <input aria-label="Texto del botón" placeholder="Texto del botón" value={b.texto} onChange={(e) => cambiar({ texto: e.target.value })} />
    <select aria-label="A dónde lleva" value={wa ? "wa" : "web"} onChange={(e) => cambiar({ url: e.target.value === "wa" ? "https://wa.me/" : "" })}><option value="web">Lleva a una página</option><option value="wa">Abre WhatsApp</option></select>
    {evento && !wa && b.url !== ENLACE_EVENTO && <button type="button" className="btn mini" onClick={() => cambiar({ url: ENLACE_EVENTO })}>Usar el enlace del evento</button>}
    {vars && !wa && <select aria-label="Enlace del lanzamiento" value="" onChange={(e) => { if (e.target.value) cambiar({ url: `{{${e.target.value}}}` }); }}><option value="">Usar un enlace del lanzamiento…</option>{Object.entries(vars).filter(([, v]) => /^https:\/\//.test(v)).map(([k]) => <option key={k} value={k}>{k.startsWith("evento_") ? "📅 Añadir al calendario: " : k.startsWith("enlace_") ? "▶️ Entrar: " : "🔗 "}{k.replace(/^(evento|enlace)_/, "").replace(/_/g, " ")}</option>)}</select>}
    {!wa ? <input aria-label="Enlace del botón" placeholder="https://…" value={b.url} onChange={(e) => cambiar({ url: e.target.value })} /> : <>
      <input aria-label="Número de WhatsApp" inputMode="tel" placeholder="Número con prefijo: 34600111222" value={wa.num} onChange={(e) => cambiar({ url: enlaceWa(e.target.value, wa.texto) })} />
      <WaTexto num={wa.num} ini={wa.texto} cambiar={cambiar} />
      <small className="em-mut">El mensaje llevará al final un código como «(ref k7m2qxa)». Con él, la app sabe quién te escribe, une su email a su ficha y deja una nota en el chat. Si la persona borra el código, no se puede saber.</small></>}
  </>;
}
/** Texto aparte del enlace para poder escribir espacios al final sin que se recorten. */
function WaTexto({ num, ini, cambiar }: { num: string; ini: string; cambiar: (x: object) => void }) {
  const [t, setT] = useState(ini);
  return <input aria-label="Mensaje ya escrito" placeholder="Mensaje ya escrito: Hola, quiero información" value={t} onChange={(e) => { setT(e.target.value); cambiar({ url: enlaceWa(num, e.target.value) }); }} />;
}

function Resultados({ c, aj, listas, segs, releer }: { c: TCampana; aj: Ajustes | null; listas: Lista[]; segs: Segmento[]; releer: () => Promise<void> }) {
  const { sesion, editor, aviso } = useMarketing();
  const router = useRouter();
  const hacer = async (a: Parameters<typeof accionCampana>[1], pregunta?: string) => {
    if (pregunta && !window.confirm(pregunta)) return;
    try { await accionCampana(c.id, a); await releer(); } catch (e) { aviso((e as Error).message); }
  };
  const duplicar = async () => { try { router.push(`/emails/${await crearCampana(sesion.empresaId, { nombre: `${c.nombre} (copia)`, asunto: c.asunto, previo: c.previo, bloques: c.bloques, listas: c.listas, segmento: c.segmento, segmento_id: c.segmento_id })}`); } catch (e) { aviso((e as Error).message); } };
  return <>
    <div className="em-cab"><h1>{c.nombre}</h1><span className={"pill " + ESTADOS[c.estado].c}>{ESTADOS[c.estado].t}</span>{c.programada_at && <span className="em-mut">{fecha(c.programada_at)}</span>}<span className="sp" />
      {editor && !c.secuencia_id && <>
        {c.estado === "programada" && <button type="button" className="btn" onClick={() => hacer("borrador")}>Volver a borrador</button>}
        {c.estado === "enviando" && <button type="button" className="btn" onClick={() => hacer("pausar")}>Pausar</button>}
        {c.estado === "pausada" && <button type="button" className="btn primary" onClick={() => hacer("reanudar")}>Seguir enviando</button>}
        {(c.estado === "enviando" || c.estado === "pausada") && <button type="button" className="btn danger" onClick={() => hacer("cancelar", "¿Cancelar lo que falta por enviar? No se puede deshacer.")}>Cancelar</button>}
        <button type="button" className="btn ghost" onClick={duplicar}>Duplicar</button></>}
    </div>
    {!c.secuencia_id && <p className="em-mut">Para: {[c.listas.map((x) => listas.find((l) => l.id === x)?.nombre).filter(Boolean).join(", "), c.segmento_id && `segmento «${segs.find((s) => s.id === c.segmento_id)?.nombre ?? "…"}»`].filter(Boolean).join(" · ") || "–"}</p>}
    <Cifras c={c} />
    <Previa c={c} aj={aj} />
  </>;
}

function Cifras({ c }: { c: TCampana }) {
  const [clics, setClics] = useState<Map<number, number>>(new Map());
  useEffect(() => { void clicsDe(c.id).then(setClics); }, [c]);
  const k = (v: string, t: string, mal = false) => <div className={mal ? "mal" : ""}><b>{v}</b><small>{t}</small></div>;
  return <>
    <div className="em-kpis">
      {k(`${nf(c.enviados)} de ${nf(c.total)}`, "enviados")}{k(pct(c.entregados, c.enviados), "entregados")}{k(pct(c.abiertos, c.entregados), "abren (aproximado)")}{k(pct(c.clics, c.entregados), "hacen clic")}
      {k(nf(c.whatsapps), "escriben por WhatsApp")}{k(pct(c.rebotes, c.enviados), "rebotan", c.rebotes > c.enviados * 0.03)}{k(pct(c.quejas, c.entregados), "marcan spam", c.quejas > c.entregados * 0.001)}{k(pct(c.bajas, c.entregados), "se dan de baja")}
    </div>
    {!!c.enlaces?.length && <div className="em-caja"><h2>Enlaces</h2><table className="em-tabla"><thead><tr><th>Enlace</th><th>Clics</th></tr></thead><tbody>{c.enlaces.map((u, i) => <tr key={i}><td className="em-url">{u}</td><td>{nf(clics.get(i) ?? 0)}</td></tr>)}</tbody></table></div>}
    {c.total > 0 && <Personas c={c} />}
  </>;
}

function Personas({ c }: { c: TCampana }) {
  const [filtro, setFiltro] = useState(c.whatsapps ? "wa_at" : "clic_at");
  const [pagina, setPagina] = useState(0);
  const [d, setD] = useState<{ filas: Persona[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { let vivo = true; leerPersonas(c.id, filtro, pagina).then((x) => { if (vivo) { setD(x); setError(null); } }, (e) => { if (vivo) setError((e as Error).message); }); return () => { vivo = false; }; }, [c, filtro, pagina]);
  const corto = (i: number) => (c.enlaces?.[i] ?? "").replace(/^https?:\/\/(www\.)?/, "").replace(/\?.*$/, "");
  return <div className="em-caja"><h2>Quién hizo qué</h2>
    <select aria-label="Filtro" value={filtro} onChange={(e) => { setFiltro(e.target.value); setPagina(0); setD(null); }}>{FILTROS.map((f) => <option key={f.k} value={f.k}>{f.t}</option>)}</select>
    {error ? <p>No se pudo leer: {error}</p> : !d ? <p className="em-mut">Cargando…</p> : !d.total ? <p className="em-mut">Nadie todavía.</p> : <>
      <div className="em-scroll"><table className="em-tabla"><thead><tr><th>Persona</th><th>Abrió</th><th>Clic</th><th>WhatsApp</th><th>Notas</th></tr></thead><tbody>
        {d.filas.map((p) => <tr key={p.id}><td>{p.persona_id ? <Link href={`/crm/persona/${p.persona_id}`}><b>{p.contacto?.email}</b></Link> : <b>{p.contacto?.email}</b>}<small>{p.contacto?.nombre}</small></td>
          <td>{p.abierto_at ? fecha(p.abierto_at) : "–"}</td><td>{p.clic_at ? fecha(p.clic_at) : "–"}<small>{p.clicados.map(corto).join(", ")}</small></td>
          <td>{p.wa_at ? `Escribió · ${fecha(p.wa_at)}` : p.wa_clic_at ? "Pulsó, no escribió" : "–"}</td>
          <td>{[p.rebote && (p.rebote === "duro" ? "No existe" : "Rebote temporal"), p.queja_at && "Marcó spam", p.baja_at && "Baja", p.error].filter(Boolean).join(" · ")}</td></tr>)}
      </tbody></table></div>
      <div className="em-fila"><span className="em-mut">{nf(d.total)} personas</span><span className="sp" /><button type="button" className="btn mini" disabled={!pagina} onClick={() => setPagina(pagina - 1)}>← Anterior</button><button type="button" className="btn mini" disabled={(pagina + 1) * POR_PAGINA >= d.total} onClick={() => setPagina(pagina + 1)}>Siguiente →</button></div></>}
  </div>;
}
