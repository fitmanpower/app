"use client";
// Página pública de reserva (la ve el lead). Mismo recorrido y aspecto que el calendario de GHL:
// 1) fecha y hora (panel izquierdo con logo y detalles, calendario del mes, horas a la derecha),
// 2) «Introduzca los detalles» (todo el formulario en una pantalla) y 3) confirmación.
// Las reglas de cualificación se comprueban en el servidor (el lead nunca las ve).
import { useEffect, useMemo, useState } from "react";
import { FN_AGENDA } from "./datos";
import { esColor, htmlDe } from "./textoRico";
import { anchoLogo, type Apariencia, type Pregunta } from "./logica";

type Info = { nombre: string; descripcion: string; duracion_min: number; zona: string; logo?: string; apariencia?: Apariencia | null; formulario: { preguntas: Pregunta[]; ajustes: { whatsapp?: string } } | null };
type Hueco = { inicio: string };
type Paso = { t: "cargando" } | { t: "error"; msg: string } | { t: "fecha" } | { t: "datos" } | { t: "bloqueado"; msg: string } | { t: "hecho"; titulo: string; msg: string; meet?: string; inicio?: string; fin?: string; calendario?: string; closer?: string; whatsapp?: string };

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
const DIAS = ["Lun.", "Mar.", "Mié.", "Jue.", "Vie.", "Sáb.", "Dom."];
const zonaLocal = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Madrid"; } catch { return "Europe/Madrid"; } };
const zonas = (): string[] => { try { return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone"); } catch { return ["Europe/Madrid"]; } };
function desfase(zona: string) {
  try {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: zona, timeZoneName: "shortOffset" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName")?.value ?? "GMT";
    const m = p.match(/GMT([+-])(\d+)(?::(\d+))?/);
    return m ? `GMT${m[1]}${m[2].padStart(2, "0")}:${m[3] ?? "00"}` : "GMT+00:00";
  } catch { return "GMT"; }
}
const etiquetaZona = (z: string) => `${desfase(z)} ${z} (${desfase(z).replace(":00", "").replace(/([+-])0/, "$1")})`;
async function llamar(accion: string, cuerpo: object) {
  const r = await fetch(`${FN_AGENDA}?accion=${accion}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error ?? `Error ${r.status}`);
  return j;
}
const waUrl = (n?: string) => (n ? `https://wa.me/${n.replace(/[^\d]/g, "")}?text=${encodeURIComponent("¡Hola! Estaba intentando reservar una llamada y necesito ayuda.")}` : null);
const diaDe = (iso: string, zona: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: zona });
const horaDe = (iso: string, zona: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: zona });
const fechaLarga = (iso: string, zona: string) => {
  const s = new Date(iso).toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: zona });
  // «vie, 11 dic 2026» → «Vie., 11 De Dic De 2026» (como lo muestra GHL)
  const [ds, resto] = s.split(", ");
  const [d, m, y] = (resto ?? "").split(" ");
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1).replace(".", "");
  return `${cap(ds)}., ${d} De ${cap(m ?? "")} De ${y}`;
};
const durTxt = (min: number) => (min % 60 === 0 ? `${min / 60} h` : min > 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`);

const IcoReloj = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
const IcoCal = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>;
const IcoMundo = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></svg>;
const IcoMail = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>;

const fechaCal = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");
const detallesCal = (meet?: string) => (meet ? `Videollamada: ${meet}\n` : "") + "Conéctate 5 minutos antes.";
function urlGoogleCal(inicio: string, fin: string, meet?: string) {
  const q = new URLSearchParams({ action: "TEMPLATE", text: "Llamada con FitManPower", dates: `${fechaCal(inicio)}/${fechaCal(fin)}`, details: detallesCal(meet) });
  if (meet) q.set("location", meet);
  return `https://calendar.google.com/calendar/render?${q}`;
}
/** Archivo .ics (Apple Calendar, Outlook…) con un aviso 1 hora antes. */
function descargarIcs(inicio: string, fin: string, meet?: string) {
  const e = (t: string) => t.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FitManPower//Agenda//ES", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${fechaCal(inicio)}-${Math.random().toString(36).slice(2)}@fitmanpower.com`, `DTSTAMP:${fechaCal(new Date().toISOString())}`,
    `DTSTART:${fechaCal(inicio)}`, `DTEND:${fechaCal(fin)}`, "SUMMARY:Llamada con FitManPower", `DESCRIPTION:${e(detallesCal(meet))}`,
    ...(meet ? [`LOCATION:${e(meet)}`, `URL:${meet}`] : []), "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Llamada con FitManPower", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  a.download = "llamada-fitmanpower.ics";
  document.body.appendChild(a); a.click(); a.remove();
}

