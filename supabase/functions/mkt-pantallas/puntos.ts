// Puntos de un feedback que propone la IA: se comprueban contra la transcripción antes de enseñarlos. Sin red ni base de datos (se prueba solo).
export type LineaLl = { s: number; q?: string; t: string };
export type PuntoIA = { s: number; e: number; tipo: "mejorar" | "bien"; titulo: string; dijo: string; texto: string; mejor: string };

/** «12:34» o «1:02:03» o segundos sueltos → segundos. */
export function aSegundos(v: unknown): number | null {
  const t = String(v ?? "").trim().replace(/[[\]]/g, "");
  if (/^\d+(:\d{1,2}){1,2}$/.test(t)) return t.split(":").reduce((a, x) => a * 60 + Number(x), 0);
  return t !== "" && Number.isFinite(Number(t)) ? Math.max(0, Math.round(Number(t))) : null;
}
const palabras = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9ñ]+/).filter((x) => x.length > 2);

/** Línea de la transcripción donde se dice la cita (con las palabras casi iguales); entre varias, la más cercana al minuto que da la IA. */
export function dondeSeDice(cita: string, cerca: number | null, l: LineaLl[]): number {
  const c = palabras(cita);
  if (c.length < 3) return -1;
  let mejor = -1, nota = 0;
  l.forEach((x, i) => {
    const hay = new Set(palabras(x.t + " " + (l[i + 1]?.t ?? ""))), propias = new Set(palabras(x.t));
    const n = c.filter((p) => hay.has(p)).length / c.length + (c.filter((p) => propias.has(p)).length / c.length) * 0.2 - (cerca === null ? 0 : Math.min(0.15, Math.abs(x.s - cerca) / 6000));
    if (n > nota) { nota = n; mejor = i; }
  });
  return nota >= 0.7 ? mejor : -1;
}

/** Lo que devuelve la IA → puntos válidos, en orden y en el momento real de la llamada. Fuera los que caen fuera de la llamada o vienen vacíos. */
export function ajustarPuntos(crudos: unknown, l: LineaLl[], dur: number | null): PuntoIA[] {
  const fin = Math.max(dur ?? 0, l.length ? l[l.length - 1].s + 5 : 0);
  const txt = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const out: PuntoIA[] = [];
  for (const x of (Array.isArray(crudos) ? crudos : []) as (Record<string, unknown> | null)[]) {
    if (!x) continue;
    const titulo = txt(x.titulo, 90), texto = txt(x.texto, 800);
    if (!titulo || !texto) continue;
    const dijo = txt(x.dijo, 300), pedido = aSegundos(x.desde), hasta = aSegundos(x.hasta);
    const i = dondeSeDice(dijo, pedido, l);
    let s: number, e: number;
    if (i >= 0) {
      s = l[i].s;
      const sigue = l[i + 1]?.s ?? s + 15;
      e = hasta !== null && hasta > s && hasta - s <= 90 ? hasta : sigue;
    } else {
      if (pedido === null || pedido > fin) continue;
      s = pedido; e = hasta !== null && hasta > s && hasta - s <= 90 ? hasta : s + 15;
    }
    e = Math.min(fin || e, Math.max(s + 5, e));
    s = Math.max(0, Math.min(s, e));
    // Sin comprobar que se dijo no se enseña como cita literal.
    out.push({ s, e, tipo: x.tipo === "bien" ? "bien" : "mejorar", titulo, dijo: i >= 0 ? dijo : "", texto, mejor: x.tipo === "bien" ? "" : txt(x.mejor, 600) });
  }
  return out.sort((a, b) => a.s - b.s).slice(0, 12);
}
