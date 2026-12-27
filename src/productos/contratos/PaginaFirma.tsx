"use client";
// Lo que ve quien firma con su enlace, en tres pasos: pone sus datos, lee el contrato ya relleno con ellos, y lo firma y envía.
// Toda la información va antes del contrato; al final, lo opcional (los comentarios), la firma, la casilla y el botón.
import { useEffect, useRef, useState } from "react";
import { alFirmar, emailValido, maximo, pideCliente, vale, type Valores, type Variable } from "./contrato";
import { firmarContrato, leerComoCliente, pdfComoCliente, type LeidoCliente } from "./datos";
import { Documento } from "./Documento";
import { Firma } from "./Firma";

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
const AYUDA: Record<string, { auto: string; ph: string }> = { nombre: { auto: "name", ph: "Como sale en tu DNI" }, dni: { auto: "off", ph: "DNI, NIE o pasaporte" }, domicilio: { auto: "street-address", ph: "Calle, número, código postal y ciudad" }, comentarios: { auto: "off", ph: "Si quieres añadir o aclarar algo del contrato" } };
const EMAIL: Variable = { k: "email", t: "Email", g: "Cliente", ej: "" };
const PASOS = [{ t: "Rellena tus datos", d: "Con ellos se completa tu contrato." }, { t: "Lee tu contrato", d: "Te sale aquí mismo, ya con tus datos." }, { t: "Firma y envíalo", d: "Con el dedo o el ratón. Y ya está." }];

