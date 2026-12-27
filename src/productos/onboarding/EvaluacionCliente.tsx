"use client";
// Evaluación inicial desde el enlace del cliente. Lo que va escribiendo se queda en su móvil hasta que la envía: con el enlace no se puede volver a leer.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useRef, useState } from "react";
import { SECCIONES_EV } from "@/clientes/nutri/estado";
import { Alimentos } from "@/clientes/nutri/Evaluacion";

const vacia = (v: any) => v == null || (Array.isArray(v) ? !v.length : !String(v).trim());
export function EvaluacionCliente({ clave, datos, enviar }: { /** Para guardar el borrador. */ clave: string; datos: { nombre: string; email: string; tel: string }; enviar: (a: Record<string, unknown>) => Promise<void> }) {
  const k = "fmp-onb-ev-" + clave;
  const [a, setA] = useState<Record<string, any>>(() => { let g = {}; try { g = JSON.parse(localStorage.getItem(k) ?? "{}"); } catch { /* sin almacenamiento */ } return { ...datos, ...g }; });
  const [n, setN] = useState(() => { try { return Math.min(SECCIONES_EV.length - 1, Number(localStorage.getItem(k + "-n")) || 0); } catch { return 0; } }), [falta, setFalta] = useState<string[]>([]), [error, setError] = useState<string | null>(null), [yendo, setYendo] = useState(false);
  const caja = useRef<HTMLDivElement>(null), s = SECCIONES_EV[n], ult = n === SECCIONES_EV.length - 1;
  const set = (id: string, v: any) => { const x = { ...a, [id]: v }; setA(x); setFalta((f) => f.filter((y) => y !== id)); try { localStorage.setItem(k, JSON.stringify(x)); } catch { /* */ } };
  const ir = (i: number) => { setN(i); try { localStorage.setItem(k + "-n", String(i)); } catch { /* */ } setFalta([]); setError(null); caja.current?.scrollIntoView({ behavior: "smooth" }); };
  const seguir = async () => {
    const f = s.preguntas.filter((q) => q.obligatoria && vacia(a[q.id]) && !(q.id === "peso" && a.afecta === "Sí")).map((q) => q.id as string);
    if (f.length) { setFalta(f); setError(f.length === 1 ? "Falta una pregunta por contestar." : `Faltan ${f.length} preguntas por contestar.`); caja.current?.querySelector(`[data-q="${f[0]}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (!ult) return ir(n + 1);
    setYendo(true); setError(null);
    try { await enviar(a); try { localStorage.removeItem(k); localStorage.removeItem(k + "-n"); } catch { /* */ } } catch (e) { setError((e as Error).message); setYendo(false); }
  };
  return (
    <div className="ob-ev" ref={caja}>
      <div className="ob-barra" aria-hidden="true"><i style={{ width: `${((n + 1) / SECCIONES_EV.length) * 100}%` }} /></div>
      <p className="cf-peq">Parte {n + 1} de {SECCIONES_EV.length}</p><h3>{s.titulo}</h3>{s.intro && <p className="cf-peq">{s.intro}</p>}
      {s.preguntas.map((q) => { const v = a[q.id], arr: string[] = Array.isArray(v) ? v : [], larga = q.tipo === "radio" || q.tipo === "check" || q.tipo === "foods"; return (
        <fieldset key={q.id} data-q={q.id} className={falta.includes(q.id) ? "falta" : ""}><legend>{q.texto}{q.obligatoria && " *"}</legend>{q.ayuda && <p className="cf-peq">{q.ayuda}</p>}
          {q.tipo === "radio" ? <div className="ops">{q.opciones.map((o: string) => <label key={o}><input type="radio" name={q.id} checked={v === o} onChange={() => set(q.id, o)} />{o}</label>)}</div>
            : q.tipo === "check" ? <div className="ops">{q.opciones.map((o: string) => <label key={o}><input type="checkbox" checked={arr.includes(o)} onChange={(e) => set(q.id, e.target.checked ? [...arr, o] : arr.filter((y) => y !== o))} />{o}</label>)}</div>
              : q.tipo === "foods" ? <Alimentos grupo={q.grupo} val={arr} cambiar={(x) => set(q.id, x)} />
                : q.tipo === "area" ? <textarea rows={3} aria-label={q.texto} value={v ?? ""} onChange={(e) => set(q.id, e.target.value)} />
                  : !larga && <input type={q.tipo === "number" ? "number" : q.tipo === "date" ? "date" : "text"} step="any" inputMode={q.tipo === "number" ? "decimal" : undefined} aria-label={q.texto} value={v ?? ""} onChange={(e) => set(q.id, e.target.value)} />}
        </fieldset>); })}
      {error && <p className="cf-error" role="alert">{error}</p>}
      <div className="og-nav">{n ? <button type="button" className="cf-sec" disabled={yendo} onClick={() => ir(n - 1)}>‹ Atrás</button> : <span />}<button type="button" className="cf-boton" disabled={yendo} onClick={() => void seguir()}>{yendo ? "Enviando…" : ult ? "Enviar mi evaluación" : "Siguiente"}</button></div>
    </div>
  );
}
