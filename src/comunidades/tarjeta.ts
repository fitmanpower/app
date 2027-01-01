// Porcentajes de la tarjeta de una campaña (lista de Comunidades). Son proporciones (0,5 = 50 %); null = no se puede calcular.
type Cifras = { clics: number; entradas: number; bajas: number; iniciales: number };
/**
 * entran: de los que pulsan el enlace, cuántos entran en el grupo. Si entran más que clics hay (les añaden o llegan por otra
 * invitación), el porcentaje no dice nada del enlace: null.
 * salen: de todos los que han estado (los que ya estaban y los que entraron), cuántos se han ido.
 */
export function porcentajes(m: Cifras | undefined): { entran: number | null; salen: number | null } {
  if (!m) return { entran: null, salen: null };
  const han = m.entradas + m.iniciales;
  return { entran: m.clics > 0 && m.entradas <= m.clics ? m.entradas / m.clics : null, salen: han > 0 && m.bajas <= han ? m.bajas / han : null };
}
