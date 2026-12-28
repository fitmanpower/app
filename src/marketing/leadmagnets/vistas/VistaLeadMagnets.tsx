"use client";
// Marketing › Lead magnets: los que tienen página con sus métricas en vivo, las palabras clave que aún no la tienen y la biblioteca.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import { claveCta, fCorta, idLM, titulo } from "../../logica/contenido";
import { crear, apuntarTraida, generarDesdeContenido, pedirAlAgente, leerUno, leerEnlaces, leerMetricas, leerRecursos, leerTodos, pagina, porPalabra, suscribirRespuestas, type Enlace, type EntregaLista, type LM, type Metricas, type Recurso } from "../datos";
import { esReact } from "../medida";
import { TIPOS, afines, textoDe, type TipoLM } from "../motor";
import { EnlaceCorto } from "./EnlaceCorto";
import { PIDE_CONVERTIR } from "./Agente";
import { Recursos } from "./Recursos";
import { Traer } from "./Traer";

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "–");
const PREVIAS = 4;
type Nuevo = "" | "ia" | "traer" | "manual" | "contenido";

export function VistaLeadMagnets() {
  const { sesion, editor } = useMarketing();
  const eid = sesion.empresaId;
  const [ver, setVer] = useState<"lm" | "recursos">("lm");
  const [lista, setLista] = useState<LM[] | null>(null);
  const [metricas, setMetricas] = useState<Map<string, Metricas>>(new Map());
  const [enlaces, setEnlaces] = useState<Map<string, Enlace>>(new Map());
  const [recursos, setRecursos] = useState<Recurso[]>([]);
  const [error, setError] = useState("");
  const [nuevo, setNuevo] = useState<Nuevo>("");
  const [ctaNuevo, setCtaNuevo] = useState("");

  const leer = useCallback(() => Promise.all([leerTodos(eid), leerMetricas(eid), leerEnlaces(eid), leerRecursos(eid)])
    .then(([l, m, e, r]) => { setLista(l); setMetricas(m); setEnlaces(e); setRecursos(r); }, (e) => setError(String(e.message ?? e))), [eid]);
  useEffect(() => { void leer(); return suscribirRespuestas(eid, () => { leerMetricas(eid).then(setMetricas, () => {}); }); }, [eid, leer]);

  if (error) return <div className="empty">No se pudieron leer los lead magnets: {error}<br />Si se acaba de publicar, espera un par de minutos y recarga.</div>;
  if (!lista) return <div className="center">Cargando…</div>;
  const con = lista.filter((l) => l.tipo), sin = lista.filter((l) => !l.tipo && l.estado !== "No hace falta");
  const abrir = (k: Nuevo, cta = "") => { setCtaNuevo(cta); setNuevo(k); window.scrollTo({ top: 0 }); };

  return (
    <div className="lmg">
      <div className="bar">
        <h1>Lead magnets</h1><span className="sp" />
        <div className="seg" role="group" aria-label="Vista">
          <button type="button" aria-pressed={ver === "lm"} onClick={() => setVer("lm")}>Lead magnets</button>
          <button type="button" aria-pressed={ver === "recursos"} onClick={() => setVer("recursos")}>Casos y bloques</button>
        </div>
      </div>
      {ver === "recursos" ? <Recursos recursos={recursos} alCambiar={leer} /> : <>
        <div className="bar">
          {editor && <>
            <button type="button" className="btn primary" onClick={() => abrir("ia")}>✨ Crear con la IA</button>
            <button type="button" className="btn" onClick={() => abrir("traer")}>Traer un artefacto</button>
            <button type="button" className="btn" onClick={() => abrir("contenido")}>Generar desde contenido</button>
            <button type="button" className="btn ghost" onClick={() => abrir("manual")}>Hacerlo a mano</button>
          </>}
        </div>
        {nuevo === "ia" && <ConIA key={ctaNuevo} cta={ctaNuevo} onCerrar={() => setNuevo("")} />}
        {nuevo === "traer" && <TraerNuevo onCerrar={() => setNuevo("")} />}
        {nuevo === "manual" && <AMano key={ctaNuevo} cta={ctaNuevo} onCerrar={() => setNuevo("")} />}
        {nuevo === "contenido" && <DesdeContenido lista={lista} recursos={recursos} onCerrar={() => setNuevo("")} />}
        <div className="lmg-lista">
          {con.length ? con.map((l) => <Ficha key={l.id} lm={l} m={metricas.get(l.id)} enlace={enlaces.get(l.enlace_slug ?? "")} recursos={recursos} alCambiar={leer} />)
            : <div className="empty">Aún no hay ninguno. Crea el primero con «Crear con la IA».</div>}
        </div>
        {con.some((l) => l.publicado) && <Probador />}
        {sin.length > 0 && <>
          <h2>Palabras clave sin página propia</h2>
          <p className="sub">Vienen del calendario. Siguen funcionando como hasta ahora; si quieres, crea aquí su lead magnet.</p>
          <div className="late">
            {sin.map((l) => <div key={l.id} className="lr"><span className="t">{l.cta}{l.nombre ? ` · ${l.nombre}` : ""}</span><span className="meta">{l.estado || "Sin marcar"}</span>
              {editor && <button type="button" className="btn" onClick={() => abrir("ia", l.cta)}>Crear página</button>}</div>)}
          </div>
        </>}
      </>}
    </div>
  );
}

