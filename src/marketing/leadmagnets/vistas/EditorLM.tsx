"use client";
// Ficha de un lead magnet: promesa, preguntas, resultado, casos, WhatsApp, PDF, envío y piezas. Se guarda con el botón; lo publicado cambia al guardar.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import { claveCta, fCorta, titulo } from "../../logica/contenido";
import { CATEGORIAS, apuntarTraida, borrar, corto, esCaso, guardar, leerEnlaces, leerRecursos, leerUno, apuntarEnlace, usable, type Enlace, type LM, type Recurso, type Turno } from "../datos";
import { errorFormula } from "../calculo";
import { avisosMedida, esReact, MAX_HTML } from "../medida";
import { TIPOS, afines, avisosCopy, claveDe, configVacia, datosCaso, faltaPara, revisarCopy, slugDe, type Bloque, type Config, type Contenido, type Pregunta, type TipoLM } from "../motor";
import { refrescarLM } from "../acciones";
import { Agente } from "./Agente";
import { EnlaceCorto } from "./EnlaceCorto";
import { Traer } from "./Traer";

const mover = <T,>(a: T[], i: number, d: number): T[] => { const b = [...a], j = i + d; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b; };
const cambiar = <T,>(a: T[], i: number, x: Partial<T>): T[] => a.map((y, n) => (n === i ? { ...y, ...x } : y));
const quitar = <T,>(a: T[], i: number): T[] => a.filter((_, n) => n !== i);

export function EditorLM({ id }: { id: string }) {
  const { sesion, editor, aviso } = useMarketing(), eid = sesion.empresaId;
  const [lm, setLm] = useState<LM | null | "no">(null), [recursos, setRecursos] = useState<Recurso[]>([]), [enlaces, setEnlaces] = useState<Map<string, Enlace>>(new Map());
  const [error, setError] = useState("");
  const leerE = useCallback(() => leerEnlaces(eid).then(setEnlaces, () => {}), [eid]);
  useEffect(() => {
    Promise.all([leerUno(eid, id), leerRecursos(eid)]).then(([l, r]) => { setLm(l?.tipo ? l : "no"); setRecursos(r); }, (e) => setError(String(e.message ?? e)));
    void leerE();
  }, [eid, id, leerE]);
  if (error) return <div className="empty">No se pudo leer: {error}</div>;
  if (!lm) return <div className="center">Cargando…</div>;
  if (lm === "no") return <div className="empty">Este lead magnet no existe. <Link href="/marketing/lead-magnets">Volver a la lista</Link></div>;
  return <Ficha key={lm.id} inicial={lm} recursos={recursos} enlaces={enlaces} leerEnlacesDeNuevo={leerE} editor={editor} aviso={aviso} eid={eid} />;
}

