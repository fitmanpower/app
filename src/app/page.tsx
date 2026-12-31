"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { apartadosDe, inicioDe } from "@/configuracion/permisos";
import { leerPuestos } from "@/configuracion/puestos";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(async ({ data }) => {
      if (!data.session) return router.replace("/login");
      // Cada uno entra en el primer apartado que puede ver (closers y coaches: «Mi agenda»).
      const { data: emp } = await sb.rpc("mkt_unirme");
      const eid = Array.isArray(emp) ? (emp[0] as string | undefined) : undefined;
      const { data: m } = eid ? await sb.from("mkt_miembros").select("rol,puesto,apartados").eq("empresa_id", eid).eq("user_id", data.session.user.id).maybeSingle() : { data: null };
      router.replace(m && eid ? inicioDe(apartadosDe(m.rol, m.puesto, m.apartados, await leerPuestos(eid))) : "/marketing/hoy");
    });
  }, [router]);
  return <div className="center">Cargando…</div>;
}
