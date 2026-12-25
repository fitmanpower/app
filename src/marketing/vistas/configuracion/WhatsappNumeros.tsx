"use client";
import Link from "next/link";
import { leerMiNumero, leerNumerosUso, leerOficiales } from "@/crm/datos";
// Conexiones › WhatsApp: varios números, cada uno conectado por la API oficial de Meta, vinculado por QR (Whapi.Cloud)
// o vinculado por QR en nuestro propio servidor Evolution API (credencial «evolution»: dirección + API key).
// Cada número es una credencial «wa_xxxxxxxx»; lo visible (nombre, número, modo, de quién…) queda en mkt_conexiones.cfg.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fallo } from "../../datos/sesion";
import { leerEquipo } from "@/ventas/datos";
import { importarHistorial } from "@/crm/datos";
import { recepcionOficial, WhatsappOficial } from "./WhatsappOficial";
import type { Persona } from "@/ventas/logica";

type Numero = {
  id: string; estado: string; detalle: string;
  cfg: { nombre?: string; numero?: string; modo?: "api" | "qr" | "evo"; instancia?: string; equipo_id?: string | null; principal?: boolean; uso?: "setting" | "closer" | "soporte"; /** Número oficial en modo prueba. */ prueba?: boolean; phone_number_id?: string; waba_id?: string; recibe?: boolean; plantilla?: string; idioma?: string; conectado?: boolean };
};
type Instancia = { nombre: string; numero: string; perfil: string; estado: string };
type Servidor = { estado: string; detalle: string; url: string; instancias: Instancia[]; webhook_global?: string } | null;
const nuevoId = () => "wa_" + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "x");

async function llamar(accion: string, h: string, empresa: string, extra: Record<string, string> = {}) {
  const { data, error } = await supabase().functions.invoke(`mkt-conexiones?accion=${accion}&h=${h}`, { body: { empresa, ...extra } });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
    throw new Error(msg);
  }
  return data as { ok?: boolean; detalle?: string; qr?: string | boolean | null; ya?: boolean; h?: string };
}

