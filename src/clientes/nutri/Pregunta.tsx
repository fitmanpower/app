"use client";
// Una pregunta de la evaluación inicial. La usan el enlace de bienvenida (una por pantalla) y la ficha.
import { useState } from "react";
import { horasDe, lista, textoHoras, type PreguntaEv, type Respuestas } from "./cuestionario";

/** Opciones que se marcan, con «ninguna» (quita las demás) y otra escrita. */
function Marcar({ q, a, poner }: { q: PreguntaEv; a: Respuestas; poner: (x: Respuestas) => void }) {
  const v = lista(a[q.id]), fijas = [...(q.opciones ?? []), ...(q.ninguna ? [q.ninguna] : [])], [otra, setOtra] = useState(() => (q.otro ? v.filter((x) => !fijas.includes(x)).join(", ") : ""));
  const guarda = (marcadas: string[], o: string) => { const xs = [...marcadas, ...lista(o)]; poner({ [q.id]: q.enTexto ? xs.join(", ") : xs }); }, si = v.filter((x) => fijas.includes(x)), sin = si.filter((x) => x !== q.ninguna);
  return <><div className="ops">{fijas.map((o) => <label key={o}><input type="checkbox" checked={v.includes(o)} onChange={(e) => { if (o === q.ninguna) { setOtra(""); guarda(e.target.checked ? [o] : [], ""); } else guarda(e.target.checked ? [...sin, o] : sin.filter((x) => x !== o), otra); }} />{o}</label>)}</div>
    {q.otro && <input type="text" className="ev-otra" placeholder={q.otro} aria-label={q.otro} value={otra} onChange={(e) => { setOtra(e.target.value); guarda(sin, e.target.value); }} />}</>;
}
/** Todo sale puesto: se toca lo que no se quiere. */
function Quitar({ q, a, poner }: { q: PreguntaEv; a: Respuestas; poner: (x: Respuestas) => void }) {
  const v = lista(a[q.id]).filter((x) => !/^nada$/i.test(x)), fijas = (q.grupos ?? []).flatMap((g) => g.o), [otra, setOtra] = useState(() => v.filter((x) => !fijas.includes(x)).join(", ")), fuera = v.filter((x) => fijas.includes(x));
  const guarda = (f: string[], o: string) => poner({ [q.id]: [...f, ...lista(o)].join(", ") });
  return <>{(q.grupos ?? []).map((g) => <div key={g.t} className="ev-grupo"><small>{g.t}</small><div className="ev-quita">{g.o.map((o) => { const no = fuera.includes(o); return <button key={o} type="button" aria-pressed={no} aria-label={no ? `${o}, quitado` : `Quitar ${o}`} onClick={() => guarda(no ? fuera.filter((x) => x !== o) : [...fuera, o], otra)}>{no ? "✕ " : ""}{o}</button>; })}</div></div>)}
    {q.otro && <input type="text" className="ev-otra" placeholder={q.otro} aria-label={q.otro} value={otra} onChange={(e) => { setOtra(e.target.value); guarda(fuera, e.target.value); }} />}</>;
}
function SiNo({ q, a, poner }: { q: PreguntaEv; a: Respuestas; poner: (x: Respuestas) => void }) {
  const v = a[q.id], no = v === "No", si = v !== undefined && v !== null && !no;
  return <><div className="ops">{["No", "Sí"].map((o) => <label key={o}><input type="radio" name={q.id} checked={o === "No" ? no : si} onChange={() => poner({ [q.id]: o === "No" ? "No" : "" })} />{o}</label>)}</div>
    {si && <input type="text" className="ev-otra" placeholder={q.detalle} aria-label={q.detalle} value={v} onChange={(e) => poner({ [q.id]: e.target.value })} />}</>;
}
export function Pregunta({ q, a, poner }: { q: PreguntaEv; a: Respuestas; /** Cambia esas respuestas. */ poner: (x: Respuestas) => void }) {
  const v = a[q.id];
  if (q.tipo === "check") return <Marcar q={q} a={a} poner={poner} />;
  if (q.tipo === "quitar") return <Quitar q={q} a={a} poner={poner} />;
  if (q.tipo === "siNo") return <SiNo q={q} a={a} poner={poner} />;
  if (q.tipo === "radio" || q.tipo === "comidas") return <><div className={"ops" + (q.tipo === "comidas" ? " fila" : "")}>{q.opciones?.map((o) => <label key={o}><input type="radio" name={q.id} checked={v === o} onChange={() => poner({ [q.id]: o, ...(q.tipo === "comidas" ? { horasComida: textoHoras(horasDe(o, a.horasComida)) } : {}) })} />{o}</label>)}</div>
    {q.tipo === "comidas" && !!v && <div className="ev-horas"><small>Más o menos a estas horas. Cámbialas si hace falta.</small>{horasDe(v, a.horasComida).map(([t, h], i, hs) => <label key={t}>{t}<input type="time" value={h} onChange={(e) => { if (e.target.value) poner({ horasComida: textoHoras(hs.map((x, j) => (j === i ? [t, e.target.value] : x))) }); }} /></label>)}</div>}</>;
  if (q.tipo === "area") return <textarea rows={5} aria-label={q.texto} value={v ?? ""} onChange={(e) => poner({ [q.id]: e.target.value })} />;
  const nd = q.noDecir, calla = !!nd && a[nd.id] === "Sí";
  return <><div className="ev-uno"><input type={q.tipo === "date" ? "date" : q.id === "email" ? "email" : q.id === "tel" ? "tel" : "text"} inputMode={q.tipo === "number" ? "decimal" : undefined} aria-label={q.texto} disabled={calla} value={calla ? "" : v ?? ""} onChange={(e) => poner({ [q.id]: e.target.value })} />{q.unidad && <span>{q.unidad}</span>}</div>
    {nd && <div className="ops"><label><input type="checkbox" checked={calla} onChange={(e) => poner({ [nd.id]: e.target.checked ? "Sí" : "No", ...(e.target.checked ? { [q.id]: "" } : {}) })} />{nd.texto}</label></div>}</>;
}
