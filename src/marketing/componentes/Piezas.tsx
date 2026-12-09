"use client";
// Piezas pequeñas que comparten las vistas: idea, pasos, tarjeta, chip del calendario, lead magnet y veredicto.
import { useState } from "react";
import { useMarketing } from "../Contexto";
import {
  LM_ESTADOS, claveCta, colorIdea, difDias, estadoCorto, estadoDe, estadoMedio, fCorta, hoy, https, idLM, lmDe, pasoDe, relativo, titulo,
  type Veredicto,
} from "../logica/contenido";
import type { Pieza } from "../tipos";

type Estilo = React.CSSProperties & Record<`--${string}`, string>;
export const estiloIdea = (ideas: string[], t: string | null): Estilo => ({ "--ic": colorIdea(ideas, t) });

export function Idea({ t }: { t: string | null }) {
  const { L } = useMarketing();
  if (!t) return <span className="it none"><i />Sin idea</span>;
  return <span className="it" style={estiloIdea(L.ideas, t)}><i />{t}</span>;
}

export const PillVeredicto = ({ v }: { v: Veredicto }) => <span className={"vd " + v.c}>{v.icono ? v.icono + " " : ""}{v.t}</span>;
export const PuntoVeredicto = ({ v }: { v: Veredicto }) => <span className={"vd " + v.c}><span className={"dot " + v.c} />{v.t}</span>;

/** Pasos del proceso: se pulsa uno para marcar la pieza en ese paso. */
export function Pasos({ p }: { p: Pieza }) {
  const { P, editor, cambiarEstado } = useMarketing();
  const st = pasoDe(P, p.estado), actual = p.estado === "Reutilizar" ? P.pipe[P.reut] : estadoDe(P, p);
  return (
    <div className="stp" role="group" aria-label="Estado">
      {P.pipe.map((e, i) => (
        <button key={e} type="button" className={(i < st ? "on" : "") + (e === actual ? " cur" : "")} disabled={e === actual || !editor}
          title={(e === actual ? "Ahora: " : "Marcar como ") + e} onClick={() => cambiarEstado(p.id, e)}>
          <span>{estadoMedio(e)}</span>
        </button>
      ))}
    </div>
  );
}

export function BotonLM({ cta }: { cta: string | null }) {
  const { lms, abrir } = useMarketing();
  const l = lmDe(lms, cta);
  if (!l) return null;
  const k = claveCta(cta), ir = () => abrir({ tipo: "lm", clave: k });
  if (l.estado === "Listo") return <button className="lm ok" type="button" title={l.nombre || "Lead magnet listo"} onClick={ir}>✓ {k} · lead magnet listo</button>;
  if (l.estado === "Por preparar") return <button className="lm warn" type="button" onClick={ir}>⚠ Preparar lead magnet {k}</button>;
  if (l.estado === "No hace falta") return <button className="lm no" type="button" onClick={ir}>{k} · sin lead magnet</button>;
  return <button className="lm ask" type="button" onClick={ir}>¿Existe el lead magnet {k}?</button>;
}

/** Ficha editable de un lead magnet: estado, qué recibe y enlace. */
export function FilaLM({ clave, conUsos, onGuardado }: { clave: string; conUsos?: boolean; onGuardado?: () => void }) {
  const { lms, lista, editor, guardarLeadMagnet, aviso } = useMarketing();
  const l = lms.get(idLM(clave)), e = l?.estado || "";
  const [nombre, setNombre] = useState(l?.nombre ?? ""), [link, setLink] = useState(l?.link ?? "");
  const cls = e === "Listo" ? "ok" : e === "Por preparar" ? "warn" : e ? "no" : "ask";
  const h = hoy();
  const usos = conUsos ? lista.filter((p) => p.estado !== "Descartado" && claveCta(p.cta) === clave).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))) : null;
  const sig = usos?.find((p) => p.fecha && p.fecha >= h);
  const guardar = async (c: Parameters<typeof guardarLeadMagnet>[1]) => {
    try { await guardarLeadMagnet(clave, c); onGuardado?.(); } catch (err) { aviso("No se pudo guardar: " + (err as Error).message); }
  };
  return (
    <div className={"lmr " + cls}>
      <div className="lmh"><b className="kw">{clave}</b>
        {usos && <span className="meta">{usos.length} {usos.length === 1 ? "pieza" : "piezas"}{sig ? ` · la próxima sale el ${fCorta(sig.fecha)}` : ""}</span>}
      </div>
      <div className="seg3">
        {LM_ESTADOS.map((x) => (
          <button key={x} type="button" aria-pressed={e === x} disabled={!editor} onClick={() => guardar({ estado: x })}>
            {x === "Listo" ? "✓ Ya existe" : x === "Por preparar" ? "Hay que prepararlo" : "No hace falta"}
          </button>
        ))}
      </div>
      <div className="lmf">
        <input type="text" placeholder="Qué recibe: guía, clase, test…" aria-label="Qué recibe" value={nombre} disabled={!editor}
          onChange={(ev) => setNombre(ev.target.value)} onBlur={() => nombre !== (l?.nombre ?? "") && guardar({ nombre })} />
        <span className="lk">
          <input type="url" placeholder="https://… enlace al lead magnet" aria-label="Enlace al lead magnet" value={link} disabled={!editor}
            onChange={(ev) => setLink(ev.target.value)} onBlur={() => link !== (l?.link ?? "") && guardar({ link })} />
          {https(l?.link) && <a href={https(l?.link)} target="_blank" rel="noopener">Abrir</a>}
        </span>
      </div>
    </div>
  );
}

