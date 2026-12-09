"use client";
// Pestaña Planificar: calendario (mes, semana), tablero por estado y lead magnets, con filtros y plantilla semanal.
import { useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import { FILTROS, MESES, claveCta, hoy, lunes, normalizarPlan, pasaFiltros, pd, sumaDias, valoresFiltro, ymd, type Filtro, type Plan } from "../../logica/contenido";
import { LeadMagnets, Mes, Semana, Tablero } from "./Calendario";
import { Plantilla } from "./Plantilla";
import { Propiedades } from "./Propiedades";

type Modo = "semana" | "mes" | "tablero" | "lm";
const MODOS: [Modo, string][] = [["semana", "Semana"], ["mes", "Mes"], ["tablero", "Por estado"], ["lm", "Lead magnets"]];
const leer = <T,>(k: string, d: T, parse: (s: string) => T) => { try { const v = localStorage.getItem(k); return v == null ? d : parse(v); } catch { return d; } };

export function VistaPlanificar() {
  const { P, L, lista, sesion } = useMarketing();
  const [modo, setModoE] = useState<Modo>(() => leer("fmpPlan2", "mes" as Modo, (s) => (MODOS.some((m) => m[0] === s) ? (s as Modo) : "mes")));
  const [filtros, setFiltrosE] = useState<Partial<Record<Filtro, string>>>(() => leer("fmpFlt", {}, (s) => JSON.parse(s) || {}));
  const [mes, setMes] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [dia, setDia] = useState(hoy);
  const [rango, setRango] = useState(28);
  const [plan, setPlan] = useState<Plan>(() => normalizarPlan(sesion.plan));

  const setModo = (m: Modo) => { setModoE(m); try { localStorage.setItem("fmpPlan2", m); } catch {} };
  const setFiltros = (f: Partial<Record<Filtro, string>>) => { setFiltrosE(f); try { localStorage.setItem("fmpFlt", JSON.stringify(f)); } catch {} };

  const activas = useMemo(() => lista.filter((p) => p.estado !== "Descartado"), [lista]);
  const list = useMemo(() => activas.filter((p) => pasaFiltros(P, p, filtros)), [activas, P, filtros]);
  const ctas = useMemo(() => [...new Set(lista.map((p) => claveCta(p.cta)).filter(Boolean))], [lista]);

  function opciones(k: Filtro) {
    const c = new Map<string, number>();
    for (const p of activas) for (const v of valoresFiltro(P, p, k)) if (v) c.set(v, (c.get(v) || 0) + 1);
    const a = [...c.keys()];
    if (k === "estado") return P.todos.filter((e) => c.has(e));
    if (k === "tema") return L.ideas.filter((e) => c.has(e)).concat(a.filter((x) => !L.ideas.includes(x)).sort());
    return a.sort((x, y) => c.get(y)! - c.get(x)! || x.localeCompare(y));
  }
  const nFiltros = Object.values(filtros).filter(Boolean).length;

  // título y días que cubre la vista, para la plantilla
  let tituloNav = "", dias: string[] = [], etiqueta = "";
  if (modo === "semana") {
    const s = lunes(dia), e = sumaDias(s, 6), a = pd(s), b = pd(e);
    tituloNav = `${a.getDate()}${a.getMonth() !== b.getMonth() ? " " + MESES[a.getMonth()] : ""} – ${b.getDate()} ${MESES[b.getMonth()]} ${b.getFullYear()}`;
    dias = [0, 1, 2, 3, 4, 5, 6].map((i) => sumaDias(s, i)); etiqueta = "esta semana";
  } else if (modo === "mes") {
    const t = mes.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
    tituloNav = t.charAt(0).toUpperCase() + t.slice(1);
    const nd = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    for (let i = 1; i <= nd; i++) dias.push(ymd(new Date(mes.getFullYear(), mes.getMonth(), i)));
    etiqueta = "este mes";
  }
  const paso = (d: number) => {
    if (modo === "semana") setDia(sumaDias(dia, 7 * d));
    else { const m = new Date(mes); m.setMonth(m.getMonth() + d); setMes(m); }
  };
  const calendario = modo === "semana" || modo === "mes";

  return (
    <section className="view">
      <div className="bar">
        <h1>Planificar</h1><span className="sp" />
        <div className="seg" role="group" aria-label="Vista">
          {MODOS.map(([m, t]) => <button key={m} type="button" aria-pressed={modo === m} onClick={() => setModo(m)}>{t}</button>)}
        </div>
      </div>
      {modo !== "lm" && (
        <div className="bar">
          {calendario ? <>
            <button className="btn" type="button" aria-label="Anterior" onClick={() => paso(-1)}>‹</button>
            <span className="ptitle">{tituloNav}</span>
            <button className="btn" type="button" aria-label="Siguiente" onClick={() => paso(1)}>›</button>
            <button className="btn ghost" type="button" onClick={() => { setDia(hoy()); const d = new Date(); d.setDate(1); setMes(d); }}>Hoy</button>
          </> : (
            <select aria-label="Qué piezas" value={rango} onChange={(e) => setRango(+e.target.value)}>
              <option value={14}>Próximas 2 semanas</option><option value={28}>Próximas 4 semanas</option><option value={0}>Todo lo que viene</option>
            </select>
          )}
          <span className="sp" />
        </div>
      )}
      <Propiedades />
      {modo !== "lm" && (
        <div className="fbar" role="group" aria-label="Filtros">
          {FILTROS.map(([k, l]) => (
            <label key={k} className={"fsel" + (filtros[k] ? " on" : "")}>
              <span>{l}</span>
              <select aria-label={`Filtrar por ${l}`} value={filtros[k] ?? ""} onChange={(e) => { const f = { ...filtros }; if (e.target.value) f[k] = e.target.value; else delete f[k]; setFiltros(f); }}>
                <option value="">Todos</option>
                {opciones(k).map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
          ))}
          {nFiltros > 0 && <button className="btn ghost" type="button" onClick={() => setFiltros({})}>Quitar filtros ({nFiltros})</button>}
        </div>
      )}
      {calendario && <Plantilla plan={plan} onPlan={setPlan} dias={dias} etiqueta={etiqueta} ctas={ctas} />}
      <div>
        {modo === "semana" ? <Semana dia={dia} list={list} plan={plan} ctas={ctas} />
          : modo === "mes" ? <Mes mes={mes} list={list} plan={plan} ctas={ctas} />
          : modo === "tablero" ? <Tablero list={list} rango={rango} />
          : <LeadMagnets />}
      </div>
    </section>
  );
}