function Ficha({ inicial, recursos, enlaces, leerEnlacesDeNuevo, editor, aviso, eid }: { inicial: LM; recursos: Recurso[]; enlaces: Map<string, Enlace>; leerEnlacesDeNuevo: () => void; editor: boolean; aviso: (t: string) => void; eid: string }) {
  const router = useRouter();
  const [g, setG] = useState(inicial), [f, setF] = useState(inicial), [msg, setMsg] = useState(""), [yendo, setYendo] = useState(false), [seguro, setSeguro] = useState(false), [vez, setVez] = useState(0);
  const tipo = f.tipo as TipoLM, medida = tipo === "medida", c = f.config, sinGuardar = JSON.stringify(f) !== JSON.stringify(g);
  const set = (x: Partial<LM>) => { setF((y) => ({ ...y, ...x })); setMsg(""); };
  const setC = (x: Partial<Config>) => set({ config: { ...c, ...x } });
  const setE = (x: Partial<LM["entrega_cfg"]>) => set({ entrega_cfg: { ...f.entrega_cfg, ...x } });
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (sinGuardar) e.preventDefault(); }; window.addEventListener("beforeunload", h); return () => window.removeEventListener("beforeunload", h); }, [sinGuardar]);

  const falta = [...faltaPara(tipo, f.promesa, f.slug ?? "", c, f.html), ...(medida && esReact(f.html) ? ["Falta que la IA convierta el artefacto."] : []), ...(c.calculos ?? []).flatMap((k) => { const e = errorFormula(c, k.id, k.f); return e ? [`Fórmula ${k.id}: ${e}.`] : []; })];
  const copy = useMemo(() => [...new Set([...avisosCopy(c, f.promesa, f.entrega_cfg), ...(medida ? avisosMedida(f.html, revisarCopy) : [])])], [c, f.promesa, f.entrega_cfg, f.html, medida]);
  /** Pone en el editor una versión del agente. Se guarda con el botón, como cualquier otro cambio. */
  const usar = (t: Turno) => {
    const x = t.cambios ?? {};
    set({
      ...(t.html ? { html: t.html } : {}), ...(x.config ? { config: x.config } : {}), ...(x.nombre ? { nombre: x.nombre } : {}), ...(x.promesa ? { promesa: x.promesa } : {}),
      entrega_cfg: { ...f.entrega_cfg, ...(x.mensaje_envio ? { mensaje_envio: x.mensaje_envio } : {}), ...(x.instrucciones_ia ? { instrucciones_ia: x.instrucciones_ia } : {}) },
    });
  };

  const salvar = async (publicado: boolean) => {
    if (publicado && falta.length) { setMsg("Para publicar: " + falta.join(" ")); return; }
    setYendo(true); setMsg("Guardando…");
    const slug = f.slug || null, enlace_slug = f.enlace_slug || null;
    const cambios: Partial<LM> = {
      nombre: f.nombre.trim(), slug, enlace_slug, tipo, promesa: f.promesa.trim(), config: c, html: f.html, pieza_ids: f.pieza_ids, entrega_cfg: f.entrega_cfg, publicado,
      caso_ids: f.caso_ids.filter((i) => recursos.some((r) => r.id === i && r.contenido.autorizado)),
      ...(publicado ? { estado: "Listo", link: f.link || (enlace_slug ? corto(enlace_slug) : "") } : {}),
    };
    try {
      await guardar(eid, f.id, cambios);
      const n = { ...f, ...cambios };
      setF(n); setG(n); setMsg("Guardado.");
      void refrescarLM([...new Set([slug, g.slug])].filter((s): s is string => !!s)).catch(() => {});
      // Un enlace corto que aún no existe se crea solo al publicar. Si ya existe y lleva a otro sitio, se ofrece abajo y decide la persona.
      if (publicado && slug && enlace_slug && !enlaces.has(enlace_slug)) await apuntarEnlace(eid, n).then(() => { aviso(`Creado el enlace corto /l/${enlace_slug}`); leerEnlacesDeNuevo(); }, (e) => setMsg("Guardado, pero el enlace corto no: " + (e as Error).message));
    } catch (e) { setMsg("No se guardó: " + (e as Error).message); }
    setYendo(false);
  };
  const eliminar = async () => {
    if (!seguro) { setSeguro(true); return; }
    try { await borrar(eid, f.id); router.push("/marketing/lead-magnets"); } catch (e) { setMsg("No se borró: " + (e as Error).message); }
  };

  return (
    <>
    <fieldset className="lmg lmg-ed" disabled={!editor}>
      <Link href="/marketing/lead-magnets" className="meta">‹ Lead magnets</Link>
      <div className="lmg-cab">
        <h1>{f.cta}</h1><span className={"pill " + (g.publicado ? "good" : "")}>{g.publicado ? "Publicado" : "Sin publicar"}</span><span className="sp" />
        <span className="meta" aria-live="polite">{msg || (sinGuardar ? "Cambios sin guardar" : "")}</span>
        <a className="btn" href={`/lm/${g.slug}?prueba=1`} target="_blank" rel="noopener" title="Enseña lo último guardado y no cuenta en las métricas">Vista previa</a>
        <button type="button" className="btn" disabled={yendo || !sinGuardar} onClick={() => salvar(g.publicado)}>Guardar</button>
        <button type="button" className={"btn" + (g.publicado ? "" : " primary")} disabled={yendo} onClick={() => salvar(!g.publicado)}>{g.publicado ? "Despublicar" : "Publicar"}</button>
      </div>
      {copy.length > 0 && <p className="alert">Revisa los textos: {copy.join("; ")}</p>}
      {falta.length > 0 && <p className="alert">Falta para publicar: {falta.join(" ")}</p>}

      <Agente key={vez} f={f} eid={eid} editor={editor} recursos={recursos} onUsar={usar} />

      <section><h2>Lo básico</h2>
        <div className="grid">
          <label className="f w3">Promesa: qué consigue, en una frase<textarea rows={2} value={f.promesa} onChange={(e) => set({ promesa: e.target.value })} /></label>
          <label className="f">Nombre (sale al compartir el enlace)<input type="text" value={f.nombre} onChange={(e) => set({ nombre: e.target.value })} /></label>
          <label className="f">Página: /lm/<input type="text" value={f.slug ?? ""} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} onBlur={() => set({ slug: slugDe(f.slug ?? "") })} /></label>
          <label className="f">Enlace corto: /l/<input type="text" value={f.enlace_slug ?? ""} onChange={(e) => set({ enlace_slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) })} /></label>
          {!medida && <label className="f">Tipo<select value={tipo} onChange={(e) => { const t = e.target.value as TipoLM; set({ tipo: t, ...(c.preguntas.length || c.resultado.bloques.some((b) => b.texto) ? {} : { config: configVacia(t) }) }); }}>{TIPOS.filter((t) => t.k !== "medida").map((t) => <option key={t.k} value={t.k}>{t.t}</option>)}</select></label>}
        </div>
        <EnlaceCorto lm={g} enlace={enlaces.get(g.enlace_slug ?? "")} alCambiar={leerEnlacesDeNuevo} />
      </section>

      {!medida && tipo !== "pdf_directo" && tipo !== "guia_interactiva" && <Preguntas tipo={tipo} c={c} setC={setC} />}
      {tipo === "calculadora" && <Formulas c={c} setC={setC} />}
      {!medida && tipo !== "pdf_directo" && <ResultadoEd tipo={tipo} c={c} setC={setC} recursos={recursos} />}
      {tipo === "pdf_directo" && <section><h2>Texto debajo de la promesa</h2><textarea aria-label="Texto debajo de la promesa" rows={3} value={c.resultado.intro ?? ""} onChange={(e) => setC({ resultado: { ...c.resultado, intro: e.target.value } })} /></section>}
      <CasosEd f={f} set={set} setC={setC} recursos={recursos} />

      {medida ? <section><h2>WhatsApp</h2>
        <div className="grid">
          <label className="f">Número, con prefijo<input type="text" inputMode="tel" value={c.whatsapp.numero} onChange={(e) => setC({ whatsapp: { ...c.whatsapp, numero: e.target.value.replace(/\D/g, "") } })} /></label>
          <label className="f w3">Mensaje, si la página no pone otro<textarea rows={2} value={c.whatsapp.mensaje} onChange={(e) => setC({ whatsapp: { ...c.whatsapp, mensaje: e.target.value } })} /></label>
        </div>
      </section> : <section><h2>WhatsApp y PDF</h2>
        <div className="grid">
          <label className="f w3">Frase antes de los botones<textarea rows={2} value={c.whatsapp.texto ?? ""} onChange={(e) => setC({ whatsapp: { ...c.whatsapp, texto: e.target.value } })} /></label>
          <label className="f w3">Mensaje que llega ya escrito<textarea rows={2} value={c.whatsapp.mensaje} onChange={(e) => setC({ whatsapp: { ...c.whatsapp, mensaje: e.target.value } })} /></label>
          <label className="f">Botón de WhatsApp<input type="text" value={c.whatsapp.boton} onChange={(e) => setC({ whatsapp: { ...c.whatsapp, boton: e.target.value } })} /></label>
          <label className="f">Número, con prefijo<input type="text" inputMode="tel" value={c.whatsapp.numero} onChange={(e) => setC({ whatsapp: { ...c.whatsapp, numero: e.target.value.replace(/\D/g, "") } })} /></label>
          <label className="f">Botón del PDF<input type="text" value={c.pdf.boton} onChange={(e) => setC({ pdf: { ...c.pdf, boton: e.target.value } })} /></label>
          <label className="f">Título del PDF<input type="text" value={c.pdf.titulo ?? ""} onChange={(e) => setC({ pdf: { ...c.pdf, titulo: e.target.value } })} /></label>
          <label className="f">{tipo === "pdf_directo" ? "Enlace del PDF" : "PDF ya hecho (vacío: se crea con su resultado)"}<input type="url" placeholder="https://…" value={c.pdf.url ?? ""} onChange={(e) => setC({ pdf: { ...c.pdf, url: e.target.value.trim() } })} /></label>
        </div>
        <label className="ck"><input type="checkbox" checked={c.pdf.activo} onChange={(e) => setC({ pdf: { ...c.pdf, activo: e.target.checked } })} /> Ofrecer el PDF</label>
      </section>}

      <section><h2>Envío</h2>
        <div className="grid">
          <label className="f">Quién lo envía<select value={f.entrega_cfg.proveedor} onChange={(e) => setE({ proveedor: e.target.value as "zerochats" })}><option value="zerochats">ZeroChats</option><option value="ia_interna">Nuestra IA (en preparación)</option></select></label>
          <label className="f">Palabra clave que lo pide<input type="text" value={f.entrega_cfg.palabra_clave} onChange={(e) => setE({ palabra_clave: e.target.value.toUpperCase() })} /></label>
          <label className="f w3">Mensaje de envío. {"{{enlace}}"} se cambia por el enlace corto<textarea rows={3} value={f.entrega_cfg.mensaje_envio} onChange={(e) => setE({ mensaje_envio: e.target.value })} /></label>
          <label className="f w3">Instrucciones para la IA<textarea rows={4} value={f.entrega_cfg.instrucciones_ia} onChange={(e) => setE({ instrucciones_ia: e.target.value })} /></label>
        </div>
        <label className="ck"><input type="checkbox" checked={f.entrega_cfg.auto_publicar} onChange={(e) => setE({ auto_publicar: e.target.checked })} /> Permitir que se publique solo cuando la automatización esté activa (hoy no hace nada)</label>
      </section>

      <Piezas f={f} set={set} />
      <section className="bar">
        <button type="button" className="btn danger" onClick={eliminar}>{seguro ? `¿Seguro? Se borran también sus respuestas y ${f.cta} deja de estar en el calendario` : "Eliminar lead magnet"}</button>
        {seguro && <button type="button" className="btn ghost" onClick={() => setSeguro(false)}>No</button>}
      </section>
    </fieldset>
    {medida && editor && <section className="lmg lmg-fuera">
      <details className="box"><summary>Traer un artefacto</summary><Traer onTraer={async (html) => { await apuntarTraida(eid, f.id, html); set({ html }); setVez((n) => n + 1); window.scrollTo({ top: 0 }); }}><p className="sub">Sustituye la página que ves. Las versiones que hizo el agente siguen en el chat.</p></Traer></details>
      <details className="box"><summary>Ver el código</summary><textarea aria-label="Código de la página" rows={16} spellCheck={false} maxLength={MAX_HTML} value={f.html} onChange={(e) => set({ html: e.target.value })} /></details>
    </section>}
    </>
  );
}

