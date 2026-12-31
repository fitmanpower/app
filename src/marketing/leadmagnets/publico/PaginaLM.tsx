"use client";
// Página pública /lm/<slug>: el artefacto corre aislado en un iframe y lo que manda (respuestas, contacto, enlaces) se apunta aquí.
// ?prueba=1 con sesión del equipo enseña la página aunque no esté publicada y no guarda nada. &grabar=1 quita el aviso, para grabarla. ?v=<visita> = vuelve desde el enlace de su email.
import { useEffect, useMemo, useRef, useState } from "react";
import { appInterna } from "@/comunidades/deeplink";
import { apuntarLead, apuntarVisita, leerMio, utmDe, type Lead, type PaginaPublica, type Respuestas } from "./api";
import { montar, type MensajeLM } from "./puente";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const nuevoId = () => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
};
/** El número de esta visita: el mismo si recarga la página en la misma pestaña. */
function idVisita(slug: string): string {
  const k = `lm:${slug}`;
  try { const g = sessionStorage.getItem(k); if (g && UUID.test(g)) return g; } catch { /* sin memoria: cuenta como otra visita */ }
  const id = nuevoId();
  try { sessionStorage.setItem(k, id); } catch { /* igual */ }
  return id;
}
const texto = (x: unknown, n: number) => (typeof x === "string" || typeof x === "number" || typeof x === "boolean" ? String(x).trim().slice(0, n) : Array.isArray(x) ? x.map(String).join(", ").slice(0, n) : "");
/** Tope de avisos por visita, por si una página se queda en bucle. */
const TOPE = 500;
const BOTONES = "Botones pulsados";
const Mensaje = ({ t, p }: { t: string; p?: string }) => <div className="lmp-msg"><h1>{t}</h1>{p && <p>{p}</p>}</div>;

export function PaginaLM({ slug, pagina, prueba }: { slug: string; pagina: PaginaPublica | null; prueba: boolean }) {
  const [borrador, setBorrador] = useState<PaginaPublica | null | "cargando">(prueba ? "cargando" : null);
  useEffect(() => { if (prueba) import("../datos").then((m) => m.leerParaPrueba(slug)).then(setBorrador, () => setBorrador(null)); }, [prueba, slug]);
  if (borrador === "cargando") return <Mensaje t="Cargando…" />;
  // Sin sesión, ?prueba=1 es la página normal: se ve lo publicado y cuenta.
  const ver = borrador ?? pagina;
  return ver?.html ? <Artefacto p={ver} prueba={!!borrador} /> : <Mensaje t="Esta página no está disponible" p="Puede que el enlace haya cambiado. Escríbenos por Instagram y te lo pasamos." />;
}

function Artefacto({ p, prueba }: { p: PaginaPublica; prueba: boolean }) {
  const marco = useRef<HTMLIFrameElement>(null), [nota, setNota] = useState("");
  // &grabar=1: sin el aviso de vista previa, para que no salga en el vídeo.
  const [limpia] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("grabar"));
  // El iframe se pone cuando ya hay quien escuche (así no se pierde ningún mensaje) y se sabe lo que contestó, si vuelve desde su email.
  const [guardado, setGuardado] = useState<Respuestas | null | undefined>(undefined);
  const doc = useMemo(() => (guardado === undefined ? "" : montar(p.html, { guardado, prueba })), [p.html, guardado, prueba]);

  useEffect(() => {
    const id = idVisita(p.slug), utm = utmDe(window.location.search), v = new URLSearchParams(window.location.search).get("v") ?? "", vuelve = UUID.test(v);
    const respuestas: Respuestas = {}; let contacto: Lead = {}, n = 0, t: ReturnType<typeof setTimeout> | null = null, hay = false, vivo = true;
    const mandar = () => { if (t) clearTimeout(t); t = null; if (hay && !prueba) void apuntarVisita(id, p.slug, respuestas, utm); hay = false; };
    const pronto = () => { hay = true; t ??= setTimeout(mandar, 700); };
    // En el navegador de Instagram, Facebook o TikTok no se pueden guardar archivos: al elegir «Abrir en el navegador» llega con su resultado, sin empezar de cero.
    const volverAqui = () => { if (!vuelve && vivo && appInterna(navigator.userAgent)) { const u = new URL(window.location.href); u.searchParams.set("v", id); window.history.replaceState(null, "", u); } };
    const oir = (ev: MessageEvent) => {
      const m = ev.data as MensajeLM;
      if (!marco.current || ev.source !== marco.current.contentWindow || m?.lm !== 1 || ++n > TOPE) return;
      if (m.t === "responder" && m.d && typeof m.d === "object") {
        for (const [k, x] of Object.entries(m.d).slice(0, 40)) { const q = texto(k, 80), y = texto(x, 300); if (q && y) respuestas[q] = y; }
        pronto();
      } else if (m.t === "boton") {
        const b = texto(m.d, 60), antes = respuestas[BOTONES] ?? "";
        if (b && antes.length + b.length < 290) { respuestas[BOTONES] = antes ? `${antes} › ${b}` : b; pronto(); }
      } else if (m.t === "lead" && m.d && typeof m.d === "object") {
        const d = m.d as Record<string, unknown>;
        contacto = { ...contacto, ...(texto(d.nombre, 80) && { nombre: texto(d.nombre, 80) }), ...(texto(d.email, 200) && { email: texto(d.email, 200) }), ...(texto(d.telefono, 30) && { telefono: texto(d.telefono, 30) }), ...(typeof d.acepta === "boolean" && { acepta: d.acepta }), ...(texto(d.consentimiento, 600) && { consentimiento: texto(d.consentimiento, 600) }) };
        if (prueba) { setNota(`Prueba: aquí se guardaría el lead ${[contacto.nombre, contacto.email, contacto.telefono].filter(Boolean).join(" · ")}`); return; }
        const c = contacto, intento = async (veces: number) => { if (await apuntarLead(id, p.slug, c, respuestas, utm)) volverAqui(); else if (veces) setTimeout(() => void intento(veces - 1), 3000); };
        void intento(2);
      } else if (m.t === "abrir") {
        const u = texto(m.d, 2000);
        if (!/^(https?|tel|mailto):/i.test(u)) return;
        if (/^https?:\/\/(wa\.me|(api|web)\.whatsapp\.com)\//i.test(u)) { respuestas["Fue a WhatsApp"] = "sí"; hay = true; }
        mandar();
        if (prueba) window.open(u, "_blank", "noopener"); else window.location.href = u;
      }
    };
    window.addEventListener("message", oir);
    window.addEventListener("pagehide", mandar);
    if (vuelve) void leerMio(v, p.slug).then((r) => { if (vivo) setGuardado(r); });
    else { if (!prueba) void apuntarVisita(id, p.slug, {}, utm); setTimeout(() => { if (vivo) setGuardado(null); }, 0); }
    return () => { vivo = false; mandar(); window.removeEventListener("message", oir); window.removeEventListener("pagehide", mandar); };
  }, [p, prueba]);

  return (
    <div className="lmp">
      {doc && <iframe ref={marco} title={p.nombre || "FitManPower"} srcDoc={doc} sandbox="allow-scripts allow-forms allow-modals allow-downloads" allow="clipboard-write" />}
      {prueba && !limpia && <p className="lmp-nota" role="status">{nota || "Vista previa: no se guarda nada"}</p>}
    </div>
  );
}
