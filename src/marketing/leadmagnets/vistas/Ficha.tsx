"use client";
// Un lead magnet: su página, sus números, los leads que ha dado y el email que reciben.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "../../Contexto";
import { borrar, borrarLead, escribir, guardar, leerHtml, leerLeads, type Carpeta, type LeadFila, type Metricas, type Pagina } from "../datos";
import { avisos, WEB } from "../logica";

type Props = { p: Pagina; m?: Metricas; carpetas: Carpeta[]; abierta: boolean; onAbrir: () => void; alCambiar: () => Promise<void>; onPedir: (cambio?: string) => Promise<void> };
type Hacer = (f: () => Promise<unknown>, hecho?: string) => Promise<void>;
const cuando = (d: string) => new Date(d).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const legible = (k: string) => { const t = k.replace(/_/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };

export function Ficha({ p, m, carpetas, abierta, onAbrir, alCambiar, onPedir }: Props) {
  const { aviso, editor } = useMarketing(), [ver, setVer] = useState<"leads" | "email" | "cambio" | "ajustes">("leads"), [yendo, setYendo] = useState(false);
  const url = `${WEB}/lm/${p.slug}`, visitas = m?.visitas ?? 0, leads = m?.leads ?? 0;
  const hacer: Hacer = async (f, hecho = "") => { setYendo(true); try { await f(); await alCambiar(); if (hecho) aviso(hecho); } catch (e) { aviso((e as Error).message); } setYendo(false); };
  // La página se lee solo para avisar de lo que le falta (pesa).
  const [faltas, setFaltas] = useState<string[]>([]);
  useEffect(() => { if (!abierta || p.estado !== "lista") return; let vivo = true; leerHtml(p.id).then((h) => { if (vivo) setFaltas(avisos(h)); }, () => {}); return () => { vivo = false; }; }, [abierta, p.id, p.estado]);
  // Claude tarda un par de minutos; pasado un rato, algo ha ido mal.
  const [ahora, setAhora] = useState(0);
  useEffect(() => { if (p.estado !== "esperando") return; const f = () => setAhora(Date.now()); f(); const t = setInterval(f, 15000); return () => clearInterval(t); }, [p.estado]);
  const tarda = p.estado === "esperando" && !!p.pedido_at && ahora - Date.parse(p.pedido_at) > (p.enlace ? 10 : 60) * 60e3;
  return (
    <article className="lmg-ficha">
      <header>
        <div><h2>{p.nombre || (p.estado === "lista" ? "Sin nombre" : "Nuevo")}</h2><a href={p.publicada ? url : `/lm/${p.slug}?prueba=1`} target="_blank" rel="noopener">/lm/{p.slug}</a></div>
        <span className={`pill ${p.publicada ? "good" : p.estado === "error" ? "bad" : ""}`}>{p.publicada ? "Publicado" : p.estado === "lista" ? "Sin publicar" : p.estado === "error" ? "No ha salido" : p.detalle ? "Pendiente" : "Claude está en ello"}</span>
      </header>
      {p.estado === "error" && <p className="err">{p.detalle}</p>}
      {p.estado === "esperando" && <p className="sub">{tarda ? "Está tardando más de lo normal. Puedes pedirlo otra vez." : p.detalle || (p.enlace ? "Claude está trayendo la página. Suele tardar un par de minutos." : "Claude lo está haciendo. Puede tardar un buen rato: no hace falta que esperes aquí.")}</p>}
      <dl className="lmg-num">
        <div><dt>Visitas</dt><dd>{visitas.toLocaleString("es-ES")}</dd></div>
        <div><dt>Leads</dt><dd>{leads.toLocaleString("es-ES")}</dd><small>{m?.semana ?? 0} en 7 días</small></div>
        <div><dt>Dejan sus datos</dt><dd>{visitas ? `${Math.round((leads / visitas) * 100)} %` : "–"}</dd></div>
      </dl>
      <div className="bar">
        {p.estado === "lista" && !p.publicada && <a className="btn" href={`/lm/${p.slug}?prueba=1`} target="_blank" rel="noopener">Probar</a>}
        {p.estado === "lista" && p.formato === "presentacion" && <a className="btn" href={`/lm/${p.slug}?prueba=1&grabar=1`} target="_blank" rel="noopener">Abrir para grabar</a>}
        {editor && p.estado === "lista" && !p.publicada && <button type="button" className="btn primary" disabled={yendo} onClick={() => hacer(() => guardar(p.id, { publicada: true }), "Publicado")}>Publicar</button>}
        {p.publicada && <button type="button" className="btn primary" onClick={() => navigator.clipboard?.writeText(url).then(() => aviso("Enlace copiado"), () => aviso(url))}>Copiar enlace</button>}
        {editor && (p.enlace || p.encargo) && p.estado !== "lista" && (tarda || p.estado === "error" || p.detalle) && <button type="button" className="btn" disabled={yendo} onClick={() => hacer(() => onPedir())}>Pedirlo otra vez</button>}
        <button type="button" className="btn ghost" aria-expanded={abierta} onClick={onAbrir}>{abierta ? "Cerrar" : "Contactos y email"}</button>
        {editor && carpetas.length > 0 && <select className="lmg-mover" aria-label="Carpeta" value={p.carpeta_id ?? ""} disabled={yendo} onChange={(e) => { const c = carpetas.find((x) => x.id === e.target.value); void hacer(() => guardar(p.id, { carpeta_id: c?.id ?? null }), c ? `Movido a «${c.nombre}»` : "Sacado de la carpeta"); }}>
          <option value="">Sin carpeta</option>{carpetas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>}
      </div>
      {abierta && <div className="lmg-dentro">
        {faltas.map((f) => <p key={f} className="lmg-falta">{f}</p>)}
        <div className="seg" role="group" aria-label="Ver">
          {([["leads", "Contactos"], ["email", "Email automático"], ["cambio", "Pedir un cambio"], ["ajustes", "Ajustes"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={ver === k} onClick={() => setVer(k)}>{t}</button>)}
        </div>
        {ver === "leads" && <Leads p={p} total={leads} alCambiar={alCambiar} />}
        {ver === "email" && <EmailAuto p={p} alCambiar={alCambiar} />}
        {ver === "cambio" && <Cambio p={p} yendo={yendo} hacer={hacer} onPedir={onPedir} />}
        {ver === "ajustes" && <Ajustes p={p} yendo={yendo} hacer={hacer} onPedir={onPedir} />}
      </div>}
    </article>
  );
}

function Leads({ p, total, alCambiar }: { p: Pagina; total: number; alCambiar: () => Promise<void> }) {
  const { aviso, editor } = useMarketing(), [filas, setFilas] = useState<Contacto[] | null>(null), [error, setError] = useState(""), [abierto, setAbierto] = useState(""), [solo, setSolo] = useState(false);
  const leer = useCallback(() => leerLeads(p.id).then((l) => setFilas(unoPorPersona(l)), (e) => setError(String(e.message ?? e))), [p.id]);
  useEffect(() => { void leer(); }, [leer, total]);
  if (error) return <p className="err">No se pudieron leer: {error}</p>;
  if (!filas) return <p className="sub">Cargando…</p>;
  if (!filas.length) return <p className="sub">Aún no hay leads. Aparecerán aquí en cuanto alguien deje su email o su teléfono.</p>;
  const ver = solo ? filas.filter((f) => f.acepta) : filas;
  const bajar = () => {
    // Un valor que empieza por = + - @ se ejecutaría como fórmula al abrirlo en Excel (los teléfonos con + se dejan).
    const c = (x: unknown) => { let v = String(x ?? ""); if (/^[=+\-@\t]/.test(v) && !/^\+[\d ]+$/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
    const claves = [...new Set(ver.flatMap((f) => Object.keys(f.respuestas)))];
    const csv = [["Fecha", "Nombre", "Email", "Teléfono", "Quiere que le contacten", "Origen", ...claves], ...ver.map((f) => [cuando(f.lead_at), f.nombre, f.email, f.telefono, f.acepta == null ? "" : f.acepta ? "sí" : "no", f.utm.utm_source, ...claves.map((k) => f.respuestas[k])])].map((l) => l.map(c).join(";")).join("\r\n");
    const u = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" })), a = document.createElement("a"); a.href = u; a.download = `leads-${p.slug}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  return <>
    <label className="lmg-check"><input type="checkbox" checked={solo} onChange={(e) => setSolo(e.target.checked)} /><span>Quiere que la contactemos ({filas.filter((f) => f.acepta).length} de {filas.length})</span></label>
    <ul className="lmg-leads">
      {ver.map((f) => <li key={f.id}>
        <button type="button" className="lmg-lead" aria-expanded={abierto === f.id} onClick={() => setAbierto(abierto === f.id ? "" : f.id)}>
          <b>{f.nombre || f.email || f.telefono}</b><span>{[f.nombre && f.email, (f.nombre || f.email) && f.telefono].filter(Boolean).join(" · ")}</span>
          <small>{cuando(f.lead_at)}{f.acepta ? " · quiere que le contactes" : ""}</small>
        </button>
        {abierto === f.id && <div className="lmg-detalle">
          <div className="bar">
            {f.telefono && <a className="btn" href={`https://wa.me/${aWa(f.telefono)}`} target="_blank" rel="noopener">WhatsApp</a>}
            {f.persona_id && <Link className="btn" href={`/crm/persona/${f.persona_id}`}>Ficha del CRM</Link>}
            {editor && <button type="button" className="btn ghost" onClick={async () => { if (!window.confirm("¿Borrar este contacto y lo que contestó? Su ficha del CRM se queda.")) return; try { await borrarLead(f.ids); await leer(); await alCambiar(); } catch (e) { aviso((e as Error).message); } }}>Borrar</button>}
          </div>
          {Object.keys(f.respuestas).length > 0 && <dl>{Object.entries(f.respuestas).map(([k, v]) => <div key={k}><dt>{legible(k)}</dt><dd>{v}</dd></div>)}</dl>}
          {f.email_estado && <p className="sub">{f.email_estado === "enviado" ? `Email enviado el ${cuando(f.email_at!)}` : f.email_estado === "error" ? "El email no se pudo enviar" : "Enviando el email…"}</p>}
          {f.conEmail && editor && <Escribir f={f} alEnviar={leer} />}
        </div>}
      </li>)}
    </ul>
    <button type="button" className="btn" onClick={bajar}>Descargar en Excel (CSV)</button>
  </>;
}
type Contacto = LeadFila & { ids: string[]; /** Visita con email, para escribirle. */ conEmail: string | null };
/** Una fila por persona: su última vez, completada con lo que dejó en las anteriores. Vienen de la más nueva a la más antigua. */
function unoPorPersona(l: LeadFila[]): Contacto[] {
  const m = new Map<string, Contacto>();
  for (const f of l) {
    const k = f.persona_id ?? f.email ?? f.telefono ?? f.id, y = m.get(k);
    m.set(k, !y ? { ...f, ids: [f.id], conEmail: f.email && f.id } : { ...y, ids: [...y.ids, f.id], conEmail: y.conEmail ?? (f.email && f.id), nombre: y.nombre ?? f.nombre, email: y.email ?? f.email, telefono: y.telefono ?? f.telefono,
      acepta: y.acepta || f.acepta, respuestas: { ...f.respuestas, ...y.respuestas }, email_estado: y.email_estado ?? f.email_estado, email_at: y.email_estado ? y.email_at : f.email_at });
  }
  return [...m.values()];
}
/** Un móvil español escrito sin prefijo necesita el 34. */
const aWa = (t: string) => { const n = t.replace(/\D/g, "").replace(/^00/, ""); return n.length === 9 && /^[67]/.test(n) ? "34" + n : n; };

function Escribir({ f, alEnviar }: { f: Contacto; alEnviar: () => Promise<void> }) {
  const { aviso } = useMarketing(), [asunto, setAsunto] = useState(""), [texto, setTexto] = useState(""), [msg, setMsg] = useState(""), [yendo, setYendo] = useState(false);
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setYendo(true); setMsg("");
    try { await escribir(f.conEmail!, asunto, texto); setAsunto(""); setTexto(""); aviso("Email enviado"); await alEnviar(); } catch (x) { setMsg((x as Error).message); }
    setYendo(false);
  };
  return (
    <form onSubmit={enviar}>
      <h3>Escribirle un email</h3>
      <label className="f">Asunto<input type="text" value={asunto} maxLength={200} onChange={(e) => setAsunto(e.target.value)} /></label>
      <label className="f">Mensaje<textarea rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <div className="bar"><button type="submit" className="btn primary" disabled={yendo || !asunto.trim() || !texto.trim()}>{yendo ? "Enviando…" : `Enviar a ${f.email}`}</button></div>
      {msg && <p className="err" role="alert">{msg}</p>}
    </form>
  );
}

function EmailAuto({ p, alCambiar }: { p: Pagina; alCambiar: () => Promise<void> }) {
  const { aviso, editor } = useMarketing();
  const [activo, setActivo] = useState(p.email_activo), [asunto, setAsunto] = useState(p.email_asunto || "Aquí tienes lo que me pediste"), [msg, setMsg] = useState("");
  const [texto, setTexto] = useState(p.email_texto || "Hola {{nombre}},\n\nGracias por pasarte. Aquí lo tienes para verlo cuando quieras:\n{{enlace}}\n\nSi te surge cualquier duda, respóndeme a este email y lo vemos juntos.\n\nCarlos");
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg("");
    try { await guardar(p.id, { email_activo: activo, email_asunto: asunto.trim(), email_texto: texto.trim() }); await alCambiar(); aviso("Guardado"); } catch (x) { setMsg((x as Error).message); }
  };
  return (
    <form onSubmit={enviar}><fieldset disabled={!editor}>
      <label className="lmg-check"><input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} /> Mandar este email a quien deje el suyo</label>
      <label className="f">Asunto<input type="text" value={asunto} maxLength={200} onChange={(e) => setAsunto(e.target.value)} /></label>
      <label className="f">Mensaje<textarea rows={9} value={texto} maxLength={10000} onChange={(e) => setTexto(e.target.value)} /></label>
      <p className="sub">{"{{nombre}}"} pone su nombre y {"{{enlace}}"} el de esta página. También puedes poner una respuesta suya, como {"{{dulce}}"}, o pegar el enlace de un PDF. Sale al momento, desde el email que tienes en Conexiones.</p>
      {editor && <div className="bar"><button type="submit" className="btn primary" disabled={activo && (!asunto.trim() || !texto.trim())}>Guardar</button></div>}
      {msg && <p className="err" role="alert">{msg}</p>}
    </fieldset></form>
  );
}

function Cambio({ p, yendo, hacer, onPedir }: { p: Pagina; yendo: boolean; hacer: Hacer; onPedir: Props["onPedir"] }) {
  const { editor } = useMarketing(), [texto, setTexto] = useState("");
  if (!editor) return <p className="sub">Tu usuario no puede cambiar la página.</p>;
  if (p.estado === "esperando") return <p className="sub">Claude está con ello. Cuando acabe podrás pedir otro cambio.</p>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); void hacer(async () => { await onPedir(texto.trim()); setTexto(""); }); }}>
      <label className="f">Qué cambiarías<textarea rows={5} maxLength={6000} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <div className="bar"><button type="submit" className="btn primary" disabled={yendo || !texto.trim()}>Pedírselo a Claude</button></div>
      <p className="sub">Mientras lo hace se sigue viendo la versión de antes.{p.enlace && " El cambio se hace aquí, no en tu artefacto."}</p>
    </form>
  );
}

