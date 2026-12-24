"use client";
// Una secuencia: quién entra, los pasos, las fechas del evento, las opciones y las personas que están dentro.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { borrarCampana, crearCampana, fecha, guardarCampana, isoAMadrid, leerAjustes, madridAIso, nf, POR_PAGINA, type Ajustes, type Campana } from "./datos";
import {
  emailsDe, estadoSecuencia, guardarEventos, guardarSecuencia, unirEmbudo, leerCatalogo, leerCuentas, leerInscritos, leerSecuencia, meter, sacar,
  type Cuentas, type Disparador, type Editable, type Inscrito, type Paso, type Secuencia as TSecuencia,
} from "./datosSecuencias";
import { EditorReglas, Elegir } from "./EditorReglas";
import { Flujo, type Mandos } from "./Flujo";
import { bloqueEstilo, ESTILO_MARCA, marcaUsada, nuevoId } from "./plantillas";
import { urlOk, type Evento } from "./email";
import { lanzActual, leerEmbudosLanz } from "@/marketing/embudos/lanzamientos";
import type { Catalogo } from "./reglas";
import { ACCIONES, cambiarPaso, describirPaso, DISPARADORES, emailsEn, insertar, mover, revisarSecuencia, todos } from "./pasos";
import { ESTADOS_SEC } from "./Secuencias";

type Todo = { s: TSecuencia; cat: Catalogo; emails: Campana[]; cuentas: Cuentas; aj: Ajustes | null };
const editable = (s: TSecuencia): Editable => ({ nombre: s.nombre, disparadores: s.disparadores, reentrada: s.reentrada, salida: s.salida, horario: s.horario, pasos: s.pasos });

export function Secuencia({ id }: { id: string }) {
  const { sesion } = useMarketing();
  const eid = sesion.empresaId;
  const [d, setD] = useState<Todo | null | "no">(null);
  const [error, setError] = useState<string | null>(null);
  const leer = useCallback(async () => {
    try {
      const [s, cat, emails, cuentas, aj] = await Promise.all([leerSecuencia(id), leerCatalogo(eid), emailsDe(id), leerCuentas(id).catch(() => ({ estados: {}, pasos: {} })), leerAjustes(eid)]);
      setD(s && s.estado !== "archivada" ? { s, cat: { ...cat, secuencias: cat.secuencias.filter((x) => x.v !== id) }, emails, cuentas, aj } : "no");
    } catch (e) { setError((e as Error).message); }
  }, [id, eid]);
  useEffect(() => { void Promise.resolve().then(leer); }, [leer]);
  if (error && !d) return <main className="em"><p>No se pudo abrir: {error}</p></main>;
  if (!d) return <div className="center">Cargando…</div>;
  if (d === "no") return <main className="em"><p>Esta secuencia no existe. <Link href="/emails?v=secuencias">Volver</Link></p></main>;
  return <main className="em"><p className="em-volver"><Link href="/emails?v=secuencias">← Secuencias</Link></p><Editor key={id} d={d} releer={leer} /></main>;
}

/** Con la secuencia activa los cambios no se guardan solos: se quedan en este navegador hasta pulsar «Guardar cambios». */
const claveLocal = (id: string) => `em-sec-${id}`;
function leerLocal(s: TSecuencia): Editable | null {
  if (s.estado !== "activa") return null;
  try { const x = JSON.parse(localStorage.getItem(claveLocal(s.id)) ?? "null") as { de: string; c: Editable } | null; return x && x.de === JSON.stringify(editable(s)) ? x.c : null; } catch { return null; }
}

