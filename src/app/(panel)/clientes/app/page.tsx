"use client";
// Sin clienta elegida: abre la app de la primera clienta activa.
import { useEffect } from "react";
import { useKit } from "@/clientes/kit";

export default function Page() {
  const k = useKit();
  const c = k.d.arr("clients").filter((x) => x.status !== "archivado").sort((a, b) => a.name.localeCompare(b.name))[0];
  const go = k.go;
  useEffect(() => { go(c ? `/clientes/app/${c.id}/inicio` : "/clientes/lista"); }, [c, go]);
  return null;
}
