"use client";
// Cabecera del apartado Grabaciones (menú lateral): Grabaciones, Feedbacks y, para administradores Tipos de llamada y Automatizaciones.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMarketing } from "@/marketing/Contexto";

const PESTANAS = [
  { href: "/llamadas", t: "Llamadas grabadas", admin: false },
  { href: "/llamadas/feedbacks", t: "Feedbacks", admin: false },
  { href: "/llamadas/tipos", t: "Tipos de llamada", admin: true },
  { href: "/llamadas/automatizaciones", t: "Automatizaciones", admin: true },
];

export function CabeceraLlamadas({ extra }: { extra?: React.ReactNode }) {
  const ruta = usePathname();
  const { admin } = useMarketing();
  const vis = PESTANAS.filter((p) => admin || !p.admin);
  const activa = (h: string) => (h === "/llamadas" ? ruta === h || ruta.startsWith("/llamadas/grabacion") : ruta.startsWith(h));
  return (
    <div className="crm-cab">
      <h1>Grabaciones</h1>
      {vis.length > 1 && (
        <nav className="crm-tabs">
          {vis.map((p) => <Link key={p.href} href={p.href} className={"crm-tab" + (activa(p.href) ? " on" : "")}>{p.t}</Link>)}
        </nav>
      )}
      <span style={{ flex: 1 }} />
      {extra}
    </div>
  );
}
