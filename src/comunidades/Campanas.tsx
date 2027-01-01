"use client";
// Campañas (solo nombre) y la ficha de cada una con 4 pestañas: Grupos (enlace único con rotación, importar o crear grupos,
// acciones masivas, mover, enlaces por origen), Mensajes, Automatizaciones y Métricas.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { VarsCampana } from "./VarsCampana";
import { useMarketing } from "@/marketing/Contexto";
import {
  borrarCarpeta, borrarEnlace, cambioMasivo, crearEnlace, crearGrupos, duplicarCampana, enlaceCampana, fechaHora, guardarCampana, guardarCarpeta, guardarGrupo, guardarOrden,
  cfgGrupo, leerEmbudo, leerTodosNumeros, ofrecidos, leerEnlaces, leerGrupos, leerMetricas, moverGrupos, num, pct, reglasDe, renovarInvitacion, slugDe, subirArchivo, topeDe, vincularGrupos,
  type Campana, type Carpeta, type Embudo, type Enlace, type Grupo, type Metricas as TMetricas, type NumeroTodo,
} from "./datos";
import { coincide, ORDENES, ordenar, recolocar, type Orden } from "./orden";
import { porcentajes } from "./tarjeta";
import { Modal, type Datos } from "./VistaComunidades";
import { MensajesCampana } from "./Envios";
import { ReglasCampana } from "./Automatizaciones";
import { Metricas } from "./Metricas";
import { SecuenciaCampana } from "./Secuencia";
import { AjustesCampana } from "./AjustesCampana";

const copiar = (t: string, aviso: (s: string) => void) => navigator.clipboard.writeText(t).then(() => aviso("Copiado"), () => aviso(t));

export function Campanas({ d, sincronizar, sincronizando }: { d: Datos; sincronizar: () => Promise<void>; sincronizando: boolean }) {
  const params = useSearchParams();
  const cid = params.get("c");
  const c = d.campanas.find((x) => x.id === cid);
  if (c) return <FichaCampana d={d} c={c} sincronizar={sincronizar} sincronizando={sincronizando} />;
  return <ListaCampanas d={d} />;
}

// ─────────────────────────────── lista
/** Lo elegido en la lista se recuerda en este navegador, para que siga al volver de una campaña. */
function useRecordado(clave: string, def: string) {
  const [v, setV] = useState(() => { try { return localStorage.getItem(clave) ?? def; } catch { return def; } });
  return [v, useCallback((x: string) => { setV(x); try { localStorage.setItem(clave, x); } catch { /* sin almacenamiento */ } }, [clave])] as const;
}

