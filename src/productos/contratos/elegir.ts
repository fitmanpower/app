// Qué plantilla toca en cada venta. Sin dependencias: se prueba con node (contrato.test.ts).
export type PlantillaElegible = { id: string; nombre: string; productos: string[]; /** Las del equipo no salen en las ventas. */ para?: string };

/** Los contratos vinculados a ese producto. Con uno solo no hay nada que preguntar. */
export function contratosDe<T extends PlantillaElegible>(todas: T[], producto: string | null | undefined): T[] {
  return producto ? todas.filter((p) => p.para !== "equipo" && p.productos.includes(producto)) : [];
}
/** Enlace para mandárselo por WhatsApp. Un móvil español sin prefijo lleva el 34. */
export function enlaceWhatsApp(telefono: string | null | undefined, texto: string): string {
  const n = (telefono ?? "").replace(/\D/g, "").replace(/^00/, ""), num = /^[67]\d{8}$/.test(n) ? "34" + n : n;
  return `https://wa.me/${num.length >= 10 ? num : ""}?text=${encodeURIComponent(texto)}`;
}
