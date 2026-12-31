"use client";
// Crear una plantilla de WhatsApp viendo a la vez cómo le llega a la persona. Al enviarla, Meta la revisa: hasta que la aprueba no se puede usar.
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ARCHIVOS, errorArchivo, erroresPlantilla, huecos, IDIOMAS, nombreMeta, rellenar, type BotonPlantilla, type MediaPlantilla, type NuevaPlantilla } from "./plantillas-wa";

type Guardado = { ruta: string; nombre: string; url: string | null };
/** *negrita*, _cursiva_ y ~tachado~, como los enseña WhatsApp. */
function formato(t: string): ReactNode[] {
  return t.split(/(\*[^*\n]+\*|(?<![\w{])_[^_\n]+_(?!\w)|~[^~\n]+~)/g).map((x, i) => {
    const d = x.slice(1, -1);
    return x.length > 2 && x[0] === x.at(-1) ? x[0] === "*" ? <b key={i}>{d}</b> : x[0] === "_" ? <i key={i}>{d}</i> : x[0] === "~" ? <s key={i}>{d}</s> : <Fragment key={i}>{x}</Fragment> : <Fragment key={i}>{x}</Fragment>;
  });
}
/** Cómo le llega a la persona, con los ejemplos en los huecos. */
export function VistaPrevia({ p, url, nombre }: { p: Pick<NuevaPlantilla, "titulo" | "media" | "cuerpo" | "pie" | "botones" | "ejemplos">; url: string | null; nombre?: string }) {
  return (
    <div className="pwa-movil" aria-label="Vista previa">
      <div className="pwa-globo">
        {p.media && (p.media === "image" && url ?
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" />
          : p.media === "video" && url ? <video src={url} controls muted playsInline preload="metadata" />
          : <div className="pwa-arch"><span aria-hidden>{{ image: "📷", video: "🎥", document: "📄" }[p.media]}</span>{nombre || (p.media === "document" ? "Tu PDF" : p.media === "video" ? "Tu vídeo" : "Tu foto")}</div>)}
        {p.titulo && !p.media && <b className="pwa-tit">{p.titulo}</b>}
        <p>{p.cuerpo ? formato(rellenar(p.cuerpo, p.ejemplos)) : <span className="meta">Aquí se verá tu mensaje</span>}</p>
        {p.pie && <small>{p.pie}</small>}
      </div>
      {p.botones.map((b, i) => <div key={i} className="pwa-bot">{b.tipo === "enlace" ? "↗ " : b.tipo === "respuesta" ? "↩ " : ""}{b.texto || "Botón"}</div>)}
    </div>
  );
}

export function EditorPlantillaWa({ inicial, guardado, usados, enviar, cerrar }: {
  inicial: NuevaPlantilla; /** Archivo de la plantilla que se duplica. */ guardado: Guardado | null; /** «nombre|idioma» que ya existen. */ usados: string[];
  enviar: (p: NuevaPlantilla, archivo: File | Guardado | null) => Promise<void>; cerrar: () => void;
}) {
  const [p, setP] = useState(inicial);
  const [arriba, setArriba] = useState<"" | "titulo" | MediaPlantilla>(inicial.media ?? (inicial.titulo ? "titulo" : ""));
  const [archivo, setArchivo] = useState<File | Guardado | null>(guardado);
  const [malArchivo, setMalArchivo] = useState("");
  const [faltan, setFaltan] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const caja = useRef<HTMLTextAreaElement>(null);
  const cambiar = (c: Partial<NuevaPlantilla>) => { setP((x) => ({ ...x, ...c })); setFaltan([]); setError(""); };
  const local = useMemo(() => (archivo instanceof File ? URL.createObjectURL(archivo) : null), [archivo]);
  useEffect(() => () => { if (local) URL.revokeObjectURL(local); }, [local]);
  const url = local ?? (archivo && !(archivo instanceof File) ? archivo.url : null), nombreArchivo = archivo ? (archivo instanceof File ? archivo.name : archivo.nombre) : undefined;
  const media = arriba === "" || arriba === "titulo" ? null : arriba, h = huecos(p.cuerpo);

  const ponerArriba = (x: typeof arriba) => {
    if (x !== arriba) setArchivo(guardado && x === inicial.media ? guardado : null);
    setArriba(x); setMalArchivo(""); cambiar({ media: x === "" || x === "titulo" ? null : x, titulo: x === "titulo" ? p.titulo : "" });
  };
  const elegir = (f?: File) => {
    if (!f || !media) return;
    const mal = errorArchivo(media, f.type, f.size);
    setMalArchivo(mal ?? "");
    if (!mal) { setArchivo(f); setFaltan([]); }
  };
  const meter = (hueco: string) => {
    const t = caja.current, a = t?.selectionStart ?? p.cuerpo.length, b = t?.selectionEnd ?? a, x = `{{${hueco}}}`;
    cambiar({ cuerpo: p.cuerpo.slice(0, a) + x + p.cuerpo.slice(b) });
    requestAnimationFrame(() => { t?.focus(); t?.setSelectionRange(a + x.length, a + x.length); });
  };
  const conNumeros = h.some((x) => /^\d+$/.test(x));
  const otroHueco = () => { let i = 1; const n = (k: number) => (conNumeros ? String(k) : k === 1 ? "dato" : `dato${k}`); while (h.includes(n(i))) i++; meter(n(i)); };
  const boton = (i: number, c: Partial<BotonPlantilla>) => cambiar({ botones: p.botones.map((b, j) => (j === i ? { ...b, ...c } : b)) });
  const mandar = async () => {
    const f = [...erroresPlantilla(p), ...(media && !archivo ? [`Sube ${media === "image" ? "la foto" : media === "video" ? "el vídeo" : "el PDF"}`] : []), ...(usados.includes(`${p.nombre}|${p.idioma}`) ? ["Ya hay una plantilla con ese nombre: ponle otro"] : [])];
    setFaltan(f); setError("");
    if (f.length) return;
    setEnviando(true);
    try { await enviar({ ...p, ejemplos: Object.fromEntries(h.map((k) => [k, p.ejemplos[k]])) }, media ? archivo : null); } catch (e) { setError((e as Error).message); setEnviando(false); }
  };
  return (
    <div className="pwa">
      <div className="pwa-cab"><div><h1>Nueva plantilla</h1></div><button type="button" className="btn" disabled={enviando} onClick={cerrar}>Volver a la lista</button></div>
      <div className="pwa-ed">
        <fieldset className="pwa-form" disabled={enviando}>
          <label>Nombre<input value={p.nombre} maxLength={100} placeholder="bienvenida_grupo" onChange={(e) => cambiar({ nombre: nombreMeta(e.target.value) })} /><small>Solo lo veis vosotros. En minúsculas y sin espacios.</small></label>
          <div className="pwa-dos">
            <label>Para qué es<select value={p.categoria} onChange={(e) => cambiar({ categoria: e.target.value as NuevaPlantilla["categoria"] })}><option value="MARKETING">Marketing: invitar, ofrecer, retomar</option><option value="UTILITY">Utilidad: algo que ya ha pedido</option></select></label>
            <label>Idioma<select value={p.idioma} onChange={(e) => cambiar({ idioma: e.target.value })}>{Object.entries(IDIOMAS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          </div>
          <div className="pwa-campo"><span id="pwa-arriba">Arriba del mensaje</span>
            <div className="pwa-filtros" role="group" aria-labelledby="pwa-arriba">{([["", "Nada"], ["titulo", "Título"], ["image", "Foto"], ["video", "Vídeo"], ["document", "PDF"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={arriba === k} onClick={() => ponerArriba(k)}>{t}</button>)}</div>
            {arriba === "titulo" && <input aria-label="Título" value={p.titulo} maxLength={60} placeholder="Título corto" onChange={(e) => cambiar({ titulo: e.target.value })} />}
            {media && <label className="pwa-subir"><input type="file" accept={ARCHIVOS[media].mimes.join(",")} aria-label="Archivo" onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ""; }} />
              <b>{nombreArchivo ?? "Elegir archivo"}</b><small>{nombreArchivo ? "Pulsa para cambiarlo" : `${ARCHIVOS[media].pide}. Es el que recibirá cada persona.`}</small></label>}
            {malArchivo && <p className="con-mal" role="alert">{malArchivo}</p>}
          </div>
          <label>Mensaje<textarea ref={caja} rows={8} value={p.cuerpo} maxLength={1100} placeholder="Hola {{nombre}}, qué bien que estés dentro…" onChange={(e) => cambiar({ cuerpo: e.target.value })} /></label>
          <div className="pwa-huecos"><button type="button" className="btn mini" onClick={() => meter(conNumeros ? "1" : "nombre")}>+ Nombre de la persona</button><button type="button" className="btn mini" onClick={otroHueco}>+ Otro hueco</button><small>{p.cuerpo.trim().length} / 1024</small></div>
          {!!h.length && <div className="pwa-campo"><span>Un ejemplo para cada hueco</span><small>Se lo enseñamos a Meta para que entienda el mensaje. Lo real se rellena al enviar.</small>
            {h.map((k) => <label key={k} className="pwa-ej"><code>{`{{${k}}}`}</code><input aria-label={`Ejemplo de ${k}`} value={p.ejemplos[k] ?? ""} placeholder={k === "nombre" ? "Laura" : "Ejemplo"} onChange={(e) => cambiar({ ejemplos: { ...p.ejemplos, [k]: e.target.value } })} /></label>)}</div>}
          <label>Texto pequeño de abajo (opcional)<input value={p.pie} maxLength={60} onChange={(e) => cambiar({ pie: e.target.value })} /></label>
          <div className="pwa-campo"><span>Botones (opcional)</span>
            {p.botones.map((b, i) => <div key={i} className="pwa-boton">
              <input aria-label={`Texto del botón ${i + 1}`} value={b.texto} maxLength={25} placeholder={b.tipo === "enlace" ? "Ver el menú" : "Sí, quiero"} onChange={(e) => boton(i, { texto: e.target.value })} />
              {b.tipo === "enlace" && <input aria-label={`Enlace del botón ${i + 1}`} type="url" value={b.url ?? ""} placeholder="https://…" onChange={(e) => boton(i, { url: e.target.value.trim() })} />}
              <button type="button" className="btn mini" aria-label={`Quitar el botón ${i + 1}`} onClick={() => cambiar({ botones: p.botones.filter((_, j) => j !== i) })}>×</button></div>)}
            <div className="pwa-huecos"><button type="button" className="btn mini" disabled={p.botones.length >= 10} onClick={() => cambiar({ botones: [...p.botones, { tipo: "respuesta", texto: "" }] })}>+ Respuesta rápida</button>
              <button type="button" className="btn mini" disabled={p.botones.length >= 10 || p.botones.filter((b) => b.tipo === "enlace").length >= 2} onClick={() => cambiar({ botones: [...p.botones, { tipo: "enlace", texto: "", url: "" }] })}>+ Enlace</button></div>
            {p.botones.some((b) => b.tipo === "respuesta") && <small>Al tocar una respuesta rápida, os llega a Conversaciones como si la hubiera escrito.</small>}</div>
        </fieldset>
        <aside className="pwa-lado">
          <VistaPrevia p={{ ...p, media }} url={url} nombre={nombreArchivo} />
          {!!faltan.length && <ul className="pwa-nota mal" role="alert">{faltan.map((x) => <li key={x}>{x}</li>)}</ul>}
          {error && <p className="pwa-nota mal" role="alert">{error}</p>}
          <button type="button" className="btn primary" disabled={enviando} onClick={() => void mandar()}>{enviando ? "Enviando a Meta…" : "Enviar a revisión de Meta"}</button>
          <small className="meta">No se envía a ninguna persona. Meta suele contestar en minutos y como mucho en 24 horas.</small>
        </aside>
      </div>
    </div>
  );
}
