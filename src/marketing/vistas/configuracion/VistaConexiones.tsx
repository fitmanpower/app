"use client";
// Configuración → Conexiones: conectar desde la app cualquier herramienta (inicio de sesión con Meta/Google o clave API).
// Las claves se guardan en el servidor (mkt_credenciales) y el navegador no puede volver a leerlas.
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { siClaude, siGooglegemini, siMeta, siWhatsapp, siX, siYoutube } from "simple-icons";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "../../Contexto";
import { leerConexiones, type Conexion } from "../../embudos/datos";
import { fallo } from "../../datos/sesion";
import { RepartoIA } from "./RepartoIA";
import { WhatsappNumeros } from "./WhatsappNumeros";

type Campo = { k: string; t: string; ph?: string; secreto?: boolean; patron?: RegExp };
type Herr = {
  k: string; t: string; grupo: string; color: string; icono?: { path: string }; letra?: string;
  /** Una frase: para qué sirve en la app. */
  para: string;
  trae: string[]; tipo: "oauth" | "clave" | "panel"; campos?: Campo[];
  /** Pasos para conseguir la clave, en lenguaje sencillo. */
  pasos?: React.ReactNode[]; /** Lo que queda por hacer en su web con la clave ya guardada. */ despues?: React.ReactNode[]; abrir?: { t: string; url: string };
};

