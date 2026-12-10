"use client";
// Configuración › Calendarios, como en GHL: lista con grupos a la izquierda y tabla de calendarios;
// el editor ocupa la pantalla con secciones a la izquierda (Detalles básicos, Personal, Disponibilidad,
// Reglas de reserva y Configuración avanzada) y «Guardar cambios» arriba.
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { borrarAgenda, guardarAgenda, leerAgendas, leerEquipo, leerFormularios } from "../datos";
import { FUENTES_AGENDA, slugDe, type Agenda, type Formulario, type Persona, type Recordatorio } from "../logica";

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
      const id = await guardarAgenda({ empresa_id: sesion.empresaId, nombre: `Nuevo calendario ${n}`, slug: `calendario-${n}-${Math.random().toString(36).slice(2, 6)}`, fuente: grupo ?? "otra", recordatorios: REC_BASE, orden: n, formulario_id: forms[0]?.id ?? null });
      await leer(); setAbierta(id);
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
  };
  const copiar = async (slug: string) => { try { await navigator.clipboard.writeText(urlReserva(slug)); aviso("Enlace de reserva copiado"); } catch { window.prompt("Enlace:", urlReserva(slug)); } };

  if (!agendas) return <div className="empty">Cargando calendarios…</div>;
  const a = agendas.find((x) => x.id === abierta);
  if (a) return <Editor key={a.id} a={a} equipo={equipo} forms={forms} editor={editor} aviso={aviso} onCerrar={() => { setAbierta(null); leer(); }} copiar={copiar} />;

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
            <thead><tr><th>Nombre del calendario</th><th>Grupo</th><th>Duración</th><th>Tipo</th><th>Estado</th><th>Fecha de actualización</th><th>Actividades</th></tr></thead>
            <tbody>
              {filas.map((x) => (
                <tr key={x.id}>
                  <td><button type="button" className="gl-nom" onClick={() => setAbierta(x.id)}>{x.nombre}</button><span className="gl-id">/r/{x.slug}</span></td>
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

type Seccion = "basicos" | "personal" | "disponibilidad" | "reglas" | "formulario" | "notificaciones";
const SECCIONES: { k: Seccion; t: string; avanzada?: boolean; consejo: string }[] = [
  { k: "basicos", t: "Detalles básicos", consejo: "Utiliza un nombre de reunión y una descripción claros para que los reservadores sepan exactamente lo que están programando." },
  { k: "personal", t: "Personal & ubicación", consejo: "Las configuraciones de prioridad influyen en la distribución de las reuniones cuando hay varios closers disponibles." },
  { k: "disponibilidad", t: "Disponibilidad", consejo: "El horario de cada closer se cambia en Configuración › Disponibilidad. Su Google Calendar oculta las horas ocupadas." },
  { k: "reglas", t: "Reglas de reserva", consejo: "Aumentar el aviso mínimo de programación evita reservas de última hora." },
  { k: "formulario", t: "Formulario & confirmación", avanzada: true, consejo: "Las reglas de «no cualifica» se configuran en cada respuesta del formulario." },
  { k: "notificaciones", t: "Notificaciones", avanzada: true, consejo: "Los recordatorios llegan al lead antes de la llamada." },
];

function Editor({ a, equipo, forms, editor, aviso, onCerrar, copiar }: { a: Agenda; equipo: Persona[]; forms: Formulario[]; editor: boolean; aviso: (t: string) => void; onCerrar: () => void; copiar: (s: string) => void }) {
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

          {sec === "personal" && <>
            <h3>Personal & ubicación de la reunión</h3><p className="ge-sub-t">Asigna personal a este calendario y establece dónde se llevarán a cabo las reuniones.</p>
            <p className="ge-lbl">Distribución de reuniones</p>
            <div className="ge-radios">
              <label><input type="radio" checked={x.reparto === "disponibilidad"} disabled={!editor} onChange={() => set("reparto", "disponibilidad")} /> Optimizar para la disponibilidad</label>
              <label><input type="radio" checked={x.reparto === "equitativo"} disabled={!editor} onChange={() => set("reparto", "equitativo")} /> Optimizar para una distribución equitativa</label>
            </div>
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
          </>}

          {sec === "formulario" && <>
            <h3>Formularios & invitados</h3><p className="ge-sub-t">Establezca sus preferencias para recopilar información del cliente durante las reservas.</p>
            <label className="ge-campo">Seleccionar formulario<select value={x.formulario_id ?? ""} disabled={!editor} onChange={(e) => set("formulario_id", e.target.value || null)}>
              <option value="">Sin formulario</option>{forms.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}</select></label>
            <p className="ge-lbl">Orden de los widgets</p>
            <div className="ge-pasos"><span>Paso 1</span><b>Selector De Fecha Y Hora</b><span>Paso 2</span><b>Formulario</b></div>
            <h3 style={{ marginTop: 26 }}>Página de confirmación</h3><p className="ge-sub-t">Configure las preferencias para la página final que aparece después de una reserva exitosa.</p>
            <div className="ge-radios">
              <label><input type="radio" checked={!x.gracias?.url} disabled={!editor} onChange={() => set("gracias", { ...x.gracias, url: "" })} /> Mensaje de agradecimiento</label>
              <label><input type="radio" checked={!!x.gracias?.url} disabled={!editor} onChange={() => set("gracias", { ...x.gracias, url: x.gracias?.url || "https://" })} /> Redirigir la URL</label>
            </div>
            {x.gracias?.url ? <label className="ge-campo">URL<input type="url" value={x.gracias.url} disabled={!editor} onChange={(e) => set("gracias", { ...x.gracias, url: e.target.value })} /></label>
              : <label className="ge-campo">Mensaje de agradecimiento<textarea rows={3} value={x.gracias?.mensaje ?? ""} disabled={!editor} placeholder="¡Tu llamada se ha confirmado! En breve me pondré en contacto contigo" onChange={(e) => set("gracias", { ...x.gracias, mensaje: e.target.value })} /></label>}
          </>}

          {sec === "notificaciones" && <>
            <h3>Notificaciones</h3><p className="ge-sub-t">Recordatorios que recibe el lead antes de la llamada. El aviso al equipo llega a Slack.</p>
            {x.recordatorios.map((r, i) => (
              <div key={i} className="ge-notif">
                <span>🔔 Recordatorio</span>
                <select value={r.canal} disabled={!editor} onChange={(e) => set("recordatorios", x.recordatorios.map((y, j) => (j === i ? { ...y, canal: e.target.value as Recordatorio["canal"] } : y)))}>
                  <option value="email">Correo electrónico</option><option value="whatsapp">WhatsApp</option></select>
                <div className="ge-num"><input type="number" min={1} value={r.antes_min} disabled={!editor} onChange={(e) => set("recordatorios", x.recordatorios.map((y, j) => (j === i ? { ...y, antes_min: Number(e.target.value) } : y)))} /><span>min antes</span></div>
                {editor && <button type="button" className="ge-ico" aria-label="Quitar" onClick={() => set("recordatorios", x.recordatorios.filter((_, j) => j !== i))}>🗑</button>}
              </div>
            ))}
            {editor && <button type="button" className="ge-mas" onClick={() => set("recordatorios", [...x.recordatorios, { canal: "email", antes_min: 60 }])}>+ Añadir recordatorio</button>}
            <p className="meta">Los envíos por email se activan cuando conectemos un proveedor de correo.</p>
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
