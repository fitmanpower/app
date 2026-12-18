"use client";
// Conexiones de una persona del equipo, como en GHL pero en 4 pasos claros:
//  1) Su cuenta de Google (iniciar sesión, cambiar de cuenta o desconectar). Sin claves.
//  2) Calendario vinculado: dónde se apuntan las llamadas (o crear uno nuevo).
//  3) Calendarios de conflictos: qué cuenta como ocupado.
//  4) Videollamada: Google Meet o Zoom (cada uno elige el suyo), con la grabación automática ya activada en cada llamada.
// Funciona con el enlace personal (token_google), así sirve igual en /g/<token>, en «Mi agenda», en Conexiones y en la ficha del equipo.
import { useEffect, useRef, useState } from "react";
import "./elegir-calendario.css";

const FN = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-conexiones`;
type Cal = { id: string; nombre: string; principal: boolean; escribir: boolean; color: string | null };
type Cuenta = { nombre?: string; conectado?: boolean; email?: string | null; error?: string | null; meet?: boolean };
type Cals = { calendarios?: Cal[]; calendario?: string; conflictos?: string[]; meet?: boolean; falta_permiso?: boolean; error?: string; reconectar?: boolean };

const llamar = async (accion: string, body: Record<string, unknown>) => {
  const r = await fetch(`${FN}?accion=${accion}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ error: "Sin respuesta" }));
};

/** Cuenta de Google de la persona y, si está conectada, sus calendarios. */
async function datosDe(token: string): Promise<{ c: Cuenta; j: Cals | null }> {
  const c = (await llamar("gcal_estado", { token })) as Cuenta;
  const err = new URLSearchParams(window.location.search).get("error");
  return { c: { ...c, error: err ?? c.error }, j: c.conectado ? ((await llamar("gcal_calendarios", { token })) as Cals) : null };
}

