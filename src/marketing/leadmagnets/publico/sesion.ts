"use client";
// La visita de una persona: sus respuestas, en qué paso va y qué ha pulsado.
// Al terminar, las respuestas quedan en la dirección (#r=…): si abre la página en otro navegador (el de Instagram no siempre deja
// descargar), vuelve a su resultado sin contestar otra vez y cuenta como la misma visita.
import { useEffect, useRef, useState } from "react";
import { claveResultado, contestada, type LMPublico, type Respuestas } from "../motor";
import { apuntarClics, apuntarMarca, apuntarRespuestas, utmDe } from "./api";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const nuevoId = () => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
};
/** El número de esta visita: el mismo si recarga la página en la misma pestaña. */
export function idVisita(slug: string): string {
  const k = `lm:${slug}`;
  try { const g = sessionStorage.getItem(k); if (g && UUID.test(g)) return g; } catch { /* sin memoria: cuenta como otra visita */ }
  const id = nuevoId();
  try { sessionStorage.setItem(k, id); } catch { /* igual */ }
  return id;
}
const guardarEnHash = (id: string, r: Respuestas) => history.replaceState(history.state, "", `#r=${encodeURIComponent(JSON.stringify([id, r]))}`);
function leerHash(): { id: string; r: Respuestas } | null {
  try {
    const m = window.location.hash.match(/^#r=(.+)$/);
    if (!m) return null;
    const [id, r] = JSON.parse(decodeURIComponent(m[1])) as [string, Respuestas];
    return UUID.test(id) && r && Object.values(r).every((v) => typeof v === "string") ? { id, r } : null;
  } catch { return null; }
}

export type SesionLM = {
  respuestas: Respuestas; paso: number; terminado: boolean;
  responder: (cambios: Respuestas) => void; atras: () => void; repetir: () => void; marcar: (que: "pdf" | "cta") => void;
};
/** prueba = vista previa del equipo: no apunta nada. */
export function useSesionLM(lm: LMPublico, prueba: boolean): SesionLM {
  const id = useRef("");
  const [respuestas, setRespuestas] = useState<Respuestas>({});
  const [paso, setPaso] = useState(0);
  const n = lm.config.preguntas.length;
  useEffect(() => {
    const h = leerHash();
    id.current = h?.id ?? idVisita(lm.slug);
    if (!prueba) void apuntarClics(id.current, lm.slug, {}, utmDe(window.location.search));
    // Se lee después de pintar: el servidor no conoce el #… de la dirección.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (h && n && lm.config.preguntas.every((q) => contestada(q, h.r))) { setRespuestas(h.r); setPaso(n); }
  }, [lm, n, prueba]);
  const arriba = () => window.scrollTo({ top: 0 });
  return {
    respuestas, paso, terminado: paso >= n,
    responder: (cambios) => {
      const r = { ...respuestas, ...cambios };
      setRespuestas(r); setPaso(paso + 1); arriba();
      if (paso + 1 < n) return;
      guardarEnHash(id.current, r);
      if (!prueba) void apuntarRespuestas(id.current, lm.slug, r, claveResultado(lm.config, r), utmDe(window.location.search));
    },
    atras: () => { setPaso(Math.max(0, paso - 1)); arriba(); },
    // Repetirlo cambia las respuestas de la misma visita: no cuenta como otra persona.
    repetir: () => { setPaso(0); setRespuestas({}); history.replaceState(history.state, "", window.location.pathname + window.location.search); arriba(); },
    marcar: (que) => { if (!prueba) void apuntarMarca(id.current, lm.slug, que, utmDe(window.location.search)); },
  };
}
