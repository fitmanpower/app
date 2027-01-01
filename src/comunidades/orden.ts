// Orden de las campañas de Comunidades: a mano (el que se guarda) o por fecha, nombre o miembros (solo para verlas).
type Fila = { id: string; nombre: string; created_at: string; orden?: number | null };
export type Orden = "mio" | "recientes" | "nombre" | "miembros";
export const ORDENES: [Orden, string][] = [["mio", "Mi orden"], ["recientes", "Más recientes"], ["nombre", "Por nombre"], ["miembros", "Más miembros"]];

const recientes = (a: Fila, b: Fila) => b.created_at.localeCompare(a.created_at);
/** En «Mi orden», las que aún no se han colocado (las nuevas) van primero. */
export function ordenar<T extends Fila>(l: T[], orden: Orden = "mio", miembros: (id: string) => number = () => 0): T[] {
  const por: Record<Orden, (a: T, b: T) => number> = {
    mio: (a, b) => (a.orden ?? -1) - (b.orden ?? -1),
    recientes: () => 0,
    nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true, sensitivity: "base" }),
    miembros: (a, b) => miembros(b.id) - miembros(a.id),
  };
  return [...l].sort((a, b) => por[orden](a, b) || recientes(a, b));
}

/** Lleva `id` al sitio de `destino` dentro de las que se ven. Las que no se ven (otra carpeta, archivadas) no se mueven de su sitio. */
export function recolocar(todas: string[], vistas: string[], id: string, destino: string): string[] {
  const de = vistas.indexOf(id), a = vistas.indexOf(destino);
  if (de < 0 || a < 0 || de === a) return todas;
  const nuevas = vistas.filter((x) => x !== id);
  nuevas.splice(a, 0, id);
  const son = new Set(vistas);
  let i = 0;
  return todas.map((x) => (son.has(x) ? nuevas[i++] : x));
}

const plano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Busca sin mirar acentos ni mayúsculas; todas las palabras tienen que estar, en el orden que sea. */
export function coincide(busca: string, ...textos: (string | null | undefined)[]): boolean {
  const t = plano(textos.filter(Boolean).join(" · "));
  return plano(busca).split(/\s+/).filter(Boolean).every((p) => t.includes(p));
}
