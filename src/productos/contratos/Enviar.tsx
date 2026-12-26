"use client";
// Enviar un contrato: los datos salen de la venta (o del producto y la forma de pago elegidos), se pueden corregir, y a la derecha se ve cómo queda.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { supabase } from "@/lib/supabase";
import { hoyLocal } from "../Contexto";
import { leerCatalogo } from "../datos";
import { euros, importes, opcionesCuotas, textoForma, vigente, type Catalogo } from "../logica";
import { emailValido, faltan, nombreVar, sumar, usadas, valoresDe, VARIABLES, type Ajustes, type Pago, type Valores, type Venta } from "./contrato";
import { enviarContrato, leerAjustes, leerPlantillas, leerVentas, plantillaPara, resumenEmails, type Contrato, type Plantilla, type VentaContrato } from "./datos";
import { Documento } from "./Documento";
import "@/closer/closer.css";
import "./contratos.css";

type Quien = { nombre: string; email: string; telefono?: string };
const vacio: Quien = { nombre: "", email: "" };
const deVenta = (v: VentaContrato): Venta => ({ ...v, closer: v.closer, coach: v.coach });

/** Producto y forma de pago, sin venta: de aquí salen el precio, la duración y los pagos. */
function DelCatalogo({ cat, onCambio }: { cat: Catalogo; onCambio: (v: Venta | null, producto: string | null) => void }) {
  const [of, setOf] = useState(""), [forma, setForma] = useState(""), [inicio, setInicio] = useState("");
  const hoy = hoyLocal(), ofertas = cat.ofertas.filter((o) => vigente(o, hoy) && cat.productos.find((p) => p.id === o.producto_id)?.tipo !== "reserva");
  const formas = cat.formas.filter((f) => f.oferta_id === of && f.activa && !f.reserva).flatMap((f) => { const ns = opcionesCuotas(f); return ns.length ? ns.map((n) => ({ k: `${f.id}|${n}`, f, n: n as number | null })) : [{ k: f.id, f, n: null as number | null }]; });
  const elegir = (o1: string, f1: string, ini: string) => {
    setOf(o1); setForma(f1); setInicio(ini);
    const o = ofertas.find((x) => x.id === o1), p = cat.productos.find((x) => x.id === o?.producto_id);
    if (!o) return onCambio(null, null);
    const [fid, n] = f1.split("|"), f = cat.formas.find((x) => x.id === fid) ?? null, nn = n ? Number(n) : null, i = importes(o.precio, f, nn);
    const pagos: Pago[] = f?.tipo === "plan" ? f.pagos.map((x) => ({ importe: x.importe, fecha: sumar(hoy, x.meses ?? 0, x.dias ?? 0) }))
      : nn && i.contratado != null && i.hoy != null ? Array.from({ length: nn }, (_, k) => ({ importe: k ? Math.round(((i.contratado! - i.hoy!) / (nn - 1)) * 100) / 100 : i.hoy!, fecha: sumar(hoy, k) }))
      : f && i.contratado != null ? [{ importe: i.contratado, fecha: hoy }] : [];
    onCambio({ programa: o.nombre, meses: p?.meses ?? null, contratado: i.contratado, forma: f ? textoForma(f, nn) : null, inicio: ini || null, pagos }, p?.id ?? null);
  };
  return (<>
    <label className="cl-ancho">Producto<select value={of} onChange={(e) => elegir(e.target.value, "", inicio)}><option value="">— Elige —</option>{ofertas.map((o) => <option key={o.id} value={o.id}>{o.nombre} · {euros(o.precio)}</option>)}</select></label>
    <label>Forma de pago<select value={forma} disabled={!of} onChange={(e) => elegir(of, e.target.value, inicio)}><option value="">— Elige —</option>{formas.map((x) => <option key={x.k} value={x.k}>{textoForma(x.f, x.n)}</option>)}</select></label>
    <label>Empieza<input type="date" value={inicio} onChange={(e) => elegir(of, forma, e.target.value)} /></label>
  </>);
}

