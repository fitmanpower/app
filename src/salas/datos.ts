// Salas de clases: lectura y guardado. Lo público (quien entra a la clase) va por rpc con el id secreto de su visita; el panel, por tablas con RLS.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { subirImagen } from "@/landings/datos";
import { llamarAsistente, type RespuestaHablar } from "@/asistente/api";
import { nombreParticipanteIA, nuevaCue, type Ajustes, type Cue, type EnPantalla, type Mensaje, type Modo, type QaResuelto, type SesionPublica, type Visita } from "./modelo";

const sb = () => supabase();
const FN_SALAS_IA = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-salas-ia`;

// ── Público ───────────────────────────────────────────────────────────────────────────────────────────────────────
export type Votos = Record<string, Record<string, number>>;
export type Ver = { ahora: string; nombre: string; ajustes: Ajustes; sesion: SesionPublica | null };
export type Latido = { ahora: string; bloqueada: boolean; sesion: SesionPublica; mensajes: Mensaje[]; ocultos: number[]; votos: Votos; mis_votos: Record<string, number> };
async function rpc<T>(f: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().rpc(f, args);
  fallo(error);
  return data as T;
}
export const verSala = (slug: string, sesion?: string | null) => rpc<Ver | null>("mkt_sala_ver", { p_slug: slug, p_sesion: sesion || null });
export const entrar = (sesion: string, nombre: string, email: string) => rpc<string>("mkt_sala_entrar", { p_sesion: sesion, p_nombre: nombre, p_email: email || null });
export const identificar = (visita: string, nombre: string) => rpc<string>("mkt_sala_identificar", { p_visita: visita, p_nombre: nombre });
export const latido = (visita: string, desde: number, viendo: boolean) => rpc<Latido | null>("mkt_sala_latido", { p_visita: visita, p_desde: desde, p_viendo: viendo });
export const escribir = (visita: string, texto: string) => rpc<Mensaje>("mkt_sala_escribir", { p_visita: visita, p_texto: texto });
export const votar = (visita: string, encuesta: string, opcion: number) => rpc<Record<string, number> | null>("mkt_sala_votar", { p_visita: visita, p_encuesta: encuesta, p_opcion: opcion });
export const clicBoton = (visita: string, id: string) => rpc<void>("mkt_sala_clic", { p_visita: visita, p_id: id });

/** Canal privado de una fecha: mensajes y cambios de la clase al instante. onEstado dice si está conectado. */
export function escuchar(sesion: string, on: { msj: (m: Mensaje) => void; sesion: (s: Partial<SesionPublica>) => void; estado: (ok: boolean) => void }) {
  const c = sb().channel(`sala:${sesion}`, { config: { private: true } })
    .on("broadcast", { event: "msj" }, (x) => on.msj(x.payload as Mensaje))
    .on("broadcast", { event: "sesion" }, (x) => on.sesion(x.payload as Partial<SesionPublica>))
    .subscribe((e) => on.estado(e === "SUBSCRIBED"));
  return () => { void sb().removeChannel(c); };
}

// ── IA de salas (respuestas como Carlos y Q&A inteligente) ───────────────────────────────────────────────────────
async function llamarSalasIA<T>(cuerpo: Record<string, unknown>, conAuth = false): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (anon) headers.apikey = anon;
  if (conAuth) {
    const { data } = await sb().auth.getSession();
    if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  const res = await fetch(FN_SALAS_IA, { method: "POST", headers, body: JSON.stringify(cuerpo) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "No se pudo conectar con la IA");
  return data as T;
}

export function responderConIA(p: { sesionId: string; mensajeId: number; visitaId?: string; borrador?: boolean; conAuth?: boolean }) {
  return llamarSalasIA<{ ok: boolean; respondido?: boolean; texto?: string; motivo?: string }>(
    { accion: "responder", sesion_id: p.sesionId, mensaje_id: p.mensajeId, visita_id: p.visitaId, borrador: !!p.borrador },
    !!p.conAuth,
  );
}

export function resolverQaServidor(p: { sesionId: string; cueId: string; visitaId?: string; forzar?: boolean; conAuth?: boolean }) {
  return llamarSalasIA<{ ok: boolean; resultado?: QaResuelto; ya_resuelto?: boolean }>(
    { accion: "resolver_qa", sesion_id: p.sesionId, cue_id: p.cueId, visita_id: p.visitaId, forzar: !!p.forzar },
    !!p.conAuth,
  );
}

export function pulsoParticipantesIA(p: { sesionId: string; visitaId?: string; momentoId?: string; forzar?: boolean; conAuth?: boolean }) {
  return llamarSalasIA<{ ok: boolean; publicado?: boolean; motivo?: string }>(
    { accion: "pulso_participantes", sesion_id: p.sesionId, visita_id: p.visitaId, momento_id: p.momentoId, forzar: !!p.forzar },
    !!p.conAuth,
  );
}

export function responderComoClienta(p: { sesionId: string; mensajeId: number; visitaId?: string; conAuth?: boolean }) {
  return llamarSalasIA<{ ok: boolean; respondido?: boolean; motivo?: string }>(
    { accion: "responder_como_clienta", sesion_id: p.sesionId, mensaje_id: p.mensajeId, visita_id: p.visitaId },
    !!p.conAuth,
  );
}

// ── Panel ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Sala = { id: string; empresa_id: string; nombre: string; slug: string; modo: Modo; video: string | null; duracion_s: number | null; directo: string | null; guion: Cue[]; ajustes: Ajustes; created_at: string };
export type SesionFila = { id: string; sala_id: string; empresa_id: string; /** null = sesión previa: la clase aún no tiene fecha. */ empieza: string | null; directo: string | null; directo_desde: string | null; terminada_at: string | null; en_pantalla: EnPantalla | null; lanzados: Record<string, number>; qa_resueltos?: Record<string, QaResuelto>; ia_pausada?: boolean };
export type SesionFecha = SesionFila & { empieza: string };
const conFecha = (l: SesionFila[]) => l.filter((x): x is SesionFecha => !!x.empieza);
export type MensajePanel = { id: number; visita_id: string | null; nombre: string; texto: string; equipo: boolean; oculto: boolean; created_at: string };

export const enlaceClase = (slug: string, sesion?: string) => `${typeof window !== "undefined" ? window.location.origin : "https://team.fitmanpower.com"}/clase/${slug}${sesion ? `?s=${sesion}` : ""}`;
export const slugDe = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

export async function leerSalas(eid: string): Promise<{ salas: Sala[]; sesiones: SesionFecha[] }> {
  const [a, b] = await Promise.all([
    sb().from("mkt_salas").select("*").eq("empresa_id", eid).order("created_at"),
    sb().from("mkt_sala_sesiones").select("*").eq("empresa_id", eid).order("empieza", { ascending: false }).limit(500),
  ]);
  fallo(a.error); fallo(b.error);
  return { salas: (a.data ?? []) as Sala[], sesiones: conFecha((b.data ?? []) as SesionFila[]) };
}
/** previa = donde chatean las que entran mientras no hay ninguna fecha. */
export async function leerSala(id: string): Promise<{ sala: Sala; sesiones: SesionFecha[]; previa: SesionFila | null } | null> {
  const [a, b] = await Promise.all([
    sb().from("mkt_salas").select("*").eq("id", id).maybeSingle(),
    sb().from("mkt_sala_sesiones").select("*").eq("sala_id", id).order("empieza", { ascending: false }),
  ]);
  fallo(a.error); fallo(b.error);
  const l = (b.data ?? []) as SesionFila[];
  return a.data ? { sala: a.data as Sala, sesiones: conFecha(l), previa: l.find((x) => !x.empieza) ?? null } : null;
}
export async function crearSala(eid: string, nombre: string, modo: Modo): Promise<string> {
  const baseSlug = slugDe(nombre).padEnd(2, "1") || "clase";
  for (let i = 0; i < 20; i++) {
    const { data, error } = await sb().from("mkt_salas").insert({ empresa_id: eid, nombre, modo, slug: i ? `${baseSlug}-${i + 1}` : baseSlug, ajustes: { pedir_nombre: "chat" } }).select("id").single();
    if (error?.code === "23505") continue;
    fallo(error);
    return (data as { id: string }).id;
  }
  throw new Error("Prueba con otro nombre");
}
export async function guardarSala(id: string, c: Partial<Omit<Sala, "id" | "empresa_id" | "created_at">>) {
  const { error } = await sb().from("mkt_salas").update(c).eq("id", id);
  if (error?.code === "23505") throw new Error("Esa dirección ya la usa otra clase");
  if (error?.code === "23514") throw new Error("Revisa la dirección: solo letras minúsculas, números y guiones");
  fallo(error);
}
/** Copia la miniatura del vídeo de YouTube a nuestro almacenamiento y devuelve su dirección. */
export async function copiarMiniatura(eid: string, video: string): Promise<string> {
  const r = await fetch(`/miniatura-yt/${video}`);
  if (!r.ok) throw new Error("YouTube no da la miniatura de este vídeo. Puedes subir tú una imagen.");
  return subirImagen(eid, new File([await r.blob()], "espera.jpg", { type: "image/jpeg" }));
}
export async function borrarSala(id: string) { fallo((await sb().from("mkt_salas").delete().eq("id", id)).error); }
/** Añade al guion leyendo antes lo último guardado (mientras se dirige una clase puede haber otra persona editándolo). */
export async function anadirAlGuion(id: string, c: Cue[]): Promise<Cue[]> {
  const { data, error } = await sb().from("mkt_salas").select("guion").eq("id", id).single();
  fallo(error);
  const guion = [...((data as { guion: Cue[] }).guion ?? []), ...c];
  await guardarSala(id, { guion });
  return guion;
}

export async function crearSesion(s: Sala, empieza: string, directo: string) {
  // La primera fecha se le pone a la sesión previa: las que ya están dentro siguen en la misma sala y con su chat.
  const previa = await sb().from("mkt_sala_sesiones").update({ empieza, directo: directo || null }).eq("sala_id", s.id).is("empieza", null).select("id");
  fallo(previa.error);
  if (previa.data?.length) return;
  const { error } = await sb().from("mkt_sala_sesiones").insert({ sala_id: s.id, empresa_id: s.empresa_id, empieza, directo: directo || null });
  if (error?.code === "23505") throw new Error("Ya hay una fecha a esa hora");
  fallo(error);
}
export async function guardarSesion(id: string, c: Partial<Omit<SesionFila, "id" | "sala_id" | "empresa_id">>) {
  const { error } = await sb().from("mkt_sala_sesiones").update(c).eq("id", id);
  if (error?.code === "23505") throw new Error("Ya hay una fecha a esa hora");
  fallo(error);
}
export async function borrarSesion(id: string) { fallo((await sb().from("mkt_sala_sesiones").delete().eq("id", id)).error); }

export async function leerMensajes(sesion: string, limite = 200): Promise<MensajePanel[]> {
  const { data, error } = await sb().from("mkt_sala_mensajes").select("id,visita_id,nombre,texto,equipo,oculto,created_at").eq("sesion_id", sesion).order("id", { ascending: false }).limit(limite);
  fallo(error);
  return ((data ?? []) as MensajePanel[]).reverse();
}
export async function escribirEquipo(s: SesionFila, nombre: string, texto: string) {
  fallo((await sb().from("mkt_sala_mensajes").insert({ sesion_id: s.id, empresa_id: s.empresa_id, nombre, texto, equipo: true })).error);
}
export async function ocultarMensaje(id: number, oculto: boolean) { fallo((await sb().from("mkt_sala_mensajes").update({ oculto }).eq("id", id)).error); }
export async function bloquear(visita: string, bloqueada: boolean) { fallo((await sb().from("mkt_sala_visitas").update({ bloqueada }).eq("id", visita)).error); }
export type Dentro = { ahora: string; dentro: number; han_entrado: number; clics: number; votos: Votos };
export const leerDentro = (sesion: string) => rpc<Dentro>("mkt_sala_dentro", { p_sesion: sesion });

export async function leerVisitas(sesion: string): Promise<Visita[]> {
  const out: Visita[] = [];
  for (let i = 0; i < 10; i++) {
    const { data, error } = await sb().from("mkt_sala_visitas").select("id,nombre,email,s_entra,s_ult,visto_s,clic_at,bloqueada,created_at,ult_at").eq("sesion_id", sesion).order("created_at").order("id").range(i * 1000, i * 1000 + 999);
    fallo(error);
    out.push(...((data ?? []) as Visita[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

/** La IA propone un guion completo de chat natural, momentos Q&A y encuestas para la clase. */
export async function proponerConIA(s: Sala, pedido: string): Promise<Cue[]> {
  const dur = s.duracion_s ? Math.round(s.duracion_s / 60) : null;
  const r = await llamarAsistente<RespuestaHablar>("hablar", {
    empresa: s.empresa_id,
    historial: [{ rol: "user", partes: [{ t: "texto", texto: `Prepara el guion del chat para la clase «${s.ajustes.titulo || s.nombre}»${dur ? ` (dura ${dur} minutos)` : ""}. ` +
      "Devuelve mensajes naturales de asistentes en español de España (tipo «ia» con nombres realistas de mujer), " +
      "momentos «qa» cuando el ponente responde preguntas concretas (incluye el tema en palabras clave, la pregunta de respaldo y un nombre realista), " +
      "y encuestas si encajan. Frases breves, creíbles y cercanas. Usa la herramienta proponer_mensajes, sin buscar datos.\n\n" +
      `Guion o notas de la clase: ${pedido.slice(0, 6000)}` }] }],
    herramientas: [{
      nombre: "proponer_mensajes", descripcion: "Devuelve mensajes del chat, momentos Q&A y encuestas para la clase. Entre 4 y 15.",
      parametros: { type: "object", properties: { mensajes: { type: "array", items: { type: "object", properties: {
        minuto: { type: "number", description: "Minuto de la clase en que sale" },
        tipo: { type: "string", enum: ["ia", "qa", "encuesta"], description: "qa si es una pregunta que responde Carlos; encuesta si tiene opciones; ia si es comentario de chat" },
        nombre: { type: "string", description: "Nombre realista de mujer en España (p. ej. Carmen, Laura, Elena)" },
        tema: { type: "string", description: "Solo para qa: 3-5 palabras clave del tema para detectar si una asistente real preguntó algo parecido" },
        texto: { type: "string" },
        opciones: { type: "array", items: { type: "string" }, description: "Solo si es una encuesta: de 2 a 4 opciones" },
      }, required: ["minuto", "texto"] } } }, required: ["mensajes"] },
    }],
  });
  const l = r.pendientes?.find((p) => p.nombre === "proponer_mensajes")?.args.mensajes;
  if (!Array.isArray(l) || !l.length) throw new Error("La IA no ha propuesto nada. Cuéntale un poco más de la clase.");
  return (l as { minuto?: number; tipo?: string; nombre?: string; tema?: string; texto?: string; opciones?: string[] }[])
    .filter((x) => x?.texto)
    .slice(0, 15)
    .map((x) => {
      const op = Array.isArray(x.opciones) ? x.opciones.map(String).filter(Boolean).slice(0, 5) : [];
      const tipo = op.length > 1 ? "encuesta" : x.tipo === "qa" ? "qa" : "ia";
      const baseCue = nuevaCue(tipo, (Number(x.minuto) || 0) * 60);
      return {
        ...baseCue,
        texto: String(x.texto).slice(0, 400),
        ...(tipo === "ia" || tipo === "qa" ? { nombre: x.nombre?.trim() || nombreParticipanteIA(baseCue) } : {}),
        ...(tipo === "qa" && x.tema ? { tema: String(x.tema).slice(0, 120) } : {}),
        ...(op.length > 1 ? { opciones: op } : {}),
      };
    });
}
