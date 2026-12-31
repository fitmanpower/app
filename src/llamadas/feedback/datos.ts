// Feedback de llamadas punto a punto: tabla mkt_feedbacks (la protege la base de datos) y vídeos cortos en el almacén privado mkt-feedback.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { fnPan, yo } from "@/pantallas/datos";
import { enOrden, type Clip, type Punto } from "./logica";

export type { Clip, Punto };
export type Feedback = {
  id: string; empresa_id: string; grabacion_id: string; user_id: string; autor_nombre: string | null; para_equipo_id: string | null; para_nombre: string | null; con: string | null;
  estado: "borrador" | "enviado"; privado: boolean; resumen: string | null; puntos: Punto[]; hechos: string[];
  enviado_at: string | null; visto_at: string | null; created_at: string; updated_at: string;
};
const BUCKET = "mkt-feedback";
const bien = (f: Feedback): Feedback => ({ ...f, puntos: enOrden(f.puntos ?? []), hechos: f.hechos ?? [] });

export async function leerFeedbacks(eid: string): Promise<Feedback[]> {
  const { data, error } = await supabase().from("mkt_feedbacks").select("*").eq("empresa_id", eid).order("created_at", { ascending: false }).limit(500);
  fallo(error);
  return ((data ?? []) as Feedback[]).map(bien);
}
export async function feedbacksDe(grabacionId: string): Promise<Feedback[]> {
  const { data, error } = await supabase().from("mkt_feedbacks").select("*").eq("grabacion_id", grabacionId).order("created_at", { ascending: false });
  fallo(error);
  return ((data ?? []) as Feedback[]).map(bien);
}
export async function leerFeedback(id: string): Promise<Feedback | null> {
  const { data, error } = await supabase().from("mkt_feedbacks").select("*").eq("id", id).maybeSingle();
  fallo(error);
  return data ? bien(data as Feedback) : null;
}
export async function crearFeedback(eid: string, g: { id: string; con: string | null }, para: { id: string; nombre: string } | null): Promise<string> {
  const y = await yo(eid);
  const { data, error } = await supabase().from("mkt_feedbacks")
    .insert({ empresa_id: eid, grabacion_id: g.id, autor_nombre: y.nombre, para_equipo_id: para?.id ?? null, para_nombre: para?.nombre ?? null, con: g.con }).select("id").single();
  fallo(error);
  return (data as { id: string }).id;
}
export async function guardarFeedback(id: string, c: Partial<Pick<Feedback, "para_equipo_id" | "para_nombre" | "privado" | "resumen" | "puntos">>) {
  const { error } = await supabase().from("mkt_feedbacks").update(c).eq("id", id);
  fallo(error);
}
export async function borrarFeedback(f: Pick<Feedback, "id" | "empresa_id">) {
  const st = supabase().storage.from(BUCKET), base = `${f.empresa_id}/${f.id}`;
  const { data: l } = await st.list(base, { limit: 1000 });
  if (l?.length) await st.remove(l.map((x) => `${base}/${x.name}`));
  const { error } = await supabase().from("mkt_feedbacks").delete().eq("id", f.id);
  fallo(error);
}
/** Lo envía (y responde la revisión pedida, si la había) y avisa por email. Devuelve si salió el email. */
export async function enviarFeedback(f: Pick<Feedback, "id" | "empresa_id">): Promise<boolean> {
  const { error } = await supabase().rpc("mkt_fb_enviar", { p_id: f.id });
  fallo(error);
  return fnPan<{ email: boolean }>("fb_avisar", { empresa: f.empresa_id, id: f.id }).then((r) => !!r.email, () => false);
}
export async function marcarVisto(id: string) { await supabase().rpc("mkt_fb_visto", { p_id: id }); }
export async function marcarHecho(id: string, punto: string, si: boolean) {
  const { error } = await supabase().rpc("mkt_fb_hecho", { p_id: id, p_punto: punto, p_si: si });
  fallo(error);
}
export async function feedbacksSinVer(eid: string): Promise<number> {
  const { data } = await supabase().rpc("mkt_fb_sin_ver", { eid });
  return Number(data ?? 0);
}

export const proponer = (f: Pick<Feedback, "id" | "empresa_id">) => fnPan<{ resumen: string; puntos: Omit<Punto, "id">[] }>("fb_borrador", { empresa: f.empresa_id, id: f.id });
export const pasarALimpio = (f: Pick<Feedback, "id" | "empresa_id">, p: Punto, ruta: string) =>
  fnPan<{ tipo: Punto["tipo"] | null; titulo: string; texto: string; mejor: string }>("fb_clip", { empresa: f.empresa_id, id: f.id, ruta, s: p.s, e: p.e });

export async function subirClip(f: Pick<Feedback, "id" | "empresa_id">, punto: string, b: Blob, seg: number, audio: boolean): Promise<Clip> {
  const mime = (b.type || "video/mp4").split(";")[0], ruta = `${f.empresa_id}/${f.id}/${punto}-${Date.now()}.${mime.includes("mp4") ? "mp4" : "webm"}`;
  for (let i = 0; ; i++) {
    const { error } = await supabase().storage.from(BUCKET).upload(ruta, b, { contentType: mime });
    if (!error) return { ruta, mime, seg: Math.round(seg), audio };
    if (i === 2) throw new Error("No se pudo subir el vídeo: " + error.message);
    await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
  }
}
export async function quitarClip(c: Clip) { await supabase().storage.from(BUCKET).remove([c.ruta]); }
export async function enlaceClip(c: Clip): Promise<string> {
  const { data, error } = await supabase().storage.from(BUCKET).createSignedUrl(c.ruta, 6 * 3600);
  if (error || !data) throw new Error("No se pudo abrir el vídeo");
  return data.signedUrl;
}
