"use client";
// Un documento de Sistemas: título, icono y texto por bloques (como Notion), dentro de una carpeta y compartido con
// todo el equipo o solo con quien se elija. Las scorecards además tienen sus criterios con puntos, para qué se usan,
// dónde están asociadas y, si son para trabajadores, sus evaluaciones (la misma tabla IA + persona).
// Se guarda solo al dejar de escribir.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerEquipo } from "@/ventas/datos";
import type { Persona } from "@/ventas/logica";
import { PLANTILLAS, aTexto, deTexto, limpiar, type Bloque } from "./bloques";
import { Compartir } from "./Compartir";
import { EditorBloques, type DocEnlazable } from "./EditorBloques";
import {
  borrarEvaluacion, borrarSistema, guardarSistema, leerCarpetas, leerEvaluacionesTrabajadores, leerSistema, leerSistemas, nuevoIdCriterio, puedoEditar, rutaDe,
  TIPOS_SISTEMA, USOS, usosDeScorecard, type Carpeta, type CriterioSc, type EvalHumana, type Sistema, type TipoSistema, type UsoScorecard,
} from "./datos";
import { EvaluacionScorecard, NotaHumana } from "./Evaluacion";

type Estado = "guardado" | "pendiente" | "guardando" | "error";

export function EditorSistema({ id }: { id: string }) {
  const { sesion, aviso } = useMarketing();
  const router = useRouter();
  const nuevo = useSearchParams().get("nuevo") === "1";
  const [s, setS] = useState<Sistema | null | undefined>(undefined);
  const [puede, setPuede] = useState(false);
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]);
  const [docs, setDocs] = useState<DocEnlazable[]>([]);
  const [estado, setEstado] = useState<Estado>("guardado");
  const [compartir, setCompartir] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const ultimoGuardado = useRef<string>("");

  useEffect(() => {
    leerSistema(id).then((x) => {
      if (x && !x.bloques.length && x.contenido?.trim()) x = { ...x, bloques: deTexto(x.contenido) }; // documentos de antes (texto con marcas)
      else if (x) x = { ...x, bloques: limpiar(x.bloques) };
      setS(x);
      if (x) ultimoGuardado.current = JSON.stringify(x);
    }, (e) => { aviso((e as Error).message); setS(null); });
    puedoEditar(sesion.empresaId, { doc: id }).then(setPuede);
    leerCarpetas(sesion.empresaId).then(setCarpetas, () => {});
    leerSistemas(sesion.empresaId).then((l) => setDocs(l.filter((x) => x.id !== id && !x.archivado).map((x) => ({ id: x.id, titulo: x.titulo, icono: x.icono, ico: TIPOS_SISTEMA[x.tipo].ico }))), () => {});
  }, [id, sesion.empresaId, aviso]);

  const guardar = useCallback(async (x: Sistema) => {
    setEstado("guardando");
    try {
      const ks = x.scorecard.criterios;
      const g = await guardarSistema({
        id: x.id, empresa_id: x.empresa_id, tipo: x.tipo, titulo: x.titulo.trim() || "Sin título", descripcion: x.descripcion?.trim() || null, icono: x.icono || null,
        bloques: x.bloques, contenido: aTexto(x.bloques), usos: x.usos,
        scorecard: { instrucciones: x.scorecard.instrucciones ?? "", criterios: ks.filter((k) => k.nombre.trim()).map((k) => ({ ...k, nombre: k.nombre.trim(), max: Math.max(1, Math.min(100, Math.round(Number(k.max) || 10))) })) },
      });
      ultimoGuardado.current = JSON.stringify(x);
      setEstado((e) => (e === "guardando" ? "guardado" : e));
      return g;
    } catch (e) { setEstado("error"); aviso((e as Error).message); return null; }
  }, [aviso]);

  // Guardado automático al dejar de escribir.
  useEffect(() => {
    if (!s || !puede || JSON.stringify(s) === ultimoGuardado.current) return;
    setEstado("pendiente");
    const t = setTimeout(() => { void guardar(s); }, 1200);
    return () => clearTimeout(t);
  }, [s, puede, guardar]);
  useEffect(() => {
    const f = (e: BeforeUnloadEvent) => { if (estado === "pendiente" || estado === "guardando") e.preventDefault(); };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [estado]);

  const camino = useMemo(() => rutaDe(carpetas, s?.carpeta_id ?? null), [carpetas, s?.carpeta_id]);

  if (s === undefined) return <p className="sis-mut">Cargando…</p>;
  if (!s) return <p className="sis-mut">No existe o no tienes acceso. <Link href="/sistemas">Volver a Sistemas</Link></p>;

  const set = (x: Partial<Sistema>) => setS({ ...s, ...x });
  const ks = s.scorecard.criterios;
  const setK = (i: number, x: Partial<CriterioSc>) => set({ scorecard: { ...s.scorecard, criterios: ks.map((k, j) => (j === i ? { ...k, ...x } : k)) } });
  const total = ks.reduce((a, k) => a + (Number(k.max) || 0), 0);
  const vacio = !s.bloques.some((b) => b.x.trim() || b.url || b.ref || b.t === "sep");
  const heredado = [...camino].reverse().find((c) => c.privado)?.nombre ?? null;
  const volver = s.carpeta_id ? `/sistemas?c=${s.carpeta_id}` : "/sistemas";

  const accion = async (x: Partial<Sistema>, msg: string) => {
    try { const g = await guardarSistema({ id: s.id, empresa_id: s.empresa_id, ...x }); setS({ ...s, ...x, updated_at: g.updated_at }); ultimoGuardado.current = JSON.stringify({ ...s, ...x }); aviso(msg); }
    catch (e) { aviso((e as Error).message); }
  };
  const quitar = async () => {
    try { await borrarSistema(s.id); router.push(volver); } catch (e) { aviso((e as Error).message); }
  };
  const opcionesCarpeta = (pid: string | null, nivel: number): React.ReactNode[] => carpetas.filter((c) => c.padre_id === pid)
    .flatMap((c) => [<option key={c.id} value={c.id}>{"\u00a0\u00a0".repeat(nivel)}{c.icono || "📁"} {c.nombre}</option>, ...opcionesCarpeta(c.id, nivel + 1)]);

  return (
    <div className="sis-docpag">
      <div className="sis-doc-barra">
        <nav className="sis-migas">
          <Link href="/sistemas">Sistemas</Link>
          {camino.map((c) => <span key={c.id}> / <Link href={`/sistemas?c=${c.id}`}>{c.nombre}</Link></span>)}
        </nav>
        <span style={{ flex: 1 }} />
        {puede && <span className={"sis-estado " + estado}>{estado === "guardado" ? "✓ Guardado" : estado === "guardando" ? "Guardando…" : estado === "pendiente" ? "Cambios sin guardar" : "⚠ No se pudo guardar"}</span>}
        {puede && <>
          <button type="button" className="btn mini" onClick={() => setCompartir(true)}>{s.privado ? "🔒" : "🌐"} Compartir</button>
          <select className="sis-mover" value={s.carpeta_id ?? ""} aria-label="Carpeta" onChange={(e) => void accion({ carpeta_id: e.target.value || null }, "Movido")}>
            <option value="">🧭 Sistemas (sin carpeta)</option>
            {opcionesCarpeta(null, 0)}
          </select>
        </>}
      </div>

      <div className="sis-hoja">
        <div className="sis-hoja-cab">
          {puede
            ? <button type="button" className="sis-ico-b grande" title="Cambiar icono" onClick={() => { const v = window.prompt("Emoji del documento (vacío = el del tipo)", s.icono ?? ""); if (v !== null) set({ icono: v.trim().slice(0, 4) || null }); }}>{s.icono || TIPOS_SISTEMA[s.tipo].ico}</button>
            : <span className="sis-ico-b grande">{s.icono || TIPOS_SISTEMA[s.tipo].ico}</span>}
          <div className="sis-chips">
            {puede
              ? <select className="sis-chip-sel" value={s.tipo} onChange={(e) => set({ tipo: e.target.value as TipoSistema })} aria-label="Tipo">
                  {(Object.keys(TIPOS_SISTEMA) as TipoSistema[]).map((t) => <option key={t} value={t}>{TIPOS_SISTEMA[t].t}</option>)}
                </select>
              : <span className="sis-chip">{TIPOS_SISTEMA[s.tipo].t}</span>}
            {s.privado && <span className="sis-chip">🔒 Privado</span>}
            {s.archivado && <span className="sis-chip">Archivado</span>}
          </div>
        </div>
        {puede
          ? <input className="sis-doc-titulo" value={s.titulo} autoFocus={nuevo} onFocus={(e) => { if (nuevo && /^(Nuevo |Sin título)/.test(s.titulo)) e.target.select(); }} onChange={(e) => set({ titulo: e.target.value })} placeholder="Sin título" aria-label="Título" />
          : <h1 className="sis-doc-titulo">{s.titulo}</h1>}
        {puede
          ? <input className="sis-doc-desc" value={s.descripcion ?? ""} onChange={(e) => set({ descripcion: e.target.value })} placeholder="Descripción corta (opcional)" aria-label="Descripción" />
          : s.descripcion && <p className="sis-doc-desc">{s.descripcion}</p>}

        {puede && vacio && (
          <div className="sis-plant-mini">
            <span className="sis-mut">Empezar con una plantilla:</span>
            {PLANTILLAS.filter((p) => p.k !== "blanco").map((p) => (
              <button key={p.k} type="button" className="btn ghost mini" onClick={() => set({ bloques: p.bloques(), tipo: p.tipo })}>{p.ico} {p.t}</button>
            ))}
          </div>
        )}

        <EditorBloques valor={s.bloques} onChange={(b: Bloque[]) => set({ bloques: b })} soloLectura={!puede} empresaId={s.empresa_id} docs={docs} />

        {s.tipo === "scorecard" && (
          <div className="sis-ed" style={{ marginTop: 26 }}>
            <h2 className="sis-sc-tit">🎯 Scorecard <small className="sis-mut">· total {total} puntos</small></h2>
            <div>
              <span className="sis-mut">Para qué se usa</span>
              <div className="sis-checks">
                {(Object.keys(USOS) as UsoScorecard[]).map((u) => (
                  <label key={u}><input type="checkbox" disabled={!puede} checked={s.usos.includes(u)} onChange={(e) => set({ usos: e.target.checked ? [...s.usos, u] : s.usos.filter((x) => x !== u) })} />{USOS[u]}</label>
                ))}
              </div>
            </div>
            <label>Qué buscamos (contexto para la IA)
              <textarea rows={4} disabled={!puede} value={s.scorecard.instrucciones ?? ""} onChange={(e) => set({ scorecard: { ...s.scorecard, instrucciones: e.target.value } })}
                placeholder="Ej.: buscamos setters que conecten con el lead, pregunten antes de vender y consigan la llamada sin presionar…" />
            </label>
            {ks.map((k, i) => (
              <div key={k.id} className="sis-crit">
                <div className="bar">
                  <input type="text" value={k.nombre} disabled={!puede} onChange={(e) => setK(i, { nombre: e.target.value })} placeholder="Nombre del criterio" />
                  <label style={{ flexDirection: "row", alignItems: "center" }}>Máx.<input type="number" min={1} max={100} value={k.max} disabled={!puede} onChange={(e) => setK(i, { max: Number(e.target.value) })} style={{ width: 70 }} /></label>
                  {puede && <>
                    <button type="button" className="btn mini" disabled={i === 0} onClick={() => { const l = [...ks]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; set({ scorecard: { ...s.scorecard, criterios: l } }); }} aria-label="Subir">↑</button>
                    <button type="button" className="btn mini danger" onClick={() => set({ scorecard: { ...s.scorecard, criterios: ks.filter((_, j) => j !== i) } })} aria-label="Quitar">✕</button>
                  </>}
                </div>
                <textarea rows={2} disabled={!puede} value={k.que ?? ""} onChange={(e) => setK(i, { que: e.target.value })} placeholder="Qué se valora: qué es una nota alta y qué es una baja" />
              </div>
            ))}
            {puede && <div className="sis-fila"><button type="button" className="btn mini" onClick={() => set({ scorecard: { ...s.scorecard, criterios: [...ks, { id: nuevoIdCriterio(), nombre: "", max: 10, que: "" }] } })}>+ Criterio</button></div>}
            <p className="sis-mut">Si cambias criterios, las nuevas evaluaciones de la IA usan los nuevos. Las notas ya puestas se quedan en los criterios que siguen existiendo.</p>
            <DondeSeUsa s={s} />
            {s.usos.includes("trabajadores") && puede && estado === "guardado" && <Trabajadores s={s} />}
          </div>
        )}

        {puede && (
          <div className="sis-doc-pie">
            <span className="sis-mut">Actualizado {new Date(s.updated_at).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" })}</span>
            <span className="sp" />
            <button type="button" className="btn ghost mini" onClick={() => void accion({ archivado: !s.archivado }, s.archivado ? "Recuperado" : "Archivado")}>{s.archivado ? "Sacar del archivo" : "Archivar"}</button>
            {borrar ? <>
              <span className="sis-mut">{s.tipo === "scorecard" ? "Los formularios y tipos de llamada que la usan se quedan sin ella. " : ""}¿Borrar?</span>
              <button type="button" className="btn mini danger" onClick={quitar}>Sí, borrar</button>
              <button type="button" className="btn mini ghost" onClick={() => setBorrar(false)}>No</button>
            </> : <button type="button" className="btn ghost mini danger" onClick={() => setBorrar(true)}>Borrar</button>}
          </div>
        )}
      </div>

      {compartir && (
        <Compartir empresaId={s.empresa_id} titulo={s.titulo} carpeta={false} privado={s.privado} acceso={s.acceso} heredado={heredado}
          onGuardar={async (privado, acceso) => { await accion({ privado, acceso }, "Guardado"); }} onCerrar={() => setCompartir(false)} />
      )}
    </div>
  );
}

function DondeSeUsa({ s }: { s: Sistema }) {
  const [u, setU] = useState<Awaited<ReturnType<typeof usosDeScorecard>> | null>(null);
  useEffect(() => { usosDeScorecard(s.empresa_id, s.id).then(setU, () => {}); }, [s.empresa_id, s.id]);
  if (!u) return null;
  return (
    <section className="sis-sec">
      <h2>Dónde se usa</h2>
      {!u.formularios.length && !u.tipos.length && <p className="sis-mut">Todavía en ningún sitio. Asóciala desde el editor de un formulario (🧠 Evaluación con IA) o en Grabaciones › Tipos de llamada.</p>}
      {!!u.formularios.length && <><b>Formularios</b><ul>{u.formularios.map((f) => <li key={f.id}><Link href={`/formularios/${f.id}`}>{f.nombre}</Link> · <Link href={`/formularios/${f.id}/respuestas`}>respuestas</Link></li>)}</ul></>}
      {!!u.tipos.length && <><b>Tipos de llamada</b><ul>{u.tipos.map((t) => <li key={t.id}><Link href="/llamadas/tipos">{t.nombre}</Link></li>)}</ul></>}
    </section>
  );
}

/** Evaluaciones de trabajadores con esta scorecard (una por persona y periodo), solo a mano. */
function Trabajadores({ s }: { s: Sistema }) {
  const { aviso } = useMarketing();
  const [eq, setEq] = useState<Persona[]>([]);
  const [evs, setEvs] = useState<EvalHumana[] | null>(null);
  const [quien, setQuien] = useState("");
  const [periodo, setPeriodo] = useState(() => new Date().toISOString().slice(0, 7));
  const [abierta, setAbierta] = useState<{ ref: string; periodo: string } | null>(null);
  const cargar = () => leerEvaluacionesTrabajadores(s.empresa_id, s.id).then(setEvs, (e) => aviso(e.message));
  useEffect(() => {
    leerEquipo(s.empresa_id).then((l) => setEq(l.filter((p) => p.activo)), () => {});
    leerEvaluacionesTrabajadores(s.empresa_id, s.id).then(setEvs, (e) => aviso(e.message));
  }, [s.empresa_id, s.id, aviso]);
  const nombre = (pid: string) => eq.find((p) => p.id === pid)?.nombre ?? "Alguien que ya no está";
  const porPersona = useMemo(() => {
    const m = new Map<string, EvalHumana[]>();
    for (const e of evs ?? []) m.set(e.ref_id, [...(m.get(e.ref_id) ?? []), e]);
    return [...m.entries()];
  }, [evs]);

  return (
    <section className="sis-sec">
      <h2>👥 Evaluar trabajadores con esta scorecard</h2>
      <p className="sis-mut">Una evaluación por persona y periodo. Solo la ven administradores y editores.</p>
      <div className="sis-fila" style={{ margin: "10px 0" }}>
        <label>Persona<select value={quien} onChange={(e) => setQuien(e.target.value)}><option value="">Elige…</option>{eq.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label>Periodo<input type="text" value={periodo} onChange={(e) => setPeriodo(e.target.value)} placeholder="2026-12, Q1 2027…" /></label>
        <button type="button" className="btn mini" disabled={!quien || !periodo.trim()} onClick={() => setAbierta({ ref: quien, periodo: periodo.trim() })}>Evaluar</button>
      </div>
      {abierta && (
        <EvaluacionScorecard key={abierta.ref + abierta.periodo} criterios={s.scorecard.criterios} origen="trabajador" refId={abierta.ref} periodo={abierta.periodo}
          empresaId={s.empresa_id} scorecardId={s.id} puedeEditar sinIA={null} titulo={`${nombre(abierta.ref)} · ${abierta.periodo}`} onGuardada={() => void cargar()} />
      )}
      {evs && !evs.length && <p className="sis-mut">Aún no hay evaluaciones.</p>}
      {porPersona.map(([pid, xs]) => (
        <div key={pid} style={{ marginTop: 8 }}>
          <b>{nombre(pid)}</b>
          <ul>
            {xs.map((e) => (
              <li key={e.id}>
                <button type="button" className="btn ghost mini" onClick={() => setAbierta({ ref: pid, periodo: e.periodo })}>{e.periodo || "Sin periodo"}</button>{" "}
                <NotaHumana e={e} /> <span className="sis-mut">{e.evaluador ?? ""}</span>{" "}
                <button type="button" className="btn ghost mini danger" onClick={async () => { if (!window.confirm("¿Borrar esta evaluación?")) return; try { await borrarEvaluacion(e.id!); if (abierta?.ref === pid && abierta.periodo === e.periodo) setAbierta(null); void cargar(); } catch (x) { aviso((x as Error).message); } }}>Borrar</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
