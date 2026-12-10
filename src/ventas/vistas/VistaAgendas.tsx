"use client";
// Agendas de llamadas de venta: una por fuente de captación (orgánico, webinar…), con su formulario,
// sus closers, sus reglas de horario y sus recordatorios.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { borrarAgenda, guardarAgenda, leerAgendas, leerEquipo, leerFormularios } from "../datos";
import { FUENTES_AGENDA, slugDe, type Agenda, type Formulario, type Persona, type Recordatorio } from "../logica";

/** Dirección pública de reserva (agenda.fitmanpower.com cuando esté el DNS; mientras, la de la app). */
export const urlReserva = (slug: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/r/${slug}`;

const REC_BASE: Recordatorio[] = [{ canal: "email", antes_min: 1440 }, { canal: "email", antes_min: 360 }, { canal: "email", antes_min: 10 }];
const antesTxt = (m: number) => (m >= 1440 && m % 1440 === 0 ? `${m / 1440} día${m > 1440 ? "s" : ""}` : m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`);

export function VistaAgendas() {
  const { sesion, editor, aviso } = useMarketing();
  const [agendas, setAgendas] = useState<Agenda[] | null>(null);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [forms, setForms] = useState<Formulario[]>([]);
  const [abierta, setAbierta] = useState<string | null>(null);
  const leer = () => Promise.all([leerAgendas(sesion.empresaId), leerEquipo(sesion.empresaId), leerFormularios(sesion.empresaId)])
    .then(([a, e, f]) => { setAgendas(a); setEquipo(e); setForms(f); }, (e) => aviso("No se pudieron leer: " + e.message));
  useEffect(() => { leer(); }, [sesion.empresaId]); // eslint-disable-line react-hooks/exhaustive-deps

  const crear = async () => {
    const n = (agendas?.length ?? 0) + 1;
    try {
      const id = await guardarAgenda({ empresa_id: sesion.empresaId, nombre: `Agenda ${n}`, slug: `agenda-${n}-${Math.random().toString(36).slice(2, 6)}`, recordatorios: REC_BASE, orden: n, formulario_id: forms[0]?.id ?? null });
      await leer(); setAbierta(id);
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); }
  };

  if (!agendas) return <div className="empty">Cargando agendas…</div>;
  const a = agendas.find((x) => x.id === abierta);
  if (a) return <Editor key={a.id} a={a} equipo={equipo} forms={forms} editor={editor} aviso={aviso} onCerrar={() => { setAbierta(null); leer(); }} />;
  const copiar = async (slug: string) => { try { await navigator.clipboard.writeText(urlReserva(slug)); aviso("Enlace de reserva copiado"); } catch { window.prompt("Enlace:", urlReserva(slug)); } };
  return (
    <>
      <h2>Calendarios</h2>
      <p className="sub">Una agenda por cada fuente de captación. Cada una tiene su enlace de reserva, su formulario y sus closers.</p>
      <div className="ven-lista">
        {agendas.map((x) => (
          <div key={x.id} className="con-card">
            <h3><span>{x.nombre} {!x.activo && <span className="pill">Apagada</span>}</span>
              <button className="btn ghost" type="button" onClick={() => setAbierta(x.id)}>Editar</button></h3>
            <span className="meta">{FUENTES_AGENDA.find((f) => f.k === x.fuente)?.t ?? x.fuente} · {x.duracion_min} min · {x.miembros.length} closer{x.miembros.length === 1 ? "" : "s"}{x.setter ? ` · setter ${x.setter}` : ""}</span>
            <span className="meta">Formulario: {forms.find((f) => f.id === x.formulario_id)?.nombre ?? "ninguno"}</span>
            <span className="bar" style={{ margin: 0 }}>
              <button className="btn" type="button" onClick={() => copiar(x.slug)}>🔗 Copiar enlace</button>
              <a className="btn ghost" href={`/r/${x.slug}`} target="_blank" rel="noreferrer">Ver ↗</a>
            </span>
          </div>
        ))}
        {!agendas.length && <div className="empty">Aún no hay agendas.</div>}
      </div>
      {editor && <div className="bar"><button className="btn primary" type="button" onClick={crear}>+ Nueva agenda</button></div>}
    </>
  );
}

