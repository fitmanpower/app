"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { crearAdaptador } from "@/marketing/datos";
import { markup } from "@/marketing/markup";
import "@/marketing/contenido.css";

declare global {
  interface Window {
    fmpData?: ReturnType<typeof crearAdaptador>;
    fmpCargado?: boolean;
  }
}

export default function Contenido() {
  const [estado, setEstado] = useState<"cargando" | "sin-acceso" | "listo">("cargando");
  const hecho = useRef(false);

  useEffect(() => {
    if (hecho.current) return;
    hecho.current = true;
    // El script del calendario se engancha al documento una sola vez: si ya se cargó, recargamos la página.
    if (window.fmpCargado) { window.location.reload(); return; }
    (async () => {
      const sb = supabase();
      const { data: ses } = await sb.auth.getSession();
      if (!ses.session) { window.location.replace("/login"); return; }
      const { data: empresas, error } = await sb.rpc("mkt_unirme");
      const empresaId = !error && Array.isArray(empresas) ? (empresas[0] as string | undefined) : undefined;
      if (!empresaId) { setEstado("sin-acceso"); return; }
      const { data: yo } = await sb
        .from("mkt_miembros")
        .select("rol")
        .eq("empresa_id", empresaId)
        .eq("user_id", ses.session.user.id)
        .maybeSingle();
      const { data: emp } = await sb.from("mkt_empresas").select("estados,plan_semana").eq("id", empresaId).maybeSingle();
      window.fmpData = crearAdaptador(
        sb, empresaId, yo?.rol === "admin" || yo?.rol === "editor",
        Array.isArray(emp?.estados) ? emp.estados : [], yo?.rol === "admin",
        Array.isArray(emp?.plan_semana) ? emp.plan_semana : [],
      );
      setEstado("listo");
    })();
  }, []);

  useEffect(() => {
    if (estado !== "listo" || window.fmpCargado) return;
    window.fmpCargado = true;
    const s = document.createElement("script");
    s.src = "/marketing/contenido.js";
    document.body.appendChild(s);
  }, [estado]);

  if (estado === "cargando") return <div className="center">Cargando…</div>;
  if (estado === "sin-acceso")
    return (
      <div className="center">
        <p>
          Tu cuenta todavía no tiene acceso. Pide a Carlos que te invite y vuelve a entrar.
          <br />
          <a href="/salir">Salir</a>
        </p>
      </div>
    );
  return <div dangerouslySetInnerHTML={{ __html: markup }} />;
}