function Ajustes({ p, yendo, hacer, onPedir }: { p: Pagina; yendo: boolean; hacer: Hacer; onPedir: Props["onPedir"] }) {
  const { editor } = useMarketing(), [nombre, setNombre] = useState(p.nombre), [slug, setSlug] = useState(p.slug), [palabra, setPalabra] = useState(p.palabra);
  if (!editor) return <p className="sub">Tu usuario no puede cambiar los ajustes.</p>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); void hacer(() => guardar(p.id, { nombre: nombre.trim(), slug: slug.trim().toLowerCase(), palabra: palabra.trim().toUpperCase() }), "Guardado"); }}>
      <label className="f">Nombre<input type="text" value={nombre} maxLength={200} onChange={(e) => setNombre(e.target.value)} /></label>
      <label className="f">Dirección: {WEB.slice(8)}/lm/<input type="text" value={slug} maxLength={40} onChange={(e) => setSlug(e.target.value)} /></label>
      <label className="f">Palabra clave con la que se pide<input type="text" value={palabra} maxLength={40} onChange={(e) => setPalabra(e.target.value)} /></label>
      {p.publicada && slug !== p.slug && <p className="lmg-falta">Los enlaces que ya hayas mandado dejarán de funcionar.</p>}
      <div className="bar">
        <button type="submit" className="btn primary" disabled={yendo}>Guardar</button>
        {p.enlace && <button type="button" className="btn" disabled={yendo} onClick={() => hacer(() => onPedir())}>Volver a traer el artefacto</button>}
        {p.publicada && <button type="button" className="btn" disabled={yendo} onClick={() => hacer(() => guardar(p.id, { publicada: false }), "Ya no está publicado")}>Dejar de publicar</button>}
        <button type="button" className="btn ghost" disabled={yendo} onClick={() => { if (window.confirm("¿Borrar este lead magnet con sus visitas y leads? Las fichas del CRM se quedan.")) void hacer(() => borrar(p.id), "Borrado"); }}>Borrar</button>
      </div>
      {p.enlace && <p className="sub">Si cambias el artefacto en Claude, vuelve a traerlo. Mientras llega se sigue viendo la versión de antes. <a href={p.enlace} target="_blank" rel="noopener">Abrir en Claude</a></p>}
    </form>
  );
}
