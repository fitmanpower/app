// Extensión de Chrome «FitManPower Grabador»: graba el audio de cualquier Meet abierto en Chrome (también los que no están en el calendario)
// y lo sube por trozos. Aquí: alta de la grabación, enlaces de subida, cierre, y transcripción del audio con IA cuando la recoge el cron.
// Identifica a la persona con su código personal (mkt_equipo.token_google, el mismo de su enlace de conexiones).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { transcribir } from "./ia.ts";

export const BUCKET = "mkt-grabaciones";
type Linea = { s: number; q: string; t: string };

export class FalloExt extends Error {}

async function personaDe(db: SupabaseClient, tk: string) {
  if (!/^[0-9a-f-]{36}$/i.test(tk)) throw new FalloExt("Código no válido: cópialo de Mi agenda › Extensión de Chrome");
  const { data: p } = await db.from("mkt_equipo").select("id,empresa_id,nombre,activo").eq("token_google", tk).maybeSingle();
  if (!p || !p.activo) throw new FalloExt("Este código ya no vale: cópialo otra vez de Mi agenda");
  return p as { id: string; empresa_id: string; nombre: string };
}

/** Comprobar el código (opciones de la extensión). */
export async function extYo(db: SupabaseClient, b: any) {
  const p = await personaDe(db, String(b.token ?? ""));
  return { ok: true, nombre: p.nombre };
}

/** Empieza una grabación. Si esa reunión ya se graba con Meet (llamada del calendario con grabación automática), no hace falta. */
export async function extInicio(db: SupabaseClient, b: any) {
  const p = await personaDe(db, String(b.token ?? ""));
  const codigo = String(b.codigo ?? "").toLowerCase().match(/^[a-z]{3,4}-[a-z]{4}-[a-z]{3,4}$/)?.[0] ?? null;
  const inicio = new Date(Number(b.inicio) || Date.now());
  if (codigo) {
    const { data: ya } = await db.from("mkt_grabaciones").select("id,inicio,activacion,proveedor").eq("empresa_id", p.empresa_id).eq("proveedor", "meet").eq("codigo", codigo).maybeSingle();
    if (ya && ya.activacion?.ok && Math.abs(Date.parse(ya.inicio ?? "") - +inicio) < 6 * 3600e3) return { grabar: false, motivo: "Esta llamada ya la graba Meet", id: ya.id };
  }
  const { data: g, error } = await db.from("mkt_grabaciones").insert({
    empresa_id: p.empresa_id, equipo_id: p.id, equipo_ids: [p.id], proveedor: "extension", codigo: `ext:${crypto.randomUUID()}`, reunion: codigo,
    url: codigo ? `https://meet.google.com/${codigo}` : null, titulo: String(b.titulo ?? "").slice(0, 200) || (codigo ? `Meet ${codigo}` : "Llamada grabada con la extensión"),
    inicio: inicio.toISOString(), fin: new Date(+inicio + 60 * 60e3).toISOString(), estado: "programada", activacion: { ok: true, extension: true, at: new Date().toISOString() },
    video: { tipo: "audio", partes: 0, mime: String(b.mime ?? "audio/webm").slice(0, 60) }, invitados: [],
  }).select("id").single();
  if (error) throw new Error(error.message);
  return { grabar: true, id: g.id };
}

async function filaDe(db: SupabaseClient, b: any) {
  const p = await personaDe(db, String(b.token ?? ""));
  const { data: g } = await db.from("mkt_grabaciones").select("id,empresa_id,equipo_id,video,estado,inicio").eq("id", String(b.id ?? "")).maybeSingle();
  if (!g || g.equipo_id !== p.id) throw new FalloExt("Grabación no encontrada");
  return g as { id: string; empresa_id: string; equipo_id: string; video: Record<string, any>; estado: string; inicio: string };
}

/** Enlace para subir el trozo n (audio/webm por trozos de unos minutos: juntos forman el archivo entero). */
export async function extParte(db: SupabaseClient, b: any) {
  const g = await filaDe(db, b);
  const n = Math.max(0, Math.floor(Number(b.n) || 0));
  if (n > 2000) throw new FalloExt("Demasiados trozos");
  const ruta = `${g.empresa_id}/${g.id}/parte-${String(n).padStart(5, "0")}.webm`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(ruta, { upsert: true });
  if (error) throw new Error(error.message);
  await db.from("mkt_grabaciones").update({ video: { ...g.video, partes: Math.max(Number(g.video?.partes ?? 0), n + 1) }, fin: new Date().toISOString(), estado: "programada" }).eq("id", g.id);
  return { url: data.signedUrl };
}

