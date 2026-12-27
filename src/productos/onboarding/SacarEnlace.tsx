"use client";
// Un enlace para alguien que no tiene una venta (o para probarlo): su nombre y, si tiene que firmar, qué contrata y con qué contrato.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { leerCatalogo } from "../datos";
import type { Catalogo } from "../logica";
import { emailValido, faltan as faltanDatos, nombreVar, valoresDe, type Valores, type Venta } from "../contratos/contrato";
import { enviarContrato, leerPlantillas as leerContratos, type Plantilla as PlantillaCt } from "../contratos/datos";
import { contratosDe } from "../contratos/elegir";
import { DelCatalogo } from "../contratos/Enviar";
import { EnlaceOnb } from "./Comun";
import { leerPlantillas, sacarEnlace, type Empezado, type Plantilla } from "./datos";
import { accionesDe, revisar, sinOcultos, sinVenta, telWa } from "./onboarding";

export function SacarEnlace({ eid, plantilla, onCerrar }: { eid: string; /** Ya elegida. */ plantilla?: string; onCerrar: (hecho: boolean) => void }) {
  const [ps, setPs] = useState<Plantilla[] | null>(null), [pl, setPl] = useState(plantilla ?? ""), [f, setF] = useState({ nombre: "", telefono: "", email: "", programa: "", coach: "" }), [auto, setAuto] = useState(false);
  const [error, setError] = useState<string | null>(null), [yendo, setYendo] = useState(false), [fin, setFin] = useState<Empezado | null>(null);
  // Lo que contrata: de aquí salen el precio, los pagos y la duración del contrato.
  const [cat, setCat] = useState<Catalogo | null>(null), [cts, setCts] = useState<PlantillaCt[] | null>(null), [venta, setVenta] = useState<{ v: Venta | null; producto: string | null; faltaForma: boolean }>({ v: null, producto: null, faltaForma: false }), [ctId, setCtId] = useState(""), [mano, setMano] = useState<Valores>({}), [sin, setSin] = useState(false);
  const hecho = useRef<{ de: string; id: string } | null>(null);
  useEffect(() => { Promise.all([leerCatalogo(eid), leerContratos(eid)]).then(([c, x]) => { setCat(c); setCts(x.filter((y) => y.para !== "equipo" && y.texto.trim())); }, (e) => setError((e as Error).message)); }, [eid]);
  useEffect(() => { leerPlantillas(eid).then((x) => { setPs(x); setPl((y) => y || (x.find((z) => z.activa) ?? x[0])?.id || ""); }, (e) => setError((e as Error).message)); }, [eid]);
  const p = ps?.find((x) => x.id === pl), c = p && sinOcultos(p.contenido), faltan = p ? revisar(p.contenido).length : 0, hace = c ? accionesDe(sinVenta(c, true)).some((a) => a.tipo !== "esperar") : false, manda = auto && hace, firma = !!c?.pasos.some((x) => x.tipo === "contrato"), contrato = firma && !sin;
  // Los vinculados al producto; si no tiene ninguno, se elige entre todos.
  const suyos = contratosDe(cts ?? [], venta.producto), ops = !venta.producto ? [] : suyos.length ? suyos : cts ?? [], ct = suyos.length === 1 ? suyos[0] : ops.find((x) => x.id === ctId);
  const base = venta.v ? valoresDe(venta.v) : {}, huecos = ct && venta.v ? faltanDatos(ct.texto, base).filter((k) => k !== "coach") : [], pideCoach = !!ct && faltanDatos(ct.texto, base).includes("coach");
  const falta = !contrato ? null : !venta.v ? "Elige el producto." : venta.faltaForma ? "Elige la forma de pago." : !ct ? "Elige qué contrato firma." : pideCoach && !f.coach.trim() ? "Pon su coach: sale en el contrato." : huecos.some((k) => !mano[k]?.trim()) ? `Falta rellenar: ${huecos.filter((k) => !mano[k]?.trim()).map(nombreVar).join(", ")}.` : null;
  const preparar = async () => {
    const nombre = f.nombre.trim(), email = f.email.trim(), telefono = f.telefono.trim(), coach = { nombre: f.coach.trim(), email: "" }, closer = { nombre: mano.closer?.trim() ?? "", email: "" };
    const envio = { via: "enlace" as const, empresa: eid, plantilla: ct!.id, compra: null, persona: null, programa: venta.v!.programa, valores: { ...base, ...mano, nombre, email, telefono, coach: coach.nombre, closer: closer.nombre }, cliente: { nombre, email, telefono }, closer, coach };
    // Si lo que falló fue el enlace, no se hace otro contrato igual.
    const de = JSON.stringify(envio); if (hecho.current?.de !== de) hecho.current = { de, id: (await enviarContrato(envio)).id };
    return hecho.current.id;
  };
  const ir = async () => { if (falta) return setError(falta);
    if (f.telefono.trim() && telWa(f.telefono).length < 9) return setError("Ese teléfono no es válido.");
    if (f.email.trim() && !emailValido(f.email.trim())) return setError("Ese email no es válido.");
    setYendo(true); setError(null); try { setFin(await sacarEnlace({ empresa: eid, plantilla: pl, ...f, programa: contrato ? venta.v!.programa : f.programa, contrato: contrato ? await preparar() : null, auto: manda })); } catch (e) { setError((e as Error).message); } setYendo(false); };
  const campo = (k: keyof typeof f, t: string, x: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label>{t}<input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...x} /></label>;
  return <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !yendo) onCerrar(!!fin); }}><div className="cl-modal-c" role="dialog" aria-label="Sacar un enlace">
    <div className="cl-modal-cab"><div><h2>Sacar un enlace</h2><small>Para probarlo o para alguien sin venta</small></div><button type="button" className="btn ghost mini" aria-label="Cerrar" disabled={yendo} onClick={() => onCerrar(!!fin)}>✕</button></div>
    {fin ? <><p>Este es el enlace de <b>{f.nombre.trim()}</b>. Es solo suyo: para otra persona, saca otro.</p><EnlaceOnb enlace={fin.enlace} nombre={f.nombre} telefono={f.telefono || null} />
      {!!fin.hace?.length && <p className="pr-nota">Ya se está haciendo: {fin.hace.join(", ")}.</p>}<p className="pr-nota">Por dónde va y lo que conteste lo ves en Onboarding › Clientes.</p>
      <div className="cl-modal-pie"><a className="btn" href={fin.enlace} target="_blank" rel="noreferrer">Abrirlo</a><button type="button" className="btn primary" onClick={() => onCerrar(true)}>Listo</button></div></>
      : !ps ? <p className="pr-nota">{error ?? "Cargando…"}</p> : !ps.length ? <p>Aún no hay ningún onboarding. Se crean en Productos › Onboarding.</p>
        : <form onChange={() => { if (cat) setError(null); }} onSubmit={(e) => { e.preventDefault(); void ir(); }}><div className="cl-campos">
          {ps.length > 1 && <label className="cl-ancho">Onboarding<select value={pl} onChange={(e) => setPl(e.target.value)}>{ps.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>}
          {campo("nombre", "Nombre y apellidos", { autoFocus: true, required: true })}{campo("telefono", manda ? "Teléfono" : "Teléfono (opcional)", { type: "tel", required: manda })}
          {contrato && (cat && cts ? <>
            <DelCatalogo cat={cat} onCambio={(v, producto, faltaForma) => { setVenta({ v, producto, faltaForma }); if (producto !== venta.producto) { setCtId(""); setMano({}); } }} />
            {venta.producto && !cts.length && <p className="cl-ancho cl-aviso">Aún no hay ningún contrato. <Link href="/productos/contratos/plantillas">Crear uno</Link></p>}
            {venta.producto && !suyos.length && !!cts.length && <p className="cl-ancho pr-nota">Este producto no tiene contrato vinculado. Elige cuál firma.</p>}
            {(ops.length > 1 || (!suyos.length && !!ops.length)) && <div className="cl-ancho"><span className="cl-lbl">¿Qué contrato?</span><div className="cl-pagos" role="radiogroup" aria-label="Qué contrato">{ops.map((x) => <button key={x.id} type="button" role="radio" aria-checked={ct?.id === x.id} onClick={() => setCtId(x.id)}>{x.nombre}</button>)}</div></div>}
            {pideCoach && campo("coach", "Coach")}{huecos.map((k) => <label key={k}>{nombreVar(k)}<input value={mano[k] ?? ""} onChange={(e) => setMano({ ...mano, [k]: e.target.value })} /></label>)}
            {ct && venta.v && !venta.faltaForma && <p className="cl-ancho pr-nota">📄 Firma <b>{ct.nombre}</b>{[base.precio, base.forma_pago, base.duracion].filter(Boolean).map((x) => ` · ${x}`).join("")}</p>}
          </> : <p className="cl-ancho pr-nota">{error ? "No se han podido leer los productos." : "Cargando productos…"}</p>)}
          <details className="cl-ancho ob-mas"><summary>Más datos</summary><div className="cl-campos">{campo("email", "Email", { type: "email" })}{!contrato && campo("programa", "Programa", { placeholder: "Para {{programa}}" })}{!(contrato && pideCoach) && campo("coach", "Coach", { placeholder: "Para {{coach}}" })}</div></details>
          {firma && <label className="cl-check cl-ancho"><input type="checkbox" checked={sin} onChange={(e) => { setSin(e.target.checked); setVenta({ v: null, producto: null, faltaForma: false }); setCtId(""); setMano({}); setError(null); }} /> Sin contrato: ese paso no le sale</label>}
          {hace && <label className="cl-check cl-ancho"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Hacer también lo automático: grupo, WhatsApps y emails</label>}
        </div>
          <p className="pr-nota">{manda ? "Se mandan de verdad, al teléfono y al email que pongas." : "No se manda nada: copias el enlace y se lo pasas tú."} No crea venta ni ficha de cliente.{contrato && ` El contrato queda en Productos › Contratos${f.email.trim() ? ", y si tarda en firmarlo se le recuerda por email" : ""}.`}</p>
          {!!faltan && <p className="cl-aviso">A este onboarding {faltan === 1 ? "le falta 1 cosa" : `le faltan ${faltan} cosas`} por poner: puede que algún paso no se pueda terminar.</p>}
          {error && <p className="cl-error" role="alert">{error}</p>}<div className="cl-modal-pie"><button type="button" className="btn ghost" disabled={yendo} onClick={() => onCerrar(false)}>Cancelar</button><button className="btn primary" disabled={yendo || !p || !f.nombre.trim()}>{yendo ? "Un momento…" : "Sacar el enlace"}</button></div></form>}
  </div></div>;
}
