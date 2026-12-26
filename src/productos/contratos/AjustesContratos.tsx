"use client";
// Avisos de los contratos: a quién le llega cada email, recordatorios, caducidad, textos y la firma de la empresa.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useMarketing } from "@/marketing/Contexto";
import { useProductos } from "../Contexto";
import { conAjustes, emailValido, FIJO, MOMENTOS, PAPELES, type Ajustes, type Momento, type Papel, type Texto } from "./contrato";
import { guardarAjustes, leerAjustes } from "./datos";
import { Firma, imagenAPng } from "./Firma";
import { useEditaContratos } from "./VistaContratos";

const TEXTOS: { k: keyof Ajustes["textos"]; t: string }[] = [{ k: "enviado", t: "Al enviarle el contrato" }, { k: "recordatorio", t: "Recordatorio" }, { k: "firmado", t: "Al firmarlo (con el PDF)" }];
const nums = (s: string) => s.split(/[^\d]+/).filter(Boolean).map(Number);

export function AjustesContratos() {
  const { eid } = useProductos(), { aviso } = useMarketing(), edita = useEditaContratos();
  const [a, setA] = useState<Ajustes | null>(null);
  const [dias, setDias] = useState("");
  const [caduca, setCaduca] = useState("");
  const [dibuja, setDibuja] = useState(false);
  const [yendo, setYendo] = useState(false);
  useEffect(() => { leerAjustes(eid).then((x) => { setA(x); setDias(x.recordatorios.join(", ")); setCaduca(String(x.caduca_dias)); setDibuja(!x.firma); }, (e) => aviso("No se pudieron cargar: " + (e as Error).message)); }, [eid, aviso]);
  const volver = <Link href="/productos/contratos" className="pr-volver">‹ Contratos</Link>;
  if (!edita) return <>{volver}<div className="empty">Los avisos los cambia quien lleva los productos.</div></>;
  if (!a) return <>{volver}<div className="empty">Cargando…</div></>;
  const marca = (m: Momento, p: Papel, si: boolean) => setA({ ...a, avisos: { ...a.avisos, [m]: si ? [...a.avisos[m], p] : a.avisos[m].filter((x) => x !== p) } });
  const texto = (k: keyof Ajustes["textos"], c: Partial<Texto>) => setA({ ...a, textos: { ...a.textos, [k]: { ...a.textos[k], ...c } } });
  const guardar = async () => {
    const malos = a.empresa_email.split(/[,;\s]+/).filter((x) => x && !emailValido(x));
    if (malos.length) return aviso(`Este email no es válido: ${malos.join(", ")}`);
    if (TEXTOS.some(({ k }) => !a.textos[k].asunto.trim() || !a.textos[k].texto.trim())) return aviso("Ningún email puede quedarse sin asunto o sin texto.");
    const x = conAjustes({ ...a, recordatorios: nums(dias), caduca_dias: Number(caduca) });
    if (x.recordatorios.some((d) => d >= x.caduca_dias)) return aviso("Hay un recordatorio después de que caduque el enlace.");
    setYendo(true);
    try { await guardarAjustes(eid, x); setA(x); setDias(x.recordatorios.join(", ")); setCaduca(String(x.caduca_dias)); setDibuja(!x.firma); aviso("Guardado"); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
    setYendo(false);
  };
  return (
    <>
      {volver}
      <div className="pr-cab"><h1>Avisos y firma</h1><button type="button" className="btn primary" disabled={yendo} onClick={() => void guardar()}>{yendo ? "Guardando…" : "Guardar"}</button></div>
      <section className="pr-caja"><h2>A quién le llega cada email</h2>
        <div className="pr-tabla-w"><table className="pr-tabla ct-matriz"><thead><tr><th />{PAPELES.map((p) => <th key={p.k}>{p.t}</th>)}</tr></thead><tbody>
          {MOMENTOS.map((m) => <tr key={m.k}><th scope="row">{m.t}<small>{m.d}</small></th>{PAPELES.map((p) => <td key={p.k}>{m.k === "caducado" && p.k === "cliente" ? "" : <input type="checkbox" aria-label={`${m.t}: ${p.t}`} checked={a.avisos[m.k].includes(p.k)} disabled={FIJO(m.k, p.k)} title={FIJO(m.k, p.k) ? "Siempre le llega" : undefined} onChange={(e) => marca(m.k, p.k, e.target.checked)} />}</td>)}</tr>)}
        </tbody></table></div>
        <div className="cl-campos">
          <label className="cl-ancho">Email de la empresa<input value={a.empresa_email} onChange={(e) => setA({ ...a, empresa_email: e.target.value })} placeholder="Si lo dejas vacío, el email desde el que salen los avisos" /></label>
          <label>Recordatorios (días desde el envío)<input value={dias} onChange={(e) => setDias(e.target.value)} placeholder="1, 3, 7" /></label>
          <label>El enlace caduca a los (días)<input inputMode="numeric" value={caduca} onChange={(e) => setCaduca(e.target.value)} /></label>
          <p className="cl-ancho pr-nota">Los recordatorios salen entre las 9 y las 21 h y paran en cuanto firma. El closer y el coach son los de cada venta.</p></div></section>
      <section className="pr-caja"><h2>Firma de la empresa</h2><p className="pr-nota">Va puesta en todos los contratos que se envíen desde ahora.</p>
        <div className="cl-campos"><label>Quién firma<input value={a.firmante} onChange={(e) => setA({ ...a, firmante: e.target.value })} placeholder="Nombre y apellidos" /></label><label>Cargo<input value={a.cargo} onChange={(e) => setA({ ...a, cargo: e.target.value })} placeholder="P. ej. Dirección" /></label></div>
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen incrustada (data:) */}
        {a.firma && !dibuja ? <div className="ct-firma-emp"><img src={a.firma} alt="Firma de la empresa" /><button type="button" className="btn mini" onClick={() => { setDibuja(true); setA({ ...a, firma: "" }); }}>Cambiar firma</button></div>
          : <><Firma alto={150} onCambio={(f) => setA((x) => x && { ...x, firma: f ?? "" })} /><label className="fc-link ct-subir">o sube una imagen de la firma<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) imagenAPng(f).then((s) => { setA((x) => x && { ...x, firma: s }); setDibuja(false); }, (x) => aviso((x as Error).message)); }} /></label></>}</section>
      <section className="pr-caja"><h2>Emails al cliente</h2><p className="pr-nota">Puedes usar {"{{nombre}}, {{programa}}, {{closer}}, {{coach}} y {{caduca}}"}. El botón para firmar va debajo del texto. Con *asteriscos* sale en negrita.</p>
        {TEXTOS.map(({ k, t }) => <details key={k} className="ct-email"><summary>{t}</summary><div className="cl-campos"><label className="cl-ancho">Asunto<input value={a.textos[k].asunto} onChange={(e) => texto(k, { asunto: e.target.value })} /></label><label className="cl-ancho">Texto<textarea rows={8} value={a.textos[k].texto} onChange={(e) => texto(k, { texto: e.target.value })} /></label></div></details>)}</section>
    </>
  );
}