export function LogoGoogle() {
  return (
    <svg className="mc-g" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function MisConexiones({ token, nombrePersona, onAviso, onCambio }: { token: string; nombrePersona?: string; onAviso?: (t: string) => void; onCambio?: () => void }) {
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  const [e, setE] = useState<Cals | null>(null);
  const [cal, setCal] = useState("");
  const [confl, setConfl] = useState<string[]>([]);
  const [cambios, setCambios] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [yendo, setYendo] = useState(false);
  const [quitar, setQuitar] = useState(false);
  const [creando, setCreando] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const aviso = (t: string) => (onAviso ? onAviso(t) : setMsg(t));

  const poner = (j: Cals) => { setE(j); setCal(j.calendario ?? ""); setConfl(j.conflictos ?? []); setCambios(false); };
  const aplicar = ({ c, j }: { c: Cuenta; j: Cals | null }) => { setCuenta(c); if (j) poner(j); else setE(null); };
  const leer = async () => aplicar(await datosDe(token));
  useEffect(() => {
    let vivo = true;
    datosDe(token).then((r) => { if (vivo) aplicar(r); });
    return () => { vivo = false; };
  }, [token]);

  const conectar = async () => {
    setYendo(true);
    const j = await llamar("gcal_inicio", { token, vuelta: window.location.origin + window.location.pathname });
    if (j.url) window.location.assign(j.url); else { aviso(j.error ?? "No se pudo abrir Google"); setYendo(false); }
  };
  const desconectar = async () => {
    setOcupado(true);
    const j = await llamar("gcal_desconectar", { token });
    setOcupado(false); setQuitar(false);
    if (j.error) return aviso(j.error);
    aviso("Google desconectado"); await leer(); onCambio?.();
  };
  const guardar = async () => {
    setOcupado(true);
    const j = await llamar("gcal_guardar", { token, calendario: cal, conflictos: confl });
    setOcupado(false);
    if (j.error) return aviso(j.error);
    aviso("Conexiones guardadas"); await leer(); onCambio?.();
  };
  const crear = async () => {
    if (creando === null) return;
    setOcupado(true);
    const j = await llamar("gcal_crear", { token, nombre: creando, conflictos: confl });
    setOcupado(false);
    if (j.error) { if (j.reconectar) setE({ ...e, falta_permiso: true }); return aviso(j.error); }
    setCreando(null); aviso("Calendario creado: las llamadas se apuntarán ahí"); await leer(); onCambio?.();
  };

  if (!cuenta) return <div className="mc"><p className="ec-sub">Cargando tus conexiones…</p></div>;
  const cals = e?.calendarios ?? [];
  const escribibles = cals.filter((c) => c.escribir);
  const punto = (c: Cal) => <i className="ec-punto" style={{ background: c.color ?? "#98a2b3" }} />;

  return (
    <div className="mc">
      <section className="mc-paso">
        <span className="mc-num">1</span>
        <div className="mc-cuerpo">
          <h4>Tu cuenta de Google</h4>
          {cuenta.conectado ? (
            <>
              <div className="mc-cuenta">
                <LogoGoogle />
                <span className="mc-email"><b>{cuenta.email ?? "Cuenta de Google"}</b><small>Conectada · calendarios y Google Meet</small></span>
                <span className="mc-ok">✓ Conectada</span>
              </div>
              {quitar ? (
                <div className="mc-quitar">
                  <span>Se dejarán de leer tus calendarios y las llamadas nuevas no entrarán en tu Google. ¿Desconectar?</span>
                  <button type="button" className="ec-btn mc-rojo" disabled={ocupado} onClick={desconectar}>{ocupado ? "Desconectando…" : "Sí, desconectar"}</button>
                  <button type="button" className="ec-link" onClick={() => setQuitar(false)}>No</button>
                </div>
              ) : (
                <div className="mc-acc">
                  <button type="button" className="ec-link" disabled={yendo} onClick={conectar}>{yendo ? "Abriendo Google…" : "Usar otra cuenta"}</button>
                  <button type="button" className="ec-link mc-gris" onClick={() => setQuitar(true)}>Desconectar</button>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="ec-sub">Inicia sesión con tu Google y te saldrán tus calendarios. Sin claves ni configuraciones: solo elegir tu cuenta y aceptar.</p>
              <button type="button" className="mc-google" disabled={yendo} onClick={conectar}><LogoGoogle />{yendo ? "Abriendo Google…" : "Iniciar sesión con Google"}</button>
              {cuenta.error && <p className="ec-err">{cuenta.error}</p>}
            </>
          )}
        </div>
      </section>

      {cuenta.conectado && !e && <p className="ec-sub mc-sangria">Cargando tus calendarios…</p>}
      {cuenta.conectado && e?.error && (
        <div className="mc-sangria"><p className="ec-err">{e.error}</p>{e.reconectar && <button type="button" className="ec-btn" onClick={conectar}>Volver a iniciar sesión con Google</button>}</div>
      )}
      {cuenta.conectado && e?.falta_permiso && (
        <div className="mc-sangria">
          <p className="ec-sub">Para ver tus calendarios Google necesita un permiso más. Vuelve a iniciar sesión y marca todas las casillas.</p>
          <button type="button" className="ec-btn" onClick={conectar}>Volver a iniciar sesión con Google</button>
        </div>
      )}

      {cuenta.conectado && e && !e.error && !e.falta_permiso && (
        <>
          <section className="mc-paso">
            <span className="mc-num">2</span>
            <div className="mc-cuerpo">
              <h4>Dónde se apuntan tus llamadas</h4>
              <p className="ec-sub">Calendario vinculado: aquí entra cada llamada reservada y tu horario «Disponible».</p>
              <select className="ec-sel" value={cal} onChange={(ev) => { setCal(ev.target.value); if (!confl.includes(ev.target.value)) setConfl([...confl, ev.target.value]); setCambios(true); }}>
                {escribibles.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.principal ? " (principal)" : ""}</option>)}
              </select>
              {creando === null
                ? <button type="button" className="ec-link" onClick={() => setCreando(`Llamadas FitManPower${nombrePersona ? ` · ${nombrePersona.split(" ")[0]}` : ""}`)}>+ Crear un calendario nuevo para las llamadas</button>
                : <div className="ec-crear">
                    <input type="text" maxLength={100} value={creando} onChange={(ev) => setCreando(ev.target.value)} placeholder="Nombre del calendario" />
                    <button type="button" className="ec-btn" disabled={ocupado || !creando.trim()} onClick={crear}>{ocupado ? "Creando…" : "Crear"}</button>
                    <button type="button" className="ec-link" onClick={() => setCreando(null)}>Cancelar</button>
                    <p className="ec-sub">Útil si varios closers usan la misma cuenta de Google: cada uno tiene su propio calendario.</p>
                  </div>}
            </div>
          </section>

          <section className="mc-paso">
            <span className="mc-num">3</span>
            <div className="mc-cuerpo">
              <h4>Qué cuenta como ocupado</h4>
              <p className="ec-sub">Calendarios de conflictos: si tienes algo en cualquiera de estos, esa hora no se ofrece para reservar. Solo se mira si estás ocupado, no qué tienes.</p>
              <div className="ec-lista">
                {cals.map((c) => (
                  <label key={c.id} className="ec-ck">
                    <input type="checkbox" checked={confl.includes(c.id)} disabled={c.id === cal}
                      onChange={(ev) => { setConfl(ev.target.checked ? [...confl, c.id] : confl.filter((x) => x !== c.id)); setCambios(true); }} />
                    {punto(c)}<span>{c.nombre}{c.principal ? " (principal)" : ""}{c.id === cal ? " · el de las llamadas" : ""}</span>
                  </label>
                ))}
              </div>
            </div>
          </section>

          <div className="ec-pie mc-sangria">
            <button type="button" className="ec-btn" disabled={!cambios || ocupado} onClick={guardar}>{ocupado ? "Guardando…" : "Guardar"}</button>
            {cambios && <span className="ec-sub">Tienes cambios sin guardar</span>}
          </div>
        </>
      )}
      <Videollamada token={token} google={!!cuenta.conectado} aviso={aviso} />
      {msg && <p className="ec-sub mc-sangria">{msg}</p>}
    </div>
  );
}

const FN_GRAB = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-grabaciones`;
const grab = async (accion: string, body: Record<string, unknown>) => {
  const r = await fetch(`${FN_GRAB}?accion=${accion}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ error: "Sin respuesta" }));
};
type EstadoVideo = { proveedor?: "meet" | "zoom" | "ninguna"; zoom?: { conectado?: boolean; email?: string | null; error?: string | null }; zoom_app?: boolean; error?: string };

