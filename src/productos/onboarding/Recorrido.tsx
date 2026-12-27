"use client";
// Los pasos del cliente, tal como los ve. Lo usan su página y la vista previa del editor.
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { VideoAlta } from "@/clientes/vistas/app/VideoAlta";
import { thumb } from "@/clientes/fotos";
import type { LeidoCliente, PasoCliente } from "./datos";
import { GuiaVista, Ima, Marco } from "./GuiaVista";
import { cuenta, esHttps, hayApp, video } from "./onboarding";
import "@/formularios/publico/publico.css";

const EvaluacionCliente = dynamic(() => import("./EvaluacionCliente").then((m) => m.EvaluacionCliente), { loading: () => <p className="cf-peq">Cargando…</p>, ssr: false });
const Grabador = dynamic(() => import("@/formularios/publico/Grabador").then((m) => m.Grabador), { loading: () => <p className="cf-peq">Cargando…</p>, ssr: false });
const SUBIR: Record<PasoCliente["tipo"], string> = { formulario: "Rellenar", evaluacion: "Empezar", contrato: "Leer y firmar", archivos: "Subir", video: "Ver", guia: "Ver", texto: "Ver", cita: "Elegir día y hora", grupo: "Entrar en el grupo", app: "Descargar", enlace: "Abrir", confirmar: "Aceptar", ejercicios: "Empezar", intermedio: "Seguir" };
export type AlCliente = {
  hecho: (paso: string) => Promise<void>; evaluacion: (paso: string, a: Record<string, unknown>) => Promise<void>; /** Pasa su audio a texto. */ oir: (paso: string, pregunta: string, b: Blob) => Promise<string>;
  subir: (paso: string, pieza: string, f: File, mini: string | null, progreso?: (p: number) => void) => Promise<void>; quitar: (id: string) => Promise<void>;
};