export function WhatsappNumeros({ empresa, admin, onCambio, extra }: { empresa: string; admin: boolean; onCambio: () => void; extra?: (id: string, conectado: boolean) => React.ReactNode }) {
  const [lista, setLista] = useState<Numero[] | null>(null);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [editando, setEditando] = useState<Numero | null>(null);
  const [servidor, setServidor] = useState<Servidor>(null);
  const [qrDe, setQrDe] = useState<string | null>(null); // número (nuevo o existente) del que se está enseñando el QR
  const leerServidor = useCallback(() => supabase().from("mkt_conexiones").select("estado,detalle,cfg").eq("empresa_id", empresa).eq("herramienta", "evolution").maybeSingle()
    .then(({ data }) => setServidor(data && data.estado !== "pendiente" ? { estado: data.estado, detalle: data.detalle, url: data.cfg?.url ?? "", instancias: data.cfg?.instancias ?? [], webhook_global: data.cfg?.webhook_global } : null)), [empresa]);

  // El uso de cada número (setting, closer o soporte) se lee aparte: no está en la copia visible de la conexión.
  const leer = useCallback(() => Promise.all([
    supabase().from("mkt_conexiones").select("herramienta,estado,detalle,cfg").eq("empresa_id", empresa).like("herramienta", "wa\\_%"),
    leerNumerosUso(empresa).catch(() => []),
    leerOficiales(empresa).catch(() => []),
    admin ? null : leerMiNumero(empresa).catch(() => null), // quien no es administrador solo ve el suyo
  ]).then(([{ data }, usos, oficiales, mio]) => ((data ?? []) as { herramienta: string; estado: string; detalle: string; cfg: Numero["cfg"] }[])
      .filter((x) => x.estado !== "pendiente" && (admin || x.herramienta === mio?.numero)).map((x) => ({ id: x.herramienta, estado: x.estado, detalle: x.detalle, cfg: { ...(x.cfg ?? {}), uso: usos.find((u) => u.numero === x.herramienta)?.uso ?? "setting", prueba: oficiales.some((o) => o.numero === x.herramienta && o.prueba) } }))), [empresa, admin]);
  const cargar = useCallback(() => { leer().then((l) => { setLista(l); onCambio(); }); }, [leer, onCambio]);
  useEffect(() => {
    leer().then(setLista);
    leerServidor();
    leerEquipo(empresa).then(setEquipo, () => {});
  }, [leer, leerServidor, empresa]);

  if (!lista) return <p className="meta">Cargando números…</p>;
  if (editando) return <EditarNumero n={editando} empresa={empresa} equipo={equipo} servidor={servidor} onVolver={() => { setEditando(null); cargar(); leerServidor(); }} />;
  const usadas = new Set(lista.filter((n) => n.cfg.modo === "evo").map((n) => n.cfg.instancia));
  const libres = (servidor?.instancias ?? []).filter((i) => !usadas.has(i.nombre));
  const quien = (n: Numero) => (n.cfg.equipo_id ? equipo.find((p) => p.id === n.cfg.equipo_id)?.nombre ?? "Persona del equipo" : "Empresa");
  const conectado = (n: Numero) => n.estado === "ok";
  const estadoTxt = (n: Numero) => conectado(n) ? "Conectado" : n.cfg.modo === "api" ? "Con error" : /QR/i.test(n.detalle) ? "Falta escanear el QR" : "Desconectado";
  const servidorOk = servidor?.estado === "ok";
  const orden = [...lista].sort((a, b) => Number(conectado(b)) - Number(conectado(a)) || (a.cfg.nombre ?? "").localeCompare(b.cfg.nombre ?? ""));
  return (
    <div className="wa">
      {admin && (
        <div className="wa-anadir">
          <button type="button" className="btn primary" disabled={!servidorOk || qrDe === "nuevo"} onClick={() => setQrDe("nuevo")}>📱 + Añadir número (escanear QR)</button>
          <small className="meta">{servidorOk ? "Pulsas, sale un QR y lo escaneas desde el móvil (WhatsApp › Dispositivos vinculados). Vale para chats y grupos. Puedes añadir todos los que quieras." : "Primero conecta el servidor propio (abajo)."}</small>
        </div>
      )}
      {qrDe && <PanelQr empresa={empresa} h={qrDe === "nuevo" ? null : qrDe} onCerrar={() => { setQrDe(null); cargar(); }} onConectado={cargar} />}
      <div className="wa-resumen meta">{lista.filter(conectado).length} conectados · {lista.filter((n) => !conectado(n)).length} sin conectar</div>
      {!lista.length && <p className="meta">Todavía no hay ningún número.</p>}
      {orden.map((n) => (
        <div key={n.id} className="wa-fila">
          <button type="button" className="wa-num" onClick={() => admin && setEditando(n)} title={admin ? "Editar" : ""}>
            <span className={"wa-punto " + (conectado(n) ? "ok" : "mal")} />
            <span className="wa-txt"><b>{n.cfg.nombre || n.cfg.numero || "Número sin nombre"} <em className={"wa-est " + (conectado(n) ? "ok" : "mal")}>{estadoTxt(n)}</em>{n.cfg.prueba && <em className="wa-est prueba">Modo prueba</em>}</b>
              <small>{n.cfg.numero || "sin teléfono aún"} · {quien(n)}{n.cfg.principal ? " · principal" : ""} · {n.cfg.modo === "api" ? "API oficial: solo chats" : n.cfg.modo === "evo" ? "QR servidor propio: chats y grupos" : "QR Whapi (antiguo)"}</small>
              {!conectado(n) && n.detalle && <small>{n.detalle}</small>}</span>
          </button>
          <div className="wa-acc">
            {admin && n.cfg.modo === "evo" && !conectado(n) && <button type="button" className="btn mini primary" onClick={() => setQrDe(n.id)}>Escanear QR</button>}
            {extra?.(n.id, conectado(n))}
          </div>
        </div>
      ))}
      {admin && libres.length > 0 && (
        <div className="wa-libres">
          <p className="meta" style={{ margin: 0 }}>En tu servidor hay números que la app aún no usa:</p>
          {libres.map((i) => (
            <button key={i.nombre} type="button" className="btn ghost" onClick={() => setEditando({ id: nuevoId(), estado: "nuevo", detalle: "",
              cfg: { modo: "evo", instancia: i.nombre, nombre: i.perfil || i.nombre, numero: i.numero ? "+" + i.numero : "", principal: !lista.length, idioma: "es" } })}>
              + {i.perfil || i.nombre}{i.numero ? ` · +${i.numero}` : ""}{i.estado === "open" ? "" : " (sin vincular)"}
            </button>
          ))}
        </div>
      )}
      {admin && <button type="button" className="btn ghost" onClick={() => setEditando({ id: nuevoId(), estado: "nuevo", detalle: "", cfg: { modo: "api", principal: false, idioma: "es" } })}>+ Añadir número por API oficial de Meta (solo chats, no grupos)</button>}
      {admin && <p className="meta" style={{ margin: 0 }}>Para qué se usa cada uno y quién puede usarlo, en <Link href="/configuracion/numeros">Números de WhatsApp</Link>. Cada persona del equipo conecta el suyo desde Mi agenda.</p>}
      {admin && <ServidorEvolution empresa={empresa} servidor={servidor} onCambio={leerServidor} />}
    </div>
  );
}

