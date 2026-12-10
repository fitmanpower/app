"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMarketing } from "../Contexto";
import { hoy } from "../logica/contenido";

// Marketing tiene apartados: el contenido orgánico de Instagram (con sus pestañas), los embudos y las conexiones.
const APARTADOS = [
  { href: "/marketing/hoy", t: "Instagram", es: (r: string) => !r.startsWith("/marketing/embudos") && !r.startsWith("/marketing/conexiones") },
  { href: "/marketing/embudos", t: "Embudos", es: (r: string) => r.startsWith("/marketing/embudos") },
  { href: "/marketing/conexiones", t: "Conexiones", es: (r: string) => r.startsWith("/marketing/conexiones") },
];
const PESTANAS_IG = [
  { href: "/marketing/hoy", t: "Hoy" },
  { href: "/marketing/planificar", t: "Planificar" },
  { href: "/marketing/perfil", t: "Perfil" },
  { href: "/marketing/contenidos", t: "Contenidos" },
];

export function Cabecera() {
  const ruta = usePathname();
  const { editor, abrir } = useMarketing();
  const enIg = APARTADOS[0].es(ruta);
  return (
    <>
      <header className="top">
        <div className="brand"><i />FitManPower · Marketing</div>
        <nav className="tabs apartados" aria-label="Apartados de marketing">
          {APARTADOS.map((a) => (
            <Link key={a.href} href={a.href} aria-current={a.es(ruta) ? "page" : undefined}>{a.t}</Link>
          ))}
        </nav>
        {editor && enIg && <button className="btn primary" type="button" onClick={() => abrir({ tipo: "ficha", id: null, fecha: hoy() })}>+ Nueva pieza</button>}
        <a className="btn ghost" href="/salir">Salir</a>
      </header>
      {enIg && (
        <nav className="tabs subtabs" aria-label="Vistas de Instagram">
          {PESTANAS_IG.map((p) => (
            <Link key={p.href} href={p.href} aria-current={ruta === p.href ? "page" : undefined}>{p.t}</Link>
          ))}
        </nav>
      )}
      {!editor && <div className="note">Solo puedes ver: pide a Carlos permiso de edición para guardar cambios.</div>}
    </>
  );
}
