"use client";
// Campos que comparten el editor de onboardings y el de explicaciones: texto con variables, subir un archivo y elegir un vídeo.
import { useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { grabaciones, subirMedia, usarGrabacion, type Grabacion } from "./datos";
import { VARIABLES, video, type Media } from "./onboarding";

type Var = { k: string; t: string };
/** Las que tienen sentido en la página del cliente (ya está en su enlace). */
export const VAR_PAGINA: readonly Var[] = VARIABLES.filter((v) => v.k !== "enlace");
/** Texto con variables: se ponen pulsándolas, donde esté el cursor. «corto» = una línea que las enseña al escribir en ella. */
export function ConVariables({ t, v, on, filas = 3, vars = VARIABLES, extra = [], corto, placeholder, etiqueta }: { /** Rótulo encima. */ t?: string; v: string; on: (v: string) => void; /** 1 = una línea. */ filas?: number; vars?: readonly Var[]; extra?: readonly Var[]; corto?: boolean; placeholder?: string; /** Si no lleva rótulo. */ etiqueta?: string }) {
  const caja = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const poner = (k: string) => { const x = caja.current; if (!x) return; const p = `{{${k}}}`, a = x.selectionStart ?? v.length, b = x.selectionEnd ?? a; on(v.slice(0, a) + p + v.slice(b)); requestAnimationFrame(() => { x.focus(); x.setSelectionRange(a + p.length, a + p.length); }); };
  const comun = { ref: caja, value: v, placeholder, "aria-label": t ? undefined : etiqueta, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => on(e.target.value) }, campo = filas === 1 ? <input {...comun} /> : <textarea rows={filas} {...comun} />;
  return <div className={"ob-cv" + (corto ? " corto" : " cl-ancho")}>{t ? <label>{t}{campo}</label> : campo}
    <span className="ob-vars" role="group" aria-label={`Variables para «${t ?? etiqueta}»`}>{[...vars, ...extra].map((x) => <button key={x.k} type="button" className="ct-var" onMouseDown={(e) => e.preventDefault()} onClick={() => poner(x.k)}>{x.t}</button>)}</span></div>;
}

/** Elegir y subir un archivo. Lo que tarda en subir no pisa lo que se cambie mientras. */
export function Subir({ t, acepta, solo, eid, on }: { t: string; acepta: string; solo?: Media["tipo"]; eid: string; on: (m: Media) => void }) {
  const { aviso } = useMarketing(), [yendo, setYendo] = useState(false), ult = useRef(on); useEffect(() => { ult.current = on; });
  const ir = async (f?: File) => { if (!f) return; setYendo(true); try { ult.current(await subirMedia(eid, f, solo)); } catch (e) { aviso((e as Error).message); } setYendo(false); };
  return <label className="btn mini" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void ir(e.dataTransfer.files[0]); }}>{yendo ? "Subiendo…" : t}<input type="file" accept={acepta} hidden disabled={yendo} onChange={(e) => { void ir(e.target.files?.[0]); e.target.value = ""; }} /></label>;
}

const DE = { youtube: "YouTube", iframe: "Se verá dentro de la página", archivo: "Vídeo subido" };
/** Vídeo: enlace de YouTube, Loom, Vimeo o Drive, una grabación de pantalla de la app o un archivo. */
export function EdVideo({ v, on, eid, t = "Vídeo" }: { v?: string; on: (url: string) => void; eid: string; t?: string }) {
  const { aviso } = useMarketing(), x = video(v), subido = !!v?.includes("/mkt-portadas/"), [busca, setBusca] = useState<string | null>(null), [hay, setHay] = useState<Grabacion[] | null>(null), [yendo, setYendo] = useState(false), ult = useRef(on);
  useEffect(() => { ult.current = on; });
  useEffect(() => { if (busca === null) return; let vivo = true; const i = setTimeout(() => { grabaciones(eid, busca).then((g) => { if (vivo) setHay(g); }, (e) => aviso((e as Error).message)); }, busca ? 250 : 0); return () => { vivo = false; clearTimeout(i); }; }, [busca, eid, aviso]);
  const usar = async (id: string) => { setYendo(true); try { ult.current(await usarGrabacion(id)); setBusca(null); } catch (e) { aviso((e as Error).message); } setYendo(false); };
  // La dirección de dentro de la app no la puede abrir el cliente: se cambia por su enlace para ver.
  const escribe = (u: string) => { const g = u.match(/\/grabaciones-pantalla\/([0-9a-f-]{36})/i); if (g) void usar(g[1]); else on(u); };
  return <div className="cl-ancho ob-edv"><span className="cl-lbl">{t}</span>{subido && <video src={v + "#t=0.1"} controls preload="metadata" playsInline />}
    <div className="ob-pieza">{!subido && <input type="url" value={v ?? ""} disabled={yendo} aria-label={`${t}: enlace`} placeholder="Pega un enlace de YouTube, Loom, Vimeo o Drive" onChange={(e) => escribe(e.target.value.trim())} />}<button type="button" className="btn mini" aria-expanded={busca !== null} onClick={() => setBusca(busca === null ? "" : null)}>⏺ De mis grabaciones</button><Subir t={subido ? "Cambiar vídeo" : "Subir vídeo"} acepta="video/*" solo="video" eid={eid} on={(m) => on(m.url)} />{subido && <button type="button" className="btn mini ghost" onClick={() => on("")}>Quitar</button>}</div>
    {busca !== null && <div className="ob-libreria"><input type="search" value={busca} autoFocus placeholder="Busca una grabación de pantalla" aria-label="Buscar en las grabaciones de pantalla" onChange={(e) => setBusca(e.target.value)} />{hay?.map((g) => <button key={g.id} type="button" className="fc-link" disabled={yendo} onClick={() => void usar(g.id)}>＋ {g.titulo || "Sin título"} <small>{new Date(g.created_at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}</small></button>)}{hay && !hay.length && <small className="pr-nota">No hay ninguna. Se hacen con el botón «Grabar» del lateral.</small>}<small className="pr-nota">Al elegir una, la podrá ver cualquiera que tenga su enlace.</small></div>}
    {x && !subido && <small className="pr-nota">✓ {DE[x.tipo]}</small>}{!!v && !x && <small className="pr-nota">Este enlace se abre en otra pestaña.</small>}{/\.mov$/i.test(v ?? "") && <small className="pr-nota">Es un .mov: algunos Android no lo abren. Mejor en MP4.</small>}</div>;
}
