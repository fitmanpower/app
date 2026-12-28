// Lectura y guardado de contratos (mkt_contratos), plantillas (mkt_ctr_plantillas) y ajustes (mkt_ctr_ajustes). Enviar y firmar lo hace la función mkt-contratos.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { conAjustes, emailValido, type Ajustes, type Estado, type Pago, type Para, type Valores } from "./contrato";

export type Plantilla = { id: string; empresa_id: string; nombre: string; texto: string; /** Los que usan este contrato. */ productos: string[]; para?: Para; archivada: boolean; updated_at: string };
export type ContratoFila = {
  id: string; numero: string; token: string; compra_id: string | null; persona_id: string | null; plantilla_id: string | null; titulo: string; programa: string; cliente_nombre: string; cliente_email: string; cliente_telefono: string | null;
  closer_nombre: string | null; closer_email: string | null; coach_nombre: string | null; coach_email: string | null; estado: Estado; enviado_at: string; visto_at: string | null; caduca_at: string; firmado_at: string | null; pdf_ruta: string | null; recordatorios: number; para?: Para; equipo_id?: string | null;
};
export type Contrato = ContratoFila & { /** Traído de GoHighLevel: sin texto, solo su PDF. */ ghl_id?: string | null; texto: string; valores: Valores; empresa_firma: { firmante?: string; cargo?: string; firma?: string }; firma: { imagen: string; ip: string; huella: string } | null };
export type Evento = { id: number; tipo: string; datos: { momento?: string; papel?: string; para?: string; ok?: boolean; otra_vez?: boolean; motivo?: string; via?: Via }; at: string };
/** Una venta con lo que hace falta para su contrato (mkt_ctr_ventas). */
export type VentaContrato = {
  compra_id: string; persona_id: string | null; producto_id: string | null; programa: string; forma: string | null; meses: number | null; /** La del producto. */ unidad?: string | null; tiempo_extra: string | null; contratado: number | null; fecha: string; inicio: string | null;
  coach: string | null; coach_email: string | null; nombre: string | null; email: string | null; telefono: string | null; closer: string | null; closer_email: string | null; pagos: Pago[];
};
const FILA = "id,numero,token,compra_id,persona_id,plantilla_id,titulo,programa,cliente_nombre,cliente_email,cliente_telefono,closer_nombre,closer_email,coach_nombre,coach_email,estado,enviado_at,visto_at,caduca_at,firmado_at,pdf_ruta,recordatorios", DE_QUIEN = ",para,equipo_id";