/** Imagen de portada o, si no hay, un recuadro con el CTA y el título. */
export function Portada({ p }: { p: Pieza }) {
  const u = urlMedia(p.portada);
  // eslint-disable-next-line @next/next/no-img-element
  if (u) return <img src={u} alt="" loading="lazy" />;
  return <div className="ph"><strong>{p.cta || p.formato || "REEL"}</strong><span>{titulo(p)}</span></div>;
}
export function urlMedia(v: unknown) {
  if (typeof v !== "string") return "";
  const s = v.trim();
  return /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/[\w./-]+$/i.test(s) ? s : "";
}

/** Tarjeta del tablero por estado y de Hoy. */
export function Tarjeta({ p, conFecha }: { p: Pieza; conFecha?: boolean }) {
  const { P, L, abrir } = useMarketing();
  const e = estadoDe(P, p), st = pasoDe(P, p.estado), pub = p.estado === "Publicado", n = p.fecha ? difDias(p.fecha, hoy()) : null;
  let fl: React.ReactNode = null;
  if (!pub && n != null) {
    if (n < 0) fl = <span className="fl bad">⏰ Se pasó la fecha</span>;
    else if (st < P.listo && n <= 2) fl = <span className="fl bad">⚠ Sale {n ? relativo(p.fecha!) : "hoy"}</span>;
    else if (st < P.grab && n <= 7) fl = <span className="fl warn">Toca grabar ya</span>;
  }
  if (st >= P.listo && !pub) fl = <span className="fl good">✓ Listo</span>;
  return (
    <article className={"pc" + (pub ? " done" : "")} draggable onDragStart={(ev) => arrastrar(ev, p.id)} style={estiloIdea(L.ideas, p.tema)}>
      <div className="pch"><Idea t={p.tema} />{conFecha && p.fecha && <span className="dd">{fCorta(p.fecha)}</span>}</div>
      <button className="pt" type="button" onClick={() => abrir({ tipo: "ficha", id: p.id })}>{titulo(p)}</button>
      <Pasos p={p} />
      <div className="ps">
        {p.formato && p.formato !== "Reel" && <span>{p.formato}</span>}
        {P.next[e] && <span className="pn">Siguiente: <b>{P.todo[e]}</b></span>}
        {fl}
      </div>
      <BotonLM cta={p.cta} />
    </article>
  );
}

/** Chip del calendario (mes y semana). */
export function Chip({ p, dia }: { p: Pieza; dia: string }) {
  const { P, lms, abrir } = useMarketing();
  const e = estadoDe(P, p), st = pasoDe(P, e), h = hoy(), l = lmDe(lms, p.cta);
  const tarde = dia < h && e !== "Publicado", urge = !tarde && st < P.listo && dia >= h && difDias(dia, h) <= 2;
  const cls = e === "Publicado" ? "pub" : e === "Descartado" ? "desc" : st >= P.listo ? "ok" : st >= P.grab ? "mid" : "ini";
  const fm = [p.formato === "Carrusel" ? "▦ Carrusel" : p.formato === "Reel" ? "▶ Reel" : p.formato, p.estilo].filter(Boolean).join(" · ");
  return (
    <button className="chip" type="button" draggable onDragStart={(ev) => arrastrar(ev, p.id)} title={titulo(p) + " · " + e}
      onClick={() => abrir({ tipo: "ficha", id: p.id })}>
      <span className="t">{(tarde || urge) && <><span className="w">⚠</span> </>}{titulo(p)}</span>
      <span className="k">
        {fm && <span className="cg fm">{fm}</span>}
        <span className={"cg es " + cls}><i />{estadoCorto(e)}</span>
        {p.cta && <span className="cg cta">{p.cta.toUpperCase()}{l?.estado === "Por preparar" ? " · LM" : ""}</span>}
        {p.lugar && <span className="cg lg">📍 {p.lugar}</span>}
      </span>
    </button>
  );
}

/* ---------- arrastrar y soltar ---------- */
export function arrastrar(ev: React.DragEvent, id: string) {
  ev.dataTransfer.setData("text/plain", id);
  ev.dataTransfer.effectAllowed = "move";
  (ev.currentTarget as HTMLElement).classList.add("dragging");
  const fin = (e: Event) => (e.target as HTMLElement).classList.remove("dragging");
  ev.currentTarget.addEventListener("dragend", fin, { once: true });
}
/** Props para una zona donde se puede soltar una pieza. */
export function soltarEn(alSoltar: (id: string) => void) {
  return {
    onDragOver: (ev: React.DragEvent) => { ev.preventDefault(); (ev.currentTarget as HTMLElement).classList.add("drop"); },
    onDragLeave: (ev: React.DragEvent) => (ev.currentTarget as HTMLElement).classList.remove("drop"),
    onDrop: (ev: React.DragEvent) => {
      ev.preventDefault();
      (ev.currentTarget as HTMLElement).classList.remove("drop");
      const id = ev.dataTransfer.getData("text/plain");
      if (id) alSoltar(id);
    },
  };
}
