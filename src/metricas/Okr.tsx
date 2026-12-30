"use client";
// Métricas › Servicio › OKR: una tabla con el equipo y cada coach, semana a semana, para la reunión del jueves.
import { useCallback, useEffect, useMemo, useState } from "react";
import { fmt } from "@/marketing/embudos/logica";
import { useMarketing } from "@/marketing/Contexto";
import { puedeEditar } from "@/marketing/datos/sesion";
import { guardarCfg, leerCfg, leerOkrs, miNombre, type CfgPanel, type FilaMes } from "./datos";
import { color, MESES_CORTOS, MESES_LARGOS } from "./logica";
import { coachesDe, domingo, explica, mesDe, OKR_BASE, semanal, semanasDe, TIPOS, tresMeses, valor, type Okr, type TipoOkr, type Valor } from "./okr";

const corto = (f: string) => `${Number(f.slice(8))} ${MESES_CORTOS[Number(f.slice(5, 7)) - 1].toLowerCase()}`;
const tramo = (s: string) => `${corto(s)} – ${corto(domingo(s))}`;
const mesT = (m: string) => MESES_LARGOS[Number(m.slice(5)) - 1];
const pct = (v: Valor) => (v ? v.si / v.de : null);
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function Celda({ v, o }: { v: Valor; o: Okr }) {
  return <td className={color(pct(v), o.meta, "alto")}>{v ? <><b>{fmt(Math.round((v.si / v.de) * 100) / 100, "pct")}</b><span className="meta">{v.si} de {v.de}</span></> : <span className="meta">—</span>}</td>;
}

