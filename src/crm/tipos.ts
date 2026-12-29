// CRM: tipos y etiquetas comunes (persona, llamada del histórico, conversación).
import { nombreOrigen, ORIGENES, origenesActuales, origenTxt } from "@/marketing/logica/origenes";

export type PersonaCrm = {
  id: string; empresa_id: string; nombre: string | null; email: string | null; telefono: string | null; instagram: string | null; ig_id: string | null;
  etapa: string; primer_at: string | null; ultimo_at: string | null; canal: string | null; fuente: string | null; palabra: string | null; reel_id: string | null;
  anuncio: string | null; angulo: string | null; campana: string | null; setter: string | null; closer: string | null; coach: string | null;
  llamada_at: string | null; llamada_estado: string | null; venta_at: string | null; importe: number | null;
  cliente_id: string | null; notas: string | null; etiquetas: string[];
  msg_at?: string | null; msg_texto?: string | null; msg_nos?: boolean | null; msg_lead_at?: string | null; sin_leer?: number;
  agenda_via?: string | null; ciclo_at?: string | null; foto?: string | null; foto_at?: string | null;
  captacion?: string | null; subsistema?: string | null;
  /** Momento del embudo en el que agendó (el del enlace de reserva). */ momento_embudo?: string | null;
  fuente_manual?: string | null; seguimiento_at?: string | null; seguimiento_nota?: string | null;
};

/** Una vía por la que la persona nos contactó (mkt_crm_vias). */
export type Via = { at: string; tipo: string; detalle: string | null; ref: string | null };
export const VIAS: Record<string, { t: string; i: string }> = {
  reel: { t: "Pide algo de un reel", i: "🎬" }, reels: { t: "Escribe por un reel", i: "🎬" }, anclados: { t: "Escribe por un reel anclado", i: "📌" },
  dm: { t: "Escribe por DM pidiendo info", i: "✉️" }, boton: { t: "Pulsa el botón de info", i: "ℹ️" }, stories: { t: "Responde a una story", i: "⭕" },
  story: { t: "Responde a una story", i: "⭕" }, destacadas: { t: "Responde a una destacada", i: "⭐" }, bienvenida: { t: "Responde a la bienvenida", i: "👋" },
  enlace: { t: "Entra por el enlace de la bio", i: "🔗" }, whatsapp: { t: "Escribe por WhatsApp", i: "🟢" }, anuncio: { t: "Viene de un anuncio", i: "📣" },
  comentarios: { t: "Comenta en una publicación", i: "💬" }, calendario: { t: "Reserva llamada en el calendario", i: "📅" }, otros: { t: "Escribe por Instagram", i: "💬" },
};
export const viaDe = (tipo: string | null | undefined) => VIAS[tipo ?? ""] ?? { t: tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1) : "—", i: "•" };
/** «Reel (PALABRA)», «Anuncio · campaña»… para una vía guardada en una cita. */
export const viaTxt = (v: { tipo?: string | null; detalle?: string | null } | null | undefined) => {
  if (!v?.tipo) return null;
  const corto: Record<string, string> = { reel: "Reel", reels: "Reel", anclados: "Reel anclado", dm: "DM info", boton: "Botón info", stories: "Story", story: "Story", destacadas: "Destacada", bienvenida: "Bienvenida", comentarios: "Comentario", enlace: "Enlace de la bio", whatsapp: "WhatsApp", anuncio: "Anuncio", otros: "Instagram" };
  return [corto[v.tipo] ?? v.tipo, v.detalle].filter(Boolean).join(" · ");
};

export type LlamadaCrm = {
  id: string; persona_id: string | null; origen: string; fila: number | null; nombre: string | null; email: string | null; telefono: string | null; instagram: string | null;
  agenda_at: string | null; llamada_at: string | null; setter: string | null; conversacion_url: string | null; closer: string | null;
  sistema: string | null; subtipo: string | null; estado: string | null; observaciones: string | null; fup: string | null; fup_at: string | null;
  cerrada: string | null; oferta: string | null; pago_fup: boolean | null; pago_at: string | null; inicio_programa: string | null; coach: string | null;
  objetivo: string | null; alta: boolean | null; recolectado: number | null; contratado: number | null;
  comision_setter: number | null; comision_closer: number | null;
  cualificacion: Record<string, string>; atribucion: Record<string, string>; avatar: string | null;
};

/** Conversación (mkt_leads): una por cada vez que la persona nos escribe por Instagram. */
export type ConvCrm = {
  canal: string; conv_id: string; usuario: string | null; fuente: string; sistema: string; subtipo: string; motivo: string | null;
  primer_at: string; respuesta_at: string | null; propuesta_at: string | null; enlace_at: string | null; agenda_aviso_at: string | null;
  agenda_at: string | null; venta_at: string | null; ultimo_at: string | null; persona_id: string | null;
  mkt_personas?: Pick<PersonaCrm, "id" | "nombre" | "instagram" | "etapa" | "closer"> | null;
};

