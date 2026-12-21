"use client";
// Sistemas del negocio como carpetas y documentos (tipo Notion / Drive): árbol de carpetas a la izquierda,
// y en cada carpeta sus subcarpetas y documentos. Cada carpeta y documento se comparte con todo el equipo
// o solo con personas y equipos concretos. Los documentos se escriben por bloques y pueden partir de una plantilla.
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { PLANTILLAS, aTexto, plano, type Plantilla } from "./bloques";
import { Compartir } from "./Compartir";
import { useGrabador } from "@/pantallas/Grabador";
import {
  borrarCarpeta, guardarCarpeta, guardarSistema, leerCarpetas, leerSistemas, puedoEditar, rutaDe, TIPOS_SISTEMA, USOS,
  type Carpeta, type Sistema, type TipoSistema,
} from "./datos";

type Filtro = "todos" | TipoSistema;
const fecha = (s: string) => new Date(s).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

export function VistaSistemas() {
  const { sesion, aviso } = useMarketing();
  const grabador = useGrabador();
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const sel = params.get("c") || null;
  const [carpetas, setCarpetas] = useState<Carpeta[] | null>(null);
  const [docs, setDocs] = useState<Sistema[] | null>(null);
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [archivados, setArchivados] = useState(false);
  const [puede, setPuede] = useState(false);
  const [plantillas, setPlantillas] = useState(false);
  const [compartir, setCompartir] = useState(false);
  const [renombrar, setRenombrar] = useState<string | null>(null);
  const [mapa, setMapa] = useState(false);
  const [arr, setArr] = useState<{ t: "doc" | "carpeta"; id: string } | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);

  const cargar = useCallback(() => Promise.all([leerCarpetas(sesion.empresaId), leerSistemas(sesion.empresaId)])
    .then(([c, d]) => { setCarpetas(c); setDocs(d); }, (e) => { aviso((e as Error).message); setCarpetas([]); setDocs([]); }), [sesion.empresaId, aviso]);
  useEffect(() => { void cargar(); }, [cargar]);
  useEffect(() => { puedoEditar(sesion.empresaId, { carpeta: sel }).then(setPuede); }, [sesion.empresaId, sel]);

  const ir = (c: string | null) => { setQ(""); setMapa(false); router.push(c ? `${ruta}?c=${c}` : ruta); };
  const actual = carpetas?.find((c) => c.id === sel) ?? null;
  const camino = useMemo(() => rutaDe(carpetas ?? [], sel), [carpetas, sel]);
  // En el árbol se ven abiertas la carpeta elegida y las de encima (salvo que se cierren a mano).
  const [cerradas, setCerradas] = useState<Set<string>>(new Set());
  const abierta = (id: string) => abiertas.has(id) || (camino.some((c) => c.id === id) && !cerradas.has(id));
  const alternar = (id: string) => {
    const ab = abierta(id);
    setAbiertas((a) => { const n = new Set(a); if (ab) n.delete(id); else n.add(id); return n; });
    setCerradas((a) => { const n = new Set(a); if (ab) n.add(id); else n.delete(id); return n; });
  };

  const hijas = (pid: string | null) => (carpetas ?? []).filter((c) => c.padre_id === pid);
  const cuantos = (cid: string) => (docs ?? []).filter((d) => d.carpeta_id === cid && !d.archivado).length;
  const heredado = [...camino].reverse().find((c) => c.privado && c.id !== sel)?.nombre ?? null;

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (docs ?? []).filter((d) => d.archivado === archivados && (filtro === "todos" || d.tipo === filtro)
      && (t ? [d.titulo, d.descripcion, plano(aTexto(d.bloques)), d.contenido].some((x) => x?.toLowerCase().includes(t)) : d.carpeta_id === sel))
      .sort((a, b) => a.orden - b.orden || a.titulo.localeCompare(b.titulo));
  }, [docs, q, filtro, archivados, sel]);

  const nuevaCarpeta = async () => {
    try {
      const c = await guardarCarpeta({ empresa_id: sesion.empresaId, padre_id: sel, nombre: "Carpeta nueva", orden: hijas(sel).length });
      setCarpetas([...(carpetas ?? []), c]);
      setRenombrar(c.id);
      ir(c.id);
    } catch (e) { aviso((e as Error).message); }
  };
  const crearDoc = async (p: Plantilla) => {
    setPlantillas(false);
    try {
      const d = await guardarSistema({
        empresa_id: sesion.empresaId, carpeta_id: sel, tipo: p.tipo, titulo: p.k === "blanco" ? "Sin título" : `Nuevo ${p.t.toLowerCase()}`,
        bloques: p.bloques(), ...(p.tipo === "scorecard" ? { scorecard: { instrucciones: "", criterios: [] }, usos: [] } : {}),
      });
      router.push(`/sistemas/${d.id}?nuevo=1`);
    } catch (e) { aviso((e as Error).message); }
  };
  const guardarC = async (c: Carpeta, x: Partial<Carpeta>) => {
    try { const g = await guardarCarpeta({ id: c.id, empresa_id: c.empresa_id, ...x }); setCarpetas((cs) => (cs ?? []).map((y) => (y.id === g.id ? g : y))); }
    catch (e) { aviso((e as Error).message); void cargar(); }
  };
  const quitarCarpeta = async (c: Carpeta) => {
    if (hijas(c.id).length || (docs ?? []).some((d) => d.carpeta_id === c.id)) { aviso("Vacía la carpeta antes de borrarla (mueve o borra lo que tiene dentro)."); return; }
    if (!window.confirm(`¿Borrar la carpeta «${c.nombre}»?`)) return;
    try { await borrarCarpeta(c.id); setCarpetas((cs) => (cs ?? []).filter((y) => y.id !== c.id)); ir(c.padre_id); } catch (e) { aviso((e as Error).message); }
  };
  // Soltar un documento o una carpeta sobre una carpeta del árbol = moverlo allí.
  const soltar = async (destino: string | null) => {
    const a = arr; setArr(null); setSobre(null);
    if (!a) return;
    try {
      if (a.t === "doc") {
        const d = docs?.find((x) => x.id === a.id);
        if (!d || d.carpeta_id === destino) return;
        await guardarSistema({ id: d.id, empresa_id: d.empresa_id, carpeta_id: destino });
      } else {
        if (a.id === destino || (destino && rutaDe(carpetas ?? [], destino).some((c) => c.id === a.id))) { aviso("No se puede meter una carpeta dentro de sí misma."); return; }
        await guardarCarpeta({ id: a.id, empresa_id: sesion.empresaId, padre_id: destino });
      }
      aviso("Movido"); void cargar();
    } catch (e) { aviso((e as Error).message); }
  };
  const arrastrable = (t: "doc" | "carpeta", id: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => { setArr({ t, id }); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id); },
    onDragEnd: () => { setArr(null); setSobre(null); },
  });
  const zona = (id: string | null) => ({
    onDragOver: (e: React.DragEvent) => { if (!arr) return; e.preventDefault(); setSobre(id ?? "raiz"); },
    onDragLeave: () => setSobre((s) => (s === (id ?? "raiz") ? null : s)),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); void soltar(id); },
  });

  const rama = (pid: string | null, nivel: number): React.ReactNode => hijas(pid).map((c) => {
    const hs = hijas(c.id), ab = abierta(c.id);
    return (
      <li key={c.id}>
        <div className={"sis-arbol-i" + (sel === c.id ? " on" : "") + (sobre === c.id ? " sobre" : "")} style={{ paddingLeft: 6 + nivel * 14 }} {...zona(c.id)} {...arrastrable("carpeta", c.id)}>
          <button type="button" className={"fl" + (ab ? " ab" : "") + (hs.length ? "" : " no")} onClick={() => alternar(c.id)} aria-label={ab ? "Cerrar" : "Abrir"}>▸</button>
          <button type="button" className="nom" onClick={() => ir(c.id)}>
            <span aria-hidden>{c.icono || (ab && hs.length ? "📂" : "📁")}</span><span className="t">{c.nombre}</span>{c.privado && <span title="Privada">🔒</span>}<small>{cuantos(c.id) || ""}</small>
          </button>
        </div>
        {ab && hs.length > 0 && <ul>{rama(c.id, nivel + 1)}</ul>}
      </li>
    );
  });

  return (
    <div className="sis-app">
      <aside className="sis-arbol">
        <div className={"sis-arbol-i raiz" + (!sel ? " on" : "") + (sobre === "raiz" ? " sobre" : "")} {...zona(null)}>
          <button type="button" className="nom" onClick={() => ir(null)}><span aria-hidden>🧭</span><span className="t">Sistemas</span></button>
        </div>
        {!carpetas ? <p className="sis-mut">Cargando…</p> : <ul>{rama(null, 0)}</ul>}
        <button type="button" className={"sis-arbol-i mapa" + (mapa ? " on" : "")} onClick={() => setMapa(true)}>🗺️ Mapa <small>(pronto)</small></button>
      </aside>

      <section className="sis-main">
        <nav className="sis-migas">
          <button type="button" onClick={() => ir(null)}>Sistemas</button>
          {camino.map((c) => <span key={c.id}> / <button type="button" onClick={() => ir(c.id)}>{c.nombre}</button></span>)}
        </nav>

        {mapa ? (
          <div className="sis-pizarra">
            <b>🗺️ Mapa de sistemas</b>
            Aquí irá la pizarra del negocio (tipo Miro): cajas enlazadas a formularios, calendarios, embudos y documentos, con sus métricas y permisos por equipo.
            <br />Está apartado para más adelante.
          </div>
        ) : <>
          <div className="sis-cab">
            {actual ? (
              renombrar === actual.id && puede ? (
                <input className="sis-titulo-in" autoFocus defaultValue={actual.nombre} aria-label="Nombre de la carpeta"
                  onBlur={(e) => { setRenombrar(null); const v = e.target.value.trim(); if (v && v !== actual.nombre) void guardarC(actual, { nombre: v }); }}
                  onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenombrar(null); }} />
              ) : (
                <h1 onDoubleClick={() => puede && setRenombrar(actual.id)}>
                  {puede ? <button type="button" className="sis-ico-b" title="Cambiar icono" onClick={() => { const v = window.prompt("Emoji para la carpeta (vacío = 📁)", actual.icono ?? ""); if (v !== null) void guardarC(actual, { icono: v.trim().slice(0, 4) || null }); }}>{actual.icono || "📁"}</button> : <span>{actual.icono || "📁"}</span>}{" "}
                  {actual.nombre} {actual.privado && <span className="sis-chip" title="Privada">🔒 Privada</span>}
                </h1>
              )
            ) : <h1>Sistemas</h1>}
            <span style={{ flex: 1 }} />
            {puede && <>
              <button type="button" className="btn primary mini" onClick={() => setPlantillas(true)}>+ Documento</button>
              {grabador.puede && <button type="button" className="btn mini" onClick={() => grabador.abrir({ tipo: "sop", carpetaId: sel })} title="Graba tu pantalla haciendo la tarea: la IA escribe el SOP con capturas">🎬 Grabar SOP</button>}
              <button type="button" className="btn mini" onClick={nuevaCarpeta}>+ Carpeta</button>
              {actual && <>
                <button type="button" className="btn mini" onClick={() => setCompartir(true)}>{actual.privado ? "🔒" : "🌐"} Compartir</button>
                <button type="button" className="btn ghost mini" onClick={() => setRenombrar(actual.id)}>Renombrar</button>
                <button type="button" className="btn ghost mini danger" onClick={() => quitarCarpeta(actual)}>Borrar</button>
              </>}
            </>}
          </div>
          {!actual && <p className="sis-mut" style={{ marginBottom: 12 }}>Cómo funciona el negocio, en un solo sitio: procedimientos (SOPs), playbooks, guiones, checklists y scorecards, ordenados en carpetas. Cada carpeta o documento se comparte con todo el equipo o solo con quien elijas.</p>}

          <div className="sis-filtros">
            <input type="search" placeholder="Buscar en todos los documentos…" value={q} onChange={(e) => setQ(e.target.value)} />
            <select value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)} aria-label="Tipo">
              <option value="todos">Todos los tipos</option>
              {(Object.keys(TIPOS_SISTEMA) as TipoSistema[]).map((t) => <option key={t} value={t}>{TIPOS_SISTEMA[t].ico} {TIPOS_SISTEMA[t].plural}</option>)}
            </select>
            <label className="sis-checks"><input type="checkbox" checked={archivados} onChange={(e) => setArchivados(e.target.checked)} /> Archivados</label>
          </div>

          {!q && hijas(sel).length > 0 && (
            <div className="sis-carpetas">
              {hijas(sel).map((c) => (
                <button key={c.id} type="button" className={"sis-carpeta" + (sobre === c.id ? " sobre" : "")} onClick={() => ir(c.id)} {...zona(c.id)} {...arrastrable("carpeta", c.id)}>
                  <span className="i" aria-hidden>{c.icono || "📁"}</span>
                  <span className="t">{c.nombre}</span>
                  <small>{[hijas(c.id).length ? `${hijas(c.id).length} carpetas` : "", `${cuantos(c.id)} docs`].filter(Boolean).join(" · ")}{c.privado ? " · 🔒" : ""}</small>
                </button>
              ))}
            </div>
          )}

          {!docs ? <p className="sis-mut">Cargando…</p> : !visibles.length ? (
            <div className="sis-vacio">
              {q ? "Nada encontrado." : puede ? <>Esta carpeta no tiene documentos. <button type="button" className="btn mini" onClick={() => setPlantillas(true)}>+ Documento</button></> : "Esta carpeta no tiene documentos."}
            </div>
          ) : (
            <div className="sis-docs">
              {visibles.map((d) => (
                <Link key={d.id} href={`/sistemas/${d.id}`} className="sis-doc-f" {...arrastrable("doc", d.id)}>
                  <span className="i" aria-hidden>{d.icono || TIPOS_SISTEMA[d.tipo].ico}</span>
                  <span className="t">
                    <b>{d.titulo}</b>
                    {q && d.carpeta_id && <small>{rutaDe(carpetas ?? [], d.carpeta_id).map((c) => c.nombre).join(" / ")}</small>}
                    {!q && d.descripcion && <small>{d.descripcion}</small>}
                  </span>
                  <span className="sis-chips">
                    <span className="sis-chip">{TIPOS_SISTEMA[d.tipo].t}</span>
                    {d.tipo === "scorecard" && d.usos.map((u) => <span key={u} className="sis-chip y">{USOS[u]}</span>)}
                    {d.privado && <span className="sis-chip">🔒</span>}
                  </span>
                  <small className="f">{fecha(d.updated_at)}</small>
                </Link>
              ))}
            </div>
          )}
          {puede && (docs?.length ?? 0) > 0 && !q && <p className="sis-mut" style={{ marginTop: 10 }}>Arrastra un documento o una carpeta a otra carpeta de la izquierda para moverlo.</p>}
        </>}
      </section>

      {plantillas && (
        <div className="sis-modal" role="dialog" aria-modal="true" aria-label="Nuevo documento" onClick={() => setPlantillas(false)}>
          <div className="sis-modal-c ancho" onClick={(e) => e.stopPropagation()}>
            <h2>Nuevo documento{actual ? ` en «${actual.nombre}»` : ""}</h2>
            <p className="sis-mut">Elige una plantilla para empezar. Después todo es texto y bloques: puedes cambiar lo que quieras.</p>
            <div className="sis-plantillas">
              {PLANTILLAS.map((p) => (
                <button key={p.k} type="button" onClick={() => crearDoc(p)}>
                  <span className="i">{p.ico}</span><b>{p.t}</b><small>{p.d}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {compartir && actual && (
        <Compartir empresaId={sesion.empresaId} titulo={actual.nombre} carpeta privado={actual.privado} acceso={actual.acceso} heredado={heredado}
          onGuardar={async (privado, acceso) => { const g = await guardarCarpeta({ id: actual.id, empresa_id: actual.empresa_id, privado, acceso }); setCarpetas((cs) => (cs ?? []).map((y) => (y.id === g.id ? g : y))); aviso("Guardado"); }}
          onCerrar={() => setCompartir(false)} />
      )}
    </div>
  );
}
