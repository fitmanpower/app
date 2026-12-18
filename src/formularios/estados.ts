// Clasificación de las respuestas de cada formulario (estados). Cada formulario tiene la suya:
// no se clasifica igual una selección de personal que un formulario de clientes o uno interno del equipo.
// rol «inicial» = donde entra cada respuesta nueva; rol «descarte» = donde van las que eliminan las reglas (opcional).

export type Color = "gris" | "verde" | "rojo" | "amarillo" | "azul" | "morado";
export type EstadoDef = { k: string; t: string; color: Color; rol?: "inicial" | "descarte" };

export const COLORES: { k: Color; t: string }[] = [
  { k: "gris", t: "Gris" }, { k: "verde", t: "Verde" }, { k: "amarillo", t: "Amarillo" },
  { k: "azul", t: "Azul" }, { k: "morado", t: "Morado" }, { k: "rojo", t: "Rojo" },
];

const e = (k: string, t: string, color: Color, rol?: EstadoDef["rol"]): EstadoDef => ({ k, t, color, ...(rol ? { rol } : {}) });

/** Clasificación de partida según el tipo de formulario (luego se cambia a mano en cada uno). */
export const PRESETS: Record<string, EstadoDef[]> = {
  contratacion: [e("pendiente", "Pendiente", "gris", "inicial"), e("preseleccionado", "Preseleccionado", "verde"), e("entrevista", "Entrevista", "azul"), e("contratado", "Contratado", "amarillo"), e("eliminado", "Descartado", "rojo", "descarte")],
  cualificacion: [e("pendiente", "Nuevo", "gris", "inicial"), e("cualificado", "Cualificado", "verde"), e("agendado", "Llamada agendada", "azul"), e("cliente", "Cliente", "amarillo"), e("eliminado", "No cualificado", "rojo", "descarte")],
  lead_magnet: [e("pendiente", "Nuevo", "gris", "inicial"), e("contactado", "Contactado", "azul"), e("cliente", "Cliente", "verde"), e("eliminado", "No encaja", "rojo", "descarte")],
  satisfaccion: [e("pendiente", "Nueva", "gris", "inicial"), e("revisada", "Revisada", "verde"), e("accion", "Requiere acción", "rojo"), e("testimonio", "Testimonio", "amarillo")],
  clientes: [e("pendiente", "Nueva", "gris", "inicial"), e("revisada", "Revisada", "verde"), e("atencion", "Necesita atención", "rojo")],
  interno: [e("pendiente", "Nueva", "gris", "inicial"), e("estudio", "En estudio", "azul"), e("aprobada", "Aprobada", "amarillo"), e("hecha", "Hecha", "verde"), e("eliminado", "Descartada", "rojo", "descarte")],
  eventos: [e("pendiente", "Inscrita", "gris", "inicial"), e("confirmada", "Confirmada", "azul"), e("asistio", "Asistió", "verde"), e("no_asistio", "No asistió", "rojo")],
  otro: [e("pendiente", "Pendiente", "gris", "inicial"), e("preseleccionado", "Revisado", "verde"), e("eliminado", "Descartado", "rojo", "descarte")],
};

/** Clave interna a partir del nombre («En entrevista» → «en-entrevista»). */
export const claveEstado = (t: string, usadas: string[] = []) => {
  const base = t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "estado";
  let k = base;
  for (let i = 2; usadas.includes(k); i++) k = `${base}-${i}`;
  return k;
};

/** Clasificación válida de un formulario: la suya, o la de su tipo si no tiene; siempre con un único estado inicial. */
export function estadosDe(f: { estados?: EstadoDef[] | null; tipo?: string | null }): EstadoDef[] {
  const propios = Array.isArray(f.estados) ? f.estados.filter((x) => x && typeof x.k === "string" && x.k && typeof x.t === "string") : [];
  const lista = (propios.length ? propios : PRESETS[f.tipo ?? "otro"] ?? PRESETS.otro).map((x) => ({ ...x }));
  const ini = lista.findIndex((x) => x.rol === "inicial");
  lista.forEach((x, i) => { if (x.rol === "inicial" && i !== ini) delete x.rol; });
  if (ini < 0) lista[0] = { ...lista[0], rol: "inicial" };
  let desc = false;
  for (const x of lista) { if (x.rol === "descarte") { if (desc) delete x.rol; desc = true; } }
  return lista;
}

export const inicialDe = (l: EstadoDef[]) => l.find((x) => x.rol === "inicial")?.k ?? l[0]?.k ?? "pendiente";
export const descarteDe = (l: EstadoDef[]) => l.find((x) => x.rol === "descarte")?.k ?? null;
/** Estado tal como se muestra; si la respuesta tiene uno que ya no existe en la clasificación, sale en gris con su clave. */
export const verEstado = (l: EstadoDef[], k: string): EstadoDef => l.find((x) => x.k === k) ?? { k, t: k, color: "gris" };
