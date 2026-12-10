"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(async ({ data }) => {
      if (!data.session) return router.replace("/login");
      // Closers y coaches (sin permiso de edición) van directos a «Mi agenda».
      const { data: emp } = await sb.rpc("mkt_unirme");
      const eid = Array.isArray(emp) ? (emp[0] as string | undefined) : undefined;
      const { data: m } = eid ? await sb.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.session.user.id).maybeSingle() : { data: null };
      router.replace(m?.rol === "lector" ? "/ventas/mi-agenda" : "/marketing/hoy");
    });
  }, [router]);
  return <div className="center">Cargando…</div>;
}
