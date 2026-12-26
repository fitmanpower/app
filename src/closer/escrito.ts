"use client";
// Última vez que le escribimos por WhatsApp a cada persona (para la bolita roja de «toca escribir»).
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export function useUltimoEscrito(ids: string[], clave: string): Map<string, number> {
  const [m, setM] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    if (!ids.length) return;
    let vivo = true;
    const desde = new Date(Date.now() - 60 * 864e5).toISOString();
    (async () => {
      const out = new Map<string, number>();
      for (let i = 0; i < ids.length; i += 25) {
        const parte = ids.slice(i, i + 25);
        const { data } = await supabase().from("mkt_mensajes").select("persona_id,at").in("persona_id", parte).eq("nos", true).eq("canal", "WA")
          .is("borrado_at", null).gte("at", desde).order("at", { ascending: false }).limit(1000);
        for (const x of (data ?? []) as { persona_id: string; at: string }[]) if (!out.has(x.persona_id)) out.set(x.persona_id, new Date(x.at).getTime());
      }
      if (vivo) setM(out);
    })().catch(() => {});
    return () => { vivo = false; };
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  return m;
}