function LogoMeet() {
  return <svg className="mc-g" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="13" height="12" rx="2.5" fill="#00832d" /><path d="M15 10.2 21 6.5v11L15 13.8z" fill="#00ac47" /><rect x="2" y="6" width="6" height="6" rx="1.5" fill="#2684fc" /><rect x="8" y="12" width="7" height="6" rx="1.5" fill="#ffba00" /></svg>;
}
function LogoZoom() {
  return <svg className="mc-g" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="5" fill="#0b5cff" /><rect x="5" y="8.5" width="9" height="7" rx="1.6" fill="#fff" /><path d="m15 11 4-2.5v7L15 13z" fill="#fff" /></svg>;
}

/** Paso 4: con qué se hacen sus llamadas (Meet o Zoom). Todas se graban y se transcriben solas; luego salen en CRM › Grabaciones. */
function Videollamada({ token, google, aviso }: { token: string; google: boolean; aviso: (t: string) => void }) {
  const [e, setE] = useState<EstadoVideo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const leer = async () => setE(await grab("zoom_estado", { token }));
  const avisoRef = useRef(aviso);
  useEffect(() => { avisoRef.current = aviso; });
  useEffect(() => {
    let vivo = true;
    grab("zoom_estado", { token }).then((j) => { if (vivo) setE(j); });
    const q = new URLSearchParams(window.location.search);
    if (q.get("zoom")) { avisoRef.current("✓ Zoom conectado: tus llamadas se harán con Zoom"); window.history.replaceState(null, "", window.location.pathname); }
    return () => { vivo = false; };
  }, [token]);
  if (!e || e.error) return null;
  const elegir = async (p: "meet" | "zoom" | "ninguna") => {
    setOcupado(true);
    const j = await grab("video_guardar", { token, proveedor: p });
    setOcupado(false);
    if (j.error) return aviso(j.error);
    aviso(p === "meet" ? "Tus llamadas llevarán Google Meet" : p === "zoom" ? "Tus llamadas llevarán Zoom" : "Tus llamadas irán sin videollamada"); await leer();
  };
  const conectarZoom = async () => {
    setOcupado(true);
    const j = await grab("zoom_inicio", { token, vuelta: window.location.origin + window.location.pathname });
    if (j.url) window.location.assign(j.url); else { aviso(j.error ?? "No se pudo abrir Zoom"); setOcupado(false); }
  };
  const quitarZoom = async () => {
    setOcupado(true);
    const j = await grab("zoom_desconectar", { token });
    setOcupado(false);
    if (j.error) return aviso(j.error);
    aviso("Zoom desconectado"); await leer();
  };
  const p = e.proveedor ?? "meet";
  return (
    <section className="mc-paso">
      <span className="mc-num">4</span>
      <div className="mc-cuerpo">
        <h4>Videollamada</h4>
        <p className="ec-sub">Con qué se hacen tus llamadas. Se graban y se transcriben solas (sin pulsar nada) y luego las tienes en CRM › Grabaciones con el resumen.</p>
        <label className={"mc-meet mc-op" + (p === "meet" ? " on" : "")}>
          <input type="radio" name={"video-" + token} checked={p === "meet"} disabled={ocupado || !google} onChange={() => elegir("meet")} />
          <LogoMeet />
          <span className="mc-email"><b>Google Meet</b><small>{google ? "Con tu cuenta de Google. Para grabar hace falta Google Workspace con grabación." : "Primero inicia sesión con Google (paso 1)."}</small></span>
        </label>
        <label className={"mc-meet mc-op" + (p === "zoom" ? " on" : "")}>
          <input type="radio" name={"video-" + token} checked={p === "zoom"} disabled={ocupado || !e.zoom?.conectado} onChange={() => elegir("zoom")} />
          <LogoZoom />
          <span className="mc-email"><b>Zoom</b><small>{e.zoom?.conectado ? `Conectado: ${e.zoom.email ?? "tu cuenta"}. Graba en la nube de Zoom (plan de pago).` : e.zoom_app ? "Conecta tu cuenta de Zoom para usarlo." : "Un administrador tiene que añadir antes la app de Zoom (Calendarios › Configuración › Conexiones)."}</small></span>
          {e.zoom?.conectado
            ? <button type="button" className="ec-link mc-gris" disabled={ocupado} onClick={(ev) => { ev.preventDefault(); void quitarZoom(); }}>Desconectar</button>
            : e.zoom_app && <button type="button" className="ec-btn" disabled={ocupado} onClick={(ev) => { ev.preventDefault(); void conectarZoom(); }}>{ocupado ? "Abriendo Zoom…" : "Conectar Zoom"}</button>}
        </label>
        {e.zoom?.error && <p className="ec-err">{e.zoom.error}</p>}
        <label className={"mc-meet mc-op" + (p === "ninguna" ? " on" : "")}>
          <input type="radio" name={"video-" + token} checked={p === "ninguna"} disabled={ocupado} onChange={() => elegir("ninguna")} />
          <span className="mc-email"><b>Sin videollamada</b><small>Las llamadas se crean sin enlace (p. ej. si llamas por teléfono). No se graban.</small></span>
        </label>
      </div>
    </section>
  );
}
