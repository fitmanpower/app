"use client";
// Conexiones › WhatsApp: varios números, cada uno conectado por la API oficial de Meta o vinculado por QR (Whapi.Cloud).
// Cada número es una credencial «wa_xxxxxxxx»; lo visible (nombre, número, modo, de quién…) queda en mkt_conexiones.cfg.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fallo } from "../../datos/sesion";
import { leerEquipo } from "@/ventas/datos";
import type { Persona } from "@/ventas/logica";

type Numero = {
  id: string; estado: string; detalle: string;
  cfg: { nombre?: string; numero?: string; modo?: "api" | "qr"; equipo_id?: string | null; principal?: boolean; phone_number_id?: string; plantilla?: string; idioma?: string; conectado?: boolean };
};
const nuevoId = () => "wa_" + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "x");

async function llamar(accion: string, h: string, empresa: string) {
  const { data, error } = await supabase().functions.invoke(`mkt-conexiones?accion=${accion}&h=${h}`, { body: { empresa } });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
    throw new Error(msg);
  }
  return data as { ok?: boolean; detalle?: string; qr?: string | boolean; ya?: boolean };
}

export function WhatsappNumeros({ empresa, admin, onCambio }: { empresa: string; admin: boolean; onCambio: () => void }) {
  const [lista, setLista] = useState<Numero[] | null>(null);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [editando, setEditando] = useState<Numero | null>(null);

  const leer = useCallback(() => supabase().from("mkt_conexiones").select("herramienta,estado,detalle,cfg").eq("empresa_id", empresa).like("herramienta", "wa\\_%")
    .then(({ data }) => ((data ?? []) as { herramienta: string; estado: string; detalle: string; cfg: Numero["cfg"] }[])
      .filter((x) => x.estado !== "pendiente").map((x) => ({ id: x.herramienta, estado: x.estado, detalle: x.detalle, cfg: x.cfg ?? {} }))), [empresa]);
  const cargar = useCallback(() => { leer().then((l) => { setLista(l); onCambio(); }); }, [leer, onCambio]);
  useEffect(() => {
    leer().then(setLista);
    leerEquipo(empresa).then(setEquipo, () => {});
  }, [leer, empresa]);

  if (!lista) return <p className="meta">Cargando números…</p>;
  if (editando) return <EditarNumero n={editando} empresa={empresa} equipo={equipo} onVolver={() => { setEditando(null); cargar(); }} />;
  const quien = (n: Numero) => (n.cfg.equipo_id ? equipo.find((p) => p.id === n.cfg.equipo_id)?.nombre ?? "Persona del equipo" : "Empresa");
  return (
    <div className="wa">
      <p className="meta" style={{ margin: 0 }}>Los avisos de los calendarios salen desde estos números. Elige «Número del closer» en un aviso y saldrá desde el número de cada closer.</p>
      {!lista.length && <p className="meta">Todavía no hay ningún número.</p>}
      {lista.map((n) => (
        <button key={n.id} type="button" className="wa-num" onClick={() => admin && setEditando(n)}>
          <span className={"wa-punto " + (n.estado === "ok" ? "ok" : "mal")} />
          <span className="wa-txt"><b>{n.cfg.nombre || n.cfg.numero || "Número"}</b>
            <small>{n.cfg.numero} · {quien(n)}{n.cfg.principal ? " · principal" : ""} · {n.cfg.modo === "api" ? "API oficial" : "QR"}</small>
            <small>{n.detalle}</small></span>
        </button>
      ))}
      {admin && <button type="button" className="btn primary" onClick={() => setEditando({ id: nuevoId(), estado: "nuevo", detalle: "", cfg: { modo: "qr", principal: !lista.length, idioma: "es" } })}>+ Añadir número</button>}
    </div>
  );
}

