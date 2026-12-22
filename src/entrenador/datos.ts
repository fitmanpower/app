// Datos del Inicio del entrenador: tareas marcadas, clientas con su calendario, llamadas de la semana y grupos sin leer.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { addD, mon, pd } from "@/clientes/base";
import type { TareaAviso } from "@/clientes/avisos";

export type Entrenador = { id: string; nombre: string; email: string | null };
export type Clienta = { id: string; nombre: string; email: string | null; telefono: string | null; coach_id: string | null; alta: string | null; seguimientoCada: string | null; evaluada: string | null; tareas: TareaAviso[] };
export type Llamada = { id: string; inicio: string; nombre: string | null; email: string | null; telefono: string | null; meet_url: string | null; equipo_id: string | null };
export type Datos = {
  entrenadores: Entrenador[]; clientas: Clienta[]; llamadas: Llamada[]; hayCalendario: boolean; gruposSinLeer: number;
  /** Email de cada persona de la agenda, para saber de qué entrenador es cada llamada. */ emailEquipo: Record<string, string>;
  miEmail: string;
};

const PAGINA = 1000;
const FUERA = "(cancelada,no_asiste,pendiente_reagenda,reagendada,no_cualifica_pre)";

async function leerTareas(eid: string, desde: string, hasta: string) {
  const out: { cliente_id: string; tipo: string; titulo: string | null; fecha: string; hecha: boolean | null }[] = [];
  for (let i = 0; ; i += PAGINA) {
    const { data, error } = await supabase().from("mkt_cl_tareas").select("cliente_id,tipo,titulo,fecha,hecha")
      .eq("empresa_id", eid).gte("fecha", desde).lt("fecha", hasta).order("id").range(i, i + PAGINA - 1);
    fallo(error);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGINA) return out;
  }
}

export async function leerInicio(eid: string, hoy: string): Promise<Datos> {
  const sb = supabase(), lunes = mon(hoy);
  const [u, eq, ag, ent, cls, tareas, grupos] = await Promise.all([
    sb.auth.getSession(),
    sb.from("mkt_equipo").select("id,email").eq("empresa_id", eid),
    sb.from("mkt_agendas").select("id").eq("empresa_id", eid).eq("tipo", "clientes"),
    sb.from("mkt_cl_equipo").select("id,nombre,email").eq("empresa_id", eid).order("nombre"),
    // De «extra» solo lo justo: ahí van también las fotos.
    sb.from("mkt_cl_clientes").select("id,nombre,email,telefono,coach_id,alta,estado,seguimientoCada:extra->>seguimientoCada,evaluada:extra->nutri->eval->>at").eq("empresa_id", eid).order("nombre"),
    leerTareas(eid, addD(lunes, -28), addD(lunes, 14)),
    sb.from("mkt_wa_grupos").select("jid", { count: "exact", head: true }).eq("empresa_id", eid).eq("oculto", false).gt("sin_leer", 0).gte("msg_at", pd(addD(hoy, -1)).toISOString()),
  ]);
  for (const r of [eq, ag, ent, cls, grupos]) fallo(r.error);

  const agendas = (ag.data ?? []).map((a) => a.id as string);
  let llamadas: Llamada[] = [];
  if (agendas.length) {
    // Esta semana y la que viene, para saber también quién tiene ya reservado su seguimiento.
    const { data, error } = await sb.from("mkt_citas").select("id,inicio,nombre,email,telefono,meet_url,equipo_id").in("agenda_id", agendas)
      .gte("inicio", pd(lunes).toISOString()).lt("inicio", pd(addD(lunes, 14)).toISOString()).not("estado", "in", FUERA).order("inicio");
    fallo(error);
    llamadas = (data ?? []) as Llamada[];
  }

  const porClienta = new Map<string, TareaAviso[]>();
  for (const t of tareas) {
    const l = porClienta.get(t.cliente_id) ?? [];
    l.push({ type: t.tipo, title: t.titulo, date: t.fecha, done: t.hecha });
    porClienta.set(t.cliente_id, l);
  }
  type Fila = Omit<Clienta, "tareas"> & { estado: string | null };
  const clientas = ((cls.data ?? []) as unknown as Fila[]).filter((c) => c.estado !== "archivado" && c.estado !== "pausado")
    .map((c) => ({ ...c, tareas: porClienta.get(c.id) ?? [] }));
  return {
    entrenadores: (ent.data ?? []) as Entrenador[], clientas, llamadas, hayCalendario: agendas.length > 0, gruposSinLeer: grupos.count ?? 0,
    emailEquipo: Object.fromEntries((eq.data ?? []).filter((p) => p.email).map((p) => [p.id, String(p.email).toLowerCase()])),
    miEmail: u.data.session?.user.email?.toLowerCase() ?? "",
  };
}

/** Mis tareas marcadas entre dos fechas, como fecha|tarea. */
export async function leerHechas(eid: string, uid: string, desde: string, hasta: string): Promise<Set<string>> {
  const { data, error } = await supabase().from("mkt_ent_hechas").select("fecha,tarea").eq("empresa_id", eid).eq("user_id", uid).gte("fecha", desde).lte("fecha", hasta);
  fallo(error);
  return new Set((data ?? []).map((x) => `${x.fecha}|${x.tarea}`));
}
export async function marcar(eid: string, uid: string, fecha: string, tarea: string, hecha: boolean) {
  const t = supabase().from("mkt_ent_hechas");
  const { error } = hecha
    ? await t.upsert({ empresa_id: eid, user_id: uid, fecha, tarea }, { onConflict: "empresa_id,user_id,fecha,tarea", ignoreDuplicates: true })
    : await t.delete().eq("empresa_id", eid).eq("user_id", uid).eq("fecha", fecha).eq("tarea", tarea);
  fallo(error);
}
