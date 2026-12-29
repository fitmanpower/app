"use client";
// Biblioteca reutilizable: casos de éxito (con su permiso) y bloques de texto para los lead magnets.
import { useState } from "react";
import { useMarketing } from "../../Contexto";
import { https } from "../../logica/contenido";
import { CATEGORIAS, borrarRecurso, esCaso, guardarRecurso, type Categoria, type ContenidoRecurso, type Recurso } from "../datos";
import { datosCaso, revisarCopy } from "../motor";

export function Recursos({ recursos, alCambiar }: { recursos: Recurso[]; alCambiar: () => void }) {
  const { editor } = useMarketing();
  const [cat, setCat] = useState<Categoria>("caso_exito"), [abierto, setAbierto] = useState<Recurso | "nuevo" | null>(null);
  const suyos = recursos.filter((r) => r.categoria === cat);
  const hecho = () => { setAbierto(null); alCambiar(); };
  return (
    <>
      <div className="bar">
        <div className="seg" role="group" aria-label="Categoría">{CATEGORIAS.map((c) => <button key={c.k} type="button" aria-pressed={cat === c.k} onClick={() => { setCat(c.k); setAbierto(null); }}>{c.t} ({recursos.filter((r) => r.categoria === c.k).length})</button>)}</div>
        <span className="sp" />
        {editor && <button type="button" className="btn primary" onClick={() => setAbierto("nuevo")}>+ Añadir</button>}
      </div>
      <p className="sub">{cat === "caso_exito" ? "Solo se pueden usar los casos con permiso de la persona. Si le quitas el permiso, desaparece de todas las páginas." : "Textos que puedes añadir a cualquier lead magnet desde su ficha."}</p>
      {abierto === "nuevo" && <Editor key={"n" + cat} cat={cat} onCerrar={() => setAbierto(null)} onHecho={hecho} />}
      <div className="lmg-recursos">
        {suyos.map((r) => abierto !== "nuevo" && abierto?.id === r.id ? <Editor key={r.id} cat={cat} r={r} onCerrar={() => setAbierto(null)} onHecho={hecho} /> : (
          <article key={r.id} className={r.activo ? "" : "off"}>
            <b>{r.titulo}</b>
            {esCaso(r) ? <><span>{datosCaso({ ...r.contenido, nombre: r.contenido.nombre || "Sin nombre" })}</span>{r.contenido.cita && <p>«{r.contenido.cita}»</p>}
              <span className={"fl " + (r.contenido.autorizado ? "good" : "warn")}>{r.contenido.autorizado ? "Con permiso" : "Sin permiso: no se usa"}</span></> : <p>{r.contenido.texto}</p>}
            {r.tags.length > 0 && <span className="meta">{r.tags.join(", ")}</span>}
            {!r.activo && <span className="meta">Desactivado</span>}
            {editor && <button type="button" className="btn" onClick={() => setAbierto(r)}>Editar</button>}
          </article>
        ))}
      </div>
      {!suyos.length && abierto !== "nuevo" && <div className="empty">{cat === "caso_exito" ? "Aún no hay casos. Añade los de personas que te hayan dado permiso." : "Aún no hay nada aquí."}</div>}
    </>
  );
}

function Editor({ cat, r, onCerrar, onHecho }: { cat: Categoria; r?: Recurso; onCerrar: () => void; onHecho: () => void }) {
  const { sesion } = useMarketing(), caso = cat === "caso_exito";
  const [titulo, setTitulo] = useState(r?.titulo ?? ""), [c, setC] = useState<ContenidoRecurso>(r?.contenido ?? {}), [tags, setTags] = useState((r?.tags ?? []).join(", ")), [activo, setActivo] = useState(r?.activo ?? true);
  const [msg, setMsg] = useState(""), [seguro, setSeguro] = useState(false);
  const set = (x: ContenidoRecurso) => setC((y) => ({ ...y, ...x }));
  const num = (v: string) => (v.trim() && isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : null);
  const copy = [...new Set([titulo, c.cita ?? "", c.texto ?? ""].flatMap(revisarCopy))];
  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault(); setMsg("Guardando…");
    const contenido: ContenidoRecurso = caso ? { nombre: c.nombre?.trim() ?? "", edad: c.edad ?? null, kilos_perdidos: c.kilos_perdidos ?? null, cita: c.cita?.trim() ?? "", tema: c.tema?.trim() ?? "", foto_url: https(c.foto_url), autorizado: c.autorizado === true } : { texto: c.texto?.trim() ?? "" };
    try { await guardarRecurso(sesion.empresaId, { id: r?.id, categoria: cat, titulo: (caso ? contenido.nombre : titulo.trim()) || "Sin título", contenido, tags: [...new Set(tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))], activo }); onHecho(); } catch (e) { setMsg("No se guardó: " + (e as Error).message); }
  };
  const quitar = async () => { if (!seguro) { setSeguro(true); return; } try { await borrarRecurso(r!.id); onHecho(); } catch (e) { setMsg("No se borró: " + (e as Error).message); } };
  return (
    <form className="lmg-nuevo" onSubmit={enviar}>
      <div className="grid">
        {caso ? <>
          <label className="f">Nombre<input type="text" required value={c.nombre ?? ""} onChange={(e) => set({ nombre: e.target.value })} /></label>
          <label className="f">Edad<input type="text" inputMode="numeric" defaultValue={c.edad ?? ""} onChange={(e) => set({ edad: num(e.target.value) })} /></label>
          <label className="f">Kilos perdidos<input type="text" inputMode="decimal" defaultValue={c.kilos_perdidos ?? ""} onChange={(e) => set({ kilos_perdidos: num(e.target.value) })} /></label>
          <label className="f w3">Lo que dijo, con sus palabras<textarea rows={3} value={c.cita ?? ""} onChange={(e) => set({ cita: e.target.value })} /></label>
          <label className="f">Tema<input type="text" placeholder="dulce, cenas, volver a empezar…" value={c.tema ?? ""} onChange={(e) => set({ tema: e.target.value })} /></label>
          <label className="f">Foto (enlace https, opcional)<input type="url" value={c.foto_url ?? ""} onChange={(e) => set({ foto_url: e.target.value })} /></label>
        </> : <>
          <label className="f w3">Título<input type="text" required value={titulo} onChange={(e) => setTitulo(e.target.value)} /></label>
          <label className="f w3">Texto<textarea rows={5} required value={c.texto ?? ""} onChange={(e) => set({ texto: e.target.value })} /></label>
        </>}
        <label className="f">Etiquetas, separadas por comas<input type="text" value={tags} onChange={(e) => setTags(e.target.value)} /></label>
      </div>
      {caso && <label className="ck lmg-permiso"><input type="checkbox" checked={c.autorizado === true} onChange={(e) => set({ autorizado: e.target.checked })} /> Tengo el permiso de esta persona para publicar su historia</label>}
      <label className="ck"><input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} /> Activo</label>
      {copy.length > 0 && <p className="fl warn lmg-hueco">Revisa el texto: {copy.join("; ")}</p>}
      <div className="bar" style={{ marginTop: 12 }}><button type="submit" className="btn primary">Guardar</button><button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button>
        {r && <button type="button" className="btn danger" onClick={quitar}>{seguro ? "¿Seguro? Pulsa otra vez" : "Eliminar"}</button>}<span className="meta" aria-live="polite">{msg}</span></div>
    </form>
  );
}