function Editor({ d, releer }: { d: Todo; releer: () => Promise<void> }) {
  const { sesion, editor, aviso } = useMarketing();
  const { s, cat, cuentas, aj } = d, router = useRouter(), eid = sesion.empresaId;
  const parte = useSearchParams().get("p") ?? "pasos", activa = s.estado === "activa";
  const [local] = useState(() => leerLocal(s));
  const [c, setC] = useState<Editable>(() => local ?? editable(s));
  const [emails, setEmails] = useState(() => new Map(d.emails.map((e) => [e.id, e])));
  const [guardado, setGuardado] = useState<"si" | "no" | "error">(local ? "no" : "si");
  // Al volver del editor de un email, esta pantalla sigue viva (Next la guarda) y «d» llega nuevo: se ponen al día los emails y, si no hay nada a medias, los pasos.
  const [visto, setVisto] = useState(d);
  if (visto !== d) {
    setVisto(d); setEmails((m) => new Map([...m, ...d.emails.map((e) => [e.id, e] as const)]));
    if (guardado === "si") setC(editable(s));
  }
  const [lanz, setLanz] = useState<Awaited<ReturnType<typeof lanzActual>>>(null);
  const enLanz = JSON.stringify(s.eventos);
  useEffect(() => { let vivo = true; if (s.embudo_id) lanzActual(s.embudo_id).then((x) => { if (vivo) setLanz(x); }, (e) => aviso((e as Error).message)); return () => { vivo = false; }; }, [s.embudo_id, enLanz, aviso]);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cambiar = useCallback((x: Partial<Editable> | ((c: Editable) => Partial<Editable>)) => { setC((y) => ({ ...y, ...(typeof x === "function" ? x(y) : x) })); setGuardado("no"); }, []);
  const pasos = (f: (ps: Paso[]) => Paso[]) => cambiar((y) => ({ pasos: f(y.pasos) }));

  // Guardado: uno detrás de otro, para que uno viejo no pise a uno nuevo. Los emails de pasos quitados se borran cuando ya no los usa nadie.
  const ultimo = useRef(c), sucio = useRef(false), cola = useRef<Promise<void>>(Promise.resolve()), activaRef = useRef(activa);
  useEffect(() => { ultimo.current = c; sucio.current = guardado !== "si"; activaRef.current = activa; }, [c, guardado, activa]);
  const guardar = useCallback(() => {
    const p = cola.current.catch(() => undefined).then(async () => {
      const x = ultimo.current;
      try { await guardarSecuencia(s.id, { ...x, nombre: x.nombre.trim() || "Sin nombre" }); if (ultimo.current === x) { sucio.current = false; setGuardado("si"); } } catch (e) { setGuardado("error"); throw e; }
      try { localStorage.removeItem(claveLocal(s.id)); } catch { /* sin almacenamiento */ }
    });
    cola.current = p; return p;
  }, [s.id]);
  useEffect(() => {
    if (guardado !== "no" || !editor) return;
    if (activa) { try { localStorage.setItem(claveLocal(s.id), JSON.stringify({ de: JSON.stringify(editable(s)), c })); } catch { /* sin almacenamiento */ } return; }
    const t = setTimeout(() => guardar().catch((e) => aviso("No se pudo guardar: " + (e as Error).message)), 900); return () => clearTimeout(t);
  }, [c, guardado, guardar, aviso, activa, editor, s]);
  useEffect(() => () => { if (sucio.current && !activaRef.current) void guardar().catch(() => undefined); }, [guardar]);
  useEffect(() => { const f = (e: BeforeUnloadEvent) => { if (guardado !== "si") e.preventDefault(); }; window.addEventListener("beforeunload", f); return () => window.removeEventListener("beforeunload", f); }, [guardado]);

  // Los emails de esta secuencia también se pueden elegir en las condiciones («abrió el email…»).
  const catT = useMemo<Catalogo>(() => ({ ...cat, ...(s.embudo_id ? { fechas: lanz?.fechas.map((f) => ({ v: f.k, t: f.nombre })) ?? [], vars: lanz?.vars ?? {} } : {}), emails: [...emailsEn(c.pasos).flatMap((x) => { const e = emails.get(x); return e ? [{ v: x, t: e.nombre }] : []; }), ...cat.emails] }), [cat, c.pasos, emails, s.embudo_id, lanz]);
  const lista = useMemo(() => todos(c.pasos), [c.pasos]);
  const num = useMemo(() => new Map(lista.map((p, i) => [p.id, i + 1])), [lista]);
  const fallos = useMemo(() => revisarSecuencia(c, s.eventos, catT, emails), [c, s.eventos, catT, emails]);
  const mal = fallos.filter((f) => f.nivel === "mal");

  const nuevoEmail = async (de?: Campana) => {
    const x = { nombre: de ? `${de.nombre} (copia)` : `Email ${emailsEn(c.pasos).length + 1}`, asunto: de?.asunto ?? "", previo: de?.previo ?? "", bloques: de?.bloques ?? [bloqueEstilo(marcaUsada([...emails.values()].reverse()) ?? ESTILO_MARCA), { id: nuevoId(), t: "texto" as const, texto: "" }] };
    const cid = await crearCampana(eid, { ...x, secuencia_id: s.id });
    setEmails((m) => new Map(m).set(cid, { ...x, id: cid, enviados: 0 } as Campana)); return cid;
  };
  const renombres = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const m: Mandos = {
    cat: catT, emails, num, aqui: cuentas.pasos, fallos, editor, abierto, abrir: setAbierto, destinos: lista.map((p) => ({ v: p.id, t: `${num.get(p.id)}. ${describirPaso(p, catT, emails, num)}` })),
    anadir: async (padre, rama, i, k) => {
      let p = ACCIONES.find((a) => a.k === k)!.nuevo();
      try { if (p.t === "email") p = { ...p, c: await nuevoEmail() }; } catch (e) { aviso("No se pudo crear el email: " + (e as Error).message); return; }
      const q = p; pasos((ps) => insertar(ps, padre, rama, i, q)); setAbierto(p.t === "fin" ? null : p.id);
    },
    cambiar: (p) => pasos((ps) => cambiarPaso(ps, p.id, () => [p])), mover: (padre, rama, i, n) => pasos((ps) => mover(ps, padre, rama, i, n)),
    duplicar: async (p) => {
      let q: Paso = { ...structuredClone(p), id: nuevoId() };
      try { if (q.t === "email") q = { ...q, c: await nuevoEmail(emails.get(q.c)) }; } catch (e) { aviso((e as Error).message); return; }
      const x = q; pasos((ps) => cambiarPaso(ps, p.id, (y) => [y, x])); setAbierto(q.id);
    },
    quitar: async (p) => {
      const n = todos([p]).length, es = emailsEn([p]);
      if ((n > 1 || es.length) && !window.confirm(n > 1 ? `Se quitarán este paso y los ${n - 1} de sus caminos. ¿Seguimos?` : "¿Quitar este email de la secuencia?")) return;
      pasos((ps) => cambiarPaso(ps, p.id, () => [])); setAbierto(null);
    },
    escribir: async (cid) => { try { if (!activa && sucio.current) await guardar(); router.push(`/emails/${cid}`); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); } },
    renombrar: (cid, nombre) => {
      const e = emails.get(cid)!, x = { ...e, nombre }; setEmails((y) => new Map(y).set(cid, x));
      clearTimeout(renombres.current.get(cid));
      renombres.current.set(cid, setTimeout(() => { if (nombre.trim()) guardarCampana(cid, { nombre: nombre.trim() }).catch((err) => aviso((err as Error).message)); }, 700));
    },
  };
  /** Borra los emails que ningún paso usa. Los que ya se enviaron se quedan (la base de datos no deja borrarlos) para no perder los datos. */
  const recoger = async () => { const usados = new Set(emailsEn(ultimo.current.pasos)); await Promise.allSettled([...emails.keys()].filter((x) => !usados.has(x)).map(borrarCampana)); };
  const estado = async (nuevo: "activa" | "pausada" | "archivada", pregunta?: string) => {
    if (pregunta && !window.confirm(pregunta)) return;
    setOcupado(true);
    try {
      if (nuevo === "activa") { await guardar(); await recoger(); }
      await estadoSecuencia(s.id, nuevo);
      if (nuevo === "archivada") { router.push("/emails?v=secuencias"); return; }
      await releer(); aviso(nuevo === "activa" ? "Secuencia activada" : "Secuencia pausada: nadie avanza ni entra hasta que la actives");
    } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };
  const PARTES = [{ k: "pasos", t: "Pasos" }, { k: "fechas", t: "Fechas del evento" }, { k: "opciones", t: "Objetivo y opciones" }, { k: "personas", t: `Personas (${nf(cuentas.estados.activo ?? 0)})` }];
  return <>
    <div className="em-cab"><input className="em-nombre" aria-label="Nombre de la secuencia" value={c.nombre} disabled={!editor} onChange={(e) => cambiar({ nombre: e.target.value })} />
      <span className={"pill " + ESTADOS_SEC[s.estado].c}>{ESTADOS_SEC[s.estado].t}</span>
      {!(activa && guardado === "no") && <span className="em-mut" role="status">{guardado === "si" ? "Guardado" : guardado === "no" ? "Guardando…" : "Sin guardar"}</span>}
      {guardado === "error" && !activa && <button type="button" className="btn mini" onClick={() => guardar().catch((e) => aviso((e as Error).message))}>Reintentar</button>}
      {editor && <>{activa ? <button type="button" className="btn" disabled={ocupado} onClick={() => estado("pausada", "Mientras esté en pausa nadie avanza y quien se apunte no entrará. ¿Pausar?")}>Pausar</button>
        : <button type="button" className="btn primary" disabled={ocupado || mal.length > 0 || !aj?.listo} onClick={() => estado("activa")}>{s.estado === "pausada" ? "Volver a activar" : "Activar"}</button>}
        <button type="button" className="btn ghost danger" disabled={ocupado} onClick={() => estado("archivada", "¿Borrar esta secuencia? Quien esté dentro deja de recibirla.")}>Borrar</button></>}</div>
    {activa && editor && guardado !== "si" && <div className="em-alerta"><b>Hay cambios sin aplicar.</b> La secuencia sigue funcionando como estaba.<span className="sp" />
      <button type="button" className="btn mini primary" disabled={mal.length > 0 || ocupado} onClick={async () => { setOcupado(true); try { await guardar(); await recoger(); await releer(); aviso("Cambios aplicados"); } catch (e) { aviso((e as Error).message); } setOcupado(false); }}>Aplicar cambios</button>
      <button type="button" className="btn mini ghost" onClick={() => { if (!window.confirm("¿Descartar los cambios?")) return; try { localStorage.removeItem(claveLocal(s.id)); } catch { /* sin almacenamiento */ } setC(editable(s)); setGuardado("si"); }}>Descartar</button></div>}
    {!aj?.listo && <div className="em-alerta">Puedes montarla ya, pero para activarla falta terminar la conexión con Amazon. <Link className="btn mini" href="/emails?v=ajustes">Ver qué falta</Link></div>}
    <nav className="tabs em-tabs" aria-label="Partes de la secuencia">{PARTES.map((x) => <Link key={x.k} replace scroll={false} href={`/emails/secuencias/${s.id}?p=${x.k}`} aria-current={parte === x.k ? "page" : undefined}>{x.t}</Link>)}</nav>
    {parte === "fechas" ? <><DeEmbudo s={s} eid={eid} releer={releer} />{!s.embudo_id && <Fechas key={JSON.stringify(s.eventos)} s={s} releer={releer} />}</> : parte === "opciones" ? <Opciones c={c} cambiar={cambiar} cat={catT} /> : parte === "personas" ? <Personas s={s} cat={cat} num={num} releer={releer} /> : <>
      {fallos.length > 0 && c.pasos.length > 0 && <details className="em-caja em-revisar"><summary>{mal.length ? `🔴 ${mal.length === 1 ? "Falta una cosa" : `Faltan ${mal.length} cosas`} para ${activa ? "aplicar los cambios" : "activarla"}` : "🟡 Para tener en cuenta"}</summary>
        <ul className="em-fallos">{fallos.map((f, i) => <li key={i}>{f.nivel === "mal" ? "🔴" : "🟡"} {f.id ? <button type="button" className="em-enlace" onClick={() => { setAbierto(f.id!); document.getElementById("paso-" + f.id)?.scrollIntoView({ block: "center", behavior: "smooth" }); }}>{f.t}</button> : f.t}</li>)}</ul></details>}
      <div className="em-lienzo">
        <Entrada c={c} cambiar={cambiar} cat={cat} />
        <Flujo ps={c.pasos} m={m} />
        <div className="em-fin">Fin</div>
      </div></>}
  </>;
}

