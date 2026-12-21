"use client";
// Medición de la visita y automatizaciones del vídeo:
// - clics (para el mapa de calor), hasta dónde baja y cuánto ve de cada vídeo (grabación de pantalla, YouTube, Vimeo o .mp4);
// - bloques escondidos que aparecen cuando el vídeo llega a su punto, y eventos del píxel en un punto del vídeo.
// No guarda nada de la persona: solo un número al azar por visita. registrar=false (vista previa) solo hace las automatizaciones.
import { useEffect } from "react";
import type { Hito } from "../modelo";

type Ev = { t: "clic" | "scroll" | "video"; b?: string; x?: number; y?: number; v?: number; d?: number };
const URL_RPC = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/mkt_lan_registrar`;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const r2 = (n: number) => Math.round(n * 1000) / 1000;

export function Medidor({ slug, registrar }: { slug: string; registrar: boolean }) {
  useEffect(() => {
    let visita = "";
    try { visita = sessionStorage.getItem("lpVisita:" + slug) || ""; } catch { /* sin almacenamiento */ }
    if (!visita) { visita = Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4); try { sessionStorage.setItem("lpVisita:" + slug, visita); } catch { /* */ } }
    const movil = window.innerWidth < 721;
    let cola: Ev[] = [];
    const meter = (e: Ev) => {
      if (!registrar) return;
      if (e.t !== "clic") cola = cola.filter((x) => !(x.t === e.t && x.b === e.b));
      cola.push(e);
    };
    const enviar = (salida = false) => {
      if (!cola.length) return;
      const eventos = cola.slice(0, 60); cola = cola.slice(60);
      fetch(URL_RPC, { method: "POST", keepalive: salida, headers: { "content-type": "application/json", apikey: KEY, authorization: `Bearer ${KEY}` },
        body: JSON.stringify({ s: slug, visita, movil, eventos }) }).catch(() => {});
    };
    const t = setInterval(() => enviar(), 4000);
    const salir = () => enviar(true);
    window.addEventListener("pagehide", salir);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") enviar(true); });

    // Clics: el bloque (o la sección) pulsado y la posición dentro de él.
    const clic = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-lp-id]") ?? (e.target as HTMLElement).closest<HTMLElement>("[data-lp-sid]");
      if (!el) return;
      const r = el.getBoundingClientRect();
      meter({ t: "clic", b: el.dataset.lpId ?? el.dataset.lpSid, x: r2((e.clientX - r.left) / r.width), y: r2((e.clientY - r.top) / r.height) });
    };
    document.addEventListener("click", clic, true);

    // Hasta dónde baja (en %, de 5 en 5).
    let maxScroll = 0;
    const scroll = () => {
      const h = document.documentElement.scrollHeight;
      const p = Math.min(100, Math.round(((window.scrollY + window.innerHeight) / h) * 100));
      if (p >= maxScroll + 5 || (p === 100 && maxScroll < 100)) { maxScroll = p; meter({ t: "scroll", v: p }); }
    };
    window.addEventListener("scroll", scroll, { passive: true });
    setTimeout(scroll, 500);

    // Bloques que ya vio en otra visita (aparecen directamente).
    const revelados = () => { try { return JSON.parse(localStorage.getItem("lpRevelados") || "[]") as string[]; } catch { return []; } };
    const yaVistos = new Set(revelados());
    document.querySelectorAll<HTMLElement>("[data-lp-revelar]").forEach((el) => { if (yaVistos.has(el.dataset.lpId!)) el.classList.add("lp-visto"); });

    // Vídeos: segundo máximo visto, automatizaciones y eventos del píxel.
    const videos = [...document.querySelectorAll<HTMLElement>("[data-lp-video]")];
    const estado = new Map<string, { max: number; enviado: number; hitos: Hito[]; hechos: Set<number> }>();
    const tiempo = (bid: string, seg: number, dur?: number) => {
      const s = estado.get(bid); if (!s || !(seg >= 0)) return;
      if (seg > s.max) {
        s.max = seg;
        if (seg - s.enviado >= 3 || (dur && seg >= dur - 1)) { s.enviado = seg; meter({ t: "video", b: bid, v: Math.round(seg), d: dur ? Math.round(dur) : undefined }); }
      }
      document.querySelectorAll<HTMLElement>("[data-lp-revelar]").forEach((el) => {
        const [v, p] = (el.dataset.lpRevelar ?? "").split(":");
        if (v === bid && seg >= Number(p) && !el.classList.contains("lp-visto")) {
          el.classList.add("lp-visto");
          try { localStorage.setItem("lpRevelados", JSON.stringify([...new Set([...revelados(), el.dataset.lpId!])].slice(-200))); } catch { /* */ }
        }
      });
      s.hitos.forEach((h, i) => {
        if (seg >= h.seg && !s.hechos.has(i)) {
          s.hechos.add(i);
          const w = window as unknown as { fbq?: (...a: unknown[]) => void };
          if (h.pixel && w.fbq && registrar) w.fbq("track", h.pixel, { content_name: `video ${Math.round(h.seg)}s` });
        }
      });
    };
    const marcos = new Map<Window, string>();
    videos.forEach((caja) => {
      const bid = caja.dataset.lpVideo!;
      let hitos: Hito[] = [];
      try { hitos = JSON.parse(caja.dataset.lpHitos || "[]"); } catch { /* */ }
      estado.set(bid, { max: -1, enviado: -10, hitos, hechos: new Set() });
      const v = caja.querySelector("video");
      if (v) { v.addEventListener("timeupdate", () => tiempo(bid, v.currentTime, v.duration || undefined)); return; }
      const f = caja.querySelector("iframe");
      if (!f) return;
      const hola = () => {
        if (!f.contentWindow) return;
        marcos.set(f.contentWindow, bid);
        if (/youtube/.test(f.src)) f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: bid, channel: "widget" }), "*");
        if (/vimeo/.test(f.src)) f.contentWindow.postMessage(JSON.stringify({ method: "addEventListener", value: "timeupdate" }), "*");
      };
      f.addEventListener("load", hola);
      hola();
    });
    const mensaje = (e: MessageEvent) => {
      const bid = e.source ? marcos.get(e.source as Window) : undefined;
      if (!bid) return;
      let d: { fmp?: string; s?: number; d?: number; event?: string; info?: { currentTime?: number; duration?: number }; data?: { seconds?: number; duration?: number } };
      try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      if (d?.fmp === "pantalla" && e.origin === location.origin && typeof d.s === "number") tiempo(bid, d.s, typeof d.d === "number" ? d.d : undefined);
      else if (/youtube/.test(e.origin) && d?.event === "infoDelivery" && d.info?.currentTime != null) tiempo(bid, d.info.currentTime, d.info.duration);
      else if (/vimeo/.test(e.origin)) {
        if (d?.event === "ready") (e.source as Window).postMessage(JSON.stringify({ method: "addEventListener", value: "timeupdate" }), "*");
        else if (d?.event === "timeupdate" && d.data?.seconds != null) tiempo(bid, d.data.seconds, d.data.duration);
      }
    };
    window.addEventListener("message", mensaje);
    // YouTube a veces no contesta al primer «listening» si el reproductor aún no estaba listo.
    const reintento = setInterval(() => marcos.forEach((bid, w) => { const s = estado.get(bid); if (s && s.max < 0) w.postMessage(JSON.stringify({ event: "listening", id: bid, channel: "widget" }), "*"); }), 2000);
    setTimeout(() => clearInterval(reintento), 20000);

    return () => {
      clearInterval(t); clearInterval(reintento); salir();
      window.removeEventListener("pagehide", salir); window.removeEventListener("scroll", scroll); window.removeEventListener("message", mensaje);
      document.removeEventListener("click", clic, true);
    };
  }, [slug, registrar]);
  return null;
}
