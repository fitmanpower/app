// OKR del servicio (definidos por Carlos el 30-dic-2026), por coach. La función mkt-metricas guarda cuántas clientas hay en cada caso
// y aquí se calcula el porcentaje con las condiciones que haya elegido el equipo en «Personalizar».
import type { FilaMes } from "./datos";

export type TipoOkr = "entrenos" | "videos" | "peso" | "mano";
export type Okr = {
  id: string; tipo: TipoOkr; t: string; /** Objetivo en tanto por uno. */ meta: number | null;
  /** Días de entreno por semana (entrenos y vídeos). */ dias?: number;
  /** Días con vídeo por semana, y si se miran en el grupo de Soporte o en lo que marca el coach. */ diasVideo?: number; fuente?: "soporte" | "coach";
  /** Kilos por semana, de media en el mes. */ kg?: number;
  /** A mano: qué se mide (p. ej. los ejercicios y pesos mínimos del trimestre). */ nota?: string;
};
/** OKR a mano: por OKR, mes («2026-12») y coach, cuántas cumplen y de cuántas. */
export type Apuntes = Record<string, Record<string, Record<string, [number, number]>>>;
export type Valor = { si: number; de: number } | null;

export const OKR_BASE: Okr[] = [
  { id: "entrenos", tipo: "entrenos", t: "Entrenan 3 días", meta: 0.8, dias: 3 },
  { id: "videos", tipo: "videos", t: "Mandan vídeo los 3 días", meta: 0.8, dias: 3, diasVideo: 3, fuente: "soporte" },
  { id: "fuerza", tipo: "mano", t: "Llegan al peso mínimo", meta: 0.7, nota: "" },
  { id: "peso", tipo: "peso", t: "Pierden 0,5 kg por semana", meta: 0.8, kg: 0.5 },
];
export const TIPOS: { k: TipoOkr; t: string }[] = [
  { k: "entrenos", t: "Días que entrenan" }, { k: "videos", t: "Días que mandan vídeo" }, { k: "peso", t: "Kilos por semana" }, { k: "mano", t: "Se apunta a mano" },
];
export const semanal = (o: Okr) => o.tipo === "entrenos" || o.tipo === "videos";

const DIA = 86400000;
const n = (f: string) => Date.parse(f + "T00:00:00Z") / DIA;
const iso = (d: number) => new Date(d * DIA).toISOString().slice(0, 10);
/** Mes que se revisa en la reunión del jueves siguiente a esa semana: el último terminado. */
export const mesDe = (semana: string) => iso(n(iso(n(semana) + 10).slice(0, 7) + "-01") - 1).slice(0, 7);
export const domingo = (semana: string) => iso(n(semana) + 6);
/** Semanas guardadas, de la más nueva a la más antigua. */
export const semanasDe = (filas: FilaMes[]) => [...new Set(filas.filter((f) => f.dim.startsWith("sem:")).map((f) => f.dim.slice(4, 14)))].sort().reverse();
export const coachesDe = (filas: FilaMes[], apuntes: Apuntes = {}) => [...new Set([
  ...filas.map((f) => f.dim.split("|coach:")[1]).filter(Boolean),
  ...Object.values(apuntes).flatMap((m) => Object.values(m).flatMap((c) => Object.keys(c))),
])].sort((a, b) => a.localeCompare(b, "es"));

/** Cuántas cumplen y de cuántas, en una semana (o en su mes), para un coach o todo el equipo («»). */
export function valor(o: Okr, filas: FilaMes[], semana: string, coach: string, apuntes: Apuntes = {}): Valor {
  const mes = mesDe(semana);
  if (o.tipo === "mano") {
    const xs = Object.entries(apuntes[o.id]?.[mes] ?? {}).filter(([c]) => !coach || c === coach).map(([, x]) => x);
    const r = xs.reduce((a, [si, de]) => ({ si: a.si + si, de: a.de + de }), { si: 0, de: 0 });
    return r.de ? r : null;
  }
  const dim = (o.tipo === "peso" ? "mes" : "sem:" + semana) + (coach ? "|coach:" + coach : "");
  const pre = o.tipo === "peso" ? "okr_kg_" : o.tipo === "entrenos" ? "okr_dias_" : o.fuente === "coach" ? "okr_marca_" : "okr_soporte_";
  const r = { si: 0, de: 0 };
  for (const f of filas) {
    if (f.dim !== dim || !f.metrica.startsWith(pre)) continue;
    if (o.tipo === "peso" && `${f.anio}-${String(f.mes).padStart(2, "0")}` !== mes) continue;
    const [a, b] = f.metrica.slice(pre.length).split("_").map(Number), v = Number(f.valor);
    if (o.tipo === "videos" && a < (o.dias ?? 3)) continue; // solo cuentan las que sí entrenan esos días
    r.de += v;
    if (o.tipo === "peso" ? a >= Math.round((o.kg ?? 0.5) * 10) : o.tipo === "entrenos" ? a >= (o.dias ?? 3) : b >= (o.diasVideo ?? 3)) r.si += v;
  }
  return r.de ? r : null;
}

/** Clientas de cada coach que llevan 3 meses o más en el programa: las que cuentan en el OKR de fuerza de ese mes. */
export const tresMeses = (filas: FilaMes[], mes: string, coach: string) =>
  Number(filas.find((f) => f.metrica === "okr_3meses" && f.dim === "mes|coach:" + coach && `${f.anio}-${String(f.mes).padStart(2, "0")}` === mes)?.valor ?? 0);

/** Cómo se cuenta, en una frase. */
export function explica(o: Okr): string {
  const d = (x = 3) => `${x} ${x === 1 ? "día" : "días"} o más`;
  if (o.tipo === "entrenos") return `Entrenan ${d(o.dias)} a la semana ÷ clientas que entrenan con nosotros. Cuenta los entrenos que completan en la app; de las que aún no la usan, los que marca el coach en la app anterior`;
  if (o.tipo === "videos") return `Mandan vídeo ${d(o.diasVideo)} ${o.fuente === "coach" ? "(según lo que marca el coach)" : "a su grupo de Soporte"} ÷ las que entrenan ${d(o.dias)}`;
  if (o.tipo === "peso") return `Pierden ${(o.kg ?? 0.5).toLocaleString("es-ES")} kg o más por semana, de media en las últimas 4 semanas del mes ÷ clientas con peso al principio y al final`;
  return (o.nota ? o.nota + ". " : "") + "Se apunta a mano a principio de cada mes, por coach" + (o.id === "fuerza" ? " ÷ clientas que llevan 3 meses o más en el programa" : "");
}