type Cambiar = (x: Partial<Editable>) => void;
function Entrada({ c, cambiar, cat }: { c: Editable; cambiar: Cambiar; cat: Catalogo }) {
  const { editor } = useMarketing();
  const uno = (i: number, x: Partial<Disparador>) => cambiar({ disparadores: c.disparadores.map((d, j) => (j === i ? { ...d, ...x } : d)) });
  return <fieldset className="em-tarj em-entrada" disabled={!editor}><b>⚡ Empieza cuando alguien…</b>
    {c.disparadores.map((d, i) => { const t = DISPARADORES.find((x) => x.t === d.t)!; return <div key={i}>{i > 0 && <small className="em-mut">o también</small>}<div className="em-regla">
      <select aria-label="Qué hace" value={d.t} onChange={(e) => uno(i, { t: e.target.value as Disparador["t"], v: "" })}>{DISPARADORES.map((x) => <option key={x.t} value={x.t}>{x.n}</option>)}</select>
      {t.elige ? <Elegir v={d.v} ops={cat[t.elige]} vacio={t.todos ?? "Elige…"} cambiar={(v) => uno(i, { v })} /> : <><input aria-label="Etiqueta" list="em-etq-d" placeholder={t.todos} value={d.v} onChange={(e) => uno(i, { v: e.target.value })} /><datalist id="em-etq-d">{cat.etiquetas.map((e) => <option key={e.v} value={e.v} />)}</datalist></>}
      <button type="button" className="btn mini ghost" aria-label="Quitar" onClick={() => cambiar({ disparadores: c.disparadores.filter((_, j) => j !== i) })}>✕</button></div></div>; })}
    {!c.disparadores.length && <p className="em-mut">Nada todavía. Elige qué la pone en marcha o mete a los contactos a mano desde «Personas».</p>}
    <button type="button" className="btn mini" onClick={() => cambiar({ disparadores: [...c.disparadores, { t: "formulario", v: "" }] })}>+ {c.disparadores.length ? "Otra forma de entrar" : "Elegir cuándo empieza"}</button>
    {c.disparadores.some((d) => d.t === "lista" || d.t === "etiqueta") && <small className="em-mut">Los contactos que importes de un archivo no entran solos: mételos desde «Personas».</small>}
  </fieldset>;
}

