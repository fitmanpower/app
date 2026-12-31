// Feedback punto a punto sobre la llamada entera: cómo se recorren los puntos. Sin React ni base de datos (se prueba solo).
export type Clip = { ruta: string; mime: string; seg: number; audio?: boolean };
export type Punto = {
  id: string; /** Trozo de la llamada (segundos). */ s: number; e: number; tipo: "mejorar" | "bien";
  titulo: string; dijo?: string; texto: string; mejor?: string; clip?: Clip | null; /** Propuesto por la IA. */ ia?: boolean;
};
export const enOrden = (ps: Punto[]) => [...ps].sort((a, b) => a.s - b.s || a.e - b.e);
export const cuenta = (ps: Punto[]) => ({ mejorar: ps.filter((p) => p.tipo === "mejorar").length, bien: ps.filter((p) => p.tipo === "bien").length });
export const vacio = (p: Punto) => !p.titulo.trim() && !p.texto.trim() && !(p.mejor ?? "").trim() && !p.clip;

/** Punto nuevo en el segundo en el que está la llamada: recoge lo que se acaba de oír. */
export function puntoEn(ahora: number, id: string, atras = 15): Punto {
  const e = Math.max(1, Math.round(ahora));
  return { id, s: Math.max(0, e - atras), e, tipo: "mejorar", titulo: "", texto: "", mejor: "" };
}
/** Mover el principio o el final de un punto sin que se crucen. */
export function moverPunto(p: Punto, c: { s?: number; e?: number }): Punto {
  let s = Math.max(0, Math.round(c.s ?? p.s)), e = Math.max(1, Math.round(c.e ?? p.e));
  if (e <= s) { if (c.s !== undefined) e = s + 5; else s = Math.max(0, e - 5); }
  return { ...p, s, e };
}
/** Punto en el que hay que parar la llamada al pasar de `antes` a `ahora` (el final de su trozo). Un salto en el vídeo no para. */
export function paraEn(ps: Punto[], antes: number, ahora: number): Punto | null {
  if (ahora <= antes || ahora - antes > 2) return null;
  return enOrden(ps).sort((a, b) => a.e - b.e).find((p) => p.e > antes && p.e <= ahora) ?? null;
}
/** Siguiente punto que también acaba en ese mismo segundo (dos correcciones de un mismo momento). */
export const otroEnElMismo = (ps: Punto[], p: Punto): Punto | null => {
  const l = enOrden(ps).sort((a, b) => a.e - b.e), i = l.findIndex((x) => x.id === p.id);
  return i >= 0 && l[i + 1] && Math.abs(l[i + 1].e - p.e) < 0.5 ? l[i + 1] : null;
};
/** Dónde va cada número en la barra de la llamada (en %), separándolos lo justo para que no se tapen cuando hay dos seguidos. */
export function repartir(ps: Punto[], total: number, hueco = 4): number[] {
  const x = ps.map((p) => Math.min(100, Math.max(0, (p.s / Math.max(1, total)) * 100)));
  for (let i = 1; i < x.length; i++) x[i] = Math.max(x[i], x[i - 1] + hueco);
  for (let i = x.length - 1, tope = 100; i >= 0 && x[i] > tope; i--, tope -= hueco) x[i] = Math.max(0, tope);
  return x;
}
