"use client";
// Configuración → Conexiones: conectar desde la app cualquier herramienta (inicio de sesión con Meta/Google o clave API).
// Las claves se guardan en el servidor (mkt_credenciales) y el navegador no puede volver a leerlas.
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { siClaude, siGooglegemini, siMeta, siX, siYoutube } from "simple-icons";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "../../Contexto";
import { leerConexiones, type Conexion } from "../../embudos/datos";
import { fallo } from "../../datos/sesion";

type Campo = { k: string; t: string; ph?: string; secreto?: boolean };
type Herr = {
  k: string; t: string; grupo: string; color: string; icono?: { path: string }; letra?: string;
  trae: string[]; tipo: "oauth" | "clave"; campos?: Campo[]; ayuda?: React.ReactNode; enlace?: { t: string; url: string };
};

const HERRAMIENTAS: Herr[] = [
  { k: "meta", t: "Meta", grupo: "Redes y anuncios", color: "#0467DF", icono: siMeta, tipo: "oauth",
    trae: ["Instagram: publicaciones, comentarios, DMs y stories", "Meta Ads: gasto, CTR, clics, registros"] },
  { k: "youtube", t: "YouTube", grupo: "Redes y anuncios", color: "#FF0000", icono: siYoutube, tipo: "oauth",
    trae: ["Asistencia a cada clase en directo", "Visualizaciones y duración media vista"] },
  { k: "ghl", t: "GoHighLevel", grupo: "Captación y ventas", color: "#188BF6", letra: "HL", tipo: "clave",
    trae: ["Leads registrados (contactos con tag)", "Formularios y embudos"],
    campos: [{ k: "secreto", t: "Private Integration Token", ph: "pit-…", secreto: true }, { k: "location_id", t: "Location ID", ph: "ID de la subcuenta" }],
    ayuda: <>En GoHighLevel: <b>Settings → Private Integrations → Create new integration</b>, dale permiso de lectura de contactos y copia el token. El Location ID está en <b>Settings → Business Profile</b>.</> },
  { k: "sendflow", t: "Sendflow", grupo: "Captación y ventas", color: "#25D366", letra: "SF", tipo: "clave",
    trae: ["Clics al grupo de WhatsApp", "Entradas y salidas de los grupos"],
    campos: [{ k: "secreto", t: "Clave API", secreto: true }],
    ayuda: <>En Sendflow, busca la clave en <b>Configuración → API / Integraciones</b>.</> },
  { k: "zerochats", t: "Zerochats", grupo: "Captación y ventas", color: "#111111", letra: "Z", tipo: "clave",
    trae: ["Setter IA de DMs", "Etiquetas y pasos de cada conversación"],
    campos: [{ k: "secreto", t: "Clave API", secreto: true }] },
  { k: "gemini", t: "Gemini", grupo: "Inteligencia artificial", color: "#8E75B2", icono: siGooglegemini, tipo: "clave",
    trae: ["Ver los reels y clasificarlos (idea, gancho)", "Leer capturas de Instagram"],
    campos: [{ k: "secreto", t: "Clave API", ph: "AIza…", secreto: true }], enlace: { t: "Crear clave en Google AI Studio", url: "https://aistudio.google.com/apikey" } },
  { k: "anthropic", t: "Claude", grupo: "Inteligencia artificial", color: "#D97757", icono: siClaude, tipo: "clave",
    trae: ["Analizar conversaciones y leads", "Meter datos en la app por API"],
    campos: [{ k: "secreto", t: "Clave API", ph: "sk-ant-…", secreto: true }], enlace: { t: "Crear clave en la consola de Claude", url: "https://console.anthropic.com/settings/keys" } },
  { k: "xai", t: "Grok", grupo: "Inteligencia artificial", color: "#000000", icono: siX, tipo: "clave",
    trae: ["Usar Grok dentro de la app"],
    campos: [{ k: "secreto", t: "Clave API", ph: "xai-…", secreto: true }], enlace: { t: "Crear clave en la consola de xAI", url: "https://console.x.ai" } },
];

