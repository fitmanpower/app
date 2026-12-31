export type Esquina = "abajo-izquierda" | "abajo-derecha" | "arriba-derecha" | "arriba-izquierda";
export const ESQUINAS: Esquina[] = ["abajo-izquierda", "abajo-derecha", "arriba-derecha", "arriba-izquierda"];
/** Dónde va la bolita de la cámara en un vídeo de W×H. Sin nada de fuera: también se copia dentro del worker que compone el vídeo. */
export function huecoCamara(W: number, H: number, esquina: Esquina): { x: number; y: number; d: number } {
  const d = Math.round(Math.min(W, H) * 0.24), m = Math.round(Math.min(W, H) * 0.03);
  return { d, x: esquina.endsWith("izquierda") ? m : W - d - m, y: esquina.startsWith("arriba") ? m : H - d - m };
}
