"use client";
// Página de confirmación del calendario: una por resultado del formulario (cualifica, requiere setteo, no cualifica),
// hecha con bloques muy sencillos (título, texto, datos de la llamada, botones, vídeo, imagen) y con vista previa al lado.
import { useState } from "react";
import "../reserva.css";
import { FinBloques } from "../Reserva";
import { BLOQUES_FIN, bloquesDefecto, CABECERA_CALENDARIO, CON_BOTON, grandeDe, PUEDE_GRANDE, RESULTADOS_RESERVA, type Agenda, type BloqueFin, type ColoresBoton, type PaginaFin, type ResultadoReserva } from "../logica";
import { esColor } from "../textoRico";
import { TextoRicoMini } from "./TextoRicoMini";

/** Un color del botón: muestra + «por defecto». */
function ColorBoton({ t, v, onCambio, editor }: { t: string; v?: string; onCambio: (c?: string) => void; editor: boolean }) {
  return <label className="gcf-color">{t}
    <input type="color" value={esColor(v) && v!.startsWith("#") && v!.length === 7 ? v : "#ffffff"} disabled={!editor} onChange={(e) => onCambio(e.target.value)} />
    {v ? <button type="button" className="gcf-color-x" disabled={!editor} title="Volver al de la marca" onClick={() => onCambio(undefined)}>×</button> : <small>marca</small>}
  </label>;
}

const nid = () => "b" + Math.random().toString(36).slice(2, 8);
const EJEMPLO = { inicio: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 11) + "16:00:00.000Z", nombre: "Laura Gómez", closer: "Carlos", meet: "https://meet.google.com/abc-defg-hij", whatsapp: "+34600000000" };

