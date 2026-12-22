"use client";
/* eslint-disable @next/next/no-img-element, @typescript-eslint/no-explicit-any */
// Imágenes de progreso de la clienta (ficha › Evolución): sets por fecha, elegir dos y comparar por pose.

import { useState } from "react";
import { fdy, today } from "../base";
import { fotosNuevas, MAX_FOTOS, POSES, setsDe, type SetFotos } from "../fotos";
import type { Kit } from "../kit";
import { Icono } from "../ui";

function anadir(k: Kit, id: string) {
  k.form({
    titulo: "Añadir imágenes de progreso",
    cuerpo: <>
      <label>Fecha<input type="date" name="date" defaultValue={today()} max={today()} required /></label>
      {POSES.map(([p, l]) => <label key={p}>{l}<input type="file" name={"f_" + p} accept="image/*" /></label>)}
    </>,
    guardar: async (f) => {
      const files = POSES.map(([p]) => (f["f_" + p] instanceof File && (f["f_" + p] as File).size ? (f["f_" + p] as File) : null));
      if (!files.some(Boolean)) { k.toast("Elige al menos una foto"); return false; }
      const c = k.S.clients[id];
      const nuevas = await fotosNuevas(files, f.date);
      const poses = new Set(nuevas.map((x) => x.pose));
      // Si ese día ya había fotos de la misma pose, se sustituyen.
      const resto = (c.photos || []).filter((x: any) => !(x.date === f.date && poses.has(x.pose || "")));
      k.put("clients", { ...c, photos: [...resto, ...nuevas].sort((a: any, b: any) => (a.date < b.date ? -1 : 1)).slice(-MAX_FOTOS) });
      k.toast("Imágenes añadidas");
    },
  });
}

function Comparar({ a, b, cerrar }: { a: SetFotos; b: SetFotos; cerrar: () => void }) {
  const [antes, despues] = a.date < b.date ? [a, b] : [b, a];
  const poses = POSES.filter(([p]) => antes.fotos[p] || despues.fotos[p]);
  const [pose, setPose] = useState(poses[0]?.[0] || "frente");
  const foto = (s: SetFotos) => s.fotos[pose]
    ? <figure><img src={s.fotos[pose]} alt={`Foto de ${pose} del ${fdy(s.date)}`} /><figcaption>{fdy(s.date)}</figcaption></figure>
    : <figure className="vacia"><span>Sin foto de este lado</span><figcaption>{fdy(s.date)}</figcaption></figure>;
  return (
    <div className="fp-capa" role="dialog" aria-modal="true" aria-label="Comparar fotos" onClick={cerrar}>
      <div className="fp-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fp-cab"><h2>Comparando {fdy(antes.date)} con {fdy(despues.date)}</h2><button className="ic g" aria-label="Cerrar" onClick={cerrar}><Icono k="x" /></button></div>
        <div className="fp-tabs" role="tablist">{poses.map(([p, l]) => <button key={p} role="tab" aria-selected={pose === p} className={pose === p ? "on" : ""} onClick={() => setPose(p)}>{l}</button>)}</div>
        <div className="fp-par">{foto(antes)}{foto(despues)}</div>
        <div className="fp-pie"><button onClick={cerrar}>Cerrar</button></div>
      </div>
    </div>
  );
}

export function FotosProgreso({ k, c }: { k: Kit; c: any }) {
  const sets = setsDe(c.photos || []);
  const [sel, setSel] = useState<string[]>([]);
  const [comp, setComp] = useState(false);
  const [ver, setVer] = useState<string | null>(null);
  const marcar = (d: string) => setSel((s) => (s.includes(d) ? s.filter((x) => x !== d) : [...s, d].slice(-2)));
  const borrar = (d: string) => {
    const c0 = k.S.clients[c.id];
    k.put("clients", { ...c0, photos: (c0.photos || []).filter((x: any) => x.date !== d) });
    setSel((s) => s.filter((x) => x !== d));
    k.toast("Imágenes del " + fdy(d) + " eliminadas", () => k.put("clients", c0));
  };
  const elegidos = sets.filter((s) => sel.includes(s.date));
  return <>
    <div className="row fp-barra">
      <h2 className="grow" style={{ margin: 0 }}>Imágenes de progreso</h2>
      <button disabled={elegidos.length !== 2} onClick={() => setComp(true)} title={elegidos.length !== 2 ? "Marca dos fechas para comparar" : ""}><Icono k="eye" />Comparar</button>
      <button className="p" onClick={() => anadir(k, c.id)}><Icono k="plus" />Añadir imágenes</button>
    </div>
    {sets.length > 1 && <p className="fp-aviso">{elegidos.length === 2 ? <><b>Dos sets de imágenes seleccionados.</b> Pulsa «Comparar» para ver la evolución.</> : <>Marca <b>dos fechas</b> para comparar la evolución.</>}</p>}
    {!sets.length ? <p className="muted">Tu cliente aún no ha subido fotos. Programa una tarea de «Foto de progreso» para pedírselas o añádelas tú.</p>
      : <div className="fp-sets">{sets.map((s) => {
        const on = sel.includes(s.date);
        return <div key={s.date} className={"fp-set" + (on ? " on" : "")}>
          <div className="fp-set-cab">
            <label className="fp-check"><input type="checkbox" checked={on} onChange={() => marcar(s.date)} />{fdy(s.date)}</label>
            <button className="ic fp-borrar" aria-label={"Borrar las fotos del " + fdy(s.date)} onClick={() => borrar(s.date)}><Icono k="trash" /></button>
          </div>
          <div className="fp-fotos">{s.todas.map((x) => <button key={x.i} className="fp-foto" onClick={() => setVer(x.src)} aria-label={"Ver foto " + x.pose}><img src={x.src} alt={`Foto de ${x.pose} del ${fdy(s.date)}`} /></button>)}</div>
        </div>;
      })}</div>}
    {comp && elegidos.length === 2 && <Comparar a={elegidos[0]} b={elegidos[1]} cerrar={() => setComp(false)} />}
    {ver && <div className="fp-capa" role="dialog" aria-modal="true" aria-label="Foto" onClick={() => setVer(null)}><img className="fp-grande" src={ver} alt="Foto de progreso" /></div>}
  </>;
}
