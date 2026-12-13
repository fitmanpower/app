"use client";
// Configuración › Calendarios, como en GHL: lista con grupos a la izquierda y tabla de calendarios;
// el editor ocupa la pantalla con secciones a la izquierda (Detalles básicos, Personal, Disponibilidad,
// Reglas de reserva y Configuración avanzada) y «Guardar cambios» arriba.
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { borrarAgenda, guardarAgenda, guardarFormulario, leerAgendas, leerEquipo, leerFormularios } from "../datos";
import { EditorFormulario } from "./VistaFormularios";
import { FUENTES_AGENDA, notificacionesDe, PREGUNTA_TELEFONO, slugDe, TITULO_EVENTO, type Agenda, type DiaExtra, type Enlace, type Formulario, type Persona, type Recordatorio } from "../logica";
import { EditorAvisos } from "./EditorAvisos";

/** Dirección pública de reserva (agenda.fitmanpower.com cuando esté el DNS; mientras, la de la app). */
export const urlReserva = (slug: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/r/${slug}`;

const REC_BASE: Recordatorio[] = [{ canal: "email", antes_min: 1440 }, { canal: "email", antes_min: 360 }, { canal: "email", antes_min: 10 }];
const durTxt = (m: number) => (m % 60 === 0 ? `${m / 60} hr` : m > 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`);
const fechaTxt = (d?: string) => (d ? new Date(d).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const grupoDe = (k: string) => FUENTES_AGENDA.find((f) => f.k === k)?.t ?? k;

const IcoLapiz = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg>;
const IcoCompartir = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M14 5l6 6-6 6M20 11H10a6 6 0 0 0-6 6v1" /></svg>;
const IcoVer = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>;

export function VistaAgendas() {
  const { sesion, editor, aviso } = useMarketing();
  const [agendas, setAgendas] = useState<(Agenda & { updated_at?: string })[] | null>(null);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [forms, setForms] = useState<Formulario[]>([]);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [grupo, setGrupo] = useState<string | null>(null);
  const [estado, setEstado] = useState("todo");
  const [busca, setBusca] = useState("");
  const leer = () => Promise.all([leerAgendas(sesion.empresaId), leerEquipo(sesion.empresaId), leerFormularios(sesion.empresaId)])
    .then(([a, e, f]) => { setAgendas(a); setEquipo(e); setForms(f); }, (e) => aviso("No se pudieron leer: " + e.message));
  useEffect(() => { leer(); }, [sesion.empresaId]); // eslint-disable-line react-hooks/exhaustive-deps

  const grupos = useMemo(() => FUENTES_AGENDA.map((f) => ({ ...f, n: (agendas ?? []).filter((a) => a.fuente === f.k).length })).filter((g) => g.n > 0), [agendas]);

  const crear = async () => {
    const n = (agendas?.length ?? 0) + 1;
    try {
      // Cada calendario tiene su propio formulario: se crea con las preguntas básicas.
      const fid = await guardarFormulario({ empresa_id: sesion.empresaId, nombre: `Formulario nuevo calendario ${n}`, preguntas: [{ id: "nombre", tipo: "texto", titulo: "Nombre completo", obligatoria: true, campo: "nombre" }, { id: "email", tipo: "email", titulo: "Email", obligatoria: true, campo: "email" }, PREGUNTA_TELEFONO], ajustes: { si_no_cualifica: "avisar" } });
      const id = await guardarAgenda({ empresa_id: sesion.empresaId, nombre: `Nuevo calendario ${n}`, slug: `calendario-${n}-${Math.random().toString(36).slice(2, 6)}`, fuente: grupo ?? "otra", recordatorios: REC_BASE, orden: n, formulario_id: fid });
      await leer(); setAbierta(id);
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
  };
  const copiar = async (slug: string) => { try { await navigator.clipboard.writeText(urlReserva(slug)); aviso("Enlace de reserva copiado"); } catch { window.prompt("Enlace:", urlReserva(slug)); } };

  if (!agendas) return <div className="empty">Cargando calendarios…</div>;
  const a = agendas.find((x) => x.id === abierta);
  if (a) return <Editor key={a.id} a={a} equipo={equipo} forms={forms} editor={editor} aviso={aviso} onCerrar={() => { setAbierta(null); leer(); }} copiar={copiar} onFormNuevo={leer} />;

  const filas = agendas.filter((x) => (!grupo || x.fuente === grupo) && (estado === "todo" || (estado === "activo") === x.activo) && (!busca || x.nombre.toLowerCase().includes(busca.toLowerCase())));
  return (
    <div className="gl">
      <aside className="gl-grupos">
        <button type="button" className={"gl-todos" + (!grupo ? " on" : "")} onClick={() => setGrupo(null)}>Todos los calendarios ({agendas.length})</button>
        <h4>Grupos</h4>
        {grupos.map((g) => (
          <button type="button" key={g.k} className={"gl-grupo" + (grupo === g.k ? " on" : "")} onClick={() => setGrupo(g.k)}>{g.t} <span className="gl-n">{String(g.n).padStart(2, "0")}</span></button>
        ))}
      </aside>
      <section className="gl-main">
        <div className="gl-filtros">
          <select value={estado} onChange={(e) => setEstado(e.target.value)} aria-label="Estado">
            <option value="todo">Estado: Todo</option><option value="activo">Estado: Activo</option><option value="inactivo">Estado: Inactivo</option>
          </select>
          <span className="sp" />
          <input type="search" placeholder="Nombre del calendario" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {editor && <button className="gl-nuevo" type="button" onClick={crear}>+ Nuevo calendario</button>}
        </div>
        <div className="gl-tabla">
          <table>
            <thead><tr><th>Nombre del calendario</th><th>Grupo</th><th>Duración</th><th>Tipo</th><th>Estado</th><th>Actualizado</th><th></th></tr></thead>
            <tbody>
              {filas.map((x) => (
                <tr key={x.id}>
                  <td><button type="button" className="gl-nom" onClick={() => setAbierta(x.id)}>{x.nombre}</button><span className="gl-id">/r/{x.slug}{x.enlaces?.length ? ` · ${x.enlaces.length + 1} enlaces` : ""}</span></td>
                  <td>{grupoDe(x.fuente)}</td>
                  <td>{durTxt(x.duracion_min)}</td>
                  <td>{x.miembros.length > 1 ? "Asignación rotativa" : "Personal"}</td>
                  <td><span className={"gl-estado" + (x.activo ? " on" : "")}>{x.activo ? "Activo" : "Inactivo"}</span></td>
                  <td className="gl-fecha">{fechaTxt(x.updated_at)}</td>
                  <td className="gl-acc">
                    <button type="button" title="Editar" aria-label="Editar" onClick={() => setAbierta(x.id)}><IcoLapiz /></button>
                    <button type="button" title="Copiar enlace de reserva" aria-label="Copiar enlace" onClick={() => copiar(x.slug)}><IcoCompartir /></button>
                    <a title="Abrir página de reserva" aria-label="Abrir página de reserva" href={`/r/${x.slug}`} target="_blank" rel="noreferrer"><IcoVer /></a>
                  </td>
                </tr>
              ))}
              {!filas.length && <tr><td colSpan={7} className="gl-vacio">No hay calendarios con este filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

type Seccion = "basicos" | "enlaces" | "cualifica" | "personal" | "disponibilidad" | "reglas" | "formulario" | "notificaciones";
const SECCIONES: { k: Seccion; t: string; avanzada?: boolean; consejo: string }[] = [
  { k: "basicos", t: "Detalles básicos", consejo: "Utiliza un nombre de reunión y una descripción claros para que los reservadores sepan exactamente lo que están programando." },
  { k: "enlaces", t: "Enlaces de reserva", consejo: "Un calendario por fuente; cada enlace puede tener sus closers, sus días vista o su setter. Lo que dejes vacío es igual que en el calendario." },
  { k: "cualifica", t: "Formulario", consejo: "Marca en cada respuesta si cualifica o no y elige qué pasa: lo normal es mantener la cita y avisar a Slack para settear." },
  { k: "personal", t: "Personal & ubicación", consejo: "Las configuraciones de prioridad influyen en la distribución de las reuniones cuando hay varios closers disponibles." },
  { k: "disponibilidad", t: "Disponibilidad", consejo: "El horario de cada closer se cambia en Configuración › Disponibilidad. Su Google Calendar oculta las horas ocupadas." },
  { k: "reglas", t: "Reglas de reserva", consejo: "Aumentar el aviso mínimo de programación evita reservas de última hora." },
  { k: "formulario", t: "Página de confirmación", avanzada: true, consejo: "Lo que ve el lead después de reservar." },
  { k: "notificaciones", t: "Notificaciones", consejo: "Cada aviso se puede activar o desactivar, cambiar de canal, de cuenta y de texto. Las {variables} se rellenan solas." },
];

function Editor({ a, equipo, forms, editor, aviso, onCerrar, copiar, onFormNuevo }: { a: Agenda; equipo: Persona[]; forms: Formulario[]; editor: boolean; aviso: (t: string) => void; onCerrar: () => void; copiar: (s: string) => void; onFormNuevo: () => Promise<unknown> }) {
  const [x, setX] = useState<Agenda>(a);
  const [sec, setSec] = useState<Seccion>("basicos");
  const [avanzada, setAvanzada] = useState(false);
  const [seguro, setSeguro] = useState(false);
  const set = <K extends keyof Agenda>(k: K, v: Agenda[K]) => setX({ ...x, [k]: v });
  const num = (k: "duracion_min" | "intervalo_min" | "antelacion_h" | "ventana_dias" | "por_hueco", unidad: string) => (
    <div className="ge-num"><input type="number" min={k === "antelacion_h" ? 0 : 1} value={x[k]} disabled={!editor} onChange={(e) => set(k, Number(e.target.value))} /><span>{unidad}</span></div>
  );
  const closers = equipo.filter((p) => p.roles.includes("closer") || x.miembros.some((m) => m.equipo_id === p.id));
  const fuera = closers.filter((p) => !x.miembros.some((m) => m.equipo_id === p.id));
  const guardar = async () => {
    const slug = slugDe(x.slug) || slugDe(x.nombre);
    try {
      const { id, empresa_id, ...resto } = x;
      delete (resto as { updated_at?: string }).updated_at;
      await guardarAgenda({ id, empresa_id, ...resto, slug, nombre: x.nombre.trim() || a.nombre });
      aviso("Cambios guardados");
    } catch (e) { aviso((e as Error).message.includes("duplicate") ? "Esa URL ya la usa otro calendario" : "No se pudo guardar: " + (e as Error).message); }
  };
  const info = SECCIONES.find((s) => s.k === sec)!;
  const dias = ["1", "2", "3", "4", "5", "6", "0"] as const;
  const nombresDia: Record<string, string> = { "0": "Sun", "1": "Mon", "2": "Tue", "3": "Wed", "4": "Thu", "5": "Fri", "6": "Sat" };

  return (
    <div className="ge">
      <header className="ge-cab">
        <button type="button" className="ge-volver" onClick={onCerrar}>← Volver a la lista de calendarios</button>
        <h2>Editar - {x.nombre}</h2>
        <div className="ge-cab-acc">
          <button type="button" className="ge-ico" title="Copiar enlace de reserva" onClick={() => copiar(x.slug)}><IcoCompartir /></button>
          {editor && <button type="button" className="gl-nuevo" onClick={guardar}>Guardar cambios</button>}
        </div>
      </header>
      <div className="ge-cuerpo">
        <nav className="ge-nav">
          {SECCIONES.filter((s) => !s.avanzada).map((s) => <button type="button" key={s.k} className={sec === s.k ? "on" : ""} onClick={() => setSec(s.k)}>{s.t}</button>)}
          <button type="button" className="ge-av" onClick={() => setAvanzada(!avanzada)}>{avanzada ? "⌄" : "›"} Configuración avanzada</button>
          {avanzada && SECCIONES.filter((s) => s.avanzada).map((s) => <button type="button" key={s.k} className={"ge-sub" + (sec === s.k ? " on" : "")} onClick={() => setSec(s.k)}>{s.t}</button>)}
          <div className="ge-consejo"><b>💡 Consejo rápido</b><p>{info.consejo}</p></div>
        </nav>

        <section className="ge-card">
          {sec === "basicos" && <>
            <h3>Detalles básicos</h3><p className="ge-sub-t">Información básica para identificar este calendario.</p>
            <label className="ge-campo">Nombre del calendario<input type="text" value={x.nombre} disabled={!editor} onChange={(e) => set("nombre", e.target.value)} /></label>
            <label className="ge-campo">Descripción<textarea rows={7} value={x.descripcion} disabled={!editor} onChange={(e) => set("descripcion", e.target.value)} /></label>
            <label className="ge-campo">URL personalizada<div className="ge-url"><span>/r/</span><input type="text" value={x.slug} disabled={!editor} onChange={(e) => set("slug", e.target.value)} /></div></label>
            <div className="ge-2">
              <label className="ge-campo">Grupo<select value={x.fuente} disabled={!editor} onChange={(e) => set("fuente", e.target.value)}>{FUENTES_AGENDA.map((f) => <option key={f.k} value={f.k}>{f.t}</option>)}</select></label>
              <label className="ge-campo">Setter de este calendario<input type="text" value={x.setter ?? ""} disabled={!editor} placeholder="Ej.: Setter IA" onChange={(e) => set("setter", e.target.value || null)} /></label>
            </div>
            <label className="ge-switch"><input type="checkbox" checked={x.activo} disabled={!editor} onChange={(e) => set("activo", e.target.checked)} /><span />Calendario activo</label>
          </>}

          {sec === "enlaces" && <Enlaces x={x} set={set} equipo={equipo} editor={editor} copiar={copiar} />}

          {sec === "cualifica" && <>
            <h3>Formulario</h3><p className="ge-sub-t">Las preguntas que responde el lead después de elegir hora. Cada calendario tiene el suyo. En cada respuesta marcas si cualifica, y abajo eliges qué pasa si no (lo normal: mantener la cita y avisar a Slack para settear).</p>
            {(() => {
              const f = forms.find((y) => y.id === x.formulario_id);
              if (f) return <EditorFormulario key={f.id} f={f} editor={editor} aviso={aviso} onCerrar={() => {}} incrustado />;
              return editor ? (
                <button type="button" className="gl-nuevo" onClick={async () => {
                  try {
                    const id = await guardarFormulario({ empresa_id: x.empresa_id, nombre: `Formulario ${x.nombre}`, preguntas: [{ id: "nombre", tipo: "texto", titulo: "Nombre completo", obligatoria: true, campo: "nombre" }, { id: "email", tipo: "email", titulo: "Email", obligatoria: true, campo: "email" }, PREGUNTA_TELEFONO], ajustes: { si_no_cualifica: "avisar" } });
                    await guardarAgenda({ id: x.id, empresa_id: x.empresa_id, formulario_id: id });
                    await onFormNuevo(); set("formulario_id", id); aviso("Formulario creado");
                  } catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
                }}>+ Crear el formulario de este calendario</button>
              ) : <p className="meta">Este calendario aún no tiene formulario.</p>;
            })()}
          </>}

          {sec === "personal" && <>
            <h3>Personal & ubicación de la reunión</h3><p className="ge-sub-t">Asigna personal a este calendario y establece dónde se llevarán a cabo las reuniones.</p>
            <p className="ge-lbl">Distribución de reuniones</p>
            <div className="ge-radios">
              <label><input type="radio" checked={x.reparto === "disponibilidad"} disabled={!editor} onChange={() => set("reparto", "disponibilidad")} /> Optimizar para la disponibilidad</label>
              <label><input type="radio" checked={x.reparto === "equitativo"} disabled={!editor} onChange={() => set("reparto", "equitativo")} /> Optimizar para una distribución equitativa</label>
            </div>
            <label className="ge-campo">Nombre del evento en Google Calendar<input type="text" value={x.titulo_evento ?? ""} disabled={!editor} placeholder={TITULO_EVENTO} onChange={(e) => set("titulo_evento", e.target.value || null)} />
              <small>Así se llama la llamada en el calendario del closer y del lead. Puedes usar {"{lead}"} (nombre del lead), {"{calendario}"} y {"{closer}"}. Vacío = «{TITULO_EVENTO}».</small></label>
            <p className="ge-lbl">Selecciona personal y asigna ubicación de la conferencia</p>
            <div className="ge-chips">
              {x.miembros.map((m) => { const p = equipo.find((q) => q.id === m.equipo_id); return <span key={m.equipo_id} className="ge-chip">{p?.nombre ?? "?"}{editor && <button type="button" aria-label="Quitar" onClick={() => set("miembros", x.miembros.filter((y) => y.equipo_id !== m.equipo_id))}>×</button>}</span>; })}
              {editor && fuera.length > 0 && <select value="" onChange={(e) => e.target.value && set("miembros", [...x.miembros, { equipo_id: e.target.value, prioridad: 0.5 }])}><option value="">+ Añadir</option>{fuera.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>}
            </div>
            {x.miembros.map((m) => {
              const p = equipo.find((q) => q.id === m.equipo_id);
              return (
                <div key={m.equipo_id} className="ge-miembro">
                  <span className="ge-ini">{(p?.nombre ?? "?").split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
                  <b>{p?.nombre ?? "?"}</b>
                  <label className="ge-campo">Prioridad<select value={m.prioridad} disabled={!editor} onChange={(e) => set("miembros", x.miembros.map((y) => (y.equipo_id === m.equipo_id ? { ...y, prioridad: Number(e.target.value) } : y)))}>
                    <option value={1}>Prioridad alta</option><option value={0.5}>Prioridad media</option><option value={0}>Prioridad baja</option></select></label>
                  <label className="ge-campo">Lugar de la reunión<select disabled><option>Google Meet</option></select></label>
                  {!p?.google?.conectado && <span className="pill warn">Sin Google</span>}
                </div>
              );
            })}
          </>}

          {sec === "disponibilidad" && <>
            <h3>Programación de disponibilidad</h3><p className="ge-sub-t">Establezca cuándo se pueden agendar reuniones según la disponibilidad del personal.</p>
            <p className="ge-lbl">Disponibilidad de reservas</p>
            <div className="ge-disp">
              {x.miembros.map((m) => {
                const p = equipo.find((q) => q.id === m.equipo_id);
                const res = dias.filter((d) => p?.horario?.[d]?.length).map((d) => nombresDia[d]).join(", ");
                return (
                  <a key={m.equipo_id} className="ge-disp-p" href={`/ventas/equipo?p=${m.equipo_id}`}>
                    <span className="ge-ini">{(p?.nombre ?? "?").split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
                    <span><b>{p?.nombre}</b><small>{res || (p?.excepciones?.length ? `${p.excepciones.length} horarios para fechas determinadas` : "Sin horario")}</small></span>
                    <span className="ge-flecha">›</span>
                  </a>
                );
              })}
              {!x.miembros.length && <p className="meta">Añade closers en «Personal & ubicación».</p>}
            </div>
          </>}

          {sec === "reglas" && <>
            <h3>Reglas de reserva</h3><p className="ge-sub-t">Controle cómo y cuándo se pueden agendar reuniones.</p>
            <div className="ge-2">
              <label className="ge-campo">Intervalo de reunión{num("intervalo_min", "Minutos")}</label>
              <span />
              <label className="ge-campo">Duración de la reunión{num("duracion_min", "Minutos")}</label>
              <span />
              <label className="ge-campo">Aviso mínimo de programación{num("antelacion_h", "Horas")}</label>
              <div><label className="ge-campo">Intervalo de fechas{num("ventana_dias", "Días")}</label>
                <label className="ge-switch"><input type="checkbox" checked={x.solo_dias_disponibles} disabled={!editor} onChange={(e) => set("solo_dias_disponibles", e.target.checked)} /><span />Contar solo los días disponibles</label></div>
              <span />
              <label className="ge-campo">Máximo de reservas por franja horaria (por usuario){num("por_hueco", "")}</label>
            </div>
            <DiaExtraEditor v={x.dia_extra ?? {}} editor={editor} onChange={(v) => set("dia_extra", v)} />
          </>}

          {sec === "formulario" && <>
            <h3>Página de confirmación</h3><p className="ge-sub-t">Lo que ve el lead nada más reservar. La de FitManPower ya está hecha: muestra la fecha y hora, el enlace de Meet, «Añadir a mi calendario» y «Confirmar por WhatsApp». Solo cambia el texto si quieres.</p>
            <div className="ge-radios">
              <label><input type="radio" checked={!x.gracias?.url} disabled={!editor} onChange={() => set("gracias", { ...x.gracias, url: "" })} /> Página de FitManPower (recomendada)</label>
              <label><input type="radio" checked={!!x.gracias?.url} disabled={!editor} onChange={() => set("gracias", { ...x.gracias, url: x.gracias?.url || "https://" })} /> Llevar a otra página</label>
            </div>
            {x.gracias?.url ? <label className="ge-campo">Dirección de la página<input type="url" value={x.gracias.url} disabled={!editor} onChange={(e) => set("gracias", { ...x.gracias, url: e.target.value })} /></label> : <>
              <label className="ge-campo">Título<input type="text" value={x.gracias?.titulo ?? ""} disabled={!editor} placeholder="¡Tu llamada está reservada!" onChange={(e) => set("gracias", { ...x.gracias, titulo: e.target.value })} /></label>
              <label className="ge-campo">Texto<textarea rows={4} value={x.gracias?.mensaje ?? ""} disabled={!editor} placeholder="Te escribiremos por WhatsApp para confirmar la llamada. Asegúrate de estar en un lugar tranquilo y conéctate 5 minutos antes." onChange={(e) => set("gracias", { ...x.gracias, mensaje: e.target.value })} /></label>
              <p className="meta">El botón «Confirmar por WhatsApp» usa el número del formulario (sección Formulario).</p>
            </>}
          </>}

          {sec === "notificaciones" && <>
            <h3>Notificaciones</h3><p className="ge-sub-t">Qué avisos salen, cuándo, a quién, desde qué cuenta y con qué texto. Los emails al lead pueden llevar enlaces para cambiar la hora o cancelar (siempre con motivo); si el lead o el equipo cambian o cancelan una llamada, salen los avisos de «Al cambiar la hora» o «Al cancelarse».</p>
            <EditorAvisos lista={notificacionesDe(x)} onChange={(l) => set("notificaciones", l)} equipo={equipo} editor={editor} />
          </>}

          {editor && sec === "basicos" && (
            <div className="ge-borrar">
              {!seguro ? <button className="btn danger" type="button" onClick={() => setSeguro(true)}>Borrar calendario</button>
                : <button className="btn danger" type="button" onClick={async () => { try { await borrarAgenda(a.id); onCerrar(); } catch (e) { aviso("No se pudo borrar: " + (e as Error).message); } }}>Sí, borrarlo</button>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

const OPC: { k: keyof Enlace; t: string; u: string }[] = [
  { k: "ventana_dias", t: "Días vista", u: "días" }, { k: "antelacion_h", t: "Aviso mínimo", u: "horas" },
  { k: "intervalo_min", t: "Intervalo", u: "min" }, { k: "por_hueco", t: "Citas por hueco", u: "" },
];
function Enlaces({ x, set, equipo, editor, copiar }: { x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; equipo: Persona[]; editor: boolean; copiar: (s: string) => void }) {
  const es = x.enlaces ?? [];
  const cambiar = (i: number, c: Partial<Enlace>) => set("enlaces", es.map((e, j) => (j === i ? { ...e, ...c } : e)));
  const nuevo = () => set("enlaces", [...es, { slug: `${x.slug}-${es.length + 2}`, nombre: `Enlace ${es.length + 2}` }]);
  const nombreDe = (id: string) => equipo.find((p) => p.id === id)?.nombre ?? "?";
  return <>
    <h3>Enlaces de reserva</h3>
    <p className="ge-sub-t">Todos usan este calendario (formulario, cualificación, horario). Cada enlace puede cambiar algunos ajustes; lo que dejes vacío es igual que en el calendario.</p>
    <div className="gen">
      <div className="gen-fila gen-principal">
        <span className="gen-n"><b>Principal</b><small>/r/{x.slug}</small></span>
        <span className="meta">Ajustes del calendario · {x.miembros.length} closers{x.setter ? ` · setter ${x.setter}` : ""}</span>
        <button type="button" className="ge-ico" title="Copiar enlace" onClick={() => copiar(x.slug)}><IcoCompartir /></button>
      </div>
      {es.map((e, i) => {
        const propios = e.miembros?.length ? e.miembros : null;
        return (
          <div key={i} className="gen-fila">
            <div className="gen-cab">
              <input type="text" className="gen-nombre" value={e.nombre} disabled={!editor} onChange={(v) => cambiar(i, { nombre: v.target.value })} />
              <div className="ge-url gen-url"><span>/r/</span><input type="text" value={e.slug} disabled={!editor} onChange={(v) => cambiar(i, { slug: slugDe(v.target.value) })} /></div>
              <button type="button" className="ge-ico" title="Copiar enlace" onClick={() => copiar(e.slug)}><IcoCompartir /></button>
              {editor && <button type="button" className="ge-ico" title="Quitar enlace" onClick={() => set("enlaces", es.filter((_, j) => j !== i))}>🗑</button>}
            </div>
            <div className="gen-opc">
              <label className="ge-campo">Setter<input type="text" value={e.setter ?? ""} disabled={!editor} placeholder={x.setter ?? "igual"} onChange={(v) => cambiar(i, { setter: v.target.value || undefined })} /></label>
              {OPC.map((o) => (
                <label key={o.k} className="ge-campo">{o.t}<input type="number" min={o.k === "antelacion_h" ? 0 : 1} value={(e[o.k] as number | undefined) ?? ""} disabled={!editor}
                  placeholder={`${x[o.k as keyof Agenda] as number} ${o.u}`.trim()} onChange={(v) => cambiar(i, { [o.k]: v.target.value === "" ? undefined : Number(v.target.value) } as Partial<Enlace>)} /></label>
              ))}
              <label className="ge-campo">Reparto<select value={e.reparto ?? ""} disabled={!editor} onChange={(v) => cambiar(i, { reparto: (v.target.value || undefined) as Enlace["reparto"] })}>
                <option value="">Igual</option><option value="disponibilidad">Por prioridad</option><option value="equitativo">Equitativo</option></select></label>
            </div>
            <div className="gen-closers">
              <span className="meta">Closers:</span>
              <label className="gd-ck"><input type="checkbox" checked={!propios} disabled={!editor} onChange={(v) => cambiar(i, { miembros: v.target.checked ? undefined : x.miembros.map((m) => ({ ...m })) })} />Los del calendario</label>
              {propios && x.miembros.map((m) => {
                const on = propios.some((y) => y.equipo_id === m.equipo_id);
                return <label key={m.equipo_id} className="gd-ck"><input type="checkbox" checked={on} disabled={!editor}
                  onChange={(v) => cambiar(i, { miembros: v.target.checked ? [...propios, { ...m }] : propios.filter((y) => y.equipo_id !== m.equipo_id) })} />{nombreDe(m.equipo_id)}</label>;
              })}
            </div>
          </div>
        );
      })}
    </div>
    {editor && <button type="button" className="ge-mas" onClick={nuevo}>+ Añadir enlace</button>}
  </>;
}

const DIAS_SEM: [string, string][] = [["1", "L"], ["2", "M"], ["3", "X"], ["4", "J"], ["5", "V"], ["6", "S"], ["0", "D"]];
function DiaExtraEditor({ v, editor, onChange }: { v: DiaExtra; editor: boolean; onChange: (v: DiaExtra) => void }) {
  const set = (c: Partial<DiaExtra>) => onChange({ ...v, ...c });
  const franja = v.franjas?.[0];
  return (
    <div className="ge-extra">
      <label className="ge-switch"><input type="checkbox" checked={!!v.activo} disabled={!editor} onChange={(e) => set({ activo: e.target.checked })} /><span />Abrir un día más automáticamente si se llena</label>
      <p className="meta">Normalmente no se ofrecen más días. Solo si quedan pocas horas libres (en todo el calendario o en los próximos días que elijas) se abre el siguiente día que cumpla estas reglas, para que nadie se quede sin poder agendar. Cuando vuelve a haber horas, el día extra deja de ofrecerse.</p>
      {v.activo && <div className="ge-2">
        <label className="ge-campo">Abrir si hay menos de<div className="ge-num"><input type="number" min={1} value={v.menos_de ?? 1} disabled={!editor} onChange={(e) => set({ menos_de: Number(e.target.value) })} /><span>horas libres</span></div></label>
        <div className="ge-campo">Contando
          <div className="ge-radios">
            <label><input type="radio" checked={!v.en_dias} disabled={!editor} onChange={() => set({ en_dias: 0 })} /> Todos los días del calendario</label>
            <label><input type="radio" checked={!!v.en_dias} disabled={!editor} onChange={() => set({ en_dias: 2 })} /> Solo los próximos</label>
          </div>
          {!!v.en_dias && <div className="ge-num"><input type="number" min={1} max={30} value={v.en_dias} disabled={!editor} onChange={(e) => set({ en_dias: Math.max(1, Number(e.target.value)) })} /><span>días</span></div>}
          <small>Ej.: «menos de 4 horas libres en los próximos 2 días» → se abre otro día más lejos solo cuando hace falta.</small>
        </div>
        <label className="ge-campo">Como máximo<div className="ge-num"><input type="number" min={1} max={7} value={v.max ?? 1} disabled={!editor} onChange={(e) => set({ max: Number(e.target.value) })} /><span>días extra</span></div></label>
        <div className="ge-campo">Días que se pueden abrir
          <div className="ge-dias">{DIAS_SEM.map(([k, t]) => {
            const on = !v.dias?.length || v.dias.includes(k);
            return <button key={k} type="button" className={on ? "on" : ""} disabled={!editor} onClick={() => {
              const act = v.dias?.length ? v.dias : DIAS_SEM.map(([d]) => d);
              const n = on ? act.filter((d) => d !== k) : [...act, k];
              set({ dias: n.length === 7 ? [] : n });
            }}>{t}</button>;
          })}</div>
        </div>
        <div className="ge-campo">Horario del día extra
          <div className="ge-radios">
            <label><input type="radio" checked={!franja} disabled={!editor} onChange={() => set({ franjas: [] })} /> El horario normal de cada closer</label>
            <label><input type="radio" checked={!!franja} disabled={!editor} onChange={() => set({ franjas: [["10:00", "14:00"]] })} /> Este horario:</label>
          </div>
          {franja && <div className="ge-horas">
            <input type="time" value={franja[0]} disabled={!editor} onChange={(e) => set({ franjas: [[e.target.value, franja[1]]] })} />
            <span>a</span>
            <input type="time" value={franja[1]} disabled={!editor} onChange={(e) => set({ franjas: [[franja[0], e.target.value]] })} />
          </div>}
        </div>
      </div>}
    </div>
  );
}
