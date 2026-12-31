"use client";
// Cabecera del apartado Configuración: todas sus partes en pestañas, para que en el menú lateral sea una sola entrada.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMarketing } from "@/marketing/Contexto";

const PESTANAS = [
  { href: "/configuracion/usuarios", t: "Usuarios", soloAdmin: true },
  { href: "/configuracion/puesta-en-marcha", t: "Puesta en marcha", soloAdmin: true },
  { href: "/configuracion/origenes", t: "Orígenes de leads", soloAdmin: true },
  { href: "/configuracion/numeros", t: "Números de WhatsApp", soloAdmin: true },
  { href: "/configuracion/plantillas-whatsapp", t: "Plantillas", soloAdmin: true },
  { href: "/configuracion/claves-api", t: "Claves API", soloAdmin: true },
  { href: "/configuracion/conexiones", t: "Conexiones", soloAdmin: false },
];

export function PestanasConfiguracion() {
  const ruta = usePathname();
  const { admin } = useMarketing();
  const ver = PESTANAS.filter((p) => admin || !p.soloAdmin);
  return (
    <header className="top">
      <div className="brand">Configuración</div>
      {ver.length > 1 && (
        <nav className="tabs" aria-label="Partes de Configuración">
          {ver.map((p) => (
            <Link key={p.href} href={p.href} aria-current={ruta.startsWith(p.href) ? "page" : undefined}>{p.t}</Link>
          ))}
        </nav>
      )}
    </header>
  );
}
