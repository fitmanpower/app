// Clientes: lectura de las clientas (datos de la app antigua) a través de funciones de Supabase que comprueban el acceso.
import { supabase } from "@/lib/supabase";

export type ClienteFila = {
  id: number; nombre: string | null; apellidos: string | null; telefono: string | null;
  estado: string | null; inicio: string | null; semanas: number | null; fin: string | null; semanas_pausa: number;
  peso_ini: number | null; peso_obj: number | null; peso_ult: number | null; sin_gym: boolean | null; coach: string | null;
  ult_semana: string | null; entrenos_4s: number | null; forms_4s: number;
  pagado: number | null; ult_pago: string | null; pendientes: number; en_pausa: boolean; renovacion: string | null;
};

export type Semana = { semana: string; peso: number | null; nota_peso: string | null; pasos: number | null; entrenos: number; dias: boolean[]; formulario: boolean | null; notas: string | null; problemas: string | null; contratiempo?: boolean; no_responde?: boolean; no_cumple?: boolean; problema_detalle?: string | null };
export type Pago = { id: string; fecha: string | null; importe: number | null; estado: string | null; fase: string | null; cuota: number | null; metodo: string | null; concepto: string | null; tipo_venta: string | null; closer: string | null; setter: string | null };
export type Ficha = {
  cliente: { id: number; nombre: string | null; apellidos: string | null; telefono: string | null; estado: string | null; inicio: string | null; semanas: number | null; peso_ini: number | null; peso_obj: number | null; sin_gym: boolean | null; notas: string | null; menu1: string | null; plan1: string | null; llamada_cada: number | null; alta: string; coach: string | null; coach_id: string | null };
  onboarding: { patologias: boolean | null; patologia: string | null; contrato: boolean | null; objetivo: string | null; permiso_imagen: string | null; reserva_pagada: boolean | null } | null;
  seguimiento: Semana[];
  pagos: Pago[];
  renovaciones: { creada: string; estado: string | null; fecha: string | null; semanas: number | null; importe: number | null; cuotas: number | null; ticket: string | null; motivo_baja: string | null; fecha_baja: string | null; notas: string | null }[];
  pausas: { estado: string; inicio: string | null; fin: string | null; motivo: string | null; semanas: number | null }[];
  llamadas: { numero: number; tipo: string | null; programada: string | null; agendada: string | null; hora: string | null; notas: string | null; grabacion: string | null }[];
  menus: { numero: number; limite: string | null; entrega: string | null; enlace: string | null; notas: string | null }[];
  fotos: { semana: number; tipo: string; ruta: string; etiqueta: string | null }[];
};

export async function leerClientes(empresaId: string): Promise<ClienteFila[]> {
  const { data, error } = await supabase().rpc("mkt_cli_listado", { eid: empresaId });
  if (error) throw error;
  return (data ?? []) as ClienteFila[];
}

export async function leerFicha(empresaId: string, id: number): Promise<Ficha> {
  const { data, error } = await supabase().rpc("mkt_cli_ficha", { eid: empresaId, cid: id });
  if (error) throw error;
  return data as Ficha;
}

/** Las fotos de progreso están en un almacenamiento público de la app antigua. */
export const urlFoto = (ruta: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/client-photos/${ruta}`;

export type Coach = { id: string; nombre: string };
export async function leerCoaches(empresaId: string): Promise<Coach[]> {
  const { data, error } = await supabase().rpc("mkt_cli_coaches", { eid: empresaId });
  if (error) throw error;
  return (data ?? []) as Coach[];
}

/** Datos editables de la clienta (todo texto, como viene del formulario). */
export type DatosCliente = Partial<Record<"nombre" | "apellidos" | "telefono" | "coach_id" | "inicio" | "semanas" | "peso_ini" | "peso_obj" | "notas" | "estado", string>> & { sin_gym?: boolean };
/** Crea (id null) o guarda una clienta. Devuelve su id. */
export async function guardarCliente(empresaId: string, id: number | null, d: DatosCliente): Promise<number> {
  const { data, error } = await supabase().rpc("mkt_cli_guardar", { eid: empresaId, cid: id, d });
  if (error) throw error;
  return data as number;
}

export type DatosSemana = { dias: boolean[]; peso: string; nota_peso: string; pasos: string; formulario: boolean; notas: string; contratiempo: boolean; no_responde: boolean; no_cumple: boolean; problema_detalle: string };
export async function guardarSemana(empresaId: string, id: number, semana: string, d: DatosSemana) {
  const { error } = await supabase().rpc("mkt_cli_semana", { eid: empresaId, cid: id, semana, d });
  if (error) throw error;
}

export type DatosPago = Partial<Record<"importe" | "fecha" | "estado" | "metodo" | "concepto" | "fase" | "tipo_venta" | "closer" | "setter", string>> & { borrar?: boolean };
export async function guardarPago(empresaId: string, id: number, pagoId: string | null, d: DatosPago) {
  const { error } = await supabase().rpc("mkt_cli_pago", { eid: empresaId, cid: id, pid: pagoId, d });
  if (error) throw error;
}

export const METODOS = ["stripe", "paypal", "transferencia", "sequra", "klarna", "airwallex", "hotmart", "financiera", "cuotas_hotmart", "cuotas_fastpay", "efectivo", "otro"];
export const TIPOS_VENTA = ["ALTA", "Reserva de plaza", "RENOVACIÓN BASIC", "RENOVACIÓN PREMIUM", "DEVOLUCIÓN"];
