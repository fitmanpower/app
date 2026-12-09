"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Pestañas: las que aún no se han pasado a la versión nueva abren la página anterior.
const PESTANAS = [
  { href: "/marketing/contenido#hoy", t: "Hoy" },
  { href: "/marketing/contenido#planificar", t: "Planificar" },
  { href: "/marketing/perfil", t: "Perfil" },
  { href: "/marketing/contenido#resultados", t: "Resultados" },
  { href: "/marketing/contenido#datos", t: "Datos" },
];

export function Cabecera() {
  const ruta = usePathname();
  return (
    <header className="top">
      <div className="brand"><i />FitManPower · Contenido</div>
      <nav className="tabs" aria-label="Vistas">
        {PESTANAS.map((p) => (
          <Link key={p.href} href={p.href} aria-current={ruta === p.href ? "page" : undefined}>{p.t}</Link>
        ))}
      </nav>
      <a className="btn ghost" href="/salir">Salir</a>
    </header>
  );
}
