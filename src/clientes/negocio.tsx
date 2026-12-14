"use client";
// Negocio: comprobantes, venta de productos y bonos (se usan desde la ficha de la clienta; el apartado Negocio está oculto).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { addD, eur, fd, fdy, nowStamp, num, today } from "./base";
import { placeProgram, runTagAuto } from "./acciones";
import { uid } from "./datos";
import { vOk } from "./dominio";
import type { Kit } from "./kit";
import { Fld, Icono, Sel, Tabla, Who } from "./ui";

export const METODOS = ["Transferencia", "Bizum", "Tarjeta", "Efectivo", "Domiciliación"];
export const vLog = (v: any, txt: string) => [...(v.log || []), { date: nowStamp(), txt }].slice(-40);
export const freqTxt = (p: any) => {
  const n = +p.every || 1, u = p.unit || "month";
  const nn = p.every ? n : ({ trimestral: 3, anual: 12 } as Record<string, number>)[p.period] || 1;
  return "Cada " + (nn > 1 ? nn + " " : "") + (u === "week" ? (nn > 1 ? "semanas" : "semana") : nn > 1 ? "meses" : "mes");
};
export const cpTxt = (c: any) => (c.ctype === "fixed" ? eur(c.off) : c.off + " %");
export const cpValid = (c: any) => (!c.until || c.until >= today()) && (!c.max || (c.used || 0) < c.max);

export function payForm(k: Kit, p0?: any, pre?: string) {
  const opts = k.d.clientOpts();
  if (!opts.length) { k.toast("Primero añade un cliente"); return; }
  const isNew = !p0;
  const c0 = pre || opts[0][0];
  const p = p0 || { id: uid(), clientId: c0, date: today(), amount: k.S.clients[c0]?.fee || "", concept: "Cuota mensual", paid: false, method: "Transferencia" };
  k.form({
    titulo: isNew ? "Nuevo comprobante" : "Editar comprobante",
    cuerpo: <div className="f2">
      <Sel n="clientId" l="Cliente" v={p.clientId} opts={opts} />
      <Fld n="concept" l="Concepto" v={p.concept} req />
      <Fld n="amount" l="Importe (€)" v={p.amount} t="number" req x={{ min: 0, step: 0.01 }} />
      <Fld n="discount" l="Descuento (€)" v={p.discount} t="number" x={{ min: 0, step: 0.01 }} />
      <Fld n="date" l="Fecha" v={p.date} t="date" req />
      <Sel n="method" l="Método" v={p.method} opts={METODOS} />
      <Sel n="paid" l="Estado" v={p.paid ? "1" : ""} opts={[["", "Pendiente"], ["1", "Cobrado"]]} />
    </div>,
    guardar: (f) => { k.put("payments", { ...p, ...f, amount: num(f.amount) || 0, discount: num(f.discount), paid: !!f.paid }); k.toast("Comprobante guardado"); },
    borrar: isNew ? null : () => k.del("payments", p.id, "Comprobante"),
  });
}

function CamposVenta({ k }: { k: Kit }) {
  const ps = k.d.arr("products");
  const [pid, setPid] = useState(ps[0].id);
  const p = k.S.products[pid];
  const pr = p?.programId && k.S.programs[p.programId];
  const info = p?.kind === "suscripcion"
    ? `${freqTxt(p)}${p.trial ? " · " + p.trial + " días de prueba" : ""}${p.setup ? " · alta " + eur(p.setup) : ""}${pr ? " · asigna «" + pr.name + "»" : ""}`
    : pr ? "Asigna «" + pr.name + "»" : "";
  return <>
    <Sel n="pid" l="Plan o producto" v={pid} onChange={setPid} opts={ps.map((x) => [x.id, (x.kind === "suscripcion" ? "Suscripción · " : "") + x.name + " · " + eur(x.price)] as [string, string])} />
    <div className="f2">
      <Fld n="date" l="Fecha de inicio" v={today()} t="date" />
      <Sel n="paid" l="Estado del primer pago" v="1" opts={[["1", "Pagado"], ["", "Pendiente"]]} />
      <Sel n="method" l="Método" v="Tarjeta" opts={METODOS} />
      <Sel n="coupon" l="Cupón" v="" opts={[["", "Sin cupón"], ...k.d.arr("coupons").filter(cpValid).map((c) => [c.id, c.code + " · " + cpTxt(c)] as [string, string])]} />
    </div>
    <p className="hint">{info}</p>
  </>;
}