export type Mensaje = { mid?: string; at: string; nos: boolean; texto: string; story?: string | null; adjunto?: string | null };

/** Etiqueta que pone mkt_lm_lead a quien lo marca en un lead magnet. */
export const QUIERE_CONTACTO = "Quiere que la contactemos";
/** Un lead magnet que ha hecho la persona. */
export type LeadMagnetHecho = { id: string; lead_at: string; respuestas: Record<string, string>; acepta: boolean | null; mkt_lm_paginas: { nombre: string; slug: string; palabra: string } | null };

/** Etapas de la persona, en orden del embudo. */
export const ETAPAS: { k: string; t: string; c: string }[] = [
  { k: "nuevo", t: "Escribió", c: "#8a8a8a" },
  { k: "conversacion", t: "Conversación", c: "#257de0" },
  { k: "propuesta", t: "Propuesta", c: "#6a4ce2" },
  { k: "enlace", t: "Enlace enviado", c: "#0e9fb5" },
  { k: "agendada", t: "Llamada agendada", c: "#f47230" },
  { k: "llamada", t: "Llamada hecha", c: "#d4a017" },
  { k: "cliente", t: "Cliente", c: "#1d8a4b" },
  { k: "perdida", t: "Perdida", c: "#c0322b" },
];
export const etapaDe = (k: string) => ETAPAS.find((e) => e.k === k) ?? { k, t: k, c: "#8a8a8a" };

/** Zona del perfil / sistema por el que entró (mkt_leads.fuente). */
export const FUENTES: Record<string, string> = {
  dm: "DM info", boton: "Botón info", destacadas: "Destacadas", stories: "Stories", reels: "Reel", anclados: "Reel anclado",
  bienvenida: "Bienvenida", comentarios: "Respuesta a comentario", enlace: "Enlace de la bio", whatsapp: "WhatsApp", lead_magnet: "Lead magnet", otros: "Revisar",
};
/** Nombre del origen: el que haya puesto la empresa en Configuración → Orígenes de Instagram, o el de serie. */
export const fuenteTxt = (f: string | null) => (!f ? "—" : ORIGENES.some((o) => o.k === f) ? nombreOrigen(f) : FUENTES[f] ?? f.charAt(0) + f.slice(1).toLowerCase());
/** Lista de orígenes para filtros [clave, nombre]. */
export const fuentesLista = () => Object.keys(FUENTES).map((k) => [k, fuenteTxt(k)] as const);

/** Color del estado de una llamada del histórico. */
export const colorEstado = (e: string | null) => {
  const x = (e ?? "").toLowerCase();
  if (x.startsWith("realizada y no") || x.includes("no cualifica")) return "#8a5a44";
  if (x.startsWith("realizada")) return "#1d8a4b";
  if (x.startsWith("pendiente") || x.startsWith("fup")) return "#f47230";
  if (x.startsWith("cancel") || x.startsWith("no ")) return "#c0322b";
  return "#8a8a8a";
};
export const cerradaSi = (l: Pick<LlamadaCrm, "cerrada" | "contratado">) =>
  ["si", "sí", "depósito", "deposito"].includes((l.cerrada ?? "").toLowerCase()) || (!l.cerrada && (l.contratado ?? 0) > 0);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const fCorta = (d: string | null) => (d ? new Date(d).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit" }).replace(".", "") : "—");
export const fHora = (d: string | null) => (d ? cap(new Date(d).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(/\./g, "")) : "—");
export const fDia = (d: string | null) => (d ? cap(new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })) : "—");
export const euros = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
/** Tiempo entre dos fechas en texto corto (3 min, 5 h, 2 d). */
export const entre = (a: string | null, b: string | null) => {
  if (!a || !b) return "";
  const m = (Date.parse(b) - Date.parse(a)) / 60000;
  if (m < 0) return "";
  return m < 60 ? `${Math.round(m)} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
};
export const nombreDe = (p: Pick<PersonaCrm, "nombre" | "instagram" | "email"> & { telefono?: string | null }) => p.nombre || (p.instagram ? "@" + p.instagram : p.email) || p.telefono || "Sin nombre";

/** Origen en 3 niveles: «Instagram › Inbound reel › CAMBIO». Sin datos nuevos, cae a la zona antigua. */
export const origenPersona = (p: Pick<PersonaCrm, "captacion" | "subsistema" | "palabra" | "fuente">) =>
  p.captacion ? origenTxt(origenesActuales(), p.captacion, p.subsistema ?? null, p.palabra) : [fuenteTxt(p.fuente), p.palabra].filter((x) => x && x !== "—").join(" · ") || "—";