export function PanelOkr() {
  const { sesion, aviso } = useMarketing();
  const eid = sesion.empresaId, admin = sesion.rol === "admin", edita = puedeEditar(sesion);
  const [filas, setFilas] = useState<FilaMes[] | null>(null);
  const [cfg, setCfg] = useState<CfgPanel>({});
  const [yo, setYo] = useState<string | null>(null);
  const [sem, setSem] = useState("");
  const [ver, setVer] = useState("");
  const [pers, setPers] = useState(false);
  const [apunta, setApunta] = useState<Okr | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    Promise.all([leerOkrs(eid), leerCfg(eid, "servicio"), admin ? null : miNombre(eid, sesion.userId)]).then(([f, c, n]) => { if (vivo) { setFilas(f); setCfg(c); setYo(n); } }, (e) => { if (vivo) setError((e as Error).message); });
    return () => { vivo = false; };
  }, [eid, admin, sesion.userId]);
  const okrs = cfg.okrs ?? OKR_BASE;
  const semanas = useMemo(() => semanasDe(filas ?? []), [filas]);
  const semana = sem || semanas[0] || "";
  const todos = useMemo(() => coachesDe(filas ?? [], cfg.apuntes), [filas, cfg.apuntes]);
  // Un coach ve al equipo entero y sus números, no los de cada compañero.
  const visibles = admin ? todos : todos.filter((c) => yo && (norm(c) === norm(yo) || norm(c).startsWith(norm(yo)) || norm(yo).startsWith(norm(c))));
  const v = useCallback((o: Okr, c: string, s = semana) => valor(o, filas ?? [], s, c, cfg.apuntes), [filas, cfg.apuntes, semana]);
  const guardar = async (c: Partial<CfgPanel>) => {
    try { const n = { ...(await leerCfg(eid, "servicio")), ...c }; await guardarCfg(eid, "servicio", n); setCfg(n); aviso("OKR guardados"); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); throw e; }
  };

  if (error) return <div className="empty">No se pudieron cargar los OKR: {error}</div>;
  if (!filas) return <div className="empty">Cargando…</div>;
  if (!semanas.length) return <div className="empty">Aún no hay ninguna semana rellena. Se rellena sola cada lunes.</div>;
  const conDatos = visibles.filter((c) => okrs.some((o) => v(o, c)));
  const ultimas = semanas.slice(0, 8).reverse(), delSem = okrs.filter(semanal);
  return (
    <>
      <div className="mt-cab">
        <h2 className="mt-h2">Por coach</h2>
        <span className="mt-sel">Semana <select value={semana} onChange={(e) => setSem(e.target.value)}>{semanas.map((s) => <option key={s} value={s}>{tramo(s)}</option>)}</select></span>
        {edita && <button type="button" className="btn ghost" onClick={() => setPers(true)}>⚙ Personalizar</button>}
      </div>
      <div className="mt-tabla-caja">
        <table className="mt-tabla mt-okr">
          <thead><tr><th className="mt-nom">Coach</th>{okrs.map((o) => (
            <th key={o.id} title={explica(o)}><span>{o.t}</span><small>{[semanal(o) ? null : mesT(mesDe(semana)), o.meta != null ? `Objetivo ${fmt(o.meta, "pct")}` : "Sin objetivo"].filter(Boolean).join(" · ")}</small>
              {o.tipo === "mano" && edita && <button type="button" onClick={() => setApunta(o)}>Apuntar</button>}</th>
          ))}</tr></thead>
          <tbody>
            <tr className="equipo"><td className="mt-nom">Todo el equipo</td>{okrs.map((o) => <Celda key={o.id} o={o} v={v(o, "")} />)}</tr>
            {conDatos.map((c) => <tr key={c}><td className="mt-nom">{c}</td>{okrs.map((o) => <Celda key={o.id} o={o} v={v(o, c)} />)}</tr>)}
          </tbody>
        </table>
      </div>
      {delSem.length > 0 && ultimas.length > 1 && (
        <>
          <div className="mt-cab"><h2 className="mt-h2">Últimas semanas</h2>
            <span className="mt-sel"><select aria-label="Coach" value={ver} onChange={(e) => setVer(e.target.value)}><option value="">Todo el equipo</option>{visibles.map((c) => <option key={c}>{c}</option>)}</select></span></div>
          <div className="mt-tabla-caja"><table className="mt-tabla mt-coach">
            <thead><tr><th className="mt-nom">Semana del</th>{ultimas.map((s) => <th key={s}>{corto(s)}</th>)}</tr></thead>
            <tbody>{delSem.map((o) => <tr key={o.id}><td className="mt-nom">{o.t}</td>{ultimas.map((s) => { const x = pct(v(o, ver, s)); return <td key={s} className={color(x, o.meta, "alto")}>{x == null ? "—" : fmt(Math.round(x * 100) / 100, "pct")}</td>; })}</tr>)}</tbody>
          </table></div>
        </>
      )}
      <details className="mt-semanas"><summary>Cómo se cuenta cada uno</summary><ul>{okrs.map((o) => <li key={o.id}><b>{o.t}.</b> {explica(o)}.</li>)}</ul></details>
      {pers && <PersonalizarOkr okrs={okrs} onCerrar={() => setPers(false)} onGuardar={(x) => guardar({ okrs: x })} />}
      {apunta && <Apuntar o={apunta} mes={mesDe(semana)} coaches={todos} tres={(c) => (apunta.id === "fuerza" ? tresMeses(filas, mesDe(semana), c) : 0)} ya={cfg.apuntes?.[apunta.id]?.[mesDe(semana)] ?? {}} onCerrar={() => setApunta(null)}
        onGuardar={async (x, nota) => {
          const a = (await leerCfg(eid, "servicio")).apuntes ?? {};
          await guardar({ apuntes: { ...a, [apunta.id]: { ...a[apunta.id], [mesDe(semana)]: x } }, ...(nota !== (apunta.nota ?? "") ? { okrs: okrs.map((o) => (o.id === apunta.id ? { ...o, nota } : o)) } : {}) });
        }} />}
    </>
  );
}

