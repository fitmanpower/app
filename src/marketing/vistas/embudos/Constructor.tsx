"use client";
// Constructor sencillo de embudos: se encienden los pasos que tiene (anuncios, registro, WhatsApp, clases, llamada, dinero)
// y la app pone sola las métricas, los % y los costes. Para algo que no esté, «+ Añadir un dato».
import { useMemo, useState } from "react";
import { aTexto, claveDe, fmt, leerNumero, metricasDe, BLOQUES, type Bloques, type Formato, type Metrica } from "../../embudos/logica";
import type { Flujo } from "../../embudos/flujo";
import { metricasDeFlujo } from "../../embudos/piezas";

/** Interruptores de pasos. */
export function SelectorBloques({ b, onCambio, disabled }: { b: Bloques; onCambio: (b: Bloques) => void; disabled?: boolean }) {
  return (
    <div className="bloques">
      {BLOQUES.map((x) => {
        const on = x.k === "clases" ? (b.clases ?? 0) > 0 : !!b[x.k];
        return (
          <div key={x.k} style={{ display: "flex", flexDirection: "column" }}>
            <button type="button" className="bloque" aria-pressed={on} disabled={disabled}
              onClick={() => onCambio({ ...b, [x.k]: x.k === "clases" ? (on ? 0 : 3) : !on })}>
              <span className="ico" aria-hidden>{x.ico}</span>
              <b>{x.t}</b>
              <span className="meta">{x.sub}</span>
            </button>
            {x.k === "clases" && on && (
              <div className="contador" aria-label="Número de clases">
                <button type="button" disabled={disabled} onClick={() => onCambio({ ...b, clases: Math.max(1, (b.clases ?? 1) - 1) })} aria-label="Una clase menos">−</button>
                <b>{b.clases}</b><span className="meta">{b.clases === 1 ? "clase" : "clases"}</span>
                <button type="button" disabled={disabled} onClick={() => onCambio({ ...b, clases: Math.min(8, (b.clases ?? 0) + 1) })} aria-label="Una clase más">+</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

type Props = { bloques: Bloques; extra: Metrica[]; metricas: Metrica[]; quitadas?: string[]; editor: boolean; onGuardar: (b: Bloques, extra: Metrica[], ms: Metrica[]) => Promise<void>; onAvanzado: () => void; conMapa?: boolean; irAMapa?: () => void; flujo?: Flujo };

/** Pestaña «Pasos» de un embudo: pasos, datos extra y objetivos. */
export function Constructor({ bloques, extra: extra0, metricas, quitadas, editor, onGuardar, onAvanzado, conMapa, irAMapa, flujo }: Props) {
  const [b, setB] = useState<Bloques>(bloques);
  const [extra, setExtra] = useState<Metrica[]>(extra0);
  const [objs, setObjs] = useState<Record<string, number | null>>(() => Object.fromEntries(metricas.filter((m) => m.obj !== undefined).map((m) => [m.k, m.obj ?? null])));
  const [guardando, setGuardando] = useState(false);
  const [nuevo, setNuevo] = useState(false);

  const ms = useMemo(() => (flujo ? metricasDeFlujo(flujo, extra, metricas, quitadas) : metricasDe(b, extra, metricas, quitadas)).map((m) => (m.k in objs ? { ...m, obj: objs[m.k] } : m)), [b, extra, metricas, quitadas, objs, flujo]);
  const cambiado = JSON.stringify(ms) !== JSON.stringify(metricas) || JSON.stringify(b) !== JSON.stringify(bloques);
  const conObjetivo = ms.filter((m) => m.mejor && !m.oculta);

  return (
    <>
      <h2>1. ¿Qué pasos tiene este embudo?</h2>
      {conMapa ? (
        <p className="sub">Los pasos se montan en el <button type="button" className="btn small" onClick={irAMapa}>🗺️ Mapa</button>. Las cifras, los porcentajes entre pasos y los costes salen solos de él.</p>
      ) : (
        <>
          <p className="sub">Toca para encender o apagar. La app pone sola las cifras, los porcentajes entre pasos y lo que cuesta cada uno.</p>
          <SelectorBloques b={b} onCambio={setB} disabled={!editor} />
        </>
      )}

      <h2>2. ¿Quieres medir algo más?</h2>
      {extra.length === 0 && !nuevo && <p className="sub">No hace falta. Si echas algo en falta, añádelo aquí.</p>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 720 }}>
        {extra.map((m) => (
          <div key={m.k} className="extra-row">
            <b>{m.n}</b><span className="meta">{m.origen === "formula" ? m.f!.replace("/", "÷") : "lo apuntas tú"} · {m.fmt === "eur" ? "€" : m.fmt === "pct" ? "%" : "número"}</span>
            {editor && <button className="btn ghost danger" type="button" onClick={() => setExtra(extra.filter((x) => x.k !== m.k))}>Quitar</button>}
          </div>
        ))}
        {nuevo ? <NuevoDato ms={ms} onCancelar={() => setNuevo(false)} onCrear={(m) => { setExtra([...extra, m]); setNuevo(false); }} />
          : editor && <div><button className="btn" type="button" onClick={() => setNuevo(true)}>+ Añadir un dato</button></div>}
      </div>

      <h2>3. Objetivos</h2>
      <p className="sub">Opcional. Con objetivo, la cifra sale en verde si lo cumples y en rojo si no. Sin objetivo, se compara con lo normal de tus otras ediciones.</p>
      <div className="formrow" style={{ maxWidth: 900 }}>
        {conObjetivo.map((m) => {
          const f: Formato = m.color === "pct" ? "pct" : m.fmt;
          return (
            <label key={m.k} style={{ flex: "1 1 200px" }}>{m.n}{m.color === "pct" ? ` (% ${m.rel?.[0]?.t ?? ""})` : ""}
              <ObjInput valor={objs[m.k] ?? m.obj ?? null} f={f} disabled={!editor} onCambio={(v) => setObjs({ ...objs, [m.k]: v })} />
            </label>
          );
        })}
      </div>

      {editor && (
        <div className="bar" style={{ position: "sticky", bottom: 0, background: "var(--bg)", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
          <button className="btn ghost small" type="button" onClick={onAvanzado} title="Para quien sepa de fórmulas">Editar fórmulas a mano</button>
          <span className="sp" />
          {cambiado && <span className="meta">Tienes cambios sin guardar</span>}
          <button className="btn primary" type="button" disabled={!cambiado || guardando}
            onClick={async () => { setGuardando(true); try { await onGuardar(b, extra, ms); } finally { setGuardando(false); } }}>
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      )}
    </>
  );
}

function ObjInput({ valor, f, disabled, onCambio }: { valor: number | null; f: Formato; disabled?: boolean; onCambio: (v: number | null) => void }) {
  const [t, setT] = useState<string | null>(null);
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <input type="text" inputMode="decimal" style={{ width: 110 }} disabled={disabled} placeholder="sin objetivo" value={t ?? aTexto(valor, f)}
        onChange={(e) => setT(e.target.value)} onBlur={() => { if (t == null) return; const n = leerNumero(t, f); if (!Number.isNaN(n)) onCambio(n); setT(null); }} />
      <span className="meta">{f === "eur" ? "€" : f === "pct" ? "%" : f === "x" ? "x" : ""}</span>
    </span>
  );
}

/** Añadir un dato en 3 toques: nombre, cómo se consigue (lo apunto / se calcula A ÷ B) y si es €, número o %. */
function NuevoDato({ ms, onCrear, onCancelar }: { ms: Metrica[]; onCrear: (m: Metrica) => void; onCancelar: () => void }) {
  const [n, setN] = useState("");
  const [modo, setModo] = useState<"mano" | "calculo">("mano");
  const [a, setA] = useState(""); const [d, setD] = useState("");
  const [tipo, setTipo] = useState<Formato>("num");
  const [mejor, setMejor] = useState<"alto" | "bajo" | "">("");
  const usables = ms.filter((m) => !m.oculta);
  const ok = n.trim() && (modo === "mano" || (a && d));
  const crear = () => {
    const k = claveDe(n, ms.map((m) => m.k));
    onCrear({ k, n: n.trim(), g: "Otros", origen: modo === "mano" ? "manual" : "formula", f: modo === "calculo" ? `${a} / ${d}` : undefined, fmt: tipo, mejor });
  };
  const ejemplo = a && d ? fmt(0.25, tipo === "num" ? "num" : tipo) : "";
  return (
    <section className="con-card">
      <label className="meta" style={{ display: "flex", flexDirection: "column", gap: 4 }}>¿Cómo se llama?
        <input type="text" value={n} onChange={(e) => setN(e.target.value)} placeholder="Ej.: Ventas por WhatsApp" autoFocus />
      </label>
      <div className="meta">¿De dónde sale?</div>
      <div className="seg" role="group">
        <button type="button" aria-pressed={modo === "mano"} onClick={() => setModo("mano")}>✍️ Lo apunto yo</button>
        <button type="button" aria-pressed={modo === "calculo"} onClick={() => { setModo("calculo"); if (tipo === "num") setTipo("pct"); }}>➗ Se calcula con otros dos</button>
      </div>
      {modo === "calculo" && (
        <div className="formrow">
          <select value={a} onChange={(e) => setA(e.target.value)} aria-label="Dato de arriba"><option value="">Elige…</option>{usables.map((m) => <option key={m.k} value={m.k}>{m.n}</option>)}</select>
          <b>÷</b>
          <select value={d} onChange={(e) => setD(e.target.value)} aria-label="Dato de abajo"><option value="">Elige…</option>{usables.map((m) => <option key={m.k} value={m.k}>{m.n}</option>)}</select>
        </div>
      )}
      <div className="meta">¿Qué es?</div>
      <div className="seg" role="group">
        <button type="button" aria-pressed={tipo === "num"} onClick={() => setTipo("num")}>🔢 Un número</button>
        <button type="button" aria-pressed={tipo === "eur"} onClick={() => setTipo("eur")}>💶 Dinero</button>
        <button type="button" aria-pressed={tipo === "pct"} onClick={() => setTipo("pct")}>％ Porcentaje</button>
      </div>
      <div className="meta">¿Cuándo es bueno?</div>
      <div className="seg" role="group">
        <button type="button" aria-pressed={mejor === "alto"} onClick={() => setMejor("alto")}>⬆️ Cuanto más, mejor</button>
        <button type="button" aria-pressed={mejor === "bajo"} onClick={() => setMejor("bajo")}>⬇️ Cuanto menos, mejor</button>
        <button type="button" aria-pressed={mejor === ""} onClick={() => setMejor("")}>Da igual</button>
      </div>
      {ejemplo && <p className="meta" style={{ margin: 0 }}>Se verá así: {ejemplo}</p>}
      <div className="acciones">
        <button className="btn primary" type="button" disabled={!ok} onClick={crear}>Añadir</button>
        <button className="btn ghost" type="button" onClick={onCancelar}>Cancelar</button>
      </div>
    </section>
  );
}
