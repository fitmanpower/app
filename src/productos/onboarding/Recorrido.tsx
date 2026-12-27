"use client";
// Los pasos del cliente, tal como los ve. Lo usan su página y la vista previa del editor.
import dynamic from "next/dynamic";
import { useState } from "react";
import { VideoAlta } from "@/clientes/vistas/app/VideoAlta";
import { thumb } from "@/clientes/fotos";
import type { LeidoCliente, PasoCliente } from "./datos";
import { GuiaVista } from "./GuiaVista";
import { esHttps, video } from "./onboarding";

const EvaluacionCliente = dynamic(() => import("./EvaluacionCliente").then((m) => m.EvaluacionCliente), { loading: () => <p className="cf-peq">Cargando…</p>, ssr: false });
const SUBIR: Record<PasoCliente["tipo"], string> = { formulario: "Rellenar", evaluacion: "Empezar", contrato: "Leer y firmar", archivos: "Subir", video: "Ver", guia: "Ver", texto: "Ver", cita: "Elegir día y hora", grupo: "Entrar en el grupo", app: "Descargar", enlace: "Abrir", confirmar: "Aceptar" };
export type AlCliente = {
  hecho: (paso: string) => Promise<void>; evaluacion: (paso: string, a: Record<string, unknown>) => Promise<void>;
  subir: (paso: string, pieza: string, f: File, mini: string | null) => Promise<void>; quitar: (id: string) => Promise<void>;
};

