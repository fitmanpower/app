// Programas que ha comprado cada clienta, leídos de sus ventas en el CRM (mkt_compras). Sin importes.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { sumaMeses } from "./base";

export type ProgramaCliente = {
  id: string; cliente_id: string; persona_id: string; programa: string; meses: number | null; tiempo_extra: string | null; fecha: string; inicio: string | null;
  coach: string | null; estado: "activa" | "devolucion"; notas_coach: string | null;
};
/** Por clienta, el más reciente primero. Mientras se lee, vacío. */
export function useProgramas(empresaId: string): Map<string, ProgramaCliente[]> {
  const [m, setM] = useState<Map<string, ProgramaCliente[]>>(new Map());
  useEffect(() => {
    let vivo = true;
    void supabase().rpc("mkt_cliente_programas", { p_empresa: empresaId }).then(({ data }) => {
      const x = new Map<string, ProgramaCliente[]>();
      for (const p of (data ?? []) as ProgramaCliente[]) x.set(p.cliente_id, [...(x.get(p.cliente_id) ?? []), p]);
      if (vivo) setM(x);
    });
    return () => { vivo = false; };
  }, [empresaId]);
  return m;
}
/** «6 meses + 2 semanas». */
export const duracion = (p: ProgramaCliente) => [p.meses ? (Number(p.meses) === 1 ? "1 mes" : `${Number(p.meses)} meses`) : "", p.tiempo_extra].filter(Boolean).join(" ");
/** Fin previsto, sin contar el tiempo extra (es texto libre). */
export const fin = (p: ProgramaCliente) => (p.inicio && p.meses ? sumaMeses(p.inicio, Number(p.meses)) : null);
