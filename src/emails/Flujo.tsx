"use client";
// El dibujo de la secuencia: tarjetas una debajo de otra, con un + entre medias y dos caminos en las divisiones.
import { useState } from "react";
import { nf, pct, type Campana } from "./datos";
import type { Paso } from "./datosSecuencias";
import { EditorPaso } from "./EditorPaso";
import type { Catalogo } from "./reglas";
import { ACCIONES, accionDe, conRamas, describirPaso, type Fallo, type Rama } from "./pasos";

export type Mandos = {
  cat: Catalogo; emails: Map<string, Campana>; num: Map<string, number>; destinos: { v: string; t: string }[]; aqui: Record<string, number>; fallos: Fallo[]; editor: boolean;
  abierto: string | null; abrir: (id: string | null) => void;
  anadir: (padre: string | null, rama: Rama, i: number, k: string) => void; cambiar: (p: Paso) => void; mover: (padre: string | null, rama: Rama, i: number, d: number) => void;
  quitar: (p: Paso) => void; duplicar: (p: Paso) => void; escribir: (c: string) => void; renombrar: (c: string, nombre: string) => void;
};

export function Flujo({ ps, padre = null, rama = null, m }: { ps: Paso[]; padre?: string | null; rama?: Rama; m: Mandos }) {
  const corta = (p?: Paso) => p?.t === "ir" || p?.t === "fin";
  return <div className="em-flujo">
    {m.editor && <Mas m={m} anadir={(k) => m.anadir(padre, rama, 0, k)} grande={!ps.length} />}
    {!ps.length && !m.editor && <span className="em-mut">Sigue sin hacer nada</span>}
    {ps.map((p, i) => <div key={p.id} className="em-flujo-i">
      <Tarjeta p={p} m={m} sube={i > 0} baja={i < ps.length - 1} mover={(d) => m.mover(padre, rama, i, d)} />
      {conRamas(p) && <div className="em-ramas">
        <div><b className="em-rama">{p.t === "si" ? "Sí" : `A · ${p.pct} %`}</b><Flujo ps={p.si} padre={p.id} rama="si" m={m} /></div>
        <div><b className="em-rama no">{p.t === "si" ? "No" : `B · ${100 - p.pct} %`}</b><Flujo ps={p.no} padre={p.id} rama="no" m={m} /></div>
      </div>}
      {m.editor && !corta(p) && <Mas m={m} anadir={(k) => m.anadir(padre, rama, i + 1, k)} />}
    </div>)}
  </div>;
}

function Mas({ anadir, grande }: { m: Mandos; anadir: (k: string) => void; grande?: boolean }) {
  const [ver, setVer] = useState(false);
  if (!ver) return <button type="button" className={"em-mas" + (grande ? " grande" : "")} aria-label="Añadir un paso" onClick={() => setVer(true)}>{grande ? "+ Añadir un paso" : "+"}</button>;
  return <div className="em-menu">
    <div className="em-fila"><b>¿Qué pasa aquí?</b><span className="sp" /><button type="button" className="btn mini ghost" aria-label="Cerrar" onClick={() => setVer(false)}>✕</button></div>
    {[...new Set(ACCIONES.map((a) => a.g))].map((g) => <div key={g}><small className="em-mut">{g}</small><div className="em-menu-g">{ACCIONES.filter((a) => a.g === g).map((a) => <button key={a.k} type="button" title={a.d} onClick={() => { setVer(false); anadir(a.k); }}><span aria-hidden>{a.ico}</span> {a.t}</button>)}</div></div>)}
  </div>;
}

function Tarjeta({ p, m, sube, baja, mover }: { p: Paso; m: Mandos; sube: boolean; baja: boolean; mover: (d: number) => void }) {
  const a = accionDe(p), ver = m.abierto === p.id, c = p.t === "email" ? m.emails.get(p.c) : undefined, n = m.aqui[p.id] ?? 0;
  const mal = m.fallos.some((f) => f.id === p.id && f.nivel === "mal");
  return <div className={`em-tarj t-${p.t}${mal ? " mal" : ""}${ver ? " ver" : ""}`} id={"paso-" + p.id}>
    <button type="button" className="em-tarj-t" aria-expanded={ver} onClick={() => m.abrir(ver ? null : p.id)}>
      <span aria-hidden>{a.ico}</span><span className="em-tarj-n"><b>{m.num.get(p.id)}. {describirPaso(p, m.cat, m.emails, m.num)}</b>
        {c && <small>{c.asunto || "Sin asunto todavía"}</small>}
        {c && c.enviados > 0 && <small>{nf(c.enviados)} enviados · abren {pct(c.abiertos, c.entregados)} · clic {pct(c.clics, c.entregados)}</small>}</span>
      {mal && <span title="Falta algo" aria-label="Falta algo">🔴</span>}{n > 0 && <span className="pill">{nf(n)} aquí</span>}
    </button>
    {p.t === "email" && c && <div className="em-fila"><button type="button" className="btn mini" onClick={() => m.escribir(p.c)}>{!m.editor ? "Ver el email" : c.asunto ? "Editar el email" : "Escribir el email"}</button></div>}
    {ver && <div className="em-tarj-c">
      <fieldset className="em-plano" disabled={!m.editor}>
        {c && <label>Nombre del email (solo lo ves tú)<input value={c.nombre} onChange={(e) => m.renombrar(c.id, e.target.value)} /></label>}
        <EditorPaso p={p} cambiar={m.cambiar} cat={m.cat} destinos={m.destinos.filter((d) => d.v !== p.id)} />
      </fieldset>
      {m.fallos.filter((f) => f.id === p.id).map((f) => <p key={f.t} className="em-falta">🔴 {f.t}</p>)}
      {m.editor && <div className="em-fila">
        <button type="button" className="btn mini ghost" disabled={!sube} onClick={() => mover(-1)}>↑ Subir</button><button type="button" className="btn mini ghost" disabled={!baja} onClick={() => mover(1)}>↓ Bajar</button>
        {!conRamas(p) && <button type="button" className="btn mini ghost" onClick={() => m.duplicar(p)}>Duplicar</button>}
        <button type="button" className="btn mini ghost danger" onClick={() => m.quitar(p)}>Quitar</button></div>}
    </div>}
  </div>;
}