function Archivos({ p, al }: { p: PasoCliente; al: AlCliente | null }) {
  const [yendo, setYendo] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  const con = async (k: string, fn: () => Promise<void>) => { setYendo(k); setError(null); try { await fn(); } catch (e) { setError((e as Error).message); } setYendo(null); };
  const subir = (k: { id: string; foto: boolean }, fs: FileList | null) => { const xs = [...(fs ?? [])].slice(0, k.foto ? 1 : 10); if (xs.length && al) void con(k.id, async () => { for (const f of xs) await al.subir(p.id, k.id, f, k.foto ? await thumb(f) : null); }); };
  const falta = (p.piezas ?? []).some((k) => !k.opcional && !k.archivos.length);
  return <>
    <ul className="ob-piezas">{(p.piezas ?? []).map((k) => <li key={k.id} className={k.archivos.length ? "si" : ""}>
      <div><b>{k.t}</b>{k.opcional && <small> (opcional)</small>}{k.archivos.map((a) => <span key={a.id} className="ob-arch">✓ {a.nombre}{!p.hecho && !k.foto && <button type="button" aria-label={`Quitar ${a.nombre}`} disabled={!!yendo} onClick={() => al && void con(k.id, () => al.quitar(a.id))}>✕</button>}</span>)}</div>
      {!p.hecho && <label className="cf-sec" aria-disabled={!!yendo}>{yendo === k.id ? "Subiendo…" : !k.archivos.length ? k.foto ? "Subir foto" : "Subir" : k.foto ? "Cambiar" : "Añadir otro"}
        <input type="file" accept={k.foto ? "image/*" : undefined} multiple={!k.foto} disabled={!al || !!yendo} onChange={(e) => { subir(k, e.target.files); e.target.value = ""; }} /></label>}</li>)}</ul>
    {error && <p className="cf-error" role="alert">{error}</p>}
    {!p.hecho && <Hecho p={p} al={al} t={falta ? "Sube lo que falta para seguir" : "Listo, seguir"} no={falta || !!yendo} />}
  </>;
}
function Hecho({ p, al, t = "Hecho", no, cl = "cf-boton" }: { p: PasoCliente; al: AlCliente | null; t?: string; no?: boolean; cl?: string }) {
  const [yendo, setYendo] = useState(false), [error, setError] = useState<string | null>(null);
  return <>{error && <p className="cf-error" role="alert">{error}</p>}<button type="button" className={cl} disabled={no || yendo} onClick={() => { if (!al) return; setYendo(true); setError(null); al.hecho(p.id).catch((e) => setError((e as Error).message)).finally(() => setYendo(false)); }}>{yendo ? "Guardando…" : t}</button></>;
}
function Video({ p, al }: { p: PasoCliente; al: AlCliente | null }) {
  const v = video(p.url), [fin, setFin] = useState(false);
  if (!v) return <><p>{p.url ? <a href={p.url} target="_blank" rel="noreferrer">Abrir el vídeo</a> : "Falta el vídeo."}</p>{!p.hecho && <Hecho p={p} al={al} t="Ya lo he visto" />}</>;
  if (v.tipo === "youtube" && p.entero && !p.hecho) return <VideoAlta url={p.url!} siguiente visto={() => void al?.hecho(p.id).catch(() => {})} />;
  const hayQueVerlo = v.tipo === "archivo" && p.entero && !p.hecho;
  return <><div className="ob-video">{v.tipo === "archivo" ? <video src={v.url} controls playsInline controlsList={hayQueVerlo ? "nodownload noplaybackrate" : undefined} onEnded={() => setFin(true)} />
    : <iframe src={v.tipo === "youtube" ? `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&playsinline=1` : v.url} title={p.titulo} allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen />}</div>
    {!p.hecho && <Hecho p={p} al={al} t={hayQueVerlo && !fin ? "Termina el vídeo para seguir" : "Ya lo he visto"} no={hayQueVerlo && !fin} />}</>;
}
function Cuerpo({ p, d, al, clave }: { p: PasoCliente; d: LeidoCliente; al: AlCliente | null; clave: string }) {
  const texto = p.texto && <p className="ob-texto">{p.texto}</p>;
  if (p.tipo === "formulario" || p.tipo === "contrato" || p.tipo === "cita") return <>{texto}{p.hecho ? <p className="cf-peq">Ya está hecho.</p> : p.enlace && al ? <a className="cf-boton" href={p.enlace}>{SUBIR[p.tipo]}</a> : al ? <p className="ob-espera">{p.tipo === "contrato" ? "Tu contrato se está preparando. Vuelve en un rato: te saldrá aquí." : p.tipo === "cita" ? "Este calendario no está disponible ahora. Escríbenos y te buscamos hueco." : "Este formulario no está disponible ahora. Escríbenos y te ayudamos."}</p> : <button type="button" className="cf-boton">{SUBIR[p.tipo]}</button>}</>;
  if (p.tipo === "evaluacion") return <>{texto}{p.hecho ? <p className="cf-peq">Ya la hemos recibido.</p> : al ? <EvaluacionCliente clave={clave} datos={d.datos} enviar={(a) => al.evaluacion(p.id, a)} /> : <button type="button" className="cf-boton">{SUBIR.evaluacion}</button>}</>;
  if (p.tipo === "archivos") return <>{texto}<Archivos p={p} al={al} /></>;
  if (p.tipo === "video") return <>{texto}<Video p={p} al={al} /></>;
  if (p.tipo === "guia") return <>{texto}<GuiaVista pantallas={p.pantallas ?? []} fin={p.hecho ? undefined : <Hecho p={p} al={al} t="Entendido" />} /></>;
  if (p.tipo === "grupo") return <>{texto}{p.hecho ? <p className="cf-peq">Ya estás dentro.</p> : p.enlace || !al ? <><a className="cf-boton wa" href={p.enlace ?? undefined} target="_blank" rel="noreferrer">Entrar en el grupo</a><Hecho p={p} al={al} t="Ya estoy dentro" cl="cf-sec" /></> : <p className="ob-espera">Tu grupo se está preparando. Vuelve en un rato: te saldrá aquí.</p>}</>;
  if (p.tipo === "app") return <>{texto}<div className="ob-tiendas">{esHttps(d.app.ios) && <a className="cf-sec" href={d.app.ios} target="_blank" rel="noreferrer">iPhone</a>}{esHttps(d.app.android) && <a className="cf-sec" href={d.app.android} target="_blank" rel="noreferrer">Android</a>}</div>{!p.hecho && <Hecho p={p} al={al} t="Ya la tengo" />}</>;
  if (p.tipo === "enlace") return <>{texto}{esHttps(p.url) && <a className={p.hecho ? "cf-sec" : "cf-boton"} href={p.url} target="_blank" rel="noreferrer">{p.boton || "Abrir"}</a>}{!p.hecho && <Hecho p={p} al={al} cl="cf-sec" />}</>;
  if (p.tipo === "confirmar") return <>{texto}{p.hecho ? <p className="cf-peq">✓ {p.boton || ACEPTO}</p> : <Aceptar p={p} al={al} />}</>;
  return <>{texto}{!p.hecho && <Hecho p={p} al={al} />}</>;
}
const ACEPTO = "Lo he leído y estoy de acuerdo";
function Aceptar({ p, al }: { p: PasoCliente; al: AlCliente | null }) {
  const [si, setSi] = useState(false);
  return <><label className="ob-acepto"><input type="checkbox" checked={si} onChange={(e) => setSi(e.target.checked)} /> {p.boton || ACEPTO}</label><Hecho p={p} al={al} t="Aceptar y seguir" no={!si} /></>;
}