const Orden = ({ i, n, onMover, onQuitar }: { i: number; n: number; onMover: (d: number) => void; onQuitar: () => void }) => (
  <span className="lmg-orden"><button type="button" aria-label="Subir" disabled={!i} onClick={() => onMover(-1)}>↑</button><button type="button" aria-label="Bajar" disabled={i === n - 1} onClick={() => onMover(1)}>↓</button><button type="button" aria-label="Quitar" onClick={onQuitar}>✕</button></span>
);
type PC = { c: Config; setC: (x: Partial<Config>) => void };

function Preguntas({ tipo, c, setC }: PC & { tipo: TipoLM }) {
  const qs = c.preguntas, setQ = (i: number, x: Partial<Pregunta>) => setC({ preguntas: cambiar(qs, i, x) });
  const nueva = () => {
    const id = claveDe(tipo === "calculadora" ? "dato" : "pregunta", qs.map((q) => q.id));
    setC({ preguntas: [...qs, tipo === "calculadora" ? { id, titulo: "Dato nuevo", tipo: "numero", opciones: [] } : { id, titulo: "Pregunta nueva", opciones: [{ id: "opcion_1", t: "Opción 1" }, { id: "opcion_2", t: "Opción 2" }] }] });
  };
  return (
    <section><h2>Preguntas</h2>
      {qs.map((q, i) => (
        <div key={q.id} className="lmg-caja">
          <div className="lmg-fila"><input type="text" aria-label={`Pregunta ${i + 1}`} value={q.titulo} onChange={(e) => setQ(i, { titulo: e.target.value })} /><Orden i={i} n={qs.length} onMover={(d) => setC({ preguntas: mover(qs, i, d) })} onQuitar={() => setC({ preguntas: quitar(qs, i) })} /></div>
          <p className="meta">Para usar la respuesta en un texto escribe <code>{`{{${q.id}}}`}</code></p>
          {q.tipo === "numero" ? (
            <div className="grid">
              <label className="f">Unidad<input type="text" value={q.unidad ?? ""} onChange={(e) => setQ(i, { unidad: e.target.value })} /></label>
              {(["min", "max"] as const).map((k) => <label key={k} className="f">{k === "min" ? "Mínimo" : "Máximo"}<input type="number" value={q[k] ?? ""} onChange={(e) => setQ(i, { [k]: e.target.value === "" ? undefined : Number(e.target.value) })} /></label>)}
            </div>
          ) : <>
            {q.opciones.map((o, j) => {
              const setO = (x: Partial<typeof o>) => setQ(i, { opciones: cambiar(q.opciones, j, x) });
              return (
                <div key={o.id} className="lmg-op">
                  <input type="text" aria-label="Icono" className="ico" value={o.ico ?? ""} onChange={(e) => setO({ ico: e.target.value })} />
                  <input type="text" aria-label="Opción" value={o.t} onChange={(e) => setO({ t: e.target.value })} />
                  <input type="text" aria-label="Cómo se escribe dentro de una frase" placeholder="en una frase: chocolate" value={o.texto ?? ""} onChange={(e) => setO({ texto: e.target.value })} />
                  {tipo === "quiz_diagnostico" && <input type="text" aria-label="Perfil al que suma" placeholder="perfil" value={o.perfil ?? ""} onChange={(e) => setO({ perfil: slugDe(e.target.value).replace(/-/g, "_") })} />}
                  <label className="ck"><input type="checkbox" checked={!!o.libre} onChange={(e) => setO({ libre: e.target.checked || undefined })} /> escribe</label>
                  <Orden i={j} n={q.opciones.length} onMover={(d) => setQ(i, { opciones: mover(q.opciones, j, d) })} onQuitar={() => setQ(i, { opciones: quitar(q.opciones, j) })} />
                </div>);
            })}
            <button type="button" className="btn ghost" onClick={() => setQ(i, { opciones: [...q.opciones, { id: claveDe("opcion", q.opciones.map((o) => o.id)), t: "Opción nueva" }] })}>+ Opción</button>
          </>}
        </div>
      ))}
      {(tipo !== "hibrido_2_pasos" || qs.length < 2) && <button type="button" className="btn" onClick={nueva}>+ Pregunta</button>}
    </section>
  );
}

