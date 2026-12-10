"use client";
// Menú lateral de la app. Se irá llenando por áreas: hoy Marketing (Instagram y cada embudo) y Configuración.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "../Contexto";
import { leerEmbudos } from "../embudos/datos";
import type { Embudo } from "../embudos/logica";
import { siInstagram } from "simple-icons";
import { leerDatosPM } from "@/configuracion/VistaPuestaEnMarcha";
import { resumen } from "@/configuracion/pasos";

/** Avisa al menú de que la lista de embudos ha cambiado (crear, renombrar, archivar, borrar). */
export const avisarEmbudos = () => window.dispatchEvent(new Event("fmp-embudos"));

/** Ocultar o mostrar el menú en ordenador. Se recuerda en este navegador. */
const cambiarOculto = () => {
  const o = document.documentElement.classList.toggle("lat-oculto");
  try { localStorage.setItem("fmpLatOculto", o ? "1" : "0"); } catch { /* sin almacenamiento */ }
};

/** Icono de cada embudo según su nombre (webinar = cámara, reto = trofeo…). */
const iconoEmbudo = (n: string) => {
  const t = n.toLowerCase();
  if (/webinar|clase|directo|masterclass/.test(t)) return "🎥";
  if (/reto|challenge/.test(t)) return "🏆";
  if (/vsl|v[ií]deo/.test(t)) return "▶️";
  if (/lead ?magnet|regalo|gu[ií]a|ebook/.test(t)) return "🎁";
  if (/whats/.test(t)) return "💬";
  if (/email|newsletter/.test(t)) return "✉️";
  if (/podcast/.test(t)) return "🎙️";
  if (/llamada|cita/.test(t)) return "📞";
  return "🔻";
};
const LogoIg = () => <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden style={{ fill: "currentColor" }}><path d={siInstagram.path} /></svg>;

/** Logo de FitManPower (copiado de su web a nuestro almacenamiento público). */
const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;

const IG = ["/marketing/hoy", "/marketing/planificar", "/marketing/perfil", "/marketing/contenidos", "/marketing/stories"];

export function Lateral() {
  const ruta = usePathname();
  const { sesion, admin } = useMarketing();
  const [embudos, setEmbudos] = useState<Embudo[]>([]);
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const abierto = abiertoEn === ruta; // al cambiar de página el menú del móvil se cierra solo
  const setAbierto = (v: boolean) => setAbiertoEn(v ? ruta : null);

  useEffect(() => {
    try { if (localStorage.getItem("fmpLatOculto") === "1") document.documentElement.classList.add("lat-oculto"); } catch { /* sin almacenamiento */ }
  }, []);

  // Contador de «Puesta en marcha» (solo administradores).
  const [pm, setPm] = useState<{ hechos: number; total: number } | null>(null);
  useEffect(() => { if (admin) leerDatosPM(sesion.empresaId).then((d) => setPm(resumen(d)), () => {}); }, [admin, sesion.empresaId, ruta]);

  useEffect(() => {
    const leer = () => leerEmbudos(sesion.empresaId).then((e) => setEmbudos(e.filter((x) => !x.archivado)), () => {});
    leer();
    window.addEventListener("fmp-embudos", leer);
    return () => window.removeEventListener("fmp-embudos", leer);
  }, [sesion.empresaId]);

  const item = (href: string, t: string, activo: boolean, extra?: React.ReactNode, fin?: React.ReactNode) => (
    <Link href={href} className="lat-i" aria-current={activo ? "page" : undefined}>{extra}{t}{fin}</Link>
  );

  return (
    <>
      <button type="button" className="lat-movil btn" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>☰ Menú</button>
      <button type="button" className="lat-mostrar" onClick={cambiarOculto} title="Mostrar el menú" aria-label="Mostrar el menú">☰</button>
      <aside className={"lateral" + (abierto ? " abierto" : "")} aria-label="Menú principal">
        <div className="lat-top">
          <Link href="/marketing/hoy" className="lat-marca" aria-label="FitManPower"><img src={LOGO} alt="FitManPower" /></Link>
          <button type="button" className="lat-ocultar" onClick={cambiarOculto} title="Ocultar el menú" aria-label="Ocultar el menú">«</button>
        </div>
        <nav>
          <div className="lat-sec">Marketing</div>
          {item("/marketing/hoy", "Instagram", IG.includes(ruta), <span className="lat-ico" aria-hidden><LogoIg /></span>)}
          {embudos.map((e) => item(`/marketing/embudos/${e.id}`, e.nombre, ruta === `/marketing/embudos/${e.id}`, <span className="lat-ico" aria-hidden>{iconoEmbudo(e.nombre)}</span>))}
          {item("/marketing/embudos", "Todos los embudos", ruta === "/marketing/embudos", <span className="lat-ico" aria-hidden>➕</span>)}

          <div className="lat-sec">Ventas</div>
          {item("/ventas/mi-agenda", "Mi agenda", ruta === "/ventas/mi-agenda", <span className="lat-ico" aria-hidden>🙋</span>)}
          {item("/ventas/calendario", "Calendarios", ruta.startsWith("/ventas") && ruta !== "/ventas/mi-agenda", <span className="lat-ico" aria-hidden>📅</span>)}

          <div className="lat-sec">Configuración</div>
          {admin && item("/configuracion/puesta-en-marcha", "Puesta en marcha", ruta === "/configuracion/puesta-en-marcha", <span className="lat-ico" aria-hidden>🚀</span>, pm && pm.hechos < pm.total ? <span className="lat-cont">{pm.hechos}/{pm.total}</span> : null)}
          {item("/configuracion/conexiones", "Conexiones", ruta.startsWith("/configuracion/conexiones"), <span className="lat-ico" aria-hidden>🔌</span>)}
        </nav>
        <a className="lat-i lat-salir" href="/salir">Salir</a>
      </aside>
    </>
  );
}
