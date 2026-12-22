"use client";
// Vista previa del borrador (solo con sesión del equipo): /p/<slug>?prueba=1, y &v=<id> para una versión del test A/B.
// Se pinta igual que la pública y carga el mismo lp-1.js, pero sin contar visitas ni disparar el píxel.
import { use, useEffect, useState } from "react";
import { leerPaginaPorSlug } from "../datos";
import { datosLanz } from "@/marketing/embudos/lanzamientos";
import { conLanzamiento, normalizar, type Landing } from "../modelo";
import { Render, urlFuente } from "../Render";

const JS = "/lp/lp-1.js";

export function Prueba({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [l, setL] = useState<Landing | null | false>(null);
  const [v, setV] = useState<string | null>(null);
  useEffect(() => {
    const vid = new URLSearchParams(window.location.search).get("v");
    leerPaginaPorSlug(slug).then(async (p) => {
      if (!p) { setL(false); return; }
      const va = vid && vid !== "a" ? p.ab?.variantes.find((x) => x.id === vid) : null;
      setV(va ? va.id : null);
      const b = va ? normalizar(va.borrador) : p.borrador;
      setL(b.ajustes.embudo ? conLanzamiento(b, await datosLanz(b.ajustes.embudo, b.ajustes.lanz), true) : b);
    }, () => setL(false));
  }, [slug]);
  useEffect(() => {
    if (!l || document.getElementById("lp-cfg")) return;
    const a = l.ajustes;
    const cfg = document.createElement("script"); cfg.id = "lp-cfg"; cfg.type = "application/json";
    cfg.textContent = JSON.stringify({ slug, v, prueba: true, emergente: a.emergente?.slug ? { tipo: a.emergente.tipo, slug: a.emergente.slug, titulo: a.emergente.titulo ?? "" } : null,
      sb: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY });
    document.body.appendChild(cfg);
    const s = document.createElement("script"); s.src = JS; s.defer = true; document.body.appendChild(s);
  }, [l, slug, v]);
  if (l === null) return <div className="lp-no">Cargando el borrador…</div>;
  if (!l) return <div className="lp-no"><b>No se puede ver este borrador.</b><span>Entra en la app con tu cuenta del equipo y vuelve a abrir el enlace.</span></div>;
  return (
    <div className="lp-publica">
      <link rel="stylesheet" href={urlFuente(l.ajustes.fuente)} />
      <div className="lp-aviso-prueba">Vista previa del borrador{v ? ` · versión ${v.toUpperCase()}` : ""} · la gente ve la versión publicada</div>
      <Render landing={l} publica />
    </div>
  );
}
