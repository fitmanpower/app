import type { SupabaseClient, RealtimeChannel } from "@supabase/supabase-js";

/*
 * Adaptador entre el script del calendario (que habla con "colecciones" de documentos)
 * y las tablas de Supabase mkt_piezas y mkt_lead_magnets.
 */

type Doc = Record<string, unknown>;
type Snap = { docs: { id: string; data: () => Doc }[]; metadata: { fromCache: boolean } };

const TABLAS = { piezas: "mkt_piezas", leadmagnets: "mkt_lead_magnets" } as const;

// nombre en el script → columna en la base de datos
const CAMPOS_PIEZA: Record<string, string> = {
  fecha: "fecha", titulo: "titulo", tema: "tema", formato: "formato", quien: "quien", cta: "cta", lugar: "lugar", estilo: "estilo",
  guion: "guion", estado: "estado", linkMateriales: "link_materiales", linkTestimonio: "link_testimonio",
  linkVideo: "link_video", notion: "notion", portada: "portada", video: "video", visitas: "visitas",
  visualizaciones: "visualizaciones", inicios: "inicios", retenidas: "retenidas",
  respuestasCTA: "respuestas_cta", seguidores: "seguidores", conversaciones: "conversaciones",
  llamadas: "llamadas", ventas: "ventas", fuente: "fuente", actualizado: "actualizado",
};
const CAMPOS_LM: Record<string, string> = { cta: "cta", estado: "estado", nombre: "nombre", link: "link", actualizado: "actualizado" };

const NUMERICOS = new Set(["visitas", "visualizaciones", "inicios", "retenidas", "respuestas_cta", "seguidores", "conversaciones", "llamadas", "ventas"]);

function aFila(doc: Doc, campos: Record<string, string>) {
  const fila: Record<string, unknown> = {};
  for (const [k, col] of Object.entries(campos)) {
    if (!(k in doc)) { if (campos === CAMPOS_PIEZA && k !== "actualizado") fila[col] = col === "quien" ? [] : null; continue; }
    let v = doc[k];
    if (v === "" && (col === "fecha" || NUMERICOS.has(col))) v = null;
    fila[col] = v ?? (col === "quien" ? [] : null);
  }
  if (campos === CAMPOS_PIEZA && !fila.estado) fila.estado = "Idea";
  return fila;
}

function aDoc(fila: Record<string, unknown>, campos: Record<string, string>) {
  const doc: Doc = {};
  for (const [k, col] of Object.entries(campos)) {
    const v = fila[col];
    if (v === null || v === undefined) continue;
    doc[k] = NUMERICOS.has(col) ? Number(v) : v;
  }
  return doc;
}

export type Estado = { n: string; todo?: string; ayuda?: string };