/** Donde Hotmart avisa de cada pago (función mkt-cobros). */
const URL_COBROS = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-cobros`;

const HERRAMIENTAS: Herr[] = [
  { k: "meta", t: "Meta", grupo: "Redes y anuncios", color: "#0467DF", icono: siMeta, tipo: "oauth",
    para: "Instagram y anuncios de Meta",
    trae: ["Instagram: publicaciones, comentarios, mensajes y stories", "Meta Ads: gasto, CTR, clics y registros"] },
  { k: "youtube", t: "YouTube", grupo: "Redes y anuncios", color: "#FF0000", icono: siYoutube, tipo: "oauth",
    para: "Asistencia y retención de las clases en directo",
    trae: ["Asistencia a cada clase en directo", "Visualizaciones y duración media vista"] },
  { k: "sheets", t: "Google Sheets", grupo: "Captación y ventas", color: "#0F9D58", letra: "GS", tipo: "oauth",
    para: "Métricas mientras los datos sigan en los Sheets, y apuntar los pagos en Finanzas",
    trae: ["Cuadro de mandos › CEO: crecimiento, servicio y objetivos", "Finanzas › GLOBAL: facturación, gastos y beneficio",
      "Finanzas › Ingresos: lee los pagos y añade los que se cobran en la app (no cambia ninguna fila)",
      "Setter KPI y Setter KPI IA: setting por setter", "📞 Llamadas: closing por closer (solo se lee, no se importa al CRM)"] },
  { k: "ghl", t: "GoHighLevel", grupo: "Captación y ventas", color: "#188BF6", letra: "HL", tipo: "clave",
    para: "Registros de los embudos",
    trae: ["Registros (envíos del formulario de cada embudo)", "Calendarios"],
    campos: [{ k: "secreto", t: "Token", ph: "pit-…", secreto: true, patron: /^pit-/ }, { k: "location_id", t: "Location ID", ph: "Ej.: aBcD1234…" }],
    abrir: { t: "Abrir GoHighLevel", url: "https://app.gohighlevel.com/" },
    pasos: [
      <>En GoHighLevel ve a <b>Settings → Private Integrations</b> y pulsa <b>Create new integration</b>.</>,
      <>Ponle de nombre «FitManPower app» y marca los permisos de <b>lectura</b> (formularios, contactos y calendarios).</>,
      <>Copia el <b>token</b> que empieza por <code>pit-</code> y pégalo abajo.</>,
      <>El <b>Location ID</b> está en <b>Settings → Business Profile</b>.</>,
    ] },
  { k: "sendflow", t: "Sendflow", grupo: "Captación y ventas", color: "#25D366", letra: "SF", tipo: "clave",
    para: "Grupos de WhatsApp de los webinars",
    trae: ["Clics al grupo de WhatsApp", "Entradas y salidas de los grupos"],
    campos: [{ k: "secreto", t: "Clave API", secreto: true }],
    pasos: [<>En Sendflow, entra en <b>Configuración → API / Integraciones</b>.</>, <>Copia la <b>clave API</b> y pégala abajo.</>] },
  { k: "whatsapp", t: "WhatsApp", grupo: "Captación y ventas", color: "#25D366", icono: siWhatsapp, tipo: "panel",
    para: "Avisos de las llamadas por WhatsApp (tuyo o de cada closer)",
    trae: ["Confirmaciones, recordatorios y cambios de las llamadas por WhatsApp", "Cada número por API oficial de Meta o vinculado por QR"] },
  { k: "hotmart", t: "Hotmart", grupo: "Captación y ventas", color: "#F04E23", letra: "H", tipo: "clave",
    para: "Pagos de los clientes: se marcan solos como cobrados",
    trae: ["Cada pago de Hotmart, unido a su cliente por el email o el teléfono", "Los pagos pendientes de su programa pasan a cobrados", "Devoluciones y contracargos"],
    campos: [{ k: "secreto", t: "Hottok", ph: "Pega aquí el Hottok", secreto: true }],
    abrir: { t: "Abrir Hotmart", url: "https://app.hotmart.com/tools/webhook" },
    pasos: [
      <>En Hotmart ve a <b>Herramientas → Webhook (API y notificaciones)</b> y abre la pestaña <b>Autenticación</b>.</>,
      <>Copia el <b>Hottok de verificación</b>, pégalo abajo y pulsa Conectar. Después te digo el último paso.</>,
    ],
    despues: [
      <>En <a href="https://app.hotmart.com/tools/webhook" target="_blank" rel="noopener noreferrer">Hotmart → Herramientas → Webhook ↗</a> pulsa <b>Registrar webhook</b> y ponle de nombre «FitManPower app».</>,
      <>En <b>URL para el envío de datos</b> pega: <Copiar t={URL_COBROS} /></>,
      <>Elige todos tus productos y la versión <b>2.0.0</b>. En eventos marca <b>compra aprobada</b>, <b>compra completa</b>, <b>compra reembolsada</b> y <b>chargeback</b> (si marcas todos, no pasa nada).</>,
      <>Guarda y pulsa <b>Enviar prueba</b>. Vuelve aquí y pulsa Comprobar: tiene que salir la hora del último aviso.</>,
    ] },
  { k: "slack", t: "Slack", grupo: "Captación y ventas", color: "#4A154B", letra: "#", tipo: "clave",
    para: "Avisos de llamadas agendadas y pendientes de setteo",
    trae: ["Aviso al reservar una llamada", "Aviso si alguien no cualifica (pendiente de setteo)"],
    campos: [{ k: "secreto", t: "Webhook de Slack", ph: "https://hooks.slack.com/services/…", secreto: true, patron: /^https:\/\/hooks\.slack\.com\/services\// }],
    abrir: { t: "Crear webhook en Slack", url: "https://api.slack.com/apps?new_app=1" },
    pasos: [
      <>Pulsa el botón de arriba y crea una app <b>From scratch</b> (nombre «FitManPower», tu espacio de Slack).</>,
      <>En el menú de la app entra en <b>Incoming Webhooks</b>, actívalo y pulsa <b>Add New Webhook to Workspace</b>.</>,
      <>Elige el canal de avisos (p. ej. <b>agendas-fitmanpower</b>) y copia la dirección que empieza por <code>https://hooks.slack.com/</code>.</>,
      <>Pégala abajo: enviaremos un mensaje de prueba a ese canal.</>,
    ] },
  { k: "resend", t: "Resend (emails)", grupo: "Captación y ventas", color: "#000000", letra: "R", tipo: "clave",
    para: "Emails a los leads: confirmación de la llamada y recordatorios",
    trae: ["Email de confirmación al reservar", "Recordatorios antes de la llamada (las horas se eligen en cada calendario)"],
    campos: [
      { k: "secreto", t: "API key de Resend", ph: "re_…", secreto: true, patron: /^re_/ },
      { k: "from", t: "Remitente", ph: "FitManPower <agenda@avisos.fitmanpower.com>" },
      { k: "gmail", t: "Enviar desde este Gmail (recomendado)", ph: "carlos@fitmanpower.com" },
      { k: "gmail_nombre", t: "Nombre que verá el lead", ph: "FitManPower" },
    ],
    abrir: { t: "Crear cuenta en Resend", url: "https://resend.com/signup" },
    pasos: [
      <>Crea la cuenta (gratis hasta 3.000 emails al mes).</>,
      <>Entra en <a href="https://resend.com/domains" target="_blank" rel="noopener noreferrer"><b>Domains → Add domain</b></a> y escribe <code>fitmanpower.com</code> (región Europa).</>,
      <>Resend te enseña 3 registros (MX y TXT). En <a href="https://hpanel.hostinger.com/" target="_blank" rel="noopener noreferrer">Hostinger</a> → Dominios → fitmanpower.com → <b>DNS</b>, añade cada uno tal cual. Vuelve a Resend y pulsa <b>Verify</b> (tarda unos minutos).</>,
      <>En <a href="https://resend.com/api-keys" target="_blank" rel="noopener noreferrer"><b>API Keys → Create API key</b></a> (permiso «Sending access»), copia la clave que empieza por <code>re_</code> y pégala abajo.</>,
      <>En Remitente pon el nombre y el correo desde el que saldrán, por ejemplo <code>FitManPower &lt;agenda@avisos.fitmanpower.com&gt;</code>.</>,
      <>Recomendado: en <b>Enviar desde este Gmail</b> pon el correo de una persona del equipo con su Google conectado (el tuyo). Los emails saldrán desde ese buzón (llegan mejor y las respuestas te llegan a ti); Resend queda de respaldo.</>,
    ] },
  { k: "brevo", t: "Brevo (emails)", grupo: "Captación y ventas", color: "#0B996E", letra: "B", tipo: "clave",
    para: "Gestor de envíos para los emails de calendarios, automatizaciones y formularios",
    trae: ["Emails de avisos y automatizaciones cuando eliges «Brevo» o «Gestor de envíos»"],
    campos: [{ k: "secreto", t: "API key de Brevo", ph: "xkeysib-…", secreto: true, patron: /^xkeysib-/ }, { k: "from", t: "Remitente (verificado en Brevo)", ph: "FitManPower <agenda@tudominio.com>" }],
    abrir: { t: "Abrir Brevo", url: "https://app.brevo.com/settings/keys/api" },
    pasos: [<>En Brevo ve a <b>SMTP y API → Claves API</b> y crea una.</>, <>En <b>Remitentes y dominios</b> verifica el correo o el dominio desde el que vas a enviar.</>, <>Pega abajo la clave y el remitente.</>] },
  { k: "sendgrid", t: "SendGrid (emails)", grupo: "Captación y ventas", color: "#1A82E2", letra: "SG", tipo: "clave",
    para: "Gestor de envíos para los emails de calendarios, automatizaciones y formularios",
    trae: ["Emails de avisos y automatizaciones cuando eliges «SendGrid» o «Gestor de envíos»"],
    campos: [{ k: "secreto", t: "API key de SendGrid", ph: "SG.…", secreto: true, patron: /^SG\./ }, { k: "from", t: "Remitente (verificado en SendGrid)", ph: "FitManPower <agenda@tudominio.com>" }],
    abrir: { t: "Abrir SendGrid", url: "https://app.sendgrid.com/settings/api_keys" },
    pasos: [<>En SendGrid ve a <b>Settings → API Keys</b> y crea una con permiso <b>Mail Send</b>.</>, <>En <b>Sender Authentication</b> verifica tu dominio o el remitente.</>, <>Pega abajo la clave y el remitente.</>] },
  { k: "mailgun", t: "Mailgun (emails)", grupo: "Captación y ventas", color: "#F06B66", letra: "MG", tipo: "clave",
    para: "Gestor de envíos para los emails de calendarios, automatizaciones y formularios",
    trae: ["Emails de avisos y automatizaciones cuando eliges «Mailgun» o «Gestor de envíos»"],
    campos: [{ k: "secreto", t: "API key de Mailgun", secreto: true }, { k: "from", t: "Remitente", ph: "FitManPower <agenda@mg.tudominio.com>" }, { k: "dominio", t: "Dominio de envío", ph: "mg.tudominio.com" }, { k: "region", t: "Región (eu o us)", ph: "eu" }],
    abrir: { t: "Abrir Mailgun", url: "https://app.mailgun.com/settings/api_security" },
    pasos: [<>En Mailgun ve a <b>API Security</b> y copia una clave privada.</>, <>Pon el dominio verificado desde el que envías y la región de tu cuenta (eu o us).</>] },
  { k: "postmark", t: "Postmark (emails)", grupo: "Captación y ventas", color: "#FFDE00", letra: "P", tipo: "clave",
    para: "Gestor de envíos para los emails de calendarios, automatizaciones y formularios",
    trae: ["Emails de avisos y automatizaciones cuando eliges «Postmark» o «Gestor de envíos»"],
    campos: [{ k: "secreto", t: "Server API token", secreto: true }, { k: "from", t: "Remitente (firma verificada)", ph: "FitManPower <agenda@tudominio.com>" }],
    abrir: { t: "Abrir Postmark", url: "https://account.postmarkapp.com/servers" },
    pasos: [<>En Postmark entra en tu servidor → <b>API Tokens</b> y copia el <b>Server API token</b>.</>, <>En <b>Sender Signatures</b> verifica el remitente o el dominio.</>] },
  { k: "zerochats", t: "Zerochats", grupo: "Captación y ventas", color: "#111111", letra: "Z", tipo: "clave",
    para: "Setter IA de mensajes",
    trae: ["Setter IA de mensajes directos", "Etiquetas y pasos de cada conversación"],
    campos: [{ k: "secreto", t: "Clave API", secreto: true }],
    pasos: [<>En Zerochats, busca <b>API</b> en los ajustes de tu cuenta.</>, <>Copia la <b>clave API</b> y pégala abajo.</>] },
  { k: "groq", t: "Groq", grupo: "Inteligencia artificial", color: "#F55036", letra: "gq", tipo: "clave",
    para: "Opcional: reserva de Gemini",
    trae: ["Reserva para transcribir audios (Whisper)", "Reserva para resumir y para el asistente"],
    campos: [{ k: "secreto", t: "Clave API", ph: "gsk_…", secreto: true, patron: /^gsk_/ }],
    abrir: { t: "Abrir Groq", url: "https://console.groq.com/keys" },
    pasos: [<>Pulsa el botón de arriba y crea la cuenta (puedes entrar con Google).</>,
      <>En <b>Settings → Billing</b> pasa al plan <b>Developer</b> y pon una tarjeta: el plan gratuito tiene cupo y se corta.</>,
      <>En <b>Settings → Data Controls</b> activa <b>Zero Data Retention</b>, para que Groq no guarde los audios.</>,
      <>En <b>API Keys</b> pulsa <b>Create API Key</b>, copia la clave (empieza por <code>gsk_</code>) y pégala abajo.</>] },
  { k: "gemini", t: "Gemini", grupo: "Inteligencia artificial", color: "#8E75B2", icono: siGooglegemini, tipo: "clave",
    para: "La IA principal de la app",
    trae: ["Transcribir notas de voz, grabaciones y llamadas", "Resumir, puntuar y clasificar", "Ver reels, vídeos de YouTube y capturas", "El asistente, mientras no conectes Claude"],
    campos: [{ k: "secreto", t: "Clave API", ph: "AIza…", secreto: true, patron: /^(AIza|AQ\.)/ }],
    abrir: { t: "Abrir Google AI Studio", url: "https://aistudio.google.com/apikey" },
    pasos: [<>Pulsa el botón de arriba e inicia sesión con tu cuenta de Google.</>, <>Pulsa <b>Create API key</b>.</>,
      <>En esa misma lista pulsa <b>Set up billing</b> en el proyecto de la clave: en el plan gratuito hay cupo y Google puede usar los datos para mejorar sus productos.</>, <>Copia la clave y pégala abajo.</>] },
  { k: "anthropic", t: "Claude", grupo: "Inteligencia artificial", color: "#D97757", icono: siClaude, tipo: "clave",
    para: "Opcional: asistente y roleplay más capaces",
    trae: ["Asistente de la app, roleplay y textos (Claude Opus)", "Reserva para resumir, puntuar y leer capturas (Claude Haiku)"],
    campos: [{ k: "secreto", t: "Clave API", ph: "sk-ant-…", secreto: true, patron: /^sk-ant-/ }],
    abrir: { t: "Abrir la consola de Claude", url: "https://console.anthropic.com/settings/keys" },
    pasos: [<>Pulsa el botón de arriba e inicia sesión (es una cuenta aparte de la de claude.ai).</>, <>En <b>Billing</b> añade saldo y activa la <b>recarga automática</b>, para que no se corte al gastarlo.</>,
      <>En <b>API keys</b> pulsa <b>Create Key</b>, copia la clave (empieza por <code>sk-ant-</code>) y pégala abajo.</>] },
  { k: "xai", t: "Grok", grupo: "Inteligencia artificial", color: "#000000", icono: siX, tipo: "clave",
    para: "Usar Grok dentro de la app",
    trae: ["Usar Grok dentro de la app"],
    campos: [{ k: "secreto", t: "Clave API", ph: "xai-…", secreto: true, patron: /^xai-/ }],
    abrir: { t: "Abrir la consola de xAI", url: "https://console.x.ai" },
    pasos: [<>Pulsa el botón de arriba e inicia sesión.</>, <>Entra en <b>API Keys → Create API key</b>.</>, <>Copia la clave (empieza por <code>xai-</code>) y pégala abajo.</>] },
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

function Logo({ h, g }: { h: Herr; g?: boolean }) {
  return (
    <span className={"logo" + (g ? " g" : "")} style={{ background: h.color }} aria-hidden>
      {h.icono ? <svg viewBox="0 0 24 24"><path d={h.icono.path} /></svg> : <span style={{ fontSize: h.letra!.length > 1 ? 14 : 18 }}>{h.letra}</span>}
    </span>
  );
}

type Resultado = { ok: boolean; detalle?: string };

export function VistaConexiones() {
  const { sesion, admin, aviso } = useMarketing();
  const qs = useSearchParams();
  const router = useRouter();
  const [cs, setCs] = useState<Conexion[] | null>(null);
  const [abierta, setAbierta] = useState<string | null>(qs.get("h"));
  const [buscar, setBuscar] = useState("");

  const cargar = useCallback(() => leerConexiones(sesion.empresaId).then(setCs, () => setCs([])), [sesion.empresaId]);
  useEffect(() => { cargar(); }, [cargar]);

  // Vuelta de Meta / Google.
  useEffect(() => {
    const ok = qs.get("conectado"), err = qs.get("error");
    if (ok) aviso(`✓ ${HERRAMIENTAS.find((h) => h.k === ok)?.t ?? ok} conectado`);
    if (err) aviso("No se pudo conectar: " + err);
    if (ok || err) router.replace("/configuracion/conexiones");
  }, [qs, aviso, router]);

  const probar = async (h: string): Promise<Resultado> => {
    // Hotmart no se puede preguntar: se confirma con su primer aviso.
    if (h === "hotmart") {
      const { data, error } = await supabase().rpc("mkt_hotmart_comprobar", { eid: sesion.empresaId });
      cargar();
      return error ? { ok: false, detalle: error.message } : (data as Resultado);
    }
    try { const r = await llamar("probar", h, { empresa: sesion.empresaId }); return { ok: !!r.ok, detalle: r.detalle }; }
    catch (e) { return { ok: false, detalle: (e as Error).message }; }
    finally { cargar(); }
  };
  const guardar = async (herr: string, valores: Record<string, string>) => {
    const { secreto, ...datos } = valores;
    const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: sesion.empresaId, herr, secreto: secreto ?? "", datos });
    fallo(error);
  };

  if (!cs) return <div className="empty">Cargando conexiones…</div>;
  const estado = (k: string): Conexion | undefined => {
    if (k !== "whatsapp") return cs.find((x) => x.herramienta === k);
    const wa = cs.filter((x) => x.herramienta.startsWith("wa_") && x.estado !== "pendiente");
    if (!wa.length) return undefined;
    const ok = wa.filter((x) => x.estado === "ok").length;
    return { herramienta: "whatsapp", estado: ok ? "ok" : "error", detalle: `${ok} de ${wa.length} número${wa.length === 1 ? "" : "s"} conectado${ok === 1 ? "" : "s"}`, updated_at: "" };
  };
  const q = buscar.trim().toLowerCase();
  const lista = HERRAMIENTAS.filter((h) => !q || `${h.t} ${h.para} ${h.trae.join(" ")}`.toLowerCase().includes(q));
  const conectadas = HERRAMIENTAS.filter((h) => estado(h.k)?.estado === "ok");
  const grupos = [...new Set(lista.map((h) => h.grupo))];
  const h = HERRAMIENTAS.find((x) => x.k === abierta);

  return (
    <>
      <h1>Conexiones</h1>
      <p className="sub">Pulsa una app para conectarla. La app sacará sus datos sola.</p>
      {!admin && <div className="note">Solo un administrador puede conectar o desconectar apps.</div>}

      <div className="con-top">
        <input type="search" className="con-buscar" placeholder="🔍 Busca una app…" value={buscar} onChange={(e) => setBuscar(e.target.value)} aria-label="Buscar app" />
        {conectadas.length > 0 && (
          <div className="con-ya" aria-label="Conectadas">
            <span className="meta">Conectadas:</span>
            {conectadas.map((x) => <button key={x.k} type="button" title={x.t} onClick={() => setAbierta(x.k)}><Logo h={x} /></button>)}
          </div>
        )}
      </div>

      {grupos.map((g) => (
        <section key={g}>
          <h2 className="con-grupo">{g}</h2>
          {g === "Inteligencia artificial" && !q && <RepartoIA empresa={sesion.empresaId} cs={cs} onAbrir={setAbierta} />}
          <div className="con-tiles">
            {lista.filter((x) => x.grupo === g).map((x) => {
              const est = estado(x.k)?.estado ?? "pendiente";
              return (
                <button key={x.k} type="button" className={"con-tile " + est} onClick={() => setAbierta(x.k)}>
                  <Logo h={x} />
                  <span className="txt"><b>{x.t}</b><span>{x.para}</span></span>
                  <span className={"estado " + est}>{est === "ok" ? "✓ Conectada" : est === "error" ? "⚠ Revisar" : "Conectar"}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {!lista.length && <div className="empty">No encuentro «{buscar}». Dime qué app quieres conectar y la añado.</div>}

      {h?.tipo === "panel" && (
        <div className="con-ovl" role="dialog" aria-label="WhatsApp" onMouseDown={(e) => { if (e.target === e.currentTarget) { setAbierta(null); if (qs.get("h")) router.replace("/configuracion/conexiones"); } }}>
          <div className="con-modal">
            <button type="button" className="cerrar" onClick={() => { setAbierta(null); if (qs.get("h")) router.replace("/configuracion/conexiones"); }} aria-label="Cerrar">✕</button>
            <div className="con-modal-cab"><Logo h={h} g /><div><h2>{h.t}</h2><span className="meta">{h.para}</span></div></div>
            <WhatsappNumeros empresa={sesion.empresaId} admin={admin} onCambio={cargar} />
          </div>
        </div>
      )}
      {h && h.tipo !== "panel" && <Asistente key={h.k} h={h} c={estado(h.k)} admin={admin} empresa={sesion.empresaId} onCerrar={() => { setAbierta(null); if (qs.get("h")) router.replace("/configuracion/conexiones"); }}
        probar={probar} guardar={guardar} />}
    </>
  );
}

/** Ventana para conectar una app paso a paso. */
function Asistente({ h, c, admin, empresa, onCerrar, probar, guardar }: {
  h: Herr; c?: Conexion; admin: boolean; empresa: string; onCerrar: () => void;
  probar: (k: string) => Promise<Resultado>; guardar: (k: string, v: Record<string, string>) => Promise<void>;
}) {
  const conectada = c?.estado === "ok";
  const [modo, setModo] = useState<"ver" | "conectar">(conectada ? "ver" : "conectar");
  const [v, setV] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [res, setRes] = useState<Resultado | null>(null);
  const [app, setApp] = useState<{ h: string; redirect: string; app_id?: string } | null>(null);
  const servidor = !!c?.detalle && /servidor/i.test(c.detalle);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCerrar]);

  const oauth = async () => {
    setOcupado(true); setRes(null);
    try {
      const r = await llamar("oauth", h.k, { empresa, vuelta: window.location.origin + "/configuracion/conexiones" });
      if (r.falta_app) { setApp({ h: h.k, redirect: r.redirect_uri!, app_id: r.app_id }); setOcupado(false); return; }
      if (r.url) window.location.href = r.url;
    } catch (e) { setRes({ ok: false, detalle: (e as Error).message }); setOcupado(false); }
  };
  const conectarClave = async () => {
    setOcupado(true); setRes(null);
    try {
      const limpio = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]));
      await guardar(h.k, limpio);
      const r = await probar(h.k);
      setRes(r);
      if (r.ok) setModo("ver");
    } catch (e) { setRes({ ok: false, detalle: (e as Error).message }); }
    setOcupado(false);
  };
  const comprobar = async () => { setOcupado(true); setRes(await probar(h.k)); setOcupado(false); };
  const desconectar = async () => {
    setOcupado(true);
    try { await guardar(h.k, { secreto: "" }); onCerrar(); } catch (e) { setRes({ ok: false, detalle: (e as Error).message }); setOcupado(false); }
  };
  const avisoFormato = (h.campos ?? []).find((f) => f.patron && v[f.k]?.trim() && !f.patron.test(v[f.k].trim()));
  const completo = (h.campos ?? []).every((f) => v[f.k]?.trim());

  return (
    <div className="con-ovl" role="dialog" aria-label={`Conectar ${h.t}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="con-modal">
        <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">✕</button>
        <div className="con-modal-cab"><Logo h={h} g /><div><h2>{h.t}</h2><span className="meta">{h.para}</span></div></div>

        {res && <p className={res.ok ? "con-ok" : "con-mal"}>{res.ok ? (h.k === "hotmart" ? "✓ Clave guardada." : "✓ Conectado y funcionando.") : "No ha funcionado: " + (res.detalle ?? "revisa los datos")}</p>}

        {modo === "ver" ? (
          <>
            <p className="con-ok-grande">✓ Conectada</p>
            {c?.detalle && <p className="meta">{c.detalle}</p>}
            {admin && h.despues && !/^Último aviso/.test(c?.detalle ?? "") && <div className="con-pasos"><p><b>Falta un paso en {h.t}:</b></p><ol className="pasos">{h.despues.map((p, i) => <li key={i}>{p}</li>)}</ol></div>}
            <p className="meta" style={{ marginBottom: 4 }}>La app ya trae de aquí:</p>
            <ul className="con-trae">{h.trae.map((t) => <li key={t}>{t}</li>)}</ul>
            {admin && (
              <div className="acciones">
                <button className="btn" type="button" disabled={ocupado} onClick={comprobar}>{ocupado ? "Comprobando…" : "Comprobar"}</button>
                <button className="btn ghost" type="button" onClick={() => { setRes(null); setModo("conectar"); }}>{h.tipo === "oauth" ? "Conectar otra cuenta" : "Cambiar clave"}</button>
                {!servidor && <button className="btn ghost danger" type="button" disabled={ocupado} onClick={desconectar}>Desconectar</button>}
              </div>
            )}
          </>
        ) : !admin ? (
          <p className="meta">Pide a un administrador que la conecte.</p>
        ) : h.tipo === "oauth" ? (
          app ? <ConfigApp app={app} onCerrar={() => setApp(null)} onGuardar={async (x) => {
            try { await guardar(app.h === "meta" ? "meta_app" : "google_app", x); setApp(null); await oauth(); }
            catch (e) { setRes({ ok: false, detalle: (e as Error).message }); }
          }} /> : (
            <>
              <p>Pulsa el botón, inicia sesión con tu cuenta de {h.k === "youtube" ? "Google y elige el canal" : h.k === "sheets" ? "Google (la que tiene los Sheets)" : h.t} y acepta los permisos. Vuelves aquí solo.</p>
              <ul className="con-trae">{h.trae.map((t) => <li key={t}>{t}</li>)}</ul>
              <button className="btn marca grande" style={{ background: h.color }} type="button" disabled={ocupado} onClick={oauth}>
                {ocupado ? "Abriendo…" : `Continuar con ${h.k === "youtube" || h.k === "sheets" ? "Google" : h.t}`}
              </button>
            </>
          )
        ) : (
          <form className="con-pasos" onSubmit={(e) => { e.preventDefault(); if (completo) void conectarClave(); }}>
            {h.abrir && <a className="btn marca grande" style={{ background: h.color }} href={h.abrir.url} target="_blank" rel="noopener noreferrer">{h.abrir.t} ↗</a>}
            {h.pasos && <ol className="pasos">{h.pasos.map((p, i) => <li key={i}>{p}</li>)}</ol>}
            {(h.campos ?? []).map((f, i) => (
              <label key={f.k}>{f.t}
                <input type={f.secreto ? "password" : "text"} autoComplete="off" autoFocus={i === 0} value={v[f.k] ?? ""} placeholder={f.ph ?? "Pega aquí"}
                  onChange={(e) => setV({ ...v, [f.k]: e.target.value })} />
              </label>
            ))}
            {avisoFormato && <p className="meta">Ojo: normalmente {avisoFormato.t.toLowerCase()} empieza por «{avisoFormato.ph?.replace("…", "")}». Comprueba que la has copiado entera.</p>}
            <button className="btn primary grande" type="submit" disabled={!completo || ocupado}>{ocupado ? "Conectando…" : "Conectar"}</button>
            <p className="meta">🔒 Se guarda cifrada en el servidor: nadie puede volver a verla desde la app.</p>
          </form>
        )}
      </div>
    </div>
  );
}