function Editor({ a, equipo, forms, editor, aviso, onCerrar }: { a: Agenda; equipo: Persona[]; forms: Formulario[]; editor: boolean; aviso: (t: string) => void; onCerrar: () => void }) {
  const [x, setX] = useState<Agenda>(a);
  const [seguro, setSeguro] = useState(false);
  const set = <K extends keyof Agenda>(k: K, v: Agenda[K]) => setX({ ...x, [k]: v });
  const num = (k: "duracion_min" | "intervalo_min" | "antelacion_h" | "ventana_dias" | "por_hueco") => (
    <input type="number" min={k === "antelacion_h" ? 0 : 1} value={x[k]} disabled={!editor} onChange={(e) => set(k, Number(e.target.value))} />
  );
  const closers = equipo.filter((p) => p.roles.includes("closer") || x.miembros.some((m) => m.equipo_id === p.id));
  const miembro = (id: string) => x.miembros.find((m) => m.equipo_id === id);
  const guardar = async () => {
    const slug = slugDe(x.slug) || slugDe(x.nombre);
    try {
      const { id, empresa_id, ...resto } = x;
      await guardarAgenda({ id, empresa_id, ...resto, slug, nombre: x.nombre.trim() || a.nombre });
      aviso("Agenda guardada"); onCerrar();
    } catch (e) { aviso((e as Error).message.includes("duplicate") ? "Ese enlace ya lo usa otra agenda" : "No se pudo guardar: " + (e as Error).message); }
  };

  return (
    <>
      <div className="bar"><button className="btn ghost" type="button" onClick={onCerrar}>← Agendas</button></div>
      <input className="ven-titulo" type="text" value={x.nombre} disabled={!editor} onChange={(e) => set("nombre", e.target.value)} />
      <section className="con-card">
        <div className="formrow">
          <label>Fuente de captación<select value={x.fuente} disabled={!editor} onChange={(e) => set("fuente", e.target.value)}>{FUENTES_AGENDA.map((f) => <option key={f.k} value={f.k}>{f.t}</option>)}</select></label>
          <label style={{ flex: "1 1 260px" }}>Enlace de reserva<span className="ven-slug"><span className="meta">…/r/</span><input type="text" value={x.slug} disabled={!editor} onChange={(e) => set("slug", e.target.value)} /></span></label>
          <label>Formulario<select value={x.formulario_id ?? ""} disabled={!editor} onChange={(e) => set("formulario_id", e.target.value || null)}>
            <option value="">Sin formulario</option>{forms.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}</select></label>
          <label>Setter de esta agenda<input type="text" value={x.setter ?? ""} disabled={!editor} placeholder="Ej.: Setter IA" onChange={(e) => set("setter", e.target.value || null)} /></label>
          <label className="ck" style={{ flexDirection: "row" }}><input type="checkbox" checked={x.activo} disabled={!editor} onChange={(e) => set("activo", e.target.checked)} /> Activa</label>
        </div>
        <label className="ven-full">Texto que ve el lead arriba<textarea rows={3} value={x.descripcion} disabled={!editor} onChange={(e) => set("descripcion", e.target.value)} /></label>
      </section>

      <section className="con-card" style={{ marginTop: 12 }}>
        <h3>Closers</h3>
        {!closers.length && <p className="meta">Añade personas con el rol «Closer» en Equipo.</p>}
        {closers.map((p) => {
          const m = miembro(p.id);
          return (
            <div key={p.id} className="ven-miembro">
              <label className="ck"><input type="checkbox" checked={!!m} disabled={!editor}
                onChange={(e) => set("miembros", e.target.checked ? [...x.miembros, { equipo_id: p.id, prioridad: 0.5 }] : x.miembros.filter((y) => y.equipo_id !== p.id))} /> {p.nombre}</label>
              {m && <select value={m.prioridad} disabled={!editor} onChange={(e) => set("miembros", x.miembros.map((y) => (y.equipo_id === p.id ? { ...y, prioridad: Number(e.target.value) } : y)))}>
                <option value={1}>Prioridad alta</option><option value={0.5}>Prioridad media</option><option value={0}>Prioridad baja</option></select>}
              {!p.google?.conectado && m && <span className="pill warn">Sin Google Calendar</span>}
            </div>
          );
        })}
        <div className="formrow">
          <label>Reparto<select value={x.reparto} disabled={!editor} onChange={(e) => set("reparto", e.target.value as Agenda["reparto"])}>
            <option value="disponibilidad">Por prioridad (el de prioridad alta primero)</option><option value="equitativo">Por igual entre todos</option></select></label>
        </div>
      </section>

      <section className="con-card" style={{ marginTop: 12 }}>
        <h3>Horas que se ofrecen</h3>
        <div className="formrow">
          <label>Duración (min){num("duracion_min")}</label>
          <label>Una hora cada (min){num("intervalo_min")}</label>
          <label>Antelación mínima (horas){num("antelacion_h")}</label>
          <label>Se puede reservar hasta (días){num("ventana_dias")}</label>
          <label>Citas a la vez por closer{num("por_hueco")}</label>
          <label className="ck" style={{ flexDirection: "row" }}><input type="checkbox" checked={x.solo_dias_disponibles} disabled={!editor} onChange={(e) => set("solo_dias_disponibles", e.target.checked)} /> Contar solo días con huecos</label>
        </div>
      </section>

      <section className="con-card" style={{ marginTop: 12 }}>
        <h3>Recordatorios al lead</h3>
        {x.recordatorios.map((r, i) => (
          <div key={i} className="formrow" style={{ margin: 0 }}>
            <select value={r.canal} disabled={!editor} onChange={(e) => set("recordatorios", x.recordatorios.map((y, j) => (j === i ? { ...y, canal: e.target.value as Recordatorio["canal"] } : y)))}>
              <option value="email">Email</option><option value="whatsapp">WhatsApp (cuando esté conectado)</option></select>
            <input type="number" min={1} value={r.antes_min} disabled={!editor} style={{ width: 90 }} onChange={(e) => set("recordatorios", x.recordatorios.map((y, j) => (j === i ? { ...y, antes_min: Number(e.target.value) } : y)))} />
            <span className="meta">min antes ({antesTxt(r.antes_min)})</span>
            {editor && <button className="btn ghost" type="button" onClick={() => set("recordatorios", x.recordatorios.filter((_, j) => j !== i))}>✕</button>}
          </div>
        ))}
        {editor && <div className="bar"><button className="btn" type="button" onClick={() => set("recordatorios", [...x.recordatorios, { canal: "email", antes_min: 60 }])}>+ Recordatorio</button></div>}
      </section>

      <section className="con-card" style={{ marginTop: 12 }}>
        <h3>Al reservar</h3>
        <div className="formrow">
          <label style={{ flex: 1 }}>Mensaje de confirmación<input type="text" value={x.gracias?.mensaje ?? ""} disabled={!editor} placeholder="¡Tu llamada está reservada!" onChange={(e) => set("gracias", { ...x.gracias, mensaje: e.target.value })} /></label>
          <label style={{ flex: 1 }}>Llevar a esta página (opcional)<input type="url" value={x.gracias?.url ?? ""} disabled={!editor} placeholder="https://programas.fitmanpower.com/enhorabuena" onChange={(e) => set("gracias", { ...x.gracias, url: e.target.value })} /></label>
        </div>
      </section>

      {editor && (
        <div className="bar ven-guardar">
          <button className="btn primary" type="button" onClick={guardar}>Guardar</button>
          <span className="sp" />
          {!seguro ? <button className="btn danger" type="button" onClick={() => setSeguro(true)}>Borrar agenda</button>
            : <button className="btn danger" type="button" onClick={async () => { try { await borrarAgenda(a.id); onCerrar(); } catch (e) { aviso("No se pudo borrar: " + (e as Error).message); } }}>Sí, borrarla</button>}
        </div>
      )}
    </>
  );
}
