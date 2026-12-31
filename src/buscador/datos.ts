// Lo que el buscador lee de la base de datos: personas del CRM (al escribir) y nombres de clientas, programas, formularios… (una vez).
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { puedeVer } from "@/configuracion/permisos";
import { etapaDe } from "@/crm/tipos";
import { etapasVisibles, expresion, palabras, telefono, type Hallazgo } from "./logica";

/** Personas del CRM por nombre, @instagram, email o teléfono; las últimas con actividad, primero. */
export async function buscarPersonasCrm(eid: string, apartados: string[], q: string): Promise<Hallazgo[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- encadenar muchos filtros desborda los tipos de supabase-js
  let c: any = supabase().from("mkt_personas").select("id,nombre,instagram,email,telefono,etapa").eq("empresa_id", eid);
  const etapas = etapasVisibles(apartados), tel = telefono(q);
  if (etapas) c = c.in("etapa", etapas);
  if (tel) c = c.or(`tel9.ilike.%${tel}%,instagram.ilike.%${tel}%,email.ilike.%${tel}%`);
  else for (const p of palabras(q.replace(/(^|\s)@/g, "$1")).slice(0, 5)) {
    const e = expresion(p);
    c = c.or(`nombre.imatch."${e}",instagram.imatch."${e}",email.imatch."${e}"`);
  }
  const { data, error } = await c.order("ultimo_at", { ascending: false, nullsFirst: false }).limit(8);
  fallo(error);
  type Fila = { id: string; nombre: string | null; instagram: string | null; email: string | null; telefono: string | null; etapa: string };
  return ((data ?? []) as Fila[]).map((x) => {
    const ig = x.instagram ? "@" + x.instagram.replace(/^@/, "") : null, t = x.nombre || ig || x.email || x.telefono || "Sin nombre";
    return { id: "p" + x.id, icono: "👤", t, d: [t === ig ? null : ig ?? x.email ?? x.telefono, etapaDe(x.etapa).t].filter(Boolean).join(" · "), href: `/crm/persona/${x.id}` };
  });
}

export type Ficha = Hallazgo & { grupo: "clientas" | "contenido"; /** Email y teléfono: se busca por ellos, no se enseñan. */ mas?: string };
type Fuente = { tabla: string; cols: string; de: string; grupo: Ficha["grupo"]; icono: string; d: string; href: (id: string) => string; quitar?: string };
const FUENTES: Fuente[] = [
  { tabla: "mkt_cl_clientes", cols: "id,nombre,email,telefono,estado", de: "/clientes", grupo: "clientas", icono: "🏋️", d: "Planificador", href: (id) => `/clientes/ficha/${id}/planificacion` },
  { tabla: "mkt_cl_programas", cols: "id,nombre", de: "/clientes", grupo: "contenido", icono: "🗓️", d: "Programa", href: (id) => `/clientes/libreria/programas/${id}` },
  { tabla: "mkt_cl_workouts", cols: "id,nombre", de: "/clientes", grupo: "contenido", icono: "💪", d: "Workout", href: (id) => `/clientes/libreria/workouts/${id}` },
  { tabla: "mkt_embudos", cols: "id,nombre", de: "/marketing/embudos", grupo: "contenido", icono: "🔻", d: "Embudo", href: (id) => `/marketing/embudos/${id}`, quitar: "archivado" },
  { tabla: "mkt_productos", cols: "id,nombre", de: "/productos", grupo: "contenido", icono: "🏷️", d: "Producto", href: (id) => `/productos/${id}` },
  { tabla: "mkt_frm_formularios", cols: "id,nombre", de: "/formularios", grupo: "contenido", icono: "📝", d: "Formulario", href: (id) => `/formularios/${id}` },
  { tabla: "mkt_lan_paginas", cols: "id,nombre", de: "/landings", grupo: "contenido", icono: "🧱", d: "Landing", href: (id) => `/landings/${id}` },
  { tabla: "mkt_salas", cols: "id,nombre", de: "/salas", grupo: "contenido", icono: "🎓", d: "Clase", href: (id) => `/salas/${id}` },
  { tabla: "mkt_sistemas", cols: "id,nombre:titulo", de: "/sistemas", grupo: "contenido", icono: "🧭", d: "Sistemas", href: (id) => `/sistemas/${id}`, quitar: "archivado" },
];
const TANDA = 1000; // lo máximo que devuelve Supabase de una vez

async function leerFuente(eid: string, f: Fuente): Promise<Ficha[]> {
  const xs: Ficha[] = [];
  for (let i = 0; ; i += TANDA) {
    let c = supabase().from(f.tabla).select(f.cols).eq("empresa_id", eid);
    if (f.quitar) c = c.eq(f.quitar, false);
    const { data, error } = await c.order("id").range(i, i + TANDA - 1);
    fallo(error);
    const filas = (data ?? []) as unknown as { id: string; nombre: string | null; email?: string | null; telefono?: string | null; estado?: string }[];
    for (const x of filas) xs.push({ id: f.tabla + x.id, grupo: f.grupo, icono: f.icono, t: x.nombre || "Sin nombre", href: f.href(x.id),
      d: x.estado && x.estado !== "activo" ? `${f.d} · ${x.estado}` : f.d, mas: `${x.email ?? ""} ${(x.telefono ?? "").replace(/\D/g, "")}` });
    if (filas.length < TANDA) return xs;
  }
}

/** Nombres de todo lo que puede abrir esta persona. Si una parte falla, se busca en las demás y se avisa con `falta`. */
export async function leerFichas(eid: string, apartados: string[]): Promise<{ fichas: Ficha[]; falta: boolean }> {
  const rs = await Promise.allSettled(FUENTES.filter((f) => puedeVer(apartados, f.de)).map((f) => leerFuente(eid, f)));
  return { fichas: rs.flatMap((r) => (r.status === "fulfilled" ? r.value : [])), falta: rs.some((r) => r.status === "rejected") };
}
