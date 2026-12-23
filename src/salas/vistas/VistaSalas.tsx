"use client";
// Lista de clases con su próxima fecha.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { borrarSala, crearSala, enlaceClase, leerSalas, type Sala, type SesionFecha, type SesionFila } from "../datos";
import { faseDe, type Modo } from "../modelo";

export const MODOS: { k: Modo; ico: string; t: string; d: string }[] = [
  { k: "directo", ico: "🔴", t: "En directo", d: "Emites en vivo (StreamYard / YouTube Live) dentro de la sala" },
  { k: "video", ico: "🎬", t: "Vídeo como directo", d: "Clase grabada sincronizada al segundo; se ve igual que un directo" },
  { k: "mixto", ico: "🎬🔴", t: "Vídeo y luego directo", d: "Empieza con el vídeo sincronizado y pasas a directo al acabar" },
];
export const fechaCorta = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** Cuándo acaba (igual que mkt_sala_fin en la base de datos). */
export const finDe = (s: Sala, x: SesionFila) => x.terminada_at ?? (x.empieza && new Date(Date.parse(x.empieza) + (s.modo === "video" && s.duracion_s ? s.duracion_s : 14400) * 1000).toISOString());
export const faseSesion = (s: Sala, x: SesionFila, ahora: number) =>
  faseDe({ modo: s.modo, duracion_s: s.duracion_s, empieza: x.empieza, fin: finDe(s, x), directo_desde: x.directo_desde, terminada_at: x.terminada_at, directo: x.directo || s.directo }, ahora);

export function VistaSalas() {
  const { sesion, editor, aviso } = useMarketing();
  const router = useRouter();
  const [d, setD] = useState<{ salas: Sala[]; sesiones: SesionFecha[]; ahora: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);
  const [nombre, setNombre] = useState("");
  const [va, setVa] = useState(false);
  const leer = () => leerSalas(sesion.empresaId).then((x) => setD({ ...x, ahora: Date.now() }), (e) => setError(String(e.message ?? e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { leer(); }, [sesion.empresaId]);

  const crear = async (m: Modo) => {
    setVa(true);
    try { router.push(`/salas/${await crearSala(sesion.empresaId, nombre.trim() || "Clase nueva", m)}`); }
    catch (e) { aviso("No se pudo crear: " + (e as Error).message); setVa(false); }
  };
  const borrar = async (s: Sala) => {
    if (!window.confirm(`¿Borrar «${s.nombre}»?\n\nSe borran también sus fechas, el chat y la asistencia. No se puede deshacer.`)) return;
    try { await borrarSala(s.id); aviso("Clase borrada"); leer(); } catch (e) { aviso("No se pudo borrar: " + (e as Error).message); }
  };
  if (error) return <div className="frm-nuevo"><p>No se pudieron leer las clases: {error}</p></div>;
  if (!d) return <div className="center">Cargando…</div>;
  return (
    <div className="lpl">
      <div className="lpl-cab">
        <div><h1>Clases en directo</h1><p className="frm-mut">Tu sala propia: directo o vídeo, chat y comentarios en pantalla.</p></div>
        <span className="sp" />
        {editor && <button type="button" className="btn primary" onClick={() => setNueva(!nueva)}>+ Nueva clase</button>}
      </div>
      {(nueva || (!d.salas.length && editor)) && <div className="frm-nuevo">
        <h2>Nueva clase</h2>
        <div className="frm-nuevo-fila"><label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Webinar · Clase 1" autoFocus /></label></div>
        <p className="frm-mut">¿Cómo la das? Se puede cambiar después.</p>
        <div className="frm-opciones-crear">{MODOS.map((m) => <button key={m.k} type="button" className="frm-crear" disabled={va} onClick={() => crear(m.k)}><b>{m.ico} {m.t}</b><span>{m.d}</span></button>)}</div>
      </div>}
      <div className="sl-lista">
        {d.salas.map((s) => {
          const suyas = d.sesiones.filter((x) => x.sala_id === s.id);
          const viva = suyas.find((x) => !["antes", "fin"].includes(faseSesion(s, x, d.ahora)));
          const prox = suyas.filter((x) => faseSesion(s, x, d.ahora) === "antes").sort((a, b) => a.empieza.localeCompare(b.empieza))[0];
          const m = MODOS.find((x) => x.k === s.modo)!;
          return <div key={s.id} className="sl-fila">
            <Link href={`/salas/${s.id}`} className="sl-nom"><b>{s.nombre}</b><span className="frm-mut">{m.ico} {m.t}</span></Link>
            <span>{viva ? <i className="pill good">Ahora</i> : prox ? fechaCorta(prox.empieza) : <span className="frm-mut">Sin fecha</span>}</span>
            <span className="sl-acc">
              {viva && <Link className="btn mini primary" href={`/salas/${s.id}?p=dirigir`}>Dirigir</Link>}
              <button type="button" className="btn mini" onClick={() => navigator.clipboard?.writeText(enlaceClase(s.slug)).then(() => aviso("Enlace copiado"), () => aviso(enlaceClase(s.slug)))}>Copiar enlace</button>
              {editor && <button type="button" className="frm-x" onClick={() => borrar(s)} aria-label={`Borrar ${s.nombre}`}>✕</button>}
            </span>
          </div>;
        })}
      </div>
    </div>
  );
}
