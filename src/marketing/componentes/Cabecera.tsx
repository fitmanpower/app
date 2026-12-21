"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMarketing } from "../Contexto";
import { hoy } from "../logica/contenido";

// Cabecera del apartado Instagram (embudo especial): sus pestañas (Panel general primero) y el botón de nueva pieza.
const PESTANAS = [
  { href: "/marketing/instagram", t: "Panel" },
  { href: "/marketing/hoy", t: "Hoy" },
  { href: "/marketing/planificar", t: "Planificar" },
  { href: "/marketing/perfil", t: "Perfil" },
  { href: "/marketing/contenidos", t: "Contenidos" },
];

export function Cabecera() {
  const ruta = usePathname();
  const { editor, abrir } = useMarketing();
  return (
    <>
      <header className="top">
        <div className="brand">Instagram</div>
        <nav className="tabs" aria-label="Vistas de Instagram">
          {PESTANAS.map((p) => (
            <Link key={p.href} href={p.href} aria-current={ruta === p.href ? "page" : undefined}>{p.t}</Link>
          ))}
        </nav>
        {editor && <button className="btn primary" type="button" onClick={() => abrir({ tipo: "ficha", id: null, fecha: hoy() })}>+ Nueva pieza</button>}
      </header>
      {!editor && <div className="note">Solo puedes ver: pide a Carlos permiso de edición para guardar cambios.</div>}
    </>
  );
}
