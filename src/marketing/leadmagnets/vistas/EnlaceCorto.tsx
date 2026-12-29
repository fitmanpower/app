"use client";
// Estado del enlace corto /l/<slug> de un lead magnet. Crear uno nuevo es directo; cambiar a dónde lleva uno que ya existe se confirma siempre.
import { useState } from "react";
import { useMarketing } from "../../Contexto";
import { apuntarEnlace, corto, pagina, type Enlace, type LM } from "../datos";

export function EnlaceCorto({ lm, enlace, alCambiar }: { lm: Pick<LM, "cta" | "slug" | "enlace_slug" | "publicado">; enlace?: Enlace; alCambiar: () => void }) {
  const { sesion, editor, aviso } = useMarketing();
  const [seguro, setSeguro] = useState(false), [yendo, setYendo] = useState(false);
  if (!lm.slug || !lm.enlace_slug) return <p><b>Enlace corto</b> sin poner</p>;
  const aqui = pagina(lm.slug), bien = enlace?.destino === aqui;
  const aplicar = async () => {
    setYendo(true);
    try { await apuntarEnlace(sesion.empresaId, lm, enlace); aviso(`/l/${lm.enlace_slug} ya lleva a /lm/${lm.slug}`); setSeguro(false); alCambiar(); } catch (e) { aviso("No se pudo cambiar: " + (e as Error).message); }
    setYendo(false);
  };
  return (
    <div className="lmg-corto">
      <p><b>Enlace corto</b> {enlace ? <a href={corto(enlace.slug)} target="_blank" rel="noopener">/l/{enlace.slug}</a> : `/l/${lm.enlace_slug}`} {bien ? <span className="ok">lleva a esta página</span> : enlace ? <span>lleva a otro sitio: <a href={enlace.destino} target="_blank" rel="noopener">{enlace.destino.replace(/^https:\/\/(www\.)?/, "").slice(0, 40)}…</a></span> : "aún no existe"}</p>
      {!bien && editor && (!lm.publicado ? <p className="meta">Podrás apuntarlo aquí cuando esté publicado.</p>
        : !enlace ? <button type="button" className="btn" disabled={yendo} onClick={aplicar}>Crear /l/{lm.enlace_slug}</button>
        : !seguro ? <button type="button" className="btn" onClick={() => setSeguro(true)}>Apuntarlo a /lm/{lm.slug}</button>
        : <span className="bar"><button type="button" className="btn primary" disabled={yendo} onClick={aplicar}>Sí, cambiarlo</button><button type="button" className="btn ghost" onClick={() => setSeguro(false)}>No</button><span className="meta">Quien pulse el enlace que ya has repartido irá a la página nueva.</span></span>)}
    </div>
  );
}
