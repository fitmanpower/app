"use client";
// Los ajustes de un paso de la secuencia. El email se escribe en su propia pantalla.
import { useState } from "react";
import { isoAMadrid, madridAIso } from "./datos";
import type { Paso } from "./datosSecuencias";
import { EditorReglas, Elegir } from "./EditorReglas";
import type { Catalogo } from "./reglas";
import { DIAS, partirMin } from "./pasos";

type P<T extends Paso["t"]> = Extract<Paso, { t: T }>;
type U = "m" | "h" | "d";
const POR = { m: 1, h: 60, d: 1440 };
const entero = (s: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(+s) || min));
const Unidad = ({ u, cambiar }: { u: U; cambiar: (u: U) => void }) => <select aria-label="Unidad" value={u} onChange={(e) => cambiar(e.target.value as U)}><option value="m">minutos</option><option value="h">horas</option><option value="d">días</option></select>;

export function EditorPaso({ p, cambiar, cat, destinos }: { p: Paso; cambiar: (p: Paso) => void; cat: Catalogo; destinos: { v: string; t: string }[] }) {
  switch (p.t) {
    case "email": return <>
      <div className="em-regla"><span>Si no puede salir a tiempo, no enviarlo pasadas</span><input type="number" aria-label="Horas" min={1} max={720} value={p.caduca ?? 24} onChange={(e) => cambiar({ ...p, caduca: entero(e.target.value, 1, 720) })} /><span>horas</span></div>
      <label className="em-check"><input type="checkbox" checked={!!p.siempre} onChange={(e) => cambiar({ ...p, siempre: e.target.checked })} />Enviarlo a cualquier hora, aunque sea de noche</label></>;
    case "espera": return <Espera p={p} cambiar={cambiar} cat={cat} />;
    case "si": return <EditorReglas rs={p.reglas} cambiar={(reglas) => cambiar({ ...p, reglas })} cat={cat} />;
    case "ab": return <label>Cuántos van por el camino A: {p.pct} %<input type="range" min={5} max={95} step={5} value={p.pct} onChange={(e) => cambiar({ ...p, pct: +e.target.value })} /></label>;
    case "etiqueta": return <div className="em-regla">
      <select aria-label="Qué hacer" value={p.op} onChange={(e) => cambiar({ ...p, op: e.target.value as P<"etiqueta">["op"] })}><option value="poner">Poner</option><option value="quitar">Quitar</option></select>
      <input aria-label="Etiqueta" list={p.donde ? undefined : "em-etq"} placeholder="etiqueta" value={p.v} onChange={(e) => cambiar({ ...p, v: e.target.value })} /><datalist id="em-etq">{cat.etiquetas.map((e) => <option key={e.v} value={e.v} />)}</datalist>
      <select aria-label="Dónde" value={p.donde ?? ""} onChange={(e) => cambiar({ ...p, donde: e.target.value ? "crm" : undefined })}><option value="">en los contactos de email</option><option value="crm">en su ficha del CRM</option></select></div>;
    case "lista": return <div className="em-regla"><select aria-label="Qué hacer" value={p.op} onChange={(e) => cambiar({ ...p, op: e.target.value as P<"lista">["op"] })}><option value="poner">Meter en</option><option value="quitar">Sacar de</option></select><Elegir v={p.v} ops={cat.listas} vacio="Elige la lista…" etiqueta="Lista" cambiar={(v) => cambiar({ ...p, v })} /></div>;
    case "secuencia": return <div className="em-regla"><select aria-label="Qué hacer" value={p.op} onChange={(e) => cambiar({ ...p, op: e.target.value as P<"secuencia">["op"] })}><option value="entrar">Meter en</option><option value="salir">Sacar de</option></select><Elegir v={p.v} ops={cat.secuencias} vacio="Elige la secuencia…" etiqueta="Secuencia" cambiar={(v) => cambiar({ ...p, v })} /></div>;
    case "aviso": return <><label>Email de quien recibe el aviso<input type="email" value={p.v} onChange={(e) => cambiar({ ...p, v: e.target.value })} placeholder="equipo@tudominio.com" /></label>
      <label>Qué quieres decirle<textarea rows={2} value={p.texto} onChange={(e) => cambiar({ ...p, texto: e.target.value })} placeholder="Ha hecho clic en la oferta: escríbele hoy." /></label></>;
    case "webhook": return <label>Dirección (URL)<input type="url" value={p.v} onChange={(e) => cambiar({ ...p, v: e.target.value })} placeholder="https://hook.eu1.make.com/…" /><small>Recibe el email, el nombre, las etiquetas y la secuencia de la persona.</small></label>;
    case "ir": return <label>A qué paso<Elegir v={p.v} ops={destinos} etiqueta="Paso" cambiar={(v) => cambiar({ ...p, v })} /></label>;
    case "fin": return null;
  }
}

