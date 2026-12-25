const NF = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
/** Importe con céntimos, como en el Sheet. */
export const euros = (v: number | null | undefined) => (v == null ? "" : NF.format(Math.abs(v) < 0.005 ? 0 : v) + " €");
/** 2026-12-05 → 05/12/2026 */
export const dia = (f: string | null) => (f ? f.split("-").reverse().join("/") : "");
