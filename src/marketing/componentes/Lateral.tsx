"use client";
// Menú lateral de la app. Se irá llenando por áreas: hoy Marketing (Instagram y cada embudo) y Configuración.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "../Contexto";
import { leerEmbudos } from "../embudos/datos";
import type { Embudo } from "../embudos/logica";

/** Avisa al menú de que la lista de embudos ha cambiado (crear, renombrar, archivar, borrar). */
export const avisarEmbudos = () => window.dispatchEvent(new Event("fmp-embudos"));

const IG = ["/marketing/hoy", "/marketing/planificar", "/marketing/perfil", "/marketing/contenidos", "/marketing/stories"];

export function Lateral() {
  const ruta = usePathname();
  const { sesion } = useMarketing();
  const [embudos, setEmbudos] = useState<Embudo[]>([]);
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const abierto = abiertoEn === ruta; // al cambiar de página el menú del móvil se cierra solo
  const setAbierto = (v: boolean) => setAbiertoEn(v ? ruta : null);

  useEffect(() => {
    const leer = () => leerEmbudos(sesion.empresaId).then((e) => setEmbudos(e.filter((x) => !x.archivado)), () => {});
    leer();
    window.addEventListener("fmp-embudos", leer);
    return () => window.removeEventListener("fmp-embudos", leer);
  }, [sesion.empresaId]);

  const item = (href: string, t: string, activo: boolean, extra?: React.ReactNode) => (
    <Link href={href} className="lat-i" aria-current={activo ? "page" : undefined}>{extra}{t}</Link>
  );

  return (
    <>
      <button type="button" className="lat-movil btn" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>☰ Menú</button>
      <aside className={"lateral" + (abierto ? " abierto" : "")} aria-label="Menú principal">
        <Link href="/marketing/hoy" className="lat-marca"><i />FitManPower</Link>
        <nav>
          <div className="lat-sec">Marketing</div>
          {item("/marketing/hoy", "Instagram", IG.includes(ruta), <span className="lat-ico" aria-hidden>◎</span>)}
          {embudos.map((e) => item(`/marketing/embudos/${e.id}`, e.nombre, ruta === `/marketing/embudos/${e.id}`, <span className="lat-ico" aria-hidden>▽</span>))}
          {item("/marketing/embudos", "Todos los embudos", ruta === "/marketing/embudos", <span className="lat-ico" aria-hidden>＋</span>)}

          <div className="lat-sec">Configuración</div>
          {item("/configuracion/conexiones", "Conexiones", ruta.startsWith("/configuracion/conexiones"), <span className="lat-ico" aria-hidden>⇄</span>)}
        </nav>
        <a className="lat-i lat-salir" href="/salir">Salir</a>
      </aside>
    </>
  );
}
