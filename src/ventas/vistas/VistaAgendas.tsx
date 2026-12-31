"use client";
// Configuración › Calendarios: un calendario por origen (webinar, orgánico…) y, debajo, sus enlaces de reserva.
// Cada enlace es una variante del calendario que puede cambiar closers, setter, horario y reglas;
// el editor ocupa la pantalla con secciones a la izquierda (Detalles básicos, Personal, Disponibilidad,
// Reglas de reserva y Configuración avanzada, con los Enlaces de reserva al final) y «Guardar cambios» arriba.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { leerPuestos } from "@/configuracion/puestos";
import { useMarketing } from "@/marketing/Contexto";
import { borrarAgenda, guardarAgenda, guardarFormulario, guardarPersona, leerAgendas, leerEquipo, leerFormularios } from "../datos";
import { FormularioCalendario, FormularioEnlace, SiNoCualifica } from "./FormularioCalendario";
import { MetricasCalendario } from "./MetricasCalendario";
import { EditorConfirmacion } from "./EditorConfirmacion";
import { origenesActuales, sistemaDe, sistemasDe, TIPOS_CALENDARIO } from "@/marketing/logica/origenes";
import { CON_RESULTADO, RESULTADOS, MIN_LLAMADAS_CIERRE, MODOS_AGENDA, MOMENTOS_EMBUDO, modoDe, notificacionesDe, porcentajesCierre, PREGUNTA_TELEFONO, slugDe, TITULO_EVENTO, type Agenda, type CondicionExtra, condicionesExtra, type DiaExtra, type Enlace, type Formulario, type Franja, type Horario, type Persona, type Recordatorio } from "../logica";
import { Franjas } from "./VistaEquipo";
import { RevisarCalendario } from "./RevisarCalendario";
import { lanzActual, leerEmbudosLanz } from "@/marketing/embudos/lanzamientos";
import { ConVariables } from "@/marketing/vistas/embudos/Variables";
import { EditorAvisos, type PestanaAvisos } from "./EditorAvisos";
import { EditorPixeles } from "./EditorPixeles";
import { FlujosEditor, RecetasPrellamada } from "./FlujosEditor";
import { EditorDescripcion } from "./EditorDescripcion";
import { CopiarDeOtro, copiarDe, sePuedeCopiar } from "./CopiarCalendario";
import { ReglasAtribucion } from "./ReglasAtribucion";
import { leerTipos, type TipoLlamada } from "@/crm/grabaciones";
import { leerFormularios as leerFrm, type Formulario as Frm } from "@/formularios/datos";

/** Dirección pública de reserva (agenda.fitmanpower.com cuando esté el DNS; mientras, la de la app). */
export const urlReserva = (slug: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/r/${slug}`;

/** Setter IA: valor que se guarda cuando el setteo lo hace la IA. */
export const SETTER_IA = "Setter IA";
/** Atribución automática: el setter se decidirá por quién participó en la conversación (reglas en Setting, más adelante). */
export const SETTER_AUTO = "Atribución automática";

/** Nombres de quien puede settear: personas del equipo con rol setter y usuarios con un puesto que trabaja de setter (por su email). */
function useSetters(equipo: Persona[], eid: string): string[] {
  const [puestoSetter, setPuestoSetter] = useState<string[]>([]);
  useEffect(() => {
    let vivo = true;
    Promise.all([supabase().rpc("mkt_usuarios", { p_empresa: eid }), leerPuestos(eid)]).then(([{ data }, puestos]) => {
      const deSetter = puestos.filter((p) => p.funcion === "setter").map((p) => p.k);
      if (vivo) setPuestoSetter(((data ?? []) as { email: string; puesto: string | null }[]).filter((u) => !!u.puesto && deSetter.includes(u.puesto)).map((u) => u.email.toLowerCase()));
    }, () => {});
    return () => { vivo = false; };
  }, [eid]);
  const nombres = new Set<string>();
  for (const p of equipo) if (p.activo && (p.roles.includes("setter") || (p.email && puestoSetter.includes(p.email.toLowerCase())))) nombres.add(p.nombre);
  for (const e of puestoSetter) if (!equipo.some((p) => p.email?.toLowerCase() === e)) nombres.add(e);
  return [...nombres].sort((a, b) => a.localeCompare(b));
}

/** Desplegable de setter: sin setter, atribución automática, la IA o una persona con rol/puesto de setter. «igual» = el del calendario (solo en enlaces). */
function SelectSetter({ valor, setters, editor, igual, onCambio }: { valor: string | null | undefined; setters: string[]; editor: boolean; igual?: string | null; onCambio: (v: string | null | undefined) => void }) {
  const v = valor === undefined ? "__igual" : valor === null || valor === "" ? "__sin" : valor;
  const otros = valor && valor !== SETTER_IA && valor !== SETTER_AUTO && !setters.includes(valor) ? [valor] : [];
  return (
    <select value={igual !== undefined ? (v === "__sin" ? "__igual" : v) : v === "__igual" ? "__sin" : v} disabled={!editor}
      onChange={(e) => onCambio(e.target.value === "__igual" ? undefined : e.target.value === "__sin" ? null : e.target.value)}>
      {igual !== undefined && <option value="__igual">Igual que el calendario ({igual || "sin setter"})</option>}
      {igual === undefined && <option value="__sin">Sin setter</option>}
      <option value={SETTER_AUTO}>⚡ {SETTER_AUTO}</option>
      <option value={SETTER_IA}>🤖 {SETTER_IA}</option>
      {setters.length > 0 && <optgroup label="Setters del equipo">{setters.map((n) => <option key={n} value={n}>{n}</option>)}</optgroup>}
      {otros.map((n) => <option key={n} value={n}>{n} (ya no es setter)</option>)}
    </select>
  );
}

const REC_BASE: Recordatorio[] = [{ canal: "email", antes_min: 1440 }, { canal: "email", antes_min: 360 }, { canal: "email", antes_min: 10 }];
const durTxt = (m: number) => (m % 60 === 0 ? `${m / 60} hr` : m > 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`);
const fechaTxt = (d?: string) => (d ? new Date(d).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" }) : "—");
/** Origen de un calendario: el sistema de captación (nivel 1) si es de Leads; si no, su tipo. */
const origenDe = (a: { fuente: string; tipo?: string }) => (a.tipo && a.tipo !== "leads" ? TIPOS_CALENDARIO.find((t) => t.k === a.tipo)?.t ?? a.tipo : sistemaDe(origenesActuales(), a.fuente)?.nombre ?? a.fuente);
const claveOrigen = (a: { fuente: string; tipo?: string }) => (a.tipo && a.tipo !== "leads" ? `tipo:${a.tipo}` : a.fuente);
/** Aviso mínimo en texto: 0,1667 h → «10 min». */
const avisoTxt = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : `${+h.toFixed(2)} h`);
const DIAS_H: [keyof Horario, string][] = [["1", "Lun"], ["2", "Mar"], ["3", "Mié"], ["4", "Jue"], ["5", "Vie"], ["6", "Sáb"], ["0", "Dom"]];
/** Lo que un enlace cambia respecto a su calendario, en frases cortas. */
function cambiosDe(e: Enlace, equipo: Persona[]): string[] {
  const out: string[] = [];
  const nom = (id: string) => equipo.find((p) => p.id === id)?.nombre.split(" ")[0] ?? "?";
  if (e.miembros?.length) out.push("Closers: " + e.miembros.map((m) => nom(m.equipo_id)).join(", "));
  if (e.momento) out.push("📍 " + e.momento);
  if (e.setter) out.push("Setter: " + e.setter);
  if (e.frm_preseleccion_id || e.frm_id) out.push("Formulario propio");
  if (e.tipo_llamada) out.push("Tipo de llamada propio");
  if (e.limite_horario && Object.keys(e.limite_horario).length) out.push("Horario propio");
  if (e.antelacion_h != null) out.push("Aviso " + avisoTxt(e.antelacion_h));
  if (e.ventana_dias != null) out.push(`${e.ventana_dias} días vista`);
  if (e.intervalo_min != null) out.push(`Cada ${e.intervalo_min} min`);
  if (e.por_hueco != null) out.push(`${e.por_hueco} por hueco`);
  if (e.reparto) out.push(e.reparto === "equitativo" ? "Reparto equitativo" : "Reparto por prioridad");
  return out;
}

const IcoCaja = () => <span aria-hidden style={{ fontSize: 15, lineHeight: 1 }}>🧰</span>;
const IcoLapiz = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg>;
const IcoCompartir = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M14 5l6 6-6 6M20 11H10a6 6 0 0 0-6 6v1" /></svg>;
const IcoVer = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>;