function ListaCampanas({ d }: { d: Datos }) {
  const { sesion, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const router = useRouter();
  const ruta = usePathname();
  const [met, setMet] = useState<Record<string, TMetricas>>({});
  const [nueva, setNueva] = useState(false);
  const [busca, setBusca] = useState("");
  const [archivadas, setArchivadas] = useState(false);
  // Clave estable: cambiar el orden no vuelve a pedir las métricas.
  const clave = useMemo(() => d.campanas.map((c) => c.id).sort().join(), [d.campanas]);
  useEffect(() => { leerMetricas(eid, clave ? clave.split(",") : []).then(setMet, (e) => aviso((e as Error).message)); }, [eid, clave, aviso]);

  /** Carpeta que se ve: "" = todas, «sin» = las que no tienen, o su id. */
  const [elegida, setElegida] = useRecordado("com-carpeta", "");
  const [recordado, setOrden] = useRecordado("com-orden", "mio");
  const orden: Orden = ORDENES.find(([k]) => k === recordado)?.[0] ?? "mio";
  const [colocando, setColocando] = useState(false);
  /** Orden recién cambiado, mientras se guarda. */
  const [provisional, setProvisional] = useState<string[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [arrastrada, setArrastrada] = useState<string | null>(null);
  const [encima, setEncima] = useState<string | null>(null);

  const lista = ordenar(provisional ? d.campanas.map((c) => ({ ...c, orden: provisional.indexOf(c.id) })) : d.campanas, orden, (id) => met[id]?.activos ?? 0);
  const todas = lista.filter((c) => archivadas || c.estado !== "archivada");
  const actual = d.carpetas.find((k) => k.id === elegida), sueltas = todas.filter((c) => !c.carpeta_id).length;
  // Si la carpeta que se veía ya no está, se ven todas.
  const vista = actual ? actual.id : elegida === "sin" && sueltas && d.carpetas.length ? "sin" : "";
  // Al buscar se miran todas: las de cualquier carpeta y las archivadas.
  const buscando = !!busca.trim();
  const gruposDe = (id: string) => d.grupos.filter((g) => g.campana_id === id && !g.fuera);
  const visibles = buscando ? lista.filter((c) => coincide(busca, c.nombre, ...gruposDe(c.id).map((g) => g.nombre))) : vista ? todas.filter((c) => (vista === "sin" ? !c.carpeta_id : c.carpeta_id === vista)) : todas;
  const ids = visibles.map((c) => c.id);

  const hacer = async (f: () => Promise<unknown>, hecho = "") => {
    setOcupado(true);
    try { await f(); await d.recargar(); if (hecho) aviso(hecho); } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };
  const colocar = async (id: string, destino?: string) => {
    if (!destino || destino === id || ocupado) return;
    const nuevo = recolocar(lista.map((c) => c.id), ids, id, destino);
    setProvisional(nuevo);
    await hacer(() => guardarOrden(eid, nuevo));
    setProvisional(null);
  };
  const mover = (c: Campana, carpeta: string | null) => {
    if (ocupado || (c.carpeta_id ?? null) === carpeta) return;
    const k = d.carpetas.find((x) => x.id === carpeta);
    void hacer(() => guardarCampana({ id: c.id, empresa_id: eid, carpeta_id: carpeta }), k ? `Movida a «${k.nombre}»` : "Sacada de la carpeta");
  };
  const nombrar = (k?: Carpeta) => {
    const n = window.prompt("Nombre de la carpeta", k?.nombre ?? "")?.trim();
    if (n && n !== k?.nombre) void hacer(async () => { setElegida(await guardarCarpeta(eid, n, k?.id)); });
  };
  const quitar = (k: Carpeta) => {
    if (window.confirm(`¿Borrar la carpeta «${k.nombre}»? Sus campañas no se borran ni se paran: quedan sin carpeta.`)) void hacer(async () => { await borrarCarpeta(k.id); setElegida(""); }, "Carpeta borrada");
  };

  /** Soltar una tarjeta: sobre una carpeta la guarda ahí; sobre otra tarjeta ocupa su sitio. */
  const soltar = (clave: string, alSoltar: (c: Campana) => void) => ({
    onDragOver: (e: React.DragEvent) => { if (arrastrada) { e.preventDefault(); if (encima !== clave) setEncima(clave); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEncima(null); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); const c = d.campanas.find((x) => x.id === arrastrada); setArrastrada(null); setEncima(null); if (c) alSoltar(c); },
  });
  const pestana = (k: string, nombre: string, n: number, destino?: string | null) => (
    <button key={k} type="button" aria-pressed={!buscando && vista === k} className={encima === "k" + k ? "encima" : ""} onClick={() => { setElegida(k); setBusca(""); }}
      {...(destino === undefined ? {} : soltar("k" + k, (c) => mover(c, destino)))}>{nombre} <small>{n}</small></button>
  );

  return (
    <section>
      <div className="com-fila">
        {d.editor && <button type="button" className="btn primary" onClick={() => setNueva(true)}>+ Nueva campaña</button>}
        <input type="search" className="com-busca" value={busca} onChange={(e) => { setBusca(e.target.value); setColocando(false); }} onKeyDown={(e) => { if (e.key === "Escape") setBusca(""); }}
          placeholder="Buscar campaña o grupo…" aria-label="Buscar campaña o grupo" />
        <label className="com-check"><input type="checkbox" checked={archivadas} onChange={(e) => setArchivadas(e.target.checked)} /> Ver archivadas</label>
        <select aria-label="Ordenar las campañas" value={orden} onChange={(e) => { setOrden(e.target.value); setColocando(false); }}>
          {ORDENES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
        {d.editor && orden === "mio" && !buscando && ids.length > 1 && <button type="button" className="btn ghost" aria-pressed={colocando} onClick={() => setColocando(!colocando)}>{colocando ? "Listo" : "Cambiar orden"}</button>}
      </div>
      {(d.carpetas.length > 0 || d.editor) && <nav className="com-carpetas" aria-label="Carpetas">
        {d.carpetas.length > 0 && pestana("", "Todas", todas.length)}
        {d.carpetas.map((k) => pestana(k.id, `📁 ${k.nombre}`, todas.filter((c) => c.carpeta_id === k.id).length, k.id))}
        {d.carpetas.length > 0 && sueltas > 0 && pestana("sin", "Sin carpeta", sueltas, null)}
        {d.editor && <button type="button" className="nueva" onClick={() => nombrar()}>+ Nueva carpeta</button>}
      </nav>}
      {actual && !buscando && d.editor && <div className="com-carpeta"><h2>{actual.nombre}</h2><button type="button" className="btn ghost" onClick={() => nombrar(actual)}>Renombrar</button><button type="button" className="btn ghost" onClick={() => quitar(actual)} aria-label="Borrar carpeta">Borrar</button></div>}
      {colocando && <p className="sis-mut" style={{ margin: "0 0 10px" }}>Arrastra las tarjetas o usa las flechas. Se guarda solo.</p>}
      {buscando && visibles.length > 0 && <p className="sis-mut" role="status" style={{ margin: "0 0 10px" }}>{visibles.length === 1 ? "1 campaña encontrada" : `${visibles.length} campañas encontradas`}, en todas las carpetas.</p>}
      {!visibles.length && <div className="sis-vacio">{buscando ? `No hay ninguna campaña ni grupo con «${busca.trim()}».` : !actual ? "Aún no hay campañas. Crea la primera: solo hace falta el nombre. Dentro importas tus grupos (o creas nuevos), programas los mensajes y las automatizaciones."
        : d.campanas.some((c) => c.carpeta_id === actual.id) ? "Aquí solo hay campañas archivadas. Marca «Ver archivadas» para verlas."
        : "Esta carpeta está vacía. Lo que crees ahora se guarda aquí; para mover una que ya tienes, elige la carpeta en su tarjeta."}</div>}
      <div className="com-cards">
        {visibles.map((c, i) => {
          const m = met[c.id], p = porcentajes(m);
          const autos = reglasDe(c).filter((r) => r.activa !== false).length;
          const gs = gruposDe(c.id);
          // Si no es por su nombre, se dice qué grupo ha hecho que salga.
          const grupo = buscando && !coincide(busca, c.nombre) ? gs.find((g) => coincide(busca, c.nombre, g.nombre)) : undefined;
          const abrir = () => router.push(`${ruta}?c=${c.id}`);
          return (
            <div key={c.id} className={"com-card" + (arrastrada === c.id ? " arrastrada" : "") + (encima === c.id && arrastrada !== c.id ? " encima" : "")} role="link" tabIndex={0} onClick={abrir}
              onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) abrir(); }}
              draggable={d.editor && !ocupado} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.nombre); setArrastrada(c.id); }} onDragEnd={() => { setArrastrada(null); setEncima(null); }}
              {...(orden === "mio" && !buscando ? soltar(c.id, (x) => void colocar(x.id, c.id)) : {})}>
              <div className="t"><b>{c.nombre}</b><Estado c={c} /></div>
              {grupo && <small className="sis-mut">Grupo: {grupo.nombre}</small>}
              <div className="com-kpis">
                <div title="Veces que se ha abierto el enlace, sin contar repetidos ni la revisión de Meta"><b>{num(m?.clics)}</b><small>clics</small></div>
                <div title="Personas que han entrado en los grupos"><b>{num(m?.entradas)}</b><small>entradas</small></div>
                <div title="Personas que se han ido de los grupos"><b>{num(m?.bajas)}</b><small>salidas</small></div>
                <div title="Personas que hay ahora en los grupos"><b>{num(m?.activos)}</b><small>miembros</small></div>
                <div title={m && m.clics > 0 && m.entradas > m.clics ? "Ha entrado más gente que clics hay: también entran sin pasar por el enlace" : "De los que pulsan el enlace, cuántos entran (entradas entre clics)"}><b>{pct(p.entran)}</b><small>entran</small></div>
                <div title="Salidas entre todos los que han estado en los grupos (los que ya estaban y los que entraron)"><b>{pct(p.salen)}</b><small>se van</small></div>
              </div>
              <small className="sis-mut">{[
                gs.length === 1 ? "1 grupo" : `${gs.length} grupos`, `${num(m?.huecos)} huecos libres`, autos === 1 ? "1 automatización" : `${autos} automatizaciones`,
                m?.agendas ? `${num(m.agendas)} agendas` : "", m?.ventas ? `${num(m.ventas)} ventas` : "",
              ].filter(Boolean).join(" · ")}</small>
              <div className="pie" onClick={(e) => e.stopPropagation()}>
                {colocando ? <>
                  <button type="button" className="btn" disabled={ocupado || !i} onClick={() => colocar(c.id, ids[i - 1])} aria-label={`Poner antes «${c.nombre}»`}>↑ Antes</button>
                  <button type="button" className="btn" disabled={ocupado || i === ids.length - 1} onClick={() => colocar(c.id, ids[i + 1])} aria-label={`Poner después «${c.nombre}»`}>↓ Después</button>
                </> : <>
                  <button type="button" className="btn mini" onClick={() => void copiar(enlaceCampana(c.slug), aviso)}>🔗 Copiar enlace</button>
                  {d.editor && d.carpetas.length > 0 && <select aria-label={`Carpeta de «${c.nombre}»`} value={c.carpeta_id ?? ""} disabled={ocupado} onChange={(e) => mover(c, e.target.value || null)}>
                    <option value="">Sin carpeta</option>{d.carpetas.map((k) => <option key={k.id} value={k.id}>{k.nombre}</option>)}
                  </select>}
                </>}
              </div>
            </div>
          );
        })}
      </div>
      {nueva && <NuevaCampana d={d} carpeta={actual?.id} onCerrar={() => setNueva(false)} onCreada={(c) => { setNueva(false); router.push(`${ruta}?c=${c.id}`); }} />}
    </section>
  );
}

