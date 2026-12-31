// Enlace entre un usuario de la app (Configuración › Usuarios) y su ficha del equipo (mkt_equipo).
import type { Persona } from "./logica";
import type { Funcion } from "@/configuracion/permisos";

const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Qué guardar en el equipo para ese usuario. Se busca por email y, si no, por nombre entre las fichas que aún no tienen email. */
export function fichaDeUsuario(equipo: Pick<Persona, "id" | "nombre" | "email" | "roles">[], u: { email: string; nombre: string; funcion: Funcion | null }): Partial<Persona> | null {
  const email = u.email.trim().toLowerCase(), nombre = u.nombre.trim().replace(/\s+/g, " ");
  if (!email || !nombre) return null;
  const rol = u.funcion;
  const iguales = equipo.filter((p) => !p.email?.trim() && norm(p.nombre) === norm(nombre));
  const p = equipo.find((x) => x.email?.trim().toLowerCase() === email) ?? (iguales.length === 1 ? iguales[0] : undefined);
  if (!p) return { nombre, email, roles: rol ? [rol] : [], orden: equipo.length };
  return {
    id: p.id, nombre, ...(p.email?.trim() ? {} : { email }),
    ...(rol && !p.roles.includes(rol) ? { roles: [...p.roles, rol] } : {}),
    // Un coach dado de baja en los calendarios vuelve a contar: si no, no recibiría a sus clientas.
    ...(rol === "coach" ? { activo: true } : {}),
  };
}