/** Uno pasado de fecha cuenta como caducado aunque el repaso aún no haya pasado. */
const alDia = <T extends ContratoFila>(c: T): T => ((c.estado === "enviado" || c.estado === "visto") && Date.parse(c.caduca_at) < Date.now() ? { ...c, estado: "caducado" } : c);
export async function leerContratos(eid: string): Promise<ContratoFila[]> {
  const out: ContratoFila[] = [];
  for (let i = 0; ; i += 1000) {
    const lee = (cols: string) => supabase().from("mkt_contratos").select(cols).eq("empresa_id", eid).order("enviado_at", { ascending: false }).order("id").range(i, i + 999).overrideTypes<ContratoFila[], { merge: false }>();
    let { data, error } = await lee(FILA + DE_QUIEN);
    if (error?.code === "42703") ({ data, error } = await lee(FILA)); // recién publicado, sin las columnas nuevas todavía
    fallo(error); out.push(...(data ?? []).map(alDia));
    if ((data?.length ?? 0) < 1000) return out;
  }
}
export async function leerContrato(id: string): Promise<{ c: Contrato; eventos: Evento[] } | null> {
  const sb = supabase(), [c, e] = await Promise.all([sb.from("mkt_contratos").select("*").eq("id", id).maybeSingle(), sb.from("mkt_ctr_eventos").select("id,tipo,datos,at").eq("contrato_id", id).order("at").order("id")]);
  fallo(c.error); fallo(e.error);
  return c.data ? { c: alDia(c.data as Contrato), eventos: (e.data ?? []) as Evento[] } : null;
}
export async function contratosDeCompras(compras: string[]): Promise<ContratoFila[]> {
  if (!compras.length) return [];
  const { data, error } = await supabase().from("mkt_contratos").select(FILA).in("compra_id", compras).order("enviado_at", { ascending: false });
  fallo(error);
  return ((data ?? []) as ContratoFila[]).map(alDia);
}
/** Los de una persona, tengan o no venta: por su ficha del CRM, por la del planificador o por su email (los enviados antes de que tuviera ficha). */
export async function contratosDePersona(eid: string, de: { persona?: string; cliente?: string; email?: string | null }): Promise<ContratoFila[]> {
  let ids = de.persona ? [de.persona] : [], emails = [de.email];
  if (de.cliente) { const { data, error } = await supabase().from("mkt_personas").select("id,email").eq("empresa_id", eid).eq("cliente_id", de.cliente); fallo(error); ids = (data ?? []).map((x) => x.id as string); emails = [de.email, ...(data ?? []).map((x) => x.email as string | null)]; }
  const filtro = [ids.length && `persona_id.in.(${ids.join(",")})`, ...[...new Set(emails.map((x) => x?.trim().toLowerCase()).filter(emailValido))].map((x) => `cliente_email.eq."${x.replace(/\\/g, "")}"`)].filter(Boolean).join(",");
  if (!filtro) return [];
  const { data, error } = await supabase().from("mkt_contratos").select(FILA + DE_QUIEN).eq("empresa_id", eid).eq("para", "cliente").or(filtro).order("enviado_at", { ascending: false }).overrideTypes<ContratoFila[], { merge: false }>();
  fallo(error);
  return (data ?? []).map(alDia);
}
/** Los de alguien del equipo: los ve esa persona y los administradores. */
export async function contratosDeEquipo(equipo: string): Promise<ContratoFila[]> {
  const { data, error } = await supabase().from("mkt_contratos").select(FILA + DE_QUIEN).eq("equipo_id", equipo).order("enviado_at", { ascending: false }).overrideTypes<ContratoFila[], { merge: false }>();
  fallo(error);
  return (data ?? []).map(alDia);
}
async function compraDeCita(cita: string): Promise<string | undefined> {
  const { data, error } = await supabase().from("mkt_compras").select("id").eq("cita_id", cita).eq("estado", "activa").limit(1);
  fallo(error);
  return data?.[0]?.id as string | undefined;
}
/** El contrato en marcha o firmado de la venta cerrada en esa llamada. */
export async function contratoDeCita(cita: string): Promise<ContratoFila | null> {
  const id = await compraDeCita(cita);
  return id ? (await contratosDeCompras([id])).find((c) => c.estado === "enviado" || c.estado === "visto" || c.estado === "firmado") ?? null : null;
}
/** Emails del equipo y los usados en otros contratos, para no volver a escribirlos. */
export async function leerEquipo(eid: string): Promise<{ nombre: string; email: string }[]> {
  const sb = supabase(), m = new Map<string, { nombre: string; email: string }>(), pon = (nombre: string | null, email: string | null) => { if (nombre && email && !m.has(nombre.trim().toLowerCase())) m.set(nombre.trim().toLowerCase(), { nombre, email }); };
  const [a, b] = await Promise.all([sb.from("mkt_equipo").select("nombre,email").eq("empresa_id", eid).eq("activo", true), sb.from("mkt_contratos").select("closer_nombre,closer_email,coach_nombre,coach_email").eq("empresa_id", eid).order("enviado_at", { ascending: false }).limit(200)]);
  for (const x of a.data ?? []) pon(x.nombre, x.email);
  for (const x of b.data ?? []) { pon(x.closer_nombre, x.closer_email); pon(x.coach_nombre, x.coach_email); }
  return [...m.values()];
}
const num = (v: unknown) => (v == null ? null : Number(v));
/** Sin nada, las que aún no tienen contrato. Con una compra (o la llamada en la que se cerró), solo esa. */
export async function leerVentas(eid: string, de: { compra?: string; cita?: string } = {}): Promise<VentaContrato[]> {
  let compra = de.compra;
  if (de.cita) { compra = await compraDeCita(de.cita); if (!compra) return []; }
  const { data, error } = await supabase().rpc("mkt_ctr_ventas", { eid, p_compra: compra ?? null });
  fallo(error);
  return ((data ?? []) as VentaContrato[]).map((v) => ({ ...v, meses: num(v.meses), contratado: num(v.contratado), pagos: v.pagos.map((p) => ({ ...p, importe: Number(p.importe) })) }));
}