export function PaginaFirma({ token }: { token: string }) {
  const [d, setD] = useState<LeidoCliente | null>(null);
  const [malo, setMalo] = useState<string | null>(null);
  const [v, setV] = useState<Valores>({});
  const [relleno, setRelleno] = useState(false);
  const [firma, setFirma] = useState<string | null>(null);
  const [acepto, setAcepto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [yendo, setYendo] = useState(false);
  const [intento, setIntento] = useState(false);
  const datos = useRef<HTMLFormElement>(null), contrato = useRef<HTMLElement>(null);
  useEffect(() => { leerComoCliente(token).then((x) => { setD(x); setV({ nombre: x.valores?.nombre ?? "", dni: x.valores?.dni ?? "", domicilio: x.valores?.domicilio ?? "", comentarios: x.valores?.comentarios ?? "", email: x.valores?.email ?? "" }); }, (e) => setMalo((e as Error).message)); }, [token]);
  // Recién firmado, el PDF tarda unos segundos: se mira hasta que esté.
  useEffect(() => {
    if (d?.estado !== "firmado" || d.pdf) return;
    let n = 0; const i = setInterval(() => { if (++n > 20) clearInterval(i); else leerComoCliente(token).then((x) => { if (x.pdf) setD(x); }, () => {}); }, 3000);
    return () => clearInterval(i);
  }, [d, token]);
  // Al rellenar los datos se baja al contrato.
  useEffect(() => { if (relleno) { contrato.current?.scrollIntoView({ behavior: "smooth" }); contrato.current?.focus({ preventScroll: true }); } }, [relleno]);

  const marco = (x: React.ReactNode) => <div className="cf"><header><img src={LOGO} alt="FitManPower" /></header><main>{x}</main></div>;
  if (malo) return marco(<div className="cf-aviso"><h1>No se puede abrir el contrato</h1><p>{malo}</p></div>);
  if (!d) return marco(<p className="cf-aviso">Cargando tu contrato…</p>);
  if (d.estado === "anulado") return marco(<div className="cf-aviso"><h1>Este contrato ya no vale</h1><p>Se ha anulado o te hemos enviado otro. Mira si tienes un email nuestro más reciente o escríbenos.</p></div>);
  if (d.estado === "caducado") return marco(<div className="cf-aviso"><h1>El enlace ha caducado</h1><p>Escríbenos y te mandamos otro para que puedas firmar.</p></div>);

  const bajar = async () => { setError(null); try { window.location.href = (await pdfComoCliente(token)).url; } catch (x) { setError((x as Error).message); } };
  // Viene de los pasos de su onboarding.
  const vuelta = new URLSearchParams(window.location.search).get("volver") ?? "", aPasos = /^[0-9a-f]{48}$/.test(vuelta) ? `/bienvenida/${vuelta}?hecho=contrato` : null;
  if (d.estado === "firmado") return marco(<>
    {aPasos && <a className="cf-boton cf-vuelta" href={aPasos}>Seguir con mis pasos</a>}
    <div className="cf-hecho"><h1>¡Listo! Tu contrato está firmado y enviado</h1>
      {!aPasos && <p>No tienes que hacer nada más:</p>}
      <ul><li>Nosotros ya lo hemos recibido.</li><li>{d.valores?.email ? <>Te mandamos tu copia en PDF a <b>{d.valores.email}</b>. Si no la ves en unos minutos, mira en spam.</> : "Te mandamos tu copia en PDF por email."}</li><li>También puedes descargarla ahora.</li></ul>
      {d.pdf ? <button type="button" className="cf-boton" onClick={() => void bajar()}>Descargar PDF</button> : <p className="cf-peq">Preparando tu PDF…</p>}{error && <p className="cf-error" role="alert">{error}</p>}
      <p className="cf-peq">Contrato {d.numero}, firmado el {d.firmado}.</p></div>
    <Documento texto={d.texto!} valores={d.valores!} empresa={d.empresa} cliente={{ nombre: d.valores!.nombre, firma: d.firma, cuando: d.firmado }} para={d.para} />
  </>);

  const pide = [...pideCliente(d.texto!).filter((x) => !x.vacia), ...(d.pide_email ? [EMAIL] : [])];
  // Lo opcional se escribe al firmar, ya leído el contrato, y se ve en él según se escribe.
  const alFinal = pideCliente(d.texto!).filter((x) => x.vacia);
  const bien = (x: Variable) => (x.k === "email" ? emailValido(v.email?.trim()) : vale(x, v[x.k]));
  const seguir = (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setIntento(true);
    const falta = pide.find((x) => !bien(x));
    if (falta) { datos.current?.querySelector<HTMLElement>(`[name=${falta.k}]`)?.focus(); return setError(v[falta.k]?.trim() ? `Revisa: ${falta.t}` : `Rellena: ${falta.t}`); }
    setRelleno(true);
  };
  // Al cambiar los datos cambia el contrato: se vuelve a leer, aceptar y firmar.
  const cambiar = () => { setRelleno(false); setFirma(null); setAcepto(false); setError(null); window.scrollTo({ top: 0 }); };
  const firmar = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    if (!firma) return setError("Haz tu firma en el recuadro.");
    if (!acepto) return setError("Marca que has leído y aceptas el contrato.");
    setYendo(true);
    try { const { email, ...resto } = v; await firmarContrato({ t: token, ...resto, ...(d.pide_email ? { email: email.trim() } : {}), firma, acepto }); setD(await leerComoCliente(token)); window.scrollTo({ top: 0 }); } catch (x) { setError((x as Error).message); }
    setYendo(false);
  };
  const paso = (n: number, t: string) => <div className="cf-num"><span>Paso {n} de 3</span><h2>{t}</h2></div>;
  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  const lleno = Object.fromEntries(Object.entries(v).filter(([k, x]) => x.trim() || k !== "comentarios"));
  if (!lleno.comentarios) lleno.comentarios = "Sin comentarios";
  const campo = (x: Variable) => {
    const p = { name: x.k, value: v[x.k] ?? "", maxLength: x.k === "email" ? 200 : maximo(x.k), autoComplete: x.k === "email" ? "email" : AYUDA[x.k]?.auto, placeholder: x.k === "email" ? "Aquí te mandamos tu copia firmada" : AYUDA[x.k]?.ph, disabled: yendo, onChange: (e: { target: { value: string } }) => setV({ ...v, [x.k]: e.target.value }) };
    return <label key={x.k}>{x.t}{x.vacia && " (opcional)"}{x.k === "comentarios" ? <textarea rows={3} {...p} /> : <input type={x.k === "email" ? "email" : "text"} {...p} aria-invalid={intento && !bien(x)} />}</label>;
  };
  return marco(<>
    <div className="cf-cab"><p className="cf-peq">Tu contrato</p><h1>{d.programa}</h1><p>Son 3 pasos y unos minutos. Nada se envía hasta que pulses «Firmar y enviar».</p>
      <ol className="cf-pasos">{PASOS.map((x, i) => <li key={x.t} className={relleno ? (i ? "ahora" : "hecho") : i ? "" : "ahora"}><b>{x.t}</b><small>{x.d}</small></li>)}</ol></div>

    {relleno ? <section className="cf-form cf-resumen">{paso(1, "Tus datos")}
      <dl>{pide.filter((x) => v[x.k]?.trim()).map((x) => <div key={x.k}><dt>{x.t}</dt><dd>{v[x.k]}</dd></div>)}</dl>
      <button type="button" className="cf-enlace" onClick={cambiar} disabled={yendo}>Cambiar mis datos</button></section>
      : <form ref={datos} className="cf-form" onSubmit={seguir} noValidate>
        {paso(1, "Rellena tus datos")}
        {pide.map(campo)}
        {error && <p className="cf-error" role="alert">{error}</p>}
        <button type="submit" className="cf-boton">Ver mi contrato</button>
        <p className="cf-peq">Ahora no se envía nada: te sale debajo el contrato con tus datos para que lo leas.</p>
      </form>}

    {relleno && <>
      <section ref={contrato} tabIndex={-1} className="cf-contrato" aria-label="Tu contrato">
        <div className="cf-form">{paso(2, "Lee tu contrato")}<p>Ya lleva tus datos. Léelo con calma y comprueba que todo está bien. La firma va al final.</p>
          <div className="cf-luego"><b>Cuando lo firmes y lo envíes:</b><ul><li>Queda firmado con la fecha de hoy.</li><li>Nos llega a nosotros al momento.</li><li>Recibes tu copia en PDF en <b>{v.email?.trim() || "tu email"}</b>.</li></ul></div>
          <p className="cf-peq">Guardamos la fecha, la hora y la dirección IP como prueba de la firma. El enlace funciona hasta el {d.caduca}.</p>
          <a className="cf-enlace" href="#firmar">Ir a la firma ↓</a></div>
        <Documento texto={d.texto!} valores={alFirmar({ ...d.valores, ...lleno }, hoy)} empresa={d.empresa} cliente={{ nombre: v.nombre, firma: firma ?? undefined, cuando: "Falta tu firma" }} para={d.para} />
      </section>
      <form id="firmar" className="cf-form" onSubmit={(e) => void firmar(e)} noValidate>
        {paso(3, "Firma y envíalo")}
        {alFinal.map(campo)}
        <Firma onCambio={setFirma} />
        <label className="cf-check"><input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} /><span>He leído el contrato y lo acepto.</span></label>
        {error && <p className="cf-error" role="alert">{error}</p>}
        <button type="submit" className="cf-boton" disabled={yendo}>{yendo ? "Enviando…" : "Firmar y enviar"}</button>
      </form>
    </>}
  </>);
}
