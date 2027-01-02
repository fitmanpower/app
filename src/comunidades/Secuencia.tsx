"use client";
// Secuencia de una campaña: fechas clave (clases, apertura de carrito…) y pasos anclados a ellas
// («5 días antes de Clase 1 a las 10:00»), con repetición opcional. Cada paso hace una o varias cosas:
// mensaje (texto, foto, vídeo, archivo o nota de voz), descripción, foto, nombre, cerrar/abrir el chat, pasar los grupos
// a otra campaña, crear un grupo o crear la siguiente campaña (copia con las fechas movidas). Lo ejecuta mkt-comunidades.
import { useCallback, useEffect, useMemo, useState } from "react";
import { VarsCampana } from "./VarsCampana";
import { useMarketing } from "@/marketing/Contexto";
import {
  claveDe, crearSerie, enlaceCampana, fechaHora, guardarCampana, leerPasosHechos, leerSeries, leerTodosNumeros, ofrecidos, pasoAt, subirArchivo, subirNotaDeVoz, varsCampana,
  type NumeroTodo,
  type AccionPaso, type Campana, type Hito, type Paso, type PasoHecho, type Serie, type TipoEnvio,
} from "./datos";
import { CamposMensaje } from "./CamposMensaje";
import { juntable, juntar, MAX_TANDA, mover } from "./tandas";
import { CampoFecha } from "./CampoFecha";
import { DetallePaso } from "./DetallePaso";
import { faltan } from "./mensaje";
import { aCampo, cerca, deCampo, diaCorto, diaLargo, horaDe, minutosCola, porDias } from "./horas";
import { Modal, type Datos } from "./VistaComunidades";
import { VariablesCampana } from "./AjustesCampana";

const nid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

const ACCIONES: { k: AccionPaso["tipo"]; t: string; ico: string }[] = [
  { k: "mensaje", t: "Mensaje", ico: "💬" },
  { k: "descripcion", t: "Cambiar descripción", ico: "📝" },
  { k: "foto", t: "Cambiar foto", ico: "🖼️" },
  { k: "nombre", t: "Cambiar nombre", ico: "✏️" },
  { k: "cerrar", t: "Cerrar el chat (solo admins)", ico: "🔒" },
  { k: "abrir", t: "Abrir el chat", ico: "🔓" },
  { k: "crear_grupo", t: "Crear un grupo nuevo", ico: "👥" },
  { k: "siguiente", t: "Crear la siguiente campaña", ico: "⏭️" },
  { k: "mover", t: "Pasar los grupos a otra campaña", ico: "↔️" },
];
const UNIDAD = { min: "minutos", h: "horas", d: "días" } as const;

export function descPaso(p: Paso, hitos: Hito[]) {
  const h = hitos.find((x) => x.k === p.ancla)?.nombre ?? "¿fecha?";
  const uni = UNIDAD[p.unidad ?? "d"];
  const cuando = !p.cuanto ? (p.unidad === "d" && p.hora ? `El día de ${h}` : `En el momento de ${h}`) : `${p.cuanto} ${p.cuanto === 1 ? uni.slice(0, -1) : uni} ${p.antes ? "antes" : "después"} de ${h}`;
  const hora = p.unidad === "d" && p.hora ? ` a las ${p.hora}` : "";
  const rep = p.repetir ? ` · se repite cada ${p.repetir.cada} ${{ h: "h", d: "días", sem: "semanas" }[p.repetir.unidad]} (${p.repetir.veces} veces)` : "";
  return cuando + hora + rep;
}

