// Datos de la vista Perfil: cuenta de Instagram, publicaciones, leads del perfil, visitas, clics y fotos diarias.
import { supabase } from "@/lib/supabase";
import type { Clic, Comentario, CuentaDia, CuentaIG, DatosPerfil, Enlace, Lead, MediaDia, MediaIG, PerfilCfg, Story } from "../tipos";
import { fallo } from "./sesion";
import { leerOrigenes } from "./origenes";
import { listaIn, origenesFuera } from "../logica/origenes";

const CAMPOS_MEDIA = "ig_media_id,tipo,media_type,permalink,caption,portada,thumbnail_url,publicado,visualizaciones,alcance,me_gusta,comentarios,guardados,compartidos,seguidores,pieza_id";
const DIAS_ATRAS = 4000; // todo el histórico

// Lee todas las filas de una consulta en tandas de 1000.
async function todo<T>(q: (desde: number, hasta: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let i = 0; i < 50; i++) {
    const { data, error } = await q(i * 1000, i * 1000 + 999);
    fallo(error);
    out.push(...((data ?? []) as T[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

export async function cargarPerfil(empresaId: string): Promise<DatosPerfil> {
  const sb = supabase();
  const vacio: DatosPerfil = { cuenta: null, media: [], leads: [], dias: [], stories: [], cfg: {}, mediaDia: [], enlaces: [], clics: [], comentarios: [] };
  const { data: cuentas, error } = await sb.from("mkt_ig_cuentas")
    .select("ig_user_id,username,nombre,bio,web,foto_url,seguidores,siguiendo,publicaciones,ultima_sync")
    .eq("empresa_id", empresaId).eq("activa", true).order("seguidores", { ascending: false }).limit(1);
  fallo(error);
  const cuenta = (cuentas?.[0] ?? null) as CuentaIG | null;
  if (!cuenta) return vacio;
  const desde = new Date(Date.now() - DIAS_ATRAS * 864e5).toISOString(), desdeDia = desde.slice(0, 10);

  // Orígenes que no cuentan como captación (de serie, Bienvenida) no se leen.
  const fuera = origenesFuera(await leerOrigenes(empresaId).catch(() => ({})));
  if (!fuera.length) fuera.push("_ninguno");
  const [media, leads, dias, stories, emp, enlaces, clics] = await Promise.all([
    sb.from("mkt_ig_media").select(CAMPOS_MEDIA).eq("ig_user_id", cuenta.ig_user_id).neq("tipo", "STORY").order("publicado", { ascending: false }).limit(120),
    todo<Lead>((a, b) => sb.from("mkt_leads")
      .select("usuario,usuario_id,fuente,sistema,subtipo,story_id,primer_at,respuesta_at,propuesta_at,enlace_at,agenda_at,agenda_aviso_at,venta_at,importe")
      .eq("empresa_id", empresaId).is("excluido", null).not("fuente", "in", listaIn(fuera)).gte("primer_at", desde).order("primer_at").range(a, b)),
    sb.from("mkt_ig_cuenta_dia").select("fecha,visitas_perfil,seguidores_nuevos,dejan_seguir").eq("ig_user_id", cuenta.ig_user_id).gte("fecha", desdeDia).order("fecha"),
    sb.from("mkt_ig_media").select("ig_media_id,publicado,permalink,portada").eq("ig_user_id", cuenta.ig_user_id).eq("tipo", "STORY").order("publicado", { ascending: false }).limit(500),
    sb.from("mkt_empresas").select("perfil_cfg").eq("id", empresaId).maybeSingle(),
    sb.from("mkt_enlaces").select("slug,nombre,destino").eq("empresa_id", empresaId),
    todo<Clic>((a, b) => sb.from("mkt_clics").select("slug,at").eq("empresa_id", empresaId).gte("at", desde).order("at").range(a, b)),
  ]);
  fallo(media.error);
  const cfg = (emp.data?.perfil_cfg ?? {}) as PerfilCfg;
  const pins = (cfg.anclados ?? []).filter((x) => /^\d+$/.test(x));
  const lista = (media.data ?? []) as MediaIG[];
  const faltan = pins.filter((id) => !lista.some((m) => m.ig_media_id === id));
  const [extra, mediaDia, comentarios] = await Promise.all([
    faltan.length ? sb.from("mkt_ig_media").select(CAMPOS_MEDIA).in("ig_media_id", faltan) : Promise.resolve({ data: [] }),
    pins.length ? todo<MediaDia>((a, b) => sb.from("mkt_ig_media_dia").select("ig_media_id,fecha,visualizaciones,comentarios,seguidores")
      .in("ig_media_id", pins).gte("fecha", desdeDia).order("fecha").range(a, b)) : Promise.resolve([] as MediaDia[]),
    pins.length ? todo<Comentario>((a, b) => sb.from("mkt_ig_comentarios").select("ig_media_id,usuario_id,usuario,at")
      .in("ig_media_id", pins).gte("at", desde).order("at").range(a, b)) : Promise.resolve([] as Comentario[]),
  ]);
  return {
    cuenta, media: [...lista, ...((extra.data ?? []) as MediaIG[])], leads, dias: (dias.data ?? []) as CuentaDia[],
    stories: (stories.data ?? []) as Story[], cfg, mediaDia, enlaces: (enlaces.data ?? []) as Enlace[], clics, comentarios,
  };
}

export async function guardarPerfilCfg(empresaId: string, cfg: PerfilCfg) {
  const { error } = await supabase().rpc("mkt_guardar_perfil_cfg", { eid: empresaId, cfg });
  fallo(error);
}

/** Crea o cambia un enlace con contador de clics (/l/<slug>). */
export async function guardarEnlace(empresaId: string, slug: string, nombre: string, destino: string) {
  const { error } = await supabase().from("mkt_enlaces").upsert({ slug, nombre, destino, empresa_id: empresaId });
  fallo(error);
}

/** Busca una publicación por su enlace de Instagram (…/reel/CODIGO/). Devuelve su id o null. */
export async function idPorEnlace(empresaId: string, enlace: string) {
  const sc = enlace.match(/instagram\.com\/(?:[^/]+\/)?(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/)?.[1];
  if (!sc) return null;
  const { data, error } = await supabase().from("mkt_ig_media").select("ig_media_id").eq("empresa_id", empresaId).eq("shortcode", sc).limit(1);
  fallo(error);
  return (data?.[0]?.ig_media_id as string | undefined) ?? null;
}
