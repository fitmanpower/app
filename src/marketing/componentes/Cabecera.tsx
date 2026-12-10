"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMarketing } from "../Contexto";
import { hoy } from "../logica/contenido";

const PESTANAS = [
  { href: "/marketing/hoy", t: "Hoy" },
  { href: "/marketing/planificar", t: "Planificar" },
  { href: "/marketing/perfil", t: "Perfil" },
  { href: "/marketing/contenidos", t: "Contenidos" },
  { href: "/marketing/resultados", t: "Resultados" },
  { href: "/marketing/datos", t: "Datos" },
];

export function Cabecera() {
  const ruta = usePathname();
  const { editor, abrir } = useMarketing();
  return (
    <>
      <header className="top">
        <div className="brand"><i />FitManPower · Contenido</div>
        <nav className="tabs" aria-label="Vistas">
          {PESTANAS.map((p) => (
            <Link key={p.href} href={p.href} aria-current={ruta === p.href ? "page" : undefined}>{p.t}</Link>
          ))}
        </nav>
        {editor && <button className="btn primary" type="button" onClick={() => abrir({ tipo: "ficha", id: null, fecha: hoy() })}>+ Nueva pieza</button>}
        <a className="btn ghost" href="/salir">Salir</a>
      </header>
      {!editor && <div className="note">Solo puedes ver: pide a Carlos permiso de edición para guardar cambios.</div>}
    </>
  );
}
