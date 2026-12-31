"use client";
// Editar un lead magnet que ya está: cambiar su código a mano o pedirle el cambio a Claude.
import { useEffect, useRef, useState } from "react";
import { useMarketing } from "../../Contexto";
import { desplegar, plegar } from "../codigo";
import { deshacerCodigo, guardarCodigo, hayAnterior, leerHtml, type Pagina } from "../datos";
import { malHtml } from "../logica";
import { montar } from "../publico/puente";

type Props = { p: Pagina; alCambiar: () => Promise<void>; onPedir: (cambio?: string) => Promise<void> };

export function Editar(props: Props) {
  const { editor } = useMarketing(), [modo, setModo] = useState<"codigo" | "claude">("codigo");
  if (!editor) return <p className="sub">Tu usuario no puede cambiar la página.</p>;
  return <>
    <div className="seg" role="group" aria-label="Cómo cambiarlo">
      <button type="button" aria-pressed={modo === "codigo"} onClick={() => setModo("codigo")}>Cambiar el código</button>
      <button type="button" aria-pressed={modo === "claude"} onClick={() => setModo("claude")}>Pedírselo a Claude</button>
    </div>
    {modo === "codigo" ? <Codigo {...props} /> : <Cambio {...props} />}
  </>;
}

function Codigo({ p, alCambiar }: Props) {
  const { aviso } = useMarketing(), caja = useRef<HTMLTextAreaElement>(null);
  /** Lo que hay guardado, y lo mismo con las fotos plegadas (lo que se edita). vez = para volver a pintar la caja. */
  const [base, setBase] = useState<{ html: string; codigo: string; archivos: string[]; vez: number } | null>(null);
  const [anterior, setAnterior] = useState(false), [vista, setVista] = useState(""), [msg, setMsg] = useState(""), [yendo, setYendo] = useState(false), [cambiado, setCambiado] = useState(false);
  const leer = async () => { const [html, hay] = await Promise.all([leerHtml(p.id), hayAnterior(p.id)]); setBase((b) => ({ html, ...plegar(html), vez: (b?.vez ?? 0) + 1 })); setAnterior(hay); setCambiado(false); setVista(""); };
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect -- solo al abrir: si se releyera, se perdería lo escrito
  useEffect(() => { leer().catch((e) => setMsg((e as Error).message)); }, [p.id]);
  if (!base) return msg ? <p className="err" role="alert">{msg}</p> : <p className="sub">Cargando…</p>;

  /** El código entero de lo que hay escrito, o "" si no vale (y dice por qué). */
  const entero = () => {
    const { html, falta } = desplegar(caja.current?.value.trim() ?? "", base.archivos), mal = falta ? `${falta} no es de esta página. Pega el código entero.` : malHtml(html);
    setMsg(mal); return mal ? "" : html;
  };
  const hacer = async (f: () => Promise<unknown>, hecho: string) => { setYendo(true); setMsg(""); try { await f(); await leer(); await alCambiar(); aviso(hecho); } catch (e) { setMsg((e as Error).message); } setYendo(false); };
  const guardar = (e: React.FormEvent) => { e.preventDefault(); const html = entero(); if (html) void hacer(() => guardarCodigo(p.id, html, base.html), p.publicada ? "Guardado: ya se ve en la página" : "Guardado"); };
  const archivo = async (e: React.ChangeEvent<HTMLInputElement>) => { const a = e.target.files?.[0]; e.target.value = ""; if (!a || !caja.current) return; const t = await a.text(); if (caja.current) { caja.current.value = t; setCambiado(true); setMsg(""); setVista(""); } };
  const bajar = () => { const u = URL.createObjectURL(new Blob([base.html], { type: "text/html" })), a = document.createElement("a"); a.href = u; a.download = `${p.slug}.html`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return (
    <form onSubmit={guardar}>
      {p.estado === "esperando" && <p className="lmg-falta">Claude tiene un cambio pendiente. Si lo termina después, su versión sustituirá a la que guardes aquí.</p>}
      <label className="f">Código de la página<textarea key={base.vez} ref={caja} className="lmg-codigo" rows={16} spellCheck={false} autoCapitalize="off" autoCorrect="off" defaultValue={base.codigo} onChange={() => { if (!cambiado) setCambiado(true); }} /></label>
      <p className="sub">Cambia lo que quieras o borra todo y pega el código nuevo.{base.archivos.length > 0 && " Donde pone [[archivo-1]] hay una foto o un archivo: déjalo como está y no se pierde."}</p>
      <label className="f">O sube el archivo HTML nuevo<input type="file" accept=".html,.htm,text/html" onChange={archivo} /></label>
      <div className="bar">
        <button type="submit" className="btn primary" disabled={yendo || !cambiado}>{yendo ? "Un momento…" : "Guardar"}</button>
        <button type="button" className="btn" onClick={() => { if (vista) setVista(""); else setVista(entero()); }}>{vista ? "Cerrar la vista previa" : "Vista previa"}</button>
        {base.html && <button type="button" className="btn ghost" onClick={bajar}>Descargar el código</button>}
        {anterior && <button type="button" className="btn ghost" disabled={yendo} onClick={() => { if (window.confirm(`¿Volver a la versión anterior?${cambiado ? " Se pierde lo que no hayas guardado." : ""} Si te arrepientes, púlsalo otra vez.`)) void hacer(() => deshacerCodigo(p.id), "Vuelve a estar la versión anterior"); }}>Volver a la versión anterior</button>}
      </div>
      {msg && <p className="err" role="alert">{msg}</p>}
      {vista && <iframe className="lmg-vista" title="Vista previa" srcDoc={montar(vista, { guardado: null, prueba: true })} sandbox="allow-scripts allow-forms allow-modals allow-downloads" />}
    </form>
  );
}

function Cambio({ p, alCambiar, onPedir }: Props) {
  const { aviso } = useMarketing(), [texto, setTexto] = useState(""), [yendo, setYendo] = useState(false);
  if (p.estado === "esperando") return <p className="sub">Claude está con ello. Cuando acabe podrás pedir otro cambio.</p>;
  const pedir = async (e: React.FormEvent) => { e.preventDefault(); setYendo(true); try { await onPedir(texto.trim()); setTexto(""); await alCambiar(); } catch (x) { aviso((x as Error).message); } setYendo(false); };
  return (
    <form onSubmit={pedir}>
      <label className="f">Qué cambiarías<textarea rows={5} maxLength={6000} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <div className="bar"><button type="submit" className="btn primary" disabled={yendo || !texto.trim()}>Pedírselo a Claude</button></div>
      <p className="sub">Mientras lo hace se sigue viendo la versión de antes.{p.enlace && " El cambio se hace aquí, no en tu artefacto."}</p>
    </form>
  );
}
