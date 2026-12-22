"use client";
// Conexión con Amazon SES paso a paso, dominio, calentamiento y salud de los envíos.
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerDias, llamar, nf, pct, type Ajustes, type Dia, type Estado } from "./datos";

const DESCRIPCION = "We send newsletters and webinar invitations to people who signed up through our own registration forms and agreed to receive our emails. We do not buy or rent lists. Every email includes a one-click unsubscribe link and our postal address. We receive bounce and complaint notifications through SNS and stop emailing those addresses immediately. Sending stops automatically if bounces or complaints rise. We will start with about 200 emails a day and increase gradually up to about 10,000 a day.";

export function Entregabilidad({ alCambiar }: { alCambiar: () => void }) {
  const { sesion, admin, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [e, setE] = useState<Estado | null>(null);
  const [dias, setDias] = useState<Dia[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const comprobar = useCallback(() => Promise.all([llamar<Estado>("estado", eid), leerDias(eid)]).then(([x, d]) => { setE(x); setDias(d); setError(null); }, (x) => setError((x as Error).message)), [eid]);
  useEffect(() => { void comprobar(); }, [comprobar]);
  const hacer = async (accion: string, cuerpo: object, ok: string) => {
    setOcupado(true);
    try { setE(await llamar<Estado>(accion, eid, cuerpo)); aviso(ok); alCambiar(); } catch (x) { aviso((x as Error).message); }
    setOcupado(false);
  };
  if (error && !e) return <div className="em-alerta mal">{error} <button type="button" className="btn mini" onClick={() => comprobar()}>Reintentar</button></div>;
  if (!e) return <p className="em-mut">Comprobando con Amazon…</p>;
  const a = e.ajustes, s = a.ses ?? {}, dnsOk = e.dns.length > 0 && e.dns.every((d) => d.ok);
  const pasos = [e.conectado, !!a.dominio && !!a.remitente && !!a.direccion && a.avisos_ok, dnsOk, !!s.produccion];
  const p = { admin, ocupado };
  return (
    <section className="em-pasos">
      <div className="em-fila"><b>{a.listo ? "✅ Todo listo para enviar" : `${pasos.filter(Boolean).length} de 4 pasos hechos`}</b><span className="sp" />
        <button type="button" className="btn mini" disabled={ocupado} onClick={async () => { setOcupado(true); await comprobar(); alCambiar(); setOcupado(false); }}>{ocupado ? "Comprobando…" : "↻ Comprobar ahora"}</button></div>
      {error && <div className="em-alerta mal">{error}</div>}
      {!admin && <p className="em-mut">Solo un administrador puede cambiar esta parte.</p>}
      <Paso n={1} t="Conectar tu cuenta de Amazon" ok={pasos[0]}><Clave {...p} conectado={e.conectado} region={s.region} guardar={(c) => hacer("conectar", c, "Amazon conectado")} /></Paso>
      <Paso n={2} t="Remitente y subdominio" ok={pasos[1]} espera={!pasos[0]}><Remitente key={JSON.stringify([a.dominio, a.objetivo, a.remitente])} {...p} a={a} guardar={(c) => hacer("configurar", c, "Guardado y preparado en Amazon")} />
        {a.dominio && !a.avisos_ok && <p className="em-mut">Amazon aún no ha confirmado el canal de avisos de rebotes. Pulsa «Comprobar ahora» en un minuto; si sigue igual, vuelve a guardar.</p>}</Paso>
      <Paso n={3} t="Registros DNS en Hostinger" ok={pasos[2]} espera={!e.dns.length}>
        <p>En <a href="https://hpanel.hostinger.com/" target="_blank" rel="noopener noreferrer">Hostinger</a> › Dominios › fitmanpower.com › DNS, añade cada uno. Suelen tardar entre unos minutos y unas horas.</p>
        <div className="em-scroll"><table className="em-tabla em-dns"><thead><tr><th /><th>Tipo</th><th>Nombre</th><th>Valor</th></tr></thead><tbody>
          {e.dns.map((d) => { const corto = d.nombre.split(".").slice(0, -2).join("."); return <tr key={d.tipo + d.nombre}>
            <td>{d.ok ? "✅" : "🟡"}</td><td>{d.tipo}{d.prioridad !== undefined && <small>prioridad {d.prioridad}</small>}</td><td><Copiar t={corto} /></td><td><Copiar t={d.valor} /></td></tr>; })}
        </tbody></table></div>
      </Paso>
      <Paso n={4} t="Permiso de Amazon para enviar a cualquiera" ok={pasos[3]} espera={!pasos[2]}>
        <Produccion {...p} revision={s.revision ?? null} pedir={(c) => hacer("produccion", c, "Solicitud enviada a Amazon")} />
      </Paso>
      {s.plan === "ESSENTIALS" && <div className="em-alerta">Tu cuenta de Amazon está en el plan Essentials (0,16 $ por cada 1.000 emails). En la consola de SES puedes pasar a «À la carte», que cuesta 0,10 $ por cada 1.000 y basta para esto.</div>}
      <Salud a={a} dias={dias} />
    </section>
  );
}

function Paso({ n, t, ok, espera, children }: { n: number; t: string; ok: boolean; espera?: boolean; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const ver = !espera && (abierto ?? !ok);
  return <div className="em-paso">
    <button type="button" className="em-paso-t" aria-expanded={ver} disabled={espera} onClick={() => setAbierto(!ver)}><span aria-hidden>{ok ? "✅" : espera ? "🔒" : "🟡"}</span><b>{n}. {t}</b></button>
    {ver && <div className="em-paso-c">{children}</div>}
  </div>;
}
function Copiar({ t }: { t: string }) {
  const { aviso } = useMarketing();
  return <button type="button" className="em-copiar" title="Copiar" onClick={() => navigator.clipboard.writeText(t).then(() => aviso("Copiado"), () => aviso("No se pudo copiar"))}><code>{t}</code> ⧉</button>;
}

type P = { admin: boolean; ocupado: boolean };
function Clave({ admin, ocupado, conectado, region, guardar }: P & { conectado: boolean; region?: string; guardar: (c: object) => void }) {
  const [k, setK] = useState(""), [s, setS] = useState(""), [r, setR] = useState(region ?? "eu-west-1");
  return <form onSubmit={(e) => { e.preventDefault(); guardar({ access_key: k.trim(), secreto: s.trim(), region: r }); setS(""); }}>
    <ol>
      <li>Crea la cuenta en <a href="https://aws.amazon.com/es/" target="_blank" rel="noopener noreferrer">aws.amazon.com</a>. Pide una tarjeta y verificar el teléfono.</li>
      <li>En <a href="https://console.aws.amazon.com/iam/home#/users/create" target="_blank" rel="noopener noreferrer">IAM › Crear usuario</a>, ponle de nombre <code>app-emails</code>, elige «Adjuntar políticas directamente» y marca <code>AmazonSESFullAccess</code> y <code>AmazonSNSFullAccess</code>.</li>
      <li>Abre ese usuario › Credenciales de seguridad › Crear clave de acceso › «Aplicación fuera de AWS». Copia las dos claves aquí.</li>
    </ol>
    {conectado && <p className="em-mut">Ya hay una clave guardada ({region}). Rellena esto solo si quieres cambiarla.</p>}
    <div className="em-dos">
      <label>Access key<input value={k} onChange={(e) => setK(e.target.value)} placeholder="AKIA…" autoComplete="off" disabled={!admin} /></label>
      <label>Secret access key<input type="password" value={s} onChange={(e) => setS(e.target.value)} autoComplete="new-password" disabled={!admin} /></label>
      <label>Región<select value={r} onChange={(e) => setR(e.target.value)} disabled={!admin}><option value="eu-west-1">Irlanda (recomendada)</option><option value="eu-south-2">España</option><option value="eu-west-3">París</option><option value="eu-central-1">Fráncfort</option><option value="us-east-1">Virginia (EE. UU.)</option></select></label>
    </div>
    <button className="btn primary" disabled={!admin || ocupado || !k || !s}>{ocupado ? "Comprobando…" : "Conectar"}</button>
  </form>;
}

function Remitente({ admin, ocupado, a, guardar }: P & { a: Ajustes; guardar: (c: object) => void }) {
  const [f, setF] = useState({ dominio: a.dominio ?? "news.fitmanpower.com", usuario: a.usuario || "hola", remitente: a.remitente, responder_a: a.responder_a ?? "", direccion: a.direccion, objetivo: a.objetivo, calentar: a.calentar, hora_desde: a.hora_desde, hora_hasta: a.hora_hasta });
  const c = (k: keyof typeof f, tipo = "text") => ({ type: tipo, value: String(f[k]), disabled: !admin, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: tipo === "number" ? Number(e.target.value) : e.target.value }) });
  return <form onSubmit={(e) => { e.preventDefault(); guardar(f); }}>
    <div className="em-dos">
      <label>Nombre que verán<input {...c("remitente")} maxLength={40} placeholder="Carlos de FitManPower" required /></label>
      <label>Delante de la @<input {...c("usuario")} required /></label>
      <label>Subdominio solo para esto<input {...c("dominio")} required /></label>
      <label>Las respuestas llegan a<input {...c("responder_a", "email")} placeholder="tu correo de siempre" /></label>
      <label className="todo">Empresa y dirección postal (sale en el pie; es obligatorio)<input {...c("direccion")} required /></label>
      <label>Objetivo de emails al día<input {...c("objetivo", "number")} min={50} /></label>
      <label>Enviar desde las<input {...c("hora_desde", "number")} min={0} max={23} /></label>
      <label>hasta las (hora de Madrid)<input {...c("hora_hasta", "number")} min={1} max={24} /></label>
    </div>
    <label className="em-check"><input type="checkbox" checked={f.calentar} disabled={!admin} onChange={(e) => setF({ ...f, calentar: e.target.checked })} />Subir el volumen poco a poco (muy recomendado)</label>
    {!f.calentar && <div className="em-alerta mal">Mandar miles de emails de golpe desde un subdominio nuevo casi siempre acaba en spam.</div>}
    <button className="btn primary" disabled={!admin || ocupado}>{ocupado ? "Preparando Amazon…" : "Guardar"}</button>
  </form>;
}

function Produccion({ admin, ocupado, revision, pedir }: P & { revision: string | null; pedir: (c: object) => void }) {
  const [web, setWeb] = useState("https://fitmanpower.com"), [d, setD] = useState(DESCRIPCION);
  if (revision === "PENDING") return <p>Solicitud enviada. Amazon suele contestar en un día, al correo de tu cuenta de Amazon. Si te preguntan algo, respóndeles allí.</p>;
  return <form onSubmit={(e) => { e.preventDefault(); if (window.confirm("¿Enviar esta solicitud a Amazon en tu nombre?")) pedir({ web, descripcion: d }); }}>
    <p>Las cuentas nuevas solo pueden escribir a direcciones de prueba. Hay que pedirle a Amazon que abra la tuya.</p>
    {revision === "DENIED" && <div className="em-alerta mal">Amazon ha rechazado la solicitud. Responde al caso que te abrieron en su centro de soporte y explica cómo se apunta la gente a tu lista.</div>}
    <label>Tu web<input type="url" value={web} onChange={(e) => setWeb(e.target.value)} disabled={!admin} /></label>
    <label>Lo que le contamos a Amazon, en inglés. Léelo y cambia lo que no sea verdad.<textarea rows={7} value={d} onChange={(e) => setD(e.target.value)} disabled={!admin} /></label>
    <details><summary>Ver qué dice en español</summary><p>Enviamos boletines e invitaciones a webinars a personas que se apuntaron en nuestros formularios y aceptaron recibir nuestros emails. No compramos ni alquilamos listas. Cada email lleva un enlace de baja con un clic y nuestra dirección postal. Recibimos los avisos de rebotes y quejas por SNS y dejamos de escribir a esas direcciones al momento. Los envíos se paran solos si suben los rebotes o las quejas. Empezaremos con unos 200 emails al día y subiremos poco a poco hasta unos 10.000.</p></details>
    <button className="btn primary" disabled={!admin || ocupado}>{ocupado ? "Enviando…" : "Pedir permiso a Amazon"}</button>
  </form>;
}

function Salud({ a, dias }: { a: Ajustes; dias: Dia[] }) {
  const t = dias.reduce((x, d) => ({ e: x.e + d.enviados, r: x.r + d.rebotes, q: x.q + d.quejas }), { e: 0, r: 0, q: 0 });
  return <div className="em-caja"><h2>Salud de los envíos</h2>
    {!t.e ? <p className="em-mut">Cuando envíes, aquí verás cada día cuántos salieron, cuántos rebotaron y cuántos lo marcaron como spam.</p> : <>
      <div className="em-kpis">
        <div><b>{nf(t.e)}</b><small>enviados (últimos días)</small></div>
        <div className={t.r / t.e > 0.03 ? "mal" : ""}><b>{pct(t.r, t.e)}</b><small>rebotan · mejor menos del 2 %</small></div>
        <div className={t.q / t.e > 0.001 ? "mal" : ""}><b>{pct(t.q, t.e)}</b><small>lo marcan spam · menos del 0,1 %</small></div>
      </div>
      <div className="em-scroll"><table className="em-tabla"><thead><tr><th>Día</th><th>Enviados</th><th>Máximo del día</th><th>Rebotes</th><th>Spam</th></tr></thead><tbody>
        {dias.map((d) => <tr key={d.dia}><td>{new Date(d.dia + "T12:00").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })}</td><td>{nf(d.enviados)}</td><td>{nf(d.cupo)}</td><td>{d.rebotes}</td><td>{d.quejas}</td></tr>)}</tbody></table></div></>}
    <p className="em-mut">{a.calentar ? `El máximo diario empieza en 200 y sube un 35 % cada día que vaya bien, hasta ${nf(a.objetivo)}. ` : ""}Gmail no avisa de sus quejas a Amazon: míralas en <a href="https://postmaster.google.com/" target="_blank" rel="noopener noreferrer">Google Postmaster Tools</a>, que es gratis.</p>
  </div>;
}
