"use client";
// Sección «Formulario» del editor de un calendario (un solo motor: el del apartado Formularios).
//  1) Qué formulario: uno del apartado Formularios o uno creado solo para este calendario (se edita aquí mismo).
//  2) Diseño (simple o paso a paso) y orden de los pasos de la reserva (calendario, datos de contacto, preguntas).
//  3) Qué pasa según las respuestas: cualifica, requiere setteo o no cualifica (más adelante, apartado Prellamada).
//  4) Hasta dónde llega la gente: visitas, hora elegida, datos, preguntas una a una y reservas.
// Los calendarios con el formulario antiguo (mkt_formularios) siguen funcionando igual hasta que se les elige uno nuevo.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { crearFormulario, leerFormularios as leerFrm, type Formulario as Frm } from "@/formularios/datos";
import { esPantalla, nid, respondida, type Contenido, type Pregunta as PreguntaFrm } from "@/formularios/motor";
import { Editor as EditorFrm } from "@/formularios/vistas/Editor";
import { EditorFormulario } from "./VistaFormularios";
import { guardarAgenda } from "../datos";
import { pasosDe, PASOS_RESERVA, type Agenda, type AccionNoCualifica, type Formulario, type PasoReserva, type Prellamada } from "../logica";

type Props = {
  x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; editor: boolean; aviso: (t: string) => void;
  /** Formularios antiguos (los de antes del motor único). */
  viejos: Formulario[];
};

const NO_CUALIFICA: { k: AccionNoCualifica; t: string; d: string }[] = [
  { k: "avisar", t: "Mantener la cita y avisar", d: "La llamada queda «pendiente de setteo» y el setter recibe el aviso con los motivos." },
  { k: "cancelar", t: "Cancelar la cita", d: "La llamada se guarda como cancelada y se avisa." },
  { k: "bloquear", t: "No dejar reservar", d: "No ve horas (o no puede confirmar la que eligió): ve un mensaje y un botón de WhatsApp." },
];

/** Pasa las preguntas del formulario antiguo al motor nuevo (sin nombre, email ni teléfono: van en su propio paso). */
function convertir(f: Formulario | null | undefined): Contenido {
  const preguntas: PreguntaFrm[] = [];
  for (const p of f?.preguntas ?? []) {
    if (p.tipo === "oculto" || p.tipo === "email" || p.tipo === "telefono" || p.campo === "nombre" || p.campo === "email" || p.campo === "telefono") continue;
    const tipo = p.tipo === "largo" ? "larga" : p.tipo === "opcion" ? "unica" : p.tipo === "multiple" ? "multiple" : "corta";
    preguntas.push({
      id: nid(), tipo, titulo: p.titulo, obligatoria: !!p.obligatoria, ...(p.ayuda ? { ayuda: p.ayuda } : {}), cfg: {},
      ...(tipo === "unica" || tipo === "multiple" ? { opciones: (p.opciones ?? []).map((o) => ({ id: nid("o"), t: o.t, ...(o.no_cualifica ? { efecto: "eliminar" as const } : {}) })) } : {}),
    });
  }
  if (!preguntas.length) preguntas.push({ id: nid(), tipo: "unica", titulo: "¿Qué te gustaría conseguir?", obligatoria: true, cfg: {}, opciones: [{ id: nid("o"), t: "Opción 1" }, { id: nid("o"), t: "Opción 2" }] });
  return { preguntas, finales: [{ id: "final", titulo: "¡Gracias!" }], reglas: [], ocultos: [], ajustes: { atras: true, diseno: "simple" } };
}