function Ventana({ t, onCerrar, children, ocupado, onGuardar, extra }: { t: string; onCerrar: () => void; children: React.ReactNode; ocupado: boolean; onGuardar: () => void; extra?: React.ReactNode }) {
  return (
    <div className="con-ovl" role="dialog" aria-label={t} onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="con-modal mt-pers">
        <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">✕</button>
        <h2>{t}</h2>{children}
        <div className="acciones"><button type="button" className="btn primary" disabled={ocupado} onClick={onGuardar}>{ocupado ? "Guardando…" : "Guardar"}</button>{extra}</div>
      </div>
    </div>
  );
}
const aNum = (s: string) => { const x = Number(s.replace("%", "").replace(",", ".").trim()); return s.trim() && Number.isFinite(x) ? x : null; };

function PersonalizarOkr({ okrs, onGuardar, onCerrar }: { okrs: Okr[]; onGuardar: (o: Okr[]) => Promise<void>; onCerrar: () => void }) {
  const [xs, setXs] = useState(okrs.map((o) => ({ o, meta: o.meta == null ? "" : String(Math.round(o.meta * 1000) / 10).replace(".", ","), kg: String(o.kg ?? 0.5).replace(".", ",") })));
  const [ocupado, setOcupado] = useState(false);
  const cambia = (i: number, c: Partial<Okr>) => setXs(xs.map((x, j) => (j === i ? { ...x, o: { ...x.o, ...c } } : x)));
  const mover = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= xs.length) return; const y = [...xs]; [y[i], y[j]] = [y[j], y[i]]; setXs(y); };
  const dias = (i: number, k: "dias" | "diasVideo") => <select value={xs[i].o[k] ?? 3} onChange={(e) => cambia(i, { [k]: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{d}</option>)}</select>;
  const nuevo = (tipo: TipoOkr) => setXs([...xs, { o: { id: "o" + Date.now().toString(36), tipo, t: "", meta: null, dias: 3, diasVideo: 3, fuente: "soporte", kg: 0.5, nota: "" }, meta: "", kg: "0,5" }]);
  const partida = () => setXs(OKR_BASE.map((o) => ({ o, meta: o.meta == null ? "" : String(Math.round(o.meta * 100)), kg: "0,5" })));
  return (
    <Ventana t="Personalizar los OKR" onCerrar={onCerrar} ocupado={ocupado} extra={<button type="button" className="btn ghost" onClick={partida}>Volver a los de partida</button>}
      onGuardar={async () => {
        setOcupado(true);
        try { await onGuardar(xs.filter((x) => x.o.t.trim()).map(({ o, meta, kg }) => { const m = aNum(meta); return { ...o, t: o.t.trim(), meta: m == null ? null : m / 100, kg: aNum(kg) ?? 0.5 }; })); onCerrar(); } catch { setOcupado(false); }
      }}>
      {xs.map(({ o, meta, kg }, i) => (
        <fieldset key={o.id} className="mt-okr-ed">
          <div className="fila">
            <label className="crece">Nombre<input value={o.t} onChange={(e) => cambia(i, { t: e.target.value })} /></label>
            <label>Objetivo (%)<input className="num" inputMode="decimal" value={meta} onChange={(e) => setXs(xs.map((x, j) => (j === i ? { ...x, meta: e.target.value } : x)))} /></label>
            <span className="orden"><button type="button" className="btn ghost" aria-label="Subir" onClick={() => mover(i, -1)}>↑</button><button type="button" className="btn ghost" aria-label="Bajar" onClick={() => mover(i, 1)}>↓</button><button type="button" className="btn ghost" aria-label="Quitar" onClick={() => setXs(xs.filter((_, j) => j !== i))}>✕</button></span>
          </div>
          {o.tipo === "entrenos" && <p>Cuenta si entrena {dias(i, "dias")} días o más a la semana.</p>}
          {o.tipo === "videos" && <p>De las que entrenan {dias(i, "dias")} días o más, cuenta si manda vídeo {dias(i, "diasVideo")} días o más, según <select value={o.fuente ?? "soporte"} onChange={(e) => cambia(i, { fuente: e.target.value as Okr["fuente"] })}><option value="soporte">su grupo de Soporte</option><option value="coach">lo que marca el coach</option></select></p>}
          {o.tipo === "peso" && <p>Cuenta si pierde <input className="num" inputMode="decimal" value={kg} onChange={(e) => setXs(xs.map((x, j) => (j === i ? { ...x, kg: e.target.value } : x)))} /> kg o más por semana, de media en el último mes.</p>}
          {o.tipo === "mano" && <label>Qué se mide<input value={o.nota ?? ""} placeholder="Peso muerto 30 kg, remo 15 kg…" onChange={(e) => cambia(i, { nota: e.target.value })} /></label>}
        </fieldset>
      ))}
      <label className="mt-sel">Añadir otro <select value="" onChange={(e) => { if (e.target.value) nuevo(e.target.value as TipoOkr); }}><option value="">Elige cómo se mide</option>{TIPOS.map((t) => <option key={t.k} value={t.k}>{t.t}</option>)}</select></label>
    </Ventana>
  );
}

