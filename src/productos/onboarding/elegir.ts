// Qué onboarding le toca a un producto.
type P = { id: string; productos: string[]; activa: boolean };
/** Los que empiezan solos al cerrar la venta. */
export const activasDe = <T extends P>(ps: T[], producto: string | null): T[] => (producto ? ps.filter((p) => p.activa && p.productos.includes(producto)) : []);
/** Para crear solo el grupo en una reserva, que siempre lo pide el closer: el activo o, si no hay, el que tenga ese producto. */
export const plantillaReserva = <T extends P>(ps: T[], producto: string | null): T | null => activasDe(ps, producto)[0] ?? ps.find((p) => !!producto && p.productos.includes(producto)) ?? null;
