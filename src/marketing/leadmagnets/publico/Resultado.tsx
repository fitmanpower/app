"use client";
// El resultado personalizado: bloques, casos de éxito, PDF y WhatsApp. Lo usan todos los tipos con resultado.
import { useState } from "react";
import { siWhatsapp } from "simple-icons";
import { calculos } from "../calculo";
import { datosCaso, resolver, type Caso, type LMPublico, type Punto, type Respuestas } from "../motor";
import { descargarPdf, navegadorDeApp } from "../pdf";
import type { SesionLM } from "./sesion";

export type Props = { lm: LMPublico; ses: SesionLM };

export function BloqueLM({ titulo, texto, puntos = [], estilo = "normal" }: { titulo?: string; texto?: string; puntos?: Punto[]; estilo?: string }) {
  return (
    <section className={`lmp-bloque ${estilo}`}>
      {titulo && <h2>{titulo}</h2>}
      {texto && <p>{texto}</p>}
      {puntos.length > 0 && <ul>{puntos.map((p, i) => <li key={i}>{p.t && <b>{p.t}</b>}{p.d && <span>{p.d}</span>}</li>)}</ul>}
    </section>
  );
}

/** Casos autorizados. Mientras no hay ninguno se ve el hueco, marcado como tal: nunca un caso inventado. */
export function Casos({ titulo, max, casos }: { titulo: string; max: number; casos: Caso[] }) {
  if (!max) return null;
  if (!casos.length) return (
    <section className="lmp-casos vacio" data-hueco="casos">
      <b>Espacio reservado</b>
      <p>Aquí irán {max === 1 ? "una historia real" : `${max} historias reales`}, con el permiso de cada persona.</p>
    </section>
  );
  return (
    <section className="lmp-casos">
      <h2>{titulo}</h2>
      {casos.map((c, i) => (
        <figure key={c.id ?? i}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.foto_url && /^https:\/\//.test(c.foto_url) && <img src={c.foto_url} alt={`Foto de ${c.nombre}`} loading="lazy" />}
          <div>{c.cita && <blockquote>«{c.cita}»</blockquote>}<figcaption>{datosCaso(c)}</figcaption></div>
        </figure>
      ))}
    </section>
  );
}

export function BotonWhatsapp({ lm, r, ses }: { lm: LMPublico; r: Respuestas; ses: SesionLM }) {
  const { enlace } = resolver(lm.config, r, calculos(lm.config, r));
  return <a className="lmp-wa" href={enlace} onClick={() => ses.marcar("cta")}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden><path d={siWhatsapp.path} /></svg>{lm.config.whatsapp.boton}</a>;
}

export function BotonPdf({ lm, r, ses }: { lm: LMPublico; r: Respuestas; ses: SesionLM }) {
  const [estado, setEstado] = useState<"" | "haciendo" | "hecho" | "error">("");
  const { pdf } = lm.config;
  if (!pdf.activo) return null;
  if (pdf.url) return <a className="lmp-pdf" href={pdf.url} target="_blank" rel="noopener" onClick={() => ses.marcar("pdf")}>{pdf.boton}</a>;
  const bajar = async () => {
    setEstado("haciendo");
    try { await descargarPdf(lm, r); ses.marcar("pdf"); setEstado("hecho"); } catch { setEstado("error"); }
  };
  return (
    <>
      <button type="button" className="lmp-pdf" disabled={estado === "haciendo"} onClick={bajar}>{estado === "haciendo" ? "Preparando tu PDF…" : pdf.boton}</button>
      <p className="lmp-nota" aria-live="polite">
        {estado === "error" ? "No se pudo crear el PDF. Prueba otra vez."
          : estado === "hecho" && navegadorDeApp() ? "¿No se ha descargado? Toca los tres puntos de arriba, elige «Abrir en el navegador» y descárgalo ahí. Tu plan te estará esperando."
          : estado === "hecho" ? "Listo. Lo tienes en tus descargas." : ""}
      </p>
    </>
  );
}

export function Resultado({ lm, ses }: Props) {
  const r = ses.respuestas, res = resolver(lm.config, r, calculos(lm.config, r));
  return (
    <div className="lmp-res">
      <h1>{res.titulo || lm.promesa}</h1>
      {res.intro && <p className="lmp-intro">{res.intro}</p>}
      {res.bloques.map((b) => <BloqueLM key={b.id} {...b} />)}
      {lm.recursos.map((x) => <BloqueLM key={x.id} titulo={x.titulo} texto={x.texto} />)}
      <Casos {...lm.config.casos} casos={lm.casos} />
      <Cierre lm={lm} ses={ses} />
      {lm.config.preguntas.length > 0 && <button type="button" className="lmp-otra" onClick={ses.repetir}>Cambiar mis respuestas</button>}
    </div>
  );
}
export function Cierre({ lm, ses }: Props) {
  return (
    <section className="lmp-cierre">
      {lm.config.whatsapp.texto && <p>{lm.config.whatsapp.texto}</p>}
      <BotonWhatsapp lm={lm} r={ses.respuestas} ses={ses} />
      <BotonPdf lm={lm} r={ses.respuestas} ses={ses} />
    </section>
  );
}
