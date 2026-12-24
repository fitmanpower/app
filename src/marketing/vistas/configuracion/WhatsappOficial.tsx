"use client";
// Conexiones › WhatsApp › número por la API oficial de Meta: modo prueba con teléfonos autorizados y recepción de mensajes (webhook).
// Solo administradores. Las reglas las aplica el servidor (mkt_wa_oficial_autorizar); aquí solo se configuran.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fallo } from "../../datos/sesion";

type Autorizado = { tel: string; nombre: string };
type Info = { guardado: boolean; activo: boolean; prueba: boolean; autorizados: Autorizado[]; verify: string | null };
export const URL_WEBHOOK = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/functions/v1/mkt-wa-oficial`;

/** Alta o baja de nuestra app en los avisos de la cuenta que paga (no toca otras cuentas ni otras aplicaciones). */
export async function recepcionOficial(empresa: string, numero: string, activar: boolean) {
  const { error } = await supabase().functions.invoke("mkt-wa-oficial?accion=recepcion", { body: { empresa, numero, activar } });
  if (error) throw new Error((await (error as { context?: Response }).context?.json?.().catch(() => null))?.error ?? error.message);
}

export function WhatsappOficial({ empresa, numero, recibe, version, onCambio }: { empresa: string; numero: string; recibe: boolean; /** Cambia al guardar el número. */ version: number; onCambio: (prueba: boolean) => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [lista, setLista] = useState<Autorizado[]>([]);
  const [tel, setTel] = useState("");
  const [nombre, setNombre] = useState("");
  const [confirmar, setConfirmar] = useState<string | null>(null); // texto que se escribe para salir del modo prueba
  const [verToken, setVerToken] = useState(false);
  const [recibiendo, setRecibiendo] = useState(recibe);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const leer = useCallback(() => supabase().rpc("mkt_wa_oficial_info", { eid: empresa, p_numero: numero }).then(({ data, error }) => {
    if (error) { setMsg({ ok: false, t: error.message }); return; }
    const i = data as Info;
    setInfo(i); setLista(i.autorizados ?? []); onCambio(i.prueba);
  }), [empresa, numero, onCambio]);
  useEffect(() => { void leer(); }, [leer, version]);
  const hacer = async (f: () => Promise<string>) => {
    setOcupado(true); setMsg(null);
    try { setMsg({ ok: true, t: await f() }); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setOcupado(false);
  };
  const guardarLista = (l: Autorizado[]) => hacer(async () => {
    const { data, error } = await supabase().rpc("mkt_wa_oficial_autorizados", { eid: empresa, p_numero: numero, lista: l });
    fallo(error);
    setLista(data as Autorizado[]); setTel(""); setNombre("");
    return "Lista de teléfonos guardada";
  });
  const cambiarPrueba = (activar: boolean) => hacer(async () => {
    const { error } = await supabase().rpc("mkt_wa_oficial_prueba", { eid: empresa, p_numero: numero, activar, confirmacion: confirmar ?? "" });
    fallo(error);
    setConfirmar(null);
    await leer();
    return activar ? "Modo prueba activado" : "Modo prueba desactivado: este número ya puede escribir a cualquier contacto";
  });
  const copiar = (t: string) => navigator.clipboard.writeText(t).then(() => setMsg({ ok: true, t: "Copiado" }), () => setMsg({ ok: false, t: "No se pudo copiar: selecciónalo a mano" }));

  if (!info) return msg ? <p className="con-mal">{msg.t}</p> : <p className="meta">Cargando los ajustes del número…</p>;
  if (!info.guardado) return null;
  return (
    <div className="wa-oficial">
      <section>
        <h4>Modo prueba <span className={"wa-est " + (info.prueba ? "prueba" : "ok")}>{info.prueba ? "Activado" : "Desactivado"}</span></h4>
        <p className="meta">{info.prueba
          ? "Solo puede escribir a los teléfonos de esta lista. No envía textos de IA, privados de Comunidades ni envíos masivos, y no puede ser el número principal."
          : "Este número puede escribir a cualquier contacto, con las reglas de WhatsApp (24 h y plantillas)."}</p>
        {info.prueba && <>
          {!lista.length && <p className="meta"><b>La lista está vacía: ahora mismo no puede escribir a nadie.</b></p>}
          {lista.map((a) => (
            <div key={a.tel} className="wa-autorizado"><span>+{a.tel}{a.nombre ? ` · ${a.nombre}` : ""}</span>
              <button type="button" className="btn mini" disabled={ocupado} onClick={() => void guardarLista(lista.filter((x) => x.tel !== a.tel))}>Quitar</button></div>
          ))}
          <div className="wa-2">
            <label>Teléfono autorizado (con prefijo)<input type="tel" value={tel} placeholder="+34 600 000 000" onChange={(e) => setTel(e.target.value)} /></label>
            <label>De quién es (opcional)<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
          </div>
        </>}
        <div className="acciones">
          {info.prueba && <button type="button" className="btn" disabled={ocupado || tel.replace(/\D/g, "").length < 9} onClick={() => void guardarLista([...lista, { tel, nombre }])}>Autorizar teléfono</button>}
          {!info.prueba && <button type="button" className="btn" disabled={ocupado} onClick={() => void cambiarPrueba(true)}>Volver al modo prueba</button>}
          {info.prueba && confirmar === null && <button type="button" className="btn ghost danger" disabled={ocupado} onClick={() => setConfirmar("")}>Desactivar el modo prueba…</button>}
        </div>
        {confirmar !== null && (
          <div className="wa-confirmar">
            <p className="meta">Al desactivarlo, el equipo podrá escribir desde este número a cualquier contacto y las automatizaciones que lo tengan elegido empezarán a enviar. Escribe <b>DESACTIVAR</b> para confirmarlo.</p>
            <input type="text" value={confirmar} autoComplete="off" aria-label="Escribe DESACTIVAR" onChange={(e) => setConfirmar(e.target.value)} />
            <div className="acciones">
              <button type="button" className="btn danger" disabled={ocupado || confirmar !== "DESACTIVAR"} onClick={() => void cambiarPrueba(false)}>Desactivar</button>
              <button type="button" className="btn ghost" onClick={() => setConfirmar(null)}>Cancelar</button>
            </div>
          </div>
        )}
      </section>
      <section>
        <h4>Recibir mensajes <span className={"wa-est " + (recibiendo ? "ok" : "mal")}>{recibiendo ? "Activado" : "Sin activar"}</span></h4>
        <ol className="pasos">
          <li>En la app de Meta, abre <b>WhatsApp › Configuración</b> y pega estos dos datos en «Webhook». Suscribe solo el campo <code>messages</code>.</li>
          <li>Vuelve aquí y pulsa <b>Activar recepción</b>. Solo da de alta nuestra app en la cuenta que paga: no toca Funnelchat.</li>
        </ol>
        <label>URL de devolución de llamada
          <span className="wa-copia"><input type="text" readOnly value={URL_WEBHOOK} onFocus={(e) => e.target.select()} /><button type="button" className="btn mini" onClick={() => void copiar(URL_WEBHOOK)}>Copiar</button></span></label>
        <label>Token de verificación
          <span className="wa-copia"><input type={verToken ? "text" : "password"} readOnly value={info.verify ?? ""} autoComplete="off" onFocus={(e) => e.target.select()} />
            <button type="button" className="btn mini" onClick={() => setVerToken(!verToken)}>{verToken ? "Ocultar" : "Ver"}</button>
            <button type="button" className="btn mini" onClick={() => void copiar(info.verify ?? "")}>Copiar</button></span></label>
        <div className="acciones">
          <button type="button" className="btn" disabled={ocupado || !info.activo} onClick={() => void hacer(async () => { await recepcionOficial(empresa, numero, true); setRecibiendo(true); return "Recepción activada: los mensajes nuevos saldrán en Conversaciones"; })}>{recibiendo ? "Volver a activar" : "Activar recepción"}</button>
          {recibiendo && <button type="button" className="btn ghost" disabled={ocupado} onClick={() => void hacer(async () => { await recepcionOficial(empresa, numero, false); setRecibiendo(false); return "La app ha dejado de recibir mensajes de esa cuenta. Funnelchat sigue igual"; })}>Dejar de recibir</button>}
        </div>
        {!info.activo && <p className="meta">Primero guarda el número y corrige lo que falte.</p>}
      </section>
      {msg && <p className={msg.ok ? "con-ok" : "con-mal"}>{msg.ok ? "✓ " : ""}{msg.t}</p>}
    </div>
  );
}
