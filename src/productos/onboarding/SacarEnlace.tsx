"use client";
// Un enlace para alguien que no tiene una venta (o para probarlo): basta con su nombre.
import { useEffect, useState } from "react";
import { EnlaceOnb } from "./Comun";
import { leerPlantillas, sacarEnlace, type Empezado, type Plantilla } from "./datos";
import { accionesDe, revisar, sinOcultos, sinVenta } from "./onboarding";

export function SacarEnlace({ eid, plantilla, onCerrar }: { eid: string; /** Ya elegida. */ plantilla?: string; onCerrar: (hecho: boolean) => void }) {
  const [ps, setPs] = useState<Plantilla[] | null>(null), [pl, setPl] = useState(plantilla ?? ""), [f, setF] = useState({ nombre: "", telefono: "", email: "", programa: "", coach: "" }), [auto, setAuto] = useState(false);
  const [error, setError] = useState<string | null>(null), [yendo, setYendo] = useState(false), [fin, setFin] = useState<Empezado | null>(null);
  useEffect(() => { leerPlantillas(eid).then((x) => { setPs(x); setPl((y) => y || (x.find((z) => z.activa) ?? x[0])?.id || ""); }, (e) => setError((e as Error).message)); }, [eid]);
  const p = ps?.find((x) => x.id === pl), c = p && sinOcultos(p.contenido), faltan = p ? revisar(p.contenido).length : 0, hace = c ? accionesDe(sinVenta(c, true)).some((a) => a.tipo !== "esperar") : false, manda = auto && hace, contrato = !!c?.pasos.some((x) => x.tipo === "contrato");
  const ir = async () => { setYendo(true); setError(null); try { setFin(await sacarEnlace({ empresa: eid, plantilla: pl, ...f, auto: manda })); } catch (e) { setError((e as Error).message); } setYendo(false); };
  const campo = (k: keyof typeof f, t: string, x: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label>{t}<input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...x} /></label>;
  return <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !yendo) onCerrar(!!fin); }}><div className="cl-modal-c" role="dialog" aria-label="Sacar un enlace">
    <div className="cl-modal-cab"><div><h2>Sacar un enlace</h2><small>Para probarlo o para alguien sin venta</small></div><button type="button" className="btn ghost mini" aria-label="Cerrar" disabled={yendo} onClick={() => onCerrar(!!fin)}>✕</button></div>
    {fin ? <><p>Este es el enlace de <b>{f.nombre.trim()}</b>. Es solo suyo: para otra persona, saca otro.</p><EnlaceOnb enlace={fin.enlace} nombre={f.nombre} telefono={f.telefono || null} />
      {!!fin.hace?.length && <p className="pr-nota">Ya se está haciendo: {fin.hace.join(", ")}.</p>}<p className="pr-nota">Por dónde va y lo que conteste lo ves en Onboarding › Clientes.</p>
      <div className="cl-modal-pie"><a className="btn" href={fin.enlace} target="_blank" rel="noreferrer">Abrirlo</a><button type="button" className="btn primary" onClick={() => onCerrar(true)}>Listo</button></div></>
      : !ps ? <p className="pr-nota">{error ?? "Cargando…"}</p> : !ps.length ? <p>Aún no hay ningún onboarding. Se crean en Productos › Onboarding.</p>
        : <form onSubmit={(e) => { e.preventDefault(); void ir(); }}><div className="cl-campos">
          {ps.length > 1 && <label className="cl-ancho">Onboarding<select value={pl} onChange={(e) => setPl(e.target.value)}>{ps.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>}
          {campo("nombre", "Nombre y apellidos", { autoFocus: true, required: true })}{campo("telefono", manda ? "Teléfono" : "Teléfono (opcional)", { type: "tel", required: manda })}
          <details className="cl-ancho ob-mas"><summary>Más datos</summary><div className="cl-campos">{campo("email", "Email", { type: "email" })}{campo("programa", "Programa", { placeholder: "Para {{programa}}" })}{campo("coach", "Coach", { placeholder: "Para {{coach}}" })}</div></details>
          {hace && <label className="cl-check cl-ancho"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Hacer también lo automático: grupo, WhatsApps y emails</label>}
        </div>
          <p className="pr-nota">{manda ? "Se mandan de verdad, al teléfono y al email que pongas." : "No se manda nada: copias el enlace y se lo pasas tú."} No crea venta ni ficha de cliente{contrato && ", y el paso del contrato no sale porque va con la venta"}.</p>
          {!!faltan && <p className="cl-aviso">A este onboarding {faltan === 1 ? "le falta 1 cosa" : `le faltan ${faltan} cosas`} por poner: puede que algún paso no se pueda terminar.</p>}
          {error && <p className="cl-error" role="alert">{error}</p>}<div className="cl-modal-pie"><button type="button" className="btn ghost" disabled={yendo} onClick={() => onCerrar(false)}>Cancelar</button><button className="btn primary" disabled={yendo || !p || !f.nombre.trim()}>{yendo ? "Un momento…" : "Sacar el enlace"}</button></div></form>}
  </div></div>;
}