export function SecuenciaCampana({ d, c }: { d: Datos; c: Campana }) {
  const { sesion, aviso } = useMarketing();
  const [hechos, setHechos] = useState<PasoHecho[]>([]);
  const [ahora, setAhora] = useState(0);
  const [ed, setEd] = useState<Paso | null>(null);
  const [verFechas, setVerFechas] = useState(false);
  const cargar = useCallback(() => { leerPasosHechos(c.id).then((h) => { setHechos(h); setAhora(Date.now()); }, () => {}); }, [c.id]);
  useEffect(() => { cargar(); const t = setInterval(cargar, 30000); return () => clearInterval(t); }, [cargar]);
  const guardar = async (cambios: Partial<Campana>) => {
    try { await guardarCampana({ id: c.id, empresa_id: sesion.empresaId, ...cambios }); await d.recargar(); return true; }
    catch (e) { aviso((e as Error).message); return false; }
  };
  const pasos = c.secuencia;
  // Pasos desplegados para leerlos sin abrir el editor.
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const vars = useMemo(() => Object.fromEntries(varsCampana(c).map((v) => [v.k, v.v])), [c]);
  const grupos = d.grupos.filter((g) => g.campana_id === c.id && !g.fuera).length;
  // Línea de tiempo: cada paso (y cada repetición) con su fecha calculada.
  const linea = useMemo(() => pasos.flatMap((p) => Array.from({ length: p.repetir ? Math.min(60, Math.max(1, p.repetir.veces || 1)) : 1 }, (_, n) => ({ p, n, at: pasoAt(c.hitos, p, n) })))
    .sort((a, b) => (a.at?.getTime() ?? Infinity) - (b.at?.getTime() ?? Infinity)), [pasos, c.hitos]);
  const todos = linea.length > 0 && linea.every(({ p, n }) => abiertos.has(`${p.id}:${n}`));
  const estado = (p: Paso, n: number) => hechos.find((h) => h.paso_id === p.id && h.n === n);
  const fechasOrden = [...c.hitos].filter((h) => h.at).sort((a, b) => Date.parse(a.at!) - Date.parse(b.at!));

  return (
    <section className="com-seq">
      <div className="sis-sec">
        <div className="com-fila"><h3>📅 Fechas clave</h3><span className="sp" />
          {d.editor && <button type="button" className="btn mini" onClick={() => setVerFechas(true)}>{c.hitos.length ? "Editar fechas" : "+ Poner fechas"}</button>}</div>
        {c.edicion_id && <p className="sis-mut">🔁 Las fechas de las clases vienen del lanzamiento del embudo: si las mueves allí, se mueven aquí con todos sus pasos.</p>}
        {!c.hitos.length ? <p className="sis-mut">Pon las fechas importantes de esta campaña (Clase 1, Clase 2, Clase 3, cierre de carrito…). Los pasos de abajo se colocan solos respecto a ellas, y al llegar cada una se guarda una foto de las métricas.</p> : (
          <div className="com-chips">{fechasOrden.map((h) => <span key={h.k} className="com-chip">{h.nombre}: <b>{diaCorto(new Date(h.at!))}</b></span>)}
            {c.hitos.filter((h) => !h.at).map((h) => <span key={h.k} className="com-chip">{h.nombre}: <i>sin fecha</i></span>)}</div>
        )}
      </div>

      <VariablesCampana d={d} c={c} />

      <div className="sis-sec">
        <div className="com-fila"><h3>Pasos</h3><span className="sp" />
          {!!pasos.length && <button type="button" className="btn" onClick={() => setAbiertos(todos ? new Set() : new Set(linea.map(({ p, n }) => `${p.id}:${n}`)))}>{todos ? "Recoger todos" : "Leer todos"}</button>}
          {d.editor && <button type="button" className="btn primary" disabled={!c.hitos.length} title={c.hitos.length ? "" : "Pon antes las fechas clave"}
            onClick={() => setEd({ id: nid(), ancla: c.hitos[0]?.k ?? "", cuanto: 1, unidad: "d", antes: true, hora: "10:00", acciones: [] })}>+ Añadir paso</button>}
        </div>
        {!pasos.length && <div className="sis-vacio">Sin pasos. Ejemplo: «5 días antes de Clase 1 a las 10:00 → mensaje de bienvenida», «2 días antes → mensaje y cambio de foto», «1 día después de la última clase → pasar los grupos a la campaña siguiente».</div>}
        {!!pasos.length && <p className="sis-mut">Todas las horas son de España. Cada mensaje empieza a salir en ese minuto{grupos > 1 ? ` y va grupo a grupo: con ${grupos} grupos tarda alrededor de ${minutosCola(grupos, d.ajustes)} min en llegar a todos` : ""}.</p>}
        {porDias(linea).map((g) => (
          <div key={g.dia} className="com-dia">
            <h4>{g.at ? diaLargo(g.at, ahora || undefined) : "Sin fecha todavía"}{g.at && !!ahora && cerca(g.at, ahora) && <span>{cerca(g.at, ahora)}</span>}<small>{g.filas.length} {g.filas.length === 1 ? "paso" : "pasos"}</small></h4>
            <ul className="com-pasos">
              {g.filas.map(({ p, n, at }) => {
                const e = estado(p, n);
                const previo = ahora ? juntable(linea, linea.findIndex((x) => x.p === p && x.n === n), (x) => !estado(x, 0) && (pasoAt(c.hitos, x)?.getTime() ?? 0) > ahora) : null;
                const pasado = !!ahora && !!at && at.getTime() < ahora;
                const clave = `${p.id}:${n}`, abierto = abiertos.has(clave);
                const vacias = faltan(p.acciones.flatMap((a) => [a.envio?.texto, a.valor]), vars);
                return (
                  <li key={clave} className={(p.activo === false ? "off " : "") + (e?.estado ?? (pasado ? "saltado" : ""))}>
                    <span className="cuando">{at ? horaDe(at) : "—"}</span>
                    <div className="t">
                      <button type="button" className="ver" aria-expanded={abierto} title={abierto ? "Recoger" : "Leer el mensaje entero"}
                        onClick={() => setAbiertos((v) => { const x = new Set(v); if (!x.delete(clave)) x.add(clave); return x; })}>
                        <b><i aria-hidden>{abierto ? "▾" : "▸"}</i>{p.nombre || descPaso(p, c.hitos)}{n ? ` · repetición ${n + 1}` : ""}</b>
                        {p.nombre && <small>{descPaso(p, c.hitos)}</small>}
                        {!abierto && <span className="acc">{p.acciones.map((a) => <span key={a.id} title={ACCIONES.find((x) => x.k === a.tipo)?.t}>{ACCIONES.find((x) => x.k === a.tipo)?.ico} {resumenAccion(a, d)}</span>)}
                          {!p.acciones.length && <span className="sis-mut">Sin acciones</span>}</span>}
                      </button>
                      {!!vacias.length && <small className="r">⚠ Sin rellenar: {vacias.join(", ")}</small>}
                      {e && <small className={e.estado === "error" ? "r" : ""}>{e.estado === "hecho" ? `✓ Hecho ${fechaHora(e.hecho_at)}` : e.estado === "error" ? `⚠ ${e.error}` : e.estado === "enmarcha" ? "En marcha…" : "Saltado"}</small>}
                      {!e && p.activo === false ? <small>Apagado: no se hará</small>
                        : !e && pasado && <small className="sis-mut">Ya pasó sin hacerse (se creó o cambió la fecha después)</small>}
                    </div>
                    {d.editor && n === 0 && <div className="bts">
                      {previo && <button type="button" className="btn mini" title={`Pasar sus mensajes al paso anterior (${horaDe(pasoAt(c.hitos, previo)!)}) para que salgan seguidos`} onClick={() => {
                        const h = horaDe(pasoAt(c.hitos, previo)!);
                        if (confirm(`Este paso se junta con el de las ${h}: sus mensajes saldrán a las ${h}, justo después de los de ese paso. ¿Juntarlos?`)) void guardar({ secuencia: juntar(pasos, previo.id, p.id) });
                      }}>Juntar con el anterior</button>}
                      <button type="button" className="btn mini" onClick={() => setEd(p)}>Editar</button>
                      <button type="button" className="btn mini ghost" title="Duplicar paso" onClick={() => void guardar({ secuencia: [...pasos, { ...structuredClone(p), id: nid(), acciones: p.acciones.map((a) => ({ ...a, id: nid() })) }] })}>⧉</button>
                      <button type="button" className="btn mini ghost" aria-label="Quitar paso" onClick={() => { if (confirm("¿Quitar este paso?")) void guardar({ secuencia: pasos.filter((x) => x.id !== p.id) }); }}>✕</button>
                    </div>}
                    {abierto && <DetallePaso p={p} vars={vars} titulo={(a) => { const x = ACCIONES.find((y) => y.k === a.tipo); return `${x?.ico ?? ""} ${a.tipo === "mover" || a.tipo === "siguiente" ? resumenAccion(a, d) : x?.t ?? a.tipo}`; }} />}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <p className="sis-mut">Los mensajes salen por la cola anti-bloqueo (un grupo detrás de otro con pausas). Un paso nunca se hace dos veces; si su hora pasó hace más de 12 h cuando lo creas, se salta.</p>
      </div>

      <SerieCampana d={d} c={c} guardar={guardar} />

      {verFechas && <EditorFechas c={c} onCerrar={() => setVerFechas(false)} onGuardar={async (hitos) => { if (await guardar({ hitos })) setVerFechas(false); }} />}
      {ed && <EditorPaso d={d} c={c} p={ed} onCerrar={() => setEd(null)} onGuardar={async (p) => {
        const ok = await guardar({ secuencia: pasos.some((x) => x.id === p.id) ? pasos.map((x) => x.id === p.id ? p : x) : [...pasos, p] });
        if (ok) { setEd(null); aviso("Paso guardado"); }
      }} />}
    </section>
  );
}

function resumenAccion(a: AccionPaso, d: Datos) {
  if (a.tipo === "mensaje") return (a.envio?.texto ?? "").slice(0, 50) || ({ audio: "Nota de voz", imagen: "Imagen", video: "Vídeo", texto: "Mensaje" } as Record<string, string>)[a.envio?.tipo ?? "texto"];
  if (a.tipo === "nombre") return `«${a.valor ?? ""}»`;
  if (a.tipo === "descripcion") return "Descripción nueva";
  if (a.tipo === "mover") return a.destino === "siguiente" ? "A la siguiente campaña" : `A «${d.campanas.find((x) => x.id === a.destino)?.nombre ?? "?"}»`;
  if (a.tipo === "siguiente") return `Siguiente campaña (+${a.dias ?? 7} días)`;
  return ACCIONES.find((x) => x.k === a.tipo)?.t ?? a.tipo;
}

function EditorFechas({ c, onCerrar, onGuardar }: { c: Campana; onCerrar: () => void; onGuardar: (h: Hito[]) => Promise<void> }) {
  const [hitos, setHitos] = useState<Hito[]>(c.hitos.length ? c.hitos : [{ k: "", nombre: "Clase 1", at: null }]);
  const usados = (c.secuencia ?? []).map((p) => p.ancla);
  return (
    <Modal titulo="Fechas clave" onCerrar={onCerrar}>
      <div className="sis-ed">
        {hitos.map((h, i) => (
          <div key={i} className="com-fila">
            <input value={h.nombre} disabled={h.l} title={h.l ? "Viene del lanzamiento: cámbiala en el embudo" : undefined} onChange={(e) => setHitos(hitos.map((x, j) => j === i ? { ...x, nombre: e.target.value } : x))} placeholder="Clase 1" />
            <CampoFecha at={h.at} disabled={h.l} aria-label={`Fecha y hora de ${h.nombre || "la fecha"}`} onAt={(at) => setHitos(hitos.map((x, j) => j === i ? { ...x, at } : x))} />
            <button type="button" className="btn mini ghost" aria-label="Quitar fecha" disabled={h.l} onClick={() => {
              if (h.k && usados.includes(h.k) && !confirm("Hay pasos colocados respecto a esta fecha; se quedarán sin fecha. ¿Quitarla?")) return;
              setHitos(hitos.filter((_, j) => j !== i));
            }}>✕</button>
          </div>
        ))}
        <button type="button" className="btn mini" onClick={() => setHitos([...hitos, { k: "", nombre: `Clase ${hitos.length + 1}`, at: null }])}>+ Fecha</button>
        <small className="sis-mut">Las horas son de España. Si cambias una fecha, todos sus pasos se mueven con ella.</small>
        <div className="com-fila"><span className="sp" /><button type="button" className="btn primary" onClick={() => {
          const ks = new Set<string>();
          void onGuardar(hitos.filter((h) => h.nombre.trim()).map((h) => {
            let k = h.k || claveDe(h.nombre); while (!h.k && ks.has(k)) k += "_2";
            ks.add(k); return { ...h, nombre: h.nombre.trim(), k };
          }));
        }}>Guardar</button></div>
      </div>
    </Modal>
  );
}

function NumeroTrasMover({ valor, onCambiar }: { valor?: string; onCambiar: (v: string | undefined) => void }) {
  const { sesion, aviso } = useMarketing();
  const [nums, setNums] = useState<NumeroTodo[]>([]);
  useEffect(() => {
    let vivo = true;
    leerTodosNumeros(sesion.empresaId).then((l) => { if (vivo) setNums(l); }).catch((e) => { if (vivo) aviso((e as Error).message); });
    return () => { vivo = false; };
  }, [sesion.empresaId]);
  return <label>Número que envía después del cambio
    <select value={valor ?? ""} onChange={(e) => onCambiar(e.target.value || undefined)}>
      <option value="">Mantener el número de cada grupo</option>
      {ofrecidos(nums, valor).filter((n) => n.modo === "evo").map((n) => <option key={n.numero} value={n.numero}>{n.nombre}</option>)}
      {valor && !nums.some((n) => n.numero === valor && n.modo === "evo") && <option value={valor}>{valor}</option>}
    </select>
    <small className="sis-mut">Si cambias el número, tiene que estar dentro de los grupos y ser administrador.</small>
  </label>;
}

function EditorPaso({ d, c, p: inicial, onCerrar, onGuardar }: { d: Datos; c: Campana; p: Paso; onCerrar: () => void; onGuardar: (p: Paso) => Promise<void> }) {
  const { sesion, aviso } = useMarketing();
  const [p, setP] = useState<Paso>(inicial);
  const [archivos, setArchivos] = useState<Record<string, Blob>>({});
  const [ocupado, setOcupado] = useState(false);
  const [conv, setConv] = useState<number | null>(null);
  const set = (x: Partial<Paso>) => setP((v) => ({ ...v, ...x }));
  const setA = (id: string, x: Partial<AccionPaso>) => setP((v) => ({ ...v, acciones: v.acciones.map((a) => a.id === id ? { ...a, ...x } : a) }));
  const at = pasoAt(c.hitos, p);
  const nMens = p.acciones.filter((a) => a.tipo === "mensaje").length;
  const anadir = (tipo: AccionPaso["tipo"]) => set({ acciones: [...p.acciones, {
    id: nid(), tipo, ...(tipo === "mensaje" ? { envio: { tipo: "texto" as TipoEnvio, texto: "" } } : {}),
    ...(tipo === "siguiente" ? { dias: 7, crear_grupos: true } : {}), ...(tipo === "mover" ? { destino: "siguiente" } : {}),
    ...(tipo === "crear_grupo" ? { valor: `${c.nombre} {n}` } : {}),
  }] });
  const listo = async () => {
    if (!p.ancla) return aviso("Elige la fecha clave");
    if (!p.acciones.length) return aviso("Añade al menos una acción");
    setOcupado(true);
    try {
      const acciones: AccionPaso[] = [];
      for (const a of p.acciones) {
        const b = archivos[a.id];
        if (a.tipo === "mensaje" && b) {
          const nombre = b instanceof File ? b.name : `nota.${(b.type.split("/")[1] ?? "ogg").split(";")[0]}`;
          const voz = a.envio?.tipo === "audio";
          acciones.push({ ...a, envio: { ...a.envio!, media_ruta: voz ? await subirNotaDeVoz(sesion.empresaId, b, nombre, setConv) : await subirArchivo(sesion.empresaId, b, nombre), mime: voz ? "audio/ogg" : b.type || null } });
        } else if (a.tipo === "foto" && b) acciones.push({ ...a, ruta: await subirArchivo(sesion.empresaId, b, b instanceof File ? b.name : "foto.jpg") });
        else acciones.push(a);
      }
      const mal = acciones.find((a) => a.tipo === "mensaje" && !a.envio?.texto?.trim() && !a.envio?.media_ruta);
      if (mal) throw new Error("Hay un mensaje vacío");
      await onGuardar({ ...p, acciones });
    } catch (e) { aviso((e as Error).message); }
    setOcupado(false); setConv(null);
  };
  const otras = d.campanas.filter((x) => x.id !== c.id && x.estado !== "archivada");
  return (
    <Modal titulo="Paso de la secuencia" ancho onCerrar={onCerrar}>
<VarsCampana d={d} c={c}>
<div className="sis-ed">
        <label>Nombre (opcional)<input data-sinvar value={p.nombre ?? ""} onChange={(e) => set({ nombre: e.target.value })} placeholder="Calentamiento día 1" /></label>
        <div className="com-fila com-cuando">
          <input type="number" min={0} max={999} value={p.cuanto} onChange={(e) => set({ cuanto: Math.max(0, Number(e.target.value) || 0) })} aria-label="Cuánto" style={{ width: 70 }} />
          <select value={p.unidad} onChange={(e) => set({ unidad: e.target.value as Paso["unidad"] })} aria-label="Unidad"><option value="min">minutos</option><option value="h">horas</option><option value="d">días</option></select>
          <select value={p.antes ? "antes" : "despues"} onChange={(e) => set({ antes: e.target.value === "antes" })} aria-label="Antes o después"><option value="antes">antes de</option><option value="despues">después de</option></select>
          <select value={p.ancla} onChange={(e) => set({ ancla: e.target.value })} aria-label="Fecha clave">
            {c.hitos.map((h) => <option key={h.k} value={h.k}>{h.nombre}</option>)}
          </select>
          {p.unidad === "d" && <label className="com-check">a las <input type="time" value={p.hora ?? ""} onChange={(e) => set({ hora: e.target.value })} /></label>}
        </div>
        <small className="sis-mut">{at ? <>Se hace el <b>{diaLargo(at).toLowerCase()} a las {horaDe(at)}</b>, hora de España</> : "La fecha clave aún no tiene fecha"}{p.unidad === "d" && !p.hora ? " (a la misma hora que la fecha clave)" : ""}</small>
        <label className="com-check"><input type="checkbox" checked={!!p.repetir} onChange={(e) => set({ repetir: e.target.checked ? { cada: 1, unidad: "d", veces: 5 } : null })} /> Repetir</label>
        {p.repetir && (
          <div className="com-fila">
            cada <input type="number" min={1} max={99} value={p.repetir.cada} style={{ width: 60 }} onChange={(e) => set({ repetir: { ...p.repetir!, cada: Math.max(1, Number(e.target.value) || 1) } })} />
            <select value={p.repetir.unidad} onChange={(e) => set({ repetir: { ...p.repetir!, unidad: e.target.value as "h" | "d" | "sem" } })}><option value="h">horas</option><option value="d">días</option><option value="sem">semanas</option></select>
            , <input type="number" min={1} max={60} value={p.repetir.veces} style={{ width: 60 }} onChange={(e) => set({ repetir: { ...p.repetir!, veces: Math.min(60, Math.max(1, Number(e.target.value) || 1)) } })} /> veces en total
          </div>
        )}

        <h4>Qué se hace</h4>
        {p.acciones.map((a, i) => (
          <div key={a.id} className="com-accion">
            <div className="com-fila"><b>{ACCIONES.find((x) => x.k === a.tipo)?.ico} {ACCIONES.find((x) => x.k === a.tipo)?.t}{a.tipo === "mensaje" && nMens > 1 ? ` ${p.acciones.slice(0, i + 1).filter((x) => x.tipo === "mensaje").length}` : ""}</b><span className="sp" />
              <button type="button" className="btn mini ghost" disabled={i === 0} aria-label="Subir" onClick={() => set({ acciones: mover(p.acciones, i, i - 1) })}>↑</button>
              <button type="button" className="btn mini ghost" disabled={i === p.acciones.length - 1} aria-label="Bajar" onClick={() => set({ acciones: mover(p.acciones, i, i + 1) })}>↓</button>
              <button type="button" className="btn mini ghost" aria-label="Quitar" onClick={() => set({ acciones: p.acciones.filter((x) => x.id !== a.id) })}>✕</button></div>
            {a.tipo === "mensaje" && <>
              <CamposMensaje tipo={a.envio?.tipo ?? "texto"} texto={a.envio?.texto ?? ""} yaHay={!!a.envio?.media_ruta && !archivos[a.id]}
                onTipo={(tipo) => { setA(a.id, { envio: { ...a.envio!, tipo, media_ruta: null, mime: null } }); setArchivos(({ [a.id]: _x, ...r }) => r); }}
                onTexto={(texto) => setA(a.id, { envio: { ...a.envio!, texto } })}
                onArchivo={(b) => setArchivos((r) => { const n = { ...r }; if (b) n[a.id] = b; else delete n[a.id]; return n; })} />
            </>}
            {a.tipo === "nombre" && <input value={a.valor ?? ""} onChange={(e) => setA(a.id, { valor: e.target.value })} placeholder="Webinar · Clase 1 HOY {n}" />}
            {a.tipo === "descripcion" && <textarea rows={3} value={a.valor ?? ""} onChange={(e) => setA(a.id, { valor: e.target.value })} />}
            {a.tipo === "foto" && <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) setArchivos((r) => ({ ...r, [a.id]: f })); }} />}
            {a.tipo === "crear_grupo" && <input value={a.valor ?? ""} onChange={(e) => setA(a.id, { valor: e.target.value })} placeholder={`${c.nombre} {n}`} />}
            {a.tipo === "siguiente" && <div className="com-fila">
              <label>Fechas movidas<input type="number" min={1} max={365} value={a.dias ?? 7} style={{ width: 70 }} onChange={(e) => setA(a.id, { dias: Number(e.target.value) || 7 })} /> días</label>
              <label>Nombre<input value={a.nombre ?? ""} onChange={(e) => setA(a.id, { nombre: e.target.value })} placeholder={`${c.nombre} (siguiente)`} /></label>
              <label className="com-check"><input type="checkbox" checked={a.crear_grupos !== false} onChange={(e) => setA(a.id, { crear_grupos: e.target.checked })} /> Crearle su primer grupo</label>
              <small className="sis-mut">Copia esta campaña con sus fechas clave, secuencia y automatizaciones, todo movido esos días. Si está en una serie, el enlace fijo pasará a ella al empezar su captación.</small>
            </div>}
            {a.tipo === "mover" && <select value={a.destino ?? ""} onChange={(e) => setA(a.id, { destino: e.target.value })}>
              <option value="siguiente">La siguiente campaña (la creada por un paso anterior)</option>
              {otras.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>}
            {a.tipo === "mover" && <NumeroTrasMover valor={a.numero} onCambiar={(numero) => setA(a.id, { numero })} />}
          </div>
        ))}
        {nMens > 0 && nMens < MAX_TANDA && <button type="button" className="btn com-otro" onClick={() => anadir("mensaje")}>+ Añadir otro mensaje</button>}
        {nMens > 1 && <small className="sis-mut">En cada grupo los mensajes salen seguidos y en este orden, con unos segundos entre uno y otro.</small>}
        <div className="com-chips">{ACCIONES.filter((x) => x.k !== "mensaje" || !nMens).map((x) => <button key={x.k} type="button" className="com-chip" onClick={() => anadir(x.k)}>+ {x.ico} {x.t}</button>)}</div>
        <label className="com-check"><input type="checkbox" checked={p.activo !== false} onChange={(e) => set({ activo: e.target.checked })} /> Activo</label>
        <div className="com-fila"><span className="sp" />
          <button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="btn primary" disabled={ocupado} onClick={listo}>{conv !== null && ocupado ? `Preparando el audio… ${Math.round(conv * 100)} %` : ocupado ? "Guardando…" : "Guardar paso"}</button>
        </div>
      </div>
</VarsCampana>
    </Modal>
  );
}

/** Serie: un enlace fijo para los anuncios que lleva a la campaña que está captando (fechas de captación de cada una). */
function SerieCampana({ d, c, guardar }: { d: Datos; c: Campana; guardar: (x: Partial<Campana>) => Promise<boolean> }) {
  const { sesion, aviso } = useMarketing();
  const [series, setSeries] = useState<Serie[]>([]);
  const [nueva, setNueva] = useState("");
  useEffect(() => { leerSeries(sesion.empresaId).then(setSeries, () => {}); }, [sesion.empresaId]);
  const s = series.find((x) => x.id === c.serie_id);
  const hermanas = d.campanas.filter((x) => x.serie_id && x.serie_id === c.serie_id).sort((a, b) => (a.capta_desde ?? "").localeCompare(b.capta_desde ?? ""));
  return (
    <div className="sis-sec">
      <h3>🔁 Serie (webinars encadenados)</h3>
      <p className="sis-mut">Si haces una edición cada semana, mete las campañas en una serie y usa en los anuncios su <b>enlace fijo</b>: cada lead entra en la campaña que está captando ese día. Con el paso «Crear la siguiente campaña» la de la semana siguiente se crea sola con sus fechas.</p>
      {d.editor && <div className="com-fila">
        <select value={c.serie_id ?? ""} onChange={(e) => void guardar({ serie_id: e.target.value || null })} aria-label="Serie">
          <option value="">Sin serie</option>{series.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
        </select>
        <input value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder="Nueva serie: Webinar semanal" />
        <button type="button" className="btn mini" disabled={!nueva.trim()} onClick={async () => {
          try { const x = await crearSerie(sesion.empresaId, nueva); setSeries([...series, x]); setNueva(""); await guardar({ serie_id: x.id }); } catch (e) { aviso((e as Error).message); }
        }}>Crear</button>
      </div>}
      {s && <>
        <div className="com-enlace"><div><small>Enlace fijo de la serie «{s.nombre}»</small><code>{enlaceCampana(s.slug)}</code></div>
          <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(enlaceCampana(s.slug)).then(() => aviso("Copiado"))}>Copiar</button></div>
        <div className="com-fila">
          <label>Capta desde<input type="datetime-local" disabled={!d.editor} defaultValue={aCampo(c.capta_desde)} onBlur={(e) => void guardar({ capta_desde: deCampo(e.target.value) })} /></label>
          <label>hasta<input type="datetime-local" disabled={!d.editor} defaultValue={aCampo(c.capta_hasta)} onBlur={(e) => void guardar({ capta_hasta: deCampo(e.target.value) })} /></label>
        </div>
        <ul className="com-log">{hermanas.map((x) => <li key={x.id}><span>{x.id === c.id ? "▶" : "•"}</span><div>{x.nombre}<small>Capta {x.capta_desde ? fechaHora(x.capta_desde) : "—"} → {x.capta_hasta ? fechaHora(x.capta_hasta) : "—"}</small></div></li>)}</ul>
      </>}
    </div>
  );
}
