// Puente de datos del módulo Clientes (paquete «Fitmanpower», en public/fitmanpower):
// el módulo corre en un iframe y guarda sus colecciones en Supabase (mkt_fp_docs) a través de window.fpDatos.
import { supabase } from "@/lib/supabase";

type Docs = Record<string, Record<string, Record<string, unknown>>>;
export type PuenteFP = {
  cargar: (cols: string[]) => Promise<Docs>;
  put: (col: string, doc: { id: string } & Record<string, unknown>) => Promise<void>;
  del: (col: string, id: string) => Promise<void>;
  sembrar: (datos: Docs) => Promise<void>;
};

export function crearPuente(empresaId: string, puedeEditar: boolean): PuenteFP {
  const sb = supabase();
  return {
    async cargar(cols) {
      const out: Docs = Object.fromEntries(cols.map((c) => [c, {}]));
      for (let desde = 0; ; desde += 1000) {
        const { data, error } = await sb.from("mkt_fp_docs").select("col,id,doc").eq("empresa_id", empresaId).range(desde, desde + 999);
        if (error) throw error;
        for (const r of data ?? []) (out[r.col] ??= {})[r.id] = { ...(r.doc as object), id: r.id };
        if (!data || data.length < 1000) break;
      }
      return out;
    },
    async put(col, doc) {
      if (!puedeEditar) throw new Error("solo-lectura");
      const { error } = await sb.from("mkt_fp_docs").upsert({ empresa_id: empresaId, col, id: doc.id, doc, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    async del(col, id) {
      if (!puedeEditar) throw new Error("solo-lectura");
      const { error } = await sb.from("mkt_fp_docs").delete().eq("empresa_id", empresaId).eq("col", col).eq("id", id);
      if (error) throw error;
    },
    // Primera vez (empresa sin ningún documento): carga los datos de ejemplo del paquete de una sola vez.
    async sembrar(datos) {
      if (!puedeEditar) throw new Error("solo-lectura");
      const filas = Object.entries(datos).flatMap(([col, docs]) =>
        Object.entries(docs).map(([id, doc]) => ({ empresa_id: empresaId, col, id, doc: { ...doc, id } })),
      );
      for (let i = 0; i < filas.length; i += 200) {
        const { error } = await sb.from("mkt_fp_docs").upsert(filas.slice(i, i + 200));
        if (error) throw error;
      }
    },
  };
}