export function EnviarContrato({ eid, venta: ventaIni, ventas, corrige, onCerrar, onHecho }: {
  eid: string; /** Venta ya elegida. */ venta?: VentaContrato | null; /** Para elegir una (al entrar por «Nuevo contrato»). */ ventas?: VentaContrato[];
  /** Contrato que se corrige: se anula al enviar el nuevo. */ corrige?: Contrato; onCerrar: () => void; onHecho: (id: string) => void;
}) {
  const { aviso } = useMarketing();
  const [ps, setPs] = useState<Plantilla[] | null>(null);
  const [aj, setAj] = useState<Ajustes | null>(null);
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [equipo, setEquipo] = useState<{ nombre: string; email: string }[]>([]);
  const [venta, setVenta] = useState<VentaContrato | null>(ventaIni ?? null);
  const [sinVenta, setSinVenta] = useState(!ventaIni && !corrige && !ventas?.length);
  const [base, setBase] = useState<Venta | null>(ventaIni ? deVenta(ventaIni) : null);
  const [producto, setProducto] = useState<string | null>(ventaIni?.producto_id ?? null);
  const [plId, setPlId] = useState<string | null>(corrige?.plantilla_id ?? null);
  const [mano, setMano] = useState<Valores>(corrige?.valores ?? {});
  const [cli, setCli] = useState<Quien>(corrige ? { nombre: corrige.cliente_nombre, email: corrige.cliente_email, telefono: corrige.cliente_telefono ?? "" } : ventaIni ? { nombre: ventaIni.nombre ?? "", email: ventaIni.email ?? "", telefono: ventaIni.telefono ?? "" } : { ...vacio, telefono: "" });
  const [closer, setCloser] = useState<Quien>(corrige ? { nombre: corrige.closer_nombre ?? "", email: corrige.closer_email ?? "" } : { nombre: ventaIni?.closer ?? "", email: ventaIni?.closer_email ?? "" });
  const [coach, setCoach] = useState<Quien>(corrige ? { nombre: corrige.coach_nombre ?? "", email: corrige.coach_email ?? "" } : { nombre: ventaIni?.coach ?? "", email: ventaIni?.coach_email ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [yendo, setYendo] = useState(false);

  useEffect(() => {
    Promise.all([leerPlantillas(eid), leerAjustes(eid), leerCatalogo(eid)]).then(([p, a, c]) => { setPs(p); setAj(a); setCat(c); }, (e) => setError((e as Error).message));
    // Emails del equipo y los usados en otros contratos, para no volver a escribirlos.
    const sb = supabase();
    void Promise.all([sb.from("mkt_equipo").select("nombre,email").eq("empresa_id", eid).eq("activo", true), sb.from("mkt_contratos").select("closer_nombre,closer_email,coach_nombre,coach_email").eq("empresa_id", eid).order("enviado_at", { ascending: false }).limit(200)]).then(([a, b]) => {
      const m = new Map<string, { nombre: string; email: string }>(), pon = (nombre: string | null, email: string | null) => { if (nombre && email && !m.has(nombre.trim().toLowerCase())) m.set(nombre.trim().toLowerCase(), { nombre, email }); };
      for (const x of a.data ?? []) pon(x.nombre, x.email);
      for (const x of b.data ?? []) { pon(x.closer_nombre, x.closer_email); pon(x.coach_nombre, x.coach_email); }
      const xs = [...m.values()]; setEquipo(xs);
      // El coach de la venta sin email apuntado: si ya se le ha escrito antes, se pone solo.
      const completa = (q: Quien) => (q.nombre && !q.email ? { ...q, email: m.get(q.nombre.trim().toLowerCase())?.email ?? "" } : q);
      setCloser(completa); setCoach(completa);
    });
  }, [eid]);

  const emailDe = (nombre: string) => equipo.find((x) => x.nombre.trim().toLowerCase() === nombre.trim().toLowerCase())?.email ?? "";
  const elegirVenta = (id: string) => {
    const v = ventas?.find((x) => x.compra_id === id) ?? null;
    setVenta(v); setBase(v && deVenta(v)); setProducto(v?.producto_id ?? null); setMano({}); setPlId(null);
    setCli({ nombre: v?.nombre ?? "", email: v?.email ?? "", telefono: v?.telefono ?? "" });
    setCloser({ nombre: v?.closer ?? "", email: v?.closer_email || emailDe(v?.closer ?? "") }); setCoach({ nombre: v?.coach ?? "", email: v?.coach_email || emailDe(v?.coach ?? "") });
  };
  const pl = ps?.find((p) => p.id === plId) ?? (ps && plantillaPara(ps, producto));
  const valores = useMemo<Valores>(() => ({ ...(base ? valoresDe(base) : {}), ...mano, nombre: cli.nombre, email: cli.email, telefono: cli.telefono ?? "", closer: closer.nombre, coach: coach.nombre }), [base, mano, cli, closer.nombre, coach.nombre]);
  const APARTE = ["nombre", "email", "telefono", "closer", "coach", "fecha", "numero"];
  const campos = pl ? usadas(pl.texto).filter((k) => !APARTE.includes(k)).sort((a, b) => VARIABLES.findIndex((v) => v.k === a) - VARIABLES.findIndex((v) => v.k === b)) : [];
  const sin = pl ? faltan(pl.texto, valores) : [];
  const listo = sinVenta || venta || corrige;

  const enviar = async () => {
    setError(null);
    if (!pl) return setError("Elige la plantilla.");
    if (!cli.nombre.trim()) return setError("Pon el nombre del cliente.");
    if (!emailValido(cli.email.trim())) return setError("Pon el email del cliente: ahí le llega el enlace para firmar.");
    if (sin.length) return setError(`Falta rellenar: ${sin.map(nombreVar).join(", ")}.`);
    setYendo(true);
    try {
      const r = await enviarContrato({ empresa: eid, plantilla: pl.id, compra: corrige ? corrige.compra_id : venta?.compra_id ?? null, persona: corrige ? corrige.persona_id : venta?.persona_id ?? null,
        programa: valores.programa || base?.programa || corrige?.programa || pl.nombre, valores, cliente: { ...cli, email: cli.email.trim() }, closer: { ...closer, email: closer.email.trim() }, coach: { ...coach, email: coach.email.trim() }, sustituye: corrige?.id ?? null });
      aviso(resumenEmails(r, `Contrato enviado a ${cli.nombre}`)); onHecho(r.id);
    } catch (e) { setError((e as Error).message); setYendo(false); }
  };
  const quien = (t: string, q: Quien, set: (q: Quien) => void) => (<>
    <label>{t}<input list="ct-equipo" value={q.nombre} onChange={(e) => set({ nombre: e.target.value, email: emailDe(e.target.value) || q.email })} /></label>
    <label>Email del {t.toLowerCase()}<input type="email" value={q.email} onChange={(e) => set({ ...q, email: e.target.value })} placeholder="Para avisarle" /></label></>);
  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !yendo) onCerrar(); }}>
      <div className="cl-modal-c ct-enviar" role="dialog" aria-label="Enviar contrato">
        <div className="cl-modal-cab"><div><h2>{corrige ? "Corregir y volver a enviar" : "Enviar contrato"}</h2>{corrige && <small>El contrato {corrige.numero} se anula y su enlace deja de valer.</small>}</div><button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
        {!ps || !cat || !aj ? <p className="pr-nota">{error ?? "Cargando…"}</p> : !ps.length ? <div className="empty">Primero hace falta una plantilla. <Link href="/productos/contratos/plantillas">Crear plantilla</Link></div> : <div className="ct-dos">
          <div className="ct-form">
            <div className="cl-campos">
              {!!ventas?.length && <label className="cl-ancho">¿De qué venta?<select value={sinVenta ? "sin" : venta?.compra_id ?? ""} onChange={(e) => { const s = e.target.value === "sin"; setSinVenta(s); elegirVenta(s ? "" : e.target.value); }}>
                <option value="">— Elige —</option>{ventas.map((v) => <option key={v.compra_id} value={v.compra_id}>{v.nombre || v.email || "Sin nombre"} · {v.programa}</option>)}<option value="sin">Otra persona, sin venta en la app</option></select></label>}
              {sinVenta && <DelCatalogo cat={cat} onCambio={(v, p) => { setBase(v); setProducto(p); setMano({}); }} />}
              {listo && <>
                {ps.length > 1 && <label className="cl-ancho">Plantilla<select value={pl?.id ?? ""} onChange={(e) => setPlId(e.target.value)}>{!pl && <option value="">— Elige —</option>}{ps.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>}
                <h3 className="cl-ancho">Cliente</h3>
                <label>Nombre *<input value={cli.nombre} onChange={(e) => setCli({ ...cli, nombre: e.target.value })} /></label>
                <label>Email *<input type="email" value={cli.email} onChange={(e) => setCli({ ...cli, email: e.target.value })} /></label>
                {!!campos.length && <h3 className="cl-ancho">Datos del contrato</h3>}
                {campos.map((k) => { const d = VARIABLES.find((v) => v.k === k), cl = d?.cliente, largo = ["forma_pago", "calendario_pagos", "domicilio", "comentarios", "programa"].includes(k), p = { value: valores[k] ?? "", placeholder: d?.vacia ? "Los escribe el cliente al firmar, si quiere" : cl ? "Lo escribe el cliente al firmar" : "Falta", onChange: (e: { target: { value: string } }) => setMano({ ...mano, [k]: e.target.value }) };
                  return <label key={k} className={(largo ? "cl-ancho" : "") + (sin.includes(k) ? " ct-falta" : "")}>{nombreVar(k)}{k === "calendario_pagos" ? <textarea rows={2} {...p} /> : <input {...p} />}</label>; })}
                {mano.precio !== undefined && mano.precio !== (corrige?.valores.precio ?? undefined) && campos.some((k) => ["forma_pago", "calendario_pagos", "primer_pago"].includes(k)) && <p className="cl-ancho cl-aviso">Has cambiado el precio: revisa también los pagos, que no cambian solos.</p>}
                <h3 className="cl-ancho">Equipo</h3>
                {quien("Closer", closer, setCloser)}{quien("Coach", coach, setCoach)}
                <datalist id="ct-equipo">{equipo.map((x) => <option key={x.nombre} value={x.nombre}>{x.email}</option>)}</datalist>
                <p className="cl-ancho pr-nota">{aj.recordatorios.length && aj.avisos.recordatorio.length ? `Si no firma, hay recordatorio a los ${aj.recordatorios.join(", ")} días. ` : "Sin recordatorios. "}El enlace caduca a los {aj.caduca_dias} días.</p>
              </>}
            </div>
          </div>
          <div className="ct-previa">{pl && listo ? <Documento texto={pl.texto} valores={valores} empresa={aj} cliente={{ nombre: cli.nombre }} /> : <p className="pr-nota">Aquí se ve cómo queda el contrato.</p>}</div>
        </div>}
        {error && !!ps && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie"><button type="button" className="btn ghost" onClick={onCerrar} disabled={yendo}>Cancelar</button>
          <button type="button" className="btn primary" onClick={() => void enviar()} disabled={yendo || !pl || !listo}>{yendo ? "Enviando…" : "Enviar para firmar"}</button></div>
      </div>
    </div>
  );
}

