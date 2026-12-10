"use client";
// Pestaña Perfil: réplica del perfil de Instagram con las métricas de lo que hace la gente al entrar.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import { cargarPerfil, guardarEnlace, guardarPerfilCfg, idPorEnlace } from "../../datos/perfil";
import { metricas, preparar, rango, type Periodo } from "../../logica/perfil";
import type { DatosPerfil } from "../../tipos";
import { Anclados, Destacadas, Enlace, Otras, Resumen } from "./Panel";
import { PerfilInstagram, type Zona } from "./PerfilInstagram";
import { SelectorPeriodo } from "./SelectorPeriodo";

const CLAVE = "fmpPerfilPeriodo";
function periodoGuardado(): Periodo {
  if (typeof window === "undefined") return { dias: 30 };
  try { const p = JSON.parse(localStorage.getItem(CLAVE) ?? ""); if (p && (p.dias || p.desde)) return p; } catch {}
  return { dias: 30 };
}

export function VistaPerfil() {
  const { sesion, editor, piezas, aviso } = useMarketing();
  const [datos, setDatos] = useState<DatosPerfil | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>(periodoGuardado);
  const [zona, setZona] = useState<Zona | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [soloReels, setSoloReels] = useState(false);

  const recargar = useCallback(() => cargarPerfil(sesion.empresaId).then(setDatos, (e) => setError(String(e.message ?? e))), [sesion.empresaId]);
  useEffect(() => { recargar(); }, [recargar]);
  // Los datos de Instagram se sincronizan cada 15 min: la vista se recarga sola cada 5 min y al volver a la pestaña.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") recargar(); }, 5 * 60_000);
    const v = () => { if (document.visibilityState === "visible") recargar(); };
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [recargar]);

  const D = useMemo(() => (datos?.cuenta ? preparar(datos, piezas) : null), [datos, piezas]);
  const r = useMemo(() => rango(periodo), [periodo]);
  const M = useMemo(() => (D ? metricas(D, r) : null), [D, r]);

  const cambiarPeriodo = (p: Periodo) => { setPeriodo(p); try { localStorage.setItem(CLAVE, JSON.stringify(p)); } catch {} };
  const irA = (z: Zona) => {
    setZona(z);
    const id = z === "dm" ? "otras" : z;
    document.getElementById("pz-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  async function alternarPin(id: string) {
    if (!datos) return;
    const a = [...(datos.cfg.anclados ?? [])], i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1); else { if (a.length >= 6) a.shift(); a.push(id); }
    const cfg = { ...datos.cfg, anclados: a };
    setDatos({ ...datos, cfg });
    try { await guardarPerfilCfg(sesion.empresaId, cfg); } catch (e) { aviso("No se pudieron guardar los anclados: " + (e as Error).message); }
  }
  async function moverPin(id: string, d: number) {
    if (!datos) return;
    const a = [...(datos.cfg.anclados ?? [])], i = a.indexOf(id), j = i + d;
    if (i < 0 || j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    const cfg = { ...datos.cfg, anclados: a };
    setDatos({ ...datos, cfg });
    try { await guardarPerfilCfg(sesion.empresaId, cfg); } catch (e) { aviso("No se pudo guardar el orden: " + (e as Error).message); }
  }
  async function pinPorEnlace(url: string) {
    if (!datos) return false;
    try {
      const id = await idPorEnlace(sesion.empresaId, url.trim());
      if (!id) { aviso("No encuentro ese reel. Copia el enlace desde Instagram (Compartir → Copiar enlace)."); return false; }
      if ((datos.cfg.anclados ?? []).includes(id)) { aviso("Ese reel ya está marcado como anclado."); return true; }
      await alternarPin(id); recargar(); aviso("Reel anclado añadido. Sus comentarios se leen en unos 15 minutos."); return true;
    } catch (e) { aviso("No se pudo buscar el reel: " + (e as Error).message); return false; }
  }
  async function guardarWa(url: string) {
    if (!/^https:\/\//.test(url)) { aviso("El enlace debe empezar por https://"); return; }
    try { await guardarEnlace(sesion.empresaId, "whatsapp", "Botón de WhatsApp de la web", url); aviso(`Guardado. Pon ${location.origin}/l/whatsapp en el botón de la web.`); recargar(); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
  }

  return (
    <section className="view">
      <div className="hero"><h1>Perfil</h1></div>
      {error ? <div className="empty">No se pudo cargar el perfil: {error}</div>
        : !datos ? <div className="empty">Cargando el perfil…</div>
        : !D || !M ? <div className="empty">Todavía no hay ninguna cuenta de Instagram conectada.</div>
        : (
          <div className="igwrap">
            <PerfilInstagram D={D} M={M} r={r} zona={zona} onZona={irA} eligiendo={eligiendo} onPin={alternarPin} soloReels={soloReels} onSoloReels={setSoloReels} />
            <aside className="igleg">
              <SelectorPeriodo valor={periodo} onCambio={cambiarPeriodo} onError={aviso} />
              <Resumen D={D} M={M} r={r} zona={zona} />
              <Enlace D={D} M={M} r={r} zona={zona} editor={editor} onGuardarWa={guardarWa} />
              <Destacadas D={D} M={M} r={r} zona={zona} />
              <Anclados D={D} M={M} r={r} zona={zona} editor={editor} eligiendo={eligiendo} onElegir={() => { setEligiendo(!eligiendo); setZona("anclados"); }} onEnlace={pinPorEnlace} onQuitar={alternarPin} onMover={moverPin} />
              <Otras D={D} M={M} r={r} zona={zona} />
              <p className="meta">Verde: igual o mejor que el periodo anterior de la misma duración; ámbar: hasta un 20 % peor; rojo: más de un 20 % peor; gris: sin datos para comparar. Conversaciones actualizadas cada hora; última sincronización de Instagram: {D.cuenta?.ultima_sync ? new Date(D.cuenta.ultima_sync).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) : "—"}.</p>
            </aside>
          </div>
        )}
    </section>
  );
}
