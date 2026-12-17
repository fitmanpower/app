"use client";
// CRM › Grabaciones › Tipos de llamada (admin): venta, follow up, onboarding, seguimiento, equipo… y los que se añadan.
// Cada tipo dice cómo reconocerlo y qué analiza la IA: instrucciones, puntuación por criterios, puntos a comprobar y métricas que se rellenan solas.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { guardarAgenda, leerAgendas, leerEquipo } from "@/ventas/datos";
import type { Agenda, Persona } from "@/ventas/logica";
import { borrarGrupo, borrarTipo, guardarGrupo, guardarTipo, leerGrupos, leerTipos, type Criterio, type GrupoEquipo, type Metrica, type TipoLlamada } from "../grabaciones";

const nuevoId = () => Math.random().toString(36).slice(2, 8);
const clave = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "tipo";
const TIPOS_METRICA: { k: Metrica["tipo"]; t: string }[] = [{ k: "numero", t: "Número" }, { k: "si_no", t: "Sí / No" }, { k: "opcion", t: "Opciones" }, { k: "texto", t: "Texto" }];

export function TiposLlamada() {
  const { sesion, admin, aviso } = useMarketing();
  const [tipos, setTipos] = useState<TipoLlamada[] | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [abierto, setAbierto] = useState<string | null>(null);
  const cargar = () => leerTipos(sesion.empresaId).then(setTipos, (e) => aviso(e.message));
  useEffect(() => {
    leerTipos(sesion.empresaId).then(setTipos, (e) => aviso(e.message));
    leerAgendas(sesion.empresaId).then(setAgendas, () => {});
  }, [sesion.empresaId, aviso]);

  if (!admin) return <p className="crm-vacio">Solo un administrador puede cambiar los tipos de llamada.</p>;
  if (!tipos) return <p className="crm-vacio">Cargando…</p>;

  const nuevo = async () => {
    const nombre = "Nuevo tipo";
    let k = clave(nombre), n = 2;
    while (tipos.some((t) => t.clave === k)) k = clave(nombre) + "_" + n++;
    try {
      const t = await guardarTipo({ empresa_id: sesion.empresaId, clave: k, nombre, color: "#6a4ce2", criterios: [], comprobar: [], metricas: [], orden: tipos.length + 1, activo: true });
      setTipos([...tipos, t]); setAbierto(t.id);
    } catch (e) { aviso((e as Error).message); }
  };

  return (
    <div className="gr-tipos">
      <Link href="/crm/grabaciones" className="crm-volver">‹ Grabaciones</Link>
      <h1>Tipos de llamada y equipos</h1>
      <p className="crm-pronto">Cada llamada grabada se etiqueta con su tipo. La IA la analiza con lo que pongas aquí: qué mirar, la puntuación, los puntos a comprobar y las métricas que se rellenan solas después de cada llamada.</p>
      {tipos.map((t) => (
        <section key={t.id} className="crm-sec">
          <h2 style={{ cursor: "pointer" }} onClick={() => setAbierto(abierto === t.id ? null : t.id)}>
            <i className="gr-punto" style={{ background: t.color }} />{t.nombre}
            {!t.activo && <span className="m"> · desactivado</span>}
            <span className="sp" />
            <span className="m" style={{ fontWeight: 500 }}>{t.criterios.length} criterios · {t.comprobar.length} puntos · {t.metricas.length} métricas</span>
            <span aria-hidden>{abierto === t.id ? "▴" : "▾"}</span>
          </h2>
          {abierto === t.id && <EditorTipo t={t} onGuardado={(x) => setTipos(tipos.map((y) => (y.id === x.id ? x : y)))} onBorrado={() => { setAbierto(null); void cargar(); }} />}
        </section>
      ))}
      <button className="btn" onClick={nuevo}>+ Añadir un tipo de llamada</button>

      <Equipos />

      {!!agendas.length && (
        <section className="crm-sec" style={{ marginTop: 20 }}>
          <h2>📅 Tipo de las llamadas de cada calendario</h2>
          <p className="crm-pronto" style={{ marginTop: 0 }}>Las reservas de cada calendario de la app ya llegan con su tipo. Las reuniones que se crean fuera de la agenda las clasifica la IA.</p>
          <dl className="crm-dl" style={{ marginTop: 10 }}>
            {agendas.map((a) => (
              <div key={a.id} style={{ display: "contents" }}>
                <dt>{a.nombre}</dt>
                <dd>
                  <select value={a.tipo_llamada ?? "venta"} onChange={async (e) => {
                    try { await guardarAgenda({ id: a.id, empresa_id: a.empresa_id, tipo_llamada: e.target.value }); setAgendas(agendas.map((x) => (x.id === a.id ? { ...x, tipo_llamada: e.target.value } : x))); aviso("Guardado"); }
                    catch (x) { aviso((x as Error).message); }
                  }}>
                    {tipos.filter((t) => t.activo).map((t) => <option key={t.id} value={t.clave}>{t.nombre}</option>)}
                  </select>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

function EditorTipo({ t, onGuardado, onBorrado }: { t: TipoLlamada; onGuardado: (t: TipoLlamada) => void; onBorrado: () => void }) {
  const { aviso } = useMarketing();
  const [x, setX] = useState<TipoLlamada>(t);
  const [cambios, setCambios] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const set = (c: Partial<TipoLlamada>) => { setX({ ...x, ...c }); setCambios(true); };
  const setCrit = (i: number, c: Partial<Criterio>) => set({ criterios: x.criterios.map((k, j) => (j === i ? { ...k, ...c } : k)) });
  const setMet = (i: number, c: Partial<Metrica>) => set({ metricas: x.metricas.map((k, j) => (j === i ? { ...k, ...c } : k)) });
  const total = x.criterios.reduce((s, k) => s + (Number(k.max) || 0), 0);

  const guardar = async () => {
    setGuardando(true);
    try {
      const limpio = { ...x, nombre: x.nombre.trim() || "Sin nombre",
        criterios: x.criterios.filter((k) => k.nombre.trim()).map((k) => ({ ...k, max: Math.max(1, Math.round(Number(k.max) || 10)) })),
        comprobar: x.comprobar.filter((k) => k.texto.trim()), metricas: x.metricas.filter((k) => k.nombre.trim()) };
      const fila: Partial<TipoLlamada> & { empresa_id: string; created_at?: string } = { ...limpio };
      delete fila.created_at;
      const g = await guardarTipo(fila);
      onGuardado(g); setX(g); setCambios(false); aviso("Tipo guardado: se usa en los próximos análisis");
    } catch (e) { aviso((e as Error).message); }
    setGuardando(false);
  };

  return (
    <div className="gr-ed">
      <div className="gr-ed-fila">
        <label>Nombre<input value={x.nombre} onChange={(e) => set({ nombre: e.target.value })} /></label>
        <label>Color<input type="color" value={x.color} onChange={(e) => set({ color: e.target.value })} /></label>
        <label className="gr-ck"><input type="checkbox" checked={x.activo} onChange={(e) => set({ activo: e.target.checked })} />Activo</label>
      </div>
      <label>Cómo reconocerla <small>(la IA lo usa para clasificar las reuniones que no vienen de un calendario)</small>
        <textarea rows={2} value={x.descripcion ?? ""} onChange={(e) => set({ descripcion: e.target.value })} placeholder="Ej.: primera llamada con una clienta nueva para explicarle la app y sus objetivos" />
      </label>
      <label>Qué analizar <small>(instrucciones para la IA)</small>
        <textarea rows={3} value={x.analisis ?? ""} onChange={(e) => set({ analisis: e.target.value })} placeholder="Ej.: mira si el closer descubre el dolor, cómo trata las objeciones y si pide el cierre" />
      </label>

      <h3>Puntuación <span className="m">(total {total} puntos)</span></h3>
      {x.criterios.map((k, i) => (
        <div key={k.id} className="gr-ed-item">
          <input value={k.nombre} placeholder="Criterio" onChange={(e) => setCrit(i, { nombre: e.target.value })} />
          <input type="number" min={1} max={100} value={k.max} onChange={(e) => setCrit(i, { max: Number(e.target.value) })} aria-label="Puntos máximos" style={{ width: 70 }} />
          <input value={k.que ?? ""} placeholder="Qué se valora" onChange={(e) => setCrit(i, { que: e.target.value })} className="gr-ancho" />
          <button className="btn ghost mini" onClick={() => set({ criterios: x.criterios.filter((_, j) => j !== i) })} aria-label="Quitar">✕</button>
        </div>
      ))}
      <button className="crm-mas" onClick={() => set({ criterios: [...x.criterios, { id: nuevoId(), nombre: "", max: 10, que: "" }] })}>+ Añadir criterio</button>

      <h3>Puntos a comprobar <span className="m">(¿se hizo? sí o no, con el momento de la llamada)</span></h3>
      {x.comprobar.map((k, i) => (
        <div key={k.id} className="gr-ed-item">
          <input value={k.texto} placeholder="Ej.: dice el precio con claridad" className="gr-ancho" onChange={(e) => set({ comprobar: x.comprobar.map((c, j) => (j === i ? { ...c, texto: e.target.value } : c)) })} />
          <button className="btn ghost mini" onClick={() => set({ comprobar: x.comprobar.filter((_, j) => j !== i) })} aria-label="Quitar">✕</button>
        </div>
      ))}
      <button className="crm-mas" onClick={() => set({ comprobar: [...x.comprobar, { id: nuevoId(), texto: "" }] })}>+ Añadir punto</button>

      <h3>Métricas que se rellenan solas</h3>
      {x.metricas.map((m, i) => (
        <div key={m.id} className="gr-ed-item">
          <input value={m.nombre} placeholder="Ej.: Importe ofrecido (€)" onChange={(e) => setMet(i, { nombre: e.target.value })} />
          <select value={m.tipo} onChange={(e) => setMet(i, { tipo: e.target.value as Metrica["tipo"] })}>{TIPOS_METRICA.map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}</select>
          {m.tipo === "opcion" && <input value={(m.opciones ?? []).join(", ")} placeholder="Opciones separadas por comas" onChange={(e) => setMet(i, { opciones: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} />}
          <input value={m.que ?? ""} placeholder="Cómo sacarla de la llamada" className="gr-ancho" onChange={(e) => setMet(i, { que: e.target.value })} />
          <button className="btn ghost mini" onClick={() => set({ metricas: x.metricas.filter((_, j) => j !== i) })} aria-label="Quitar">✕</button>
        </div>
      ))}
      <button className="crm-mas" onClick={() => set({ metricas: [...x.metricas, { id: nuevoId(), nombre: "", tipo: "numero", que: "" }] })}>+ Añadir métrica</button>

      <div className="gr-ed-pie">
        <button className="btn primary" disabled={!cambios || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar"}</button>
        {cambios && <span className="m">Cambios sin guardar</span>}
        <span style={{ flex: 1 }} />
        {borrar ? <>
          <span className="m">Las llamadas de este tipo se quedan sin tipo. ¿Borrar?</span>
          <button className="btn danger" onClick={async () => { try { await borrarTipo(t.id); onBorrado(); } catch (e) { aviso((e as Error).message); } }}>Sí, borrar</button>
          <button className="btn ghost" onClick={() => setBorrar(false)}>No</button>
        </> : <button className="btn ghost danger" onClick={() => setBorrar(true)}>Borrar tipo</button>}
      </div>
    </div>
  );
}

/** Equipos internos: cada reunión de equipo dice de cuál es, y solo la ven sus miembros, quienes estuvieron y los administradores. */
function Equipos() {
  const { sesion, aviso } = useMarketing();
  const [grupos, setGrupos] = useState<GrupoEquipo[] | null>(null);
  const [eq, setEq] = useState<Persona[]>([]);
  useEffect(() => {
    leerGrupos(sesion.empresaId).then(setGrupos, (e) => aviso(e.message));
    leerEquipo(sesion.empresaId).then((l) => setEq(l.filter((p) => p.activo)), () => {});
  }, [sesion.empresaId, aviso]);
  if (!grupos) return null;
  const guardar = async (g: GrupoEquipo) => {
    try { const x = await guardarGrupo(g); setGrupos(grupos.map((y) => (y.id === x.id ? x : y))); } catch (e) { aviso((e as Error).message); }
  };
  return (
    <section className="crm-sec" style={{ marginTop: 20 }}>
      <h2>👥 Equipos (reuniones internas)</h2>
      <p className="crm-pronto" style={{ marginTop: 0 }}>Cada reunión de equipo se etiqueta con su equipo (se elige solo, por quién estuvo, y se puede cambiar). Solo la ven las personas de ese equipo, quienes estuvieron y los administradores.</p>
      {grupos.map((g) => (
        <div key={g.id} className="gr-grupo">
          <div className="gr-ed-item">
            <input type="color" value={g.color} onChange={(e) => setGrupos(grupos.map((y) => (y.id === g.id ? { ...y, color: e.target.value } : y)))} onBlur={() => guardar(g)} aria-label="Color" />
            <input value={g.nombre} onChange={(e) => setGrupos(grupos.map((y) => (y.id === g.id ? { ...y, nombre: e.target.value } : y)))} onBlur={() => guardar(g)} aria-label="Nombre del equipo" />
            <button className="btn ghost mini danger" onClick={async () => { try { await borrarGrupo(g.id); setGrupos(grupos.filter((y) => y.id !== g.id)); } catch (e) { aviso((e as Error).message); } }}>Quitar</button>
          </div>
          <div className="gr-miembros">
            {eq.map((p) => (
              <label key={p.id} className="gr-ck"><input type="checkbox" checked={g.miembros.includes(p.id)} onChange={(e) => {
                const x = { ...g, miembros: e.target.checked ? [...g.miembros, p.id] : g.miembros.filter((m) => m !== p.id) };
                setGrupos(grupos.map((y) => (y.id === g.id ? x : y))); void guardar(x);
              }} />{p.nombre}</label>
            ))}
            {!eq.length && <span className="m">Añade a las personas en Calendarios › Disponibilidad.</span>}
          </div>
        </div>
      ))}
      <button className="crm-mas" onClick={async () => { try { setGrupos([...grupos, await guardarGrupo({ empresa_id: sesion.empresaId, nombre: "Nuevo equipo", color: "#8a8a8a", miembros: [], orden: grupos.length + 1 })]); } catch (e) { aviso((e as Error).message); } }}>+ Añadir equipo</button>
    </section>
  );
}
