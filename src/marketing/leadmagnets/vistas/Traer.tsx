"use client";
// Traer una página ya hecha (un artefacto de Claude u otro HTML): archivo o código pegado.
import { useState } from "react";
import { MAX_HTML } from "../medida";

export function Traer({ onTraer, boton = "Usar esta página", children }: { onTraer: (html: string) => Promise<void>; boton?: string; children?: React.ReactNode }) {
  const [t, setT] = useState(""), [msg, setMsg] = useState(""), [yendo, setYendo] = useState(false);
  const archivo = async (a?: File) => {
    if (!a) return;
    if (a.size > MAX_HTML) { setMsg("Pesa demasiado (600 KB como mucho)."); return; }
    setMsg(""); setT(await a.text());
  };
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); e.stopPropagation();
    const h = t.trim();
    if (/^https?:\/\/\S+$/.test(h)) { setMsg("Con el enlace no basta: Claude no deja leerlo desde fuera. En el artefacto, pulsa «Copiar» o «Descargar» y tráelo aquí."); return; }
    if (h.length > MAX_HTML) { setMsg("Pesa demasiado (600 KB como mucho)."); return; }
    if (!/<[a-z]/i.test(h)) { setMsg("Esto no parece una página: pega el código entero del artefacto."); return; }
    setYendo(true); setMsg("");
    try { await onTraer(h); setT(""); } catch (x) { setMsg((x as Error).message); }
    setYendo(false);
  };
  return (
    <form className="lmg-traer" onSubmit={enviar}>
      {children}
      <p className="sub">En Claude, abre el artefacto y pulsa «Copiar» o «Descargar». Pega aquí el código o elige el archivo.</p>
      <label className="f">Código del artefacto<textarea rows={5} spellCheck={false} value={t} onChange={(e) => setT(e.target.value)} /></label>
      <label className="f">O el archivo<input type="file" accept=".html,.htm,.jsx,.tsx,.js,.txt,text/html" onChange={(e) => { void archivo(e.target.files?.[0]); e.target.value = ""; }} /></label>
      <div className="bar"><button type="submit" className="btn primary" disabled={!t.trim() || yendo}>{yendo ? "Cargando…" : boton}</button><span className="err" role="alert">{msg}</span></div>
    </form>
  );
}
