"use client";
// El onboarding de un cliente, visto por el equipo: grupo, pasos, lo que ha subido y lo que se ha hecho solo.
import Link from "next/link";
import { useEffect, useState } from "react";
import { abrirArchivo, anular, enlaceDe, leerArchivos, leerRespuestas, llevarGrupo, marcarPaso, reenviar, repetirAccion, type Archivo, type Onboarding } from "./datos";
import { EnlaceOnb } from "./Comun";
import { accionesDe, CUANDO, grupoDe, rellenar, resumenAccion, TIPOS_ACCION, TIPOS_PASO } from "./onboarding";

const cuando = (s?: string | null) => (s ? new Date(s).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
/** Lo que tiene que arreglar el equipo. */
export function necesita(o: Onboarding, sinCt = false): string[] {
  const g = o.grupo, r: string[] = sinCt ? ["Falta mandarle el contrato"] : [];
  if (g.estado === "error") r.push("El grupo de WhatsApp no está listo");
  if (g.estado === "esperando" && g.detalle?.includes("no se pudo mandar")) r.push("Mándale tú el enlace del grupo");
  if (g.jid && ((g.sin_tel?.length ?? 0) || (g.faltan ?? []).some((x) => x !== o.cliente_nombre))) r.push("Falta gente en su grupo");
  for (const a of accionesDe(o.contenido)) if (a.tipo !== "grupo" && o.acciones[a.id]?.ok === false) r.push(`No ha salido: ${resumenAccion(a)}`);
  return r;
}
export function Detalle({ o, sinCt, onCerrar, onCambio, aviso }: { o: Onboarding; sinCt: boolean; onCerrar: () => void; onCambio: () => Promise<unknown>; aviso: (t: string) => void }) {
  const [as, setAs] = useState<Archivo[]>([]), [yendo, setYendo] = useState<string | null>(null), [url, setUrl] = useState<string | null>(null), [resp, setResp] = useState<{ texto: string; salud: boolean } | null>(null), g = o.grupo, vivo = o.estado === "en_curso";
  const r = (t: string) => rellenar(t, { nombre: o.cliente_nombre.split(" ")[0], nombre_completo: o.cliente_nombre, programa: o.programa, coach: o.coach || "su coach" });
  // Quien no puede ver los archivos (el closer) recibe la lista vacía.
  useEffect(() => { leerArchivos(o.id).then(setAs, () => {}); }, [o.id, o.pasos]);
  const creando = g.estado === "creando"; useEffect(() => { if (!creando) return; const i = setInterval(() => void onCambio(), 3000); return () => clearInterval(i); }, [creando, onCambio]);
  const con = async (k: string, fn: () => Promise<unknown>, bien?: string) => { setYendo(k); try { await fn(); if (bien) aviso(bien); } catch (e) { aviso((e as Error).message); } await onCambio(); setYendo(null); };
  const b = (k: string, t: string, fn: () => Promise<unknown>, bien?: string, cl = "btn mini") => <button type="button" className={cl} disabled={!!yendo} onClick={() => void con(k, fn, bien)}>{yendo === k ? "Un momento…" : t}</button>;
  const fuera = [...(g.sin_tel ?? []).map((x) => `${x} (sin teléfono)`), ...(g.faltan ?? []).filter((x) => x !== o.cliente_nombre)];
  return <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}><div className="cl-modal-c ob-detalle" role="dialog" aria-label={`Onboarding de ${o.cliente_nombre}`}>
    <div className="cl-modal-cab"><div><h2>{o.cliente_nombre}</h2><small>{[o.programa, o.titulo, o.coach && `coach: ${o.coach}`, !o.compra_id && "sin venta"].filter(Boolean).join(" · ")}</small></div><button type="button" className="btn ghost mini" aria-label="Cerrar" onClick={onCerrar}>✕</button></div>
    <section><h3>Su enlace</h3><EnlaceOnb enlace={enlaceDe(o.token)} nombre={o.cliente_nombre} telefono={o.cliente_telefono} /><p className="pr-nota">{o.visto_at ? `Lo abrió por primera vez el ${cuando(o.visto_at)}.` : "Aún no lo ha abierto."}</p></section>
    <section><h3>Grupo de WhatsApp</h3>
      {!g.estado || g.estado === "error" ? <>{g.detalle ? <p className="cl-error">{g.detalle}</p> : <p className="pr-nota">{grupoDe(o.contenido) && !g.no ? "Se crea en un momento." : accionesDe(o.contenido).length ? "Va sin grupo: lo que se le manda le llega por privado." : "Va sin grupo."}</p>}<div className="pr-acc">{b("nuevo", "Crear grupo", () => llevarGrupo(o.id, "nuevo"))}<button type="button" className="btn mini" onClick={() => setUrl(url === null ? "" : null)}>Usar uno que ya existe</button></div>
        {url !== null && <div className="ob-pieza"><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://chat.whatsapp.com/…" aria-label="Enlace de invitación del grupo" />{b("enlace", "Usarlo", () => llevarGrupo(o.id, "enlace", url), undefined, "btn mini primary")}</div>}{url !== null && <p className="pr-nota">Pega su enlace de invitación. Uno de los números conectados tiene que estar ya dentro.</p>}</>
        : <><p>{creando ? "Creándose…" : <>«{g.nombre}» {g.estado === "listo" ? <span className="pr-chip verde">{o.cliente_nombre.split(" ")[0]} está dentro</span> : <span className="pr-chip ambar">Falta que entre {o.cliente_nombre.split(" ")[0]}</span>}</>}</p>
          {g.estado === "esperando" && <p className="pr-nota">{g.cola?.length ? `${g.cola.length === 1 ? "Hay 1 mensaje" : `Hay ${g.cola.length} mensajes`} esperando a que entre.` : "Lo que se mande al grupo sale cuando entre."}</p>}{g.detalle && <p className="pr-nota">{g.detalle}</p>}{!!fuera.length && <p className="cl-aviso">No están: {fuera.join(", ")}.</p>}
          {!creando && <div className="pr-acc">{g.url && <button type="button" className="btn mini" onClick={() => void navigator.clipboard.writeText(g.url!).then(() => aviso("Enlace del grupo copiado"), () => aviso("No se pudo copiar"))}>Copiar enlace del grupo</button>}{g.estado === "esperando" && b("dentro", "Ya está dentro", () => llevarGrupo(o.id, "dentro"), "Ya puede salir lo que esperaba")}{!!fuera.length && b("faltan", "Añadir a quien falta", () => llevarGrupo(o.id, "faltan"))}</div>}</>}</section>
    <section><h3>Pasos</h3>{sinCt && <p className="cl-aviso">No puede firmar: su contrato no está hecho. <Link href="/productos/contratos">Prepararlo en Contratos</Link> y le saldrá aquí solo.</p>}<ul className="ob-estado">{o.contenido.pasos.map((p) => { const h = o.pasos[p.id], mios = as.filter((a) => a.paso === p.id); return <li key={p.id} className={h ? "si" : ""}><i aria-hidden="true">{h ? "✓" : TIPOS_PASO.find((t) => t.k === p.tipo)?.i}</i><div><b>{r(p.titulo)}</b><small>{h ? `${h.por === "equipo" ? "Marcado por el equipo" : "Hecho"} el ${cuando(h.at)}` : p.opcional ? "Opcional, sin hacer" : "Pendiente"}</small>
      {!!mios.length && <span className="ob-archivos">{mios.map((a) => <button key={a.id} type="button" className="fc-link" onClick={() => void abrirArchivo(a.ruta).catch((e) => aviso((e as Error).message))}>{p.piezas?.find((k) => k.id === a.pieza)?.t || a.nombre}</button>)}</span>}</div>
      {vivo && (!h ? b(p.id, "Marcar hecho", () => marcarPaso(o.id, p.id, true), undefined, "btn mini ghost") : h.por === "equipo" ? b(p.id, "Desmarcar", () => marcarPaso(o.id, p.id, false), undefined, "btn mini ghost") : null)}</li>; })}</ul></section>
    {o.contenido.pasos.some((p) => (p.tipo === "evaluacion" || p.tipo === "formulario") && o.pasos[p.id]) && <section><h3>Lo que ha respondido</h3>{resp ? <>{resp.salud && <p className="pr-nota">Su evaluación inicial solo la ven los coaches y los administradores.</p>}<div className="ob-resp">{resp.texto.replace(/\*([^*\n]+)\*/g, "$1") || "Nada todavía."}</div></> : <div className="pr-acc">{b("resp", "Ver sus respuestas", async () => setResp(await leerRespuestas(o.id)))}</div>}</section>}
    {!!accionesDe(o.contenido).length && <section><h3>Lo que se hace solo</h3>{o.contenido.flujo.map((r) => <div key={r.id} className="ob-regla-v"><small>{CUANDO.find((x) => x.k === r.cuando.t)!.t}{r.cuando.t === "paso" && `: ${o.contenido.pasos.find((p) => p.id === (r.cuando as { paso: string }).paso)?.titulo ?? ""}`}</small><ul className="ob-estado">{r.haz.map((a) => { const x = o.acciones[a.id]; return <li key={a.id} className={x?.ok ? "si" : x?.ok === false ? "no" : ""}><i aria-hidden="true">{x?.ok ? "✓" : x?.ok === false ? "!" : TIPOS_ACCION.find((t) => t.k === a.tipo)!.i}</i><div><b>{resumenAccion(a)}</b><small>{x ? x.detalle + (x.ok ? ` · ${cuando(x.at)}` : "") : "Aún no ha tocado"}</small></div>{x?.ok === false && a.tipo !== "grupo" && b(a.id, "Probar otra vez", () => repetirAccion(o.id, a.id))}</li>; })}</ul></div>)}</section>}
    <div className="cl-modal-pie">{b("anular", "Anular", async () => { if (window.confirm(`¿Anular el onboarding de ${o.cliente_nombre}? Su enlace deja de funcionar. El grupo de WhatsApp no se toca.`)) { await anular(o.id); onCerrar(); } }, undefined, "btn ghost danger")}{vivo && o.cliente_email && b("email", "Mandar enlace por email", () => reenviar(o.id), `Enviado a ${o.cliente_email}`, "btn")}</div>
  </div></div>;
}