function Espera({ p, cambiar, cat }: { p: P<"espera">; cambiar: (p: Paso) => void; cat: Catalogo }) {
  if (p.modo === "tiempo") return <div className="em-regla"><span>Esperar</span><input type="number" aria-label="Cuánto" min={1} max={999} value={p.n} onChange={(e) => cambiar({ ...p, n: entero(e.target.value, 1, 999) })} /><Unidad u={p.u} cambiar={(u) => cambiar({ ...p, u })} /></div>;
  if (p.modo === "hora") return <><div className="em-regla"><span>A las</span><input type="time" aria-label="Hora" value={p.hora} onChange={(e) => { if (e.target.value) cambiar({ ...p, hora: e.target.value }); }} /><span className="em-mut">hora de España</span></div>
    <div className="em-dias">{DIAS.map((d, i) => <label key={d} className="em-check"><input type="checkbox" checked={p.dias.includes(i + 1)} onChange={(e) => cambiar({ ...p, dias: e.target.checked ? [...p.dias, i + 1].sort() : p.dias.filter((x) => x !== i + 1) })} />{d}</label>)}</div>
    <small className="em-mut">Sin marcar ningún día vale cualquiera.</small></>;
  if (p.modo === "fecha") return <label>Día y hora (hora de España)<input type="datetime-local" value={p.at ? isoAMadrid(p.at) : ""} onChange={(e) => cambiar({ ...p, at: e.target.value ? madridAIso(e.target.value) : "" })} /><small>Quien llegue a este paso cuando la fecha ya ha pasado salta hasta la siguiente espera.</small></label>;
  if (p.modo === "condicion") return <><EditorReglas rs={p.reglas} cambiar={(reglas) => cambiar({ ...p, reglas })} cat={cat} />
    <div className="em-regla"><span>Si no lo hace, sigue después de</span><input type="number" aria-label="Cuánto" min={1} max={999} value={p.n} onChange={(e) => cambiar({ ...p, n: entero(e.target.value, 1, 999) })} /><Unidad u={p.u} cambiar={(u) => cambiar({ ...p, u })} /></div></>;
  return <EsperaEvento p={p} cambiar={cambiar} fechas={cat.fechas} />;
}

function EsperaEvento({ p, cambiar, fechas }: { p: Extract<Paso, { t: "espera"; modo: "evento" }>; cambiar: (p: Paso) => void; fechas?: { v: string; t: string }[] }) {
  const ini = partirMin(p.min ?? 0), base = { id: p.id, t: "espera" as const, modo: "evento" as const, ...(p.k ? { k: p.k } : {}) };
  // El signo y la unidad se guardan aparte: con 0 no hay signo, y 60 minutos no debe convertirse en 1 hora mientras se escribe.
  const [u, setU] = useState<U>(ini.u), [antes, setAntes] = useState((p.min ?? p.d ?? -1) <= 0);
  const porDia = p.d !== undefined, n = porDia ? Math.abs(p.d!) : Math.round(Math.abs(p.min ?? 0) / POR[u]);
  const poner = (nn: number, uu: U, aa: boolean) => { setU(uu); setAntes(aa); const s = nn === 0 ? 0 : aa ? -nn : nn; cambiar(porDia ? { ...base, d: s, hora: p.hora ?? "10:00" } : { ...base, min: s * POR[uu] }); };
  return <>
    <div className="em-regla">
      <select aria-label="Cómo se cuenta" value={porDia ? "dia" : "rel"} onChange={(e) => cambiar(e.target.value === "dia" ? { ...base, d: antes ? -1 : 1, hora: "10:00" } : { ...base, min: antes ? -60 : 60 })}><option value="rel">Contando desde la hora del evento</option><option value="dia">A una hora fija de otro día</option></select>
      {porDia && <><span>a las</span><input type="time" aria-label="Hora" value={p.hora ?? "10:00"} onChange={(e) => { if (e.target.value) cambiar({ ...p, hora: e.target.value }); }} /></>}
      <input type="number" aria-label="Cuánto" min={0} max={999} value={n} onChange={(e) => poner(entero(e.target.value, 0, 999), u, antes)} />
      {porDia ? <span>días</span> : <Unidad u={u} cambiar={(x) => poner(n, x, antes)} />}
      <select aria-label="Antes o después" value={antes ? "a" : "d"} onChange={(e) => poner(n, u, e.target.value === "a")}><option value="a">antes</option><option value="d">después</option></select>
      {(fechas || p.k) && <select aria-label="De qué fecha" value={p.k ?? ""} onChange={(e) => cambiar({ ...p, k: e.target.value || undefined })}><option value="">de la primera clase</option>{p.k && !fechas?.some((f) => f.v === p.k) && <option value={p.k}>de {p.k} (ya no está)</option>}{fechas?.map((f) => <option key={f.v} value={f.v}>de {f.t}</option>)}</select>}
    </div>
    <small className="em-mut">{porDia ? "0 días = el mismo día del evento." : "0 = justo cuando empieza."} Quien se apunta tarde no recibe de golpe lo que ya pasó: salta hasta la siguiente espera.</small></>;
}
