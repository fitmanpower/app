"use client";
// Plantilla semanal en texto libre: qué se publica cada día. El calendario marca los huecos sin pieza.
import { useEffect, useRef, useState } from "react";
import { useMarketing } from "../../Contexto";
import { guardarPlan } from "../../datos/config";
import { DIAS, coberturaPlan, planVacio, sugerirPlan, type Plan } from "../../logica/contenido";

export function Plantilla({ plan, onPlan, dias, etiqueta, ctas }: { plan: Plan; onPlan: (p: Plan) => void; dias: string[]; etiqueta: string; ctas: string[] }) {
  const { sesion, editor, lista, L, actualizarSesion } = useMarketing();
  const [msg, setMsg] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [abierta, setAbierta] = useState(() => typeof window === "undefined" || localStorage.getItem("fmpPlanT") !== "0");
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);

  function cambiar(p: Plan) {
    onPlan(p);
    if (!editor) return;
    setMsg("Guardando…");
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(async () => {
      try { await guardarPlan(sesion.empresaId, p); actualizarSesion({ plan: p }); setMsg("Guardado."); }
      catch (e) { setMsg("No se pudo guardar: " + (e as Error).message); }
    }, 700);
  }
  const celda = (k: string, v: string) => { const c = { ...plan.celdas }; if (v.trim()) c[k] = v; else delete c[k]; cambiar({ ...plan, celdas: c }); };
  const quitarFila = (f: number) => {
    const c: Record<string, string> = {};
    for (const [k, v] of Object.entries(plan.celdas)) { const [r, d] = k.split("-").map(Number); if (r < f) c[k] = v; else if (r > f) c[r - 1 + "-" + d] = v; }
    cambiar({ filas: plan.filas.filter((_, i) => i !== f), celdas: c });
  };
  function sugerir() {
    const sg = sugerirPlan(lista, L.ideas);
    if (!sg.filas.length) { setMsg("No hay suficientes publicaciones recientes."); return; }
    if (!planVacio(plan) && !confirmar) { setConfirmar(true); setMsg("Esto sustituye la plantilla actual. Pulsa otra vez para confirmar."); return; }
    setConfirmar(false);
    cambiar(sg);
  }

  let resumen: React.ReactNode;
  if (planVacio(plan)) resumen = <span className="meta">Escribe qué publicas cada día y el calendario te marcará los huecos libres.</span>;
  else {
    const cv = coberturaPlan(plan, dias, lista.filter((p) => p.estado !== "Descartado"), ctas, L.ideas);
    resumen = cv.tot ? (cv.fal ? <span className="pill bad">{cv.fal} de {cv.tot} huecos sin pieza {etiqueta}</span> : <span className="pill good">✓ Plantilla cubierta {etiqueta}</span>) : null;
  }

  return (
    <div className="plant">
      <details open={abierta} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setAbierta(o); try { localStorage.setItem("fmpPlanT", o ? "1" : "0"); } catch {} }}>
        <summary><b>Plantilla semanal</b> <span className="st">{resumen}</span></summary>
        <div className="scroll">
          <table className="ptab">
            <thead><tr><th />{DIAS.map((d) => <th key={d}>{d}</th>)}</tr></thead>
            <tbody>
              {plan.filas.map((n, f) => (
                <tr key={f}>
                  <th>
                    <input className="rn" value={n} placeholder="Fila" disabled={!editor} onChange={(e) => cambiar({ ...plan, filas: plan.filas.map((x, i) => (i === f ? e.target.value : x)) })} />
                    {editor && <button type="button" className="x" aria-label="Quitar fila" onClick={() => quitarFila(f)}>✕</button>}
                  </th>
                  {DIAS.map((_, d) => (
                    <td key={d}><textarea rows={2} placeholder="—" disabled={!editor} value={plan.celdas[f + "-" + d] || ""} onChange={(e) => celda(f + "-" + d, e.target.value)} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="bar" style={{ marginTop: 8 }}>
          {editor && <>
            <button className="btn" type="button" onClick={() => cambiar({ ...plan, filas: [...plan.filas, "Publicación " + (plan.filas.length + 1)] })}>+ Fila</button>
            <button className="btn ghost" type="button" onClick={sugerir}>Sugerir según las últimas 8 semanas</button>
          </>}
          <span className="sp" />
          <span className="meta" aria-live="polite">{msg || (editor ? "Escribe lo que quieras. Si pones el formato (reel, carrusel…) o la palabra CTA, se rellenan solos al crear la pieza." : "")}</span>
        </div>
      </details>
    </div>
  );
}
