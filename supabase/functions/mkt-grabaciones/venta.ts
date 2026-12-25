// Llamadas de venta: con la grabación, la IA rellena el resultado de la llamada (estado, follow-up, programa, forma de pago, tipo de lead)
// para que no quede ninguna sin registrar. Solo toca llamadas que aún no tienen resultado, y nunca pisa lo que ya puso el closer:
// lo que falte se lo pide la app al closer al día siguiente.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

/** Solo «Falta resultado»: la grabación ya la ha dado por hecha (hablaron dos o más). Si solo habló uno, el lead no vino y no se toca. */
const SIN_RESULTADO = ["realizada"];
const FINALES = ["cerrada", "reserva", "en_fup", "no_cerrada", "realizada_no_cualifica"];
const FORMAS = [{ k: "Pago único", plazos: 1 }, { k: "2 plazos", plazos: 2 }, { k: "3 plazos", plazos: 3 }, { k: "6 plazos", plazos: 6 }, { k: "Financiado", plazos: 1 }];

type Oferta = { id: string; nombre: string; precio: number | null; comision_pct: number };
export type CitaVenta = {
  id: string; estado: string; inicio: string; fup_at: string | null; tipo_lead: string | null; oferta_id: string | null; pago_metodo: string | null;
  contratado: number | null; recolectado: number | null; resultado_motivo: string | null; notas_closer: unknown; historial: unknown;
  ofertas: Oferta[]; tipos: string[];
};

/** La llamada de venta de esta grabación (calendario de leads o, sin calendario, tipo de llamada de venta), si aún no tiene resultado. */
export async function citaVenta(db: SupabaseClient, citaId: string | null, tipoClave: string | null): Promise<CitaVenta | null> {
  if (!citaId) return null;
  const { data: c } = await db.from("mkt_citas")
    .select("id,empresa_id,agenda_id,estado,inicio,fup_at,tipo_lead,oferta_id,pago_metodo,contratado,recolectado,resultado_motivo,notas_closer,historial")
    .eq("id", citaId).maybeSingle();
  if (!c || !SIN_RESULTADO.includes(c.estado)) return null;
  if (c.agenda_id) {
    const { data: a } = await db.from("mkt_agendas").select("tipo").eq("id", c.agenda_id).maybeSingle();
    if ((a?.tipo || "leads") !== "leads") return null;
  } else if (tipoClave !== "venta" && tipoClave !== "follow_up") return null;
  const [{ data: of }, { data: em }] = await Promise.all([
    db.from("mkt_ofertas").select("id,nombre,precio,comision_pct,activa").eq("empresa_id", c.empresa_id),
    db.from("mkt_empresas").select("repesca_cfg").eq("id", c.empresa_id).maybeSingle(),
  ]);
  const tipos = Array.isArray(em?.repesca_cfg?.tipos) ? (em!.repesca_cfg.tipos as unknown[]).filter((x): x is string => typeof x === "string") : [];
  return { ...c, ofertas: ((of ?? []) as (Oferta & { activa: boolean })[]).filter((o) => o.activa || o.id === c.oferta_id), tipos } as CitaVenta;
}

/** Lo que se le pide a la IA (va dentro del JSON del análisis). */
export function pideVenta(c: CitaVenta) {
  const d = new Date(c.inicio);
  return {
    texto: `Es una llamada de venta del ${d.toISOString().slice(0, 10)} (${d.toLocaleDateString("es-ES", { weekday: "long", timeZone: "Europe/Madrid" })}). ` +
      "Rellena «venta» con cómo acabó, solo si se dice claramente en la llamada; si no, null.",
    forma: {
      estado: "cerrada (compra y paga el programa) | reserva (paga solo una señal) | en_fup (quedan en volver a hablar) | no_cerrada (no compra) | realizada_no_cualifica (no es para el programa) | null",
      fup: "AAAA-MM-DD: día acordado para volver a hablar (solo en_fup), o null",
      programa: c.ofertas.length ? `uno de: ${c.ofertas.map((o) => o.nombre).join(" / ")}, o null` : "nombre del programa que compra, o null",
      forma_pago: `una de: ${FORMAS.map((f) => f.k).join(" / ")}, o null`,
      importe: "número en euros: lo que paga hoy (la señal en una reserva), o null",
      tipo_lead: c.tipos.length ? `si no compra, el que mejor encaje: ${c.tipos.join(" / ")}, o null` : "null",
      motivo: "una frase: por qué no compra o no cualifica, o null",
    },
  };
}