/** OKR que se apunta a mano: por coach, cuántas clientas cumplen y de cuántas. */
function Apuntar({ o, mes, coaches, tres, ya, onGuardar, onCerrar }: { o: Okr; mes: string; coaches: string[]; tres: (c: string) => number; ya: Record<string, [number, number]>; onGuardar: (x: Record<string, [number, number]>, nota: string) => Promise<void>; onCerrar: () => void }) {
  const [xs, setXs] = useState<Record<string, [string, string]>>(Object.fromEntries(coaches.map((c) => [c, ya[c] ? [String(ya[c][0]), String(ya[c][1])] : ["", tres(c) ? String(tres(c)) : ""]])));
  const fuerza = o.id === "fuerza", base = fuerza ? "Con 3 meses o más" : "De cuántas";
  const [nota, setNota] = useState(o.nota ?? "");
  const [ocupado, setOcupado] = useState(false);
  const mal = Object.values(xs).some(([a, b]) => a.trim() && !((aNum(a) ?? -1) >= 0 && (aNum(b) ?? 0) > 0 && aNum(a)! <= aNum(b)!));
  return (
    <Ventana t={`${o.t} · ${mesT(mes)}`} onCerrar={onCerrar} ocupado={ocupado || mal} onGuardar={async () => {
      setOcupado(true);
      try { await onGuardar(Object.fromEntries(Object.entries(xs).filter(([, [a]]) => a.trim()).map(([c, [a, b]]) => [c, [aNum(a)!, aNum(b)!]])), nota.trim()); onCerrar(); } catch { setOcupado(false); }
    }}>
      <label className="mt-okr-nota">{fuerza ? "Ejercicios y mínimos de este trimestre" : "Qué se mide"}<input value={nota} placeholder={fuerza ? "Peso muerto 30 kg, remo 15 kg…" : ""} onChange={(e) => setNota(e.target.value)} /></label>
      <table className="mt-pers-t mt-apuntar"><thead><tr><th>Coach</th><th>Lo consiguen</th><th>{base}</th></tr></thead><tbody>
        {coaches.map((c) => <tr key={c}><td>{c}</td>{([0, 1] as const).map((j) => <td key={j}><input className="mt-obj" inputMode="numeric" aria-label={`${c}, ${j ? base : "Lo consiguen"}`} value={xs[c][j]} onChange={(e) => setXs({ ...xs, [c]: j ? [xs[c][0], e.target.value] : [e.target.value, xs[c][1]] })} /></td>)}</tr>)}
      </tbody></table>
      {mal && <p className="mt-mal">Revisa los números: hacen falta los dos, y no pueden conseguirlo más de las que hay.</p>}
    </Ventana>
  );
}
