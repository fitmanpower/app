"use client";
// Lista de landings agrupadas por embudo (como los pasos de un embudo de GHL), con visitas, clics y % de clic.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { borrarPagina, crearPagina, duplicarPagina, enlaceLanding, guardarPagina, leerDias, leerPaginas, type Dia, type Pagina } from "../datos";
import { PLANTILLAS } from "../plantillas";

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10} %` : "–");
const hace = (d: number) => { const x = new Date(); x.setDate(x.getDate() - d); return x.toISOString().slice(0, 10); };

export function VistaLandings() {
  const { sesion, editor, aviso } = useMarketing();
  const router = useRouter();
  const [lista, setLista] = useState<Pagina[] | null>(null);
  const [dias, setDias] = useState<Dia[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [grupo, setGrupo] = useState("");
  const [creando, setCreando] = useState(false);
  const [buscar, setBuscar] = useState("");

  const leer = () => Promise.all([leerPaginas(sesion.empresaId), leerDias(hace(6))]).then(([l, d]) => { setLista(l); setDias(d); }, (e) => setError(String(e.message ?? e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { leer(); }, [sesion.empresaId]);

  const grupos = useMemo(() => {
    const m = new Map<string, Pagina[]>();
    (lista ?? []).filter((p) => !buscar || (p.nombre + " " + p.slug + " " + p.grupo).toLowerCase().includes(buscar.toLowerCase()))
      .forEach((p) => m.set(p.grupo, [...(m.get(p.grupo) ?? []), p]));
    return [...m.entries()].sort(([a], [b]) => (a ? (b ? a.localeCompare(b) : -1) : 1));
  }, [lista, buscar]);
  const semana = (id: string) => dias.filter((d) => d.pagina_id === id).reduce((a, d) => ({ v: a.v + d.visitas, c: a.c + d.clics }), { v: 0, c: 0 });

  const crear = async (k: string) => {
    setCreando(true);
    try {
      const pl = PLANTILLAS.find((x) => x.k === k)!;
      const n = nombre.trim() || (k === "blanco" ? "Landing nueva" : pl.t);
      const id = await crearPagina(sesion.empresaId, { nombre: n, grupo: grupo.trim(), contenido: pl.crear() });
      router.push(`/landings/${id}`);
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); setCreando(false); }
  };
  const copiar = (slug: string) => navigator.clipboard?.writeText(enlaceLanding(slug)).then(() => aviso("Enlace copiado"), () => aviso(enlaceLanding(slug)));
  const activar = async (p: Pagina) => {
    if (!p.publicado) { aviso("Primero publícala desde el editor"); return; }
    try { await guardarPagina(p.id, { activo: !p.activo }); aviso(p.activo ? "Desactivada: el enlace ya no funciona" : "Activada"); leer(); }
    catch (e) { aviso("No se pudo cambiar: " + (e as Error).message); }
  };
  const dup = async (p: Pagina) => {
    try { const id = await duplicarPagina(p); aviso("Duplicada (sin publicar)"); router.push(`/landings/${id}`); }
    catch (e) { aviso("No se pudo duplicar: " + (e as Error).message); }
  };
  const borrar = async (p: Pagina) => {
    if (!window.confirm(`¿Borrar «${p.nombre}»?${p.publicado && p.activo ? "\n\nEl enlace /p/" + p.slug + " dejará de funcionar." : ""}\n\nNo se puede deshacer.`)) return;
    try { await borrarPagina(p.id); aviso("Landing borrada"); leer(); }
    catch (e) { aviso("No se pudo borrar: " + (e as Error).message); }
  };

  if (error) return <div className="frm-nuevo"><p>No se pudieron leer las landings: {error}</p><p className="frm-mut">Si es la primera vez, falta crear la tabla en la base de datos (migración 20261222_mkt_landings).</p></div>;
  if (!lista) return <div className="center">Cargando…</div>;

  return (
    <div className="lpl">
      <div className="lpl-cab">
        <div><h1>Landings</h1><p className="frm-mut">Páginas de captación, VSL, registro y gracias. Se publican en team.fitmanpower.com/p/…</p></div>
        <span className="sp" />
        {lista.length > 4 && <input className="lpl-buscar" placeholder="Buscar…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />}
        {editor && <button type="button" className="btn primary" onClick={() => setNuevo(!nuevo)}>+ Nueva landing</button>}
      </div>

      {nuevo && <div className="frm-nuevo">
        <h2>Nueva landing</h2>
        <div className="frm-nuevo-fila">
          <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Registro webinar enero" autoFocus /></label>
          <label>Embudo (opcional)<input list="lpl-grupos" value={grupo} onChange={(e) => setGrupo(e.target.value)} placeholder="Webinar, VSL, Lead magnets…" />
            <datalist id="lpl-grupos">{grupos.map(([g]) => g && <option key={g} value={g} />)}</datalist></label>
        </div>
        <p className="frm-mut">Elige cómo empezar (todo se puede cambiar después):</p>
        <div className="frm-opciones-crear">
          {PLANTILLAS.map((pl) => <button key={pl.k} type="button" className="frm-crear" disabled={creando} onClick={() => crear(pl.k)}>
            <b>{pl.ico} {pl.t}</b><span>{pl.d}</span>
          </button>)}
        </div>
      </div>}

      {!lista.length && !nuevo && <div className="lpl-vacio">
        <p><b>Aún no hay landings.</b></p>
        <p className="frm-mut">Crea la primera con una plantilla: la de VSL y la de registro copian la estructura de tus páginas de GHL.</p>
        {editor && <button type="button" className="btn primary" onClick={() => setNuevo(true)}>+ Crear la primera</button>}
      </div>}

      {grupos.map(([g, ps]) => <section key={g || "_"} className="lpl-grupo">
        <h2>{g ? `🔻 ${g}` : "Sin embudo"} <small>{ps.length} {ps.length === 1 ? "página" : "páginas"}</small></h2>
        <div className="lpl-tabla" role="table">
          <div className="lpl-fila lpl-th" role="row"><span>Página</span><span>Estado</span><span>Visitas</span><span>Clics</span><span>% clic</span><span>7 días</span><span /></div>
          {ps.map((p) => {
            const s = semana(p.id), cambios = p.publicado && JSON.stringify(p.publicado) !== JSON.stringify(p.borrador);
            return <div key={p.id} className="lpl-fila" role="row">
              <span className="lpl-nombre"><Link href={`/landings/${p.id}`}><b>{p.nombre}</b></Link><code onClick={() => copiar(p.slug)} title="Copiar enlace">/p/{p.slug}</code></span>
              <span>{!p.publicado ? <i className="pill">Borrador</i> : p.activo ? <i className="pill good">Publicada</i> : <i className="pill warn">Desactivada</i>}{cambios && <i className="pill warn" title="Hay cambios en el editor que aún no ve la gente">Cambios</i>}</span>
              <span className="lpl-n">{p.visitas.toLocaleString("es-ES")}</span>
              <span className="lpl-n">{p.clics.toLocaleString("es-ES")}</span>
              <span className="lpl-n">{pct(p.clics, p.visitas)}</span>
              <span className="lpl-n frm-mut">{s.v ? `${s.v} · ${pct(s.c, s.v)}` : "–"}</span>
              <span className="lpl-acc">
                <Link className="btn mini" href={`/landings/${p.id}`}>Editar</Link>
                {p.publicado && p.activo && <a className="btn mini ghost" href={`/p/${p.slug}`} target="_blank" rel="noopener" title="Abrir">↗</a>}
                <button type="button" className="btn mini ghost" onClick={() => copiar(p.slug)} title="Copiar enlace">🔗</button>
                {editor && <details className="lpl-menu"><summary className="btn mini ghost">⋯</summary><div>
                  <button type="button" onClick={() => dup(p)}>Duplicar</button>
                  {p.publicado && <button type="button" onClick={() => activar(p)}>{p.activo ? "Desactivar enlace" : "Activar enlace"}</button>}
                  <button type="button" className="danger" onClick={() => borrar(p)}>Borrar</button>
                </div></details>}
              </span>
            </div>;
          })}
        </div>
      </section>)}
    </div>
  );
}
