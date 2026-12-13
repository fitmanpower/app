"use client";
// Cabecera única de «Configuración»: en el menú lateral solo aparece esta entrada y aquí dentro están sus partes.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMarketing } from "@/marketing/Contexto";

export const PARTES_CONFIG = [
  { href: "/configuracion/usuarios", t: "Usuarios", admin: true },
  { href: "/configuracion/puesta-en-marcha", t: "Puesta en marcha", admin: true },
  { href: "/configuracion/claves-api", t: "Claves API", admin: true },
  { href: "/configuracion/conexiones", t: "Conexiones", admin: false },
];

export function PestanasConfig() {
  const ruta = usePathname();
  const { admin } = useMarketing();
  const partes = PARTES_CONFIG.filter((p) => admin || !p.admin);
  return (
    <div className="ven-cab">
      <h1>Configuración</h1>
      <nav className="ven-tabs" aria-label="Configuración">
        {partes.map((p) => <Link key={p.href} href={p.href} className={"ven-tab" + (ruta.startsWith(p.href) ? " on" : "")}>{p.t}</Link>)}
      </nav>
    </div>
  );
}
