"use client";
// Reacciones con emoji en un segundo del vídeo (como en Loom): botones bajo el vídeo, el recuento y una línea de tiempo
// con cada reacción en su punto (al pulsarla, el vídeo salta ahí). Se guardan en mkt_pan_comentarios con «emoji» y sin texto.
import { mmss } from "./datos";

export const EMOJIS = ["👍", "❤️", "😂", "😮", "👏", "🔥", "🙌", "🤔"];
export type Reaccion = { id: string; emoji?: string | null; s: number | null; nombre: string | null };

export function Reacciones({ lista, duracion, onEmoji, ir, enviando }: {
  lista: Reaccion[]; duracion: number | null; onEmoji: (e: string) => void; ir: (s: number) => void; enviando?: boolean;
}) {
  const rs = lista.filter((r) => r.emoji);
  const cuenta = EMOJIS.map((e) => [e, rs.filter((r) => r.emoji === e).length] as const).filter(([, n]) => n > 0);
  const dur = duracion && duracion > 0 ? duracion : Math.max(1, ...rs.map((r) => Number(r.s ?? 0)));
  return (
    <div className="pan-reac">
      <div className="pan-reac-fila">
        <span className="pan-reac-btns" role="group" aria-label="Reaccionar en este punto del vídeo">
          {EMOJIS.map((e) => <button key={e} type="button" disabled={enviando} title="Reaccionar en este punto del vídeo" onClick={() => onEmoji(e)}>{e}</button>)}
        </span>
        {!!cuenta.length && <span className="pan-reac-cuenta">{cuenta.map(([e, n]) => <span key={e}>{e} {n}</span>)}</span>}
      </div>
      {!!rs.length && (
        <div className="pan-reac-linea" aria-label="Reacciones a lo largo del vídeo">
          {rs.filter((r) => r.s != null).map((r) => (
            <button key={r.id} type="button" style={{ left: `${Math.min(100, (Number(r.s) / dur) * 100)}%` }} title={`${r.nombre ?? "Alguien"} · ${mmss(Number(r.s))}`} onClick={() => ir(Number(r.s))}>{r.emoji}</button>
          ))}
        </div>
      )}
    </div>
  );
}