const num = (v: unknown) => { const n = Number(String(v ?? "").replace(",", ".").replace(/[^\d.-]/g, "")); return v != null && v !== "" && Number.isFinite(n) ? n : null; };
const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Pone en la llamada lo que dice la grabación (solo lo que está vacío) y lo deja en sus notas y su historial. */
export async function completarVenta(db: SupabaseClient, c: CitaVenta, v: Record<string, any> | null | undefined, grabId: string, resultado: string) {
  if (!v || typeof v !== "object") return null;
  const estado = FINALES.includes(v.estado) ? v.estado as string : null;
  if (!estado) return null;
  const cambios: Record<string, unknown> = { estado, resultado_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  const fup = typeof v.fup === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.fup) ? v.fup : null;
  if (estado === "en_fup" && fup && !c.fup_at) cambios.fup_at = `${fup}T08:00:00Z`;
  const motivo = typeof v.motivo === "string" ? v.motivo.trim().slice(0, 200) : "";
  if ((estado === "no_cerrada" || estado === "realizada_no_cualifica") && motivo && !c.resultado_motivo) cambios.resultado_motivo = motivo;
  if (estado !== "cerrada" && estado !== "reserva" && !c.tipo_lead && typeof v.tipo_lead === "string") {
    const t = c.tipos.find((x) => igual(x, v.tipo_lead)); if (t) cambios.tipo_lead = t;
  }
  if (estado === "cerrada" || estado === "reserva") {
    const o = c.ofertas.find((x) => x.id === c.oferta_id) ?? (typeof v.programa === "string" ? c.ofertas.find((x) => igual(x.nombre, v.programa)) : undefined);
    if (o && !c.oferta_id) cambios.oferta_id = o.id;
    const f = typeof v.forma_pago === "string" ? FORMAS.find((x) => igual(x.k, v.forma_pago) || v.forma_pago.toLowerCase().startsWith(x.k.toLowerCase())) : undefined;
    if (f && !c.pago_metodo && estado === "cerrada") cambios.pago_metodo = f.k;
    const precio = o?.precio ?? null;
    if (c.contratado == null && precio != null) {
      cambios.contratado = precio;
      cambios.comision = Math.round(precio * (o?.comision_pct ?? 0)) / 100;
    }
    if (c.recolectado == null) {
      const imp = num(v.importe);
      if (estado === "reserva" && imp != null) cambios.recolectado = imp;
      else if (estado === "cerrada" && precio != null && f) cambios.recolectado = Math.round((precio / f.plazos) * 100) / 100;
      else if (estado === "cerrada" && imp != null) cambios.recolectado = imp;
    }
  }
  const at = new Date().toISOString();
  const notas = Array.isArray(c.notas_closer) ? c.notas_closer : [];
  const historial = Array.isArray(c.historial) ? c.historial : [];
  cambios.notas_closer = [...notas, { t: at, quien: "Grabación", texto: "Según la grabación: " + [resultado, motivo && !resultado.includes(motivo) ? motivo : ""].filter(Boolean).join(". ") }];
  cambios.historial = [...historial, { t: at, tipo: "estado", por: "grabacion", de: c.estado, a: estado, grabacion: grabId, detalle: "Resultado según la grabación" }];
  // Solo si nadie la ha cambiado mientras tanto.
  const { error } = await db.from("mkt_citas").update(cambios).eq("id", c.id).eq("estado", c.estado);
  if (error) throw new Error(error.message);
  return estado;
}
