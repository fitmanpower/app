"use client";
// Pestaña Campañas: tarjetas por tipo (Webinar, Meteórico, Evergreen) y la ficha de cada campaña con sus grupos,
// enlace único con rotación, enlaces por origen, hitos y variables, acciones masivas, mover grupos y línea de tiempo.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import {
  TIPOS, borrarEnlace, cambioMasivo, claveDe, crearEnlace, crearGrupos, enlaceCampana, fechaHora, generarSecuencia, guardarCampana, guardarGrupo,
  leerEmbudo, leerEnlaces, leerMetricas, moverGrupos, num, pct, renovarInvitacion, slugDe, subirArchivo, topeDe, vincularGrupos,
  type Campana, type Embudo, type Enlace, type Grupo, type Hito, type Metricas, type TipoCampana,
} from "./datos";
import { Modal, type Datos } from "./VistaComunidades";

const copiar = (t: string, aviso: (s: string) => void) => navigator.clipboard.writeText(t).then(() => aviso("Copiado"), () => aviso(t));

export function Campanas({ d, sincronizar, sincronizando }: { d: Datos; sincronizar: () => Promise<void>; sincronizando: boolean }) {
  const params = useSearchParams();
  const cid = params.get("c");
  const c = d.campanas.find((x) => x.id === cid);
  if (c) return <FichaCampana d={d} c={c} sincronizar={sincronizar} sincronizando={sincronizando} />;
  return <ListaCampanas d={d} />;
}

