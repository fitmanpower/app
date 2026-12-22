"use client";
// Panel derecho de Conversaciones: quién es, etiquetas y notas del equipo (de la persona o del grupo de WhatsApp).
import { VideosCliente } from "@/pantallas/VideosCliente";
import Link from "next/link";
import { useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { guardarGrupo, guardarPersona, marcarOrigen, marcarSeguimiento, type GrupoWa } from "../datos";
import { fHora, FUENTES, fuenteTxt, nombreDe, type PersonaCrm } from "../tipos";
import { Etapa } from "./Cabecera";
import { IcoGrupo } from "./Iconos";

const COLORES = ["#e5484d", "#d6409f", "#8e4ec6", "#3e63dd", "#0090ff", "#12a594", "#30a46c", "#f76b15", "#a07553", "#6e56cf", "#0d74ce", "#d97706"];
export const colorEtiqueta = (t: string) => { let h = 3; for (const c of t.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORES[h % COLORES.length]; };
/** Foto de perfil; si no hay (o no carga), la inicial o el icono de grupo sobre un color. */
export function Avatar({ nombre, foto, grupo, mini }: { nombre: string; foto?: string | null; grupo?: boolean; mini?: boolean }) {
  const [mal, setMal] = useState<string | null>(null);
  const ok = foto && mal !== foto;
  return (
    <span className={"cv-ava" + (mini ? " mini" : "") + (ok ? " foto" : "")} style={{ ["--c" as string]: colorEtiqueta(nombre) }}>
      {ok ? <img src={foto} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setMal(foto)} />
        : grupo ? <IcoGrupo t={mini ? 22 : 34} /> : nombre.replace(/^[@+]/, "").slice(0, 1).toUpperCase()}
    </span>
  );
}
export const Etiqueta = ({ t, quitar }: { t: string; quitar?: () => void }) => (
  <span className="cv-etq" style={{ ["--c" as string]: colorEtiqueta(t) }}>{t}{quitar && <button type="button" onClick={quitar} aria-label={`Quitar ${t}`}>×</button>}</span>
);

/** Fecha para <input type="datetime-local"> en la hora local. */
const aLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
/** Dentro de n días a las 10:00. */
const enDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(10, 0, 0, 0); return d.toISOString(); };

