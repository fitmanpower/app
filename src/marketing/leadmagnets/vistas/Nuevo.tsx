"use client";
// Tres maneras de empezar un lead magnet: encargárselo a Claude, pegar el enlace de un artefacto o pegar el código.
import { useState } from "react";
import { subirImagen } from "@/landings/datos";
import { useMarketing } from "../../Contexto";
import { crear, type Caso } from "../datos";
import { tituloDe, type Formato } from "../logica";
import { ArchivoHtml } from "./ArchivoHtml";

type Modo = "crear" | "enlace" | "codigo";
export function Nuevo({ casos, carpeta, alCrear }: { casos: Caso[]; /** La que se está viendo: ahí se guarda. */ carpeta?: string; alCrear: (id: string, pedir: boolean) => Promise<void> }) {
  const { sesion } = useMarketing(), eid = sesion.empresaId;
  const [modo, setModo] = useState<Modo>("crear"), [msg, setMsg] = useState(""), [yendo, setYendo] = useState(false);
  const [nombre, setNombre] = useState(""), [encargo, setEncargo] = useState(""), [formato, setFormato] = useState<Formato>("pagina"), [quienes, setQuienes] = useState<string[]>([]), [fotos, setFotos] = useState<string[]>([]);
  const [enlace, setEnlace] = useState(""), [codigo, setCodigo] = useState(""), [archivo, setArchivo] = useState("");
  const listos = casos.filter((c) => c.autorizado);
  const falta = modo === "crear" ? !encargo.trim() || !nombre.trim() : modo === "enlace" ? !enlace.trim() : !codigo.trim();
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); if (falta) { setMsg("Elige primero el archivo."); return; } setYendo(true); setMsg("");
    try {
      const id = await crear(eid, { carpeta, ...(modo === "crear" ? { nombre, encargo: encargo.trim(), formato, casos: quienes, fotos } : modo === "enlace" ? { nombre: "", enlace } : { nombre: tituloDe(codigo), html: codigo.trim() }) });
      setNombre(""); setEncargo(""); setQuienes([]); setFotos([]); setEnlace(""); setCodigo(""); setArchivo("");
      await alCrear(id, modo !== "codigo");
    } catch (x) { setMsg((x as Error).message); }
    setYendo(false);
  };
  const subir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const l = [...(e.target.files ?? [])].slice(0, 40 - fotos.length); e.target.value = ""; setYendo(true); setMsg("");
    try { for (const f of l) { const u = await subirImagen(eid, f); setFotos((x) => [...x, u]); } } catch (x) { setMsg((x as Error).message); }
    setYendo(false);
  };
  return (
    <form className="lmg-caja" onSubmit={enviar}>
      <div className="seg" role="group" aria-label="Cómo empezar">
        {([["crear", "Que lo haga Claude"], ["enlace", "Tengo el enlace"], ["codigo", "Tengo el archivo"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={modo === k} onClick={() => { setModo(k); setMsg(""); }}>{t}</button>)}
      </div>
      {modo === "crear" && <>
        <label className="f">Nombre<input type="text" value={nombre} maxLength={200} placeholder="Come dulce y sigue perdiendo peso" onChange={(e) => setNombre(e.target.value)} /></label>
        <label className="f">Qué quieres que haga<textarea rows={7} maxLength={12000} value={encargo} placeholder="Para quién es, qué le enseñas, qué le preguntas y qué se lleva al final." onChange={(e) => setEncargo(e.target.value)} /></label>
        <div className="seg" role="group" aria-label="Formato">
          {([["pagina", "Página interactiva"], ["pdf", "PDF"], ["presentacion", "Presentación"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={formato === k} onClick={() => setFormato(k)}>{t}</button>)}
        </div>
        <fieldset><legend>Casos de éxito</legend>
          {listos.length ? <div className="lmg-elegir">{listos.map((c) => <label key={c.id} className="lmg-check"><input type="checkbox" checked={quienes.includes(c.id)} onChange={(e) => setQuienes(e.target.checked ? [...quienes, c.id].slice(0, 20) : quienes.filter((x) => x !== c.id))} /><span>{c.nombre}{c.resultado && `, ${c.resultado}`}</span></label>)}</div>
            : <p className="sub">Aún no hay ninguno con permiso. Se añaden en la pestaña «Casos de éxito».</p>}
        </fieldset>
        <label className="f">Fotos tuyas o de los productos<input type="file" accept="image/*" multiple disabled={yendo} onChange={subir} /></label>
        <Fotos fotos={fotos} onQuitar={(u) => setFotos(fotos.filter((x) => x !== u))} />
        <p className="sub">Siempre pide nombre, email y WhatsApp antes de dar lo mejor, y guarda lo que conteste cada persona.</p>
      </>}
      {modo === "enlace" && <label className="f">Enlace de tu artefacto de Claude<input type="url" placeholder="https://claude.ai/artifact/…" value={enlace} onChange={(e) => setEnlace(e.target.value)} /></label>}
      {modo === "codigo" && <>
        <ArchivoHtml nombre={archivo} boton="Guardar" alElegir={(c, n) => { setCodigo(c); setArchivo(n); setMsg(""); }} />
        <details className="lmg-pegar"><summary>O pega el código</summary><textarea rows={6} spellCheck={false} aria-label="Código del artefacto" value={archivo ? "" : codigo} onChange={(e) => { setCodigo(e.target.value); setArchivo(""); }} /></details>
      </>}
      <div className="bar"><button type="submit" className="btn primary" disabled={yendo || (falta && modo !== "codigo")}>{yendo ? "Un momento…" : modo === "crear" ? "Encargárselo a Claude" : modo === "codigo" ? "Guardar" : "Convertir en lead magnet"}</button></div>
      {msg && <p className="err" role="alert">{msg}</p>}
    </form>
  );
}

export function Fotos({ fotos, onQuitar }: { fotos: string[]; onQuitar?: (u: string) => void }) {
  if (!fotos.length) return null;
  return (
    <ul className="lmg-fotos">
      {fotos.map((u, i) => <li key={u}>
        {/* eslint-disable-next-line @next/next/no-img-element -- pueden venir de cualquier sitio */}
        <img src={u} alt={`Foto ${i + 1}`} loading="lazy" />
        {onQuitar && <button type="button" onClick={() => onQuitar(u)} aria-label={`Quitar la foto ${i + 1}`}>×</button>}
      </li>)}
    </ul>
  );
}
