"use client";
// Menú superior del apartado Productos. Cada uno ve las pestañas de su puesto.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMarketing } from "@/marketing/Contexto";

export function Pestanas() {
  const ruta = usePathname(), { sesion } = useMarketing(), en = ruta.startsWith("/productos/contratos"), onb = ruta.startsWith("/productos/onboarding"), ve = sesion.apartados.includes("contratos") || sesion.apartados.includes("productos");
  const ps = [{ h: "/productos", t: "Productos", si: sesion.apartados.includes("productos"), on: !en && !onb }, { h: "/productos/contratos", t: "Contratos", si: ve, on: en }, { h: "/productos/onboarding", t: "Onboarding", si: ve, on: onb }].filter((p) => p.si);
  return ps.length > 1 ? <nav className="tabs ct-tabs" aria-label="Productos">{ps.map((p) => <Link key={p.h} href={p.h} aria-current={p.on ? "page" : undefined}>{p.t}</Link>)}</nav> : null;
}
