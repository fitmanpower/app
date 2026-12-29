"use client";
// Casos de éxito listos para los lead magnets. Los carga Carlos o Grok (mkt-api); solo se usan los que una persona marca con permiso.
import { useState } from "react";
import { subirImagen } from "@/landings/datos";
import { useMarketing } from "../../Contexto";
import { borrarCaso, guardarCaso, type Caso, type Pagina } from "../datos";
import { Fotos } from "./Nuevo";

const VACIO: Omit<Caso, "id"> = { nombre: "", resultado: "", historia: "", frase: "", temas: "", fotos: [], enlace: "", permiso: "", autorizado: false };

export function Casos({ casos, paginas, alCambiar }: { casos: Caso[]; paginas: Pagina[]; alCambiar: () => Promise<void> }) {
  const { sesion, editor, aviso } = useMarketing(), [edita, setEdita] = useState<string | null>(null);
  const sinPermiso = casos.filter((c) => !c.autorizado).length;
  const hacer = async (f: () => Promise<unknown>, hecho: string) => { try { await f(); await alCambiar(); aviso(hecho); } catch (e) { aviso((e as Error).message); } };
  const permitir = (c: Caso) => {
    const en = paginas.filter((p) => p.casos.includes(c.id));
    const texto = c.autorizado ? `¿Quitar el permiso de ${c.nombre}? No saldrá en lo que hagas desde ahora.${en.length ? ` Sigue saliendo en ${en.map((p) => p.nombre).join(", ")}: pide ahí que lo quite.` : ""}` : `¿${c.nombre} ha dado permiso para contar su caso y enseñar sus fotos?`;
    if (window.confirm(texto)) void hacer(() => guardarCaso(sesion.empresaId, { ...c, autorizado: !c.autorizado }), c.autorizado ? "Permiso quitado" : "Listo para usar");
  };
  return <>
    {editor && edita !== "nuevo" && <div className="bar" style={{ marginBottom: 16 }}><button type="button" className="btn primary" onClick={() => setEdita("nuevo")}>Añadir un caso</button></div>}
    {edita === "nuevo" && <div className="lmg-caja"><Editar inicial={VACIO} onCerrar={() => setEdita(null)} alCambiar={alCambiar} /></div>}
    {sinPermiso > 0 && <p className="lmg-falta" style={{ marginBottom: 16 }}>{sinPermiso === 1 ? "Hay 1 caso sin confirmar" : `Hay ${sinPermiso} casos sin confirmar`}. No se usan hasta que digas que tienen permiso.</p>}
    <div className="lmg-lista">
      {casos.map((c) => <article key={c.id} className="lmg-ficha">
        {edita === c.id ? <div className="lmg-dentro" style={{ border: 0, margin: 0, padding: 0 }}><Editar inicial={c} onCerrar={() => setEdita(null)} alCambiar={alCambiar} /></div> : <>
          <header><div><h2>{c.nombre}</h2>{c.resultado && <p>{c.resultado}</p>}</div><span className={`pill ${c.autorizado ? "good" : "warn"}`}>{c.autorizado ? "Con permiso" : "Sin confirmar"}</span></header>
          <div className="lmg-caso">
            {c.frase && <blockquote>{c.frase}</blockquote>}
            {c.historia && <p>{c.historia}</p>}
            <Fotos fotos={c.fotos.filter((u) => /^https:\/\//.test(u))} />
            {(c.temas || c.permiso) && <p className="sub">{[c.temas && `Temas: ${c.temas}`, c.permiso && `Permiso: ${c.permiso}`].filter(Boolean).join(". ")}</p>}
            {/^https:\/\//.test(c.enlace) && <a href={c.enlace} target="_blank" rel="noopener">Ver dónde lo cuenta</a>}
          </div>
          {editor && <div className="bar">
            <button type="button" className={`btn ${c.autorizado ? "" : "primary"}`} onClick={() => permitir(c)}>{c.autorizado ? "Quitar permiso" : "Tiene permiso"}</button>
            <button type="button" className="btn" onClick={() => setEdita(c.id)}>Editar</button>
            <button type="button" className="btn ghost" onClick={() => { if (window.confirm(`¿Borrar el caso de ${c.nombre}?`)) void hacer(() => borrarCaso(c.id), "Borrado"); }}>Borrar</button>
          </div>}
        </>}
      </article>)}
      {!casos.length && edita !== "nuevo" && <div className="empty">Aún no hay casos de éxito. Puedes añadirlos tú o pedirle a Grok que los cargue.</div>}
    </div>
  </>;
}

function Editar({ inicial, onCerrar, alCambiar }: { inicial: Omit<Caso, "id"> & { id?: string }; onCerrar: () => void; alCambiar: () => Promise<void> }) {
  const { sesion, aviso } = useMarketing(), [c, setC] = useState(inicial), [msg, setMsg] = useState(""), [yendo, setYendo] = useState(false);
  const poner = (x: Partial<Caso>) => setC((a) => ({ ...a, ...x }));
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setYendo(true); setMsg("");
    try { await guardarCaso(sesion.empresaId, { ...c, nombre: c.nombre.trim() }); await alCambiar(); aviso("Guardado"); onCerrar(); } catch (x) { setMsg((x as Error).message); setYendo(false); }
  };
  const subir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const l = [...(e.target.files ?? [])].slice(0, 10 - c.fotos.length); e.target.value = ""; setYendo(true); setMsg("");
    try { for (const f of l) { const u = await subirImagen(sesion.empresaId, f); setC((a) => ({ ...a, fotos: [...a.fotos, u] })); } } catch (x) { setMsg((x as Error).message); }
    setYendo(false);
  };
  return (
    <form onSubmit={enviar}>
      <label className="f">Nombre que se puede enseñar<input type="text" value={c.nombre} maxLength={80} onChange={(e) => poner({ nombre: e.target.value })} /></label>
      <label className="f">Resultado<input type="text" value={c.resultado} maxLength={300} placeholder="Kilos y en cuánto tiempo" onChange={(e) => poner({ resultado: e.target.value })} /></label>
      <label className="f">Su historia<textarea rows={4} value={c.historia} maxLength={4000} placeholder="Cómo estaba, qué le costaba y qué cambió" onChange={(e) => poner({ historia: e.target.value })} /></label>
      <label className="f">Una frase suya, tal como la dijo<textarea rows={2} value={c.frase} maxLength={600} onChange={(e) => poner({ frase: e.target.value })} /></label>
      <label className="f">Temas<input type="text" value={c.temas} maxLength={300} placeholder="dulces, menopausia, poco tiempo" onChange={(e) => poner({ temas: e.target.value })} /></label>
      <label className="f">Enlace al reel o vídeo<input type="url" value={c.enlace} maxLength={500} onChange={(e) => poner({ enlace: e.target.value })} /></label>
      <label className="lmg-check"><input type="checkbox" checked={c.autorizado} onChange={(e) => poner({ autorizado: e.target.checked })} /><span>Tengo su permiso para contar su caso y enseñar sus fotos</span></label>
      <label className="f">Cómo lo dio<input type="text" value={c.permiso} maxLength={500} placeholder="Por WhatsApp, en marzo" onChange={(e) => poner({ permiso: e.target.value })} /></label>
      {c.autorizado && <label className="f">Fotos<input type="file" accept="image/*" multiple disabled={yendo} onChange={subir} /></label>}
      <Fotos fotos={c.fotos} onQuitar={(u) => poner({ fotos: c.fotos.filter((x) => x !== u) })} />
      <div className="bar"><button type="submit" className="btn primary" disabled={yendo || !c.nombre.trim()}>Guardar</button><button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button></div>
      {msg && <p className="err" role="alert">{msg}</p>}
    </form>
  );
}