function EditarNumero({ n, empresa, equipo, onVolver }: { n: Numero; empresa: string; equipo: Persona[]; onVolver: () => void }) {
  const [c, setC] = useState(n.cfg);
  const [token, setToken] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const nuevo = n.estado === "nuevo";
  const api = c.modo === "api";

  // Mientras se ve el QR: comprobar cada 4 s si ya se escaneó.
  useEffect(() => {
    if (!qr) return;
    const t = setInterval(async () => {
      try { const r = await llamar("probar", n.id, empresa); if (r.ok) { setQr(null); setMsg({ ok: true, t: r.detalle ?? "Vinculado" }); } } catch { /* sigue */ }
    }, 4000);
    return () => clearInterval(t);
  }, [qr, n.id, empresa]);

  const guardar = async () => {
    setOcupado(true); setMsg(null); setQr(null);
    try {
      const datos = { nombre: c.nombre?.trim() ?? "", numero: c.numero?.trim() ?? "", modo: c.modo ?? "qr", equipo_id: c.equipo_id || "", principal: c.principal ? "1" : "",
        phone_number_id: c.phone_number_id?.trim() ?? "", plantilla: c.plantilla?.trim() ?? "", idioma: c.idioma?.trim() || "es" };
      if (!token.trim() && nuevo) throw new Error("Pega el token");
      if (token.trim()) {
        const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: empresa, herr: n.id, secreto: token.trim(), datos });
        fallo(error);
      } else {
        // Sin token nuevo: se guardan los datos conservando el token (lo hace el servidor).
        const { error } = await supabase().rpc("mkt_guardar_datos_credencial", { eid: empresa, herr: n.id, nuevos: datos });
        fallo(error);
      }
      const r = await llamar("probar", n.id, empresa);
      if (r.ok) setMsg({ ok: true, t: r.detalle ?? "Conectado" });
      else if (r.qr && !api) await verQr();
      else setMsg({ ok: false, t: r.detalle ?? "No ha funcionado" });
      setToken("");
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setOcupado(false);
  };
  const verQr = async () => {
    try {
      const r = await llamar("wa_qr", n.id, empresa);
      if (r.ya) { const p = await llamar("probar", n.id, empresa); setMsg({ ok: !!p.ok, t: p.detalle ?? "" }); return; }
      if (typeof r.qr === "string") { setQr(r.qr); setMsg(null); }
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
  };
  const quitar = async () => {
    setOcupado(true);
    try { const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: empresa, herr: n.id, secreto: "", datos: {} }); fallo(error); onVolver(); }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); setOcupado(false); }
  };

  return (
    <form className="con-pasos" autoComplete="off" onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
      <h3 style={{ margin: 0 }}>{nuevo ? "Añadir número" : c.nombre || "Número"} <button type="button" className="btn ghost" onClick={onVolver}>Volver</button></h3>
      <div className="wa-modos">
        <label className={!api ? "on" : ""}><input type="radio" checked={!api} onChange={() => setC({ ...c, modo: "qr" })} /><b>Vincular por QR</b><small>Cualquier número, también el del closer. Escribes lo que quieras. No es oficial: con envíos masivos Meta puede bloquear el número.</small></label>
        <label className={api ? "on" : ""}><input type="radio" checked={api} onChange={() => setC({ ...c, modo: "api" })} /><b>API oficial de Meta</b><small>Sin riesgo de bloqueo. Fuera de una conversación abierta solo deja mandar plantillas aprobadas. Se paga por mensaje.</small></label>
      </div>
      <div className="wa-2">
        <label>Nombre<input type="text" value={c.nombre ?? ""} placeholder="Ej.: WhatsApp de Carlos" onChange={(e) => setC({ ...c, nombre: e.target.value })} /></label>
        <label>Número (con prefijo)<input type="tel" value={c.numero ?? ""} placeholder="+34 600 000 000" onChange={(e) => setC({ ...c, numero: e.target.value })} /></label>
        <label>De quién es<select value={c.equipo_id ?? ""} onChange={(e) => setC({ ...c, equipo_id: e.target.value || null })}>
          <option value="">De la empresa</option>{equipo.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="wa-ck"><input type="checkbox" checked={!!c.principal} onChange={(e) => setC({ ...c, principal: e.target.checked })} />Número principal de la empresa</label>
      </div>
      {api ? (
        <>
          <ol className="pasos">
            <li>En <a href="https://business.facebook.com/wa/manage/phone-numbers/" target="_blank" rel="noopener noreferrer">WhatsApp Manager ↗</a> añade el número y copia su <b>Phone number ID</b>.</li>
            <li>En <b>Configuración del negocio › Usuarios del sistema</b>, genera un <b>token permanente</b> con permiso <code>whatsapp_business_messaging</code> y pégalo abajo.</li>
            <li>Para avisos fuera de una conversación, crea una plantilla de tipo <b>Utilidad</b> con una variable, por ejemplo «Hola, te escribimos de FitManPower: {"{{1}}"}», y escribe su nombre abajo.</li>
          </ol>
          <div className="wa-2">
            <label>Phone number ID<input type="text" value={c.phone_number_id ?? ""} onChange={(e) => setC({ ...c, phone_number_id: e.target.value })} /></label>
            <label>Plantilla (opcional)<input type="text" value={c.plantilla ?? ""} placeholder="aviso_llamada" onChange={(e) => setC({ ...c, plantilla: e.target.value })} /></label>
            <label>Idioma de la plantilla<input type="text" value={c.idioma ?? "es"} onChange={(e) => setC({ ...c, idioma: e.target.value })} /></label>
          </div>
        </>
      ) : (
        <ol className="pasos">
          <li>Crea una cuenta en <a href="https://panel.whapi.cloud/register" target="_blank" rel="noopener noreferrer">Whapi.Cloud ↗</a> y un <b>canal</b> para este número.</li>
          <li>Copia el <b>token</b> del canal y pégalo abajo.</li>
          <li>Pulsa Guardar: saldrá un QR. En el móvil de ese número abre WhatsApp › <b>Dispositivos vinculados</b> › Vincular un dispositivo y escanéalo.</li>
        </ol>
      )}
      <label>{nuevo ? "Token" : "Token (déjalo vacío para mantener el actual)"}
        <input type="text" className="oculto-txt" name={`wa-token-${n.id}`} autoComplete="off" data-lpignore="true" data-1p-ignore="true" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} /></label>
      {qr && <div className="wa-qr"><img src={qr} alt="Código QR para vincular WhatsApp" /><p className="meta">Escanéalo desde WhatsApp › Dispositivos vinculados. Se comprueba solo cada pocos segundos. <button type="button" className="btn ghost" onClick={verQr}>Nuevo QR</button></p></div>}
      {msg && <p className={msg.ok ? "con-ok" : "con-mal"}>{msg.ok ? "✓ " : ""}{msg.t}</p>}
      <div className="acciones">
        <button className="btn primary" type="submit" disabled={ocupado || !c.numero?.trim() || (api && !c.phone_number_id?.trim())}>{ocupado ? "Guardando…" : "Guardar"}</button>
        {!nuevo && !api && <button className="btn ghost" type="button" onClick={verQr}>Mostrar QR</button>}
        {!nuevo && <button className="btn ghost danger" type="button" disabled={ocupado} onClick={quitar}>Quitar número</button>}
      </div>
      <p className="meta">🔒 El token se guarda cifrado en el servidor.</p>
    </form>
  );
}
