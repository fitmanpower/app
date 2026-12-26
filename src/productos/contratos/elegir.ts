// Qué plantilla toca en cada venta. Sin dependencias: se prueba con node (contrato.test.ts).
export type PlantillaElegible = { id: string; nombre: string; productos: string[]; garantia?: boolean | null; /** Las del equipo no salen en las ventas. */ para?: string };
export type Opcion = { id: string; t: string };

/** Entre qué contratos hay que elegir para ese producto. Si solo queda uno, no hace falta preguntar. */
export function opcionesPara(todas: PlantillaElegible[], producto: string | null | undefined): Opcion[] {
  const ps = todas.filter((p) => p.para !== "equipo");
  const suyas = producto ? ps.filter((p) => p.productos.includes(producto)) : [], libres = ps.filter((p) => !p.productos.length);
  const nombre = (p: PlantillaElegible): Opcion => ({ id: p.id, t: p.nombre });
  // La propia del producto manda, si no es «con» ni «sin».
  const propia = suyas.find((p) => p.garantia == null);
  if (propia) return [nombre(propia)];
  const de = (g: boolean) => suyas.find((p) => p.garantia === g) ?? libres.find((p) => p.garantia === g), con = de(true), sin = de(false);
  if (con && sin) return [{ id: con.id, t: "Con garantía" }, { id: sin.id, t: "Sin garantía" }, ...(suyas.length ? [] : libres.filter((p) => p.garantia == null).map(nombre))];
  return (suyas.length ? suyas : libres.length ? libres : ps).map(nombre);
}
/** Enlace para mandárselo por WhatsApp. Un móvil español sin prefijo lleva el 34. */
export function enlaceWhatsApp(telefono: string | null | undefined, texto: string): string {
  const n = (telefono ?? "").replace(/\D/g, "").replace(/^00/, ""), num = /^[67]\d{8}$/.test(n) ? "34" + n : n;
  return `https://wa.me/${num.length >= 10 ? num : ""}?text=${encodeURIComponent(texto)}`;
}
