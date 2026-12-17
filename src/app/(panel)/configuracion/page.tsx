"use client";
// /configuracion a secas lleva a la primera pestaña que puede ver cada uno.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMarketing } from "@/marketing/Contexto";

export default function PaginaConfiguracion() {
  const { admin } = useMarketing();
  const router = useRouter();
  useEffect(() => { router.replace(admin ? "/configuracion/usuarios" : "/configuracion/conexiones"); }, [admin, router]);
  return <main><div className="empty">Cargando…</div></main>;
}
