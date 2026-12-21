"use client";
// Datos de la landing dentro del editor: mapa de calor de clics, hasta dónde baja la gente y cuánto ven de cada vídeo.
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Evento } from "../datos";
import { aMinutos } from "../modelo";

/** Mapa de calor: cada clic se pinta en su bloque (aunque luego se mueva de sitio) en la misma posición relativa. */
export function MapaCalor({ lienzo, eventos, version }: { lienzo: RefObject<HTMLDivElement | null>; eventos: Evento[]; version: unknown }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const el = lienzo.current; if (!el) return;
    const o = new ResizeObserver(() => setTick((x) => x + 1));
    o.observe(el);
    return () => o.disconnect();
  }, [lienzo]);
  useEffect(() => {
    const el = lienzo.current, cv = ref.current; if (!el || !cv) return;
    const w = el.scrollWidth, h = el.scrollHeight;
    cv.width = w; cv.height = h; cv.style.width = w + "px"; cv.style.height = h + "px";
    const ctx = cv.getContext("2d"); if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    const base = el.getBoundingClientRect(), R = 26;
    const cache = new Map<string, DOMRect | null>();
    const rect = (b: string) => {
      if (!cache.has(b)) { const x = el.querySelector(`[data-lp-id="${CSS.escape(b)}"]`) ?? el.querySelector(`[data-lp-sid="${CSS.escape(b)}"]`); cache.set(b, x ? x.getBoundingClientRect() : null); }
      return cache.get(b)!;
    };
    let n = 0;
    for (const e of eventos) {
      if (!e.bloque || e.x == null || e.y == null) continue;
      const r = rect(e.bloque); if (!r) continue;
      const x = r.left - base.left + e.x * r.width, y = r.top - base.top + e.y * r.height;
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, "rgba(0,0,0,0.35)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2); n++;
    }
    if (!n) return;
    // Colorear: poco = azul, medio = verde/amarillo, mucho = rojo.
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    let max = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > max) max = d[i];
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3]; if (!a) continue;
      const v = a / max;
      const [r, g, b] = v < 0.33 ? [40, 110 + v * 400, 255] : v < 0.66 ? [(v - 0.33) * 770, 230, 255 - (v - 0.33) * 770] : [255, 230 - (v - 0.66) * 680, 0];
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = Math.min(170, 50 + v * 140);
    }
    ctx.putImageData(img, 0, 0);
  }, [eventos, lienzo, tick, version]);
  return <canvas ref={ref} className="lpe-calor" aria-hidden />;
}

/** Rayas a lo alto de la página: qué % de las visitas llega hasta ahí. */
export function LineasScroll({ eventos }: { eventos: Evento[] }) {
  const max = new Map<string, number>();
  eventos.forEach((e) => { if (e.tipo === "scroll" && e.valor != null) max.set(e.visita, Math.max(max.get(e.visita) ?? 0, e.valor)); });
  const total = max.size;
  if (!total) return null;
  return <div className="lpe-scroll" aria-hidden>
    {[25, 50, 75, 100].map((p) => {
      const n = [...max.values()].filter((v) => v >= p).length;
      return <div key={p} className="lpe-scroll-l" style={{ top: `calc(${p}% - ${p === 100 ? 2 : 0}px)` }}><span>{Math.round((n / total) * 100)} % llega aquí</span></div>;
    })}
  </div>;
}

export function resumen(eventos: Evento[]) {
  const visitas = new Set(eventos.map((e) => e.visita)).size;
  const scroll = new Map<string, number>();
  eventos.forEach((e) => { if (e.tipo === "scroll" && e.valor != null) scroll.set(e.visita, Math.max(scroll.get(e.visita) ?? 0, e.valor)); });
  const medio = scroll.size ? Math.round([...scroll.values()].reduce((a, b) => a + b, 0) / scroll.size) : 0;
  const final = scroll.size ? Math.round(([...scroll.values()].filter((v) => v >= 95).length / scroll.size) * 100) : 0;
  const clics = eventos.filter((e) => e.tipo === "clic").length;
  return { visitas, medio, final, clics };
}

/** Retención del vídeo: % de quienes le dieron al play que siguen viéndolo en cada momento. */
export function Retencion({ eventos, bloque }: { eventos: Evento[]; bloque: string }) {
  const vs = new Map<string, { v: number; d: number }>();
  eventos.forEach((e) => {
    if (e.tipo !== "video" || e.bloque !== bloque || e.valor == null) return;
    const a = vs.get(e.visita);
    vs.set(e.visita, { v: Math.max(a?.v ?? 0, e.valor), d: Math.max(a?.d ?? 0, e.extra ?? 0) });
  });
  const lista = [...vs.values()];
  if (!lista.length) return <p className="frm-mut">Aún no hay reproducciones medidas de este vídeo.</p>;
  const dur = Math.max(...lista.map((x) => x.d), ...lista.map((x) => x.v), 1);
  const N = 24, pasos = Array.from({ length: N + 1 }, (_, i) => (dur * i) / N);
  const pct = pasos.map((t) => Math.round((lista.filter((x) => x.v >= t).length / lista.length) * 100));
  const media = Math.round((lista.reduce((a, x) => a + Math.min(x.v, dur), 0) / lista.length / dur) * 100);
  const mitad = pct[Math.round(N / 2)], fin = pct[N];
  return <div className="lpe-ret">
    <div className="lpe-ret-n"><span><b>{lista.length}</b> le dieron al play</span><span><b>{media} %</b> visto de media</span><span><b>{mitad} %</b> llega a la mitad</span><span><b>{fin} %</b> lo ve entero</span></div>
    <div className="lpe-ret-g" role="img" aria-label={`Retención: ${mitad} % llega a la mitad`}>
      {pct.map((p, i) => <i key={i} style={{ height: `${Math.max(2, p)}%` }} title={`${aMinutos(pasos[i])} · ${p} %`} />)}
    </div>
    <div className="lpe-ret-ej"><span>0:00</span><span>{aMinutos(dur / 2)}</span><span>{aMinutos(dur)}</span></div>
  </div>;
}
