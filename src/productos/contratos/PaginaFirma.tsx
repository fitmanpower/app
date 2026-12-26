"use client";
// Lo que ve el cliente con su enlace: lee el contrato, pone sus datos, firma y se descarga el PDF.
import { useEffect, useRef, useState } from "react";
import { emailValido, maximo, pideCliente, type Valores } from "./contrato";
import { firmarContrato, leerComoCliente, pdfComoCliente, type LeidoCliente } from "./datos";
import { Documento } from "./Documento";
import { Firma } from "./Firma";

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
const AYUDA: Record<string, { auto: string; ph: string }> = { nombre: { auto: "name", ph: "Como sale en tu DNI" }, dni: { auto: "off", ph: "DNI, NIE o pasaporte" }, domicilio: { auto: "street-address", ph: "Calle, número, código postal y ciudad" }, comentarios: { auto: "off", ph: "Si quieres añadir o aclarar algo del contrato" } };

export function PaginaFirma({ token }: { token: string }) {
  const [d, setD] = useState<LeidoCliente | null>(null);
  const [malo, setMalo] = useState<string | null>(null);
  const [v, setV] = useState<Valores>({});
  const [email, setEmail] = useState("");
  const [firma, setFirma] = useState<string | null>(null);
  const [acepto, setAcepto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [yendo, setYendo] = useState(false);
  const [intento, setIntento] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { leerComoCliente(token).then((x) => { setD(x); setV({ nombre: x.valores?.nombre ?? "", dni: x.valores?.dni ?? "", domicilio: x.valores?.domicilio ?? "", comentarios: x.valores?.comentarios ?? "" }); }, (e) => setMalo((e as Error).message)); }, [token]);
  // Recién firmado, el PDF tarda unos segundos: se mira hasta que esté.
  useEffect(() => {
    if (d?.estado !== "firmado" || d.pdf) return;
    let n = 0; const i = setInterval(() => { if (++n > 20) clearInterval(i); else leerComoCliente(token).then((x) => { if (x.pdf) setD(x); }, () => {}); }, 3000);
    return () => clearInterval(i);
  }, [d, token]);

  const marco = (x: React.ReactNode) => <div className="cf"><header><img src={LOGO} alt="FitManPower" /></header><main>{x}</main></div>;
  if (malo) return marco(<div className="cf-aviso"><h1>No se puede abrir el contrato</h1><p>{malo}</p></div>);
  if (!d) return marco(<p className="cf-aviso">Cargando tu contrato…</p>);
  if (d.estado === "anulado") return marco(<div className="cf-aviso"><h1>Este contrato ya no vale</h1><p>Se ha anulado o te hemos enviado otro. Mira si tienes un email nuestro más reciente o escríbenos.</p></div>);
  if (d.estado === "caducado") return marco(<div className="cf-aviso"><h1>El enlace ha caducado</h1><p>Escríbenos y te mandamos otro para que puedas firmar.</p></div>);
  const pide = pideCliente(d.texto!), firmado = d.estado === "firmado";
  const firmar = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setIntento(true);
    const falta = pide.find((x) => !x.vacia && !v[x.k]?.trim());
    if (falta) { form.current?.querySelector<HTMLInputElement>(`[name=${falta.k}]`)?.focus(); return setError(`Rellena: ${falta.t}`); }
    if (d.pide_email && !emailValido(email.trim())) { form.current?.querySelector<HTMLInputElement>("[name=email]")?.focus(); return setError("Pon tu email: ahí te mandamos tu copia firmada."); }
    if (!firma) return setError("Haz tu firma en el recuadro.");
    if (!acepto) return setError("Marca que has leído y aceptas el contrato.");
    setYendo(true);
    try { await firmarContrato({ t: token, ...v, ...(d.pide_email ? { email: email.trim() } : {}), firma, acepto }); setD(await leerComoCliente(token)); window.scrollTo({ top: 0 }); } catch (x) { setError((x as Error).message); }
    setYendo(false);
  };
  const bajar = async () => { setError(null); try { window.location.href = (await pdfComoCliente(token)).url; } catch (x) { setError((x as Error).message); } };
  return marco(<>
    {firmado ? <div className="cf-hecho"><h1>Contrato firmado</h1><p>{d.firmado}. Te lo mandamos también por email en PDF.</p>
      {d.pdf ? <button type="button" className="cf-boton" onClick={() => void bajar()}>Descargar PDF</button> : <p className="cf-peq">Preparando tu PDF…</p>}{error && <p className="cf-error" role="alert">{error}</p>}</div>
      : <div className="cf-cab"><h1>{d.programa}</h1><p>Lee tu contrato y fírmalo al final. El enlace funciona hasta el {d.caduca}.</p><a href="#firmar">Ir a la firma ↓</a></div>}
    <Documento texto={d.texto!} valores={firmado ? d.valores! : { ...d.valores, ...v }} empresa={d.empresa} cliente={firmado ? { nombre: d.valores!.nombre, firma: d.firma, cuando: d.firmado } : undefined} />
    {!firmado && <form id="firmar" ref={form} className="cf-form" onSubmit={(e) => void firmar(e)} noValidate>
      <h2>Tus datos</h2>
      {pide.map((x) => {
        const p = { name: x.k, value: v[x.k] ?? "", maxLength: maximo(x.k), autoComplete: AYUDA[x.k]?.auto, placeholder: AYUDA[x.k]?.ph, onChange: (e: { target: { value: string } }) => setV({ ...v, [x.k]: e.target.value }) };
        return <label key={x.k}>{x.t}{x.vacia && " (opcional)"}{x.k === "comentarios" ? <textarea rows={3} {...p} /> : <input {...p} aria-invalid={intento && !x.vacia && !v[x.k]?.trim()} />}</label>;
      })}
      {d.pide_email && <label>Email<input name="email" type="email" value={email} maxLength={200} autoComplete="email" placeholder="Para mandarte tu copia firmada" aria-invalid={intento && !emailValido(email.trim())} onChange={(e) => setEmail(e.target.value)} /></label>}
      <h2>Tu firma</h2>
      <Firma onCambio={setFirma} />
      <label className="cf-check"><input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} /><span>He leído el contrato y lo acepto.</span></label>
      {error && <p className="cf-error" role="alert">{error}</p>}
      <button type="submit" className="cf-boton" disabled={yendo}>{yendo ? "Firmando…" : "Firmar contrato"}</button>
      <p className="cf-peq">Al firmar guardamos la fecha, la hora y la dirección IP como prueba de la firma.</p>
    </form>}
  </>);
}