export function sellForm(k: Kit, cid: string) {
  if (!k.d.arr("products").length) { k.toast("Crea antes un producto"); return; }
  k.form({
    titulo: "Asignar plan o producto", ok: "Asignar",
    cuerpo: <CamposVenta k={k} />,
    guardar: (f) => {
      const p = k.S.products[f.pid], c = k.S.clients[cid], cp = k.S.coupons[f.coupon];
      const sub = p.kind === "suscripcion";
      const disc = (base: number) => (cp ? Math.min(base, cp.ctype === "fixed" ? +cp.off : (base * +cp.off) / 100) : 0);
      const start = sub && p.trial ? addD(f.date, +p.trial) : f.date;
      const base = (+p.price || 0) + (sub ? +p.setup || 0 : 0);
      const dd = Math.round(disc(+p.price || 0) * 100) / 100;
      k.put("payments", { id: uid(), clientId: cid, productId: p.id, concept: p.name + (sub && p.setup ? " + alta" : ""), amount: Math.max(0, base - dd), discount: dd || null, coupon: cp?.code || "", date: start, paid: !!f.paid && !(sub && p.trial), method: f.method }, true);
      if (cp) k.put("coupons", { ...cp, used: (cp.used || 0) + 1 }, true);
      if (sub) {
        const u: any = { ...c, subId: p.id, subStart: start, subCoupon: cp && cp.dur !== "once" ? cp.id : "", subCouponLeft: cp && cp.dur === "repeating" ? (+cp.months || 1) - 1 : null };
        if (!c.fee) u.fee = p.price;
        k.put("clients", u, true);
      }
      if (p.sessions) k.put("vouchers", { id: uid(), clientId: cid, productId: p.id, name: p.name, total: p.sessions, used: 0, date: f.date }, true);
      if (p.programId && k.S.programs[p.programId]) placeProgram(k, k.S.programs[p.programId], cid, addD(f.date, 1));
      if (p.tag && !(k.S.clients[cid].tags || []).includes(p.tag)) {
        const cc = k.S.clients[cid];
        k.put("clients", { ...cc, tags: [...(cc.tags || []), p.tag] }, true);
        runTagAuto(k, cc, [p.tag]);
      }
      k.pintar();
      k.toast((sub ? "Suscripción activada" : "Producto asignado") + (p.sessions ? " con bono de " + p.sessions + " sesiones" : "") + (cp ? " · cupón " + cp.code : ""));
    },
  });
}

export function TablaPagos({ k, ps, conCliente = true }: { k: Kit; ps: any[]; conCliente?: boolean }) {
  const { S, d } = k;
  const marcar = (p: any) => { k.put("payments", { ...p, paid: true }); k.toast("Marcado como cobrado", () => k.put("payments", p)); };
  return (
    <Tabla rows={ps} find={(p) => d.cname(p.clientId) + " " + (p.concept || "") + " " + p.amount} ph="Busca por cliente, producto o importe" empty="Sin comprobantes."
      cols={[
        ...(conCliente ? [{ l: "Cliente", v: (p: any) => <Who c={S.clients[p.clientId]} />, s: (p: any) => d.cname(p.clientId) }] : []),
        { l: "Fecha", v: (p) => fd(p.date), s: (p) => p.date },
        { l: "Producto", v: (p) => S.products[p.productId]?.name || p.concept },
        { l: "Tipo", v: (p) => ({ unico: "Pago único", suscripcion: "Suscripción" } as Record<string, string>)[S.products[p.productId]?.kind] || "Manual" },
        { l: "Importe", v: (p) => <b>{eur(p.amount)}</b>, s: (p) => +p.amount },
        { l: "Descuento", v: (p) => (p.discount ? eur(p.discount) : "—") },
        { l: "Método", v: (p) => p.method || "—" },
        { l: "Estado", v: (p) => (p.paid ? <span className="pill ok">Cobrado</span> : <button className="s y" onClick={() => marcar(p)}>Marcar cobrado</button>), s: (p) => (p.paid ? 1 : 0) },
        { l: "", v: (p) => <button className="s g" onClick={() => payForm(k, p)}>Editar</button> },
      ]} />
  );
}

export function TarjetaBono({ k, v }: { k: Kit; v: any }) {
  const left = v.total - v.used;
  return (
    <div className="card f">
      <div className="row" style={{ justifyContent: "space-between" }}><h3>{v.name}</h3><span className={"pill " + (left ? "y" : "")}>{left} de {v.total}</span></div>
      <div className="squares" style={{ gridTemplateColumns: `repeat(${Math.min(10, v.total)},1fr)` }}>{[...Array(Math.min(v.total, 20))].map((_, i) => <i key={i} className={i < v.used ? "" : "on"} />)}</div>
      <div className="row"><span className="muted grow">Comprado el {fd(v.date)}</span>
        <button className="s" disabled={!vOk(v)} onClick={() => { k.put("vouchers", { ...v, used: Math.min(v.total, v.used + 1), log: vLog(v, "Sesión consumida por el entrenador") }); k.toast("Sesión descontada", () => k.put("vouchers", v)); }}>Consumir 1</button></div>
      {(v.until || v.recovery || v.archived) && <span className="muted" style={{ fontSize: 13 }}>{v.recovery ? "Bono de recuperación · " : ""}{v.until ? "Válido hasta " + fdy(v.until) : "Sin caducidad"}{v.archived ? " · en el historial" : ""}</span>}
      {(v.log || []).length > 0 && <details><summary className="muted" style={{ cursor: "pointer", fontSize: 13 }}>Movimientos ({v.log.length})</summary>
        <ul style={{ margin: "6px 0 0", paddingInlineStart: 18, fontSize: 13 }}>{v.log.slice().reverse().map((l: any, i: number) => <li key={i}>{l.date} · {l.txt}</li>)}</ul></details>}
      <div className="row">
        <button className="s g" onClick={() => { k.put("vouchers", { ...v, archived: !v.archived, log: vLog(v, v.archived ? "Recuperado del historial" : "Enviado al historial") }); k.toast(v.archived ? "Bono recuperado" : "El bono se ha mandado al historial correctamente"); }}>{v.archived ? "Recuperar del historial" : "Mandar al historial"}</button>
        <button className="s g" onClick={() => k.del("vouchers", v.id, "Bono")}><Icono k="trash" />Eliminar</button>
      </div>
    </div>
  );
}
