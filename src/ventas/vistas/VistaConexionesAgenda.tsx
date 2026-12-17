"use client";
// Calendarios › Configuración › Conexiones.
//  1) Paso único (admin): la «app de Google» de la empresa (ID de cliente + secreto). No es YouTube.
//  2) Cada persona entra con SU usuario e inicia sesión con SU Google (MisConexiones: cuenta, calendarios, conflictos y Meet).
//  3) Estado del equipo y Slack.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { fallo } from "@/marketing/datos/sesion";
import { enlaceGoogle, leerEquipo } from "../datos";
import { MisConexiones } from "../MisConexiones";
import type { Persona } from "../logica";

type Yo = { email: string; persona: { id: string; nombre: string; token: string; google: { conectado?: boolean; email?: string } } | null };
async function llamar<T>(accion: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().functions.invoke(`mkt-conexiones?accion=${accion}`, { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
    throw new Error(msg);
  }
  return data as T;
}

export function VistaConexionesAgenda() {
  const { sesion, admin, aviso } = useMarketing();
  const [lista, setLista] = useState<Persona[] | null>(null);
  const [app, setApp] = useState<{ configurada: boolean; redirect_uri: string; client_id: string | null } | null>(null);
  const [yo, setYo] = useState<Yo | null>(null);
  const [cambiarApp, setCambiarApp] = useState(false);

  const cargar = useCallback(() => {
    const e = sesion.empresaId;
    leerEquipo(e).then(setLista, (x) => aviso("No se pudo leer el equipo: " + x.message));
    llamar<typeof app>("google_app_estado", { empresa: e }).then(setApp, (x) => aviso(x.message));
    llamar<Yo>("gcal_yo", { empresa: e }).then(setYo, () => setYo({ email: "", persona: null }));
  }, [sesion.empresaId, aviso]);
  useEffect(() => { cargar(); }, [cargar]);

  // Vuelta de Google.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("conectado")) aviso("✓ Google Calendar conectado");
    if (q.get("error")) aviso("No se pudo conectar: " + q.get("error"));
    if (q.get("conectado") || q.get("error")) window.history.replaceState(null, "", window.location.pathname);
  }, [aviso]);

  const copiar = async (p: Persona) => {
    try { await navigator.clipboard.writeText(enlaceGoogle(p)); aviso(`Enlace copiado: envíaselo a ${p.nombre}`); }
    catch { window.prompt("Copia este enlace y envíaselo:", enlaceGoogle(p)); }
  };

  return (
    <div className="gcx">
      {app && (!app.configurada || cambiarApp) && admin && (
        <AppGoogle redirect={app.redirect_uri} onCerrar={app.configurada ? () => setCambiarApp(false) : undefined}
          onGuardar={async (v) => {
            const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: sesion.empresaId, herr: "google_app", secreto: v.secreto, datos: { client_id: v.client_id } });
            fallo(error); aviso("App de Google guardada"); setCambiarApp(false); cargar();
          }} />
      )}
      {app && !app.configurada && !admin && <div className="gd-card"><p className="meta">Un administrador tiene que conectar primero la app de Google de la empresa.</p></div>}

      {app?.configurada && (
        <div className="gd-card">
          <h3>Mis conexiones</h3>
          <p className="ge-sub-t">Como en GHL: inicia sesión con tu Google, elige dónde se apuntan tus llamadas, qué cuenta como ocupado y si llevan Google Meet.</p>
          {!yo ? <p className="meta">Cargando…</p> : yo.persona ? (
            <MisConexiones token={yo.persona.token} nombrePersona={yo.persona.nombre} onAviso={aviso} onCambio={cargar} />
          ) : (
            <p className="meta">Tu usuario ({yo.email || "sin email"}) no está en el equipo de ventas. {admin ? "Añádete en Disponibilidad con ese mismo email." : "Pide a un administrador que te añada en Disponibilidad con ese email."}</p>
          )}
        </div>
      )}

      {admin && lista && (
        <div className="gd-card">
          <h3>Equipo</h3>
          <p className="ge-sub-t">Cada persona entra con su usuario y pulsa «Iniciar sesión con Google» en esta misma pantalla (o en Mi agenda). Si alguien no tiene usuario, envíale su enlace: abre una página donde solo tiene que iniciar sesión con Google.</p>
          <div className="gc-con">
            {lista.filter((p) => p.activo).map((p) => (
              <div key={p.id} className="gc-con-fila">
                <span className="ge-ini">{p.nombre.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
                <span className="gc-con-n"><b>{p.nombre}</b><small>{p.email || "sin email: añádelo en Disponibilidad"}{p.user_id ? " · tiene usuario" : ""}</small></span>
                {p.google?.conectado ? <span className="pill good">✓ {p.google.email}</span> : <span className="pill warn">Sin conectar</span>}
                {!p.google?.conectado && <button type="button" className="btn ghost" onClick={() => copiar(p)}>🔗 Copiar enlace</button>}
              </div>
            ))}
          </div>
          {app?.configurada && !cambiarApp && <details className="gcx-avanzado"><summary>Ajustes técnicos (solo administrador)</summary>
            <p className="meta">La app de Google de la empresa ya está creada ({app.client_id}). Es lo que permite el «Iniciar sesión con Google» de todos: nadie más tiene que tocar claves. Solo cámbiala si creas otra app en Google Cloud. <button type="button" className="ge-mas" onClick={() => setCambiarApp(true)}>Cambiar</button></p></details>}
        </div>
      )}

      {admin && <AppZoom />}

      <div className="gd-card">
        <h3>Avisos al equipo</h3>
        <p className="ge-sub-t">Cada reserva (y cada lead que hay que settear) llega a Slack con el formulario completo y el origen.</p>
        <Link className="btn" href="/configuracion/conexiones?h=slack">Configurar Slack</Link>
      </div>
    </div>
  );
}