export function PanelChat({ persona, grupo, todas, alCambiar }: {
  persona?: PersonaCrm | null; grupo?: GrupoWa | null; todas: string[];
  alCambiar: (c: { etiquetas?: string[]; notas?: string | null; fuente?: string | null; fuente_manual?: string | null; seguimiento_at?: string | null; seguimiento_nota?: string | null }) => void;
}) {
  const { sesion, editor, aviso } = useMarketing();
  const etiquetas = (persona ? persona.etiquetas : grupo?.etiquetas) ?? [];
  const notasGuardadas = (persona ? persona.notas : grupo?.notas) ?? "";
  const clave = persona?.id ?? grupo?.jid ?? "";
  const [nueva, setNueva] = useState("");
  const [borrador, setBorrador] = useState<{ k: string; t: string } | null>(null);
  const [estado, setEstado] = useState("");
  const [estadoO, setEstadoO] = useState("");
  const [estadoS, setEstadoS] = useState("");
  const segAt = (persona ? persona.seguimiento_at : grupo?.seguimiento_at) ?? null;
  const segNotaGuardada = (persona ? persona.seguimiento_nota : grupo?.seguimiento_nota) ?? "";
  const [segNota, setSegNota] = useState<{ k: string; t: string } | null>(null);
  const notaSeg = segNota?.k === clave ? segNota.t : segNotaGuardada;
  const notas = borrador?.k === clave ? borrador.t : notasGuardadas;

  const guardar = async (c: { etiquetas?: string[]; notas?: string }) => {
    const todo = { etiquetas: c.etiquetas ?? etiquetas, notas: (c.notas ?? notas) || null };
    setEstado("Guardando…");
    try {
      if (persona) await guardarPersona(persona.id, c.etiquetas ? { etiquetas: todo.etiquetas } : { notas: todo.notas });
      else if (grupo) await guardarGrupo(sesion.empresaId, grupo.jid, todo);
      alCambiar(todo);
      setEstado("Guardado");
    } catch (e) { aviso((e as Error).message); setEstado(""); }
  };
  const origen = async (f: string) => {
    if (!persona) return;
    setEstadoO("Guardando…");
    try {
      const queda = await marcarOrigen(sesion.empresaId, persona.id, f);
      alCambiar({ fuente: queda, fuente_manual: f || null });
      setEstadoO(f ? "Guardado" : "Quitado: vuelve a lo detectado");
    } catch (e) { aviso((e as Error).message); setEstadoO(""); }
  };
  const seguimiento = async (at: string | null, nota = notaSeg) => {
    setEstadoS("Guardando…");
    try {
      await marcarSeguimiento(sesion.empresaId, persona ? { persona: persona.id } : { grupo: grupo?.jid }, at, nota);
      alCambiar({ seguimiento_at: at, seguimiento_nota: at ? nota.trim() || null : null });
      if (!at) setSegNota({ k: clave, t: "" });
      setEstadoS(at ? "Guardado" : "Hecho");
    } catch (e) { aviso((e as Error).message); setEstadoS(""); }
  };
  const anadir = (t: string) => {
    const x = t.trim().replace(/\s+/g, " ").slice(0, 40);
    setNueva("");
    if (!x || etiquetas.some((e) => e.toLowerCase() === x.toLowerCase())) return;
    void guardar({ etiquetas: [...etiquetas, x] });
  };
  if (!persona && !grupo) return <aside className="cv-panel vacio"><p className="crm-vacio">Elige una conversación para ver sus notas y etiquetas.</p></aside>;

  const nombre = persona ? nombreDe(persona) : grupo?.nombre || "Grupo";
  const sugeridas = todas.filter((t) => !etiquetas.includes(t));
  return (
    <aside className="cv-panel" aria-label="Datos de la conversación">
      <div className="cv-quien">
        <Avatar nombre={nombre} foto={persona ? persona.foto : grupo?.foto} grupo={!!grupo} />
        <h2>{nombre}</h2>
        {persona?.instagram && <a href={`https://instagram.com/${persona.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer">@{persona.instagram.replace(/^@/, "")} ↗</a>}
        {persona?.telefono && <span className="cv-sub">{persona.telefono}</span>}
        {grupo && <span className="cv-sub">Grupo de WhatsApp</span>}
      </div>

      <section className="cv-sec">
        <h3>Etiquetas</h3>
        <div className="cv-etqs">
          {etiquetas.map((t) => <Etiqueta key={t} t={t} quitar={editor ? () => void guardar({ etiquetas: etiquetas.filter((e) => e !== t) }) : undefined} />)}
          {!etiquetas.length && <span className="cv-sub">Sin etiquetas</span>}
        </div>
        {editor && <>
          <input className="cv-etq-in" list="cv-etq-lista" value={nueva} placeholder="Añadir etiqueta y pulsa Intro" onChange={(e) => setNueva(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); anadir(nueva); } }} />
          <datalist id="cv-etq-lista">{sugeridas.map((t) => <option key={t} value={t} />)}</datalist>
          {!!sugeridas.length && <div className="cv-etqs sug">{sugeridas.slice(0, 8).map((t) => <button key={t} type="button" className="cv-etq-sug" onClick={() => anadir(t)}>+ {t}</button>)}</div>}
        </>}
      </section>

      <section className="cv-sec">
        <h3>Seguimiento <small>{estadoS}</small></h3>
        {editor ? <>
          <input type="datetime-local" className="cv-seg-in" value={segAt ? aLocal(segAt) : ""} aria-label="Fecha de seguimiento"
            onChange={(e) => { if (e.target.value) void seguimiento(new Date(e.target.value).toISOString()); }} />
          <div className="cv-etqs sug">
            {[["Mañana", 1], ["En 3 días", 3], ["En 1 semana", 7]].map(([t, n]) => <button key={t} type="button" className="cv-etq-sug" onClick={() => void seguimiento(enDias(n as number))}>{t}</button>)}
          </div>
          <input className="cv-seg-in" value={notaSeg} maxLength={300} placeholder="Qué hay que hacer (opcional)"
            onChange={(e) => setSegNota({ k: clave, t: e.target.value })}
            onBlur={() => { if (segAt && notaSeg !== segNotaGuardada) void seguimiento(segAt, notaSeg); }} />
          {segAt && <button type="button" className="btn" onClick={() => void seguimiento(null)}>✓ Hecho, quitar seguimiento</button>}
          <p className="cv-sub">{segAt ? "Sale en la lista con su fecha y en el filtro «Seguimientos»." : "Elige una fecha y saldrá en el filtro «Seguimientos»."}</p>
        </> : <p>{segAt ? new Date(segAt).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) : "Sin seguimiento"}{segNotaGuardada ? ` · ${segNotaGuardada}` : ""}</p>}
      </section>

      {persona && (
        <section className="cv-sec">
          <h3>Origen <small>{estadoO}</small></h3>
          {editor ? (
            <select className="cv-origen" value={persona.fuente_manual ?? ""} onChange={(e) => void origen(e.target.value)} aria-label="Origen del lead">
              <option value="">{persona.fuente_manual ? "Volver a lo detectado" : `Detectado: ${fuenteTxt(persona.fuente)}`}</option>
              {Object.entries(FUENTES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          ) : <p>{fuenteTxt(persona.fuente)}</p>}
          <p className="cv-sub">{persona.fuente_manual ? "Marcado a mano: cuenta así en el CRM y en las métricas." : "Si no se ha detectado bien, elige el correcto."}{persona.palabra ? ` Palabra: ${persona.palabra}.` : ""}</p>
        </section>
      )}

      <section className="cv-sec cv-videos"><VideosCliente key={clave} personaId={persona?.id} grupoJid={persona ? undefined : grupo?.jid} compacto /></section>

      <section className="cv-sec">
        <h3>Notas del equipo <small>{estado}</small></h3>
        <textarea className="cv-notas" value={notas} disabled={!editor} placeholder={editor ? "Apunta aquí lo importante: objeciones, situación, próximos pasos…" : "Sin notas"}
          onChange={(e) => { setBorrador({ k: clave, t: e.target.value }); setEstado(""); }}
          onBlur={() => { if (borrador?.k === clave && borrador.t !== notasGuardadas) void guardar({ notas: borrador.t }); }} />
        <p className="cv-sub">Se guardan solas al salir del cuadro. Para dejar una nota dentro del chat usa el icono de nota (post-it) al escribir.</p>
      </section>

      {persona && (
        <section className="cv-sec">
          <h3>Datos</h3>
          <dl className="crm-dl">
            <dt>Etapa</dt><dd><Etapa k={persona.etapa} /></dd>
            <dt>Primer contacto</dt><dd>{persona.primer_at ? fHora(persona.primer_at) : "—"}</dd>
            {persona.llamada_at && <><dt>Llamada</dt><dd>{fHora(persona.llamada_at)}{persona.llamada_estado ? ` · ${persona.llamada_estado}` : ""}</dd></>}
            {persona.setter && <><dt>Setter</dt><dd>{persona.setter}</dd></>}
            {persona.closer && <><dt>Closer</dt><dd>{persona.closer}</dd></>}
          </dl>
          <Link className="btn" href={`/crm/persona/${persona.id}`}>Abrir ficha completa</Link>
        </section>
      )}
    </aside>
  );
}