function Opciones({ c, cambiar, cat }: { c: Editable; cambiar: Cambiar; cat: Catalogo }) {
  const { editor } = useMarketing();
  return <fieldset className="em-plano" disabled={!editor}>
    <div className="em-caja"><h2>Objetivo: cuándo deja de recibirla</h2><p className="em-mut">En cuanto alguien lo cumpla, sale y no recibe el resto. Por ejemplo: reservó una llamada o ya es cliente. Quien se da de baja sale siempre.</p>
      <EditorReglas rs={c.salida} cambiar={(salida) => cambiar({ salida })} cat={cat} vacio="Sin objetivo: recibe todos los pasos." /></div>
    <div className="em-caja"><h2>Si vuelve a hacer lo que la pone en marcha</h2>
      <label><select aria-label="Si vuelve a entrar" value={c.reentrada} onChange={(e) => cambiar({ reentrada: e.target.value as Editable["reentrada"] })}><option value="una">No entra otra vez</option><option value="evento">Entra una vez por cada fecha del evento (webinars)</option><option value="siempre">Entra cada vez, si ya había terminado</option></select></label>
      <label className="em-check"><input type="checkbox" checked={c.horario} onChange={(e) => cambiar({ horario: e.target.checked })} />Enviar solo en tu horario de envío (el de Ajustes). En cada email puedes saltártelo.</label></div>
  </fieldset>;
}

