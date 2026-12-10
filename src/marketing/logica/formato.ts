// Formato de números, porcentajes y fechas en español.

export function igNum(n: number | null | undefined): string {
  if (n == null || !isFinite(Number(n))) return "—";
  const v = Number(n);
  if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(".", ",") + " M";
  if (v >= 1e4) return Math.round(v / 1e3) + " mil";
  return Math.round(v).toLocaleString("es-ES");
}

export function fPct(v: number | null | undefined): string {
  if (v == null || !isFinite(v)) return "—";
  const x = v * 100;
  return (x > 0 && x < 0.1 ? x.toFixed(3) : x > 0 && x < 1 ? x.toFixed(2) : x > 0 && x < 10 ? x.toFixed(1) : String(Math.round(x))).replace(".", ",") + " %";
}

export const euros = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** Solo URLs https sin caracteres raros (para imágenes y enlaces que vienen de fuera). */
export const urlSegura = (u: unknown) => (typeof u === "string" && /^https:\/\/[^\s"'<>]+$/i.test(u.trim()) ? u.trim() : "");

export const diaCorto = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