function AppGoogle({ redirect, onGuardar, onCerrar }: { redirect: string; onGuardar: (v: { client_id: string; secreto: string }) => Promise<void>; onCerrar?: () => void }) {
  const [v, setV] = useState({ client_id: "", secreto: "" });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = v.client_id.trim(), s = v.secreto.trim();
  const mal = c && !/\.apps\.googleusercontent\.com$/.test(c) ? "El ID de cliente acaba en «.apps.googleusercontent.com» (no es tu email)."
    : s && !/^GOCSPX-/.test(s) ? "El secreto del cliente empieza por «GOCSPX-» (no es tu contraseña de Google)." : null;
  const copiar = (t: string) => { void navigator.clipboard?.writeText(t); };
  return (
    <div className="gd-card">
      <h3>Paso único: conectar Google a la app {onCerrar && <button type="button" className="ge-mas" onClick={onCerrar}>Cancelar</button>}</h3>
      <p className="ge-sub-t">Esto lo hace un administrador una sola vez para toda la empresa. Después, cada persona conecta su propio correo con un clic.</p>
      <ol className="gcx-pasos">
        <li>Abre <a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noopener noreferrer">Google Cloud → Google Calendar API ↗</a> y pulsa <b>Habilitar</b> (crea un proyecto si te lo pide).</li>
        <li>En <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener noreferrer">Pantalla de consentimiento / Google Auth Platform ↗</a>: tipo <b>Externo</b>, pon un nombre (FitManPower) y tu email, y en «Público» pulsa <b>Publicar app</b>. Si se queda «en prueba», Google desconecta a todos cada 7 días.</li>
        <li>En <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">Credenciales ↗</a> → <b>Crear credenciales → ID de cliente de OAuth → Aplicación web</b>. En «URI de redireccionamiento autorizados» pega:
          <span className="copiar"><code>{redirect}</code><button type="button" className="btn ghost" onClick={() => copiar(redirect)}>Copiar</button></span></li>
        <li>Google te enseña el <b>ID de cliente</b> y el <b>Secreto del cliente</b>. Pégalos aquí:</li>
      </ol>
      <form autoComplete="off" className="gcx-form" onSubmit={async (e) => {
        e.preventDefault(); if (mal || !c || !s) return;
        setEnviando(true); setError(null);
        try { await onGuardar({ client_id: c, secreto: s }); } catch (x) { setError((x as Error).message); }
        setEnviando(false);
      }}>
        <label className="ge-campo">ID de cliente<input type="text" name="gapp-id" autoComplete="off" data-lpignore="true" data-1p-ignore="true" spellCheck={false} placeholder="123456-abc.apps.googleusercontent.com" value={v.client_id} onChange={(e) => setV({ ...v, client_id: e.target.value })} /></label>
        <label className="ge-campo">Secreto del cliente<input type="text" name="gapp-sec" className="oculto-txt" autoComplete="off" data-lpignore="true" data-1p-ignore="true" spellCheck={false} placeholder="GOCSPX-…" value={v.secreto} onChange={(e) => setV({ ...v, secreto: e.target.value })} /></label>
        {mal && <p className="err">{mal}</p>}
        {error && <p className="err">{error}</p>}
        <button type="submit" className="gl-nuevo" disabled={enviando || !!mal || !c || !s}>{enviando ? "Guardando…" : "Guardar"}</button>
      </form>
    </div>
  );
}