export function crearAdaptador(sb: SupabaseClient, empresaId: string, canEdit: boolean, estados: Estado[] = [], esAdmin = false, plan: unknown = [], listas: unknown = {}) {
  const canales: RealtimeChannel[] = [];

  function collection(nombre: keyof typeof TABLAS) {
    const tabla = TABLAS[nombre];
    const campos = nombre === "piezas" ? CAMPOS_PIEZA : CAMPOS_LM;

    async function leerTodo(): Promise<Snap> {
      const filas: Record<string, unknown>[] = [];
      for (let desde = 0; ; desde += 1000) {
        const { data, error } = await sb.from(tabla).select("*").eq("empresa_id", empresaId).range(desde, desde + 999);
        if (error) throw error;
        filas.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return {
        docs: filas.map((f) => ({ id: String(f.id), data: () => aDoc(f, campos) })),
        metadata: { fromCache: false },
      };
    }

    return {
      doc(id: string) {
        return {
          async set(d: Doc) {
            const { error } = await sb.from(tabla).upsert({ empresa_id: empresaId, id, ...aFila(d, campos) });
            if (error) throw Object.assign(new Error(error.message), { code: error.code });
          },
          async delete() {
            const { error } = await sb.from(tabla).delete().eq("empresa_id", empresaId).eq("id", id);
            if (error) throw Object.assign(new Error(error.message), { code: error.code });
          },
        };
      },
      onSnapshot(cb: (s: Snap) => void, onErr?: (e: unknown) => void) {
        let pendiente: ReturnType<typeof setTimeout> | null = null;
        const refrescar = () => leerTodo().then(cb, (e) => onErr?.(e));
        refrescar();
        const canal = sb
          .channel(`${tabla}-${empresaId}`)
          .on("postgres_changes", { event: "*", schema: "public", table: tabla, filter: `empresa_id=eq.${empresaId}` }, () => {
            if (pendiente) clearTimeout(pendiente);
            pendiente = setTimeout(refrescar, 300);
          })
          .subscribe();
        canales.push(canal);
        return () => sb.removeChannel(canal);
      },
    };
  }

  // Guarda la lista de estados del proceso. renombres: { "nombre viejo": "nombre nuevo" } para mover las piezas.
  async function guardarEstados(nuevos: Estado[], renombres: Record<string, string>) {
    const { error } = await sb.rpc("mkt_guardar_estados", { eid: empresaId, nuevos, renombres });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
  }

  // Guarda la plantilla semanal (huecos por día: formato, idea y CTA).
  async function guardarPlan(nuevo: unknown) {
    const { error } = await sb.rpc("mkt_guardar_plan", { eid: empresaId, plan: nuevo });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
  }

  // Guarda las listas editables (ideas, estilos, CTA). renombres: { ideas: {viejo: nuevo}, ... } para mover las piezas.
  async function guardarListas(nuevas: unknown, renombres: unknown) {
    const { error } = await sb.rpc("mkt_guardar_listas", { eid: empresaId, nuevas, renombres });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
  }

  // Perfil de Instagram (cuenta principal) y sus publicaciones, para la vista Perfil.
  async function perfil() {
    const { data: cuentas, error } = await sb.from("mkt_ig_cuentas")
      .select("ig_user_id,username,nombre,bio,web,foto_url,seguidores,siguiendo,publicaciones,ultima_sync")
      .eq("empresa_id", empresaId).eq("activa", true).order("seguidores", { ascending: false }).limit(1);
    if (error) throw new Error(error.message);
    const cuenta = cuentas?.[0];
    if (!cuenta) return { cuenta: null, media: [] };
    const { data: media, error: e2 } = await sb.from("mkt_ig_media")
      .select("ig_media_id,tipo,media_type,permalink,caption,portada,thumbnail_url,publicado,visualizaciones,alcance,me_gusta,comentarios,guardados,compartidos,seguidores,pieza_id")
      .eq("ig_user_id", cuenta.ig_user_id).neq("tipo", "STORY").order("publicado", { ascending: false }).limit(90);
    if (e2) throw new Error(e2.message);
    // Embudo del perfil: leads que no son bienvenidas (últimos 200 días) y visitas diarias al perfil.
    const desde = new Date(Date.now() - 200 * 864e5).toISOString();
    const leads: unknown[] = [];
    for (let i = 0; i < 20; i++) {
      const { data, error: e3 } = await sb.from("mkt_leads")
        .select("fuente,sistema,subtipo,story_id,primer_at,respuesta_at,propuesta_at,enlace_at,agenda_at,agenda_aviso_at,venta_at,importe")
        .eq("empresa_id", empresaId).is("excluido", null).neq("fuente", "bienvenida").gte("primer_at", desde)
        .order("primer_at").range(i * 1000, i * 1000 + 999);
      if (e3) throw new Error(e3.message);
      leads.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    const { data: dias } = await sb.from("mkt_ig_cuenta_dia").select("fecha,visitas_perfil,seguidores_nuevos,dejan_seguir")
      .eq("ig_user_id", cuenta.ig_user_id).gte("fecha", desde.slice(0, 10)).order("fecha");
    const { data: stories } = await sb.from("mkt_ig_media").select("ig_media_id,publicado,permalink")
      .eq("ig_user_id", cuenta.ig_user_id).eq("tipo", "STORY").order("publicado", { ascending: false }).limit(300);
    const { data: emp } = await sb.from("mkt_empresas").select("perfil_cfg").eq("id", empresaId).maybeSingle();
    const cfg = (emp?.perfil_cfg ?? {}) as { anclados?: string[] };
    const pins = (cfg.anclados ?? []).filter((x) => /^\d+$/.test(x));
    const { data: mediaDia } = pins.length ? await sb.from("mkt_ig_media_dia").select("ig_media_id,fecha,visualizaciones,comentarios,seguidores")
      .in("ig_media_id", pins).gte("fecha", desde.slice(0, 10)).order("fecha") : { data: [] };
    // Medios anclados que no estén entre los 90 últimos.
    const faltan = pins.filter((id) => !(media ?? []).some((m: { ig_media_id: string }) => m.ig_media_id === id));
    const { data: extra } = faltan.length ? await sb.from("mkt_ig_media")
      .select("ig_media_id,tipo,media_type,permalink,caption,portada,thumbnail_url,publicado,visualizaciones,alcance,me_gusta,comentarios,guardados,compartidos,seguidores,pieza_id")
      .in("ig_media_id", faltan) : { data: [] };
    const { data: enlaces } = await sb.from("mkt_enlaces").select("slug,nombre,destino").eq("empresa_id", empresaId);
    const clics: unknown[] = [];
    for (let i = 0; i < 20; i++) {
      const { data } = await sb.from("mkt_clics").select("slug,at").eq("empresa_id", empresaId).gte("at", desde).order("at").range(i * 1000, i * 1000 + 999);
      clics.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    return { cuenta, media: [...(media ?? []), ...(extra ?? [])], leads, dias: dias ?? [], stories: stories ?? [], cfg, mediaDia: mediaDia ?? [], enlaces: enlaces ?? [], clics };
  }

  // Crea o cambia un enlace con contador de clics (team.fitmanpower.com/l/<slug>).
  async function guardarEnlace(slug: string, nombre: string, destino: string) {
    const { error } = await sb.from("mkt_enlaces").upsert({ slug, nombre, destino, empresa_id: empresaId });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
  }

  async function guardarPerfilCfg(cfg: unknown) {
    const { error } = await sb.rpc("mkt_guardar_perfil_cfg", { eid: empresaId, cfg });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
  }

  return { canEdit, esAdmin, estados, plan, listas, guardarEstados, guardarPlan, guardarListas, perfil, guardarPerfilCfg, guardarEnlace, collection, cerrar: () => canales.forEach((c) => sb.removeChannel(c)) };
}
