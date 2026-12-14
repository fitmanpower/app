"use client";
// /crm lleva a la primera vista del CRM que puede ver cada uno (Todos, Setting, Llamadas o Clientes).
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useVistasCrm } from "@/crm/vistas/Cabecera";

export default function Pagina() {
  const vistas = useVistasCrm();
  const router = useRouter();
  useEffect(() => { if (vistas[0]) router.replace(vistas[0].href); }, [vistas, router]);
  return <p className="crm-vacio">{vistas.length ? "Cargando…" : "No tienes acceso al CRM."}</p>;
}
