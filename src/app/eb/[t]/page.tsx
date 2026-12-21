import type { Metadata } from "next";
import { Suspense } from "react";
import { Baja } from "@/emails/Baja";

// Página de baja de los emails: team.fitmanpower.com/eb/<token>. Un botón, sin iniciar sesión.
export const metadata: Metadata = { title: "Darme de baja", robots: { index: false } };

async function Contenido({ params, searchParams }: { params: Promise<{ t: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ t }, q] = await Promise.all([params, searchParams]);
  return <Baja token={t} campana={typeof q.c === "string" ? q.c : null} />;
}
export default function Pagina(p: { params: Promise<{ t: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={null}><Contenido {...p} /></Suspense>;
}
