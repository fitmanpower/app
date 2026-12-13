"use client";
// «¿Por qué?»: al pasar el ratón por un número del embudo, lo descompone en los pasos que lo producen
// (p. ej. Clase 1 = Registros × % que llega al grupo × % del grupo que asiste; Registros = Inversión ÷ CPL)
// y compara cada paso con lo normal (mediana de las demás ediciones) para ver cuál explica la diferencia.
import { fmt, mediana, type Metrica, type Valor } from "../../embudos/logica";

type Calc = Map<string, Valor>;
type Factor = {
  nombre: string;
  /** Cómo se calcula, para el tooltip. */
  como: string;
  fmt: Metrica["fmt"];
  /** num: multiplica; den: divide (un CPL más alto resta). */
  signo: 1 | -1;
  valor: (c: Calc) => number | null;
};

const v = (c: Calc, k: string) => c.get(k)?.v ?? null;

/** Pasos que producen la métrica k, de arriba (dinero/registros) abajo (la propia métrica). */
export function factoresDe(k: string, ms: Map<string, Metrica>, val: Calc): Factor[] {
  const out: Factor[] = [];
  const nom = (x: string) => ms.get(x)?.n ?? x;
  let cur = k;
  for (let i = 0; i < 12; i++) {
    const m = ms.get(cur);
    if (!m) break;
    const vc = v(val, cur);
    // 1) Paso de embudo: la base más cercana (la más pequeña que sigue siendo ≥ que este número).
    const cands = (m.rel ?? []).filter((r) => r.modo !== "valor" && ms.has(r.k)).map((r) => ({ r, b: v(val, r.k) }))
      .filter((x) => x.b != null && vc != null && x.b > 0 && x.b >= vc * 0.999);
    if (cands.length) {
      const { r } = cands.sort((a, b) => a.b! - b.b!)[0];
      const hijo = cur, padre = r.k;
      out.unshift({ nombre: `${nom(hijo)} ${r.t ?? `de ${nom(padre)}`}`, como: `${nom(hijo)} ÷ ${nom(padre)}`, fmt: "pct", signo: 1,
        valor: (c) => { const a = v(c, hijo), b = v(c, padre); return a != null && b ? a / b : null; } });
      cur = padre;
      continue;
    }
    // 2) Fórmula a ÷ b de la propia métrica.
    const div = m.f?.match(/^\s*([a-z_][a-z0-9_]*)\s*\/\s*([a-z_][a-z0-9_]*)\s*$/i);
    if (div && ms.has(div[1]) && ms.has(div[2])) {
      const [, a, b] = div;
      out.unshift({ nombre: nom(b), como: nom(b), fmt: ms.get(b)!.fmt, signo: -1, valor: (c) => v(c, b) });
      out.unshift({ nombre: nom(a), como: nom(a), fmt: ms.get(a)!.fmt, signo: 1, valor: (c) => v(c, a) });
      break;
    }
    // 3) Otra métrica la divide (CPL = Inversión ÷ Registros) → Registros = Inversión ÷ CPL.
    const otra = [...ms.values()].find((x) => x.f?.replace(/\s/g, "").match(new RegExp(`^([a-z_][a-z0-9_]*)/${cur}$`, "i")));
    const num = otra?.f?.replace(/\s/g, "").split("/")[0];
    if (otra && num && ms.has(num) && v(val, num) != null && v(val, otra.k) != null) {
      out.unshift({ nombre: otra.n, como: otra.f ? otra.f.replace(/[a-z_][a-z0-9_]*/gi, nom).replace(/\//g, "÷") : otra.n, fmt: otra.fmt, signo: -1, valor: (c) => v(c, otra.k) });
      out.unshift({ nombre: nom(num), como: nom(num), fmt: ms.get(num)!.fmt, signo: 1, valor: (c) => v(c, num) });
      break;
    }
    // 4) Sin más desglose: el propio número es la base.
    if (cur !== k) out.unshift({ nombre: nom(cur), como: nom(cur), fmt: m.fmt, signo: 1, valor: (c) => v(c, cur) });
    break;
  }
  return out;
}

export function Analisis({ m, ms, val, otras }: { m: Metrica; ms: Map<string, Metrica>; val: Calc; otras: Calc[] }) {
  const actual = v(val, m.k);
  const ref = mediana(otras.map((c) => v(c, m.k)).filter((x): x is number => x != null));
  const factores = factoresDe(m.k, ms, val).map((f) => {
    const a = f.valor(val);
    const r = mediana(otras.map(f.valor).filter((x): x is number => x != null && Number.isFinite(x)));
    const impacto = a != null && r && a > 0 ? f.signo * Math.log(a / r) : null;
    return { ...f, a, r, impacto };
  });
  const bueno = (x: number) => (m.mejor === "bajo" ? -x : x) > 0;
  const max = Math.max(0.0001, ...factores.map((f) => Math.abs(f.impacto ?? 0)));
  const dif = actual != null && ref ? actual / ref - 1 : null;
  const claves = factores.filter((f) => f.impacto != null && Math.abs(f.impacto) > 0.03 && (dif == null || Math.sign(f.impacto) === Math.sign(dif)))
    .sort((a, b) => Math.abs(b.impacto!) - Math.abs(a.impacto!)).slice(0, 2);
  const pct = (x: number) => (x > 0 ? "+" : "") + fmt(x, "pct");

  return (
    <div className="ana" role="tooltip" onClick={(e) => e.stopPropagation()}>
      <b className="ana-t">{m.n}: {fmt(actual, m.fmt)}</b>
      {ref == null || dif == null ? <p>Aún no hay otras ediciones con este dato para comparar.</p> : (
        <p>
          {Math.abs(dif) < 0.03 ? "En lo normal" : <><span className={bueno(dif) ? "ana-ok" : "ana-ko"}>{pct(dif)}</span> frente a lo normal</>} ({fmt(ref, m.fmt)}).
          {claves.length > 0 && Math.abs(dif) >= 0.03 && <> Lo que más lo explica: {claves.map((f, i) => <span key={f.nombre}>{i ? " y " : ""}<b>{f.nombre.toLowerCase()}</b> ({pct(f.a! / f.r! - 1)})</span>)}.</>}
        </p>
      )}
      {factores.length > 0 && (
        <table>
          <thead><tr><th>Paso</th><th>Ahora</th><th>Normal</th><th>Efecto</th></tr></thead>
          <tbody>
            {factores.map((f) => (
              <tr key={f.nombre} title={f.como}>
                <td>{f.signo < 0 ? "÷ " : factores[0] === f ? "" : "× "}{f.nombre}</td>
                <td>{fmt(f.a, f.fmt)}</td>
                <td>{fmt(f.r, f.fmt)}</td>
                <td>{f.impacto == null ? "—" : (
                  <span className="ana-bar" title={`${pct(f.a! / f.r! - 1)} frente a lo normal`}>
                    <i className={bueno(f.impacto) ? "ana-ok" : "ana-ko"} style={{ width: `${Math.round((Math.abs(f.impacto) / max) * 50)}%`, [f.impacto > 0 ? "left" : "right"]: "50%" } as React.CSSProperties} />
                  </span>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <small>Normal = mediana de las otras {otras.length} ediciones. Verde suma, rojo resta.</small>
    </div>
  );
}
