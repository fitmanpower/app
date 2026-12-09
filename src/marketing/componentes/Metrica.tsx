// Tarjeta de métrica con valor, flecha, porcentaje frente al periodo anterior y color de semáforo.
import { fPct, igNum } from "../logica/formato";
import { semaforo, variacion } from "../logica/perfil";

type Props = { titulo: string; cur: number | null; prev: number | null; pct?: boolean; sub?: string; noDisponible?: string; dias: number };

export function Metrica({ titulo, cur, prev, pct, sub, noDisponible, dias }: Props) {
  if (noDisponible)
    return <div className="pm gris"><span>{titulo}</span><b>—</b><small>{noDisponible}</small></div>;
  const k = semaforo(cur, prev), dif = variacion(cur, prev);
  return (
    <div className={`pm ${k}${pct ? " pc" : ""}`}>
      <span>{titulo}</span>
      <b>{cur == null ? "—" : pct ? fPct(cur) : igNum(cur)}{dif != null && <i className="ar">{dif >= 0 ? "▲" : "▼"}</i>}</b>
      {sub && <small>{sub}</small>}
      <small className="vs">{dif != null ? `${dif >= 0 ? "+" : ""}${dif} % vs los ${dias} días anteriores` : cur == null ? "Sin datos" : "Sin datos del periodo anterior"}</small>
    </div>
  );
}

/** Número pequeño con color (zonas del perfil y bolitas). */
export function Bola({ cur, prev, pct, icono, titulo, activa, onClick, flecha }: {
  cur: number | null; prev: number | null; pct?: boolean; icono?: string; titulo: string; activa?: boolean; onClick?: () => void; flecha?: boolean;
}) {
  const k = semaforo(cur, prev), txt = cur == null ? "—" : pct ? fPct(cur) : igNum(cur);
  return (
    <button type="button" className={`zc ${k}${icono ? " zb" : ""}${activa ? " on" : ""}`} title={`${titulo}: ${txt}`} onClick={onClick}>
      {icono && <small>{icono}</small>}{txt}{flecha && cur != null && prev ? (cur >= prev ? " ▲" : " ▼") : ""}
    </button>
  );
}
