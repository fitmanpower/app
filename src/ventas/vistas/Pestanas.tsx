"use client";
// Cabecera única del apartado «Calendarios» (como en GHL): vista de calendario, lista de citas, pipeline y configuración.
import Link from "next/link";
import { usePathname } from "next/navigation";

const ARRIBA = [
  { href: "/ventas/calendario", t: "Vista de calendario" },
  { href: "/ventas/citas", t: "Lista de citas" },
  { href: "/ventas/pipeline", t: "Pipeline" },
  { href: "/ventas/agendas", t: "Configuración de calendario", grupo: ["/ventas/agendas", "/ventas/formularios", "/ventas/equipo", "/ventas/conexiones"] },
];
const AJUSTES = [
  { href: "/ventas/agendas", t: "Calendarios" },
  { href: "/ventas/equipo", t: "Disponibilidad" },
  { href: "/ventas/conexiones", t: "Conexiones" },
];

export function Pestanas() {
  const ruta = usePathname();
  const enAjustes = AJUSTES.some((a) => ruta.startsWith(a.href));
  return (
    <div className="ven-cab">
      <h1>Calendarios</h1>
      <nav className="ven-tabs">
        {ARRIBA.map((p) => {
          const on = p.grupo ? p.grupo.some((g) => ruta.startsWith(g)) : ruta.startsWith(p.href);
          return <Link key={p.href} href={p.href} className={"ven-tab" + (on ? " on" : "")}>{p.t}</Link>;
        })}
      </nav>
      {enAjustes && (
        <nav className="ven-subtabs">
          {AJUSTES.map((p) => <Link key={p.href} href={p.href} className={"ven-subtab" + (ruta.startsWith(p.href) ? " on" : "")}>{p.t}</Link>)}
        </nav>
      )}
    </div>
  );
}