export async function leerPlantillas(eid: string): Promise<Plantilla[]> {
  const { data, error } = await supabase().from("mkt_ctr_plantillas").select("*").eq("empresa_id", eid).eq("archivada", false).order("created_at");
  fallo(error);
  return (data ?? []) as Plantilla[];
}
export async function guardarPlantilla(p: Partial<Plantilla> & { empresa_id: string }): Promise<string> {
  const { id, ...resto } = p, fila = { ...resto, updated_at: new Date().toISOString() };
  const { data, error } = await (id ? supabase().from("mkt_ctr_plantillas").update(fila).eq("id", id) : supabase().from("mkt_ctr_plantillas").insert(fila)).select("id");
  fallo(error);
  if (!data?.length) throw new Error("No tienes permiso para cambiarla.");
  return data[0].id as string;
}
/** Vincula o quita un contrato de un producto, sin tocar sus otros productos. */
export async function vincular(eid: string, plantilla: string, producto: string, si: boolean) {
  const p = (await leerPlantillas(eid)).find((x) => x.id === plantilla);
  if (!p) throw new Error("Esa plantilla ya no existe.");
  await guardarPlantilla({ id: p.id, empresa_id: eid, productos: [...p.productos.filter((x) => x !== producto), ...(si ? [producto] : [])] });
}
export async function leerAjustes(eid: string): Promise<Ajustes> {
  const { data, error } = await supabase().from("mkt_ctr_ajustes").select("datos").eq("empresa_id", eid).maybeSingle();
  fallo(error);
  return conAjustes((data as { datos?: Partial<Ajustes> } | null)?.datos);
}
export async function guardarAjustes(eid: string, datos: Ajustes) {
  const { data, error } = await supabase().from("mkt_ctr_ajustes").upsert({ empresa_id: eid, datos, updated_at: new Date().toISOString() }, { onConflict: "empresa_id" }).select("empresa_id");
  fallo(error);
  if (!data?.length) throw new Error("No tienes permiso para cambiarlos.");
}

// ───── Función mkt-contratos ─────
const FN = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-contratos`;
async function llamar<T>(accion: string, cuerpo: unknown, conSesion: boolean): Promise<T> {
  const cab: Record<string, string> = { "content-type": "application/json" };
  if (conSesion) { const { data } = await supabase().auth.getSession(); cab.authorization = `Bearer ${data.session?.access_token ?? ""}`; }
  const r = await fetch(`${FN}?accion=${accion}`, { method: "POST", headers: cab, body: JSON.stringify(cuerpo) }).catch(() => null);
  if (!r) throw new Error("No hay conexión. Prueba otra vez.");
  const j = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? "Algo ha fallado. Prueba otra vez en un momento.");
  return j;
}
type Emails = { emails: { para: string; ok: boolean }[] };
type Quien = { nombre: string; email: string; telefono?: string };
export type Via = "email" | "enlace";
export type Envio = { /** Con «enlace» no se le escribe al cliente: se le manda a mano. */ via?: Via; empresa: string; plantilla: string; compra: string | null; persona: string | null; /** Contrato con alguien del equipo. */ equipo?: string | null; programa: string; valores: Valores; cliente: Quien; closer: Quien; coach: Quien; sustituye?: string | null };
export const enviarContrato = (e: Envio) => llamar<Emails & { id: string; enlace: string }>("enviar", e, true);
export const reenviarContrato = (contrato: string) => llamar<Emails>("reenviar", { contrato }, true);
export const anularContrato = (contrato: string) => llamar<{ ok: true }>("anular", { contrato }, true);
/** Qué decir después de enviar: a quién no le ha llegado. */
export const resumenEmails = (r: Emails, bien: string) => { const mal = r.emails.filter((x) => !x.ok).map((x) => x.para); return mal.length ? `El email no ha salido a ${mal.join(", ")}. Revisa Gmail o el gestor de envíos en Conexiones.` : bien; };

export type LeidoCliente = { estado: Estado; para?: Para; numero: string; programa: string; titulo?: string; texto?: string; valores?: Valores; empresa?: { firmante?: string; cargo?: string; firma?: string }; caduca?: string; firma?: string; firmado?: string; pdf?: boolean; /** Se le mandó sin saber su email: lo pone al firmar. */ pide_email?: boolean };
export const leerComoCliente = (t: string) => llamar<LeidoCliente>("leer", { t }, false);
export const firmarContrato = (p: Record<string, unknown>) => llamar<{ ok: true }>("firmar", p, false);
export const pdfComoCliente = (t: string) => llamar<{ url: string }>("pdf", { t }, false);

export const enlaceFirma = (token: string) => `${window.location.origin}/firma/${token}`;
/** Abre el PDF firmado con un enlace que caduca a los 5 minutos. */
export async function abrirPdf(ruta: string) {
  const w = window.open("", "_blank");
  const { data, error } = await supabase().storage.from("mkt-contratos").createSignedUrl(ruta, 300);
  if (error || !data) { w?.close(); throw new Error("No se pudo abrir el PDF."); }
  if (w) { w.opener = null; w.location.href = data.signedUrl; } else window.location.href = data.signedUrl;
}
