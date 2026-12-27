"use client";
// Enviar un contrato: los datos salen de la venta (o del producto y la forma de pago elegidos), se pueden corregir, y a la derecha se ve cómo queda.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { hoyLocal } from "../Contexto";
import { leerCatalogo } from "../datos";
import { euros, importes, opcionesCuotas, textoForma, vigente, type Catalogo } from "../logica";
import { emailValido, faltan, nombreVar, sumar, usadas, valoresDe, VARIABLES, type Ajustes, type Pago, type Valores, type Venta } from "./contrato";
import { enviarContrato, leerAjustes, leerEquipo, leerPlantillas, leerVentas, resumenEmails, type Contrato, type Plantilla, type VentaContrato, type Via } from "./datos";
import { Documento } from "./Documento";
import { contratosDe } from "./elegir";
import { EnlaceListo } from "./EnlaceListo";
import { leerEquipo as leerGente } from "@/ventas/datos";
import type { Persona } from "@/ventas/logica";
import "@/closer/closer.css";
import "./contratos.css";

type Quien = { nombre: string; email: string; telefono?: string };
const vacio: Quien = { nombre: "", email: "" };
/** A quién se le manda desde su ficha, sin una venta. */
export type Destino = Quien & { persona?: string; /** Es alguien del equipo. */ equipo?: string };
const deVenta = (v: VentaContrato): Venta => ({ ...v, closer: v.closer, coach: v.coach });

/** Producto y forma de pago, sin venta: de aquí salen el precio, la duración y los pagos. Empieza el día que firme. */
export function DelCatalogo({ cat, onCambio }: { cat: Catalogo; /** faltaForma: tiene formas de pago y no se ha elegido ninguna. */ onCambio: (v: Venta | null, producto: string | null, faltaForma: boolean) => void }) {
  const [of, setOf] = useState(""), [forma, setForma] = useState("");
  const hoy = hoyLocal(), ofertas = cat.ofertas.filter((o) => vigente(o, hoy) && cat.productos.find((p) => p.id === o.producto_id)?.tipo !== "reserva");
  const formas = cat.formas.filter((f) => f.oferta_id === of && f.activa && !f.reserva).flatMap((f) => { const ns = opcionesCuotas(f); return ns.length ? ns.map((n) => ({ k: `${f.id}|${n}`, f, n: n as number | null })) : [{ k: f.id, f, n: null as number | null }]; });
  const elegir = (o1: string, f1: string) => {
    setOf(o1); setForma(f1);
    const o = ofertas.find((x) => x.id === o1), p = cat.productos.find((x) => x.id === o?.producto_id);
    if (!o) return onCambio(null, null, false);
    const [fid, n] = f1.split("|"), f = cat.formas.find((x) => x.id === fid) ?? null, nn = n ? Number(n) : null, i = importes(o.precio, f, nn);
    const pagos: Pago[] = f?.tipo === "plan" ? f.pagos.map((x) => ({ importe: x.importe, fecha: sumar(hoy, x.meses ?? 0, x.dias ?? 0) }))
      : nn && i.contratado != null && i.hoy != null ? Array.from({ length: nn }, (_, k) => ({ importe: k ? Math.round(((i.contratado! - i.hoy!) / (nn - 1)) * 100) / 100 : i.hoy!, fecha: sumar(hoy, k) }))
      : f && i.contratado != null ? [{ importe: i.contratado, fecha: hoy }] : [];
    onCambio({ programa: o.nombre, meses: p?.meses ?? null, unidad: p?.unidad, contratado: i.contratado, forma: f ? textoForma(f, nn) : null, pagos }, p?.id ?? null, !f && cat.formas.some((x) => x.oferta_id === o1 && x.activa && !x.reserva));
  };
  return (<>
    <label className="cl-ancho">Producto<select value={of} onChange={(e) => elegir(e.target.value, "")}><option value="">— Elige —</option>{ofertas.map((o) => <option key={o.id} value={o.id}>{o.nombre} · {euros(o.precio)}</option>)}</select></label>
    <label>Forma de pago<select value={forma} disabled={!of} onChange={(e) => elegir(of, e.target.value)}><option value="">— Elige —</option>{formas.map((x) => <option key={x.k} value={x.k}>{textoForma(x.f, x.n)}</option>)}</select></label>
  </>);
}