/** Contrato de un programa, en la ficha de la persona: cómo está o el botón para enviarlo. */
export function ContratoDeCompra({ eid, compraId, activa, contrato, onCambio }: { eid: string; compraId: string; activa: boolean; contrato: { id: string; t: string; color: string; vivo: boolean } | null; onCambio: () => void }) {
  const { aviso } = useMarketing();
  const [venta, setVenta] = useState<VentaContrato | null>(null);
  const [yendo, setYendo] = useState(false);
  const abrir = async () => {
    setYendo(true);
    try { const [v] = await leerVentas(eid, compraId); if (!v) throw new Error("no tienes permiso para esta venta"); setVenta(v); } catch (e) { aviso("No se puede preparar el contrato: " + (e as Error).message); }
    setYendo(false);
  };
  if (!contrato && !activa) return null;
  return (<>
    {contrato && <Link href={`/productos/contratos/${contrato.id}`} className={`pr-chip ct-chip ${contrato.color}`}>📄 Contrato: {contrato.t.toLowerCase()}</Link>}
    {activa && !contrato?.vivo && <button type="button" className="btn mini" disabled={yendo} onClick={() => void abrir()}>📄 Enviar contrato</button>}
    {venta && <EnviarContrato eid={eid} venta={venta} onCerrar={() => setVenta(null)} onHecho={() => { setVenta(null); onCambio(); }} />}
  </>);
}
