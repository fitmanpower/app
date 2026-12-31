// Datos del panel de lead magnets: mkt_lm_paginas, mkt_lm_visitas y la función mkt-lead-magnets.
import { supabase } from "@/lib/supabase";
import { fallo } from "../datos/sesion";
import { enlaceArtefacto, malHtml, slugDe, tituloDe, type Formato } from "./logica";
import type { PaginaPublica } from "./publico/api";

export type Pagina = {
  id: string; nombre: string; slug: string; enlace: string; formato: Formato; encargo: string; palabra: string; casos: string[]; estado: "esperando" | "lista" | "error"; detalle: string; pedido_at: string | null; publicada: boolean;
  email_activo: boolean; email_asunto: string; email_texto: string; created_at: string; carpeta_id: string | null;
};
export type Carpeta = { id: string; nombre: string };
export type Metricas = { pagina_id: string; visitas: number; leads: number; semana: number };
export type LeadFila = {
  id: string; nombre: string | null; email: string | null; telefono: string | null; acepta: boolean | null; lead_at: string; persona_id: string | null;
  email_estado: "enviando" | "enviado" | "error" | null; email_at: string | null; respuestas: Record<string, string>; utm: Record<string, string>;
};
const CAMPOS = "id,nombre,slug,enlace,formato,encargo,palabra,casos,estado,detalle,pedido_at,publicada,email_activo,email_asunto,email_texto,created_at,carpeta_id";
const FN = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-lead-magnets`;

async function llamar<T>(accion: string, cuerpo: unknown): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const r = await fetch(`${FN}?accion=${accion}`, { method: "POST", headers: { authorization: `Bearer ${data.session?.access_token ?? ""}`, "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "No se ha podido hacer. Prueba otra vez.");
  return j as T;
}

export async function leerPaginas(eid: string): Promise<Pagina[]> {
  const { data, error } = await supabase().from("mkt_lm_paginas").select(CAMPOS).eq("empresa_id", eid).order("created_at", { ascending: false });
  fallo(error);
  return (data ?? []) as Pagina[];
}
export async function leerMetricas(eid: string): Promise<Map<string, Metricas>> {
  const { data, error } = await supabase().rpc("mkt_lm_metricas", { eid });
  fallo(error);
  return new Map(((data ?? []) as Metricas[]).map((m) => [m.pagina_id, m]));
}
export async function leerHtml(id: string): Promise<string> {
  const { data, error } = await supabase().from("mkt_lm_paginas").select("html").eq("id", id).maybeSingle();
  fallo(error);
  return data?.html ?? "";
}
export async function leerParaPrueba(slug: string): Promise<PaginaPublica | null> {
  const { data } = await supabase().auth.getSession();
  if (!data.session) return null;
  const r = await supabase().from("mkt_lm_paginas").select("nombre,slug,html").eq("slug", slug).maybeSingle();
  return r.data as PaginaPublica | null;
}
export async function leerLeads(pagina: string): Promise<LeadFila[]> {
  const out: LeadFila[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabase().from("mkt_lm_visitas").select("id,nombre,email,telefono,acepta,lead_at,persona_id,email_estado,email_at,respuestas,utm")
      .eq("pagina_id", pagina).not("lead_at", "is", null).order("lead_at", { ascending: false }).order("id").range(i, i + 999);
    fallo(error); out.push(...((data ?? []) as LeadFila[]));
    if ((data?.length ?? 0) < 1000) return out;
  }
}
export function suscribir(eid: string, alCambiar: () => void) {
  const sb = supabase(), f = `empresa_id=eq.${eid}`; let t: ReturnType<typeof setTimeout> | undefined;
  const pronto = () => { clearTimeout(t); t = setTimeout(alCambiar, 500); };
  const c = sb.channel(`lm-${eid}`).on("postgres_changes", { event: "*", schema: "public", table: "mkt_lm_paginas", filter: f }, pronto).on("postgres_changes", { event: "*", schema: "public", table: "mkt_lm_visitas", filter: f }, pronto).on("postgres_changes", { event: "*", schema: "public", table: "mkt_lm_casos", filter: f }, pronto).subscribe();
  return () => { clearTimeout(t); void sb.removeChannel(c); };
}

const legible = (e: { message: string; code?: string } | null) => (e?.code === "23505" ? { ...e, message: "Esa dirección /lm/… ya está cogida. Pon otra." } : e?.code === "23514" ? { ...e, message: "Falta algo o no es válido: la dirección lleva solo letras, números y guiones." } : e);
export async function guardar(id: string, cambios: Partial<Omit<Pagina, "id">> & { html?: string }) {
  const { data, error } = await supabase().from("mkt_lm_paginas").update({ ...cambios, actualizado: new Date().toISOString() }).eq("id", id).select("id");
  fallo(legible(error));
  if (!data?.length) throw new Error("No se ha guardado: recarga la página y prueba otra vez.");
}
/** Cambia el código a mano. «antes» = lo que había al abrirlo: si mientras tanto lo ha cambiado otra persona o Claude, no se pisa. */
export async function guardarCodigo(id: string, html: string, antes: string) {
  if ((await leerHtml(id)) !== antes) throw new Error("Esta página ha cambiado mientras la editabas. Copia lo tuyo, ciérrala y vuelve a abrirla.");
  await guardar(id, { html, estado: "lista", detalle: "" });
}
/** Al cambiar el código, la base de datos guarda el de antes (html_anterior). */
export async function hayAnterior(id: string): Promise<boolean> {
  const { data, error } = await supabase().from("mkt_lm_paginas").select("id").eq("id", id).neq("html_anterior", "");
  fallo(error);
  return !!data?.length;
}
export async function deshacerCodigo(id: string) {
  const { data, error } = await supabase().from("mkt_lm_paginas").select("html_anterior").eq("id", id).maybeSingle();
  fallo(error);
  if (!data?.html_anterior) throw new Error("No hay una versión anterior.");
  await guardar(id, { html: data.html_anterior, estado: "lista", detalle: "" });
}
/** Con un encargo para Claude, con el enlace o con el código. Si ya está ese artefacto, se avisa en vez de repetirlo. */
export async function crear(eid: string, d: { nombre: string; enlace?: string; html?: string; encargo?: string; formato?: Formato; casos?: string[]; fotos?: string[]; carpeta?: string }): Promise<string> {
  const enlace = d.enlace ? enlaceArtefacto(d.enlace) : "";
  if (enlace === null) throw new Error("Pega el enlace de un artefacto de Claude: empieza por https://claude.ai/artifact/");
  if (d.html != null) { const m = malHtml(d.html); if (m) throw new Error(m); }
  const nombre = d.nombre.trim() || tituloDe(d.html ?? ""), sb = supabase();
  if (enlace) {
    const { data } = await sb.from("mkt_lm_paginas").select("nombre,slug").eq("empresa_id", eid).eq("enlace", enlace).limit(1);
    if (data?.[0]) throw new Error(`Ese artefacto ya está: ${data[0].nombre || "/lm/" + data[0].slug}. Para actualizarlo, pulsa «Volver a traerlo» en su ficha.`);
  }
  const base = slugDe(nombre).slice(0, 34).replace(/-+$/, "");
  for (let i = 0; i < 6; i++) {
    const slug = base.length > 1 && !i ? base : `${base || "guia"}-${Math.random().toString(36).slice(2, 6).padEnd(4, "0")}`;
    const { data, error } = await sb.from("mkt_lm_paginas").insert({ empresa_id: eid, nombre, slug, enlace, carpeta_id: d.carpeta || null, ...(d.encargo ? { encargo: d.encargo, formato: d.formato, casos: d.casos, fotos: d.fotos } : {}), ...(d.html ? { html: d.html, estado: "lista" } : { pedido_at: new Date().toISOString() }) }).select("id").single();
    if (error?.code === "23505") continue;
    fallo(legible(error));
    return data!.id as string;
  }
  throw new Error("No se ha podido crear. Prueba otra vez.");
}
export async function borrar(id: string) { fallo((await supabase().from("mkt_lm_paginas").delete().eq("id", id)).error); }
export async function borrarLead(ids: string[]) { fallo((await supabase().from("mkt_lm_visitas").delete().in("id", ids)).error); }
/** Con «cambio», se lo encarga a Claude sobre la página de ahora. avisado = Claude ya está con ello. Si no, mensaje = lo que hay que pegarle. */
export const traer = (pagina: string, cambio = "") => llamar<{ avisado: boolean; detalle: string; mensaje: string }>("traer", { pagina, cambio });
export const escribir = (visita: string, asunto: string, texto: string) => llamar<{ ok: boolean }>("email", { visita, asunto, texto });

export async function claudeConectado(eid: string): Promise<boolean> {
  const { data, error } = await supabase().rpc("mkt_credenciales_guardadas", { eid });
  fallo(error);
  return ((data ?? []) as { herramienta: string }[]).some((c) => c.herramienta === "claude_tarea");
}
export async function conectarClaude(eid: string, url: string, token: string) {
  const u = url.trim();
  if (!/^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_[A-Za-z0-9]+\/fire$/.test(u)) throw new Error("Esa dirección no es la de la tarea: empieza por https://api.anthropic.com/ y acaba en /fire.");
  if (!/^sk-ant-\S{20,}$/.test(token.trim())) throw new Error("Ese token no parece bueno: empieza por sk-ant-");
  fallo((await supabase().rpc("mkt_guardar_credencial", { eid, herr: "claude_tarea", secreto: token.trim(), datos: { url: u } })).error);
}

// ── Carpetas ──
export async function leerCarpetas(eid: string): Promise<Carpeta[]> {
  const { data, error } = await supabase().from("mkt_lm_carpetas").select("id,nombre").eq("empresa_id", eid).order("nombre");
  fallo(error);
  return (data ?? []) as Carpeta[];
}
/** Sin id, la crea. Devuelve su id. */
export async function guardarCarpeta(eid: string, nombre: string, id?: string): Promise<string> {
  const t = supabase().from("mkt_lm_carpetas"), d = { nombre: nombre.trim().slice(0, 60) };
  const { data, error } = await (id ? t.update(d).eq("id", id) : t.insert({ ...d, empresa_id: eid })).select("id");
  fallo(error);
  if (!data?.length) throw new Error("No se ha guardado: recarga la página y prueba otra vez.");
  return data[0].id as string;
}
/** Sus lead magnets quedan sin carpeta. */
export async function borrarCarpeta(id: string) { fallo((await supabase().from("mkt_lm_carpetas").delete().eq("id", id)).error); }

// ── Casos de éxito ──
export type Caso = { id: string; nombre: string; resultado: string; historia: string; frase: string; temas: string; fotos: string[]; enlace: string; permiso: string; autorizado: boolean };
export async function leerCasos(eid: string): Promise<Caso[]> {
  const { data, error } = await supabase().from("mkt_lm_casos").select("id,nombre,resultado,historia,frase,temas,fotos,enlace,permiso,autorizado").eq("empresa_id", eid).order("created_at", { ascending: false });
  fallo(error);
  return (data ?? []) as Caso[];
}
export async function guardarCaso(eid: string, c: Omit<Caso, "id"> & { id?: string }) {
  const { id, ...campos } = c, t = supabase().from("mkt_lm_casos");
  const { data, error } = await (id ? t.update(campos).eq("id", id) : t.insert({ ...campos, empresa_id: eid })).select("id");
  fallo(error);
  if (!data?.length) throw new Error("No se ha guardado: recarga la página y prueba otra vez.");
}
export async function borrarCaso(id: string) { fallo((await supabase().from("mkt_lm_casos").delete().eq("id", id)).error); }