export function Recorrido({ d, al, clave }: { d: LeidoCliente; /** null = vista previa: no guarda nada. */ al: AlCliente | null; clave: string }) {
  const toca = d.pasos.find((p) => !p.hecho && p.abierto && !p.opcional) ?? d.pasos.find((p) => !p.hecho && p.abierto), [abre, setAbre] = useState<string | null | undefined>(undefined);
  // Al terminar uno se abre el siguiente, salvo que haya abierto otro a mano.
  const [ult, setUlt] = useState(toca?.id); if (ult !== toca?.id) { setUlt(toca?.id); setAbre(undefined); }
  const fin = d.estado === "terminado", ver = abre === undefined ? fin ? null : toca?.id ?? null : abre, hechos = d.pasos.filter((p) => p.hecho).length;
  return <>
    {fin ? <div className="cf-hecho"><h1>{d.fin.titulo}</h1>{d.fin.texto && <p className="ob-texto">{d.fin.texto}</p>}</div>
      : <div className="cf-cab"><h1>{d.titulo}</h1>{d.texto && <p className="ob-texto">{d.texto}</p>}
        <div className="ob-barra" role="progressbar" aria-valuenow={hechos} aria-valuemin={0} aria-valuemax={d.pasos.length} aria-label="Pasos hechos"><i style={{ width: `${d.pasos.length ? (hechos / d.pasos.length) * 100 : 0}%` }} /></div><p className="cf-peq">{hechos} de {d.pasos.length} hechos</p></div>}
    {d.grupo && <div className="ob-grupo"><div><b>Entra en tu grupo de WhatsApp</b><small>Ahí te acompaña tu equipo.</small></div><a className="cf-boton wa" href={d.grupo.url} target="_blank" rel="noreferrer">Entrar en el grupo</a></div>}
    <ol className="ob-pasos">{d.pasos.map((p, i) => { const on = ver === p.id; return (
      <li key={p.id} className={p.hecho ? "hecho" : p.abierto ? "" : "cerrado"}>
        <button type="button" className="ob-cab" disabled={!p.abierto} aria-expanded={on} onClick={() => setAbre(on ? null : p.id)}><i aria-hidden="true">{p.hecho ? "✓" : i + 1}</i><span><b>{p.titulo}</b>{p.hecho ? <small>Hecho</small> : !p.abierto ? <small>Se abre al terminar lo anterior</small> : p.opcional ? <small>Opcional</small> : null}</span></button>
        {on && <div className="ob-cuerpo"><Cuerpo p={p} d={d} al={al} clave={clave + p.id} /></div>}
      </li>); })}</ol>
    {(d.app.ios || d.app.android) && !d.pasos.some((p) => p.tipo === "app") && <div className="ob-app"><b>Descarga la app</b>{d.app.texto && <p>{d.app.texto}</p>}<div>{d.app.ios && <a className="cf-sec" href={d.app.ios} target="_blank" rel="noreferrer">iPhone</a>}{d.app.android && <a className="cf-sec" href={d.app.android} target="_blank" rel="noreferrer">Android</a>}</div></div>}
  </>;
}
