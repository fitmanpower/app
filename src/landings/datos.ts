// Lectura y guardado de las landings desde el panel (Supabase, protegido por RLS).
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { normalizar, type Landing, type TestAB } from "./modelo";
import { refrescarLanding } from "./acciones";
import { crearFormulario, guardarFormulario, leerFormulario, publicar } from "@/formularios/datos";
import { REGISTRO } from "@/formularios/plantillas-categorias";

export type Pagina = {
  id: string; empresa_id: string; nombre: string; grupo: string; slug: string; activo: boolean;
  borrador: Landing; publicado: Landing | null; publicado_at: string | null;
  visitas: number; clics: number; conversiones?: number; ab: TestAB | null; created_at: string; updated_at: string;
};
const sb = () => supabase();
const fila = (p: Pagina): Pagina => ({
  ...p, borrador: normalizar(p.borrador), publicado: p.publicado ? normalizar(p.publicado) : null,
  ab: p.ab ? { ...p.ab, pesos: p.ab.pesos ?? {}, variantes: (p.ab.variantes ?? []).map((v) => ({ ...v, borrador: normalizar(v.borrador), publicado: v.publicado ? normalizar(v.publicado) : null })) } : null,
});
/** La página pública se guarda en caché: tras cambiar algo que se ve fuera, se borra esa copia (tarda menos de 1 minuto en verse). */
const refrescar = (...slugs: (string | null | undefined)[]) => refrescarLanding(slugs.filter((s): s is string => !!s)).catch(() => {});
async function slugActual(id: string) {
  const { data } = await sb().from("mkt_lan_paginas").select("slug").eq("id", id).maybeSingle();
  return (data as { slug: string } | null)?.slug ?? null;
}