// ─────────────────────────────── lista
function ListaCampanas({ d }: { d: Datos }) {
  const { sesion, aviso } = useMarketing();
  const router = useRouter();
  const ruta = usePathname();
  const [met, setMet] = useState<Record<string, Metricas>>({});
  const [nueva, setNueva] = useState(false);
  const [archivadas, setArchivadas] = useState(false);
  const ids = useMemo(() => d.campanas.map((c) => c.id), [d.campanas]);
  useEffect(() => { leerMetricas(sesion.empresaId, ids).then(setMet, (e) => aviso((e as Error).message)); }, [sesion.empresaId, ids, aviso]);
  const visibles = d.campanas.filter((c) => archivadas || c.estado !== "archivada");

  return (
    <section>
      <div className="com-fila">
        {d.editor && <button type="button" className="btn primary" onClick={() => setNueva(true)}>+ Nueva campaña</button>}
        <span className="sp" />
        <label className="com-check"><input type="checkbox" checked={archivadas} onChange={(e) => setArchivadas(e.target.checked)} /> Ver archivadas</label>
      </div>
      {!visibles.length && <div className="sis-vacio">Aún no hay campañas. Crea la primera y vincula los grupos que ya tienes en WhatsApp.</div>}
      {TIPOS.map((t) => {
        const cs = visibles.filter((c) => c.tipo === t.k);
        if (!cs.length) return null;
        return (
          <div key={t.k} className="sis-grupo">
            <h2>{t.ico} {t.t}</h2>
            <div className="com-cards">
              {cs.map((c) => {
                const m = met[c.id];
                const gs = d.grupos.filter((g) => g.campana_id === c.id);
                return (
                  <div key={c.id} className="com-card" role="link" tabIndex={0} onClick={() => router.push(`${ruta}?t=campanas&c=${c.id}`)} onKeyDown={(e) => { if (e.key === "Enter") router.push(`${ruta}?t=campanas&c=${c.id}`); }}>
                    <div className="t"><b>{c.nombre}</b><Estado c={c} /></div>
                    <div className="com-kpis">
                      <div><b>{num(m?.activos)}</b><small>miembros activos</small></div>
                      <div><b>{pct(m?.clic_entrada)}</b><small>clic → entrada</small></div>
                      <div><b>{pct(m?.retencion)}</b><small>retención</small></div>
                    </div>
                    <small className="sis-mut">{gs.length} grupo{gs.length === 1 ? "" : "s"} · {num(m?.huecos)} huecos libres{m?.congelada ? " · métricas congeladas" : ""}</small>
                    <button type="button" className="btn mini" onClick={(e) => { e.stopPropagation(); void copiar(enlaceCampana(c.slug), aviso); }}>🔗 Copiar enlace</button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {nueva && <NuevaCampana d={d} onCerrar={() => setNueva(false)} onCreada={(c) => { setNueva(false); router.push(`${ruta}?t=campanas&c=${c.id}`); }} />}
    </section>
  );
}

function Estado({ c }: { c: Campana }) {
  const t = { activa: "Activa", pausada: "Pausada", cerrada: "Cerrada", archivada: "Archivada" }[c.estado];
  return <span className={"sis-chip" + (c.estado === "activa" ? " y" : "")}>{c.congelada_at ? "❄ " : ""}{t}</span>;
}

function NuevaCampana({ d, onCerrar, onCreada }: { d: Datos; onCerrar: () => void; onCreada: (c: Campana) => void }) {
  const { sesion, aviso } = useMarketing();
  const [tipo, setTipo] = useState<TipoCampana>("webinar");
  const [nombre, setNombre] = useState("");
  const [plantilla, setPlantilla] = useState("");
  const [guardando, setGuardando] = useState(false);
  const ps = d.plantillas.filter((p) => p.tipo === tipo);
  const crear = async () => {
    if (!nombre.trim()) return aviso("Pon un nombre");
    setGuardando(true);
    try {
      const p = d.plantillas.find((x) => x.id === plantilla);
      const usados = new Set(d.campanas.map((c) => c.slug));
      let slug = slugDe(nombre), i = 2;
      while (usados.has(slug)) slug = `${slugDe(nombre)}-${i++}`;
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`; // único también entre empresas
      const c = await guardarCampana({
        empresa_id: sesion.empresaId, tipo, nombre: nombre.trim(), slug, plantilla_id: p?.id ?? null,
        hitos: (p?.hitos ?? []).map((h) => ({ k: h.k, nombre: h.nombre, at: null })),
        variables: Object.fromEntries((p?.variables ?? []).map((v) => [v, ""])),
      });
      await d.recargar();
      onCreada(c);
    } catch (e) { aviso((e as Error).message); }
    setGuardando(false);
  };
  return (
    <Modal titulo="Nueva campaña" onCerrar={onCerrar}>
      <div className="sis-ed">
        <label>Tipo
          <select value={tipo} onChange={(e) => { setTipo(e.target.value as TipoCampana); setPlantilla(""); }}>
            {TIPOS.map((t) => <option key={t.k} value={t.k}>{t.ico} {t.t}</option>)}
          </select>
        </label>
        <label>Nombre<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Webinar enero 2027" autoFocus /></label>
        <label>Plantilla de secuencia (opcional)
          <select value={plantilla} onChange={(e) => setPlantilla(e.target.value)}>
            <option value="">Sin plantilla</option>
            {ps.map((p) => <option key={p.id} value={p.id}>{p.nombre} ({p.mensajes.length} mensajes)</option>)}
          </select>
          <small className="sis-mut">Con plantilla solo tendrás que poner las fechas de los hitos y las variables: la secuencia se genera sola.</small>
        </label>
        <div className="com-fila"><button type="button" className="btn primary" disabled={guardando} onClick={crear}>{guardando ? "Creando…" : "Crear campaña"}</button></div>
      </div>
    </Modal>
  );
}

// ─────────────────────────────── ficha de una campaña
function FichaCampana({ d, c, sincronizar, sincronizando }: { d: Datos; c: Campana; sincronizar: () => Promise<void>; sincronizando: boolean }) {
  const { sesion, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const router = useRouter();
  const ruta = usePathname();
  const gs = useMemo(() => d.grupos.filter((g) => g.campana_id === c.id).sort((a, b) => a.orden - b.orden), [d.grupos, c.id]);
  const tope = topeDe(c, d.ajustes);
  const activo = gs.find((g) => g.invitacion && g.miembros < tope);
  const [emb, setEmb] = useState<Embudo | null>(null);
  const [enlaces, setEnlaces] = useState<Enlace[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<"vincular" | "crear" | "masivo" | "mover" | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const cargar = useCallback(() => {
    leerEmbudo(eid, c.id).then(setEmb, () => {});
    leerEnlaces(c.id).then(setEnlaces, () => {});
  }, [eid, c.id]);
  useEffect(() => { cargar(); }, [cargar]);
  const m = emb?.metricas;

  const cambiar = async (cambios: Partial<Campana>) => {
    try { await guardarCampana({ id: c.id, empresa_id: eid, ...cambios }); await d.recargar(); }
    catch (e) { aviso((e as Error).message); }
  };
  const subir = async (g: Grupo, dir: -1 | 1) => {
    const i = gs.findIndex((x) => x.id === g.id), j = i + dir;
    if (j < 0 || j >= gs.length) return;
    await Promise.all([guardarGrupo(g.id, { orden: gs[j].orden }), guardarGrupo(gs[j].id, { orden: g.orden })]).catch((e) => aviso((e as Error).message));
    await d.recargar();
  };
  const elegidos = sel.size ? [...sel] : gs.map((g) => g.id);

  return (
    <section className="com-ficha">
      <button type="button" className="btn ghost mini" onClick={() => router.push(`${ruta}?t=campanas`)}>← Campañas</button>
      <div className="com-cab">
        <div>
          <h2>{TIPOS.find((t) => t.k === c.tipo)?.ico} {c.nombre}</h2>
          <p className="sis-mut">{TIPOS.find((t) => t.k === c.tipo)?.t}{c.congelada_at ? ` · métricas congeladas el ${fechaHora(c.congelada_at)} (se movieron sus grupos)` : ""}</p>
        </div>
        {d.editor && (
          <select value={c.estado} onChange={(e) => cambiar({ estado: e.target.value as Campana["estado"] })} aria-label="Estado">
            <option value="activa">Activa</option><option value="pausada">Pausada</option><option value="cerrada">Cerrada</option><option value="archivada">Archivada</option>
          </select>
        )}
      </div>

      <div className="com-enlace">
        <div><small>Enlace único (lleva al grupo activo y rota al llenarse)</small><code>{enlaceCampana(c.slug)}</code>
          <small>Ahora: {activo ? `${activo.nombre ?? activo.jid} (${activo.miembros}/${tope})` : "ningún grupo con hueco y enlace"}</small></div>
        <button type="button" className="btn" onClick={() => copiar(enlaceCampana(c.slug), aviso)}>Copiar</button>
        {d.editor && (
          <label className="com-tope">Tope por grupo
            <input type="number" min={10} max={1024} defaultValue={tope} onBlur={(e) => { const v = Number(e.target.value); if (v && v !== tope) void cambiar({ tope: Math.min(1024, Math.max(10, v)) }); }} />
          </label>
        )}
      </div>

      {m && (
        <div className="com-kpis grande">
          <div><b>{num(m.activos)}</b><small>activos</small></div>
          <div><b>{num(m.clics)}</b><small>clics en enlace</small></div>
          <div><b>{num(m.entradas)}</b><small>entradas reales</small></div>
          <div><b>{pct(m.clic_entrada)}</b><small>clic → entrada</small></div>
          <div><b>{num(m.bajas)}</b><small>bajas</small></div>
          <div><b>{pct(m.retencion)}</b><small>retención</small></div>
          <div><b>{num(m.huecos)}</b><small>huecos libres</small></div>
        </div>
      )}

      {/* Grupos */}
      <div className="sis-sec">
        <div className="com-fila"><h3>Grupos</h3><span className="sp" />
          {d.editor && <>
            <button type="button" className="btn mini" onClick={() => setModal("vincular")}>Vincular grupos existentes</button>
            <button type="button" className="btn mini" onClick={() => setModal("crear")}>+ Crear grupo</button>
            <button type="button" className="btn mini" disabled={!gs.length} onClick={() => setModal("masivo")}>Acciones masivas{sel.size ? ` (${sel.size})` : ""}</button>
            <button type="button" className="btn mini" disabled={!gs.length} onClick={() => setModal("mover")}>Mover{sel.size ? ` (${sel.size})` : " todos"}</button>
          </>}
        </div>
        {!gs.length ? <div className="sis-vacio">Sin grupos. Vincula los que ya tienes en WhatsApp o crea uno nuevo.</div> : (
          <table className="com-tabla">
            <thead><tr>
              <th><input type="checkbox" aria-label="Elegir todos" checked={sel.size === gs.length} onChange={(e) => setSel(e.target.checked ? new Set(gs.map((g) => g.id)) : new Set())} /></th>
              <th>Grupo</th><th>Llenado</th><th>Estado</th><th>Enlace</th><th />
            </tr></thead>
            <tbody>
              {gs.map((g, i) => {
                const lleno = g.miembros >= tope;
                const est = !g.admin ? "No somos admin" : !g.invitacion ? "Sin enlace" : lleno ? "Lleno" : g.id === activo?.id ? "Activo (rotador)" : "En espera";
                return (
                  <tr key={g.id} className={g.id === activo?.id ? "on" : ""}>
                    <td><input type="checkbox" checked={sel.has(g.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(g.id); else n.delete(g.id); setSel(n); }} aria-label={`Elegir ${g.nombre}`} /></td>
                    <td><b>{g.nombre ?? g.jid}</b><small>{g.origen === "creado" ? "Creado aquí" : "Vinculado"}{g.cerrado ? " · 🔒 solo admins" : ""}</small></td>
                    <td><div className="com-barra-llen" title={`${g.miembros} / ${tope}`}><i style={{ width: `${Math.min(100, (g.miembros / tope) * 100)}%` }} className={lleno ? "r" : g.miembros > tope * 0.9 ? "a" : ""} /></div><small>{num(g.miembros)} / {num(tope)}</small></td>
                    <td><span className={"sis-chip" + (g.id === activo?.id ? " y" : "")}>{est}</span></td>
                    <td>{g.invitacion ? <button type="button" className="btn mini" onClick={() => copiar(g.invitacion!, aviso)}>Copiar</button> : "—"}
                      {d.editor && g.admin && <button type="button" className="btn mini ghost" disabled={ocupado === g.id} title="Volver a leer el enlace de WhatsApp"
                        onClick={async () => { setOcupado(g.id); try { await renovarInvitacion(eid, g.id); await d.recargar(); } catch (e) { aviso((e as Error).message); } setOcupado(null); }}>↻</button>}
                    </td>
                    <td className="com-orden">{d.editor && <>
                      <button type="button" className="btn mini ghost" disabled={i === 0} onClick={() => subir(g, -1)} aria-label="Antes en la rotación">↑</button>
                      <button type="button" className="btn mini ghost" disabled={i === gs.length - 1} onClick={() => subir(g, 1)} aria-label="Después en la rotación">↓</button>
                      <button type="button" className="btn mini ghost" title="Desvincular de la campaña" onClick={async () => { if (confirm("¿Quitar este grupo de la campaña? El grupo sigue en WhatsApp.")) { await guardarGrupo(g.id, { campana_id: null }).catch((e) => aviso((e as Error).message)); await d.recargar(); } }}>✕</button>
                    </>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <EnlacesOrigen c={c} enlaces={enlaces} setEnlaces={setEnlaces} editor={d.editor} origenes={emb?.origenes ?? []} />
      <HitosVariables key={JSON.stringify([c.hitos, c.variables, c.plantilla_id])} d={d} c={c} onSecuencia={cargar} />

      {/* Línea de tiempo */}
      <div className="sis-sec">
        <h3>Línea de tiempo de envíos</h3>
        {!emb?.envios.length ? <p className="sis-mut">Aún no hay envíos para esta campaña.</p> : (
          <ul className="com-timeline">
            {emb.envios.map((v) => (
              <li key={v.id} className={v.estado}>
                <span className="cuando">{fechaHora(v.programado_at)}</span>
                <div className="que"><b>{v.tipo === "audio" ? "🎤 Nota de voz" : v.tipo === "imagen" ? "📷 Imagen" : v.tipo === "video" ? "🎥 Vídeo" : "💬 Texto"}</b>
                  {v.motivo === "secuencia" ? " · secuencia" : v.motivo === "transicion" ? " · transición" : ""} · {estadoEnvio(v.estado)}
                  <p>{v.texto}</p></div>
                <div className="nums">
                  <span title="Grupos entregados">✓ {v.entregados}</span>
                  {v.fallidos > 0 && <span className="r" title="Grupos con fallo">✕ {v.fallidos}</span>}
                  <span title="Clics en sus enlaces">👆 {v.clics}</span>
                  <span className={v.bajas ? "r" : ""} title="Bajas en las 2 h siguientes">🚪 {v.bajas}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {modal === "vincular" && <Vincular d={d} c={c} onCerrar={() => setModal(null)} sincronizar={sincronizar} sincronizando={sincronizando} />}
      {modal === "crear" && <CrearGrupo d={d} c={c} onCerrar={() => setModal(null)} />}
      {modal === "masivo" && <Masivo d={d} ids={elegidos} onCerrar={() => setModal(null)} />}
      {modal === "mover" && <Mover d={d} c={c} ids={elegidos} onCerrar={() => { setModal(null); setSel(new Set()); }} />}
    </section>
  );
}
export const estadoEnvio = (e: string) => ({ borrador: "Borrador", programado: "Programado", enviando: "Enviando…", enviado: "Enviado", con_fallos: "Con fallos", cancelado: "Cancelado" } as Record<string, string>)[e] ?? e;

function EnlacesOrigen({ c, enlaces, setEnlaces, editor, origenes }: { c: Campana; enlaces: Enlace[]; setEnlaces: (e: Enlace[]) => void; editor: boolean; origenes: Embudo["origenes"] }) {
  const { sesion, aviso } = useMarketing();
  const [nuevo, setNuevo] = useState("");
  const datos = (o: string) => origenes.find((x) => x.origen === o);
  return (
    <div className="sis-sec">
      <h3>Enlaces por origen</h3>
      <p className="sis-mut">Todos llevan al mismo rotador; cada uno cuenta sus clics y las entradas reales que llegan justo después (estimado por hora).</p>
      <table className="com-tabla">
        <thead><tr><th>Origen</th><th>Enlace</th><th>Clics</th><th>Entradas</th><th /></tr></thead>
        <tbody>
          <tr><td>Enlace principal</td><td><code>{enlaceCampana(c.slug)}</code></td><td>{num(datos("Enlace principal")?.clics ?? 0)}</td><td>{num(datos("Enlace principal")?.entradas ?? 0)}</td><td /></tr>
          {enlaces.map((e) => (
            <tr key={e.id}><td>{e.origen}</td><td><code>{enlaceCampana(e.slug)}</code></td><td>{num(datos(e.origen)?.clics ?? 0)}</td><td>{num(datos(e.origen)?.entradas ?? 0)}</td>
              <td><button type="button" className="btn mini" onClick={() => copiar(enlaceCampana(e.slug), aviso)}>Copiar</button>
                {editor && <button type="button" className="btn mini ghost" onClick={async () => { if (!confirm(`¿Borrar el enlace «${e.origen}»?`)) return; await borrarEnlace(e.id).catch((x) => aviso((x as Error).message)); setEnlaces(enlaces.filter((x) => x.id !== e.id)); }}>✕</button>}</td></tr>
          ))}
        </tbody>
      </table>
      {editor && (
        <div className="com-fila">
          <input list="com-origenes" value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Anuncios, Orgánico IG, Email, Página de gracias…" />
          <datalist id="com-origenes">{["Anuncios", "Orgánico IG", "Email", "Página de gracias", "Stories", "Bio"].map((o) => <option key={o} value={o} />)}</datalist>
          <button type="button" className="btn mini" disabled={!nuevo.trim()} onClick={async () => {
            try { const e = await crearEnlace(sesion.empresaId, c, nuevo); setEnlaces([...enlaces, e]); setNuevo(""); } catch (x) { aviso((x as Error).message); }
          }}>+ Añadir enlace</button>
        </div>
      )}
    </div>
  );
}

/** Fechas hito, variables y plantilla de la campaña. */
function HitosVariables({ d, c, onSecuencia }: { d: Datos; c: Campana; onSecuencia: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [hitos, setHitos] = useState<Hito[]>(c.hitos);
  const [vars, setVars] = useState<[string, string][]>(Object.entries(c.variables));
  const [plantilla, setPlantilla] = useState(c.plantilla_id ?? "");
  const [guardando, setGuardando] = useState(false);
  const local = (s?: string | null) => { if (!s) return ""; const x = new Date(s); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const guardar = async (generar: boolean) => {
    setGuardando(true);
    try {
      await guardarCampana({ id: c.id, empresa_id: sesion.empresaId, hitos: hitos.filter((h) => h.nombre.trim()), variables: Object.fromEntries(vars.filter(([k]) => k.trim()).map(([k, v]) => [claveDe(k), v])), plantilla_id: plantilla || null });
      if (generar) { const n = await generarSecuencia(sesion.empresaId, c.id); aviso(`Secuencia generada: ${n} mensajes programados`); }
      else aviso("Guardado");
      await d.recargar(); onSecuencia();
    } catch (e) { aviso((e as Error).message); }
    setGuardando(false);
  };
  const p = d.plantillas.find((x) => x.id === plantilla);
  const cambiarPlantilla = (id: string) => {
    setPlantilla(id);
    const np = d.plantillas.find((x) => x.id === id);
    if (!np) return;
    // Se añaden los hitos y variables de la plantilla que falten (sin borrar fechas ya puestas).
    setHitos((hs) => [...hs, ...np.hitos.filter((h) => !hs.some((x) => x.k === h.k)).map((h) => ({ k: h.k, nombre: h.nombre, at: null }))]);
    setVars((vs) => [...vs, ...np.variables.filter((v) => !vs.some(([k]) => k === v)).map((v) => [v, ""] as [string, string])]);
  };
  return (
    <div className="sis-sec">
      <h3>Fechas hito y variables</h3>
      <p className="sis-mut">Al llegar cada hito se guarda una foto de las métricas (activos, entradas, bajas, retención). Los mensajes de la plantilla se programan respecto a estos hitos y se recolocan solos si cambias una fecha.</p>
      <div className="com-dos">
        <div>
          <h4>Hitos</h4>
          {hitos.map((h, i) => (
            <div key={i} className="com-fila">
              <input value={h.nombre} disabled={!d.editor} onChange={(e) => setHitos(hitos.map((x, j) => j === i ? { ...x, nombre: e.target.value, k: x.k || claveDe(e.target.value) } : x))} placeholder="Clase 1" />
              <input type="datetime-local" disabled={!d.editor} value={local(h.at)} onChange={(e) => setHitos(hitos.map((x, j) => j === i ? { ...x, at: e.target.value ? new Date(e.target.value).toISOString() : null } : x))} />
              {d.editor && <button type="button" className="btn mini ghost" onClick={() => setHitos(hitos.filter((_, j) => j !== i))} aria-label="Quitar hito">✕</button>}
            </div>
          ))}
          {d.editor && <button type="button" className="btn mini" onClick={() => setHitos([...hitos, { k: "", nombre: "", at: null }])}>+ Hito</button>}
        </div>
        <div>
          <h4>Variables</h4>
          {vars.map(([k, v], i) => (
            <div key={i} className="com-fila">
              <input value={k} disabled={!d.editor} onChange={(e) => setVars(vars.map((x, j) => j === i ? [e.target.value, x[1]] : x))} placeholder="link_clase_1" className="mono" />
              <input value={v} disabled={!d.editor} onChange={(e) => setVars(vars.map((x, j) => j === i ? [x[0], e.target.value] : x))} placeholder="https://…" />
              {d.editor && <button type="button" className="btn mini ghost" onClick={() => setVars(vars.filter((_, j) => j !== i))} aria-label="Quitar variable">✕</button>}
            </div>
          ))}
          {d.editor && <button type="button" className="btn mini" onClick={() => setVars([...vars, ["", ""]])}>+ Variable</button>}
          <small className="sis-mut">En los mensajes se escriben como {"{{link_clase_1}}"}.</small>
        </div>
      </div>
      {d.editor && (
        <div className="com-fila">
          <label>Plantilla
            <select value={plantilla} onChange={(e) => cambiarPlantilla(e.target.value)}>
              <option value="">Sin plantilla</option>
              {d.plantillas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
          </label>
          <span className="sp" />
          <button type="button" className="btn" disabled={guardando} onClick={() => guardar(false)}>Guardar</button>
          {p && <button type="button" className="btn primary" disabled={guardando} onClick={() => { if (confirm("Se rehace la secuencia pendiente de esta campaña con la plantilla. ¿Seguir?")) void guardar(true); }}>Guardar y generar secuencia ({p.mensajes.length})</button>}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────── modales de grupos
function Vincular({ d, c, onCerrar, sincronizar, sincronizando }: { d: Datos; c: Campana; onCerrar: () => void; sincronizar: () => Promise<void>; sincronizando: boolean }) {
  const { sesion, aviso } = useMarketing();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  const disp = d.grupos.filter((g) => g.campana_id !== c.id && (!q || (g.nombre ?? "").toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(!!a.campana_id) - Number(!!b.campana_id) || b.miembros - a.miembros);
  const nombreCamp = (id: string | null) => d.campanas.find((x) => x.id === id)?.nombre;
  const vincular = async () => {
    setOcupado(true);
    try {
      const r = await vincularGrupos(sesion.empresaId, c.id, [...sel]);
      const mal = r.filter((x) => !x.ok);
      aviso(mal.length ? `${r.length - mal.length} vinculados; ${mal.length} sin enlace (${mal[0].error})` : `${r.length} grupos vinculados`);
      await d.recargar(); onCerrar();
    } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };
  return (
    <Modal titulo={`Vincular grupos a «${c.nombre}»`} ancho onCerrar={onCerrar}>
      <div className="com-fila">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar grupo…" />
        <button type="button" className="btn mini" disabled={sincronizando} onClick={sincronizar}>{sincronizando ? "Sincronizando…" : "↻ Sincronizar grupos"}</button>
      </div>
      <p className="sis-mut">Grupos que ya existen en tus números. Al vincularlos se importa su enlace de invitación y sus miembros actuales (no cuentan como entradas nuevas). Para el enlace, nuestro número tiene que ser administrador.</p>
      <div className="com-lista-sel">
        {disp.map((g) => (
          <label key={g.id} className={"com-sel" + (sel.has(g.id) ? " on" : "")}>
            <input type="checkbox" checked={sel.has(g.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(g.id); else n.delete(g.id); setSel(n); }} />
            <span className="t"><b>{g.nombre ?? g.jid}</b><small>{num(g.miembros)} miembros · {g.admin ? "somos admin" : "⚠ no somos admin"}{g.campana_id ? ` · ahora en «${nombreCamp(g.campana_id)}»` : ""}</small></span>
          </label>
        ))}
        {!disp.length && <div className="sis-vacio">No hay grupos. Pulsa «Sincronizar grupos» para leerlos de WhatsApp.</div>}
      </div>
      <div className="com-fila"><span className="sp" /><button type="button" className="btn primary" disabled={!sel.size || ocupado} onClick={vincular}>{ocupado ? "Vinculando…" : `Vincular ${sel.size || ""}`}</button></div>
    </Modal>
  );
}

function CrearGrupo({ d, c, onCerrar }: { d: Datos; c: Campana; onCerrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [nombre, setNombre] = useState(`${c.nombre} {n}`);
  const [desc, setDesc] = useState("");
  const [cant, setCant] = useState(1);
  const [cerrar, setCerrar] = useState(true);
  const [bloquear, setBloquear] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  return (
    <Modal titulo="Crear grupos nuevos" onCerrar={onCerrar}>
      <div className="sis-ed">
        <label>Nombre<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} /><small className="sis-mut">{"{n}"} = número del grupo en la campaña.</small></label>
        <label>Descripción<textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
        <label>Cuántos<input type="number" min={1} max={10} value={cant} onChange={(e) => setCant(Number(e.target.value) || 1)} /></label>
        <label className="com-check"><input type="checkbox" checked={cerrar} onChange={(e) => setCerrar(e.target.checked)} /> Solo los administradores pueden escribir</label>
        <label className="com-check"><input type="checkbox" checked={bloquear} onChange={(e) => setBloquear(e.target.checked)} /> Solo los administradores pueden cambiar nombre, foto y descripción</label>
        <div className="com-fila"><button type="button" className="btn primary" disabled={ocupado} onClick={async () => {
          setOcupado(true);
          try { const r = await crearGrupos(sesion.empresaId, c.id, nombre, desc, cant, { cerrar, bloquear }); aviso(`${r.length} grupos creados`); await d.recargar(); onCerrar(); }
          catch (e) { aviso((e as Error).message); }
          setOcupado(false);
        }}>{ocupado ? "Creando (con pausas para no bloquear el número)…" : "Crear"}</button></div>
      </div>
    </Modal>
  );
}

function Masivo({ d, ids, onCerrar }: { d: Datos; ids: string[]; onCerrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [nombre, setNombre] = useState("");
  const [desc, setDesc] = useState<string | null>(null);
  const [foto, setFoto] = useState<File | null>(null);
  const [chat, setChat] = useState<"" | "abrir" | "cerrar">("");
  const [info, setInfo] = useState<"" | "bloquear" | "desbloquear">("");
  const [ocupado, setOcupado] = useState(false);
  const aplicar = async () => {
    setOcupado(true);
    try {
      const ruta = foto ? await subirArchivo(sesion.empresaId, foto, foto.name) : undefined;
      const r = await cambioMasivo(sesion.empresaId, ids, { nombre: nombre.trim() || undefined, descripcion: desc ?? undefined, foto: ruta, cerrar: chat ? chat === "cerrar" : undefined, bloquear: info ? info === "bloquear" : undefined });
      const mal = r.filter((x) => !x.ok);
      aviso(mal.length ? `${r.length - mal.length} cambiados; ${mal.length} con error: ${mal[0].error}` : `${r.length} grupos cambiados`);
      await d.recargar(); onCerrar();
    } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };
  return (
    <Modal titulo={`Acciones masivas · ${ids.length} grupos`} onCerrar={onCerrar}>
      <div className="sis-ed">
        <label>Nuevo nombre (vacío = no cambiar)<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Comunidad FitManPower {n}" /></label>
        <label className="com-check"><input type="checkbox" checked={desc !== null} onChange={(e) => setDesc(e.target.checked ? "" : null)} /> Cambiar descripción</label>
        {desc !== null && <textarea rows={4} value={desc} onChange={(e) => setDesc(e.target.value)} />}
        <label>Foto (vacío = no cambiar)<input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} /></label>
        <label>Chat
          <select value={chat} onChange={(e) => setChat(e.target.value as typeof chat)}>
            <option value="">No cambiar</option><option value="cerrar">Cerrar (solo administradores escriben)</option><option value="abrir">Abrir (todos escriben)</option>
          </select>
        </label>
        <label>Editar la info del grupo (nombre, foto, descripción)
          <select value={info} onChange={(e) => setInfo(e.target.value as typeof info)}>
            <option value="">No cambiar</option><option value="bloquear">Solo administradores</option><option value="desbloquear">Todos los miembros</option>
          </select>
        </label>
        <div className="com-fila"><button type="button" className="btn primary" disabled={ocupado || (!nombre.trim() && desc === null && !foto && !chat && !info)} onClick={aplicar}>{ocupado ? "Aplicando con pausas…" : "Aplicar a todos"}</button></div>
      </div>
    </Modal>
  );
}

function Mover({ d, c, ids, onCerrar }: { d: Datos; c: Campana; ids: string[]; onCerrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [destino, setDestino] = useState(d.campanas.find((x) => x.id !== c.id && x.tipo === "evergreen")?.id ?? "");
  const [congelar, setCongelar] = useState(d.ajustes?.auto.mover.congelar ?? true);
  const [nombre, setNombre] = useState("");
  const [desc, setDesc] = useState("");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  return (
    <Modal titulo={`Mover ${ids.length} grupo${ids.length === 1 ? "" : "s"} de «${c.nombre}»`} onCerrar={onCerrar}>
      <div className="sis-ed">
        <label>A la campaña
          <select value={destino} onChange={(e) => setDestino(e.target.value)}>
            <option value="">Elige…</option>
            {d.campanas.filter((x) => x.id !== c.id && x.estado !== "archivada").map((x) => <option key={x.id} value={x.id}>{TIPOS.find((t) => t.k === x.tipo)?.ico} {x.nombre}</option>)}
          </select>
        </label>
        <label className="com-check"><input type="checkbox" checked={congelar} onChange={(e) => setCongelar(e.target.checked)} /> Congelar las métricas de «{c.nombre}» (recomendado: no se contaminan los datos de esa edición)</label>
        <h4>Transición (opcional)</h4>
        <label>Renombrar grupos<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Comunidad FitManPower {n}" /></label>
        <label>Nueva descripción<textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
        <label>Mensaje de transición (se envía por la cola, con pausas)<textarea rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="¡Bienvenidas a la comunidad! A partir de ahora…" /></label>
        <div className="com-fila"><button type="button" className="btn primary" disabled={!destino || ocupado} onClick={async () => {
          setOcupado(true);
          try { await moverGrupos(sesion.empresaId, ids, destino, congelar, { nombre, descripcion: desc, mensaje: msg }); aviso("Grupos movidos"); await d.recargar(); onCerrar(); }
          catch (e) { aviso((e as Error).message); }
          setOcupado(false);
        }}>{ocupado ? "Moviendo…" : "Mover"}</button></div>
      </div>
    </Modal>
  );
}
