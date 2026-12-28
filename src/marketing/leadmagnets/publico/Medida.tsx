"use client";
// Página a medida: el HTML corre aislado en un iframe y lo que manda (respuestas, clics, WhatsApp, PDF) se apunta como en los demás tipos.
import { useEffect, useMemo, useRef, useState } from "react";
import { datosCaso, normalizar, slugDe, type LMPublico, type Respuestas } from "../motor";
import { descargarPdf, navegadorDeApp } from "../pdf";
import { apuntarClics, apuntarMarca, apuntarRespuestas, utmDe } from "./api";
import { datosCasos, montar, type MensajeLM } from "./puente";
import { idVisita } from "./sesion";

const texto = (x: unknown, n: number) => (typeof x === "string" || typeof x === "number" || typeof x === "boolean" ? String(x).trim().slice(0, n) : Array.isArray(x) ? x.map(String).join(", ").slice(0, n) : "");
const clave = (k: string) => slugDe(k).replace(/-/g, "_");
/** Tope de avisos por visita, por si una página se queda en bucle. */
const TOPE = 400;

export function Medida({ lm, prueba, alFallar }: { lm: LMPublico; prueba: boolean; alFallar?: (m: string) => void }) {
  const marco = useRef<HTMLIFrameElement>(null), [nota, setNota] = useState("");
  const doc = useMemo(() => montar(lm.html ?? "", { casos: datosCasos(lm.casos, datosCaso), titulo: lm.config.casos.titulo, prueba }), [lm, prueba]);
  // El iframe se pone cuando ya hay quien escuche: así no se pierde ningún mensaje.
  const [listo, setListo] = useState(false);

  useEffect(() => {
    const id = idVisita(lm.slug), utm = utmDe(window.location.search), clics: Record<string, number> = {};
    const respuestas: Respuestas = {}; let resultado = "", n = 0, t: ReturnType<typeof setTimeout> | null = null, hayR = false, hayC = false;
    const mandar = () => {
      if (t) clearTimeout(t);
      t = null;
      if (prueba) return;
      if (hayR) { hayR = false; void apuntarRespuestas(id, lm.slug, respuestas, resultado, utm); }
      if (hayC) { hayC = false; void apuntarClics(id, lm.slug, clics, utm); }
    };
    const pronto = () => { t ??= setTimeout(mandar, 700); };
    const marcar = (que: "pdf" | "cta") => { if (!prueba) void apuntarMarca(id, lm.slug, que, utm); };
    const ir = (url: string) => {
      if (/^https?:\/\/(wa\.me|(api|web)\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(url)) marcar("cta");
      mandar();
      if (prueba) window.open(url, "_blank", "noopener"); else window.location.href = url;
    };
    const oir = (ev: MessageEvent) => {
      const m = ev.data as MensajeLM;
      if (!marco.current || ev.source !== marco.current.contentWindow || m?.lm !== 1 || ++n > TOPE) return;
      if (m.t === "responder" && m.d && typeof m.d === "object") {
        for (const [k, v] of Object.entries(m.d).slice(0, 40)) { const q = clave(k), x = texto(v, 120); if (q && x) { respuestas[q] = x; hayR = true; } }
        pronto();
      } else if (m.t === "resultado") { resultado = texto(m.d, 200); hayR = true; pronto(); }
      else if (m.t === "clic") { const k = texto(m.d, 60); if (k) { clics[k] = (clics[k] ?? 0) + 1; hayC = true; pronto(); } }
      else if (m.t === "whatsapp") ir(`https://wa.me/${lm.config.whatsapp.numero}?text=${encodeURIComponent(texto(m.d, 500) || lm.config.whatsapp.mensaje)}`);
      else if (m.t === "abrir") { const u = texto(m.d, 2000); if (/^(https?|tel|mailto):/i.test(u)) ir(u); }
      else if (m.t === "imprimir") marcar("pdf");
      else if (m.t === "error") alFallar?.(texto(m.d, 300));
      else if (m.t === "pdf") {
        const { resultado: r } = normalizar({ resultado: m.d }, "medida");
        setNota("Preparando tu PDF…");
        descargarPdf({ ...lm, config: { ...lm.config, resultado: r, pdf: { ...lm.config.pdf, titulo: r.titulo } } }, {}).then(() => {
          marcar("pdf");
          setNota(navegadorDeApp() ? "¿No se ha descargado? Toca los tres puntos de arriba, elige «Abrir en el navegador» y descárgalo ahí." : "Listo. Lo tienes en tus descargas.");
        }, () => setNota("No se pudo crear el PDF. Prueba otra vez."));
      }
    };
    window.addEventListener("message", oir);
    window.addEventListener("pagehide", mandar);
    if (!prueba) void apuntarClics(id, lm.slug, {}, utm);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setListo(true);
    return () => { mandar(); window.removeEventListener("message", oir); window.removeEventListener("pagehide", mandar); };
  }, [lm, prueba, alFallar]);
  useEffect(() => { if (!nota || nota.startsWith("Preparando")) return; const t = setTimeout(() => setNota(""), 9000); return () => clearTimeout(t); }, [nota]);

  return (
    <div className="lmp lmp-medida">
      {listo && <iframe ref={marco} title={lm.nombre || lm.promesa} srcDoc={doc} sandbox="allow-scripts allow-forms allow-modals allow-downloads" allow="clipboard-write" />}
      {nota && <p className="lmp-aviso" role="status">{nota}</p>}
    </div>
  );
}
