// Lógica de la pestaña Stories: las stories de cada día forman la secuencia que ve la gente, en orden de publicación.
import type { Story } from "../datos/stories";

const DIA = 86_400_000;
export type StoryF = {
  s: Story; views: number | null; alcance: number | null; respuestas: number | null;
  /** Views de esta story ÷ views de la primera del día. */
  retencion: number | null;
  /** Cuándo desaparece (24 h después de publicarse) y si el último dato es de los 30 min antes de desaparecer. */
  caduca: number; final: boolean;
};
export type Dia = {
  k: string; fecha: number; stories: StoryF[];
  /** Alcance de la secuencia = el mayor alcance de sus stories (no se suman: es casi la misma gente). */
  alcance: number | null;
  viewsPrimera: number | null; viewsUltima: number | null;
  /** Views de la última ÷ views de la primera: cuántos de los que empiezan llegan al final. */
  retencion: number | null;
  respuestas: number;
  /** Respuestas ÷ views de la primera story (las personas que empiezan la secuencia). */
  pctResp: number | null;
  /** Ninguna story del día sigue publicada: los datos ya son los finales. */
  cerrado: boolean;
};

const claveDia = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export function dias(ss: Story[], desde: number, hasta: number, ahora: number): Dia[] {
  const g = new Map<string, Story[]>();
  for (const s of ss) {
    const t = Date.parse(s.publicado);
    if (t < desde || t >= hasta) continue;
    const k = claveDia(t);
    g.set(k, [...(g.get(k) ?? []), s]);
  }
  return [...g].map(([k, xs]) => {
    xs.sort((a, b) => Date.parse(a.publicado) - Date.parse(b.publicado));
    const v0 = xs[0].visualizaciones ?? null;
    const stories: StoryF[] = xs.map((s) => {
      const caduca = Date.parse(s.publicado) + DIA, act = s.actualizado ? Date.parse(s.actualizado) : 0;
      return {
        s, views: s.visualizaciones, alcance: s.alcance, respuestas: s.metricas?.replies ?? null,
        retencion: v0 && s.visualizaciones != null ? s.visualizaciones / v0 : null, caduca, final: act >= caduca - 30 * 60_000,
      };
    });
    const ult = xs[xs.length - 1].visualizaciones ?? null;
    const al = stories.map((x) => x.alcance).filter((x): x is number => x != null);
    const respuestas = stories.reduce((s, x) => s + (x.respuestas ?? 0), 0);
    return {
      k, fecha: Date.parse(xs[0].publicado), stories, alcance: al.length ? Math.max(...al) : null, viewsPrimera: v0, viewsUltima: ult,
      retencion: v0 && ult != null && xs.length > 1 ? ult / v0 : null, respuestas, pctResp: v0 ? respuestas / v0 : null,
      cerrado: stories.every((x) => x.caduca <= ahora),
    };
  });
}

/** Media de los días cerrados (con datos finales), para colorear y como fila de abajo. */
export function mediaDias(ds: Dia[]) {
  const c = ds.filter((d) => d.cerrado);
  const m = (f: (d: Dia) => number | null) => { const v = c.map(f).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  return { n: c.length, alcance: m((d) => d.alcance), retencion: m((d) => d.retencion), respuestas: m((d) => d.respuestas), pctResp: m((d) => d.pctResp), stories: m((d) => d.stories.length) };
}
