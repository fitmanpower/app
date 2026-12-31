// Sesión del equipo: usuario, empresa, rol y configuración de la empresa.
import { supabase } from "@/lib/supabase";
import type { Estado, Listas, PerfilCfg, Rol } from "../tipos";
import { apartadosDe, editablesDe, puedeVer } from "@/configuracion/permisos";
import { leerPuestos } from "@/configuracion/puestos";

export type Sesion = {
  empresaId: string; userId: string; rol: Rol; puesto: string | null; apartados: string[]; /** De esos, los que puede cambiar. */ editables: string[];
  estados: Estado[]; plan: unknown; listas: Listas; perfilCfg: PerfilCfg;
};

export type ResultadoSesion = { tipo: "sin-sesion" } | { tipo: "sin-acceso" } | { tipo: "ok"; sesion: Sesion };

export async function cargarSesion(): Promise<ResultadoSesion> {
  const sb = supabase();
  const { data: ses } = await sb.auth.getSession();
  if (!ses.session) return { tipo: "sin-sesion" };
  const { data: empresas, error } = await sb.rpc("mkt_unirme");
  const empresaId = !error && Array.isArray(empresas) ? (empresas[0] as string | undefined) : undefined;
  if (!empresaId) return { tipo: "sin-acceso" };
  const userId = ses.session.user.id;
  const [{ data: yo }, { data: emp }, puestos] = await Promise.all([
    sb.from("mkt_miembros").select("rol,puesto,apartados").eq("empresa_id", empresaId).eq("user_id", userId).maybeSingle(),
    sb.from("mkt_empresas").select("estados,plan_semana,listas,perfil_cfg").eq("id", empresaId).maybeSingle(),
    leerPuestos(empresaId),
  ]);
  return {
    tipo: "ok",
    sesion: {
      empresaId, userId, rol: (yo?.rol as Rol) ?? "lector", puesto: yo?.puesto ?? null,
      apartados: apartadosDe(yo?.rol ?? "lector", yo?.puesto, yo?.apartados, puestos),
      editables: editablesDe(yo?.rol ?? "lector", yo?.puesto, yo?.apartados, puestos),
      estados: Array.isArray(emp?.estados) ? emp.estados : [],
      plan: emp?.plan_semana ?? [], listas: (emp?.listas as Listas) ?? {}, perfilCfg: (emp?.perfil_cfg as PerfilCfg) ?? {},
    },
  };
}

/** Si puede cambiar cosas en la pantalla de esa ruta. */
export const puedeEditar = (s: Sesion, ruta: string) => s.rol === "admin" || (s.rol === "editor" && puedeVer(s.editables, ruta));

/** Lanza un Error legible a partir de un error de Supabase. */
export function fallo(error: { message: string; code?: string } | null) {
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}