export function EditorConfirmacion({ x, set, editor }: { x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; editor: boolean }) {
  const [res, setRes] = useState<ResultadoReserva>("cualifica");
  const g = x.gracias ?? {};
  const paginas = g.paginas ?? {};
  // Sin páginas guardadas, la de «Cualifica» es la de siempre (título y texto antiguos, o la otra web).
  const base: PaginaFin = paginas.cualifica ?? { url: g.url || "", bloques: bloquesDefecto(g) };
  const pag: PaginaFin = res === "cualifica" ? base : paginas[res] ?? { igual: true };
  const igual = res !== "cualifica" && pag.igual !== false;
  const visible = igual ? base : pag;
  const bloques = visible.bloques?.length ? visible.bloques : bloquesDefecto(g);
  const guardar = (p: PaginaFin) => set("gracias", { ...g, paginas: { ...paginas, cualifica: base, [res]: p } });
  const setBloques = (bs: BloqueFin[]) => guardar({ ...pag, igual: false, bloques: bs });
  const cambiar = (i: number, c: Partial<BloqueFin>) => setBloques(bloques.map((b, j) => (j === i ? { ...b, ...c } : b)));
  const mover = (i: number, j: number) => { const n = [...bloques]; [n[i], n[j]] = [n[j], n[i]]; setBloques(n); };
  const modo = igual ? "igual" : visible.url ? "url" : "propia";
  const fin = new Date(Date.parse(EJEMPLO.inicio) + x.duracion_min * 60e3).toISOString();

  return <div className="gcf">
    <div className="gcf-tabs">
      {RESULTADOS_RESERVA.map((r) => {
        const propia = r.k === "cualifica" || paginas[r.k]?.igual === false;
        return <button key={r.k} type="button" className={res === r.k ? "on" : ""} onClick={() => setRes(r.k)}>
          <span className="gfc-pt" style={{ background: r.color }} />{r.t}<small>{propia ? "" : " · igual que Cualifica"}</small></button>;
      })}
    </div>
    <div className="ge-radios">
      {res !== "cualifica" && <label><input type="radio" checked={modo === "igual"} disabled={!editor} onChange={() => guardar({ ...pag, igual: true })} /> Igual que la de «Cualifica»</label>}
      <label><input type="radio" checked={modo === "propia"} disabled={!editor} onChange={() => guardar({ ...pag, igual: false, url: "", bloques })} /> {res === "cualifica" ? "Página de FitManPower (la diseñas aquí)" : "Una página propia (la diseñas aquí)"}</label>
      <label><input type="radio" checked={modo === "url"} disabled={!editor} onChange={() => guardar({ ...pag, igual: false, url: visible.url || "https://" })} /> Llevar a otra web</label>
    </div>
    {modo === "url" && <label className="ge-campo">Dirección de la web<input type="url" value={visible.url ?? ""} disabled={!editor} onChange={(e) => guardar({ ...pag, igual: false, url: e.target.value })} /></label>}
    {modo !== "url" && <div className="gcf-cuerpo">
      <div className="gcf-bloques">
        {igual && <p className="meta">Es la misma que la de «Cualifica». Si la cambias aquí, pasa a ser una página propia para «{RESULTADOS_RESERVA.find((r) => r.k === res)!.t}».</p>}
        {bloques.map((b, i) => {
          const d = BLOQUES_FIN.find((y) => y.t === b.t)!;
          return <div key={b.id} className="gcf-b">
            <div className="gcf-b-cab"><b>{d.nombre}</b><span className="meta">{d.d}</span><span className="sp" />
              {editor && <><button type="button" className="btn ghost" disabled={i === 0} onClick={() => mover(i, i - 1)} aria-label="Subir">↑</button>
                <button type="button" className="btn ghost" disabled={i === bloques.length - 1} onClick={() => mover(i, i + 1)} aria-label="Bajar">↓</button>
                <button type="button" className="btn ghost" onClick={() => setBloques(bloques.filter((_, j) => j !== i))} aria-label="Quitar">×</button></>}
            </div>
            {b.t === "titulo" && <input type="text" value={b.texto ?? ""} disabled={!editor} placeholder="¡Tu llamada está reservada!" onChange={(e) => cambiar(i, { texto: e.target.value })} />}
            {b.t === "titulo" && <label className="gcf-op"><input type="checkbox" checked={b.check !== false} disabled={!editor} onChange={(e) => cambiar(i, { check: e.target.checked ? undefined : false })} /> Con el check encima</label>}
            {b.t === "texto" && <TextoRicoMini valor={b.texto ?? ""} editor={editor} vacio="Escribe el texto…" onCambio={(h) => cambiar(i, { texto: h })} />}
            {b.t === "calendario" && <input type="text" value={b.texto ?? ""} disabled={!editor} placeholder="Añadir a Google Calendar" onChange={(e) => cambiar(i, { texto: e.target.value })} />}
            {(b.t === "meet" || b.t === "whatsapp") && <input type="text" value={b.texto ?? ""} disabled={!editor} placeholder={b.t === "meet" ? "Enlace de la videollamada" : "Confirmar por WhatsApp"} onChange={(e) => cambiar(i, { texto: e.target.value })} />}
            {b.t === "boton" && <div className="gcf-2"><input type="text" value={b.texto ?? ""} disabled={!editor} placeholder="Texto del botón" onChange={(e) => cambiar(i, { texto: e.target.value })} />
              <input type="url" value={b.url ?? ""} disabled={!editor} placeholder="https://…" onChange={(e) => cambiar(i, { url: e.target.value })} /></div>}
            {(b.t === "video" || b.t === "imagen") && <input type="url" value={b.url ?? ""} disabled={!editor} placeholder={b.t === "video" ? "Enlace de YouTube, Vimeo o Loom" : "https://… (dirección de la imagen)"} onChange={(e) => cambiar(i, { url: e.target.value })} />}
            {CON_BOTON.includes(b.t) && <div className="gcf-colores"><span className="meta">Colores del botón:</span>
              {([["texto", "Letra"], ["fondo", "Relleno"], ["borde", "Borde"]] as [keyof ColoresBoton, string][]).map(([k, t]) =>
                <ColorBoton key={k} t={t} v={b.colores?.[k]} editor={editor} onCambio={(c) => cambiar(i, { colores: { ...(b.colores ?? {}), [k]: c } })} />)}
            </div>}
            {PUEDE_GRANDE.includes(b.t) && <>
              <label className="gcf-op"><input type="checkbox" checked={grandeDe(b)} disabled={!editor} onChange={(e) => cambiar(i, { grande: e.target.checked })} /> En grande, dentro de un recuadro destacado</label>
              {grandeDe(b) && <div className="gcf-cab"><span className="meta">Texto del recuadro (opcional)</span>
                <TextoRicoMini valor={b.cabecera ?? (b.t === "calendario" ? CABECERA_CALENDARIO : "")} editor={editor} vacio="Ej.: Último paso: mira este vídeo antes de la llamada" onCambio={(h) => cambiar(i, { cabecera: h })} /></div>}
            </>}
          </div>;
        })}
        {editor && <div className="gcf-add"><span>+ Añadir:</span>{BLOQUES_FIN.map((y) => <button key={y.t} type="button" className="btn ghost" onClick={() => setBloques([...bloques, { id: nid(), t: y.t }])}>{y.nombre}</button>)}</div>}
        <small className="meta">Lo que va «en grande» sale en un recuadro destacado: puede ser el calendario, un vídeo, un botón, WhatsApp… (o nada). En los textos puedes poner {"{nombre}"}, {"{fecha}"}, {"{hora}"} y {"{closer}"}. «WhatsApp» usa el número de «WhatsApp para dudas» (abajo). Los bloques de la llamada no salen si no hay hora (p. ej. si no se le deja reservar).</small>
      </div>
      <div className="gcf-prev"><p className="meta">Vista previa</p>
        <div className="gh-card gh-solo gh-fin gcf-card"><FinBloques bloques={bloques} zona="Europe/Madrid" duracion={x.duracion_min} d={{ ...EJEMPLO, fin, whatsapp: x.prellamada?.whatsapp || EJEMPLO.whatsapp }} /></div>
      </div>
    </div>}
  </div>;
}
