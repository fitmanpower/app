"use client";
// Apartado Clientes: el módulo «Fitmanpower» tal cual (public/fitmanpower), dentro del panel y con los datos en Supabase.
import { useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { crearPuente } from "./datos";

type PuenteFP = ReturnType<typeof crearPuente>;

declare global { interface Window { fpDatos?: PuenteFP } }

export function VistaModulo() {
  const { sesion, editor } = useMarketing();
  // El puente tiene que existir antes de que el iframe arranque, así que se crea al montar.
  const [listo] = useState(() => { window.fpDatos = crearPuente(sesion.empresaId, editor); return true; });
  return listo ? <iframe className="fp-marco" src="/fitmanpower/index.html" title="Clientes" /> : null;
}