function Formulas({ c, setC }: PC) {
  const ks = c.calculos ?? [], nums = c.preguntas.filter((q) => q.tipo === "numero");
  return (
    <section><h2>Fórmulas</h2>
      <p className="sub">Usa los datos con + − * / y paréntesis: {nums.map((q) => q.id).join(", ") || "añade antes algún dato"}. El resultado se escribe en los textos con su nombre entre llaves.</p>
      {ks.map((k, i) => <div key={i} className="lmg-op"><input type="text" aria-label="Nombre" value={k.id} onChange={(e) => setC({ calculos: cambiar(ks, i, { id: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") }) })} />
        <input type="text" aria-label="Fórmula" placeholder="dato_1 / 7" value={k.f} onChange={(e) => setC({ calculos: cambiar(ks, i, { f: e.target.value }) })} /><Orden i={i} n={ks.length} onMover={(d) => setC({ calculos: mover(ks, i, d) })} onQuitar={() => setC({ calculos: quitar(ks, i) })} /></div>)}
      <button type="button" className="btn" onClick={() => setC({ calculos: [...ks, { id: claveDe("resultado", ks.map((k) => k.id)), f: "" }] })}>+ Fórmula</button>
    </section>
  );
}

/** Título, texto y puntos («Título | detalle», uno por línea). */
function ContenidoEd({ x, onCambiar, hueco }: { x: Contenido; onCambiar: (c: Contenido) => void; hueco?: string }) {
  const [ps, setPs] = useState(() => (x.puntos ?? []).map((p) => (p.t ? `${p.t} | ${p.d}` : p.d)).join("\n"));
  return (
    <div className="lmg-cont">
      <input type="text" aria-label="Título" placeholder={hueco || "Título"} value={x.titulo ?? ""} onChange={(e) => onCambiar({ ...x, titulo: e.target.value || undefined })} />
      <textarea aria-label="Texto" placeholder="Texto" rows={x.texto ? 4 : 2} value={x.texto ?? ""} onChange={(e) => onCambiar({ ...x, texto: e.target.value || undefined })} />
      <textarea aria-label="Puntos, uno por línea" placeholder="Puntos, uno por línea: Desayuno | lo de siempre" rows={ps ? 4 : 1} value={ps} onChange={(e) => {
        setPs(e.target.value);
        const puntos = e.target.value.split("\n").filter((l) => l.trim()).map((l) => { const i = l.indexOf("|"); return i < 0 ? { t: "", d: l.trim() } : { t: l.slice(0, i).trim(), d: l.slice(i + 1).trim() }; });
        onCambiar({ ...x, puntos: puntos.length ? puntos : undefined });
      }} />
    </div>
  );
}

function ResultadoEd({ tipo, c, setC, recursos }: PC & { tipo: TipoLM; recursos: Recurso[] }) {
  const r = c.resultado, bs = r.bloques, setR = (x: Partial<Config["resultado"]>) => setC({ resultado: { ...r, ...x } }), setB = (i: number, x: Partial<Bloque>) => setR({ bloques: cambiar(bs, i, x) });
  const elegibles = c.preguntas.filter((q) => q.tipo !== "numero"), perfiles = [...new Set(elegibles.flatMap((q) => q.opciones.map((o) => o.perfil)).filter((p): p is string => !!p))];
  const casosDe = (s: string) => (s === "_perfil" ? perfiles.map((p) => ({ id: p, t: p })) : elegibles.find((q) => q.id === s)?.opciones ?? []);
  const extra = recursos.filter((x) => !esCaso(x) && x.activo), ids = c.recurso_ids ?? [];
  return (
    <section><h2>{tipo === "guia_interactiva" ? "Pasos de la guía" : "Resultado"}</h2>
      <div className="grid">
        <label className="f w3">Título<input type="text" value={r.titulo} onChange={(e) => setR({ titulo: e.target.value })} /></label>
        <label className="f w3">Introducción<textarea rows={2} value={r.intro ?? ""} onChange={(e) => setR({ intro: e.target.value })} /></label>
      </div>
      {bs.map((b, i) => (
        <div key={b.id} className="lmg-caja">
          <div className="lmg-fila">
            {(elegibles.length > 0 || b.segun) && <label className="ck">Cambia según<select value={b.segun ?? ""} onChange={(e) => setB(i, e.target.value ? { segun: e.target.value, variantes: b.segun === e.target.value ? b.variantes : {} } : { segun: undefined, variantes: undefined })}>
              <option value="">nada, igual para todos</option>{elegibles.map((q) => <option key={q.id} value={q.id}>{q.titulo}</option>)}{perfiles.length > 0 && <option value="_perfil">el perfil que sale</option>}</select></label>}
            <label className="ck">Aspecto<select value={b.estilo ?? "normal"} onChange={(e) => setB(i, { estilo: e.target.value as Bloque["estilo"] })}><option value="normal">Normal</option><option value="destacado">Destacado</option><option value="conciencia">Fondo negro</option></select></label>
            <span className="sp" /><Orden i={i} n={bs.length} onMover={(d) => setR({ bloques: mover(bs, i, d) })} onQuitar={() => setR({ bloques: quitar(bs, i) })} />
          </div>
          <ContenidoEd x={b} onCambiar={(x) => setB(i, { titulo: x.titulo, texto: x.texto, puntos: x.puntos })} />
          {b.segun && casosDe(b.segun).map((o) => (
            <details key={b.segun + o.id} className="box"><summary>Si responde «{o.t}»{b.variantes?.[o.id]?.texto || b.variantes?.[o.id]?.puntos ? "" : " (vacío)"}</summary>
              <ContenidoEd hueco={b.titulo ? `Título (si no, «${b.titulo}»)` : "Título"} x={b.variantes?.[o.id] ?? {}} onCambiar={(x) => setB(i, { variantes: { ...b.variantes, [o.id]: x } })} /></details>
          ))}
        </div>
      ))}
      <button type="button" className="btn" onClick={() => setR({ bloques: [...bs, { id: claveDe("bloque", bs.map((b) => b.id)), titulo: "" }] })}>+ Bloque</button>
      {extra.length > 0 && tipo !== "guia_interactiva" && <div className="lmg-elegir"><h3>Añadir al final, de la biblioteca</h3>
        {extra.map((x) => <label key={x.id} className="ck"><input type="checkbox" checked={ids.includes(x.id)} onChange={(e) => setC({ recurso_ids: e.target.checked ? [...ids, x.id] : ids.filter((k) => k !== x.id) })} /> {x.titulo} <span className="meta">{CATEGORIAS.find((k) => k.k === x.categoria)?.t}</span></label>)}</div>}
    </section>
  );
}

function CasosEd({ f, set, setC, recursos }: { f: LM; set: (x: Partial<LM>) => void; setC: PC["setC"]; recursos: Recurso[] }) {
  const k = f.config.casos, casos = recursos.filter(esCaso), ok = casos.filter(usable), orden = afines(ok, [f.promesa, f.cta, f.nombre].join(" "), 99), no = casos.length - ok.length;
  return (
    <section><h2>Casos de éxito</h2>
      <div className="grid">
        <label className="f">Título<input type="text" value={k.titulo} onChange={(e) => setC({ casos: { ...k, titulo: e.target.value } })} /></label>
        <label className="f">Cuántos se enseñan<select value={k.max} onChange={(e) => setC({ casos: { ...k, max: Number(e.target.value) } })}>{[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n || "Ninguno"}</option>)}</select></label>
      </div>
      <label className="ck"><input type="checkbox" checked={!!k.auto} onChange={(e) => setC({ casos: { ...k, auto: e.target.checked } })} /> Completar con los últimos casos autorizados si no elijo suficientes</label>
      <div className="lmg-elegir">
        {orden.map((r) => <label key={r.id} className="ck"><input type="checkbox" checked={f.caso_ids.includes(r.id)} onChange={(e) => set({ caso_ids: e.target.checked ? [...f.caso_ids, r.id] : f.caso_ids.filter((i) => i !== r.id) })} /> {datosCaso({ ...r.contenido, nombre: r.contenido.nombre || r.titulo })}</label>)}
        {!orden.length && <p className="meta">No hay casos autorizados. Añádelos en Lead magnets, pestaña «Casos y bloques». Mientras, en la página se ve «Espacio reservado».</p>}
        {no > 0 && <p className="meta">{no} sin permiso o desactivados: no se pueden elegir.</p>}
      </div>
    </section>
  );
}

function Piezas({ f, set }: { f: LM; set: (x: Partial<LM>) => void }) {
  const { lista } = useMarketing(), [q, setQ] = useState("");
  const suyas = lista.filter((p) => f.pieza_ids.includes(p.id));
  const otras = useMemo(() => {
    const t = q.trim().toLowerCase();
    return lista.filter((p) => !f.pieza_ids.includes(p.id) && p.estado !== "Descartado" && p.titulo && (t ? `${p.titulo} ${p.cta} ${p.tema}`.toLowerCase().includes(t) : claveCta(p.cta) === f.cta))
      .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 15);
  }, [lista, q, f.pieza_ids, f.cta]);
  const casilla = (p: (typeof lista)[number], si: boolean) => <label key={p.id} className="ck"><input type="checkbox" checked={si} onChange={() => set({ pieza_ids: si ? f.pieza_ids.filter((i) => i !== p.id) : [...f.pieza_ids, p.id] })} /> {titulo(p)} <span className="meta">{[p.cta, fCorta(p.fecha)].filter(Boolean).join(" · ")}</span></label>;
  return (
    <section><h2>Piezas de contenido</h2>
      <p className="sub">Las que llevan la palabra clave {f.cta} en el calendario ya cuentan solas. Vincula aquí otras que también lo promocionen.</p>
      <div className="lmg-elegir">{suyas.map((p) => casilla(p, true))}</div>
      <input type="search" aria-label="Buscar pieza" placeholder="Buscar pieza…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="lmg-elegir">{otras.map((p) => casilla(p, false))}</div>
    </section>
  );
}