/** App de Zoom de la empresa (solo si alguien va a usar Zoom): con ella cada persona conecta su Zoom en un clic. */
function AppZoom() {
  const { sesion, aviso } = useMarketing();
  const [e, setE] = useState<{ configurada: boolean; client_id: string | null; redirect_uri: string } | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [v, setV] = useState({ client_id: "", secreto: "" });
  const [enviando, setEnviando] = useState(false);
  const leer = useCallback(() => {
    supabase().functions.invoke("mkt-grabaciones?accion=zoom_app_estado", { body: { empresa: sesion.empresaId } })
      .then((r) => setE((r.data as typeof e) ?? null), () => setE(null));
  }, [sesion.empresaId]);
  useEffect(() => { leer(); }, [leer]);
  if (!e) return null;
  const copiar = (t: string) => { void navigator.clipboard?.writeText(t); aviso("Copiado"); };
  return (
    <div className="gd-card">
      <h3>Zoom (opcional)</h3>
      {e.configurada && !abierto ? (
        <p className="meta">✓ App de Zoom añadida ({e.client_id}). Quien quiera usar Zoom lo elige en sus conexiones (paso 4 · Videollamada) y pulsa «Conectar Zoom». <button type="button" className="ge-mas" onClick={() => setAbierto(true)}>Cambiar</button></p>
      ) : !abierto ? (
        <p className="meta">Por defecto las llamadas van con Google Meet. Si alguien del equipo prefiere Zoom, añade aquí una vez la app de Zoom de la empresa. <button type="button" className="ge-mas" onClick={() => setAbierto(true)}>Añadir Zoom</button></p>
      ) : (
        <>
          <ol className="gcx-pasos">
            <li>Entra en <a href="https://marketplace.zoom.us/develop/create" target="_blank" rel="noopener noreferrer">Zoom Marketplace › Develop › Build App ↗</a> y crea una <b>General App</b> gestionada por el usuario (<i>User-managed</i>).</li>
            <li>En «OAuth Redirect URL» y en «OAuth Allow List» pega:
              <span className="copiar"><code>{e.redirect_uri}</code><button type="button" className="btn ghost" onClick={() => copiar(e.redirect_uri)}>Copiar</button></span></li>
            <li>En «Scopes» añade: <code>meeting:write:meeting</code>, <code>meeting:update:meeting</code>, <code>meeting:read:list_meetings</code>, <code>meeting:read:past_meeting</code>, <code>cloud_recording:read:list_recording_files</code>, <code>cloud_recording:read:list_user_recordings</code>, <code>user:read:user</code> y <code>user:update:settings</code> (para grabar también las reuniones instantáneas).</li>
            <li>En la cuenta de Zoom: Ajustes › Grabación › activa <b>Grabación en la nube</b> y <b>Crear transcripción de audio</b>.</li>
            <li>Copia el <b>Client ID</b> y el <b>Client Secret</b> de la app y pégalos aquí:</li>
          </ol>
          <form autoComplete="off" className="gcx-form" onSubmit={async (ev) => {
            ev.preventDefault();
            if (!v.client_id.trim() || !v.secreto.trim()) return;
            setEnviando(true);
            const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: sesion.empresaId, herr: "zoom_app", secreto: v.secreto.trim(), datos: { client_id: v.client_id.trim() } });
            setEnviando(false);
            if (error) return aviso(error.message);
            aviso("App de Zoom guardada"); setAbierto(false); setV({ client_id: "", secreto: "" }); leer();
          }}>
            <label className="ge-campo">Client ID<input type="text" autoComplete="off" data-lpignore="true" data-1p-ignore="true" spellCheck={false} value={v.client_id} onChange={(x) => setV({ ...v, client_id: x.target.value })} /></label>
            <label className="ge-campo">Client Secret<input type="text" className="oculto-txt" autoComplete="off" data-lpignore="true" data-1p-ignore="true" spellCheck={false} value={v.secreto} onChange={(x) => setV({ ...v, secreto: x.target.value })} /></label>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="submit" className="gl-nuevo" disabled={enviando || !v.client_id.trim() || !v.secreto.trim()}>{enviando ? "Guardando…" : "Guardar"}</button>
              <button type="button" className="ge-mas" onClick={() => setAbierto(false)}>Cancelar</button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