/** Cuelgan: la grabación queda lista para que el cron la transcriba y la analice. */
export async function extFin(db: SupabaseClient, b: any) {
  const g = await filaDe(db, b);
  const fin = new Date(Number(b.fin) || Date.now());
  await db.from("mkt_grabaciones").update({ estado: "esperando", fin: fin.toISOString(), duracion_s: Math.max(0, Math.round((+fin - Date.parse(g.inicio)) / 1000)),
    video: { ...g.video, partes: Math.max(Number(g.video?.partes ?? 0), Math.floor(Number(b.partes) || 0)) }, motivo: "Transcribiendo el audio" }).eq("id", g.id);
  return { ok: true };
}

/** Junta los trozos en un solo archivo (una vez) y lo transcribe. */
export async function recogerExtension(db: SupabaseClient, g: any, nombreEquipo: string):
  Promise<{ e: "esperar"; motivo?: string } | { e: "nada"; motivo: string } | { e: "lista"; inicio: string; fin: string; video: Record<string, any>; lineas: Linea[]; participantes: { nombre: string }[]; motivo?: string }> {
  const v = g.video ?? {};
  const base = `${g.empresa_id}/${g.id}`;
  let ruta: string = v.path ?? "";
  if (!ruta) {
    const { data: l } = await db.storage.from(BUCKET).list(base, { limit: 2100, sortBy: { column: "name", order: "asc" } });
    const partes = (l ?? []).filter((x) => /^parte-\d+\.webm$/.test(x.name)).sort((a, b) => a.name.localeCompare(b.name));
    if (!partes.length) return Date.now() - Date.parse(g.fin ?? "") > 30 * 60e3 ? { e: "nada", motivo: "La extensión no llegó a subir audio" } : { e: "esperar", motivo: "Esperando el audio" };
    const trozos: Uint8Array[] = [];
    for (const x of partes) {
      const { data, error } = await db.storage.from(BUCKET).download(`${base}/${x.name}`);
      if (error || !data) return { e: "esperar", motivo: "No se pudo leer un trozo del audio" };
      trozos.push(new Uint8Array(await data.arrayBuffer()));
    }
    const total = trozos.reduce((s, t) => s + t.length, 0);
    const todo = new Uint8Array(total);
    let o = 0;
    for (const t of trozos) { todo.set(t, o); o += t.length; }
    ruta = `${base}/audio.webm`;
    const { error } = await db.storage.from(BUCKET).upload(ruta, todo, { contentType: v.mime || "audio/webm", upsert: true });
    if (error) return { e: "esperar", motivo: "No se pudo juntar el audio: " + error.message };
    await db.storage.from(BUCKET).remove(partes.map((x) => `${base}/${x.name}`));
    Object.assign(v, { path: ruta, tam: total });
    await db.from("mkt_grabaciones").update({ video: { ...v } }).eq("id", g.id);
  }
  const { data: blob, error } = await db.storage.from(BUCKET).download(ruta);
  if (error || !blob) return { e: "esperar", motivo: "No se pudo leer el audio" };
  const url = blob.size > 24e6 ? (await db.storage.from(BUCKET).createSignedUrl(ruta, 1800)).data?.signedUrl : null;
  const { lineas } = await transcribir(db, g.empresa_id, { blob, mime: v.mime || "audio/webm", url, que: "Es una llamada grabada.", equipo: nombreEquipo });
  const fin = g.fin ?? new Date().toISOString();
  return { e: "lista", inicio: g.inicio, fin, video: { ...v, tipo: "audio", dueno: g.equipo_id }, lineas,
    participantes: [...new Set(lineas.map((l) => l.q))].map((n) => ({ nombre: n })), ...(!lineas.length ? { motivo: "No se entendió nada en el audio" } : {}) };
}

/** Enlace firmado para escuchar el audio dentro de la app. */
export async function urlAudio(db: SupabaseClient, ruta: string) {
  const { data } = await db.storage.from(BUCKET).createSignedUrl(ruta, 6 * 3600);
  return data?.signedUrl ?? null;
}