type PiezaCliente = NonNullable<PasoCliente["piezas"]>[number];
/** Un vídeo suyo: lo graba aquí mismo (con cuenta atrás para colocarse) o lo sube de la galería. */
function SuVideo({ p, k, al }: { p: PasoCliente; k: PiezaCliente; al: AlCliente | null }) {
  const ya = !!k.archivos.length, [otra, setOtra] = useState(false);
  if (ya && !otra) return <div className="ff-hecho"><span>✓ Vídeo guardado</span>{!p.hecho && <button type="button" className="ff-btn-sec" onClick={() => setOtra(true)}>Cambiar</button>}</div>;
  if (p.hecho) return null;
  return <Grabador tipo="video" segundos={120} cuenta={5} valor={null} local={!al} onValor={() => setOtra(false)}
    subir={async (b, m, av) => { const ext = b.type.includes("mp4") ? "mp4" : "webm"; await al!.subir(p.id, k.id, m.grabado ? new File([b], `${k.t.slice(0, 60) || "video"}.${ext}`, { type: b.type }) : (b as File), null, av); return { archivo: "ok" }; }} />;
}
/** Test de ejercicios: uno cada vez, con su ejemplo y su vídeo. */
function Ejercicios({ p, al }: { p: PasoCliente; al: AlCliente | null }) {
  const ks = p.piezas ?? [], [i, setI] = useState(() => Math.max(0, ks.findIndex((k) => !k.archivos.length))), k = ks[Math.min(i, ks.length - 1)];
  if (!k) return <p className="cf-peq">Aún no hay ejercicios.</p>;
  const falta = ks.some((x) => !x.opcional && !x.archivos.length), ult = i >= ks.length - 1, ya = !!k.archivos.length;
  return <div className="ob-ej">
    <div className="ob-ej-n" role="group" aria-label="Ejercicios">{ks.map((x, n) => <button key={x.id} type="button" className={x.archivos.length ? "si" : ""} aria-current={n === i ? "step" : undefined} aria-label={`Ejercicio ${n + 1}: ${x.t}${x.archivos.length ? ", hecho" : ""}`} onClick={() => setI(n)}>{x.archivos.length ? "✓" : n + 1}</button>)}</div>
    <h3>{k.t}{k.opcional && <small> (opcional)</small>}</h3>
    <p className="ob-ej-t">1. Mira cómo se hace</p><Marco url={k.url} titulo={k.t} />{k.texto && <p className="ob-texto">{k.texto}</p>}
    <p className="ob-ej-t">2. Ahora tú</p><SuVideo key={k.id} p={p} k={k} al={al} />
    <div className="og-nav"><button type="button" className="cf-sec" disabled={!i} onClick={() => setI(i - 1)}>‹ Atrás</button><span>{i + 1} de {ks.length}</span>{!ult ? <button type="button" className={ya ? "cf-boton" : "cf-sec"} onClick={() => setI(i + 1)}>Siguiente</button> : <span />}</div>
    {!p.hecho && (ult || !falta) && <Hecho p={p} al={al} t={falta ? "Faltan ejercicios por grabar" : "Listo, seguir"} no={falta} />}
  </div>;
}
function Archivos({ p, al }: { p: PasoCliente; al: AlCliente | null }) {
  const [yendo, setYendo] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  const con = async (k: string, fn: () => Promise<void>) => { setYendo(k); setError(null); try { await fn(); } catch (e) { setError((e as Error).message); } setYendo(null); };
  const subir = (k: { id: string; foto: boolean }, fs: FileList | null) => { const xs = [...(fs ?? [])].slice(0, k.foto ? 1 : 10); if (xs.length && al) void con(k.id, async () => { for (const f of xs) await al.subir(p.id, k.id, f, k.foto ? await thumb(f) : null); }); };
  const falta = (p.piezas ?? []).some((k) => !k.opcional && !k.archivos.length);
  return <>
    <ul className="ob-piezas">{(p.piezas ?? []).map((k) => <li key={k.id} className={(k.archivos.length ? "si" : "") + (k.video ? " video" : "")}>
      <div><b>{k.t}</b>{k.opcional && <small> (opcional)</small>}{k.texto && <p className="ob-texto">{k.texto}</p>}{k.video && <><Marco url={k.url} titulo={k.t} /><SuVideo p={p} k={k} al={al} /></>}{!k.video && k.archivos.map((a) => <span key={a.id} className="ob-arch">✓ {a.nombre}{!p.hecho && !k.foto && <button type="button" aria-label={`Quitar ${a.nombre}`} disabled={!!yendo} onClick={() => al && void con(k.id, () => al.quitar(a.id))}>✕</button>}</span>)}</div>
      {!p.hecho && !k.video && <label className="cf-sec" aria-disabled={!!yendo}>{yendo === k.id ? "Subiendo…" : !k.archivos.length ? k.foto ? "Subir foto" : "Subir" : k.foto ? "Cambiar" : "Añadir otro"}
        <input type="file" accept={k.foto ? "image/*" : undefined} multiple={!k.foto} disabled={!al || !!yendo} onChange={(e) => { subir(k, e.target.files); e.target.value = ""; }} /></label>}</li>)}</ul>
    {error && <p className="cf-error" role="alert">{error}</p>}
    {!p.hecho && <Hecho p={p} al={al} t={falta ? "Sube lo que falta para seguir" : "Listo, seguir"} no={falta || !!yendo} />}
  </>;
}
/** La explicación y lo que hay que subir, en el mismo paso: primero se ve una y, con el botón del final, se pasa a lo otro. */
function ConExplicacion({ p, t, children }: { p: PasoCliente; t: string; children: React.ReactNode }) {
  const ps = p.pantallas ?? [], [ve, setVe] = useState(() => !!ps.length && !p.hecho && !p.piezas?.some((k) => k.archivos.length));
  if (!ps.length) return <>{children}</>;
  if (ve) return <GuiaVista pantallas={ps} fin={<button type="button" className="cf-boton" onClick={() => setVe(false)}>{t}</button>} />;
  return <><button type="button" className="ob-otra" onClick={() => setVe(true)}>🧭 Ver otra vez la explicación</button>{children}</>;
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
  if (p.tipo === "evaluacion") return <>{texto}{p.hecho ? <p className="cf-peq">Ya la hemos recibido.</p> : al ? <EvaluacionCliente clave={clave} datos={d.datos} enviar={(a) => al.evaluacion(p.id, a)} oir={(q, b) => al.oir(p.id, q, b)} /> : <button type="button" className="cf-boton">{SUBIR.evaluacion}</button>}</>;
  if (p.tipo === "archivos") return <>{texto}<ConExplicacion p={p} t={p.piezas?.every((k) => k.foto) ? "Subir mis fotos" : "Entendido, a subirlo"}><Archivos p={p} al={al} /></ConExplicacion></>;
  if (p.tipo === "ejercicios") return <>{texto}<ConExplicacion p={p} t="Empezar"><Ejercicios p={p} al={al} /></ConExplicacion></>;
  if (p.tipo === "intermedio") return <>{texto}{(p.imagen?.url || p.imagen?.dibujo) && <div className="og-img"><Ima i={p.imagen} /></div>}<Marco url={p.url} titulo={p.titulo} />{!p.hecho && <Hecho p={p} al={al} t={p.boton || "Vamos"} />}</>;
  if (p.tipo === "video") return <>{texto}<Video p={p} al={al} /></>;
  if (p.tipo === "guia") return <>{texto}<GuiaVista pantallas={p.pantallas ?? []} fin={p.hecho ? undefined : <Hecho p={p} al={al} t="Entendido" />} /></>;
  if (p.tipo === "grupo") return <>{texto}{p.hecho ? <p className="cf-peq">Ya estás dentro.</p> : p.enlace || !al ? <><a className="cf-boton wa" href={p.enlace ?? undefined} target="_blank" rel="noreferrer">Entrar en el grupo</a><Hecho p={p} al={al} t="Ya estoy dentro" cl="cf-sec" /></> : <p className="ob-espera">Tu grupo se está preparando. Vuelve en un rato: te saldrá aquí.</p>}</>;
  if (p.tipo === "app" && !hayApp(d.app)) return <>{texto}<p className="ob-espera">📲 Tu app está casi lista. En cuanto se pueda descargar, la tendrás aquí, en este mismo enlace. Por ahora no tienes que hacer nada más.</p>{!p.hecho && <Hecho p={p} al={al} t="Entendido" />}</>;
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

/** Estos se hacen en su propia página: desde la lista se va directo. */
const FUERA = (p: PasoCliente) => p.tipo === "formulario" || p.tipo === "contrato" || p.tipo === "cita";
/** Un paso a pantalla completa: solo se ve ese, hasta terminarlo o salir. */
function Completo({ p, n, de, d, al, clave, salir }: { p: PasoCliente; /** Su número; 0 si es una pantalla intermedia. */ n: number; de: number; d: LeidoCliente; al: AlCliente | null; clave: string; salir: () => void }) {
  const tit = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (!al) return; window.scrollTo(0, 0); tit.current?.focus({ preventScroll: true }); /* solo al abrirlo */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <section className="ob-full" aria-labelledby={"ob-t-" + p.id}>
    <div className="ob-full-cab"><button type="button" onClick={salir}>‹ Mis pasos</button>{!!n && <span>Paso {n} de {de}</span>}</div>
    <h1 id={"ob-t-" + p.id} ref={tit} tabIndex={-1}>{p.titulo}</h1>
    <div className="ob-cuerpo"><Cuerpo p={p} d={d} al={al} clave={clave + p.id} /></div>
  </section>;
}

/** Acaba de terminar un paso: qué ha hecho, cuánto lleva y, con un toque, el siguiente. */
function Sigue({ hecho, toca, quedan, hechos, de, ir, salir }: { hecho: PasoCliente; toca: PasoCliente; /** Los demás que ya puede hacer. */ quedan: PasoCliente[]; hechos: number; de: number; ir: (p: PasoCliente) => void; salir: () => void }) {
  const tit = useRef<HTMLHeadingElement>(null);
  useEffect(() => { window.scrollTo(0, 0); tit.current?.focus({ preventScroll: true }); }, []);
  const a = (p: PasoCliente, cl: string, t: React.ReactNode) => (FUERA(p) && p.enlace ? <a className={cl} href={p.enlace}>{t}</a> : <button type="button" className={cl} onClick={() => ir(p)}>{t}</button>);
  return <section className="ob-full ob-sigue" aria-labelledby="ob-sigue-t">
    <div className="ob-full-cab"><button type="button" onClick={salir}>‹ Mis pasos</button></div>
    <div className="ob-sigue-ok"><i aria-hidden="true">✓</i><h1 id="ob-sigue-t" ref={tit} tabIndex={-1}>{hechos === de - 1 ? "¡Ya casi está!" : "¡Hecho!"}</h1><p>{hecho.titulo}</p></div>
    <div className="ob-barra" role="progressbar" aria-valuenow={hechos} aria-valuemin={0} aria-valuemax={de} aria-label="Pasos hechos"><i style={{ width: `${(hechos / de) * 100}%` }} /></div><p className="cf-peq">{hechos} de {de} hechos</p>
    <div className="ob-sigue-toca"><small>Ahora toca</small><h2>{toca.titulo}</h2>{toca.texto && <p className="ob-texto">{toca.texto}</p>}{a(toca, "cf-boton", FUERA(toca) ? SUBIR[toca.tipo] : "Seguir")}</div>
    {!!quedan.length && <div className="ob-sigue-mas"><small>O haz antes otro</small>{quedan.map((p) => <div key={p.id}>{a(p, "ob-otro", <><span>{p.titulo}</span><em aria-hidden="true">›</em></>)}</div>)}</div>}
  </section>;
}

export function Recorrido({ d, al, clave, viene }: { d: LeidoCliente; /** null = vista previa: no guarda nada. */ al: AlCliente | null; clave: string; /** Vuelve de terminar un paso de este tipo en su propia página. */ viene?: string | null }) {
  const toca = d.pasos.find((p) => !p.hecho && p.abierto && !p.opcional) ?? d.pasos.find((p) => !p.hecho && p.abierto);
  const [abre, setAbre] = useState<{ id: string; hecho: boolean } | null>(null), on = abre && d.pasos.find((p) => p.id === abre.id && p.abierto);
  const [fue, setFue] = useState<string | null>(() => d.pasos.findLast((p) => p.hecho && p.tipo === viene)?.id ?? null);
  const quedan = d.estado === "terminado" ? [] : d.pasos.filter((p) => !p.hecho && p.abierto), sigue = d.estado === "terminado" ? undefined : toca;
  // Al terminarlo se pasa al siguiente. Tras una pantalla intermedia, sin parar.
  if (abre && !on) setAbre(null);
  else if (on?.hecho && !abre!.hecho) { if (!cuenta(on) && sigue && !FUERA(sigue)) setAbre({ id: sigue.id, hecho: false }); else { setAbre(null); setFue(sigue ? on.id : null); } }
  const vuelve = !on && fue ? d.pasos.find((p) => p.id === fue && p.hecho) : undefined, sig = vuelve && sigue;
  // El botón «atrás» del móvil sale del paso, no de la página.
  const dentro = !!al && (!!on || !!sig);
  useEffect(() => {
    const h = "#paso"; if (!dentro) { if (al && location.hash === h) history.replaceState(null, "", location.pathname + location.search); return; }
    const f = () => { if (location.hash !== h) { setAbre(null); setFue(null); } };
    if (location.hash !== h) history.pushState(null, "", h);
    window.addEventListener("popstate", f);
    return () => { window.removeEventListener("popstate", f); if (location.hash === h) history.back(); window.scrollTo(0, 0); };
  }, [dentro, al !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const libre = d.pasos.filter((p) => cuenta(p) && !p.hecho && p.abierto).length > 1 && !d.pasos.some((p) => !p.abierto);
  const fin = d.estado === "terminado", suyos = d.pasos.filter(cuenta), hechos = suyos.filter((p) => p.hecho).length;
  if (on) return <Completo key={on.id} p={on} n={suyos.indexOf(on) + 1} de={suyos.length} d={d} al={al} clave={clave} salir={() => setAbre(null)} />;
  if (vuelve && sig) return <Sigue key={vuelve.id} hecho={vuelve} toca={sig} quedan={quedan.filter((p) => p !== sig && cuenta(p))} hechos={hechos} de={suyos.length} ir={(p) => { setFue(null); setAbre({ id: p.id, hecho: false }); }} salir={() => setFue(null)} />;
  return <>
    {fin ? <div className="cf-hecho"><h1>{d.fin.titulo}</h1>{d.fin.texto && <p className="ob-texto">{d.fin.texto}</p>}</div>
      : <div className="cf-cab"><h1>{d.titulo}</h1>{d.texto && <p className="ob-texto">{d.texto}</p>}
        <div className="ob-barra" role="progressbar" aria-valuenow={hechos} aria-valuemin={0} aria-valuemax={suyos.length} aria-label="Pasos hechos"><i style={{ width: `${suyos.length ? (hechos / suyos.length) * 100 : 0}%` }} /></div><p className="cf-peq">{hechos} de {suyos.length} hechos{libre && ". Hazlos en el orden que quieras."}</p></div>}
    {d.grupo && <div className="ob-grupo"><div><b>Entra en tu grupo de WhatsApp</b><small>Ahí te acompaña tu equipo.</small></div><a className="cf-boton wa" href={d.grupo.url} target="_blank" rel="noreferrer">Entrar en el grupo</a></div>}
    <ol className="ob-pasos">{d.pasos.map((p) => { const ya = !fin && p.id === toca?.id, abrir = () => setAbre({ id: p.id, hecho: p.hecho }); return (
      <li key={p.id} className={(p.hecho ? "hecho" : p.abierto ? "" : "cerrado") + (cuenta(p) ? "" : " entre") + (ya ? " toca" : "")}>
        <button type="button" className="ob-cab" disabled={!p.abierto} onClick={abrir}><i aria-hidden="true">{p.hecho ? "✓" : cuenta(p) ? suyos.indexOf(p) + 1 : "💡"}</i><span><b>{p.titulo}</b>{!cuenta(p) ? null : p.hecho ? <small>Hecho</small> : !p.abierto ? <small>Se abre al terminar lo anterior</small> : p.tipo === "app" && !hayApp(d.app) ? <small>Muy pronto</small> : p.opcional ? <small>Opcional</small> : null}</span>{libre && !p.hecho && !ya && <em aria-hidden="true">›</em>}</button>
        {ya && <div className="ob-cuerpo">{FUERA(p) && p.enlace && al ? <>{p.texto && <p className="ob-texto">{p.texto}</p>}<a className="cf-boton" href={p.enlace}>{SUBIR[p.tipo]}</a></> : <button type="button" className="cf-boton" onClick={abrir}>{FUERA(p) ? SUBIR[p.tipo] : "Empezar"}</button>}</div>}
      </li>); })}</ol>
    {(d.app.ios || d.app.android) && !d.pasos.some((p) => p.tipo === "app") && <div className="ob-app"><b>Descarga la app</b>{d.app.texto && <p>{d.app.texto}</p>}<div>{d.app.ios && <a className="cf-sec" href={d.app.ios} target="_blank" rel="noreferrer">iPhone</a>}{d.app.android && <a className="cf-sec" href={d.app.android} target="_blank" rel="noreferrer">Android</a>}</div></div>}
  </>;
}