/** QR para vincular un número del servidor propio. Sin número (h = null) crea uno nuevo al abrirse. Renueva el QR cada 30 s
 *  y comprueba cada 4 s si ya se escaneó. */
function PanelQr({ empresa, h: inicial, onCerrar, onConectado }: { empresa: string; h: string | null; onCerrar: () => void; onConectado: () => void }) {
  const [h, setH] = useState<string | null>(inicial);
  const [qr, setQr] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [nombre, setNombre] = useState("");
  const arrancado = useRef(false);
  const pedirQr = useCallback(async (id: string) => {
    try {
      const r = await llamar("wa_qr", id, empresa);
      if (r.ya) { const p = await llamar("probar", id, empresa); setQr(null); setMsg({ ok: !!p.ok, t: p.detalle ?? "Conectado" }); if (p.ok) onConectado(); return; }
      if (typeof r.qr === "string") setQr(r.qr);
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
  }, [empresa, onConectado]);
  useEffect(() => {
    if (arrancado.current) return;
    arrancado.current = true;
    if (inicial) { void Promise.resolve(inicial).then(pedirQr); return; }
    llamar("wa_nuevo", "nuevo", empresa).then((r) => {
      if (!r.h) throw new Error("No se pudo crear el número");
      setH(r.h); onConectado();
      if (typeof r.qr === "string") setQr(r.qr); else void pedirQr(r.h);
    }).catch((e) => setMsg({ ok: false, t: (e as Error).message }));
  }, [inicial, empresa, pedirQr, onConectado]);
  // ¿Ya se escaneó? Y QR nuevo cada 30 s (caducan).
  useEffect(() => {
    if (!h || !qr) return;
    const t = setInterval(async () => {
      try { const r = await llamar("probar", h, empresa); if (r.ok) { setQr(null); setMsg({ ok: true, t: r.detalle ?? "Conectado" }); onConectado(); } } catch { /* sigue */ }
    }, 4000);
    const q = setInterval(() => { void pedirQr(h); }, 30000);
    return () => { clearInterval(t); clearInterval(q); };
  }, [h, qr, empresa, pedirQr, onConectado]);
  const guardarNombre = async () => {
    if (!h || !nombre.trim()) return;
    try {
      await llamar("wa_renombrar", h, empresa, { nombre: nombre.trim() });
      setMsg({ ok: true, t: "Nombre guardado" }); onConectado();
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
  };
  const listo = msg?.ok && !qr;
  return (
    <div className="wa-qr">
      {!qr && !msg && <p className="meta">Preparando el QR…</p>}
      {qr && <><img src={qr} alt="Código QR para vincular WhatsApp" />
        <p className="meta">En el móvil de ese número: WhatsApp › <b>Dispositivos vinculados</b> › Vincular un dispositivo, y escanéalo. Se comprueba solo.</p></>}
      {msg && <p className={msg.ok ? "con-ok" : "con-mal"}>{msg.ok ? "✓ " : ""}{msg.t}</p>}
      {h && (
        <div className="wa-2" style={{ width: "100%" }}>
          <label>Nombre (opcional)<input type="text" value={nombre} placeholder="Ej.: Grupos 2 o WhatsApp de Ana" onChange={(e) => setNombre(e.target.value)} onBlur={guardarNombre} /></label>
        </div>
      )}
      <button type="button" className="btn" onClick={onCerrar}>{listo ? "Hecho" : "Cerrar"}</button>
    </div>
  );
}

/** Nuestro servidor Evolution API: dirección + API key global. Lista los números (instancias) que tiene. */
function ServidorEvolution({ empresa, servidor, onCambio }: { empresa: string; servidor: Servidor; onCambio: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const [url, setUrl] = useState(servidor?.url || "https://wa.fitmanpower.com");
  const [clave, setClave] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [hist, setHist] = useState<string>("");
  const importar = async () => {
    setOcupado(true); setMsg(null);
    let guardados = 0;
    try {
      for (let p = 1; p < 2000; p++) {
        const r = await importarHistorial(empresa, p);
        guardados += r.guardados;
        setHist(`Importando… página ${p} de ${r.paginas || "?"} · ${guardados.toLocaleString("es-ES")} mensajes`);
        if (!r.sigue) break;
      }
      setHist("");
      setMsg({ ok: true, t: `Listo: ${guardados.toLocaleString("es-ES")} mensajes antiguos revisados. Ya están en Conversaciones.` });
    } catch (e) { setHist(""); setMsg({ ok: false, t: `Importación parada (${guardados} mensajes guardados): ${(e as Error).message}. Puedes volver a pulsar: no se duplican.` }); }
    setOcupado(false);
  };
  const guardar = async () => {
    setOcupado(true); setMsg(null);
    try {
      const datos = { url: url.trim().replace(/\/+$/, "") };
      if (clave.trim()) { const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: empresa, herr: "evolution", secreto: clave.trim(), datos }); fallo(error); }
      else if (!servidor) throw new Error("Pega la API key");
      const r = await llamar("probar", "evolution", empresa);
      setMsg({ ok: !!r.ok, t: r.detalle ?? "" }); setClave(""); onCambio();
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setOcupado(false);
  };
  return (
    <div className="wa-servidor">
      <button type="button" className="wa-num" onClick={() => setAbierto(!abierto)}>
        <span className={"wa-punto " + (servidor?.estado === "ok" ? "ok" : "mal")} />
        <span className="wa-txt"><b>Servidor propio (Evolution)</b><small>{servidor ? servidor.detalle : "Sin conectar · para vincular números por QR en nuestro servidor, sin pagar por número"}</small></span>
      </button>
      {abierto && (
        <form className="con-pasos" autoComplete="off" onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
          <label>Dirección del servidor<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://chat.fitmanpower.com/evolution" /></label>
          <label>{servidor ? "API key (déjala vacía para mantener la actual)" : "API key (AUTHENTICATION_API_KEY del servidor)"}
            <input type="text" className="oculto-txt" name="evo-key" autoComplete="off" data-lpignore="true" data-1p-ignore="true" spellCheck={false} value={clave} onChange={(e) => setClave(e.target.value)} /></label>
          {msg && <p className={msg.ok ? "con-ok" : "con-mal"}>{msg.ok ? "✓ " : ""}{msg.t}</p>}
          {servidor?.webhook_global && (
            <label>Webhook global del servidor (para números que ya usan su webhook para otra cosa)
              <input type="text" readOnly value={servidor.webhook_global} onFocus={(e) => e.target.select()} />
              <small className="meta">En el servidor: WEBHOOK_GLOBAL_ENABLED=true, WEBHOOK_GLOBAL_URL=esta dirección y WEBHOOK_EVENTS_MESSAGES_UPSERT=true.</small></label>
          )}
          {hist && <p className="meta">{hist}</p>}
          <div className="acciones">
            <button className="btn primary" type="submit" disabled={ocupado || !url.trim()}>{ocupado && !hist ? "Comprobando…" : servidor ? "Guardar y comprobar" : "Conectar"}</button>
            {servidor?.estado === "ok" && <button className="btn ghost" type="button" disabled={ocupado} onClick={importar} title="Trae a Conversaciones los mensajes que el servidor ya tenía guardados">⤓ Importar conversaciones antiguas</button>}
          </div>
          <p className="meta">🔒 La API key se guarda cifrada en el servidor.</p>
        </form>
      )}
    </div>
  );
}

function EditarNumero({ n, empresa, equipo, servidor, onVolver }: { n: Numero; empresa: string; equipo: Persona[]; servidor: Servidor; onVolver: () => void }) {
  const [c, setC] = useState(n.cfg);
  const [token, setToken] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(n.estado !== "nuevo"); // al guardar uno nuevo se sigue en la misma pantalla
  const nuevo = !guardado;
  const [version, setVersion] = useState(0);
  const [prueba, setPrueba] = useState(true); // número oficial en modo prueba: no puede ser el principal
  const alCambiarPrueba = useCallback((p: boolean) => { setPrueba(p); if (p) setC((x) => (x.modo === "api" && x.principal ? { ...x, principal: false } : x)); }, []);
  const api = c.modo === "api";
  const evo = c.modo === "evo";
  const [nuevaInst, setNuevaInst] = useState("");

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
      let instancia = c.instancia ?? "";
      if (evo && !instancia) {
        // Número nuevo en nuestro servidor: se crea su instancia y luego se escanea el QR.
        instancia = nuevaInst.trim() || (c.nombre ?? "").normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || n.id;
        await llamar("evo_crear", n.id, empresa, { instancia });
        setC({ ...c, instancia });
      }
      const datos = { nombre: c.nombre?.trim() ?? "", numero: c.numero?.trim() ?? "", modo: c.modo ?? "qr", instancia: evo ? instancia : "", equipo_id: c.equipo_id || "", principal: c.principal && !(api && prueba) ? "1" : "", uso: c.uso || "setting",
        phone_number_id: c.phone_number_id?.trim() ?? "", waba_id: c.waba_id?.trim() ?? "", plantilla: c.plantilla?.trim() ?? "", idioma: c.idioma?.trim() || "es" };
      if (!token.trim() && nuevo && !evo) throw new Error("Pega el token");
      if (token.trim() || (evo && nuevo)) {
        // En el servidor propio el número no tiene token propio: la API key es la del servidor.
        const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: empresa, herr: n.id, secreto: evo ? "evolution" : token.trim(), datos });
        fallo(error);
      } else {
        // Sin token nuevo: se guardan los datos conservando el token (lo hace el servidor).
        const { error } = await supabase().rpc("mkt_guardar_datos_credencial", { eid: empresa, herr: n.id, nuevos: datos });
        fallo(error);
      }
      setGuardado(true);
      const r = await llamar("probar", n.id, empresa);
      setVersion((x) => x + 1);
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
    if (api && !window.confirm("¿Quitar este número de la app? Se borra su token y la app deja de recibir sus mensajes. El número sigue igual en Meta y en Funnelchat.")) return;
    setOcupado(true);
    try {
      // Primero se deja de recibir (hace falta el token). Si Meta no contesta, se quita igual: la app ignora esos avisos.
      if (api) await recepcionOficial(empresa, n.id, false).catch(() => {});
      const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: empresa, herr: n.id, secreto: "", datos: {} });
      fallo(error); onVolver();
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); setOcupado(false); }
  };

  return (
    <form className="con-pasos" autoComplete="off" onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
      <h3 style={{ margin: 0 }}>{nuevo ? "Añadir número" : c.nombre || "Número"} <button type="button" className="btn ghost" onClick={onVolver}>Volver</button></h3>
      <div className="wa-modos">
        <label className={evo ? "on" : ""}><input type="radio" checked={evo} disabled={servidor?.estado !== "ok"} onChange={() => setC({ ...c, modo: "evo" })} /><b>📱 QR con nuestro servidor</b><small>{servidor?.estado === "ok" ? "Escaneas un QR con el móvil y listo. Vale para todo: chats, grupos y Comunidades. Sin pagar por número." : "Conecta antes el servidor propio (Evolution), abajo en la lista de números."}</small></label>
        <label className={api ? "on" : ""}><input type="radio" checked={api} onChange={() => setC({ ...c, modo: "api" })} /><b>✅ API oficial de Meta</b><small>Para setting y avisos: sin riesgo de bloqueo. No vale para grupos. Para escribir primero pide una plantilla aprobada. Se paga por mensaje.</small></label>
        {c.modo === "qr" && <label className="on"><input type="radio" checked readOnly /><b>QR por Whapi (antiguo)</b><small>Este número va por Whapi. Para pasarlo a nuestro servidor, elige «QR con nuestro servidor».</small></label>}
      </div>
      <div className="wa-2">
        <label>Nombre<input type="text" value={c.nombre ?? ""} placeholder="Ej.: WhatsApp de Carlos" onChange={(e) => setC({ ...c, nombre: e.target.value })} /></label>
        <label>Número (con prefijo)<input type="tel" value={c.numero ?? ""} placeholder="+34 600 000 000" onChange={(e) => setC({ ...c, numero: e.target.value })} /></label>
        <label>De quién es<select value={c.equipo_id ?? ""} onChange={(e) => setC({ ...c, equipo_id: e.target.value || null })}>
          <option value="">De la empresa</option>{equipo.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        {c.equipo_id
          ? <p className="meta">Para qué se usa: lo marca el puesto y los permisos de esta persona (Usuarios). Ahora: {c.uso === "closer" ? "Closer" : c.uso === "soporte" ? "Soporte" : "Setting"}.</p>
          : <label>Para qué se usa<select value={c.uso ?? "setting"} onChange={(e) => setC({ ...c, uso: e.target.value as "setting" | "closer" | "soporte" })}>
          <option value="setting">Setting: chats con leads (Conversaciones)</option>
          <option value="closer">Closer: prellamadas y follow-ups, solo con quien ha agendado</option>
          <option value="soporte">Coach: grupos de soporte con clientas</option></select></label>}
        <label className="wa-ck"><input type="checkbox" checked={!!c.principal && !(api && prueba)} disabled={api && prueba} onChange={(e) => setC({ ...c, principal: e.target.checked })} />Número principal de la empresa{api && prueba ? " (no disponible en modo prueba)" : ""}</label>
      </div>
      {api ? (
        <>
          <ol className="pasos">
            <li>En <a href="https://business.facebook.com/wa/manage/phone-numbers/" target="_blank" rel="noopener noreferrer">WhatsApp Manager ↗</a> copia el <b>Phone number ID</b> del número y el <b>ID de la cuenta de WhatsApp</b> que debe pagar los mensajes.</li>
            <li>En <b>Configuración del negocio › Usuarios del sistema</b>, da acceso solo a esa cuenta de WhatsApp y genera un <b>token permanente</b> para la app de Meta de Conexiones, con los permisos <code>whatsapp_business_messaging</code> y <code>whatsapp_business_management</code>. Pégalo abajo.</li>
            <li>Para avisos fuera de una conversación, crea una plantilla de tipo <b>Utilidad</b> con una variable, por ejemplo «Hola, te escribimos de FitManPower: {"{{1}}"}», y escribe su nombre abajo.</li>
          </ol>
          <div className="wa-2">
            <label>Phone number ID<input type="text" value={c.phone_number_id ?? ""} onChange={(e) => setC({ ...c, phone_number_id: e.target.value })} /></label>
            <label>ID de la cuenta de WhatsApp (la que paga)<input type="text" inputMode="numeric" value={c.waba_id ?? ""} onChange={(e) => setC({ ...c, waba_id: e.target.value })} /></label>
            <label>Plantilla (opcional)<input type="text" value={c.plantilla ?? ""} placeholder="aviso_llamada" onChange={(e) => setC({ ...c, plantilla: e.target.value })} /></label>
            <label>Idioma de la plantilla<input type="text" value={c.idioma ?? "es"} onChange={(e) => setC({ ...c, idioma: e.target.value })} /></label>
          </div>
        </>
      ) : evo ? (
        <>
          <label>Número en el servidor
            <select value={c.instancia ?? ""} disabled={!nuevo} onChange={(e) => {
              const i = servidor?.instancias.find((x) => x.nombre === e.target.value);
              setC({ ...c, instancia: e.target.value, numero: c.numero || (i?.numero ? "+" + i.numero : ""), nombre: c.nombre || i?.perfil || "" });
            }}>
              <option value="">Uno nuevo (se vincula con QR)</option>
              {(servidor?.instancias ?? []).map((i) => <option key={i.nombre} value={i.nombre}>{i.perfil || i.nombre}{i.numero ? ` · +${i.numero}` : ""}{i.estado === "open" ? "" : " (sin vincular)"}</option>)}
            </select></label>
          {nuevo && !c.instancia && <label>Nombre interno en el servidor (opcional)<input type="text" value={nuevaInst} placeholder="Ej.: closer-ana" onChange={(e) => setNuevaInst(e.target.value)} /></label>}
          <ol className="pasos">
            <li>Pulsa Guardar. Si el número aún no está vinculado, saldrá un QR.</li>
            <li>En el móvil de ese número abre WhatsApp › <b>Dispositivos vinculados</b> › Vincular un dispositivo y escanéalo.</li>
          </ol>
        </>
      ) : (
        <ol className="pasos">
          <li>Crea una cuenta en <a href="https://panel.whapi.cloud/register" target="_blank" rel="noopener noreferrer">Whapi.Cloud ↗</a> y un <b>canal</b> para este número.</li>
          <li>Copia el <b>token</b> del canal y pégalo abajo.</li>
          <li>Pulsa Guardar: saldrá un QR. En el móvil de ese número abre WhatsApp › <b>Dispositivos vinculados</b> › Vincular un dispositivo y escanéalo.</li>
        </ol>
      )}
      {!evo && <label>{nuevo ? "Token" : "Token (déjalo vacío para mantener el actual)"}
        <input type="text" className="oculto-txt" name={`wa-token-${n.id}`} autoComplete="off" data-lpignore="true" data-1p-ignore="true" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} /></label>}
      {qr && <div className="wa-qr"><img src={qr} alt="Código QR para vincular WhatsApp" /><p className="meta">Escanéalo desde WhatsApp › Dispositivos vinculados. Se comprueba solo cada pocos segundos. <button type="button" className="btn ghost" onClick={verQr}>Nuevo QR</button></p></div>}
      {msg && <p className={msg.ok ? "con-ok" : "con-mal"}>{msg.ok ? "✓ " : ""}{msg.t}</p>}
      <div className="acciones">
        <button className="btn primary" type="submit" disabled={ocupado || (!evo && !c.numero?.trim()) || (api && (!c.phone_number_id?.trim() || !c.waba_id?.trim()))}>{ocupado ? "Guardando…" : "Guardar"}</button>
        {!nuevo && !api && <button className="btn ghost" type="button" onClick={verQr}>Mostrar QR</button>}
        {!nuevo && <button className="btn ghost danger" type="button" disabled={ocupado} onClick={quitar}>Quitar número</button>}
      </div>
      {!evo && <p className="meta">🔒 El token se guarda cifrado en el servidor.{api ? " Al guardar se comprueba, solo con consultas, que llega a la cuenta que paga y no a la de Funnelchat. No se envía ni se registra nada." : ""}</p>}
      {api && !nuevo && <WhatsappOficial empresa={empresa} numero={n.id} recibe={!!n.cfg.recibe} version={version} onCambio={alCambiarPrueba} />}
    </form>
  );
}
