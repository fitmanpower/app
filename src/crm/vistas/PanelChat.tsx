"use client";
// Panel derecho de Conversaciones: quién es, etiquetas y notas del equipo (de la persona o del grupo de WhatsApp).
import Link from "next/link";
import { useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { guardarGrupo, guardarPersona, type GrupoWa } from "../datos";
import { fHora, fuenteTxt, nombreDe, type PersonaCrm } from "../tipos";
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

export function PanelChat({ persona, grupo, todas, alCambiar }: {
  persona?: PersonaCrm | null; grupo?: GrupoWa | null; todas: string[];
  alCambiar: (c: { etiquetas: string[]; notas: string | null }) => void;
}) {
  const { sesion, editor, aviso } = useMarketing();
  const etiquetas = (persona ? persona.etiquetas : grupo?.etiquetas) ?? [];
  const notasGuardadas = (persona ? persona.notas : grupo?.notas) ?? "";
  const clave = persona?.id ?? grupo?.jid ?? "";
  const [nueva, setNueva] = useState("");
  const [borrador, setBorrador] = useState<{ k: string; t: string } | null>(null);
  const [estado, setEstado] = useState("");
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
            <dt>Origen</dt><dd>{fuenteTxt(persona.fuente)}{persona.palabra ? ` · ${persona.palabra}` : ""}</dd>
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