export function FormularioCalendario({ x, set, editor, aviso, viejos }: Props) {
  const [forms, setForms] = useState<Frm[] | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const leer = () => leerFrm(x.empresa_id).then(setForms, (e) => aviso("No se pudieron leer los formularios: " + e.message));
  useEffect(() => { leer(); }, [x.empresa_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const propio = forms?.find((f) => f.agenda_id === x.id) ?? null;
  const elegido = forms?.find((f) => f.id === x.frm_id) ?? null;
  const usables = (forms ?? []).filter((f) => !f.agenda_id || f.agenda_id === x.id);
  const [modo, setModo] = useState<"existente" | "propio" | null>(null);
  // Sin formulario nuevo elegido: por defecto «crear uno solo para este calendario» (lo más habitual).
  const modoVisto = modo ?? (elegido ? (elegido.agenda_id === x.id ? "propio" : "existente") : "propio");
  const viejo = viejos.find((f) => f.id === x.formulario_id) ?? null;
  const orden = pasosDe(x);

  const crearPropio = async () => {
    setCreando(true);
    try {
      const id = await crearFormulario(x.empresa_id, { nombre: `Formulario · ${x.nombre}`, tipo: "cualificacion", contenido: convertir(viejo), agenda_id: x.id });
      await guardarAgenda({ id: x.id, empresa_id: x.empresa_id, frm_id: id });
      set("frm_id", id); await leer(); setEditando(id);
      aviso(viejo ? "Formulario creado con las preguntas del antiguo. Revísalo y publícalo." : "Formulario creado. Añade las preguntas y publícalo.");
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
    setCreando(false);
  };

  if (editando) return (
    <div className="gfc-capa">
      <div className="gfc-capa-cab">
        <b>Formulario de «{x.nombre}»</b>
        <span className="sp" />
        <span className="meta">Se guarda solo. Pulsa «Publicar» para que lo vean los leads.</span>
        <button type="button" className="gl-nuevo" onClick={() => { setEditando(null); leer(); }}>✓ Volver al calendario</button>
      </div>
      <main className="frm-main"><EditorFrm id={editando} onVolver={() => { setEditando(null); leer(); }} /></main>
    </div>
  );

  return <>
    <h3>Formulario</h3>
    <p className="ge-sub-t">Las preguntas que responde el lead al reservar. Cada respuesta puede dejarle como <b>Cualifica</b>, <b>Requiere setteo</b> o <b>No cualifica</b>.</p>

    <p className="ge-lbl gfc-tit">1 · ¿Qué formulario usa?</p>
    <div className="ge-radios">
      <label><input type="radio" checked={modoVisto === "existente"} disabled={!editor} onChange={() => setModo("existente")} /> Uno ya hecho del apartado Formularios</label>
      <label><input type="radio" checked={modoVisto === "propio"} disabled={!editor} onChange={() => { setModo("propio"); if (propio) set("frm_id", propio.id); }} /> Crear uno solo para este calendario</label>
    </div>

    {modoVisto === "existente" && (
      <label className="ge-campo">Formulario
        <select value={elegido && elegido.agenda_id !== x.id ? elegido.id : ""} disabled={!editor || !forms} onChange={(e) => set("frm_id", e.target.value || null)}>
          <option value="">— Elige uno —</option>
          {usables.filter((f) => f.agenda_id !== x.id).map((f) => <option key={f.id} value={f.id}>{f.nombre}{f.tipo === "cualificacion" ? "" : " · " + f.tipo}</option>)}
        </select>
        <small>Si otro calendario usa el mismo, se comparte: los cambios valen para los dos.</small></label>
    )}
    {modoVisto === "propio" && !propio && editor && (
      <button type="button" className="gl-nuevo" disabled={creando} onClick={crearPropio}>{creando ? "Creando…" : viejo ? "+ Crear el formulario (con las preguntas del actual)" : "+ Crear el formulario de este calendario"}</button>
    )}

    {elegido && <EstadoFrm f={elegido} onEditar={editor ? () => setEditando(elegido.id) : undefined} />}

    {!x.frm_id && viejo && (
      <details className="gfc-viejo" open>
        <summary>Formulario actual (versión antigua) · {viejo.nombre}</summary>
        <p className="meta">Sigue funcionando hasta que elijas uno arriba. Al crear uno solo para este calendario se copian estas preguntas (sin nombre, email ni teléfono, que van en su paso). Las respuestas a medias, los recordatorios y el embudo solo funcionan con el formulario nuevo.</p>
        <EditorFormulario key={viejo.id} f={viejo} editor={editor} aviso={aviso} onCerrar={() => {}} incrustado />
      </details>
    )}

    <p className="ge-lbl gfc-tit">2 · Diseño</p>
    <div className="ge-radios">
      <label><input type="radio" checked={(x.apariencia?.diseno_form ?? "simple") === "simple"} disabled={!editor} onChange={() => set("apariencia", { ...(x.apariencia ?? {}), diseno_form: "simple" })} /> Simple: todas las preguntas juntas</label>
      <label><input type="radio" checked={x.apariencia?.diseno_form === "pasos"} disabled={!editor} onChange={() => set("apariencia", { ...(x.apariencia ?? {}), diseno_form: "pasos" })} /> Paso a paso: una pregunta cada vez, con barra de avance (tipo Typeform)</label>
    </div>

    {x.frm_id && <>
      <p className="ge-lbl gfc-tit">3 · Orden de los pasos</p>
      <ol className="gfc-orden">
        {orden.map((k, i) => {
          const d = PASOS_RESERVA.find((p) => p.k === k)!;
          const mover = (j: number) => { const n = [...orden]; [n[i], n[j]] = [n[j], n[i]]; set("pasos", n as PasoReserva[]); };
          return <li key={k}><span className="gfc-n">{i + 1}</span><b>{d.t}</b><span className="meta">{d.d}</span><span className="sp" />
            {editor && <><button type="button" className="btn ghost" disabled={i === 0} onClick={() => mover(i - 1)} aria-label="Subir">↑</button>
              <button type="button" className="btn ghost" disabled={i === orden.length - 1} onClick={() => mover(i + 1)} aria-label="Bajar">↓</button></>}</li>;
        })}
      </ol>
      {elegido && (!elegido.publicado || !elegido.activo) && <p className="gfc-warn">⚠ Este orden se aplica cuando el formulario esté publicado. Ahora mismo la página de reserva usa el formulario antiguo, que va siempre «calendario y luego preguntas». Pulsa «Editar el formulario» y luego «Publicar».</p>}
      <small className="meta">Con los datos de contacto antes que las preguntas, a quien lo deja a medias se le puede repescar (recordatorios en el formulario, pestaña «Recordatorios»).</small>
      <p className="gfc-nota">💡 Los datos de contacto que ya tengamos se rellenan solos: si el enlace lleva <code>?nombre=</code>, <code>?email=</code> o <code>?telefono=</code> (como el enlace personal que se manda desde el chat), salen escritos, y si están los tres el lead se salta ese paso.</p>

      <p className="ge-lbl gfc-tit">4 · Según las respuestas</p>
      <p className="meta">En cada opción de las preguntas eliges a cuál de estos tres resultados lleva. Qué ve el lead y qué se hace en cada caso se configura después, en «Página de confirmación» y «Notificaciones».</p>
      <Resultados f={elegido} onEditar={editor && elegido ? () => setEditando(elegido.id) : undefined} />
    </>}
  </>;
}

/** Los tres resultados posibles y cuántas opciones del formulario llevan a cada uno. */
function Resultados({ f, onEditar }: { f: Frm | null; onEditar?: () => void }) {
  const ops = (f ? (f.publicado ?? f.borrador).preguntas : []).flatMap((p) => p.opciones ?? []);
  const n = (e: string) => ops.filter((o) => o.efecto === e).length;
  const filas = [
    { c: "#16a34a", t: "Cualifica", d: "Reserva normal.", k: ops.length - n("eliminar") - n("setteo"), o: "el resto de opciones" },
    { c: "#f97316", t: "Requiere setteo", d: "La llamada queda pendiente de que un setter hable antes con el lead.", k: n("setteo"), o: "opción «Requiere setteo»" },
    { c: "#dc2626", t: "No cualifica", d: "Por defecto se mantiene la cita y se avisa al setter.", k: n("eliminar"), o: "opción «Elimina»" },
  ];
  return (
    <div className="gfc-res">
      {filas.map((r) => <div key={r.t} className="gfc-res-f"><span className="gfc-pt" style={{ background: r.c }} /><b>{r.t}</b><span className="meta">{r.d}</span><span className="sp" /><span className="gfc-res-n">{r.k} {r.k === 1 ? "opción" : "opciones"} · {r.o}</span></div>)}
      {onEditar && <button type="button" className="btn ghost" onClick={onEditar}>✏️ Elegir en las preguntas</button>}
    </div>
  );
}

/** «Si no cualifica»: qué pasa con la reserva. Va en «Página de confirmación». */
export function SiNoCualifica({ x, set, editor }: { x: Agenda; set: Props["set"]; editor: boolean }) {
  const pre: Prellamada = x.prellamada ?? {};
  const setPre = (c: Partial<Prellamada>) => set("prellamada", { ...pre, ...c });
  return (
    <div className="gfc-cual">
      {NO_CUALIFICA.map((a) => (
        <label key={a.k} className="ck ven-accion"><input type="radio" name={"nc-" + x.id} checked={(pre.no_cualifica ?? "avisar") === a.k} disabled={!editor}
          onChange={() => setPre({ no_cualifica: a.k })} /> <span><b>{a.t}</b><br />{a.d}</span></label>
      ))}
      {pre.no_cualifica === "bloquear" && <label className="ge-campo">Mensaje que verá<input type="text" value={pre.mensaje_bloqueo ?? ""} disabled={!editor} placeholder="Ahora mismo no podemos ofrecerte una llamada…" onChange={(e) => setPre({ mensaje_bloqueo: e.target.value })} /></label>}
      <label className="ge-campo">WhatsApp para dudas (número con prefijo)<input type="text" value={pre.whatsapp ?? ""} disabled={!editor} placeholder="+34 600 000 000" onChange={(e) => setPre({ whatsapp: e.target.value })} /></label>
    </div>
  );
}

function EstadoFrm({ f, onEditar }: { f: Frm; onEditar?: () => void }) {
  const sinPublicar = !f.publicado;
  const cambios = !!f.publicado && JSON.stringify(f.publicado) !== JSON.stringify(f.borrador);
  const n = f.borrador.preguntas.filter((p) => !esPantalla(p)).length;
  return (
    <div className="gfc-frm">
      <div><b>{f.nombre}</b> <span className="meta">· {n} preguntas</span></div>
      {(sinPublicar || !f.activo) && <p className="gfc-warn">⚠ Sin publicar o desactivado: mientras tanto la reserva sigue con el formulario antiguo (o sin preguntas). Ábrelo y pulsa «Publicar».</p>}
      {cambios && f.activo && <p className="gfc-warn">Tiene cambios sin publicar.</p>}
      <div className="gfc-bts">
        {onEditar && <button type="button" className="gl-nuevo" onClick={onEditar}>✏️ Editar el formulario</button>}
        <a className="btn ghost" href={`/formularios/${f.id}/respuestas`} target="_blank" rel="noreferrer">Ver respuestas ↗</a>
      </div>
    </div>
  );
}

type Fila = { fase: string; paso: string | null; respuestas: Record<string, unknown>; cita_id: string | null; email: string | null; telefono: string | null; params: Record<string, string> | null };

/** Embudo del calendario entre dos días (incluidos): visitas → hora → datos → cada pregunta → preguntas terminadas → reservas. */
export function Embudo({ agenda, f, desde, hasta }: { agenda: Agenda; f: Frm | null; desde: string; hasta: string }) {
  const clave = `${agenda.id}|${desde}|${hasta}`;
  const [res, setRes] = useState<{ k: string; filas: Fila[]; vis: { visitas: number; horas: number } } | null>(null);
  useEffect(() => {
    let vivo = true;
    const fin = new Date(new Date(hasta + "T00:00:00").getTime() + 864e5).toISOString();
    Promise.all([
      supabase().from("mkt_frm_respuestas").select("fase,paso,respuestas,cita_id,email,telefono,params").eq("agenda_id", agenda.id)
        .gte("created_at", new Date(desde + "T00:00:00").toISOString()).lt("created_at", fin).limit(10000),
      supabase().from("mkt_agenda_visitas").select("visitas,horas").eq("agenda_id", agenda.id).gte("dia", desde).lte("dia", hasta),
    ]).then(([r, v]) => vivo && setRes({
      k: clave,
      filas: ((r.data ?? []) as Fila[]).filter((x) => !x.params?.prueba),
      vis: (v.data ?? []).reduce((s, d) => ({ visitas: s.visitas + d.visitas, horas: s.horas + d.horas }), { visitas: 0, horas: 0 }),
    }));
    return () => { vivo = false; };
  }, [agenda.id, desde, hasta, clave]);
  const pregs = useMemo(() => (f ? (f.publicado ?? f.borrador).preguntas.filter((p) => !esPantalla(p)) : []), [f]);
  if (!res || res.k !== clave) return <p className="meta">Cargando…</p>;
  const { filas, vis } = res;
  const datos = filas.filter((r) => r.email || r.telefono).length;
  const empezaron = filas.filter((r) => Object.keys(r.respuestas ?? {}).length > 0).length;
  const terminaron = filas.filter((r) => r.fase === "completa").length;
  const reservaron = filas.filter((r) => r.cita_id).length;
  const repescar = filas.filter((r) => !r.cita_id && (r.email || r.telefono)).length;
  const porPaso: Record<PasoReserva, { t: string; n: number }[]> = {
    calendario: [{ t: "Eligen hora", n: vis.horas }],
    contacto: [{ t: "Dan sus datos", n: datos }],
    preguntas: [{ t: "Empiezan las preguntas", n: empezaron }, ...pregs.map((p) => ({ t: "· " + (p.titulo || "Pregunta"), n: filas.filter((r) => respondida(r.respuestas?.[p.id] as never)).length })), { t: "Terminan las preguntas", n: terminaron }],
  };
  const lineas = [{ t: "Abren la página", n: vis.visitas }, ...pasosDe(agenda).flatMap((k) => porPaso[k]), { t: "Reservan", n: reservaron }];
  const max = Math.max(1, ...lineas.map((l) => l.n));
  return (
    <div className="gfc-embudo">
      {lineas.map((l, i) => (
        <div key={i} className={"gfc-e" + (l.t.startsWith("· ") ? " sub" : "")}>
          <span className="gfc-e-t">{l.t}</span>
          <span className="gfc-e-b"><i style={{ width: `${(l.n / max) * 100}%` }} /></span>
          <span className="gfc-e-n">{l.n}{vis.visitas > 0 && i > 0 ? <small> · {Math.round((l.n / vis.visitas) * 100)}%</small> : null}</span>
        </div>
      ))}
      <p className="meta">{repescar} {repescar === 1 ? "persona dejó" : "personas dejaron"} sus datos sin reservar: se les puede repescar con los recordatorios del formulario. Las visitas y los pasos se miden desde el 18 de diciembre y solo con el formulario nuevo publicado.</p>
    </div>
  );
}
