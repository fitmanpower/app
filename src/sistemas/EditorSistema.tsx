"use client";
// Un sistema: SOP o playbook (texto con formato) o scorecard (criterios con puntos, para qué se usa, dónde está asociada
// y, si es para trabajadores, sus evaluaciones con la misma tabla IA + persona).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerPuestos, type Puesto } from "@/configuracion/permisos";
import { leerEquipo } from "@/ventas/datos";
import type { Persona } from "@/ventas/logica";
import { EditorRico } from "@/formularios/vistas/EditorRico";
import { Rico } from "@/formularios/rico";
import {
  borrarEvaluacion, borrarSistema, guardarSistema, leerEvaluacionesTrabajadores, leerSistema, leerSistemas, nuevoIdCriterio, TIPOS_SISTEMA, USOS, usosDeScorecard,
  type CriterioSc, type EvalHumana, type Sistema, type UsoScorecard,
} from "./datos";
import { EvaluacionScorecard, NotaHumana } from "./Evaluacion";

const PLANTILLA_SOP = "**Objetivo:** qué se consigue con este procedimiento.\n**Quién lo hace:** puesto.\n**Cuándo:** en qué momento o con qué frecuencia.\n\n**Pasos**\n1. Primer paso\n2. Segundo paso\n3. Tercer paso\n\n**Cómo saber que está bien hecho**\n- Comprobación";
const PLANTILLA_PB = "**Para qué sirve:** situación o puesto.\n\n**Principios**\n- …\n\n**Guion / estructura**\n1. …\n\n**Objeciones frecuentes y cómo responder**\n- *«No tengo tiempo»* → …\n\n**Ejemplos buenos y malos**\n- …";