function Ficha({ lm, m, enlace, recursos, alCambiar }: { lm: LM; m?: Metricas; enlace?: Enlace; recursos: Recurso[]; alCambiar: () => void }) {
  const { aviso, lista, abrir } = useMarketing();
  const n = m?.respuestas ?? 0, v = m?.visitas ?? 0, medida = lm.tipo === "medida", t = TIPOS.find((x) => x.k === lm.tipo);
  // Las elegidas a mano y las que llevan esta palabra clave en el calendario.
  const piezas = lista.filter((p) => lm.pieza_ids.includes(p.id) || (p.estado !== "Descartado" && claveCta(p.cta) === lm.cta)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  const autorizados = recursos.filter((r) => r.categoria === "caso_exito" && r.activo && r.contenido.autorizado).length;
  const copiar = () => navigator.clipboard?.writeText(pagina(lm.slug!)).then(() => aviso("Enlace copiado"), () => aviso(pagina(lm.slug!)));
  return (
    <article className="lmg-ficha">
      <header>
        <div><b className="kw">{lm.cta}</b><span>{lm.nombre || lm.promesa}</span></div>
        <span className={"pill " + (lm.publicado ? "good" : "")}>{lm.publicado ? "Publicado" : "Sin publicar"}</span>
        <Link className="btn" href={`/marketing/lead-magnets/${lm.id}`}>Abrir</Link>
      </header>
      <dl className="lmg-num">
        <div><dt>Visitas</dt><dd>{v.toLocaleString("es-ES")}</dd><small>{m?.semana ? `${m.semana} en 7 días` : "ninguna en 7 días"}</small></div>
        {lm.tipo !== "pdf_directo" && lm.tipo !== "guia_interactiva" && <div><dt>Responden</dt><dd>{pct(n, v)}</dd><small>{n} personas</small></div>}
        <div><dt>Descargan el PDF</dt><dd>{pct(m?.pdf ?? 0, v)}</dd><small>{m?.pdf ?? 0} personas</small></div>
        <div><dt>Van a WhatsApp</dt><dd>{pct(m?.cta ?? 0, v)}</dd><small>{m?.cta ?? 0} personas</small></div>
      </dl>
      {n > 0 && lm.config.preguntas.filter((q) => q.tipo !== "numero").map((q) => {
        const top = (m?.top ?? []).filter((x) => x.p === q.id).slice(0, 5), escritas = (m?.top ?? []).filter((x) => x.p === `${q.id}_texto`).slice(0, 5);
        return top.length ? (
          <div key={q.id} className="lmg-top"><h3>{q.titulo}</h3>
            {top.map((x) => <div key={x.v}><span>{q.opciones.find((o) => o.id === x.v)?.t ?? (textoDe(q, { [q.id]: x.v }) || x.v)}</span><i><em style={{ width: `${(x.n / n) * 100}%` }} /></i><b>{pct(x.n, n)}</b></div>)}
            {escritas.length > 0 && <p className="meta">Han escrito: {escritas.map((x) => `${x.v} (${x.n})`).join(", ")}</p>}
          </div>) : null;
      })}
      {medida && n > 0 && [...new Set((m?.top ?? []).map((x) => x.p))].slice(0, 8).map((p) => <Barras key={p} titulo={legible(p)} filas={(m?.top ?? []).filter((x) => x.p === p).slice(0, 5)} n={n} />)}
      {medida && !!m?.clics.length && <Barras titulo="Botones que más se pulsan" filas={m.clics.slice(0, 5)} n={v} />}
      <div className="lmg-datos">
        <p><b>Página</b> <a href={`/lm/${lm.slug}${lm.publicado ? "" : "?prueba=1"}`} target="_blank" rel="noopener">/lm/{lm.slug}</a> <button type="button" className="btn ghost" onClick={copiar}>Copiar</button></p>
        <EnlaceCorto lm={lm} enlace={enlace} alCambiar={alCambiar} />
        <p><b>Tipo</b> {t?.ico} {t?.t}</p>
        <p><b>Piezas</b> {piezas.length ? <>{piezas.slice(0, PREVIAS).map((p) => <button key={p.id} type="button" className="lmg-pieza" onClick={() => abrir({ tipo: "ficha", id: p.id })}>{titulo(p)}{p.fecha ? ` · ${fCorta(p.fecha)}` : ""}</button>)}{piezas.length > PREVIAS && ` y ${piezas.length - PREVIAS} más`}</> : "ninguna todavía"}</p>
        {lm.config.casos.max > 0 && !medida && lm.tipo !== "pdf_directo" && !autorizados && <p className="fl warn lmg-hueco">Faltan casos de éxito autorizados: en la página se ve «Espacio reservado».</p>}
      </div>
    </article>
  );
}

/** Las páginas a medida guardan cada pregunta con una clave corta: «por_que_vuelves» → «Por que vuelves». */
const legible = (k: string) => { const t = k.replace(/_/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
const Barras = ({ titulo: t, filas, n }: { titulo: string; filas: { v: string; n: number }[]; n: number }) => (
  <div className="lmg-top"><h3>{t}</h3>{filas.map((x) => <div key={x.v}><span>{x.v}</span><i><em style={{ width: `${Math.min(100, (x.n / n) * 100)}%` }} /></i><b>{pct(x.n, n)}</b></div>)}</div>
);

/** Lo que se le cuenta al agente y la palabra clave. Al enviar ya está trabajando cuando se abre la ficha. */
function ConIA({ cta: inicial, onCerrar }: { cta: string; onCerrar: () => void }) {
  const { sesion } = useMarketing(), router = useRouter(), eid = sesion.empresaId;
  const [cta, setCta] = useState(inicial), [t, setT] = useState(""), [msg, setMsg] = useState(""), [yendo, setYendo] = useState(false);
  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault(); setYendo(true); setMsg("");
    try {
      const id = await crear(eid, { cta, tipo: "medida" }), lm = await leerUno(eid, id);
      // Si la IA falla al arrancar, la ficha ya existe: se abre igual y se pide allí.
      if (lm) await pedirAlAgente(eid, lm, t).catch(() => {});
      router.push(`/marketing/lead-magnets/${id}`);
    } catch (e) { setMsg((e as Error).message); setYendo(false); }
  };
  return (
    <form className="lmg-nuevo" onSubmit={enviar}>
      <h2>Crear con la IA</h2>
      <label className="f">Qué quieres crear<textarea autoFocus required rows={4} maxLength={8000} placeholder="Un test corto que diga por qué vuelves a empezar cada lunes, con un plan para mañana según lo que salga" value={t} onChange={(e) => setT(e.target.value)} /></label>
      <label className="f">Palabra clave<input type="text" required maxLength={40} value={cta} onChange={(e) => setCta(e.target.value.toUpperCase())} /></label>
      <div className="bar"><button type="submit" className="btn primary" disabled={yendo || !cta.trim() || !t.trim()}>{yendo ? "Empezando…" : "Crear"}</button><button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button><span className="err" role="alert">{msg}</span></div>
      <p className="meta">La primera versión tarda uno o dos minutos. Luego la cambias hablando con el agente. Se crea sin publicar.</p>
    </form>
  );
}
function TraerNuevo({ onCerrar }: { onCerrar: () => void }) {
  const { sesion } = useMarketing(), router = useRouter(), eid = sesion.empresaId, [cta, setCta] = useState("");
  const traer = async (html: string) => {
    const id = await crear(eid, { cta, tipo: "medida", html });
    await apuntarTraida(eid, id, html);
    const lm = esReact(html) ? await leerUno(eid, id) : null;
    if (lm) await pedirAlAgente(eid, lm, PIDE_CONVERTIR).catch(() => {});
    router.push(`/marketing/lead-magnets/${id}`);
  };
  return (
    <div className="lmg-nuevo">
      <h2>Traer un artefacto</h2>
      <Traer onTraer={traer} boton="Crear con esta página"><label className="f">Palabra clave<input type="text" autoFocus required maxLength={40} value={cta} onChange={(e) => setCta(e.target.value.toUpperCase())} /></label></Traer>
      <div className="bar"><button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button><span className="meta">Se crea sin publicar.</span></div>
    </div>
  );
}

/** «A medida» no sale aquí: se crea con la IA o trayendo un artefacto. */
function Tipos({ valor, onCambiar }: { valor: TipoLM; onCambiar: (t: TipoLM) => void }) {
  return <div className="lmg-tipos" role="group" aria-label="Tipo">{TIPOS.filter((t) => t.k !== "medida").map((t) => (
    <button key={t.k} type="button" aria-pressed={valor === t.k} onClick={() => onCambiar(t.k)}><b>{t.ico} {t.t}</b><span>{t.d}</span></button>))}</div>;
}

function AMano({ cta: inicial, onCerrar }: { cta: string; onCerrar: () => void }) {
  const { sesion } = useMarketing(), router = useRouter();
  const [cta, setCta] = useState(inicial), [tipo, setTipo] = useState<TipoLM>("hibrido_2_pasos");
  const [msg, setMsg] = useState(""), [yendo, setYendo] = useState(false);
  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault(); setYendo(true); setMsg("");
    try { router.push(`/marketing/lead-magnets/${await crear(sesion.empresaId, { cta, tipo })}`); } catch (e) { setMsg((e as Error).message); setYendo(false); }
  };
  return (
    <form className="lmg-nuevo" onSubmit={enviar}>
      <h2>Hacerlo a mano</h2>
      <label className="f">Palabra clave<input type="text" autoFocus required maxLength={40} value={cta} onChange={(e) => setCta(e.target.value.toUpperCase())} /></label>
      <Tipos valor={tipo} onCambiar={setTipo} />
      <div className="bar"><button type="submit" className="btn primary" disabled={yendo || !cta.trim()}>{yendo ? "Creando…" : "Crear"}</button><button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button><span className="err" role="alert">{msg}</span></div>
      <p className="meta">Se crea sin publicar.</p>
    </form>
  );
}

function DesdeContenido({ lista: lms, recursos, onCerrar }: { lista: LM[]; recursos: Recurso[]; onCerrar: () => void }) {
  const { sesion, lista } = useMarketing(), router = useRouter();
  const [q, setQ] = useState(""), [id, setId] = useState(""), [tipo, setTipo] = useState<TipoLM>("hibrido_2_pasos"), [cta, setCta] = useState("");
  const [msg, setMsg] = useState(""), [yendo, setYendo] = useState(false);
  const piezas = useMemo(() => {
    const t = q.trim().toLowerCase();
    return lista.filter((p) => p.estado !== "Descartado" && (p.titulo || p.guion) && (!t || `${p.titulo} ${p.tema} ${p.cta}`.toLowerCase().includes(t)))
      .sort((a, b) => Number(!!b.guion) - Number(!!a.guion) || String(b.fecha).localeCompare(String(a.fecha))).slice(0, 40);
  }, [lista, q]);
  const p = lista.find((x) => x.id === id);
  const casos = p ? afines(recursos.filter((r) => r.categoria === "caso_exito" && r.activo && r.contenido.autorizado), [p.titulo, p.tema, p.cta, p.guion].filter(Boolean).join(" ")) : [];
  const ocupada = !!lms.find((l) => l.id === idLM(claveCta(cta)) && l.tipo);
  const generar = async () => {
    setYendo(true); setMsg("");
    try {
      const g = await generarDesdeContenido(sesion.empresaId, id, tipo);
      router.push(`/marketing/lead-magnets/${await crear(sesion.empresaId, { ...g, cta, entrega_cfg: { ...g.entrega_cfg, palabra_clave: claveCta(cta) }, pieza_ids: [id], origen: "auto_contenido" })}`);
    } catch (e) { setMsg((e as Error).message); setYendo(false); }
  };
  return (
    <div className="lmg-nuevo">
      <h2>Generar desde contenido</h2>
      <p className="sub">Elige una pieza del calendario. La IA lee su título, tema, palabra clave y guion, y prepara el lead magnet sin publicarlo.</p>
      <label className="f">Buscar pieza<input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="lmg-piezas" role="group" aria-label="Piezas">
        {piezas.map((x) => <button key={x.id} type="button" aria-pressed={x.id === id} onClick={() => { setId(x.id); setCta(claveCta(x.cta)); }}>
          <b>{titulo(x)}</b><span>{[x.cta, x.tema, fCorta(x.fecha), x.guion ? "con guion" : "sin guion"].filter(Boolean).join(" · ")}</span></button>)}
        {!piezas.length && <p className="meta">Ninguna pieza coincide.</p>}
      </div>
      {p && <>
        <label className="f">Palabra clave<input type="text" maxLength={40} value={cta} onChange={(e) => setCta(e.target.value.toUpperCase())} /></label>
        <Tipos valor={tipo} onCambiar={setTipo} />
        <p className="meta">{casos.length ? `Casos de éxito que mejor encajan: ${casos.map((c) => c.contenido.nombre || c.titulo).join(", ")}.` : "No hay casos de éxito autorizados en la biblioteca: se dejará su hueco."}</p>
      </>}
      <div className="bar"><button type="button" className="btn primary" disabled={!p || !cta.trim() || ocupada || yendo} onClick={generar}>{yendo ? "Generando… (hasta un minuto)" : "Generar"}</button>
        <button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button><span className="err" role="alert">{ocupada ? `${claveCta(cta)} ya tiene su lead magnet.` : msg}</span></div>
    </div>
  );
}

/** Lo mismo que recibirá quien pregunte por una palabra clave (ZeroChats hoy, nuestra IA después). */
function Probador() {
  const { sesion } = useMarketing();
  const [t, setT] = useState(""), [r, setR] = useState<EntregaLista | null | undefined>(undefined), [msg, setMsg] = useState("");
  const buscar = async (ev: React.FormEvent) => { ev.preventDefault(); setMsg(""); try { setR(await porPalabra(sesion.empresaId, t)); } catch (e) { setMsg((e as Error).message); } };
  return (
    <details className="box">
      <summary>¿Qué se envía al escribir una palabra clave?</summary>
      <form className="bar" style={{ marginTop: 10 }} onSubmit={buscar}><input type="text" aria-label="Palabra clave" value={t} onChange={(e) => { setT(e.target.value); setR(undefined); }} /><button type="submit" className="btn" disabled={!t.trim()}>Comprobar</button><span className="err" role="alert">{msg}</span></form>
      {r === null && <p>No hay ningún lead magnet publicado con esa palabra.</p>}
      {r && <><p style={{ whiteSpace: "pre-line" }}>{r.mensaje_envio || "Sin mensaje de envío: escríbelo en su ficha."}</p>
        <p className="meta">Lo envía {r.proveedor === "ia_interna" ? "nuestra IA" : "ZeroChats"}. {r.enlace_al_dia ? "El enlace corto lleva a la página nueva." : r.enlace_destino ? `El enlace corto lleva todavía a ${r.enlace_destino}` : "Sin enlace corto: se usa la página."}</p></>}
    </details>
  );
}
