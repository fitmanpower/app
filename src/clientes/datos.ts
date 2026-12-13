// Clientes: lectura de las clientas (datos de la app antigua) a través de funciones de Supabase que comprueban el acceso.
import { supabase } from "@/lib/supabase";

export type ClienteFila = {
  id: number; nombre: string | null; apellidos: string | null; telefono: string | null;
  estado: string | null; inicio: string | null; semanas: number | null; fin: string | null; semanas_pausa: number;
  peso_ini: number | null; peso_obj: number | null; peso_ult: number | null; sin_gym: boolean | null; coach: string | null;
  ult_semana: string | null; entrenos_4s: number | null; forms_4s: number;
  pagado: number | null; ult_pago: string | null; pendientes: number; en_pausa: boolean; renovacion: string | null;
};

export type Semana = { semana: string; peso: number | null; nota_peso: string | null; pasos: number | null; entrenos: number; dias: boolean[]; formulario: boolean | null; notas: string | null; problemas: string | null };
export type Pago = { id: string; fecha: string | null; importe: number | null; estado: string | null; fase: string | null; cuota: number | null; metodo: string | null; concepto: string | null; tipo_venta: string | null; closer: string | null; setter: string | null };
export type Ficha = {
  cliente: { id: number; nombre: string | null; apellidos: string | null; telefono: string | null; estado: string | null; inicio: string | null; semanas: number | null; peso_ini: number | null; peso_obj: number | null; sin_gym: boolean | null; notas: string | null; menu1: string | null; plan1: string | null; llamada_cada: number | null; alta: string; coach: string | null };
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
