"use client";
// Zona para elegir o arrastrar el archivo HTML de un lead magnet.
import { useState } from "react";

/** alElegir recibe el código del archivo. nombre = el elegido, para enseñarlo. */
export function ArchivoHtml({ nombre, boton, alElegir }: { nombre: string; /** El que hay que pulsar después. */ boton: string; alElegir: (codigo: string, nombre: string) => void }) {
  const [encima, setEncima] = useState(false), [msg, setMsg] = useState("");
  const usar = async (a?: File) => {
    if (!a) return;
    if (!/\.html?$/i.test(a.name) && a.type !== "text/html") { setMsg(`«${a.name}» no es un archivo HTML. Tiene que acabar en .html`); return; }
    setMsg(""); alElegir(await a.text(), a.name);
  };
  return <>
    <label className={`lmg-archivo${encima ? " encima" : ""}`} onDragOver={(e) => { e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)} onDrop={(e) => { e.preventDefault(); setEncima(false); void usar(e.dataTransfer.files[0]); }}>
      <b>{nombre || "Elige el archivo HTML"}</b>
      <span>{nombre ? `Elegido. Ahora pulsa «${boton}».` : "o arrástralo hasta aquí"}</span>
      <input type="file" accept=".html,.htm,text/html" aria-label="Archivo HTML" onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ""; void usar(a); }} />
    </label>
    {msg && <p className="err" role="alert">{msg}</p>}
  </>;
}