export function EditorSistema({ id }: { id: string }) {
  const { sesion, editor, aviso } = useMarketing();
  const router = useRouter();
  const [s, setS] = useState<Sistema | null | undefined>(undefined);
  const [cambios, setCambios] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const [puestos, setPuestos] = useState<Puesto[]>([]);
  const [areas, setAreas] = useState<string[]>([]);

  useEffect(() => {
    leerSistema(id).then(setS, (e) => { aviso(e.message); setS(null); });
    leerPuestos(sesion.empresaId).then(setPuestos, () => {});
    leerSistemas(sesion.empresaId).then((l) => setAreas([...new Set(l.map((x) => x.area?.trim()).filter(Boolean) as string[])].sort()), () => {});
  }, [id, sesion.empresaId, aviso]);

  if (s === undefined) return <p className="sis-mut">Cargando…</p>;
  if (!s) return <p className="sis-mut">No existe. <Link href="/sistemas">Volver a Sistemas</Link></p>;

  const set = (x: Partial<Sistema>) => { setS({ ...s, ...x }); setCambios(true); };
  const ks = s.scorecard.criterios;
  const setK = (i: number, x: Partial<CriterioSc>) => set({ scorecard: { ...s.scorecard, criterios: ks.map((k, j) => (j === i ? { ...k, ...x } : k)) } });
  const total = ks.reduce((a, k) => a + (Number(k.max) || 0), 0);
  const tipo = TIPOS_SISTEMA[s.tipo];

  const guardar = async () => {
    setGuardando(true);
    try {
      const g = await guardarSistema({
        ...s, titulo: s.titulo.trim() || "Sin título", area: s.area?.trim() || null,
        scorecard: { instrucciones: s.scorecard.instrucciones ?? "", criterios: ks.filter((k) => k.nombre.trim()).map((k) => ({ ...k, nombre: k.nombre.trim(), max: Math.max(1, Math.min(100, Math.round(Number(k.max) || 10))) })) },
      });
      setS(g); setCambios(false); aviso("Guardado");
    } catch (e) { aviso((e as Error).message); }
    setGuardando(false);
  };
  const quitar = async () => {
    try { await borrarSistema(s.id); router.push("/sistemas"); } catch (e) { aviso((e as Error).message); }
  };

  return (
    <div className="sis">
      <p><Link href="/sistemas" className="btn ghost mini">← Sistemas</Link></p>
      <div className="sis-ed">
        <div className="sis-fila" style={{ alignItems: "center" }}>
          <span style={{ fontSize: 26 }} aria-hidden>{tipo.ico}</span>
          <input type="text" className="titulo" style={{ flex: 1 }} value={s.titulo} disabled={!editor} onChange={(e) => set({ titulo: e.target.value })} aria-label="Título" />
          <span className="sis-chip">{tipo.t}</span>
          {s.archivado && <span className="sis-chip">Archivado</span>}
        </div>

        <div className="sis-fila">
          <label>Área
            <input type="text" list="sis-areas" value={s.area ?? ""} disabled={!editor} onChange={(e) => set({ area: e.target.value })} placeholder="Ventas, Setting, Coaches, Contratación…" />
            <datalist id="sis-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
          </label>
          <label style={{ flex: 2 }}>Descripción corta
            <input type="text" value={s.descripcion ?? ""} disabled={!editor} onChange={(e) => set({ descripcion: e.target.value })} placeholder="Para qué es, en una línea" />
          </label>
        </div>

        {puestos.length > 0 && (
          <div>
            <span className="sis-mut">Para qué puestos (si no marcas ninguno, lo ve todo el que entra en Sistemas)</span>
            <div className="sis-checks">
              {puestos.map((p) => (
                <label key={p.k}><input type="checkbox" disabled={!editor} checked={s.puestos.includes(p.k)}
                  onChange={(e) => set({ puestos: e.target.checked ? [...s.puestos, p.k] : s.puestos.filter((x) => x !== p.k) })} />{p.t}</label>
              ))}
            </div>
          </div>
        )}

        {s.tipo !== "scorecard" ? (
          editor ? (
            <>
              {!s.contenido?.trim() && <div className="sis-fila"><button type="button" className="btn mini" onClick={() => set({ contenido: s.tipo === "sop" ? PLANTILLA_SOP : PLANTILLA_PB })}>Empezar con la plantilla de {tipo.t}</button></div>}
              <EditorRico key={s.contenido?.trim() ? "c" : "v"} value={s.contenido ?? ""} onChange={(v) => set({ contenido: v })} filas={18} placeholder={s.tipo === "sop" ? "Paso a paso de cómo se hace…" : "Guion, principios, objeciones, ejemplos…"} />
            </>
          ) : s.contenido?.trim() ? <div className="sis-doc"><Rico texto={s.contenido} /></div> : <p className="sis-mut">Aún está vacío.</p>
        ) : (
          <>
            <div>
              <span className="sis-mut">Para qué se usa</span>
              <div className="sis-checks">
                {(Object.keys(USOS) as UsoScorecard[]).map((u) => (
                  <label key={u}><input type="checkbox" disabled={!editor} checked={s.usos.includes(u)} onChange={(e) => set({ usos: e.target.checked ? [...s.usos, u] : s.usos.filter((x) => x !== u) })} />{USOS[u]}</label>
                ))}
              </div>
            </div>
            <label>Qué buscamos (contexto para la IA)
              <textarea rows={4} disabled={!editor} value={s.scorecard.instrucciones ?? ""} onChange={(e) => set({ scorecard: { ...s.scorecard, instrucciones: e.target.value } })}
                placeholder="Ej.: buscamos setters que conecten con el lead, pregunten antes de vender y consigan la llamada sin presionar…" />
            </label>
            <h3 style={{ margin: "6px 0 0" }}>Criterios <small className="sis-mut">· total {total} puntos</small></h3>
            {ks.map((k, i) => (
              <div key={k.id} className="sis-crit">
                <div className="bar">
                  <input type="text" value={k.nombre} disabled={!editor} onChange={(e) => setK(i, { nombre: e.target.value })} placeholder="Nombre del criterio" />
                  <label style={{ flexDirection: "row", alignItems: "center" }}>Máx.<input type="number" min={1} max={100} value={k.max} disabled={!editor} onChange={(e) => setK(i, { max: Number(e.target.value) })} style={{ width: 70 }} /></label>
                  {editor && <>
                    <button type="button" className="btn mini" disabled={i === 0} onClick={() => { const l = [...ks]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; set({ scorecard: { ...s.scorecard, criterios: l } }); }} aria-label="Subir">↑</button>
                    <button type="button" className="btn mini danger" onClick={() => set({ scorecard: { ...s.scorecard, criterios: ks.filter((_, j) => j !== i) } })} aria-label="Quitar">✕</button>
                  </>}
                </div>
                <textarea rows={2} disabled={!editor} value={k.que ?? ""} onChange={(e) => setK(i, { que: e.target.value })} placeholder="Qué se valora: qué es una nota alta y qué es una baja" />
              </div>
            ))}
            {editor && <div className="sis-fila"><button type="button" className="btn mini" onClick={() => set({ scorecard: { ...s.scorecard, criterios: [...ks, { id: nuevoIdCriterio(), nombre: "", max: 10, que: "" }] } })}>+ Criterio</button></div>}
            <p className="sis-mut">Si cambias criterios, las nuevas evaluaciones de la IA usan los nuevos. Las notas ya puestas se quedan en los criterios que siguen existiendo.</p>
            <DondeSeUsa s={s} />
          </>
        )}

        {editor && (
          <div className="sis-pie">
            <button type="button" className="btn primary" disabled={!cambios || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar"}</button>
            {cambios && <span className="sis-mut">Cambios sin guardar</span>}
            <span className="sp" />
            <button type="button" className="btn ghost mini" onClick={async () => { try { const g = await guardarSistema({ id: s.id, empresa_id: s.empresa_id, archivado: !s.archivado }); setS({ ...s, archivado: g.archivado }); aviso(g.archivado ? "Archivado" : "Recuperado"); } catch (e) { aviso((e as Error).message); } }}>{s.archivado ? "Sacar del archivo" : "Archivar"}</button>
            {borrar ? <>
              <span className="sis-mut">{s.tipo === "scorecard" ? "Los formularios y tipos de llamada que la usan se quedan sin ella. " : ""}¿Borrar?</span>
              <button type="button" className="btn mini danger" onClick={quitar}>Sí, borrar</button>
              <button type="button" className="btn mini ghost" onClick={() => setBorrar(false)}>No</button>
            </> : <button type="button" className="btn ghost mini danger" onClick={() => setBorrar(true)}>Borrar</button>}
          </div>
        )}

        {s.tipo === "scorecard" && s.usos.includes("trabajadores") && !cambios && editor && <Trabajadores s={s} />}
      </div>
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
