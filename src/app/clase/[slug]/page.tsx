import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Sala } from "@/salas/publico/Sala";
import "@/salas/sala.css";

// Sala de una clase (sin iniciar sesión). ?s=<fecha> abre una fecha concreta; sin él, la que toca. ?nombre= rellena el nombre.
export const metadata: Metadata = { title: "Clase · FitManPower", description: "Entra en la clase", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0e0e0e", interactiveWidget: "resizes-content" };

const uuid = (x: unknown) => (typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x) ? x : undefined);
async function Contenido({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  return <Sala slug={slug} sesion={uuid(q.s)} nombre={typeof q.nombre === "string" ? q.nombre.slice(0, 40) : undefined} />;
}
export default function PaginaClase(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <main className="sala-main"><Suspense fallback={<div className="sala-aviso"><p>Abriendo la clase…</p></div>}><Contenido {...props} /></Suspense></main>;
}