async function llamar(accion: string, h: string, body: Record<string, unknown>) {
  const { data, error } = await supabase().functions.invoke(`mkt-conexiones?accion=${accion}&h=${h}`, { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
    throw new Error(msg);
  }
  return data as { url?: string; falta_app?: boolean; redirect_uri?: string; app_id?: string; ok?: boolean; detalle?: string; error?: string };
}

function Logo({ h }: { h: Herr }) {
  return (
    <span className="logo" style={{ background: h.color }} aria-hidden>
      {h.icono ? <svg viewBox="0 0 24 24"><path d={h.icono.path} /></svg> : <span style={{ fontSize: h.letra!.length > 1 ? 14 : 18 }}>{h.letra}</span>}
    </span>
  );
}

export function VistaConexiones() {
  const { sesion, admin, aviso } = useMarketing();
  const qs = useSearchParams();
  const router = useRouter();
  const [cs, setCs] = useState<Conexion[] | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [app, setApp] = useState<{ h: string; redirect: string; app_id?: string } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  // Venir desde una fila de un embudo (?h=ghl): se resalta esa herramienta y se baja hasta ella.
  const pedida = qs.get("h");
  useEffect(() => {
    if (!pedida || !cs) return;
    document.getElementById(`con-${pedida}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [pedida, cs]);

  const cargar = useCallback(() => leerConexiones(sesion.empresaId).then(setCs, () => setCs([])), [sesion.empresaId]);
  useEffect(() => { cargar(); }, [cargar]);

  // Vuelta de Meta / Google.
  useEffect(() => {
    const ok = qs.get("conectado"), err = qs.get("error");
    if (ok) aviso(`${HERRAMIENTAS.find((h) => h.k === ok)?.t ?? ok} conectado`);
    if (err) aviso("No se pudo conectar: " + err);
    if (ok || err) router.replace("/configuracion/conexiones");
  }, [qs, aviso, router]);

  const probar = async (h: string) => {
    setOcupado(h);
    try { const r = await llamar("probar", h, { empresa: sesion.empresaId }); aviso(r.ok ? `${h === "meta" ? "Meta" : HERRAMIENTAS.find((x) => x.k === h)?.t}: conexión correcta` : `Error: ${r.detalle}`); }
    catch (e) { aviso("No se pudo comprobar: " + (e as Error).message); }
    setOcupado(null); cargar();
  };

  const guardar = async (herr: string, valores: Record<string, string>, probarDespues = true) => {
    const { secreto, ...datos } = valores;
    const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: sesion.empresaId, herr, secreto: secreto ?? "", datos });
    fallo(error);
    if (probarDespues && secreto) await probar(herr); else cargar();
  };

  const conectarOauth = async (h: string) => {
    setOcupado(h);
    try {
      const r = await llamar("oauth", h, { empresa: sesion.empresaId, vuelta: window.location.origin + "/configuracion/conexiones" });
      if (r.falta_app) { setApp({ h, redirect: r.redirect_uri!, app_id: r.app_id }); setOcupado(null); return; }
      if (r.url) window.location.href = r.url;
    } catch (e) { aviso("No se pudo conectar: " + (e as Error).message); setOcupado(null); }
  };

  const desconectar = async (h: string) => {
    try { await guardar(h, { secreto: "" }, false); aviso("Desconectado"); } catch (e) { aviso("No se pudo desconectar: " + (e as Error).message); }
  };

  if (!cs) return <div className="empty">Cargando conexiones…</div>;
  const grupos = [...new Set(HERRAMIENTAS.map((h) => h.grupo))];

  return (
    <>
      <h1>Conexiones</h1>
      <p className="sub">Conecta aquí las herramientas de las que la app saca datos sola. Las claves se guardan cifradas en el servidor: nadie puede volver a verlas desde la app.</p>
      {!admin && <div className="note">Solo un administrador puede conectar o desconectar herramientas.</div>}

      {app && <ConfigApp app={app} onCerrar={() => setApp(null)} onGuardar={async (v) => {
        try {
          await guardar(app.h === "meta" ? "meta_app" : "google_app", v, true);
          setApp(null);
          await conectarOauth(app.h);
        } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
      }} />}

      {grupos.map((g) => (
        <section key={g}>
          <h2>{g}</h2>
          <div className="con-lista">
            {HERRAMIENTAS.filter((h) => h.grupo === g).map((h) => {
              const c = cs.find((x) => x.herramienta === h.k);
              const est = c?.estado ?? "pendiente";
              const conectada = est === "ok";
              const pill = est === "ok" ? <span className="pill good">Conectada</span> : est === "error" ? <span className="pill bad">Con error</span>
                : est === "comprobando" ? <span className="pill warn">Comprobando…</span> : <span className="pill">Sin conectar</span>;
              return (
                <article key={h.k} id={`con-${h.k}`} className={"con-card" + (pedida === h.k ? " pedida" : "")}>
                  <div className="con-cab"><Logo h={h} /><div><b>{h.t}</b></div><span className="sp" />{pill}</div>
                  <ul>{h.trae.map((t) => <li key={t}>{t}</li>)}</ul>
                  {c?.detalle && c.detalle !== "Sin conectar" && <p className={est === "error" ? "err" : "meta"} style={{ margin: 0 }}>{c.detalle}</p>}
                  {abierta === h.k && h.tipo === "clave" ? (
                    <FormClave h={h} onCancelar={() => setAbierta(null)} onGuardar={async (v) => {
                      try { await guardar(h.k, v); setAbierta(null); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
                    }} />
                  ) : admin && (
                    <div className="acciones">
                      {h.tipo === "oauth"
                        ? <button className="btn marca" style={{ background: h.color }} type="button" disabled={ocupado === h.k} onClick={() => conectarOauth(h.k)}>
                            {ocupado === h.k ? "Abriendo…" : conectada ? `Volver a conectar ${h.t}` : `Conectar con ${h.t}`}
                          </button>
                        : <button className="btn marca" style={{ background: h.color }} type="button" onClick={() => setAbierta(h.k)}>{conectada ? "Cambiar clave" : `Conectar ${h.t}`}</button>}
                      {(c || h.k === "meta" || h.k === "gemini") && <button className="btn" type="button" disabled={ocupado === h.k} onClick={() => probar(h.k)}>Comprobar</button>}
                      {c && est !== "pendiente" && !/del servidor/.test(c.detalle) && <button className="btn ghost danger" type="button" onClick={() => desconectar(h.k)}>Desconectar</button>}
                    </div>
                  )}
                  {c && <p className="meta" style={{ margin: 0 }}>Última comprobación: {new Date(c.updated_at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}</p>}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

function FormClave({ h, onGuardar, onCancelar }: { h: Herr; onGuardar: (v: Record<string, string>) => Promise<void>; onCancelar: () => void }) {
  const [v, setV] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const completo = (h.campos ?? []).every((c) => v[c.k]?.trim());
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setEnviando(true); await onGuardar(v); setEnviando(false); }}>
      {h.ayuda && <p className="meta" style={{ margin: 0 }}>{h.ayuda}</p>}
      {h.enlace && <a className="meta" href={h.enlace.url} target="_blank" rel="noopener noreferrer">{h.enlace.t} ↗</a>}
      {(h.campos ?? []).map((c) => (
        <label key={c.k} className="meta" style={{ display: "flex", flexDirection: "column", gap: 4 }}>{c.t}
          <input type={c.secreto ? "password" : "text"} autoComplete="off" value={v[c.k] ?? ""} placeholder={c.ph} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />
        </label>
      ))}
      <div className="acciones">
        <button className="btn primary" type="submit" disabled={!completo || enviando}>{enviando ? "Comprobando…" : "Guardar y comprobar"}</button>
        <button className="btn ghost" type="button" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

/** Primera vez con Meta o Google: la app necesita su propia «app» registrada allí (se hace una sola vez). */
function ConfigApp({ app, onGuardar, onCerrar }: { app: { h: string; redirect: string; app_id?: string }; onGuardar: (v: Record<string, string>) => Promise<void>; onCerrar: () => void }) {
  const meta = app.h === "meta";
  const [v, setV] = useState<Record<string, string>>(meta ? { app_id: app.app_id ?? "" } : {});
  const [enviando, setEnviando] = useState(false);
  const campos: Campo[] = meta
    ? [{ k: "app_id", t: "App ID" }, { k: "secreto", t: "App Secret (clave secreta)", secreto: true }]
    : [{ k: "client_id", t: "ID de cliente", ph: "….apps.googleusercontent.com" }, { k: "secreto", t: "Secreto del cliente", secreto: true }];
  return (
    <section className="con-card" style={{ margin: "14px 0", maxWidth: 760 }}>
      <h3>{meta ? "Primera vez: enlaza la app de Meta" : "Primera vez: enlaza la app de Google"}<button className="btn ghost" type="button" onClick={onCerrar}>Cerrar</button></h3>
      <p className="meta" style={{ margin: 0 }}>Solo se hace una vez. Después, conectar o reconectar es un clic.</p>
      {meta ? (
        <ol className="pasos">
          <li>Abre <a href={`https://developers.facebook.com/apps/${app.app_id ?? ""}`} target="_blank" rel="noopener noreferrer">tu app de Meta (GROK BOT) ↗</a>.</li>
          <li>En <b>Configuración de la app → Básica</b> copia el <b>App Secret</b> (botón «Mostrar»).</li>
          <li>En <b>Inicio de sesión con Facebook para empresas → Configuración</b>, en «URI de redireccionamiento de OAuth válidos» pega: <code>{app.redirect}</code></li>
          <li>Pega aquí el App Secret y pulsa Guardar: te llevará a Facebook para dar permiso.</li>
        </ol>
      ) : (
        <ol className="pasos">
          <li>Abre <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">Google Cloud → Credenciales ↗</a> (crea un proyecto si no tienes).</li>
          <li>Activa <b>YouTube Data API v3</b> y <b>YouTube Analytics API</b> en «Biblioteca».</li>
          <li>En «Pantalla de consentimiento OAuth» elige Externo, y publica la app (si la dejas en prueba, Google pide reconectar cada 7 días).</li>
          <li>Crear credenciales → <b>ID de cliente de OAuth → Aplicación web</b>. En «URI de redireccionamiento autorizados» pega: <code>{app.redirect}</code></li>
          <li>Copia el ID de cliente y el secreto aquí y pulsa Guardar: te llevará a Google para elegir el canal.</li>
        </ol>
      )}
      <form onSubmit={async (e) => { e.preventDefault(); setEnviando(true); await onGuardar(v); setEnviando(false); }}>
        {campos.map((c) => (
          <label key={c.k} className="meta" style={{ display: "flex", flexDirection: "column", gap: 4 }}>{c.t}
            <input type={c.secreto ? "password" : "text"} autoComplete="off" value={v[c.k] ?? ""} placeholder={c.ph} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />
          </label>
        ))}
        <div className="acciones"><button className="btn primary" type="submit" disabled={enviando || campos.some((c) => !v[c.k]?.trim())}>{enviando ? "Guardando…" : "Guardar y conectar"}</button></div>
      </form>
    </section>
  );
}