export function Reserva({ slug }: { slug: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [paso, setPaso] = useState<Paso>({ t: "cargando" });
  const [resp, setResp] = useState<Record<string, string | string[]>>({});
  const [huecos, setHuecos] = useState<Hueco[] | null>(null);
  const [zona, setZona] = useState(zonaLocal);
  const [mes, setMes] = useState<string | null>(null); // "2026-12"
  const [dia, setDia] = useState<string | null>(null);
  const [marcada, setMarcada] = useState<string | null>(null); // hora pulsada (muestra «Seleccionar»)
  const [hora, setHora] = useState<string | null>(null); // hora elegida
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [pi, setPi] = useState(0); // diseño por pasos: pregunta que se ve
  const listaZonas = useMemo(() => zonas(), []);

  const preguntas = info?.formulario?.preguntas ?? [];
  const visibles = preguntas.filter((p) => p.tipo !== "oculto");
  const atribucion = useMemo(() => {
    if (typeof window === "undefined") return {};
    const q = new URLSearchParams(window.location.search), out: Record<string, string> = {};
    q.forEach((v, k) => { if (v) out[k] = v.slice(0, 200); });
    return out;
  }, []);

  useEffect(() => {
    llamar("info", { slug }).then((j: Info) => { setInfo(j); setPaso({ t: "fecha" }); }, (e) => setPaso({ t: "error", msg: e.message }));
  }, [slug]);

  useEffect(() => {
    if (paso.t !== "fecha" || huecos) return;
    llamar("huecos", { slug }).then((j: { huecos: Hueco[] }) => setHuecos(j.huecos), (e) => setPaso({ t: "error", msg: e.message }));
  }, [paso, huecos, slug]);

  const porDia = useMemo(() => {
    const m = new Map<string, Hueco[]>();
    for (const h of huecos ?? []) { const k = diaDe(h.inicio, zona); m.set(k, [...(m.get(k) ?? []), h]); }
    return m;
  }, [huecos, zona]);

  // Al cargar (o cambiar de zona) se abre el primer día con horas, como en GHL.
  const primerDia = huecos?.[0] ? diaDe(huecos[0].inicio, zona) : null;
  const diaSel = dia && porDia.has(dia) ? dia : primerDia;
  const mesSel = mes ?? (diaSel ?? new Date().toLocaleDateString("sv-SE", { timeZone: zona })).slice(0, 7);

  const celdas = useMemo(() => {
    const [y, m] = mesSel.split("-").map(Number);
    const primero = new Date(Date.UTC(y, m - 1, 1));
    const hueco = (primero.getUTCDay() + 6) % 7; // lunes = 0
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return [...Array(hueco).fill(null), ...Array.from({ length: n }, (_, i) => `${mesSel}-${String(i + 1).padStart(2, "0")}`)] as (string | null)[];
  }, [mesSel]);
  const moverMes = (d: number) => {
    const [y, m] = mesSel.split("-").map(Number);
    const f = new Date(Date.UTC(y, m - 1 + d, 1));
    setMes(`${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`);
  };
  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: zona });
  const mesTxt = (() => { const s = new Date(mesSel + "-15T12:00:00Z").toLocaleDateString("es-ES", { month: "long", year: "numeric", timeZone: "UTC" }).replace(" de ", " "); return s.charAt(0).toUpperCase() + s.slice(1); })();

  const respuestasConOcultas = () => {
    const r = { ...resp };
    for (const p of preguntas) if (p.tipo === "oculto" && p.param) r[p.id] = atribucion[p.param] ?? "";
    return r;
  };

  const pasos = info?.apariencia?.diseno_form === "pasos" && visibles.length > 1;
  const errorDe = (p: Pregunta): string => {
    const v = resp[p.id];
    const vacio = !v || (Array.isArray(v) ? !v.length : !String(v).trim());
    if (p.obligatoria && vacio) return "Este campo es obligatorio";
    if (p.tipo === "email" && !vacio && !/^\S+@\S+\.\S+$/.test(String(v))) return "Email no válido";
    if (p.tipo === "telefono" && !vacio && String(v).replace(/\D/g, "").length < 8) return "Teléfono no válido";
    return "";
  };
  const siguientePaso = () => {
    const p = visibles[pi];
    const e = p ? errorDe(p) : "";
    if (e) { setErrores({ ...errores, [p.id]: e }); return; }
    setAviso(null);
    if (pi < visibles.length - 1) setPi(pi + 1); else agendar();
  };

  const agendar = async () => {
    if (!hora) return;
    const err: Record<string, string> = {};
    for (const p of visibles) { const e = errorDe(p); if (e) err[p.id] = e; }
    setErrores(err);
    if (Object.keys(err).length) {
      if (pasos) { const k = visibles.findIndex((p) => err[p.id]); if (k >= 0) setPi(k); }
      setAviso("Revisa los campos marcados"); return;
    }
    setEnviando(true); setAviso(null);
    try {
      const respuestas = respuestasConOcultas();
      const c = await llamar("comprobar", { slug, respuestas });
      if (c.bloquear) { setPaso({ t: "bloqueado", msg: c.mensaje }); setEnviando(false); return; }
      const j = await llamar("reservar", { slug, inicio: hora, respuestas, atribucion, zona });
      if (j.url) { window.location.assign(j.url); return; }
      setPaso({ t: "hecho", titulo: j.titulo, msg: j.mensaje, meet: j.meet_url, inicio: j.inicio, fin: j.fin, calendario: j.calendario, closer: j.closer, whatsapp: j.whatsapp });
    } catch (e) {
      const msg = (e as Error).message;
      if (/ya no está libre/.test(msg)) { setHuecos(null); setHora(null); setMarcada(null); setPaso({ t: "fecha" }); }
      setAviso(msg);
    }
    setEnviando(false);
  };

  const wa = waUrl(info?.formulario?.ajustes?.whatsapp);
  const ap = info?.apariencia ?? {};
  const logo = ap.logo && /^https:\/\//.test(ap.logo) ? ap.logo : info?.logo || LOGO;
  const estilo = (esColor(ap.color) ? { "--acento": ap.color } : {}) as React.CSSProperties;
  const avisoArriba = ap.aviso ? <div className="gh-aviso rico" style={{ background: esColor(ap.aviso_fondo) ? ap.aviso_fondo : "#fff7dd" }} dangerouslySetInnerHTML={{ __html: htmlDe(ap.aviso) }} /> : null;
  const finTxt = (iso: string) => horaDe(new Date(new Date(iso).getTime() + (info?.duracion_min ?? 60) * 60e3).toISOString(), zona);
  const rango = hora ? `${horaDe(hora, zona)} - ${finTxt(hora)} , ${fechaLarga(hora, zona)}` : null;

  if (paso.t === "cargando" || paso.t === "error" || !info)
    return <div className="gh-fondo"><div className="gh-card gh-solo">{paso.t === "error" ? <p className="gh-err">{paso.msg}</p> : <div className="gh-spin" />}</div></div>;

  if (paso.t === "hecho" || paso.t === "bloqueado")
    return (
      <div className="gh-fondo" style={estilo}>
        <div className="gh-card gh-solo gh-fin">
          <img className="gh-logo" src={logo} alt="FitManPower" style={{ width: anchoLogo(ap.logo_ancho) }} />
          {paso.t === "hecho" ? <>
            <div className="gh-check"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff" strokeWidth="3"><path d="m5 12 5 5 9-10" /></svg></div>
            <h2>{paso.titulo}</h2>
            <div className="gh-conf">
              {paso.inicio && <p className="gh-fin-det"><IcoCal /> <b>{horaDe(paso.inicio, zona)} – {horaDe(paso.fin ?? paso.inicio, zona)}, {fechaLarga(paso.inicio, zona)}</b></p>}
              <p className="gh-fin-det"><IcoMundo /> {zona.replace(/_/g, " ")}</p>
              <p className="gh-fin-det"><IcoReloj /> {durTxt(info.duracion_min)} · Videollamada por Google Meet{paso.closer ? ` con ${paso.closer}` : ""}</p>
            </div>
            {paso.msg && <p className="gh-fin-msg">{paso.msg}</p>}
            {paso.inicio && (
              <div className="gh-addcal">
                <p className="gh-addcal-t">📅 <b>Último paso:</b> guarda la llamada en tu calendario para no olvidarla</p>
                <a className="gh-addcal-btn" target="_blank" rel="noreferrer" href={urlGoogleCal(paso.inicio, paso.fin ?? paso.inicio, paso.meet)}>
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5" /></svg>
                  Añadir a Google Calendar</a>
                <button type="button" className="gh-addcal-2" onClick={() => descargarIcs(paso.inicio!, paso.fin ?? paso.inicio!, paso.meet)}>Apple, Outlook u otro calendario</button>
                {paso.meet && <p className="gh-addcal-n">También te hemos enviado la invitación a tu email.</p>}
              </div>
            )}
            <div className="gh-conf-btns">
              {paso.meet && <a className="gh-btn" href={paso.meet} target="_blank" rel="noreferrer">Enlace de la videollamada</a>}
              {paso.whatsapp && <a className="gh-btn gh-btn-2" href={waUrl(paso.whatsapp)?.replace(encodeURIComponent("¡Hola! Estaba intentando reservar una llamada y necesito ayuda."), encodeURIComponent(`¡Hola! Acabo de reservar mi llamada${paso.inicio ? ` para el ${fechaLarga(paso.inicio, zona)} a las ${horaDe(paso.inicio, zona)}` : ""}. CONFIRMO`)) ?? "#"}>Confirmar por WhatsApp</a>}
            </div>
          </> : <>
            <h2>Gracias por tus respuestas</h2>
            <p className="gh-fin-msg">{paso.msg}</p>
            {wa && <a className="gh-btn" href={wa}>Escríbenos por WhatsApp</a>}
          </>}
        </div>
      </div>
    );

  return (
    <div className="gh-fondo" style={estilo}>
      <div className="gh-pila">
      {paso.t === "fecha" && avisoArriba}
      <div className="gh-card">
        <aside className="gh-izq">
          {paso.t === "fecha" ? <img className="gh-logo" src={logo} alt="FitManPower" style={{ width: anchoLogo(ap.logo_ancho) }} />
            : <button type="button" className="gh-volver" aria-label="Volver" onClick={() => { setPaso({ t: "fecha" }); setAviso(null); }}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M19 12H5M11 6l-6 6 6 6" /></svg></button>}
          <div className="gh-det"><IcoReloj /><span>{durTxt(info.duracion_min)}</span></div>
          <div className="gh-det"><IcoCal /><span>{rango ?? (marcada ? `${horaDe(marcada, zona)} - ${finTxt(marcada)} , ${fechaLarga(marcada, zona)}` : diaSel ? fechaLarga(diaSel + "T12:00:00Z", "UTC") : "")}</span></div>
          {paso.t === "datos" && <div className="gh-det"><IcoMundo /><span>{zona} ({desfase(zona).replace(":00", "").replace(/([+-])0/, "$1")})</span></div>}
          {paso.t === "fecha" && info.descripcion && <div className="gh-desc rico" dangerouslySetInnerHTML={{ __html: htmlDe(info.descripcion) }} />}
        </aside>

        {paso.t === "fecha" && (
          <section className="gh-der">
            <h2>Seleccione la Fecha &amp; Hora</h2>
            <div className="gh-cal-y-horas">
              <div className="gh-cal">
                <div className="gh-mes">
                  <button type="button" className="gh-flecha" aria-label="Mes anterior" onClick={() => moverMes(-1)} disabled={mesSel <= hoy.slice(0, 7)}>‹</button>
                  <span>{mesTxt}</span>
                  <button type="button" className="gh-flecha gh-flecha-on" aria-label="Mes siguiente" onClick={() => moverMes(1)}>›</button>
                </div>
                <div className="gh-rejilla">
                  {DIAS.map((d) => <div key={d} className="gh-dsem">{d}</div>)}
                  {celdas.map((c, i) => c === null ? <div key={"v" + i} /> : (
                    <button type="button" key={c} disabled={!porDia.has(c)} onClick={() => { setDia(c); setMarcada(null); }}
                      className={"gh-dia" + (c === diaSel ? " on" : "") + (c === hoy ? " hoy" : "")}>{Number(c.slice(8))}</button>
                  ))}
                </div>
                {!huecos && <p className="gh-meta">Buscando horas libres…</p>}
                {huecos && !huecos.length && <p className="gh-meta">No quedan horas libres. {wa && <a href={wa}>Escríbenos por WhatsApp</a>}</p>}
                <label className="gh-zona-t">Zona horaria</label>
                <div className="gh-zona"><IcoMundo />
                  <select value={zona} onChange={(e) => { setZona(e.target.value); setDia(null); setMes(null); setMarcada(null); }}>
                    {(listaZonas.includes(zona) ? listaZonas : [zona, ...listaZonas]).map((z) => <option key={z} value={z}>{etiquetaZona(z)}</option>)}
                  </select>
                </div>
              </div>
              <div className="gh-horas">
                {(diaSel ? porDia.get(diaSel) ?? [] : []).map((h) => marcada === h.inicio ? (
                  <div key={h.inicio} className="gh-hora-sel">
                    <span>{horaDe(h.inicio, zona)}</span>
                    <button type="button" onClick={() => { setHora(h.inicio); setPaso({ t: "datos" }); }}>Seleccionar</button>
                  </div>
                ) : <button type="button" key={h.inicio} className="gh-hora" onClick={() => setMarcada(h.inicio)}>{horaDe(h.inicio, zona)}</button>)}
              </div>
            </div>
            {aviso && <p className="gh-err">{aviso}</p>}
          </section>
        )}

        {paso.t === "datos" && (
          <section className="gh-der gh-form">
            <h2>Introduzca los detalles</h2>
            {pasos && <div className="gh-pasos" aria-label="Progreso"><span>Pregunta {pi + 1} de {visibles.length}</span><i><b style={{ width: `${((pi + 1) / visibles.length) * 100}%` }} /></i></div>}
            <form className={"gh-campos" + (pasos ? " gh-uno" : "")} onSubmit={(e) => { e.preventDefault(); if (pasos) siguientePaso(); else agendar(); }} noValidate>
              {(pasos ? visibles.slice(pi, pi + 1) : visibles).map((p) => {
                const v = resp[p.id];
                const set = (x: string | string[]) => { setResp({ ...resp, [p.id]: x }); if (errores[p.id]) setErrores({ ...errores, [p.id]: "" }); };
                return (
                  <div key={p.id} className={"gh-campo" + (errores[p.id] ? " mal" : "")}>
                    <label htmlFor={"c-" + p.id}>{p.titulo}{p.obligatoria && " *"}</label>
                    {p.ayuda && <p className="gh-ayuda">{p.ayuda}</p>}
                    {p.tipo === "opcion" && (
                      <select id={"c-" + p.id} value={String(v ?? "")} onChange={(e) => set(e.target.value)}>
                        <option value="" />
                        {(p.opciones ?? []).map((o, k) => <option key={k} value={o.t}>{o.t}</option>)}
                      </select>
                    )}
                    {p.tipo === "multiple" && (
                      <div className="gh-checks">{(p.opciones ?? []).map((o, k) => {
                        const on = Array.isArray(v) && v.includes(o.t);
                        return <label key={k} className="gh-check-op"><input type="checkbox" checked={on} onChange={() => {
                          const act = Array.isArray(v) ? v : [];
                          set(on ? act.filter((x) => x !== o.t) : [...act, o.t]);
                        }} />{o.t}</label>;
                      })}</div>
                    )}
                    {p.tipo === "largo" && <textarea id={"c-" + p.id} rows={3} value={String(v ?? "")} onChange={(e) => set(e.target.value)} />}
                    {["texto", "email", "telefono"].includes(p.tipo) && (
                      <div className="gh-input">
                        {p.tipo === "email" && <IcoMail />}
                        <input id={"c-" + p.id} type={p.tipo === "email" ? "email" : p.tipo === "telefono" ? "tel" : "text"} value={String(v ?? "")}
                          placeholder={p.campo === "nombre" || p.tipo === "email" || p.tipo === "telefono" ? p.titulo : ""}
                          autoComplete={p.campo === "nombre" ? "name" : p.tipo === "email" ? "email" : p.tipo === "telefono" ? "tel" : "off"}
                          onChange={(e) => set(e.target.value)} />
                      </div>
                    )}
                    {errores[p.id] && <p className="gh-err-c">{errores[p.id]}</p>}
                  </div>
                );
              })}
              <button type="submit" hidden />
            </form>
            <div className="gh-pie">
              {aviso && <p className="gh-err">{aviso}</p>}
              {pasos ? (
                <div className="gh-pasos-bts">
                  {pi > 0 && <button type="button" className="gh-btn gh-btn-2" onClick={() => { setAviso(null); setPi(pi - 1); }}>Atrás</button>}
                  <button type="button" className="gh-btn" disabled={enviando} onClick={siguientePaso}>{enviando ? "Agendando…" : pi < visibles.length - 1 ? "Siguiente →" : "Agendar Llamada"}</button>
                </div>
              ) : <button type="button" className="gh-btn" disabled={enviando} onClick={agendar}>{enviando ? "Agendando…" : "Agendar Llamada"}</button>}
            </div>
          </section>
        )}
      </div>
      </div>
    </div>
  );
}
