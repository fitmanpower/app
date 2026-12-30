// Los coaches salen del equipo general de la app (mkt_equipo): se dan de alta en Configuración › Usuarios.
type Miembro = { id: string; name?: unknown; active?: unknown; roles?: unknown };

/** Opciones para asignar coach: los que están activos y, aunque ya no lo esté, el que tiene ahora. */
export const coaches = (equipo: Miembro[], actual?: unknown): [string, string][] => equipo
  .filter((t) => t.id === actual || (t.active !== false && Array.isArray(t.roles) && t.roles.includes("coach")))
  .map((t) => [t.id, String(t.name ?? "")] as [string, string])
  .sort((a, b) => a[1].localeCompare(b[1], "es"));