/** Las fechas pueden salir de los lanzamientos de un embudo: entonces no se escriben aquí. */
function DeEmbudo({ s, eid, releer }: { s: TSecuencia; eid: string; releer: () => Promise<void> }) {
  const { editor, aviso } = useMarketing();
  const [ops, setOps] = useState<{ v: string; t: string }[] | null>(null), [ocupado, setOcupado] = useState(false);
  useEffect(() => { leerEmbudosLanz(eid).then((l) => setOps(l.map((x) => ({ v: x.id, t: x.nombre }))), () => setOps([])); }, [eid]);
  const elegir = async (v: string) => {
    if (!window.confirm(v ? "Las fechas y las variables saldrán de los lanzamientos de ese embudo, en lugar de las escritas aquí. Cada persona irá con el lanzamiento que esté captando cuando entre. ¿Seguimos?" : "Se quedan las fechas de ahora, pero dejarán de moverse con el embudo y sus variables quedarán vacías. ¿Seguimos?")) return;
    setOcupado(true); try { await unirEmbudo(s.id, v || null); await releer(); aviso(v ? "Unida al embudo" : "Separada del embudo"); } catch (e) { aviso((e as Error).message); } setOcupado(false);
  };
  return <div className="em-caja"><label>🔁 Embudo del que salen las fechas y las variables<select value={s.embudo_id ?? ""} disabled={!editor || !ops || ocupado} onChange={(e) => void elegir(e.target.value)}><option value="">Ninguno: escribo las fechas aquí</option>{ops?.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select></label>
    {s.embudo_id && <><ul>{s.eventos.map((e) => <li key={e.at}><b>{e.nombre}</b>: primera clase el {fecha(e.at)}</li>)}</ul>{!s.eventos.length && <p className="em-mut">Ese embudo aún no tiene ningún lanzamiento con fechas.</p>}
      <p className="em-mut">Para cambiarlas, hazlo en el embudo y se mueven aquí solas. <Link href={`/marketing/embudos/${s.embudo_id}?ver=recurrencia`}>Abrir su 🔁 Recurrencia</Link></p></>}</div>;
}

function Fechas({ s, releer }: { s: TSecuencia; releer: () => Promise<void> }) {
  const { editor, aviso } = useMarketing();
  const [fs, setFs] = useState(() => s.eventos.map((e) => ({ de: e.at as string | null, at: isoAMadrid(e.at), enlace: e.enlace ?? "" })));
  const [ocupado, setOcupado] = useState(false), [ahora] = useState(() => Date.now());
  const uno = (i: number, x: object) => setFs(fs.map((f, j) => (j === i ? { ...f, ...x } : f)));
  const mal = fs.some((f) => !f.at || (f.enlace.trim() && !urlOk(f.enlace))) || new Set(fs.map((f) => f.at)).size !== fs.length;
  const guardar = async () => {
    setOcupado(true);
    // Si no se ha tocado, se queda la fecha exacta que había: así no se toma por un cambio.
    const l = fs.map((f) => ({ ...f, iso: f.de && isoAMadrid(f.de) === f.at ? f.de : madridAIso(f.at) }));
    const lista: Evento[] = l.map((f) => ({ at: f.iso, enlace: f.enlace.trim() })).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    try { await guardarEventos(s.id, lista, l.flatMap((f) => (f.de && f.de !== f.iso ? [{ de: f.de, a: f.iso }] : []))); await releer(); aviso("Fechas guardadas"); } catch (e) { aviso((e as Error).message); setOcupado(false); }
  };
  return <section>
    <p className="em-mut">Para webinars y clases en directo. Cada persona queda apuntada a la próxima fecha cuando entra, y las esperas «antes» y «después del evento» se cuentan desde ahí. En los emails puedes escribir {"{{fecha_evento}}"}, {"{{hora_evento}}"} y {"{{enlace_evento}}"}.</p>
    {fs.map((f, i) => <div key={i} className="em-caja em-dos">
      <label>Día y hora (hora de España){f.at && Date.parse(madridAIso(f.at)) < ahora ? " · ya pasó" : ""}<input type="datetime-local" value={f.at} disabled={!editor} onChange={(e) => uno(i, { at: e.target.value })} /></label>
      <label>Enlace para entrar<input type="url" placeholder="https://zoom.us/…" value={f.enlace} disabled={!editor} onChange={(e) => uno(i, { enlace: e.target.value })} /></label>
      {editor && <div><button type="button" className="btn mini ghost" onClick={() => setFs(fs.filter((_, j) => j !== i))}>Quitar fecha</button></div>}</div>)}
    {!fs.length && <p className="em-vacio">Sin fechas. Si tu secuencia no es de un evento, no las necesitas.</p>}
    {editor && <div className="em-fila"><button type="button" className="btn" onClick={() => setFs([...fs, { de: null, at: "", enlace: "" }])}>+ Añadir fecha</button><button type="button" className="btn primary" disabled={mal || ocupado} onClick={guardar}>Guardar fechas</button></div>}
    <small className="em-mut">Si cambias la hora de una fecha, quien ya estaba apuntado se mueve con ella. Una fecha sin enlace deja vacío {"{{enlace_evento}}"}.</small>
  </section>;
}

const ESTADOS_INS: Record<string, { t: string; c: string }> = { activo: { t: "Dentro", c: "good" }, terminado: { t: "Terminó", c: "" }, cumplido: { t: "Cumplió el objetivo", c: "good" }, sacado: { t: "Se sacó", c: "" }, baja: { t: "Dejó de recibir emails", c: "" }, error: { t: "Error", c: "bad" } };
function Personas({ s, cat, num, releer }: { s: TSecuencia; cat: Catalogo; num: Map<string, number>; releer: () => Promise<void> }) {
  const { editor, aviso } = useMarketing();
  const [estado, setEstado] = useState("activo"), [pagina, setPagina] = useState(0);
  const [d, setD] = useState<{ filas: Inscrito[]; total: number } | null>(null);
  const [ls, setLs] = useState(""), [sg, setSg] = useState(""), [ocupado, setOcupado] = useState(false);
  const leer = useCallback(() => leerInscritos(s.id, estado, pagina).then(setD, (e) => aviso((e as Error).message)), [s.id, estado, pagina, aviso]);
  useEffect(() => { void leer(); }, [leer]);
  const hacer = async (f: () => Promise<string>) => { setOcupado(true); try { aviso(await f()); await leer(); await releer(); } catch (e) { aviso((e as Error).message); } setOcupado(false); };
  return <section>
    {editor && <div className="em-caja"><h2>Meter contactos a mano</h2>
      {s.estado !== "activa" ? <p className="em-mut">Primero activa la secuencia.</p> : <><div className="em-regla"><Elegir v={ls} ops={cat.listas} vacio="Cualquier lista" etiqueta="Lista" cambiar={setLs} /><Elegir v={sg} ops={cat.segmentos} vacio="Cualquier segmento" etiqueta="Segmento" cambiar={setSg} />
        <button type="button" className="btn primary" disabled={(!ls && !sg) || ocupado} onClick={() => { if (window.confirm("Empezarán a recibir la secuencia ahora. ¿Seguimos?")) void hacer(async () => `Han entrado ${nf(await meter(s.id, ls ? [ls] : [], sg || null))} personas`); }}>Meter</button></div>
        <small className="em-mut">Si eliges lista y segmento, entran quienes están en los dos.</small></>}</div>}
    <div className="em-fila"><select aria-label="Estado" value={estado} onChange={(e) => { setEstado(e.target.value); setPagina(0); setD(null); }}><option value="">Todas</option>{Object.entries(ESTADOS_INS).map(([k, x]) => <option key={k} value={k}>{x.t}</option>)}</select></div>
    {!d ? <p className="em-mut">Cargando…</p> : !d.total ? <p className="em-vacio">Nadie todavía.</p> : <>
      <div className="em-scroll"><table className="em-tabla"><thead><tr><th>Persona</th><th>Estado</th><th>Paso</th><th>Entró</th><th /></tr></thead><tbody>{d.filas.map((i) => <tr key={i.id}>
        <td><b>{i.contacto?.email}</b><small>{i.contacto?.nombre}</small></td><td><span className={"pill " + (ESTADOS_INS[i.estado]?.c ?? "")}>{ESTADOS_INS[i.estado]?.t ?? i.estado}</span>{i.error && <small>{i.error}</small>}</td>
        <td>{i.estado === "activo" && i.paso ? <>Paso {num.get(i.paso) ?? "–"}{i.espera && <small>sigue el {fecha(i.proximo_at)}</small>}</> : "–"}</td><td>{fecha(i.entro_at)}{i.evento_at && <small>evento: {fecha(i.evento_at)}</small>}</td>
        <td>{editor && i.estado === "activo" && <span className="em-acc"><button type="button" className="btn mini ghost" disabled={ocupado} onClick={() => hacer(async () => { await sacar(s.id, [i.id]); return "Ya no recibirá esta secuencia"; })}>Sacar</button></span>}</td></tr>)}</tbody></table></div>
      <div className="em-fila"><span className="em-mut">{nf(d.total)} personas</span><span className="sp" /><button type="button" className="btn mini" disabled={!pagina} onClick={() => setPagina(pagina - 1)}>← Anterior</button><button type="button" className="btn mini" disabled={(pagina + 1) * POR_PAGINA >= d.total} onClick={() => setPagina(pagina + 1)}>Siguiente →</button></div></>}
  </section>;
}
