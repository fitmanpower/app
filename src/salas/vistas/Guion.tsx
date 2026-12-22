"use client";
// Guion de la clase: qué sale en cada minuto, con vista previa del vídeo en el segundo que se quiera.
import { useCallback, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { proponerConIA, type Sala } from "../datos";
import { aSegundos, botonActivo, encuestaActiva, enPantalla, etiqueta, falta, hms, nombreEquipo, nuevaCue, TIPOS, type Cue, type TipoCue } from "../modelo";
import { Escenario } from "../Escenario";
import { Encuesta } from "../publico/Sala";

export function Guion({ sala, guardar }: { sala: Sala; guardar: (c: Partial<Sala>) => Promise<boolean> }) {
  const { aviso } = useMarketing();
  const [abierta, setAbierta] = useState<string | null>(null);
  const [min, setMin] = useState("0:00");
  const [pide, setPide] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState(false);
  const guion = useMemo(() => [...sala.guion].sort((a, b) => a.s - b.s), [sala.guion]);
  const poner = (c: Cue) => guardar({ guion: sala.guion.map((x) => (x.id === c.id ? c : x)) });
  const anadir = async (tipo: TipoCue) => {
    const s = aSegundos(min) ?? 0, c = nuevaCue(tipo, s);
    if (await guardar({ guion: [...sala.guion, c] })) setAbierta(c.id);
  };
  const conIA = async () => {
    if (!pide?.trim()) return;
    setOcupada(true);
    try { const l = await proponerConIA(sala, pide); if (await guardar({ guion: [...sala.guion, ...l] })) { aviso(`${l.length} mensajes añadidos. Revísalos antes de la clase.`); setPide(null); } }
    catch (e) { aviso((e as Error).message); }
    setOcupada(false);
  };
  return (
    <section>
      <h2>Qué sale en cada minuto</h2>
      <div className="sl-guion">
        <div>
          <div className="sl-anadir">
            <label>Minuto<input value={min} onChange={(e) => setMin(e.target.value)} inputMode="numeric" aria-invalid={aSegundos(min) === null} /></label>
            {(Object.keys(TIPOS) as TipoCue[]).map((k) => <button key={k} type="button" className="btn mini" title={TIPOS[k].d} onClick={() => anadir(k)}>{TIPOS[k].ico} {TIPOS[k].t}</button>)}
            <button type="button" className="btn mini" onClick={() => setPide(pide === null ? "" : null)}>✨ Que los escriba la IA</button>
          </div>
          {pide !== null && <div className="sl-ia"><textarea rows={4} value={pide} onChange={(e) => setPide(e.target.value)} placeholder="Cuéntale de qué va la clase y por minutos: «min 5, por qué falla la dieta; min 20, los 3 errores; min 50, la oferta». Quiero que pregunte cosas para que escriban." />
            <button type="button" className="btn primary" disabled={ocupada || !pide.trim()} onClick={conIA}>{ocupada ? "Escribiendo…" : "Proponer mensajes"}</button></div>}
          {!guion.length && <p className="empty">Pon el minuto y elige qué quieres que salga.</p>}
          <ol className="sl-cues">{guion.map((c) => abierta === c.id
            ? <li key={c.id}><EditarCue c={c} alGuardar={async (x) => { if (await poner(x)) setAbierta(null); }} borrar={() => { setAbierta(null); void guardar({ guion: sala.guion.filter((x) => x.id !== c.id) }); }} /></li>
            : <li key={c.id}><button type="button" className="sl-cue" onClick={() => setAbierta(c.id)}><FilaCue c={c} equipo={nombreEquipo(sala.ajustes)} /></button></li>)}</ol>
        </div>
        <Previa sala={sala} />
      </div>
    </section>
  );
}

export function FilaCue({ c, s, equipo }: { c: Cue; s?: number; equipo: string }) {
  const f = falta(c);
  return <><b className="sl-min">{hms(s ?? c.s)}</b><span aria-hidden>{TIPOS[c.tipo].ico}</span>
    <span className="sl-cue-t"><small>{c.nombre ? `${c.nombre} · ` : c.tipo === "equipo" ? `${equipo} · ` : ""}{etiqueta(c) ?? TIPOS[c.tipo].t}{c.pantalla ? " · en pantalla" : ""}</small>{c.texto || "Sin texto"}{f && <em>{f}</em>}</span></>;
}

function EditarCue({ c: ini, alGuardar, borrar }: { c: Cue; alGuardar: (c: Cue) => void; borrar: () => void }) {
  const { aviso } = useMarketing();
  const [c, setC] = useState(ini);
  const [min, setMin] = useState(hms(ini.s));
  const [dur, setDur] = useState(ini.dur ? String(ini.dur) : "");
  const p = (x: Partial<Cue>) => setC((y) => ({ ...y, ...x }));
  const conNombre = c.tipo === "anterior" || c.tipo === "equipo", abre = c.tipo === "boton" || c.tipo === "encuesta";
  const listo = () => {
    const s = aSegundos(min), d = dur.trim() ? Number(dur) : 0;
    if (s === null) { aviso("Escribe el minuto como 12:30"); return; }
    if (!Number.isInteger(d) || d < 0) { aviso("Los segundos tienen que ser un número"); return; }
    const x: Cue = { ...c, s, dur: !abre && !d ? 20 : d, texto: c.texto.trim(), url: c.url?.trim() }, f = falta(x);
    if (f) { aviso(f); return; }
    alGuardar(x);
  };
  return (
    <div className="sl-edit">
      <b>{TIPOS[c.tipo].ico} {TIPOS[c.tipo].t}</b><small>{TIPOS[c.tipo].d}.</small>
      <div className="sl-campos">
        <label className="sl-campo">Minuto<input value={min} onChange={(e) => setMin(e.target.value)} /></label>
        <label className="sl-campo">{abre ? "Segundos abierto" : "Segundos en pantalla"}<input value={dur} onChange={(e) => setDur(e.target.value)} inputMode="numeric" placeholder={abre ? "Hasta el final" : "20"} /></label>
        {conNombre && <label className="sl-campo">{c.tipo === "equipo" ? "Quién del equipo" : "Nombre de quien la hizo"}<input value={c.nombre ?? ""} onChange={(e) => p({ nombre: e.target.value })} maxLength={40} placeholder={c.tipo === "equipo" ? "Marina" : "Opcional"} /></label>}
        {c.tipo === "anterior" && <label className="sl-campo">De qué edición es<input value={c.origen ?? ""} onChange={(e) => p({ origen: e.target.value })} maxLength={40} placeholder="noviembre 2026" /></label>}
        {c.tipo === "boton" && <label className="sl-campo">Enlace<input type="url" value={c.url ?? ""} onChange={(e) => p({ url: e.target.value })} placeholder="https://…" /></label>}
      </div>
      <label className="sl-campo">{c.tipo === "boton" ? "Texto del botón" : c.tipo === "encuesta" ? "Pregunta" : "Texto"}<textarea rows={2} value={c.texto} onChange={(e) => p({ texto: e.target.value })} maxLength={400} autoFocus /></label>
      {c.tipo === "encuesta" && <div className="sl-ops">{(c.opciones ?? []).map((o, i) => <input key={i} value={o} aria-label={`Opción ${i + 1}`} placeholder={`Opción ${i + 1}`} maxLength={80} onChange={(e) => p({ opciones: c.opciones!.map((y, j) => (j === i ? e.target.value : y)) })} />)}
        {(c.opciones ?? []).length < 5 && <button type="button" className="btn mini" onClick={() => p({ opciones: [...(c.opciones ?? []), ""] })}>+ Opción</button>}</div>}
      {!abre && <label className="ck"><input type="checkbox" checked={!!c.pantalla} onChange={(e) => p({ pantalla: e.target.checked })} /> Destacarlo encima del vídeo (además del chat)</label>}
      <div className="sl-acc"><button type="button" className="btn primary" onClick={listo}>Guardar</button><button type="button" className="btn danger" onClick={borrar}>Borrar</button></div>
    </div>
  );
}

/** Vista previa: el vídeo desde el minuto que se quiera, con lo programado encima. */
function Previa({ sala }: { sala: Sala }) {
  const [seg, setSeg] = useState<number | null>(null);
  const [n, setN] = useState(0);
  const [txt, setTxt] = useState("0:00");
  const base = useRef(0), reloj = useRef(0);
  const ya = useCallback(() => (Date.now() - base.current) / 1000, []);
  const parar = () => { window.clearInterval(reloj.current); setSeg(null); };
  const ver = (s: number) => {
    window.clearInterval(reloj.current);
    base.current = Date.now() - s * 1000; setSeg(s); setN((x) => x + 1);
    reloj.current = window.setInterval(() => setSeg(Math.floor(ya())), 500);
  };
  const s = { guion: sala.guion, lanzados: {}, en_pantalla: null }, eq = nombreEquipo(sala.ajustes);
  const b = seg !== null ? botonActivo(s, seg) : null, e = seg !== null ? encuestaActiva(s, seg) : null;
  const video = sala.modo === "directo" ? null : sala.video;
  return (
    <aside className="sl-previa">
      <Escenario key={n} fase={seg === null ? "antes" : video ? "video" : "esperando"} video={video} directo={null} seg={ya} destacado={seg !== null ? enPantalla(s, seg) : null} equipo={eq}>
        <p>{seg === null ? "Vista previa" : video ? "" : "Aquí se verá el directo"}</p>
      </Escenario>
      {b && <span className="sala-cta sala-oferta">{b.texto}</span>}
      {e && <Encuesta e={e} votos={{}} />}
      <div className="sl-acc"><label>Desde<input value={txt} onChange={(x) => setTxt(x.target.value)} aria-label="Minuto de la vista previa" /></label>
        <button type="button" className="btn" onClick={() => { const x = aSegundos(txt); if (x !== null) ver(x); }}>▶ Ver</button>
        {seg !== null && <><button type="button" className="btn" onClick={parar}>■ Parar</button><b className="sl-min">{hms(seg)}</b></>}</div>
    </aside>
  );
}