/** Primera vez con Meta o Google: la app necesita su propia «app» registrada allí (se hace una sola vez). */
function ConfigApp({ app, onGuardar, onCerrar }: { app: { h: string; redirect: string; app_id?: string }; onGuardar: (v: Record<string, string>) => Promise<void>; onCerrar: () => void }) {
  const meta = app.h === "meta";
  const [v, setV] = useState<Record<string, string>>(meta ? { app_id: app.app_id ?? "" } : {});
  const [enviando, setEnviando] = useState(false);
  const campos: Campo[] = meta
    ? [{ k: "app_id", t: "App ID" }, { k: "secreto", t: "App Secret (clave secreta)", secreto: true }]
    : [{ k: "client_id", t: "ID de cliente", ph: "….apps.googleusercontent.com" }, { k: "secreto", t: "Secreto del cliente", ph: "GOCSPX-…", secreto: true }];
  const malFormato = meta ? null
    : v.client_id?.trim() && !/\.apps\.googleusercontent\.com$/.test(v.client_id.trim()) ? "El ID de cliente acaba en «.apps.googleusercontent.com». Parece que se ha rellenado otra cosa (¿tu email?)."
    : v.secreto?.trim() && !/^GOCSPX-/.test(v.secreto.trim()) ? "El secreto del cliente empieza por «GOCSPX-». No pongas aquí tu contraseña de Google."
    : null;
  return (
    <section className="con-pasos">
      <h3>{meta ? "Solo la primera vez: enlaza la app de Meta" : "Solo la primera vez: enlaza la app de Google"} <button className="btn ghost" type="button" onClick={onCerrar}>Volver</button></h3>
      <p className="meta" style={{ margin: 0 }}>Solo se hace una vez. Después, conectar o reconectar es un clic.</p>
      {meta ? (
        <ol className="pasos">
          <li>Abre <a href={`https://developers.facebook.com/apps/${app.app_id ?? ""}`} target="_blank" rel="noopener noreferrer">tu app de Meta (GROK BOT) ↗</a>.</li>
          <li>En <b>Configuración de la app → Básica</b> copia el <b>App Secret</b> (botón «Mostrar»).</li>
          <li>En <b>Inicio de sesión con Facebook para empresas → Configuración</b>, en «URI de redireccionamiento de OAuth válidos» pega: <Copiar t={app.redirect} /></li>
          <li>Pega aquí el App Secret y pulsa Guardar: te llevará a Facebook para dar permiso.</li>
        </ol>
      ) : (
        <ol className="pasos">
          <li>Abre <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">Google Cloud → Credenciales ↗</a> (crea un proyecto si no tienes).</li>
          <li>Activa en «Biblioteca» <b>Google Calendar API</b>, <b>YouTube Data API v3</b> y <b>YouTube Analytics API</b>.</li>
          <li>En «Pantalla de consentimiento OAuth» elige Externo, y publica la app (si la dejas en prueba, Google pide reconectar cada 7 días).</li>
          <li>Crear credenciales → <b>ID de cliente de OAuth → Aplicación web</b>. En «URI de redireccionamiento autorizados» pega: <Copiar t={app.redirect} /></li>
          <li>Copia el <b>ID de cliente</b> (acaba en <code>.apps.googleusercontent.com</code>, no es tu email) y el <b>secreto del cliente</b> (empieza por <code>GOCSPX-</code>, no es tu contraseña) y pulsa Guardar.</li>
        </ol>
      )}
      <form autoComplete="off" onSubmit={async (e) => { e.preventDefault(); if (malFormato) return; setEnviando(true); await onGuardar(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]))); setEnviando(false); }}>
        {campos.map((c) => (
          <label key={c.k} className="meta" style={{ display: "flex", flexDirection: "column", gap: 4 }}>{c.t}
            {/* type=text + clase que oculta: así Chrome no rellena tu email y tu contraseña aquí */}
            <input type="text" name={`cfg-${app.h}-${c.k}`} className={c.secreto ? "oculto-txt" : undefined} autoComplete="off" data-lpignore="true" data-1p-ignore="true" spellCheck={false}
              value={v[c.k] ?? ""} placeholder={c.ph} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />
          </label>
        ))}
        {malFormato && <p className="err">{malFormato}</p>}
        <div className="acciones"><button className="btn primary" type="submit" disabled={enviando || !!malFormato || campos.some((c) => !v[c.k]?.trim())}>{enviando ? "Guardando…" : "Guardar y conectar"}</button></div>
      </form>
    </section>
  );
}

function Copiar({ t }: { t: string }) {
  const [ok, setOk] = useState(false);
  return (
    <span className="copiar"><code>{t}</code>
      <button type="button" className="btn ghost" onClick={() => { void navigator.clipboard?.writeText(t); setOk(true); setTimeout(() => setOk(false), 1500); }}>{ok ? "✓ Copiado" : "Copiar"}</button>
    </span>
  );
}