export function EnviarContrato({ eid, venta: ventaIni, ventas, para, plantilla, corrige, onCerrar, onHecho }: {
  eid: string; /** Venta ya elegida. */ venta?: VentaContrato | null; /** Para elegir una (al entrar por «Nuevo contrato»). */ ventas?: VentaContrato[]; para?: Destino; /** Plantilla ya elegida. */ plantilla?: string;
  /** Contrato que se corrige: se anula al enviar el nuevo. */ corrige?: Contrato; onCerrar: () => void; onHecho: (id: string) => void;
}) {
  const { aviso, admin } = useMarketing();
  const [ps0, setPs] = useState<Plantilla[] | null>(null);
  const [aj, setAj] = useState<Ajustes | null>(null);
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [equipo, setEquipo] = useState<{ nombre: string; email: string }[]>([]);
  const [venta, setVenta] = useState<VentaContrato | null>(ventaIni ?? null);
  const [sinVenta, setSinVenta] = useState(!ventaIni && !corrige && !para && !ventas?.length);
  const [equipoId, setEquipoId] = useState<string | null>(corrige ? corrige.equipo_id ?? null : para?.equipo ?? null);
  const [gente, setGente] = useState<Persona[]>([]);
  const [base, setBase] = useState<Venta | null>(ventaIni ? deVenta(ventaIni) : null);
  const [producto, setProducto] = useState<string | null>(ventaIni?.producto_id ?? null);
  const [plId, setPlId] = useState<string | null>(corrige?.plantilla_id ?? plantilla ?? null);
  const [mano, setMano] = useState<Valores>(corrige?.valores ?? {});
  const [cli, setCli] = useState<Quien>(corrige ? { nombre: corrige.cliente_nombre, email: corrige.cliente_email, telefono: corrige.cliente_telefono ?? "" } : ventaIni ? { nombre: ventaIni.nombre ?? "", email: ventaIni.email ?? "", telefono: ventaIni.telefono ?? "" } : para ? { nombre: para.nombre, email: para.email, telefono: para.telefono ?? "" } : { ...vacio, telefono: "" });
  const [closer, setCloser] = useState<Quien>(corrige ? { nombre: corrige.closer_nombre ?? "", email: corrige.closer_email ?? "" } : { nombre: ventaIni?.closer ?? "", email: ventaIni?.closer_email ?? "" });
  const [coach, setCoach] = useState<Quien>(corrige ? { nombre: corrige.coach_nombre ?? "", email: corrige.coach_email ?? "" } : { nombre: ventaIni?.coach ?? "", email: ventaIni?.coach_email ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [yendo, setYendo] = useState<Via | null>(null);
  const [verDatos, setVerDatos] = useState(!!corrige || !!para?.equipo);
  const [listo2, setListo2] = useState<{ id: string; enlace: string } | null>(null);

  useEffect(() => {
    Promise.all([leerPlantillas(eid), leerAjustes(eid), leerCatalogo(eid)]).then(([p, a, c]) => { setPs(p); setAj(a); setCat(c); }, (e) => setError((e as Error).message));
    void leerEquipo(eid).then((xs) => {
      setEquipo(xs);
      // El coach de la venta sin email apuntado: si ya se le ha escrito antes, se pone solo.
      const completa = (q: Quien) => (q.nombre && !q.email ? { ...q, email: xs.find((x) => x.nombre.trim().toLowerCase() === q.nombre.trim().toLowerCase())?.email ?? "" } : q);
      setCloser(completa); setCoach(completa);
    });
  }, [eid]);

  const soloEquipo = !!plantilla && ps0?.find((p) => p.id === plantilla)?.para === "equipo";
  // Los contratos del equipo solo los envían los administradores.
  const eligeEquipo = admin && !!ventas && (!plantilla || soloEquipo);
  useEffect(() => { if (eligeEquipo) leerGente(eid).then((xs) => setGente(xs.filter((x) => x.activo)), () => {}); }, [eid, eligeEquipo]);
  const deEquipo = !!equipoId;
  const ps = useMemo(() => ps0?.filter((p) => (p.para === "equipo") === deEquipo) ?? null, [ps0, deEquipo]);

  const emailDe = (nombre: string) => equipo.find((x) => x.nombre.trim().toLowerCase() === nombre.trim().toLowerCase())?.email ?? "";
  const elegirVenta = (id: string) => {
    const v = ventas?.find((x) => x.compra_id === id) ?? null;
    setVenta(v); setBase(v && deVenta(v)); setProducto(v?.producto_id ?? null); setMano({}); setPlId(plantilla ?? null);
    setCli({ nombre: v?.nombre ?? "", email: v?.email ?? "", telefono: v?.telefono ?? "" });
    setCloser({ nombre: v?.closer ?? "", email: v?.closer_email || emailDe(v?.closer ?? "") }); setCoach({ nombre: v?.coach ?? "", email: v?.coach_email || emailDe(v?.coach ?? "") });
  };
  const elegirGente = (id: string) => {
    const g = gente.find((x) => x.id === id);
    elegirVenta(""); setSinVenta(false); setEquipoId(id); setVerDatos(true); setCli({ nombre: g?.nombre ?? "", email: g?.email ?? "", telefono: g?.telefono ?? "" });
  };
  const elegirQuien = (x: string) => { if (x.startsWith("eq:")) return elegirGente(x.slice(3)); setEquipoId(null); setVerDatos(false); setSinVenta(x === "sin"); elegirVenta(x === "sin" ? "" : x); };
  const delCatalogo = !corrige && !deEquipo && (para || (sinVenta && !soloEquipo));
  // Entrando por una plantilla ya está elegida. Si no, los contratos del producto; y si no tiene ninguno, se elige entre todos.
  const fija = ps?.find((p) => p.id === plantilla), actual = corrige && ps?.find((p) => p.id === corrige.plantilla_id);
  const suyos = fija ? [fija] : actual && !deEquipo ? (ps ?? []).filter((p) => p.id === actual.id || p.productos.some((x) => actual.productos.includes(x))) : contratosDe(ps ?? [], producto);
  const faltaProducto = !!delCatalogo && !producto && !fija, sinVincular = !deEquipo && !!producto && !suyos.length;
  const ops = deEquipo && !fija ? ps ?? [] : faltaProducto ? [] : suyos.length ? suyos : ps ?? [];
  const pl = ops.find((p) => p.id === plId) ?? (ops.length === 1 && !sinVincular ? ops[0] : null);
  // Con la duración cambiada a mano no se sabe calcular cuándo acaba.
  const duraOtra = mano.duracion !== undefined && mano.duracion !== corrige?.valores.duracion;
  const valores = useMemo<Valores>(() => ({ ...(base ? valoresDe(base) : {}), ...mano, ...(duraOtra ? { plazo: "" } : {}), nombre: cli.nombre, email: cli.email, telefono: cli.telefono ?? "", closer: closer.nombre, coach: coach.nombre }), [base, mano, duraOtra, cli, closer.nombre, coach.nombre]);
  const APARTE = ["nombre", "email", "telefono", "closer", "coach", "fecha", "numero"];
  const campos = pl ? usadas(pl.texto).filter((k) => !APARTE.includes(k)).sort((a, b) => VARIABLES.findIndex((v) => v.k === a) - VARIABLES.findIndex((v) => v.k === b)) : [];
  const sin = pl ? faltan(pl.texto, valores) : [];
  const listo = (sinVenta && !soloEquipo) || venta || corrige || equipoId || para;

  const enviar = async (via: Via) => {
    setError(null);
    if (!pl) return setError(faltaProducto ? "Elige el producto." : "Elige qué contrato le mandas.");
    if (!cli.nombre.trim()) return setError("Pon el nombre de quien firma.");
    if (via === "email" ? !emailValido(cli.email.trim()) : cli.email.trim() && !emailValido(cli.email.trim())) return setError(via === "email" ? "Pon su email, o usa «Copiar enlace»." : "Ese email no es válido. Corrígelo o déjalo vacío.");
    if (sin.length) setVerDatos(true);
    if (sin.length) return setError(`Falta rellenar: ${sin.map(nombreVar).join(", ")}.`);
    setYendo(via);
    try {
      const r = await enviarContrato({ via, empresa: eid, plantilla: pl.id, compra: corrige ? corrige.compra_id : venta?.compra_id ?? null, persona: corrige ? corrige.persona_id : venta?.persona_id ?? para?.persona ?? null, equipo: equipoId,
        programa: valores.programa || base?.programa || corrige?.programa || pl.nombre, valores, cliente: { ...cli, email: cli.email.trim() }, closer: { ...closer, email: closer.email.trim() }, coach: { ...coach, email: coach.email.trim() }, sustituye: corrige?.id ?? null });
      if (via === "enlace") { setListo2(r); void navigator.clipboard.writeText(r.enlace).catch(() => {}); } else { aviso(resumenEmails(r, `Contrato enviado a ${cli.nombre}`)); onHecho(r.id); }
    } catch (e) { setError((e as Error).message); }
    setYendo(null);
  };
  const quien = (t: string, q: Quien, set: (q: Quien) => void) => (<>
    <label>{t}<input list="ct-equipo" value={q.nombre} onChange={(e) => set({ nombre: e.target.value, email: emailDe(e.target.value) || q.email })} /></label>
    <label>Email del {t.toLowerCase()}<input type="email" value={q.email} onChange={(e) => set({ ...q, email: e.target.value })} placeholder="Para avisarle" /></label></>);
  if (listo2) return (
    <div className="cl-modal" role="presentation"><div className="cl-modal-c" role="dialog" aria-label="Enlace del contrato">
      <div className="cl-modal-cab"><h2>Enlace para firmar</h2></div>
      <EnlaceListo enlace={listo2.enlace} nombre={cli.nombre} programa={valores.programa || base?.programa || corrige?.programa || ""} telefono={cli.telefono} />
      <div className="cl-modal-pie"><button type="button" className="btn primary" onClick={() => onHecho(listo2.id)}>Listo</button></div>
    </div></div>
  );
  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !yendo) onCerrar(); }}>
      <div className="cl-modal-c ct-enviar" role="dialog" aria-label="Enviar contrato">
        <div className="cl-modal-cab"><div><h2>{corrige ? "Corregir y volver a enviar" : "Enviar contrato"}</h2>{corrige && <small>El contrato {corrige.numero} se anula y su enlace deja de valer.</small>}{!corrige && pl && ops.length === 1 && <small>{pl.nombre}</small>}</div><button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
        {!ps || !cat || !aj ? <p className="pr-nota">{error ?? "Cargando…"}</p> : !ps.length && !soloEquipo && (!deEquipo || para || corrige) ? <div className="empty">{deEquipo ? "Primero hace falta una plantilla para el equipo. En la plantilla se marca «Para alguien del equipo»." : "Primero hace falta una plantilla."} <Link href="/productos/contratos/plantillas">Ir a Plantillas</Link></div> : <div className="ct-dos">
          <div className="ct-form">
            <div className="cl-campos">
              {soloEquipo && !admin && <p className="cl-ancho cl-aviso">Los contratos del equipo los envía un administrador.</p>}
              {(soloEquipo ? !!gente.length : !!ventas?.length || !!gente.length) && <label className="cl-ancho">¿A quién?<select value={equipoId ? `eq:${equipoId}` : sinVenta && !soloEquipo ? "sin" : venta?.compra_id ?? ""} onChange={(e) => elegirQuien(e.target.value)}>
                <option value="">— Elige —</option>{!soloEquipo && <>{!!ventas?.length && <optgroup label="Ventas sin contrato">{ventas.map((v) => <option key={v.compra_id} value={v.compra_id}>{v.nombre || v.email || "Sin nombre"} · {v.programa}</option>)}</optgroup>}<option value="sin">Otro cliente, sin venta en la app</option></>}
                {!!gente.length && <optgroup label="Equipo">{gente.map((g) => <option key={g.id} value={`eq:${g.id}`}>{g.nombre}</option>)}</optgroup>}</select></label>}
              {delCatalogo && <DelCatalogo cat={cat} onCambio={(v, p) => { setBase(v); setProducto(p); setMano({}); if (p !== producto) setPlId(plantilla ?? null); }} />}
              {deEquipo && !ps.length && <p className="cl-ancho cl-aviso">Primero hace falta una plantilla para el equipo. <Link href="/productos/contratos/plantillas">Ir a Plantillas</Link></p>}
              {listo && !!ps.length && <>
                {sinVincular && <p className="cl-ancho pr-nota">Este producto no tiene contrato vinculado. Elige cuál mandar.</p>}
                {(ops.length > 1 || sinVincular) && <div className="cl-ancho"><span className="cl-lbl">¿Qué contrato? *</span><div className="cl-pagos" role="radiogroup" aria-label="Qué contrato">{ops.map((p) => <button key={p.id} type="button" role="radio" aria-checked={pl?.id === p.id} onClick={() => setPlId(p.id)}>{p.nombre}</button>)}</div></div>}
                <label>{deEquipo ? "Nombre *" : "Nombre del cliente *"}<input value={cli.nombre} onChange={(e) => setCli({ ...cli, nombre: e.target.value })} /></label>
                <label>{deEquipo ? "Email" : "Email del cliente"}<input type="email" value={cli.email} onChange={(e) => setCli({ ...cli, email: e.target.value })} /></label>
                {!!sin.length && <p className="cl-ancho cl-aviso">Falta por rellenar: {sin.map(nombreVar).join(", ")}.</p>}
                <button type="button" className="fc-link cl-ancho ct-mas" aria-expanded={verDatos} onClick={() => setVerDatos(!verDatos)}>{verDatos ? "▾" : "▸"} {deEquipo ? "Datos del contrato" : "Precio, pagos, duración y equipo (salen de la venta)"}</button>
                {verDatos && <>
                {campos.map((k) => { const d = VARIABLES.find((v) => v.k === k), cl = d?.cliente, largo = ["forma_pago", "calendario_pagos", "domicilio", "comentarios", "programa"].includes(k), p = { value: valores[k] ?? "", placeholder: d?.vacia ? deEquipo ? "Los escribe al firmar, si quiere" : "Los escribe el cliente al firmar, si quiere" : cl ? deEquipo ? "Lo escribe al firmar" : "Lo escribe el cliente al firmar" : d?.firma && !sin.includes(k) ? "Sale solo, con la fecha de la firma" : "Falta", onChange: (e: { target: { value: string } }) => setMano({ ...mano, [k]: e.target.value }) };
                  return <label key={k} className={(largo ? "cl-ancho" : "") + (sin.includes(k) ? " ct-falta" : "")}>{nombreVar(k)}{k === "calendario_pagos" ? <textarea rows={2} {...p} /> : <input {...p} />}</label>; })}
                {mano.precio !== undefined && mano.precio !== (corrige?.valores.precio ?? undefined) && campos.some((k) => ["forma_pago", "calendario_pagos", "primer_pago"].includes(k)) && <p className="cl-ancho cl-aviso">Has cambiado el precio: revisa también los pagos, que no cambian solos.</p>}
                {!deEquipo && <><h3 className="cl-ancho">Equipo</h3>{quien("Closer", closer, setCloser)}{quien("Coach", coach, setCoach)}</>}
                <datalist id="ct-equipo">{equipo.map((x) => <option key={x.nombre} value={x.nombre}>{x.email}</option>)}</datalist>
                </>}
                {!aj.firma && <p className="cl-ancho cl-aviso">Aún no está puesta la firma de la empresa: el contrato saldrá sin ella. Se pone en «Avisos y firma».</p>}
                <p className="cl-ancho pr-nota">{aj.recordatorios.length && aj.avisos.recordatorio.length ? `Si no firma, hay recordatorio a los ${aj.recordatorios.join(", ")} días. ` : "Sin recordatorios. "}El enlace caduca a los {aj.caduca_dias} días.</p>
              </>}
            </div>
          </div>
          <div className="ct-previa">{pl && listo ? <Documento texto={pl.texto} valores={valores} empresa={aj} cliente={{ nombre: cli.nombre }} para={deEquipo ? "equipo" : "cliente"} /> : <p className="pr-nota">Aquí se ve cómo queda el contrato.</p>}</div>
        </div>}
        {error && !!ps && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie"><button type="button" className="btn ghost" onClick={onCerrar} disabled={!!yendo}>Cancelar</button>
          <button type="button" className="btn" onClick={() => void enviar("enlace")} disabled={!!yendo || !listo || !ps?.length}>{yendo === "enlace" ? "Preparando…" : "Copiar enlace"}</button>
          <button type="button" className="btn primary" onClick={() => void enviar("email")} disabled={!!yendo || !listo || !ps?.length}>{yendo === "email" ? "Enviando…" : "Enviar por email"}</button></div>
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
    try { const [v] = await leerVentas(eid, { compra: compraId }); if (!v) throw new Error("no tienes permiso para esta venta"); setVenta(v); } catch (e) { aviso("No se puede preparar el contrato: " + (e as Error).message); }
    setYendo(false);
  };
  if (!contrato && !activa) return null;
  return (<>
    {contrato && <Link href={`/productos/contratos/${contrato.id}`} className={`pr-chip ct-chip ${contrato.color}`}>📄 Contrato: {contrato.t.toLowerCase()}</Link>}
    {activa && !contrato?.vivo && <button type="button" className="btn mini" disabled={yendo} onClick={() => void abrir()}>📄 Enviar contrato</button>}
    {venta && <EnviarContrato eid={eid} venta={venta} onCerrar={() => setVenta(null)} onHecho={() => { setVenta(null); onCambio(); }} />}
  </>);
}
