"use client";
// Lo que pasa en el navegador de la visita: contar la visita y los clics, píxel de Meta, ventana emergente y código propio de la cabecera.
import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import type { Ajustes } from "../modelo";
import { Incrustado } from "./Incrustado";
import { Medidor } from "./Medidor";

const BOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|headless/i;
type Fbq = ((...a: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };

function cargarPixel(id: string) {
  const w = window as unknown as { fbq?: Fbq; _fbq?: Fbq };
  if (!w.fbq) {
    const n = function (...a: unknown[]) { if (n.callMethod) n.callMethod(...a); else n.queue!.push(a); } as Fbq;
    n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
    w.fbq = n; w._fbq = n;
    const s = document.createElement("script"); s.async = true; s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);
  }
  w.fbq!("init", id);
  w.fbq!("track", "PageView");
}

export function Cliente({ slug, ajustes, prueba }: { slug: string; ajustes: Ajustes; prueba: boolean }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [consulta, setConsulta] = useState("");
  useEffect(() => {
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    const contar = !prueba && !BOT.test(navigator.userAgent);
    if (contar) sb.rpc("mkt_lan_evento", { s: slug, tipo: "visita" }).then(() => {}, () => {});
    if (ajustes.pixelMeta && /^\d{6,20}$/.test(ajustes.pixelMeta.trim()) && !prueba) cargarPixel(ajustes.pixelMeta.trim());
    if (ajustes.codigoCabecera?.trim() && !prueba) {
      try { document.head.appendChild(document.createRange().createContextualFragment(ajustes.codigoCabecera)); } catch { /* código mal escrito */ }
    }
    const clic = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-lp-clic]");
      if (!a) return;
      if (contar) sb.rpc("mkt_lan_evento", { s: slug, tipo: "clic" }).then(() => {}, () => {});
      const ev = a.dataset.lpPixel, w = window as unknown as { fbq?: Fbq };
      if (ev && w.fbq) w.fbq("track", ev);
      if (a.dataset.lpEmergente && dlg.current) {
        e.preventDefault();
        setConsulta(new URLSearchParams([...new URLSearchParams(window.location.search)].filter(([k]) => k !== "prueba")).toString());
        dlg.current.showModal();
      }
    };
    document.addEventListener("click", clic);
    return () => document.removeEventListener("click", clic);
  }, [slug, ajustes, prueba]);

  const em = ajustes.emergente;
  const medidor = <Medidor slug={slug} registrar={!prueba} />;
  if (!em?.slug) return medidor;
  return (<>{medidor}
    <dialog ref={dlg} className="lp-emergente" onClick={(e) => { if (e.target === dlg.current) dlg.current?.close(); }}>
      <div className="lp-emergente-caja">
        <button type="button" className="lp-emergente-x" aria-label="Cerrar" onClick={() => dlg.current?.close()}>✕</button>
        {em.titulo && <h2>{em.titulo}</h2>}
        <Incrustado src={`/${em.tipo === "calendario" ? "r" : "f"}/${em.slug}?incrustado=1${consulta ? "&" + consulta : ""}`} alto={em.tipo === "calendario" ? 680 : 520} titulo={em.titulo || "Formulario"} />
      </div>
    </dialog>
  </>);
}