export const slugDe = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "pagina";
export const slugValido = (s: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length >= 2 && s.length <= 80;
export const enlaceLanding = (slug: string) => `${typeof window !== "undefined" ? window.location.origin : "https://team.fitmanpower.com"}/p/${slug}`;

async function slugLibre(base: string, excepto?: string) {
  const s0 = slugValido(base) ? base : slugDe(base);
  for (let i = 0; i < 50; i++) {
    const s = i ? `${s0}-${i + 1}` : s0;
    let q = sb().from("mkt_lan_paginas").select("id").eq("slug", s);
    if (excepto) q = q.neq("id", excepto);
    const { data } = await q.limit(1);
    if (!data?.length) return s;
  }
  return `${s0}-${Date.now().toString(36)}`;
}

export async function leerPaginas(eid: string): Promise<Pagina[]> {
  const { data, error } = await sb().from("mkt_lan_paginas").select("*").eq("empresa_id", eid).order("grupo").order("created_at");
  fallo(error);
  return ((data ?? []) as Pagina[]).map(fila);
}
export async function leerPagina(id: string): Promise<Pagina | null> {
  const { data, error } = await sb().from("mkt_lan_paginas").select("*").eq("id", id).maybeSingle();
  fallo(error);
  return data ? fila(data as Pagina) : null;
}
export async function leerPaginaPorSlug(slug: string): Promise<Pagina | null> {
  const { data } = await sb().from("mkt_lan_paginas").select("*").eq("slug", slug).maybeSingle();
  return data ? fila(data as Pagina) : null;
}
export async function crearPagina(eid: string, p: { nombre: string; grupo: string; contenido: Landing; slug?: string }): Promise<string> {
  const slug = await slugLibre(p.slug || p.nombre);
  const { data, error } = await sb().from("mkt_lan_paginas").insert({ empresa_id: eid, nombre: p.nombre, grupo: p.grupo, slug, borrador: p.contenido }).select("id").single();
  fallo(error);
  return (data as { id: string }).id;
}
export async function guardarPagina(id: string, cambios: Partial<Pick<Pagina, "nombre" | "grupo" | "slug" | "activo" | "borrador">>) {
  if (cambios.slug !== undefined) {
    if (!slugValido(cambios.slug)) throw new Error("La dirección solo puede llevar letras minúsculas, números y guiones.");
    const libre = await slugLibre(cambios.slug, id);
    if (libre !== cambios.slug) throw new Error(`La dirección «${cambios.slug}» ya la usa otra página o formulario. Prueba con «${libre}».`);
  }
  const fuera = cambios.slug !== undefined || cambios.activo !== undefined;
  const antes = fuera ? await slugActual(id) : null;
  const { error } = await sb().from("mkt_lan_paginas").update(cambios).eq("id", id);
  fallo(error);
  if (fuera) await refrescar(antes, cambios.slug);
}
/** Publica la versión A y, si hay test A/B, todas sus versiones a la vez. */
export async function publicarPagina(id: string, contenido: Landing, ab?: TestAB | null) {
  const cambios: Record<string, unknown> = { publicado: contenido, publicado_at: new Date().toISOString(), activo: true };
  if (ab) cambios.ab = { ...ab, variantes: ab.variantes.map((v) => ({ ...v, publicado: v.borrador })) };
  const { error } = await sb().from("mkt_lan_paginas").update(cambios).eq("id", id);
  fallo(error);
  await refrescar(await slugActual(id));
}
/** Guarda el test A/B (versiones en borrador, reparto, activo). Si cambia lo que ve el público, se refresca la página. */
export async function guardarAB(id: string, ab: TestAB | null, refrescarFuera = false) {
  const { error } = await sb().from("mkt_lan_paginas").update({ ab }).eq("id", id);
  fallo(error);
  if (refrescarFuera) await refrescar(await slugActual(id));
}
/** Termina el test quedándose con una versión: pasa a ser la página (borrador y publicada) y se quitan las demás. */
export async function quedarseCon(id: string, contenido: Landing) {
  const { error } = await sb().from("mkt_lan_paginas").update({ borrador: contenido, publicado: contenido, publicado_at: new Date().toISOString(), ab: null }).eq("id", id);
  fallo(error);
  await refrescar(await slugActual(id));
}
export type DiaAB = { variante: string; dia: string; visitas: number; clics: number; conversiones: number };
/** Resultados del test por versión y día. */
export async function leerResultadosAB(pid: string, desde?: string): Promise<DiaAB[]> {
  let q = sb().from("mkt_lan_ab_dias").select("variante,dia,visitas,clics,conversiones").eq("pagina_id", pid);
  if (desde) q = q.gte("dia", desde.slice(0, 10));
  const { data, error } = await q;
  fallo(error);
  return (data ?? []) as DiaAB[];
}
export async function duplicarPagina(p: Pagina): Promise<string> {
  return crearPagina(p.empresa_id, { nombre: `${p.nombre} (copia)`, grupo: p.grupo, contenido: p.borrador, slug: `${p.slug}-copia` });
}
export async function borrarPagina(id: string) {
  const antes = await slugActual(id);
  const { error } = await sb().from("mkt_lan_paginas").delete().eq("id", id);
  fallo(error);
  await refrescar(antes);
}
export type Dia = { pagina_id: string; dia: string; visitas: number; clics: number; conversiones?: number };
export async function leerDias(desde: string): Promise<Dia[]> {
  const { data } = await sb().from("mkt_lan_dias").select("*").gte("dia", desde);
  return (data ?? []) as Dia[];
}

/** Sube una imagen al almacenamiento público y devuelve su dirección. */
export async function subirImagen(eid: string, archivo: File): Promise<string> {
  if (!archivo.type.startsWith("image/")) throw new Error("Solo se pueden subir imágenes.");
  if (archivo.size > 10 * 1024 * 1024) throw new Error("La imagen pesa más de 10 MB. Redúcela un poco.");
  const ext = (archivo.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const ruta = `landings/${eid}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await sb().storage.from("mkt-portadas").upload(ruta, archivo, { contentType: archivo.type, cacheControl: "31536000" });
  fallo(error);
  return sb().storage.from("mkt-portadas").getPublicUrl(ruta).data.publicUrl;
}

/** Formularios y calendarios de la empresa para elegirlos en los bloques. */
export type Destinos = { formularios: { id: string; slug: string; nombre: string; activo: boolean }[]; calendarios: { slug: string; nombre: string }[] };
export async function leerDestinos(eid: string): Promise<Destinos> {
  const [f, c] = await Promise.all([
    sb().from("mkt_frm_formularios").select("id,slug,nombre,activo").eq("empresa_id", eid).order("nombre"),
    sb().from("mkt_agendas").select("slug,nombre").eq("empresa_id", eid).order("nombre"),
  ]);
  return { formularios: (f.data ?? []) as Destinos["formularios"], calendarios: ((c.data ?? []) as { slug: string | null; nombre: string }[]).filter((x) => x.slug) as { slug: string; nombre: string }[] };
}

export type Evento = { tipo: "clic" | "scroll" | "video"; bloque: string | null; x: number | null; y: number | null; valor: number | null; extra: number | null; movil: boolean; visita: string; created_at: string; variante?: string | null };
/** Clics, scroll y vídeo de una landing desde una fecha (para el mapa de calor y la retención). */
export async function leerEventos(pid: string, desde: string): Promise<Evento[]> {
  const out: Evento[] = [];
  for (let i = 0; i < 10; i++) {
    const { data, error } = await sb().from("mkt_lan_eventos").select("tipo,bloque,x,y,valor,extra,movil,visita,created_at,variante")
      .eq("pagina_id", pid).gte("created_at", desde).order("id").range(i * 1000, i * 1000 + 999);
    fallo(error);
    out.push(...((data ?? []) as Evento[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

/** Crea desde el editor de la landing un formulario de registro (nombre, email, WhatsApp), ya publicado para que la página funcione.
 *  Luego se cambia como cualquier otro en Herramientas › Formularios. */
export async function crearFormularioLanding(eid: string, nombre: string): Promise<Destinos["formularios"][number]> {
  const contenido = structuredClone(REGISTRO);
  const id = await crearFormulario(eid, { nombre, tipo: "lead_magnet", contenido });
  await publicar(id, contenido);
  await guardarFormulario(id, { activo: true });
  const f = await leerFormulario(id);
  return { id, slug: f?.slug ?? "", nombre, activo: true };
}