function Estado({ c }: { c: Campana }) {
  const t = { activa: "Activa", pausada: "Pausada", cerrada: "Cerrada", archivada: "Archivada" }[c.estado];
  return <span className={"sis-chip" + (c.estado === "activa" ? " y" : "")}>{c.congelada_at ? "❄ " : ""}{t}</span>;
}

function NuevaCampana({ d, carpeta, onCerrar, onCreada }: { d: Datos; /** La que se está viendo: ahí se guarda. */ carpeta?: string; onCerrar: () => void; onCreada: (c: Campana) => void }) {
  const { sesion, aviso } = useMarketing();
  const [nombre, setNombre] = useState("");
  const [guardando, setGuardando] = useState(false);
  const crear = async () => {
    if (!nombre.trim()) return aviso("Pon un nombre");
    setGuardando(true);
    try {
      const usados = new Set(d.campanas.map((c) => c.slug));
      let slug = slugDe(nombre), i = 2;
      while (usados.has(slug)) slug = `${slugDe(nombre)}-${i++}`;
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`; // único también entre empresas
      const c = await guardarCampana({ empresa_id: sesion.empresaId, nombre: nombre.trim(), slug, ...(carpeta ? { carpeta_id: carpeta } : {}) });
      await d.recargar();
      onCreada(c);
    } catch (e) { aviso((e as Error).message); }
    setGuardando(false);
  };
  return (
    <Modal titulo="Nueva campaña" onCerrar={onCerrar}>
      <form className="sis-ed" onSubmit={(e) => { e.preventDefault(); void crear(); }}>
        <label>Nombre<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Webinar enero 2027" autoFocus /></label>
        <div className="com-fila"><span className="sp" /><button type="submit" className="btn primary" disabled={guardando}>{guardando ? "Creando…" : "Crear campaña"}</button></div>
      </form>
    </Modal>
  );
}

// ─────────────────────────────── ficha de una campaña
function FichaCampana({ d, c, sincronizar, sincronizando }: { d: Datos; c: Campana; sincronizar: () => Promise<void>; sincronizando: boolean }) {
  const { sesion, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const pest = (params.get("p") ?? "grupos") as "grupos" | "secuencia" | "mensajes" | "auto" | "metricas" | "ajustes";
  const gs = useMemo(() => d.grupos.filter((g) => g.campana_id === c.id).sort((a, b) => a.orden - b.orden), [d.grupos, c.id]);
  const tope = topeDe(c, d.ajustes);
  const activo = gs.find((g) => g.invitacion && g.miembros < tope);
  const [emb, setEmb] = useState<Embudo | null>(null);
  const [enlaces, setEnlaces] = useState<Enlace[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<"vincular" | "crear" | "masivo" | "mover" | "duplicar" | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [nums, setNums] = useState<NumeroTodo[]>([]);
  useEffect(() => { leerTodosNumeros(eid).then((n) => setNums(n.filter((x) => x.modo === "evo")), () => {}); }, [eid]);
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
      <button type="button" className="btn ghost mini" onClick={() => router.push(ruta)}>← Campañas</button>
      <div className="com-cab">
        <div>
          {d.editor
            ? <input className="com-titulo" defaultValue={c.nombre} aria-label="Nombre de la campaña" onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.nombre) void cambiar({ nombre: v }); }} />
            : <h2>{c.nombre}</h2>}
          {c.congelada_at && <p className="sis-mut">Métricas congeladas el {fechaHora(c.congelada_at)} (se movieron sus grupos)</p>}
        </div>
        {d.editor && <button type="button" className="btn" onClick={() => setModal("duplicar")} title="Copia la campaña con su secuencia y automatizaciones, con las fechas movidas">⧉ Duplicar con otras fechas</button>}
        {d.editor && (
          <select value={c.estado} onChange={(e) => cambiar({ estado: e.target.value as Campana["estado"] })} aria-label="Estado">
            <option value="activa">Activa</option><option value="pausada">Pausada</option><option value="cerrada">Cerrada</option><option value="archivada">Archivada</option>
          </select>
        )}
      </div>

      <nav className="sis-tabs com-tabs" aria-label="Pestañas de la campaña">
        {([["grupos", `Grupos (${gs.filter((g) => !g.fuera).length})`], ["secuencia", `Secuencia (${c.secuencia.length})`], ["mensajes", "Mensajes sueltos"], ["auto", `Automatizaciones (${reglasDe(c).length})`], ["metricas", "Métricas"], ["ajustes", "⚙ Ajustes"]] as const).map(([k, t]) => (
          <button key={k} type="button" className={"sis-tab" + (pest === k ? " on" : "")} onClick={() => router.push(`${ruta}?c=${c.id}&p=${k}`)}>{t}</button>
        ))}
      </nav>

      {pest === "secuencia" ? <SecuenciaCampana d={d} c={c} />
        : pest === "mensajes" ? <MensajesCampana d={d} c={c} />
        : pest === "auto" ? <ReglasCampana d={d} c={c} />
        : pest === "metricas" ? <Metricas d={d} c={c} />
        : pest === "ajustes" ? <AjustesCampana key={c.id} d={d} c={c} />
        : <>
      <div className="com-enlace">
        <div><small>Enlace único (lleva al grupo activo y rota al llenarse)</small><code>{enlaceCampana(c.slug)}</code>
          <small>Ahora: {activo ? `${activo.nombre ?? activo.jid} (${activo.miembros}/${tope})` : "ningún grupo con hueco y enlace"}</small></div>
        <button type="button" className="btn" onClick={() => copiar(enlaceCampana(c.slug), aviso)}>Copiar</button>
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
            <button type="button" className="btn mini" onClick={() => setModal("vincular")}>Importar grupos que ya tengo</button>
            <button type="button" className="btn mini" onClick={() => setModal("crear")}>+ Crear grupos</button>
            <button type="button" className="btn mini" disabled={!gs.length} onClick={() => setModal("masivo")}>Acciones masivas{sel.size ? ` (${sel.size})` : ""}</button>
            <button type="button" className="btn mini" disabled={!gs.length} onClick={() => setModal("mover")}>Mover{sel.size ? ` (${sel.size})` : " todos"}</button>
          </>}
        </div>
        {!gs.length ? <div className="sis-vacio">Sin grupos. Importa los que ya tienes en WhatsApp o crea grupos nuevos.</div> : (
          <table className="com-tabla">
            <thead><tr>
              <th><input type="checkbox" aria-label="Elegir todos" checked={sel.size === gs.length} onChange={(e) => setSel(e.target.checked ? new Set(gs.map((g) => g.id)) : new Set())} /></th>
              <th>Grupo</th><th>Llenado</th><th>Estado</th>{nums.length > 1 && <th>Envía</th>}<th>Enlace</th><th />
            </tr></thead>
            <tbody>
              {gs.map((g, i) => {
                const lleno = g.miembros >= tope;
                const est = g.fuera ? "Ya no estamos en el grupo" : !g.admin ? "No somos admin" : !g.invitacion ? "Sin enlace" : lleno ? "Lleno" : g.id === activo?.id ? "Activo (rotador)" : "En espera";
                return (
                  <tr key={g.id} className={g.id === activo?.id ? "on" : ""}>
                    <td><input type="checkbox" checked={sel.has(g.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(g.id); else n.delete(g.id); setSel(n); }} aria-label={`Elegir ${g.nombre}`} /></td>
                    <td><b>{g.nombre ?? g.jid}</b><small>{g.origen === "creado" ? "Creado aquí" : "Vinculado"}{g.cerrado ? " · 🔒 solo admins" : ""}</small></td>
                    <td><div className="com-barra-llen" title={`${g.miembros} / ${tope}`}><i style={{ width: `${Math.min(100, (g.miembros / tope) * 100)}%` }} className={lleno ? "r" : g.miembros > tope * 0.9 ? "a" : ""} /></div><small>{num(g.miembros)} / {num(tope)}</small></td>
                    <td><span className={"sis-chip" + (g.id === activo?.id ? " y" : "")}>{est}</span></td>
                    {nums.length > 1 && <td>
                      <select value={g.numero ?? ""} disabled={!d.editor} aria-label="Número que manda los mensajes en este grupo" title="Número que manda los mensajes en este grupo (tiene que estar dentro y ser administrador)"
                        onChange={async (e) => { await guardarGrupo(g.id, { numero: e.target.value || null }).catch((er) => aviso((er as Error).message)); await d.recargar(); }}>
                        {!g.numero && <option value="">—</option>}
                        {ofrecidos(nums, g.numero).map((n) => <option key={n.numero} value={n.numero}>{n.nombre}</option>)}
                      </select>
                    </td>}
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
      </>}

      {modal === "vincular" && <Vincular d={d} c={c} onCerrar={() => setModal(null)} sincronizar={sincronizar} sincronizando={sincronizando} />}
      {modal === "duplicar" && <Duplicar d={d} c={c} onCerrar={() => setModal(null)} onHecho={(id) => { setModal(null); router.push(`${ruta}?c=${id}&p=secuencia`); }} />}
      {modal === "crear" && <CrearGrupo d={d} c={c} onCerrar={() => setModal(null)} />}
      {modal === "masivo" && <Masivo d={d} c={c} ids={elegidos} onCerrar={() => setModal(null)} />}
      {modal === "mover" && <Mover d={d} c={c} ids={elegidos} onCerrar={() => { setModal(null); setSel(new Set()); }} />}
    </section>
  );
}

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

function Vincular({ d, c, onCerrar, sincronizar, sincronizando }: { d: Datos; c: Campana; onCerrar: () => void; sincronizar: () => Promise<void>; sincronizando: boolean }) {
  const { sesion, aviso } = useMarketing();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  const [hechos, setHechos] = useState(0);
  const [grupos, setGrupos] = useState<Grupo[]>(d.grupos);
  const pendientes = grupos.filter((g) => !g.fuera && !g.info_at).length;
  // Al abrir: si aún no hay grupos leídos, se sincroniza solo. Mientras quedan grupos por leer, la lista se refresca cada 5 s.
  const arrancado = useRef(false);
  useEffect(() => {
    if (arrancado.current) return;
    arrancado.current = true;
    if (!d.grupos.some((g) => !g.fuera)) void sincronizar().then(() => leerGrupos(sesion.empresaId)).then(setGrupos, () => {});
  }, [d.grupos, sincronizar, sesion.empresaId]);
  useEffect(() => {
    if (!pendientes && !sincronizando) return;
    const t = setInterval(() => { leerGrupos(sesion.empresaId).then(setGrupos, () => {}); }, 5000);
    return () => clearInterval(t);
  }, [pendientes, sincronizando, sesion.empresaId]);
  const disp = grupos.filter((g) => !g.fuera && g.campana_id !== c.id && (!q || (g.nombre ?? "").toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(!!a.campana_id) - Number(!!b.campana_id) || Number(!a.info_at) - Number(!b.info_at) || Number(b.admin) - Number(a.admin) || b.miembros - a.miembros);
  const nombreCamp = (id: string | null) => d.campanas.find((x) => x.id === id)?.nombre;
  const vincular = async () => {
    setOcupado(true);
    try {
      setHechos(0);
      const r = await vincularGrupos(sesion.empresaId, c.id, [...sel], setHechos);
      const mal = r.filter((x) => !x.ok);
      aviso(mal.length ? `${r.length - mal.length} importados; ${mal.length} sin enlace (${mal[0].error})` : `${r.length} grupos importados`);
      await d.recargar(); onCerrar();
    } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };
  return (
    <Modal titulo={`Importar grupos a «${c.nombre}»`} ancho onCerrar={() => { void d.recargar(); onCerrar(); }}>
      <div className="com-fila">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar grupo…" style={{ flex: 1 }} />
        <button type="button" className="btn mini" disabled={sincronizando} onClick={() => sincronizar().then(() => leerGrupos(sesion.empresaId)).then(setGrupos, () => {})}>{sincronizando ? "Buscando grupos…" : "↻ Volver a buscar"}</button>
      </div>
      <p className="sis-mut">
        Los grupos en los que están tus números de WhatsApp. Al importarlos se guarda su enlace de invitación y los miembros que ya tienen (no cuentan como entradas nuevas). Para el enlace, tu número tiene que ser administrador.
        {pendientes > 0 && <b> Leyendo los datos de {pendientes} grupos (miembros y si eres admin)…</b>}
      </p>
      {disp.length > 0 && (() => {
        const todos = disp.every((g) => sel.has(g.id));
        return (
          <label className="com-check com-todos">
            <input type="checkbox" checked={todos} onChange={() => { const n = new Set(sel); for (const g of disp) { if (todos) n.delete(g.id); else n.add(g.id); } setSel(n); }} />
            {todos ? "Quitar todos" : `Seleccionar todos${q ? " los encontrados" : ""} (${disp.length})`}
            {!todos && disp.some((g) => g.info_at && !g.admin) && <small className="sis-mut"> · los que no eres admin entran sin enlace de invitación</small>}
          </label>
        );
      })()}
      <div className="com-lista-sel">
        {disp.map((g) => (
          <label key={g.id} className={"com-sel" + (sel.has(g.id) ? " on" : "")}>
            <input type="checkbox" checked={sel.has(g.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(g.id); else n.delete(g.id); setSel(n); }} />
            {g.foto ? <img src={g.foto} alt="" className="com-foto" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <span className="com-foto" aria-hidden />}
            <span className="t"><b>{g.nombre ?? "Grupo sin nombre"}</b><small>{!g.info_at ? "leyendo…" : `${num(g.miembros)} miembros · ${g.admin ? "eres admin" : "⚠ no eres admin"}`}{g.campana_id ? ` · ahora en «${nombreCamp(g.campana_id)}»` : ""}</small></span>
          </label>
        ))}
        {!disp.length && <div className="sis-vacio">{sincronizando ? "Buscando tus grupos en WhatsApp…" : "No hay grupos. Pulsa «Volver a buscar»."}</div>}
      </div>
      <div className="com-fila"><small className="sis-mut">{sel.size ? `${sel.size} elegidos` : ""}</small><span className="sp" /><button type="button" className="btn primary" disabled={!sel.size || ocupado} onClick={vincular}>{ocupado ? `Importando… ${hechos}/${sel.size}` : `Importar ${sel.size || ""}`}</button></div>
    </Modal>
  );
}

function CrearGrupo({ d, c, onCerrar }: { d: Datos; c: Campana; onCerrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const cfg = cfgGrupo(c);
  const [nombre, setNombre] = useState(cfg.nombre?.trim() || `{{campana}} {n}`);
  const [desc, setDesc] = useState(cfg.descripcion ?? "");
  const [cant, setCant] = useState(cfg.cantidad ?? 1);
  const [cerrar, setCerrar] = useState(cfg.cerrar !== false);
  const [bloquear, setBloquear] = useState(cfg.bloquear !== false);
  const [ocupado, setOcupado] = useState(false);
  return (
    <Modal titulo="Crear grupos nuevos" onCerrar={onCerrar}>
<VarsCampana d={d} c={c}>
<div className="sis-ed">
        <label>Nombre<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} /><small className="sis-mut">{"{n}"} = número del grupo en la campaña. Lo de aquí sale de ⚙ Ajustes de la campaña{cfg.foto ? " (también la foto)" : ""}.</small></label>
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
</VarsCampana>
    </Modal>
  );
}

function Masivo({ d, c, ids, onCerrar }: { d: Datos; c: Campana; ids: string[]; onCerrar: () => void }) {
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
<VarsCampana d={d} c={c}>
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
</VarsCampana>
    </Modal>
  );
}

function Mover({ d, c, ids, onCerrar }: { d: Datos; c: Campana; ids: string[]; onCerrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [destino, setDestino] = useState("");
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
            {d.campanas.filter((x) => x.id !== c.id && x.estado !== "archivada").map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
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

function Duplicar({ d, c, onCerrar, onHecho }: { d: Datos; c: Campana; onCerrar: () => void; onHecho: (id: string) => void }) {
  const { sesion, aviso } = useMarketing();
  const [dias, setDias] = useState(7);
  const [nombre, setNombre] = useState("");
  const [ocupado, setOcupado] = useState(false);
  return (
    <Modal titulo={`Duplicar «${c.nombre}»`} onCerrar={onCerrar}>
      <div className="sis-ed">
        <label>Nombre de la nueva<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={`${c.nombre} (siguiente)`} /></label>
        <label>Mover todas las fechas<span className="com-fila"><input type="number" min={1} max={365} value={dias} style={{ width: 80 }} onChange={(e) => setDias(Number(e.target.value) || 7)} /> días</span></label>
        <p className="sis-mut">Se copian las fechas clave, la secuencia, las automatizaciones, el tope, el número y la serie. Los grupos no: créalos o impórtalos en la nueva.</p>
        <div className="com-fila"><span className="sp" /><button type="button" className="btn primary" disabled={ocupado} onClick={async () => {
          setOcupado(true);
          try { const id = await duplicarCampana(sesion.empresaId, c.id, dias, nombre.trim()); await d.recargar(); aviso("Campaña duplicada"); onHecho(id); }
          catch (e) { aviso((e as Error).message); }
          setOcupado(false);
        }}>{ocupado ? "Duplicando…" : "Duplicar"}</button></div>
      </div>
    </Modal>
  );
}