export function VistaAgendas() {
  const { sesion, editor, aviso } = useMarketing();
  const [agendas, setAgendas] = useState<(Agenda & { updated_at?: string })[] | null>(null);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [forms, setForms] = useState<Formulario[]>([]);
  // El calendario abierto y su sección van en la dirección (?c=…&s=…): al recargar se vuelve al mismo sitio.
  const [abierta, setAbierta] = useState<{ id: string; sec?: Seccion; enlace?: string } | null>(() => {
    if (typeof window === "undefined") return null;
    const q = new URLSearchParams(window.location.search), id = q.get("c");
    return id ? { id, sec: (q.get("s") as Seccion) || undefined } : null;
  });
  const [origen, setOrigen] = useState("");
  const [abiertos, setAbiertos] = useState<string[]>([]);
  const [revisar, setRevisar] = useState<{ a: Agenda; enlace: string | null } | null>(null);
  const [metricas, setMetricas] = useState<string | null>(null);
  const [estado, setEstado] = useState("activo");
  const [busca, setBusca] = useState("");
  const leer = () => Promise.all([leerAgendas(sesion.empresaId), leerEquipo(sesion.empresaId), leerFormularios(sesion.empresaId)])
    .then(([a, e, f]) => { setAgendas(a); setEquipo(e); setForms(f); }, (e) => aviso("No se pudieron leer: " + e.message));
  useEffect(() => { leer(); }, [sesion.empresaId]); // eslint-disable-line react-hooks/exhaustive-deps

  const crear = async () => {
    const n = (agendas?.length ?? 0) + 1;
    try {
      // Cada calendario tiene su propio formulario: se crea con las preguntas básicas.
      const fid = await guardarFormulario({ empresa_id: sesion.empresaId, nombre: `Formulario nuevo calendario ${n}`, preguntas: [{ id: "nombre", tipo: "texto", titulo: "Nombre completo", obligatoria: true, campo: "nombre" }, { id: "email", tipo: "email", titulo: "Email", obligatoria: true, campo: "email" }, PREGUNTA_TELEFONO], ajustes: { si_no_cualifica: "avisar" } });
      const id = await guardarAgenda({ empresa_id: sesion.empresaId, nombre: `Nuevo calendario ${n}`, slug: `calendario-${n}-${Math.random().toString(36).slice(2, 6)}`, fuente: origen && !origen.startsWith("tipo:") ? origen : "instagram", tipo: origen.startsWith("tipo:") ? origen.slice(5) : "leads", recordatorios: REC_BASE, orden: n, formulario_id: fid });
      await leer(); setAbierta({ id });
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
  };
  const copiar = async (slug: string) => { try { await navigator.clipboard.writeText(urlReserva(slug)); aviso("Enlace de reserva copiado"); } catch { window.prompt("Enlace:", urlReserva(slug)); } };

  if (!agendas) return <div className="empty">Cargando calendarios…</div>;
  const a = agendas.find((x) => x.id === abierta?.id);
  if (a) return <Editor key={a.id} a={a} equipo={equipo} forms={forms} editor={editor} aviso={aviso} onCerrar={() => { setAbierta(null); leer(); }} copiar={copiar} onFormNuevo={leer} seccion={abierta?.sec} enlace={abierta?.enlace} otras={agendas.filter((o) => o.id !== a.id)} />;

  const origenes = [...new Map(agendas.map((x) => [claveOrigen(x), origenDe(x)])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const filas = agendas.filter((x) => (!origen || claveOrigen(x) === origen) && (estado === "todo" || (estado === "activo") === x.activo) && (!busca || x.nombre.toLowerCase().includes(busca.toLowerCase())));
  return (
    <div className="gl">
      <section className="gl-main">
        <p className="gl-intro">Un calendario por origen. Dentro de cada uno, sus <b>enlaces de reserva</b>: variantes con otros closers, setter, horario o reglas. Lo que cambies en el calendario se aplica a todos sus enlaces, salvo lo que un enlace tenga propio.</p>
        <div className="gl-filtros">
          <select value={origen} onChange={(e) => setOrigen(e.target.value)} aria-label="Origen">
            <option value="">Origen: Todos</option>{origenes.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          <select value={estado} onChange={(e) => setEstado(e.target.value)} aria-label="Estado">
            <option value="todo">Estado: Todo</option><option value="activo">Estado: Activo</option><option value="inactivo">Estado: Inactivo ({agendas.filter((x) => !x.activo).length})</option>
          </select>
          <span className="sp" />
          <input type="search" placeholder="Nombre del calendario" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {agendas.length > 0 && <button className="btn ghost" type="button" onClick={() => setMetricas((filas[0] ?? agendas[0]).id)}>📊 Métricas</button>}
          {editor && <button className="gl-nuevo" type="button" onClick={crear}>+ Nuevo calendario</button>}
        </div>
        <div className="gl-tabla">
          <table>
            <thead><tr><th>Calendario y enlaces</th><th>Origen</th><th>Closers</th><th>Reglas</th><th>Estado</th><th>Actualizado</th><th></th></tr></thead>
            <tbody>
              {filas.map((x) => {
                const nombres = (ms: { equipo_id: string }[]) => ms.map((m) => equipo.find((p) => p.id === m.equipo_id)?.nombre.split(" ")[0] ?? "?").join(", ") || "—";
                const nEnl = x.enlaces?.length ?? 0, abierto = abiertos.includes(x.id);
                return [
                  <tr key={x.id} className="gl-cal">
                    <td><div className="gl-cal-nom">
                      {nEnl > 0 ? <button type="button" className="gl-plegar" aria-expanded={abierto} title={abierto ? "Ocultar enlaces" : "Ver enlaces"}
                        onClick={() => setAbiertos((v) => (abierto ? v.filter((k) => k !== x.id) : [...v, x.id]))}>{abierto ? "⌄" : "›"}</button> : <span className="gl-plegar" />}
                      <span><button type="button" className="gl-nom" onClick={() => setAbierta({ id: x.id })}>{x.nombre}</button>
                        <span className="gl-id"><button type="button" className="gl-copiar" title="Copiar enlace de reserva" onClick={() => copiar(x.slug)}>📋 Copiar enlace</button> /r/{x.slug} · principal{nEnl ? <> · <button type="button" className="gl-nenl" onClick={() => setAbiertos((v) => (abierto ? v.filter((k) => k !== x.id) : [...v, x.id]))}>{nEnl} {nEnl === 1 ? "enlace" : "enlaces"}</button></> : null}</span></span>
                    </div></td>
                    <td>{origenDe(x)}</td>
                    <td>{nombres(x.miembros)}</td>
                    <td className="gl-reglas">{durTxt(x.duracion_min)} · aviso {avisoTxt(Number(x.antelacion_h))} · {x.ventana_dias} días vista{x.setter ? ` · setter ${x.setter}` : ""}</td>
                    <td><span className={"gl-estado" + (x.activo ? " on" : "")}>{x.activo ? "Activo" : "Inactivo"}</span></td>
                    <td className="gl-fecha">{fechaTxt(x.updated_at)}</td>
                    <td className="gl-acc">
                      <button type="button" title="Revisar calendario: horas libres y por qué no" aria-label="Revisar calendario" onClick={() => setRevisar({ a: x, enlace: null })}><IcoCaja /></button>
                      <button type="button" title="Métricas: hasta dónde llega la gente" aria-label="Métricas" onClick={() => setMetricas(x.id)}>📊</button>
                      <button type="button" title="Editar" aria-label="Editar" onClick={() => setAbierta({ id: x.id })}><IcoLapiz /></button>
                      <button type="button" title="Copiar enlace de reserva" aria-label="Copiar enlace" onClick={() => copiar(x.slug)}><IcoCompartir /></button>
                      <a title="Abrir página de reserva" aria-label="Abrir página de reserva" href={`/r/${x.slug}`} target="_blank" rel="noreferrer"><IcoVer /></a>
                    </td>
                  </tr>,
                  ...(abierto ? x.enlaces ?? [] : []).map((e) => {
                    const on = x.activo && e.activo !== false, cambios = cambiosDe(e, equipo);
                    return (
                      <tr key={x.id + e.slug} className="gl-enl">
                        <td><button type="button" className="gl-nom" onClick={() => setAbierta({ id: x.id, sec: "enlaces", enlace: e.slug })}>↳ {e.nombre}</button><span className="gl-id"><button type="button" className="gl-copiar" title="Copiar enlace de reserva" onClick={() => copiar(e.slug)}>📋 Copiar enlace</button> /r/{e.slug}</span></td>
                        <td />
                        <td>{e.miembros?.length ? nombres(e.miembros) : <span className="gl-igual">igual</span>}</td>
                        <td className="gl-reglas">{cambios.filter((c) => !c.startsWith("Closers")).join(" · ") || <span className="gl-igual">igual que el calendario</span>}</td>
                        <td><span className={"gl-estado" + (on ? " on" : "")}>{on ? "Activo" : "Inactivo"}</span></td>
                        <td />
                        <td className="gl-acc">
                          <button type="button" title="Revisar este enlace: horas libres y por qué no" aria-label="Revisar enlace" onClick={() => setRevisar({ a: x, enlace: e.slug })}><IcoCaja /></button>
                          <button type="button" title="Editar enlace" aria-label="Editar enlace" onClick={() => setAbierta({ id: x.id, sec: "enlaces", enlace: e.slug })}><IcoLapiz /></button>
                          <button type="button" title="Copiar enlace de reserva" aria-label="Copiar enlace" onClick={() => copiar(e.slug)}><IcoCompartir /></button>
                          <a title="Abrir página de reserva" aria-label="Abrir página de reserva" href={`/r/${e.slug}`} target="_blank" rel="noreferrer"><IcoVer /></a>
                        </td>
                      </tr>
                    );
                  }),
                ];
              })}
              {!filas.length && <tr><td colSpan={7} className="gl-vacio">No hay calendarios con este filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {metricas && <MetricasCalendario agendas={agendas} inicial={metricas} onCerrar={() => setMetricas(null)} />}
      {revisar && <RevisarCalendario eid={sesion.empresaId} agenda={revisar.a} enlace={revisar.enlace} onCerrar={() => setRevisar(null)} />}
    </div>
  );
}

type Seccion = "basicos" | "enlaces" | "cualifica" | "personal" | "disponibilidad" | "reglas" | "formulario" | "notificaciones" | "pixeles";
const SECCIONES: { k: Seccion; t: string; avanzada?: boolean; consejo: string }[] = [
  { k: "basicos", t: "Detalles básicos", consejo: "Utiliza un nombre de reunión y una descripción claros para que los reservadores sepan exactamente lo que están programando." },
  { k: "cualifica", t: "Formulario", consejo: "Elige un formulario de Formularios o crea uno solo para este calendario. Con los datos de contacto antes de las preguntas puedes repescar a quien lo deja a medias." },
  { k: "personal", t: "Personal & ubicación", consejo: "Las configuraciones de prioridad influyen en la distribución de las reuniones cuando hay varios closers disponibles." },
  { k: "disponibilidad", t: "Disponibilidad", consejo: "El horario de cada closer se cambia en Configuración › Disponibilidad. Su Google Calendar oculta las horas ocupadas." },
  { k: "reglas", t: "Reglas de reserva", consejo: "Aumentar el aviso mínimo de programación evita reservas de última hora." },
  { k: "formulario", t: "Página de confirmación", avanzada: true, consejo: "Lo que ve el lead después de reservar." },
  { k: "notificaciones", t: "Automatizar prellamada", consejo: "Mensajes y estado de la llamada según el resultado (cualifica, requiere setteo, no cualifica): pasos en orden con esperas y «Si…». Y los avisos al equipo." },
  { k: "pixeles", t: "Enviar a píxeles", avanzada: true, consejo: "Manda a Meta (o a cualquier otra herramienta) solo los leads buenos: los que cualifican, los que hacen la llamada o los que compran. Así las campañas buscan más gente como ellos." },
  { k: "enlaces", t: "Enlaces de reserva", avanzada: true, consejo: "Un calendario por origen; cada enlace es una variante con sus closers, setter, horario o reglas. Lo que dejes igual sigue al calendario: si cambias los closers del calendario, cambian en todos los enlaces que no tengan los suyos." },
];

function Editor({ a, equipo, forms, editor, aviso, onCerrar, copiar, seccion, enlace, otras }: { a: Agenda; equipo: Persona[]; forms: Formulario[]; editor: boolean; aviso: (t: string) => void; onCerrar: () => void; copiar: (s: string) => void; onFormNuevo: () => Promise<unknown>; seccion?: Seccion; enlace?: string; otras: Agenda[] }) {
  const [x, setX] = useState<Agenda>(a);
  // «Copiar de otro calendario»: ver = vuelve a montar el apartado (editores que leen el valor al abrir); antes = para deshacer.
  const [ver, setVer] = useState(0);
  const [copiado, setCopiado] = useState<{ antes: Agenda; de: string; nota: string } | null>(null);
  const copiarDeOtro = async (de: Agenda, todo: boolean) => {
    try {
      const r = await copiarDe(x, de, todo ? "todo" : sec);
      setCopiado({ antes: x, de: de.nombre, nota: r.nota }); setX(r.x); setVer((v) => v + 1);
    } catch (e) { aviso("No se pudo copiar: " + (e as Error).message); }
  };
  const [sec, setSec] = useState<Seccion>(seccion ?? "basicos");
  const [avanzada, setAvanzada] = useState(!!SECCIONES.find((s) => s.k === seccion)?.avanzada);
  const [seguro, setSeguro] = useState(false);
  const [totales, setTotales] = useState<Record<string, number | null>>({});
  const [cierre, setCierre] = useState<Record<string, { pct: number; n: number }> | null>(null);
  const idsMiembros = x.miembros.map((m) => m.equipo_id).join(",");
  const diasCierre = x.reparto_cfg?.dias || 90;
  useEffect(() => {
    if (x.reparto !== "cualificacion" || !idsMiembros) return;
    let vivo = true;
    supabase().from("mkt_citas").select("equipo_id,estado").in("equipo_id", idsMiembros.split(",")).in("estado", CON_RESULTADO)
      .gte("inicio", new Date(Date.now() - diasCierre * 864e5).toISOString())
      .then(({ data }) => { if (vivo) setCierre(porcentajesCierre((data ?? []) as { equipo_id: string | null; estado: string }[])); });
    return () => { vivo = false; };
  }, [x.reparto, idsMiembros, diasCierre]);
  useEffect(() => {
    const u = new URL(window.location.href);
    u.searchParams.set("c", a.id); u.searchParams.set("s", sec);
    window.history.replaceState(null, "", u.toString());
  }, [a.id, sec]);
  useEffect(() => () => {
    const u = new URL(window.location.href);
    u.searchParams.delete("c"); u.searchParams.delete("s");
    window.history.replaceState(null, "", u.toString());
  }, []);
  const set = <K extends keyof Agenda>(k: K, v: Agenda[K]) => setX({ ...x, [k]: v });
  const num = (k: "duracion_min" | "intervalo_min" | "antelacion_h" | "ventana_dias" | "por_hueco", unidad: string) => (
    <div className="ge-num"><input type="number" min={k === "antelacion_h" ? 0 : 1} value={x[k]} disabled={!editor} onChange={(e) => set(k, Number(e.target.value))} /><span>{unidad}</span></div>
  );
  const closers = equipo.filter((p) => p.roles.includes("closer") || x.miembros.some((m) => m.equipo_id === p.id));
  const setters = useSetters(equipo, x.empresa_id);
  const fuera = closers.filter((p) => !x.miembros.some((m) => m.equipo_id === p.id));
  const guardar = async () => {
    const slug = slugDe(x.slug) || slugDe(x.nombre);
    try {
      const { id, empresa_id, ...resto } = x;
      delete (resto as { updated_at?: string }).updated_at;
      await guardarAgenda({ id, empresa_id, ...resto, slug, nombre: x.nombre.trim() || a.nombre });
      aviso("Cambios guardados"); setCopiado(null);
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

        <section className="ge-card" key={sec + ver}>
          {editor && sePuedeCopiar(sec) && (copiado
            ? <div className="cp-hecho"><span>⧉ Copiado de <b>{copiado.de}</b>.{copiado.nota} Revísalo y pulsa «Guardar cambios».</span>
                <button type="button" className="btn ghost" onClick={() => { setX(copiado.antes); setCopiado(null); setVer((v) => v + 1); }}>Deshacer</button>
                <button type="button" className="btn ghost" aria-label="Cerrar" onClick={() => setCopiado(null)}>×</button></div>
            : <CopiarDeOtro key={sec} sec={sec} otras={otras} onCopiar={copiarDeOtro} />)}
          {sec === "basicos" && <>
            <h3>Detalles básicos</h3><p className="ge-sub-t">Información básica para identificar este calendario.</p>
            <label className="ge-campo">Nombre del calendario<input type="text" value={x.nombre} disabled={!editor} onChange={(e) => set("nombre", e.target.value)} />
              <small>Nombre interno: el lead no lo ve en la página de reserva. Solo le llega si lo pones con {"{calendario}"} en el nombre del evento o en un aviso.</small></label>
            <ConVariables embudo={x.embudo_id} alElegir={(id) => set("embudo_id", id)}>
            <EditorDescripcion valor={x.descripcion ?? ""} onCambio={(h) => set("descripcion", h)} apariencia={x.apariencia ?? {}} onApariencia={(v) => set("apariencia", v)}
              editor={editor} duracion={x.duracion_min} slug={a.slug} empresa={a.empresa_id} agenda={a.id} />
            </ConVariables>
            <label className="ge-campo">URL personalizada<div className="ge-url"><span>/r/</span><input type="text" value={x.slug} disabled={!editor} onChange={(e) => set("slug", e.target.value)} /></div></label>
            <div className="ge-2">
              <label className="ge-campo">Tipo de calendario<select value={x.tipo ?? "leads"} disabled={!editor} onChange={(e) => set("tipo", e.target.value)}>{TIPOS_CALENDARIO.map((t) => <option key={t.k} value={t.k}>{t.t}</option>)}</select>
                <small>{TIPOS_CALENDARIO.find((t) => t.k === (x.tipo ?? "leads"))?.d}</small></label>
              {x.tipo === "contratacion" && <FormPreseleccion eid={x.empresa_id} valor={x.frm_preseleccion_id} onCambio={(v) => set("frm_preseleccion_id", v)} editor={editor} />}
              {x.tipo === "clientes" && <AjustesClientes x={x} set={set} editor={editor} />}
              {(x.tipo ?? "leads") === "leads" && <label className="ge-campo">Sistema de captación<select value={x.fuente} disabled={!editor} onChange={(e) => set("fuente", e.target.value)}>
                {!sistemasDe(origenesActuales()).some((s) => s.k === x.fuente) && <option value={x.fuente}>{origenDe({ fuente: x.fuente })} (antiguo)</option>}
                {sistemasDe(origenesActuales()).filter((s) => s.activo !== false || s.k === x.fuente).map((s) => <option key={s.k} value={s.k}>{s.icono} {s.nombre}</option>)}
              </select></label>}
            </div>
            <div className="ge-2">
              <label className="ge-campo">Setter de este calendario<SelectSetter valor={x.setter ?? null} setters={setters} editor={editor} onCambio={(v) => set("setter", v ?? null)} /></label>
              <SelectTipoLlamada empresa={x.empresa_id} valor={x.tipo_llamada ?? null} editor={editor} onCambio={(v) => set("tipo_llamada", v)} />
              <SelectEmbudo empresa={x.empresa_id} valor={x.embudo_id ?? null} editor={editor} onCambio={(v) => set("embudo_id", v)} />
            </div>
            {x.setter === SETTER_AUTO && <ReglasAtribucion empresa={x.empresa_id} valor={x.atribucion_id} onCambio={(v) => set("atribucion_id", v)} editor={editor} setters={setters} aviso={aviso} />}
            <label className="ge-switch"><input type="checkbox" checked={x.activo} disabled={!editor} onChange={(e) => set("activo", e.target.checked)} /><span />Calendario activo</label>
          </>}

          {sec === "enlaces" && <Enlaces x={x} set={set} equipo={equipo} editor={editor} copiar={copiar} abierto={enlace} aviso={aviso} />}

          {sec === "cualifica" && <FormularioCalendario x={x} set={set} editor={editor} aviso={aviso} viejos={forms} />}

          {sec === "personal" && <>
            <h3>Personal & ubicación de la reunión</h3><p className="ge-sub-t">Asigna personal a este calendario y establece dónde se llevarán a cabo las reuniones.</p>
            <TipoAgendamiento x={x} set={set} editor={editor} num={num} equipo={equipo} cierre={cierre} />
            <label className="ge-campo">Nombre del evento en Google Calendar<input type="text" value={x.titulo_evento ?? ""} disabled={!editor} placeholder={TITULO_EVENTO} onChange={(e) => set("titulo_evento", e.target.value || null)} />
              <small>Así se llama la llamada en el calendario del closer y del lead. Puedes usar {"{lead}"} (nombre del lead), {"{calendario}"} y {"{closer}"}. Vacío = «{TITULO_EVENTO}».</small></label>
            <p className="ge-lbl">Selecciona personal y asigna ubicación de la conferencia</p>
            {!!x.enlaces?.length && (() => {
              const igual = x.enlaces.filter((e) => !e.miembros?.length), propios = x.enlaces.filter((e) => e.miembros?.length);
              return <p className="fc-nota">{igual.length ? <>Estos closers valen también para {igual.length === x.enlaces.length ? "todos los enlaces" : "los enlaces"} <b>{igual.map((e) => e.nombre).join(", ")}</b>.</> : null}
                {propios.length ? <> {propios.map((e) => e.nombre).join(", ")} {propios.length === 1 ? "tiene" : "tienen"} closers propios (se cambian en «Enlaces de reserva»).</> : null}</p>;
            })()}
            <div className="ge-chips">
              {x.miembros.map((m) => { const p = equipo.find((q) => q.id === m.equipo_id); return <span key={m.equipo_id} className="ge-chip">{p?.nombre ?? "?"}{editor && <button type="button" aria-label="Quitar" onClick={() => set("miembros", x.miembros.filter((y) => y.equipo_id !== m.equipo_id))}>×</button>}</span>; })}
              {editor && fuera.length > 0 && <select value="" onChange={(e) => e.target.value && set("miembros", [...x.miembros, { equipo_id: e.target.value, prioridad: 0.5 }])}><option value="">+ Añadir</option>{fuera.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>}
            </div>
            {editor && (() => {
              const grupos: { t: string; ps: Persona[] }[] = [
                { t: "Todos los closers", ps: equipo.filter((p) => p.activo && p.roles.includes("closer")) },
                { t: "Todos los setters", ps: equipo.filter((p) => p.activo && p.roles.includes("setter")) },
                { t: "Todo el equipo", ps: equipo.filter((p) => p.activo) },
              ];
              return <div className="ge-grupos">
                <span>Añadir de golpe:</span>
                {grupos.map((g) => <button key={g.t} type="button" className="btn ghost" disabled={!g.ps.some((p) => !x.miembros.some((m) => m.equipo_id === p.id))} title={g.ps.length ? g.ps.map((p) => p.nombre).join(", ") : "No hay nadie activo con ese rol"} onClick={() => set("miembros", [...x.miembros, ...g.ps.filter((p) => !x.miembros.some((m) => m.equipo_id === p.id)).map((p) => ({ equipo_id: p.id, prioridad: 0.5 }))])}>+ {g.t}</button>)}
                <small>Después quita con la × a quien no quieras. Si un botón sale gris, ya están todos (o no hay nadie activo con ese rol en Equipo).</small>
              </div>;
            })()}
            {!!x.miembros.length && <p className="meta">«Máx. llamadas al día aquí» cuenta solo este calendario. «Máx. al día en total» suma todos los calendarios de esa persona y se guarda en su ficha. Cuando llega al máximo, ese día ya no se le ofrecen horas (las llamadas canceladas no cuentan).</p>}
            {x.miembros.map((m) => {
              const p = equipo.find((q) => q.id === m.equipo_id);
              return (
                <div key={m.equipo_id} className="ge-miembro">
                  <span className="ge-ini">{(p?.nombre ?? "?").split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
                  <b>{p?.nombre ?? "?"}</b>
                  <label className="ge-campo">Prioridad<select value={m.prioridad} disabled={!editor} onChange={(e) => set("miembros", x.miembros.map((y) => (y.equipo_id === m.equipo_id ? { ...y, prioridad: Number(e.target.value) } : y)))}>
                    <option value={1}>Prioridad alta</option><option value={0.5}>Prioridad media</option><option value={0}>Prioridad baja</option></select></label>
                  <label className="ge-campo">Máx. llamadas al día aquí<input type="number" min={0} placeholder="Sin límite" value={m.max_dia ?? ""} disabled={!editor}
                    onChange={(e) => set("miembros", x.miembros.map((y) => (y.equipo_id === m.equipo_id ? { ...y, max_dia: e.target.value === "" || Number(e.target.value) <= 0 ? null : Number(e.target.value) } : y)))} /></label>
                  {p && <label className="ge-campo">Máx. al día en total<input type="number" min={0} placeholder="Sin límite" defaultValue={totales[p.id] ?? p.max_llamadas_dia ?? ""} disabled={!editor}
                    title="Suma las llamadas de todos los calendarios. Se guarda al salir de la casilla y vale para todos los calendarios."
                    onBlur={async (e) => {
                      const v = e.target.value === "" || Number(e.target.value) <= 0 ? null : Number(e.target.value);
                      if (v === (totales[p.id] ?? p.max_llamadas_dia ?? null)) return;
                      try { await guardarPersona({ id: p.id, empresa_id: p.empresa_id, max_llamadas_dia: v }); setTotales({ ...totales, [p.id]: v }); aviso(`Máximo total de ${p.nombre.split(" ")[0]} guardado`); }
                      catch (err) { aviso("No se pudo guardar: " + (err as Error).message); }
                    }} /></label>}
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
            <h3>Reglas de reserva</h3><p className="ge-sub-t">Qué horas ve el lead y cuándo puede reservar.</p>
            <div className="ge-2">
              <label className="ge-campo">Duración de la reunión{num("duracion_min", "Minutos")}
                <small>Lo que dura cada llamada.</small></label>
              <label className="ge-campo">Cada cuánto se ofrece una hora{num("intervalo_min", "Minutos")}
                <small>Separación entre las horas que ve el lead. Ej.: con 30 min salen 10:00, 10:30, 11:00…; con 60 min, 10:00, 11:00…</small></label>
              <label className="ge-campo">Aviso mínimo<Aviso v={Number(x.antelacion_h)} editor={editor} onChange={(v) => set("antelacion_h", v ?? 0)} />
                <small>Tiempo mínimo entre que reserva y la llamada. Elige minutos u horas a la derecha. Ej.: 2 horas → a las 10:00 la primera hora que ve es las 12:00.</small></label>
              <div><label className="ge-campo">Hasta cuántos días por delante{num("ventana_dias", "Días")}
                <small>Cuántos días hacia el futuro puede elegir el lead, empezando hoy.</small></label>
                <label className="ge-switch"><input type="checkbox" checked={x.solo_dias_disponibles} disabled={!editor} onChange={(e) => set("solo_dias_disponibles", e.target.checked)} /><span />Contar solo los días con horas libres</label>
                <small className="meta">Activado: «5 días» son 5 días en los que hay hueco (se saltan los días sin horario o llenos). Desactivado: los 5 días siguientes del calendario, tengan hueco o no.</small></div>
              <label className="ge-campo">Tiempo libre antes de la llamada<div className="ge-num"><input type="number" min={0} value={x.margen_antes_min ?? 0} disabled={!editor} onChange={(e) => set("margen_antes_min", Math.max(0, Number(e.target.value)))} /><span>Minutos</span></div>
                <small>No se ofrece una hora si la persona tiene algo (otra llamada o un evento de Google) que termina menos de estos minutos antes.</small></label>
              <label className="ge-campo">Tiempo libre después de la llamada<div className="ge-num"><input type="number" min={0} value={x.margen_despues_min ?? 0} disabled={!editor} onChange={(e) => set("margen_despues_min", Math.max(0, Number(e.target.value)))} /><span>Minutos</span></div>
                <small>Igual, pero después: para tomar notas o descansar antes de lo siguiente.</small></label>
              <label className="ge-campo">Máximo de reservas a la misma hora (por persona){num("por_hueco", "")}
                <small>1 = cada persona solo tiene una llamada a cada hora. Más de 1 solo tiene sentido en llamadas grupales.</small></label>
            </div>
            <DiaExtraEditor v={x.dia_extra ?? {}} editor={editor} onChange={(v) => set("dia_extra", v)} />
          </>}

          {sec === "formulario" && <>
            <h3>Página de confirmación</h3><p className="ge-sub-t">Lo que ve el lead nada más reservar. Puedes tener una distinta según el resultado del formulario: cualifica, requiere setteo o no cualifica. Monta cada una con bloques y mira el resultado a la derecha.</p>
            <ConVariables embudo={x.embudo_id} alElegir={(id) => set("embudo_id", id)}>
            <EditorConfirmacion x={x} set={set} editor={editor} />
            <p className="ge-lbl gfc-tit">Si no cualifica</p>
            <SiNoCualifica x={x} set={set} editor={editor} />
            </ConVariables>
          </>}

          {sec === "pixeles" && <>
            <h3>Enviar a píxeles</h3><p className="ge-sub-t">Avisa a Meta (API de conversiones, desde el servidor) o a cualquier otra herramienta (webhook) cuando alguien reserva o cuando la llamada pasa a un estado, y si quieres solo si cualifica. Así las campañas aprenden de los leads cualificados.</p>
            <EditorPixeles x={x} set={set} editor={editor} aviso={aviso} />
          </>}

          {sec === "notificaciones" && <>
            <h3>Automatizar prellamada <small className="ge-sub-t">(mensajes y estado)</small></h3>
            <ConVariables embudo={x.embudo_id} alElegir={(id) => set("embudo_id", id)}>
            <PrellamadaPorResultado x={x} set={set} editor={editor} aviso={aviso} equipo={equipo} />
            {(x.flujos ?? []).some((f) => !f.resultado) && <details className="flu-avanzadas">
              <summary>Otras automatizaciones (antiguas, para todos los resultados)</summary>
              <FlujosEditor x={x} set={set} editor={editor} aviso={aviso} />
            </details>}
            </ConVariables>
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

/** Aviso mínimo en minutos u horas (se guarda en horas). vacio = «igual que el calendario» (enlaces). */
function Aviso({ v, editor, onChange, vacio }: { v: number | undefined; editor: boolean; onChange: (h: number | undefined) => void; vacio?: number }) {
  const [unidad, setUnidad] = useState<"min" | "h">(() => ((v ?? vacio ?? 1) < 1 ? "min" : "h"));
  const val = v == null ? "" : unidad === "min" ? Math.round(v * 60) : +v.toFixed(2);
  return (
    <div className="ge-num ge-aviso">
      <input type="number" min={0} value={val} disabled={!editor} placeholder={vacio != null ? avisoTxt(vacio) : ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value) / (unidad === "min" ? 60 : 1))} />
      <select value={unidad} disabled={!editor} onChange={(e) => setUnidad(e.target.value as "min" | "h")}><option value="min">minutos</option><option value="h">horas</option></select>
    </div>
  );
}

const OPC: { k: "ventana_dias" | "intervalo_min" | "por_hueco"; t: string; u: string }[] = [
  { k: "ventana_dias", t: "Días vista", u: "días" }, { k: "intervalo_min", t: "Intervalo", u: "min" }, { k: "por_hueco", t: "Citas por hueco", u: "" },
];
function Enlaces({ x, set, equipo, editor, copiar, abierto, aviso }: { x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; equipo: Persona[]; editor: boolean; copiar: (s: string) => void; abierto?: string; aviso: (t: string) => void }) {
  const es = x.enlaces ?? [];
  const [abiertos, setAbiertos] = useState<string[]>(abierto ? [abierto] : es.length === 1 ? [es[0].slug] : []);
  const cambiar = (i: number, c: Partial<Enlace>) => set("enlaces", es.map((e, j) => (j === i ? { ...e, ...c } : e)));
  const slugLibre = (base: string) => { let n = es.length + 2; while (es.some((e) => e.slug === `${base}-${n}`)) n++; return `${base}-${n}`; };
  const nuevo = (copia?: Enlace) => {
    const slug = slugLibre(x.slug);
    set("enlaces", [...es, copia ? { ...copia, slug, nombre: copia.nombre + " (copia)" } : { slug, nombre: `Enlace ${es.length + 2}` }]);
    setAbiertos((v) => [...v, slug]);
  };
  const closers = equipo.filter((p) => (p.activo && p.roles.includes("closer")) || x.miembros.some((m) => m.equipo_id === p.id));
  const setters = useSetters(equipo, x.empresa_id);
  const nombreDe = (id: string) => equipo.find((p) => p.id === id)?.nombre ?? "?";
  return <>
    <h3>Enlaces de reserva</h3>
    <p className="ge-sub-t">Variantes de este calendario (mismos avisos y página de confirmación). Cada enlace puede tener su formulario, closers, setter, horario y reglas; lo que dejes «igual» sigue al calendario y cambia cuando cambies el calendario.</p>
    <div className="gen">
      <div className="gen-fila gen-principal">
        <span className="gen-n"><b>Principal</b><small>/r/{x.slug}</small></span>
        <span className="meta">Ajustes del calendario · {x.miembros.map((m) => nombreDe(m.equipo_id)).join(", ") || "sin closers"}{x.setter ? ` · setter ${x.setter}` : ""}</span>
        <button type="button" className="ge-ico" title="Copiar enlace" onClick={() => copiar(x.slug)}><IcoCompartir /></button>
      </div>
      {es.map((e, i) => {
        const propios = e.miembros?.length ? e.miembros : null;
        const lim = e.limite_horario && Object.keys(e.limite_horario).length ? e.limite_horario : null;
        const on = e.activo !== false, open = abiertos.includes(e.slug), cambios = cambiosDe(e, equipo);
        const toggle = () => setAbiertos((v) => (open ? v.filter((s) => s !== e.slug) : [...v, e.slug]));
        return (
          <div key={i} className={"gen-fila" + (on ? "" : " off")}>
            <div className="gen-cab">
              <button type="button" className="gen-abrir" aria-expanded={open} onClick={toggle}>{open ? "⌄" : "›"}</button>
              <input type="text" className="gen-nombre" value={e.nombre} disabled={!editor} onChange={(v) => cambiar(i, { nombre: v.target.value })} />
              <div className="ge-url gen-url"><span>/r/</span><input type="text" value={e.slug} disabled={!editor} onChange={(v) => cambiar(i, { slug: slugDe(v.target.value) })} /></div>
              <label className="ge-switch" title="Un enlace desactivado no deja reservar"><input type="checkbox" checked={on} disabled={!editor} onChange={(v) => cambiar(i, { activo: v.target.checked ? undefined : false })} /><span />Activo</label>
              <button type="button" className="ge-ico" title="Copiar enlace" onClick={() => copiar(e.slug)}><IcoCompartir /></button>
              {editor && <button type="button" className="ge-ico" title="Duplicar enlace" onClick={() => nuevo(e)}>⧉</button>}
              {editor && <button type="button" className="ge-ico" title="Quitar enlace" onClick={() => set("enlaces", es.filter((_, j) => j !== i))}>🗑</button>}
            </div>
            {!open && <button type="button" className="gen-resumen" onClick={toggle}>{cambios.length ? cambios.join(" · ") : "Igual que el calendario"}</button>}
            {open && <>
              <div className="gen-bloque">
                <p className="ge-lbl">Closers</p>
                <div className="ge-radios">
                  <label><input type="radio" checked={!propios} disabled={!editor} onChange={() => cambiar(i, { miembros: undefined })} /> Los del calendario ({x.miembros.map((m) => nombreDe(m.equipo_id).split(" ")[0]).join(", ") || "ninguno"})</label>
                  <label><input type="radio" checked={!!propios} disabled={!editor} onChange={() => cambiar(i, { miembros: x.miembros.length ? x.miembros.map((m) => ({ ...m })) : closers.slice(0, 1).map((p) => ({ equipo_id: p.id, prioridad: 0.5 })) })} /> Solo estos:</label>
                </div>
                {propios && <div className="gen-closers">{closers.map((p) => {
                  const m = propios.find((y) => y.equipo_id === p.id);
                  return <label key={p.id} className="gd-ck"><input type="checkbox" checked={!!m} disabled={!editor}
                    onChange={(v) => { const n = v.target.checked ? [...propios, { equipo_id: p.id, prioridad: x.miembros.find((y) => y.equipo_id === p.id)?.prioridad ?? 0.5 }] : propios.filter((y) => y.equipo_id !== p.id); cambiar(i, { miembros: n.length ? n : undefined }); }} />{p.nombre}</label>;
                })}</div>}
              </div>
              <FormularioEnlace x={x} valor={e.frm_id} onCambio={(v) => cambiar(i, { frm_id: v })} editor={editor} aviso={aviso} />
              <div className="gen-opc">
                <SelectTipoLlamada empresa={x.empresa_id} valor={e.tipo_llamada ?? null} igual={x.tipo_llamada ?? null} editor={editor} onCambio={(v) => cambiar(i, { tipo_llamada: v || undefined })} />
                {x.tipo === "contratacion" && <FormPreseleccion eid={x.empresa_id} valor={e.frm_preseleccion_id} igual={x.frm_preseleccion_id ?? null} onCambio={(v) => cambiar(i, { frm_preseleccion_id: v ?? undefined })} editor={editor} />}
                <label className="ge-campo" title="Dónde se manda este enlace. Se guarda en la llamada y en la ficha del lead para saber en qué momento del embudo agendó.">Momento del embudo
                  <input type="text" list="momentos-embudo" value={e.momento ?? ""} disabled={!editor} placeholder="Ej.: En la clase en directo" onChange={(v) => cambiar(i, { momento: v.target.value || undefined })} /></label>
                <label className="ge-campo">Setter<SelectSetter valor={e.setter} setters={setters} editor={editor} igual={x.setter ?? ""} onCambio={(v) => cambiar(i, { setter: v })} /></label>
                <label className="ge-campo">Aviso mínimo<Aviso v={e.antelacion_h} vacio={Number(x.antelacion_h)} editor={editor} onChange={(h) => cambiar(i, { antelacion_h: h })} /></label>
                {OPC.map((o) => (
                  <label key={o.k} className="ge-campo">{o.t}<input type="number" min={1} value={e[o.k] ?? ""} disabled={!editor}
                    placeholder={`igual (${x[o.k]}${o.u ? " " + o.u : ""})`} onChange={(v) => cambiar(i, { [o.k]: v.target.value === "" ? undefined : Number(v.target.value) })} /></label>
                ))}
                <label className="ge-campo">Reparto<select value={e.reparto ?? ""} disabled={!editor} onChange={(v) => cambiar(i, { reparto: (v.target.value || undefined) as Enlace["reparto"] })}>
                  <option value="">Igual</option><option value="disponibilidad">Por prioridad</option><option value="equitativo">Equitativo</option><option value="cualificacion">Por cualificación</option></select></label>
              </div>
              <div className="gen-bloque">
                <p className="ge-lbl">Horario</p>
                <div className="ge-radios">
                  <label><input type="radio" checked={!lim} disabled={!editor} onChange={() => cambiar(i, { limite_horario: undefined })} /> El horario de cada closer</label>
                  <label><input type="radio" checked={!!lim} disabled={!editor} onChange={() => cambiar(i, { limite_horario: { "1": [["10:00", "20:00"]], "2": [["10:00", "20:00"]], "3": [["10:00", "20:00"]], "4": [["10:00", "20:00"]], "5": [["10:00", "20:00"]] } })} /> Solo en estas horas (hora de España, dentro del horario de cada closer)</label>
                </div>
                {lim && <div className="gen-horario">{DIAS_H.map(([d, t]) => {
                  const fr = lim[d];
                  const setDia = (v: [string, string][] | undefined) => { const n = { ...lim }; if (v?.length) n[d] = v; else delete n[d]; cambiar(i, { limite_horario: n }); };
                  return (
                    <div key={d} className="gen-dia">
                      <label className="gd-ck"><input type="checkbox" checked={!!fr?.length} disabled={!editor} onChange={(v) => setDia(v.target.checked ? [["10:00", "20:00"]] : undefined)} />{t}</label>
                      {fr?.length ? <Franjas v={fr} editor={editor} set={(v) => setDia(v)} /> : <span className="meta">Cerrado</span>}
                    </div>
                  );
                })}</div>}
              </div>
            </>}
          </div>
        );
      })}
    </div>
    <datalist id="momentos-embudo">{MOMENTOS_EMBUDO.map((m) => <option key={m} value={m} />)}</datalist>
    <p className="meta">📍 Momento del embudo: pon en cada enlace dónde lo mandas (en clase, por el setter, en un email, en el grupo…). Si el mismo enlace sale en varios sitios, añade <code>?momento=Email</code> al final y manda ese valor.</p>
    {editor && <button type="button" className="ge-mas" onClick={() => nuevo()}>+ Añadir enlace</button>}
  </>;
}

const DIAS_SEM: [string, string][] = [["1", "L"], ["2", "M"], ["3", "X"], ["4", "J"], ["5", "V"], ["6", "S"], ["0", "D"]];
const FRANJAS_TIPO: { t: string; f: Franja }[] = [{ t: "Mañana", f: ["08:00", "14:00"] }, { t: "Tarde", f: ["14:00", "21:00"] }];
function CondicionExtraFila({ c, editor, onChange }: { c: CondicionExtra; editor: boolean; onChange: (c: CondicionExtra) => void }) {
  const set = (d: Partial<CondicionExtra>) => onChange({ ...c, ...d });
  const cf = c.cuenta_franja ?? null;
  return <>
    <div className="ge-frase">
      <b>Si quedan menos de</b>
      <input type="number" min={1} value={c.menos_de ?? 1} disabled={!editor} onChange={(e) => set({ menos_de: Math.max(1, Number(e.target.value)) })} />
      <b title="Cada hora que ve el lead cuenta como una (10:00, 10:30…)">horas para elegir</b>
      <select value={c.en_dias === 1 ? "manana" : c.en_dias ? "prox" : "todo"} disabled={!editor} onChange={(e) => set({ en_dias: e.target.value === "manana" ? 1 : e.target.value === "prox" ? 2 : 0 })}>
        <option value="todo">en todo el calendario</option><option value="manana">en el primer día que se puede reservar</option><option value="prox">en los próximos…</option>
      </select>
      {!!c.en_dias && c.en_dias > 1 && <><input type="number" min={1} max={30} value={c.en_dias} disabled={!editor} onChange={(e) => set({ en_dias: Math.max(1, Number(e.target.value)) })} /><b>días</b></>}
      <select value={cf ? (FRANJAS_TIPO.find((y) => y.t === c.cuenta_nombre) ? c.cuenta_nombre : "otra") : "dia"} disabled={!editor} onChange={(e) => {
        const y = FRANJAS_TIPO.find((z) => z.t === e.target.value);
        if (e.target.value === "dia") set({ cuenta_franja: null, cuenta_nombre: "" });
        else if (y) set({ cuenta_franja: y.f, cuenta_nombre: y.t });
        else set({ cuenta_franja: cf ?? ["16:00", "20:00"], cuenta_nombre: "Franja" });
      }}>
        <option value="dia">a cualquier hora</option>
        {FRANJAS_TIPO.map((y) => <option key={y.t} value={y.t}>por la {y.t.toLowerCase()}</option>)}
        <option value="otra">en esta franja…</option>
      </select>
    </div>
    {cf && <div className="ge-frase ge-frase-sub">
      <span>Para ti, «{c.cuenta_nombre || "franja"}» es de</span>
      <input type="time" value={cf[0]} disabled={!editor} onChange={(e) => set({ cuenta_franja: [e.target.value, cf[1]] })} />
      <span>a</span>
      <input type="time" value={cf[1]} disabled={!editor} onChange={(e) => set({ cuenta_franja: [cf[0], e.target.value] })} />
      <small>(hora de España). Solo cuentan las horas libres que empiezan en esta franja.</small>
    </div>}
  </>;
}
const condTxt = (c: CondicionExtra) => {
  const cf = c.cuenta_franja?.[0] && c.cuenta_franja?.[1] ? c.cuenta_franja : null, n = (c.cuenta_nombre || "").toLowerCase();
  return `quedan menos de ${c.menos_de ?? 1} horas libres${cf ? ` ${!n || n === "franja" ? `entre ${cf[0]} y ${cf[1]}` : `por la ${n}`}` : ""}${c.en_dias === 1 ? " en el primer día que se puede reservar" : c.en_dias ? ` en los próximos ${c.en_dias} días` : ""}`;
};

function DiaExtraEditor({ v, editor, onChange }: { v: DiaExtra; editor: boolean; onChange: (v: DiaExtra) => void }) {
  const set = (c: Partial<DiaExtra>) => onChange({ ...v, ...c });
  const franja = v.franjas?.[0];
  const conds = condicionesExtra(v);
  // Se guardan en `condiciones`; la primera también arriba (compatibilidad con lo ya guardado).
  const setConds = (cs: CondicionExtra[]) => {
    const p = cs[0] ?? {};
    set({ condiciones: cs, menos_de: p.menos_de, en_dias: p.en_dias, cuenta_franja: p.cuenta_franja ?? null, cuenta_nombre: p.cuenta_nombre ?? "" });
  };
  const cf = conds.map((c) => (c.cuenta_franja?.[0] && c.cuenta_franja?.[1] ? c : null)).find(Boolean) ?? null;
  const nombreCf = cf ? (cf.cuenta_nombre || "esa franja").toLowerCase() : "";
  const diasTxt = v.dias?.length ? DIAS_SEM.filter(([k]) => v.dias!.includes(k)).map(([, t]) => t).join(", ") : "cualquier día";
  return (
    <div className="ge-extra">
      <label className="ge-switch"><input type="checkbox" checked={!!v.activo} disabled={!editor} onChange={(e) => set({ activo: e.target.checked })} /><span />Abrir más días cuando se llene</label>
      <p className="meta">Para que nadie se quede sin poder agendar: si quedan pocas horas libres, la app abre automáticamente el siguiente día (más allá de los días por delante). Cuando vuelve a haber horas, ese día deja de ofrecerse.</p>
      {v.activo && <>
        {conds.map((c, i) => <div key={i} className="ge-cond">
          {i > 0 && <div className="ge-cond-o">o</div>}
          <div className="ge-cond-fila">
            <div><CondicionExtraFila c={c} editor={editor} onChange={(n) => setConds(conds.map((y, j) => (j === i ? n : y)))} /></div>
            {editor && conds.length > 1 && <button type="button" className="ge-cond-x" title="Quitar esta condición" onClick={() => setConds(conds.filter((_, j) => j !== i))}>✕</button>}
          </div>
        </div>)}
        {editor && <button type="button" className="btn ghost ge-cond-mas" onClick={() => setConds([...conds, { menos_de: 4 }])}>+ Añadir otra condición (se abre si se cumple cualquiera)</button>}
        <div className="ge-frase">
          <b>Entonces, abrir hasta</b>
          <input type="number" min={1} max={7} value={v.max ?? 1} disabled={!editor} onChange={(e) => set({ max: Math.max(1, Number(e.target.value)) })} />
          <b>días más, solo estos días de la semana:</b>
          <div className="ge-dias">{DIAS_SEM.map(([k, t]) => {
            const on = !v.dias?.length || v.dias.includes(k);
            return <button key={k} type="button" className={on ? "on" : ""} disabled={!editor} onClick={() => {
              const act = v.dias?.length ? v.dias : DIAS_SEM.map(([d]) => d);
              const n = on ? act.filter((d) => d !== k) : [...act, k];
              set({ dias: n.length === 7 ? [] : n });
            }}>{t}</button>;
          })}</div>
        </div>
        <div className="ge-campo">En ese día nuevo se ofrece
          <div className="ge-radios">
            <label><input type="radio" checked={!franja && !v.solo_franja} disabled={!editor} onChange={() => set({ franjas: [], solo_franja: false })} /> El horario normal de cada persona</label>
            {cf?.cuenta_franja && <label><input type="radio" checked={!franja && !!v.solo_franja} disabled={!editor} onChange={() => set({ franjas: [], solo_franja: true })} /> Solo {nombreCf === "franja" ? "esa franja" : `la ${nombreCf}`} ({cf.cuenta_franja[0]}–{cf.cuenta_franja[1]}), dentro de su horario</label>}
            <label><input type="radio" checked={!!franja} disabled={!editor} onChange={() => set({ franjas: [["10:00", "14:00"]], solo_franja: false })} /> Este horario:</label>
          </div>
          {franja && <div className="ge-horas">
            <input type="time" value={franja[0]} disabled={!editor} onChange={(e) => set({ franjas: [[e.target.value, franja[1]]] })} />
            <span>a</span>
            <input type="time" value={franja[1]} disabled={!editor} onChange={(e) => set({ franjas: [[franja[0], e.target.value]] })} />
          </div>}
        </div>
        <p className="ge-resumen">En resumen: si {conds.map(condTxt).join(" o si ")}, se abre{(v.max ?? 1) > 1 ? `n hasta ${v.max} días más` : " 1 día más"} ({diasTxt}). Nunca se abre un día que la persona haya cerrado a propósito.</p>
      </>}
    </div>
  );
}

/** Personal › Tipo de agendamiento y, si toca, cómo se reparten las llamadas. Cada opción explica exactamente qué hace. */
const REPARTOS: { k: Agenda["reparto"]; t: string; como: string[] }[] = [
  { k: "disponibilidad", t: "Optimizar para la disponibilidad", como: [
    "Para cada hora, la app mira quién está libre: tiene horario ese día, no tiene otra llamada en la app y no tiene nada ocupado en su Google Calendar (también eventos personales).",
    "Si a esa hora hay varios libres, la llamada va al de prioridad más alta; si empatan, al que menos llamadas lleva (últimos 30 días, o los que elijas en «equitativa»).",
    "Así se aprovechan al máximo las horas libres, pero quien tenga más horario o más prioridad se lleva más llamadas.",
  ] },
  { k: "equitativo", t: "Optimizar para una distribución equitativa", como: [
    "Para cada hora se miran igual las personas libres (horario, llamadas de la app y Google Calendar).",
    "Entre las libres, la llamada va a quien menos llamadas lleva en los últimos días que elijas abajo (cuentan también las que ya tiene agendadas; las canceladas no). Si empatan, al de más prioridad.",
    "Las horas que se ofrecen al lead son las mismas que con «disponibilidad»: solo cambia a quién se asigna cada reserva.",
  ] },
  { k: "cualificacion", t: "Distribuir por cualificación", como: [
    "Las horas que ve el lead son las mismas: solo cambia a quién se asigna la llamada entre las personas libres a esa hora.",
    "Si el lead CUALIFICA (según el formulario), la llamada va primero a quien mejor cierra; si «requiere setteo» o no cualifica, va primero a los demás, para guardar las horas de los mejores.",
    "Automático: «mejor» = más % de cierre (cerradas ÷ cerradas + no cerradas) en los últimos días que elijas. Con menos de " + MIN_LLAMADAS_CIERRE + " llamadas terminadas se le pone la media del equipo, para no premiar ni castigar por una o dos llamadas.",
    "Manual: tú pones el orden. El lead bueno va al 1.º si está libre a esa hora; si no, al 2.º; si no, al 3.º… Los que no están en el orden van después. El resto de leads van al revés (primero quien no está en el orden), para guardar las horas de los mejores.",
    "Qué es un lead «bueno» lo eliges tú: que cualifique, que tenga más puntuación (que la media o un mínimo), o las dos cosas.",
    "Si empatan, manda la prioridad de cada persona y después quien menos llamadas lleva.",
  ] },
];
function TipoAgendamiento({ x, set, editor, num, equipo, cierre }: { x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; editor: boolean; num: (k: "por_hueco", u: string) => React.ReactNode; equipo: Persona[]; cierre: Record<string, { pct: number; n: number }> | null }) {
  const cfg = x.reparto_cfg ?? {};
  const setCfg = (c: Partial<NonNullable<Agenda["reparto_cfg"]>>) => set("reparto_cfg", { ...cfg, ...c });
  const modo = modoDe(x), m = MODOS_AGENDA.find((y) => y.k === modo)!;
  const reparto = REPARTOS.find((r) => r.k === x.reparto) ?? REPARTOS[0];
  return <>
    <p className="ge-lbl">Tipo de agendamiento</p>
    <div className="gta-modos">
      {MODOS_AGENDA.map((y) => <label key={y.k} className={"gta-modo" + (y.k === modo ? " on" : "")}>
        <input type="radio" checked={y.k === modo} disabled={!editor} onChange={() => set("modo", y.k)} />
        <b>{y.t}</b><span>{y.corto}</span>
      </label>)}
    </div>
    <div className="gta-como"><b>Cómo funciona</b><ul>{m.como.map((t, i) => <li key={i}>{t}</li>)}</ul>
      {modo === "individual" && x.miembros.length > 1 && <p className="gfc-warn">Hay {x.miembros.length} personas en este calendario: en «Individual» deja solo una.</p>}
      {modo === "colectivo" && x.miembros.length < 2 && <p className="gfc-warn">Añade al menos dos personas para una llamada colectiva.</p>}
    </div>
    {modo === "grupal" && <label className="ge-campo">Máximo de leads por hora (por persona){num("por_hueco", "")}</label>}
    {(modo === "rotativo" || modo === "grupal") && <>
      <p className="ge-lbl">Cómo se reparten las llamadas</p>
      <div className="ge-radios">
        {REPARTOS.map((r) => <label key={r.k}><input type="radio" checked={x.reparto === r.k} disabled={!editor} onChange={() => set("reparto", r.k)} /> {r.t}</label>)}
      </div>
      <div className="gta-como"><b>{reparto.t}</b><ul>{reparto.como.map((t, i) => <li key={i}>{t}</li>)}</ul>
        {x.reparto === "equitativo" && <div className="gta-cual">
          <label className="ge-campo">Al que menos llamadas lleva en los últimos
            <span className="gta-linea"><input type="number" min={1} max={365} value={cfg.llamadas_dias || 30} disabled={!editor} onChange={(e) => setCfg({ llamadas_dias: Math.max(1, Math.min(365, Number(e.target.value) || 30)) })} /> días, contando
              <select value={cfg.llamadas_de ?? "calendario"} disabled={!editor} onChange={(e) => setCfg({ llamadas_de: e.target.value as "calendario" | "todos" })}>
                <option value="calendario">solo las de este calendario</option><option value="todos">las de todos los calendarios</option></select></span>
          </label>
        </div>}
        {x.reparto === "cualificacion" && <div className="gta-cual">
          <div className="ge-radios">
            <label><input type="radio" checked={cfg.modo !== "manual"} disabled={!editor} onChange={() => setCfg({ modo: "auto" })} /> Automático, por % de cierre de los últimos <input type="number" min={7} max={365} value={cfg.dias || 90} disabled={!editor} onChange={(e) => setCfg({ dias: Math.max(7, Number(e.target.value)) })} /> días</label>
            <label><input type="radio" checked={cfg.modo === "manual"} disabled={!editor} onChange={() => setCfg({ modo: "manual" })} /> Manual: elijo un orden (a X si está libre; si no, a Y; si no, a Z)</label>
          </div>
          <p className="ge-lbl">¿Qué leads van a los mejores?</p>
          {(() => {
            const pts = cfg.criterio === "media" || cfg.criterio === "minimo" || cfg.criterio === "nota";
            const cual = !pts || !!cfg.con_cualifica;
            return <div className="ge-radios">
              <label><input type="checkbox" checked={cual} disabled={!editor || !pts} onChange={() => setCfg({ con_cualifica: !cual })} /> Que cualifiquen según el formulario</label>
              <label><input type="checkbox" checked={pts} disabled={!editor} onChange={() => setCfg(pts ? { criterio: "cualifica", con_cualifica: undefined } : { criterio: cfg.minimo ? "minimo" : "media", con_cualifica: true })} /> Que tengan más puntuación:</label>
              {pts && <div className="gta-sub">
                <label><input type="radio" checked={cfg.criterio === "media"} disabled={!editor} onChange={() => setCfg({ criterio: "media" })} /> más que la media (de las respuestas de los últimos {cfg.dias || 90} días)</label>
                <label><input type="radio" checked={cfg.criterio === "minimo"} disabled={!editor} onChange={() => setCfg({ criterio: "minimo" })} /> al menos <input type="number" value={cfg.minimo ?? 0} disabled={!editor} onChange={(e) => setCfg({ criterio: "minimo", minimo: Number(e.target.value) })} /> puntos</label>
                <label><input type="radio" checked={cfg.criterio === "nota"} disabled={!editor} onChange={() => setCfg({ criterio: "nota" })} /> nota de lead (aprende de quién compra) de al menos <input type="number" min={0} max={10} step={0.5} value={cfg.nota_min ?? 6} disabled={!editor} onChange={(e) => setCfg({ criterio: "nota", nota_min: Number(e.target.value) })} /> sobre 10</label>
              </div>}
            </div>;
          })()}
          {cfg.criterio === "nota" && <small className="meta">La nota mira, en las llamadas ya hechas de este calendario, qué respuestas tenían los que compraron y los que no (5 = como la media). Mientras haya menos de 10 llamadas hechas, se usa «cualifica».</small>}
          {(cfg.criterio === "media" || cfg.criterio === "minimo") && <small className="meta">Con las dos marcadas, tiene que cumplir las dos. Los puntos salen de las opciones del formulario que suman o restan; no dependen de si cualifica, pero quien no cualifica nunca cuenta como bueno. Con menos de 5 respuestas para hacer la media, se usa «cualifica».</small>}
          <table className="gta-tabla"><thead><tr><th>Persona</th><th>% de cierre</th><th>Llamadas terminadas</th>{cfg.modo === "manual" && <th>Orden para los buenos</th>}</tr></thead>
            <tbody>{x.miembros.map((m) => {
              const p = equipo.find((q) => q.id === m.equipo_id), c = cierre?.[m.equipo_id];
              const pref = cfg.preferidos ?? [];
              return <tr key={m.equipo_id}><td>{p?.nombre ?? "?"}</td>
                <td>{cierre == null ? "…" : c ? `${Math.round(c.pct * 100)} %` : "—"}{c && c.n < MIN_LLAMADAS_CIERRE ? <small> (pocas: cuenta la media)</small> : null}</td>
                <td>{c?.n ?? 0}</td>
                {cfg.modo === "manual" && <td className="gta-orden">{(() => {
                  const i = pref.indexOf(m.equipo_id);
                  const mover = (j: number) => { const n = [...pref]; [n[i], n[j]] = [n[j], n[i]]; setCfg({ preferidos: n }); };
                  if (i < 0) return editor ? <button type="button" className="btn ghost" onClick={() => setCfg({ preferidos: [...pref, m.equipo_id] })}>+ Añadir al orden</button> : "—";
                  return <><b>{i + 1}.º</b>{editor && <>
                    <button type="button" className="btn ghost" disabled={i === 0} onClick={() => mover(i - 1)} aria-label="Subir">↑</button>
                    <button type="button" className="btn ghost" disabled={i === pref.length - 1} onClick={() => mover(i + 1)} aria-label="Bajar">↓</button>
                    <button type="button" className="btn ghost" onClick={() => setCfg({ preferidos: pref.filter((y) => y !== m.equipo_id) })} aria-label="Quitar del orden">×</button></>}</>;
                })()}</td>}
              </tr>;
            })}</tbody></table>
          {!x.frm_id && !x.formulario_id && <p className="gfc-warn">Este calendario no tiene formulario: sin respuestas no se sabe si el lead cualifica y se reparte como «disponibilidad».</p>}
        </div>}
        <p className="meta">¿Ves una hora ocupada que crees libre? Pulsa el botón «Revisar calendario» (el de la caja) en la lista de calendarios: dice por qué cada hora está libre u ocupada para cada persona.</p></div>
    </>}
  </>;
}

/** Ajustes propios de un calendario de clientes: con quién reservan. */
function AjustesClientes({ x, set, editor }: { x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; editor: boolean }) {
  const rc = x.reparto_cfg ?? {};
  const cambiar = (c: Partial<NonNullable<Agenda["reparto_cfg"]>>) => set("reparto_cfg", { ...rc, ...c });
  return (
    <div className="ge-campo gcl-ajustes">
      <span>Con quién reservan</span>
      <div className="ge-radios">
        <label><input type="radio" checked={!rc.solo_coach} disabled={!editor} onChange={() => cambiar({ solo_coach: false })} /> Con cualquiera del calendario (según el reparto)</label>
        <label><input type="radio" checked={!!rc.solo_coach} disabled={!editor} onChange={() => cambiar({ solo_coach: true })} /> Solo con su coach: se ven únicamente los huecos del responsable del cliente</label>
      </div>
      {rc.solo_coach && <>
        <label className="ge-campo">Si no sabemos quién es o no tiene coach
          <select value={rc.sin_coach ?? "todos"} disabled={!editor} onChange={(e) => cambiar({ sin_coach: e.target.value as "todos" | "bloquear" })}>
            <option value="todos">Ver los huecos de todos los del calendario</option>
            <option value="bloquear">No dejar reservar (pedirle que use el enlace de su coach)</option>
          </select></label>
        <small>El cliente se reconoce por su enlace personal (📅 en su chat) o por el email o el teléfono que deja; su coach es el «Responsable» de su ficha en Clientes (o el coach de su ficha del CRM), y se busca en el equipo por email o nombre. El coach no hace falta que esté entre los closers, pero sí que tenga su horario puesto. Si el calendario va antes que los datos de contacto y el enlace no dice quién es, al reservar se comprueba que la hora esté libre con su coach.</small>
      </>}
    </div>
  );
}

/** Contratación: formulario de preselección de los candidatos (va aparte de la reserva). La reserva se une a su respuesta por email o teléfono. */
function FormPreseleccion({ eid, valor, onCambio, editor, igual }: { eid: string; valor: string | null | undefined; onCambio: (v: string | null) => void; editor: boolean; igual?: string | null }) {
  const [forms, setForms] = useState<Frm[] | null>(null);
  useEffect(() => { leerFrm(eid).then(setForms, () => setForms([])); }, [eid]);
  const lista = (forms ?? []).filter((f) => f.tipo === "contratacion" || f.id === valor);
  const nombre = (id: string | null | undefined) => forms?.find((f) => f.id === id)?.nombre ?? "ninguno";
  return <label className="ge-campo">Formulario de preselección
    <select value={valor ?? ""} disabled={!editor || !forms} onChange={(e) => onCambio(e.target.value || null)}>
      <option value="">{igual !== undefined ? `Igual que el calendario (${nombre(igual)})` : "— Ninguno —"}</option>
      {lista.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
    </select>
    <small>{igual !== undefined ? "Haz un enlace por formulario (puesto): todos en el mismo calendario de contratación." : "Al reservar, la llamada se une a la respuesta del candidato en ese formulario (mismo email o teléfono). Si tienes varios formularios, cámbialo en cada enlace de reserva."}</small></label>;
}

/** Detalles básicos › Embudo: sus lanzamientos dan las variables ({{fecha_clase_1}}, {{enlace_clase_1}}, las propias…) a los textos del calendario. */
function SelectEmbudo({ empresa, valor, editor, onCambio }: { empresa: string; valor: string | null; editor: boolean; onCambio: (v: string | null) => void }) {
  const [ops, setOps] = useState<{ id: string; nombre: string }[] | null>(null);
  useEffect(() => { leerEmbudosLanz(empresa).then(setOps, () => setOps([])); }, [empresa]);
  if (ops && !ops.length && !valor) return null;
  return (
    <label className="ge-campo">Embudo del que salen las variables
      <select value={valor ?? ""} disabled={!editor || !ops} onChange={(e) => onCambio(e.target.value || null)}>
        <option value="">— Ninguno —</option>
        {(ops ?? []).map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
      </select>
      <small>Podrás usar en la descripción, la confirmación y los avisos las fechas y variables de sus lanzamientos, como {"{{fecha_clase_1}}"}. Cada lead ve las de su lanzamiento.</small>
    </label>
  );
}

/** Detalles básicos › Tipo de llamada (los de Grabaciones › Tipos de llamada): al grabarse, la llamada se analiza como ese tipo. */
/** igual = en un enlace: «Igual que el calendario» (valor vacío) con el tipo del calendario. */
function SelectTipoLlamada({ empresa, valor, editor, onCambio, igual }: { empresa: string; valor: string | null; editor: boolean; onCambio: (v: string) => void; igual?: string | null }) {
  const [tipos, setTipos] = useState<TipoLlamada[] | null>(null);
  useEffect(() => { leerTipos(empresa).then((l) => setTipos(l.filter((t) => t.activo || t.clave === valor || t.clave === igual)), () => setTipos([])); }, [empresa, valor, igual]);
  const enEnlace = igual !== undefined;
  const v = valor ?? (enEnlace ? "" : "venta");
  const nombreIgual = (tipos ?? []).find((t) => t.clave === (igual || "venta"))?.nombre ?? (igual || "venta");
  return (
    <label className="ge-campo">Tipo de llamada (grabaciones)
      <select value={v} disabled={!editor || !tipos} onChange={(e) => onCambio(e.target.value)}>
        {enEnlace && <option value="">Igual que el calendario ({nombreIgual})</option>}
        {tipos && v && !tipos.some((t) => t.clave === v) && <option value={v}>{v}</option>}
        {(tipos ?? []).map((t) => <option key={t.id} value={t.clave}>{t.nombre}</option>)}
      </select>
      <small>Al grabarse, la llamada se analiza con lo que tenga configurado ese tipo en Llamadas › Tipos de llamada (instrucciones, puntuación, métricas…).</small>
    </label>
  );
}

/** «Automatizar prellamada»: una pestaña por resultado (receta de pasos + mensajes automáticos) y otra para los avisos del equipo. */
function PrellamadaPorResultado({ x, set, editor, aviso, equipo }: { x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; editor: boolean; aviso: (t: string) => void; equipo: Persona[] }) {
  const [tab, setTab] = useState<PestanaAvisos>("cualifica");
  const pestanas: { k: PestanaAvisos; t: string }[] = [...RESULTADOS.map((r) => ({ k: r.k as PestanaAvisos, t: `${r.i} ${r.t}` })), { k: "equipo", t: "👥 Avisos al equipo" }];
  const [vars, setVars] = useState<Record<string, string>>();
  useEffect(() => { let vivo = true; if (x.embudo_id) lanzActual(x.embudo_id).then((l) => { if (vivo) setVars(l?.vars); }, () => undefined); return () => { vivo = false; }; }, [x.embudo_id]);
  const ayuda: Record<PestanaAvisos, string> = {
    cualifica: "El formulario dice que cualifica (o el calendario no tiene formulario).",
    setteo: "El formulario dice que necesita hablar antes con el setter. Cuando el setter la confirme, arranca la prellamada del closer.",
    no_cualifica: "El formulario dice que no cualifica. Solo pasa si en «Página de confirmación › Si no cualifica» la llamada se crea (avisar); si se cancela o se bloquea, no hay llamada.",
    equipo: "Avisos al closer, al setter o a Slack: a quién, por dónde (email, WhatsApp, Slack), desde qué cuenta y con qué texto.",
  };
  return (
    <div className="pre">
      <div className="av-tabs" role="tablist">
        {pestanas.map((p) => (
          <button key={p.k} type="button" role="tab" aria-selected={tab === p.k} className={"av-tab" + (tab === p.k ? " on" : "")} onClick={() => setTab(p.k)}>{p.t}</button>
        ))}
      </div>
      <p className="av-tab-ayuda">{ayuda[tab]}</p>
      {tab !== "equipo" && <>
        <RecetasPrellamada x={x} set={set} editor={editor} aviso={aviso} resultado={tab} />
        <h4 className="pre-h">Mensajes y avisos automáticos (al lead, al closer, al setter o a Slack: confirmación, recordatorios…)</h4>
      </>}
      <EditorAvisos lista={notificacionesDe(x)} onChange={(l) => set("notificaciones", l)} equipo={equipo} editor={editor} pestana={tab} sinPestanas vars={x.embudo_id ? vars : undefined} />
    </div>
  );
}
