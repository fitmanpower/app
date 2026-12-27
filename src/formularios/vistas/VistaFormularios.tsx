"use client";
// Lista de formularios propios ordenados en carpetas: crear (en blanco, con plantilla o con el asistente de IA),
// mover de carpeta, duplicar, activar o desactivar el enlace y borrar.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import {
  borrarCarpeta, borrarFormulario, contarRespuestas, crearCarpeta, crearFormulario, duplicar, guardarCarpeta, guardarFormulario,
  leerCarpetas, leerFormularios, TIPOS_FORM, type Carpeta, type Formulario, type TipoForm,
} from "../datos";
import { PLANTILLAS } from "../plantillas";
import { contenidoVacio } from "../motor";
import { useAsistente } from "@/asistente/Contexto";
import { SECCIONES_EV } from "@/clientes/nutri/cuestionario";
import { contarEvaluaciones } from "../evaluacionInicial";
import { pantallaLista } from "./asistenteLista";

const fecha = (d: string) => new Date(d).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
export const enlacePublico = (slug: string) => `${typeof window !== "undefined" ? window.location.origin : "https://team.fitmanpower.com"}/f/${slug}`;

export function VistaFormularios() {
  const { sesion, editor, aviso } = useMarketing();
  const router = useRouter();
  const [lista, setLista] = useState<Formulario[] | null>(null);
  const [cuenta, setCuenta] = useState<Map<string, { completas: number; enCurso: number; ultima: string | null }>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<TipoForm>("contratacion");
  const [creando, setCreando] = useState(false);
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]);
  /** Carpeta que se ve: «todas», «sin» (sin carpeta) o el id. */
  const [ver, setVer] = useState<string>("todas");
  const [carpetaNueva, setCarpetaNueva] = useState<string>("");

  const leer = () => Promise.all([leerFormularios(sesion.empresaId), contarRespuestas(sesion.empresaId), leerCarpetas(sesion.empresaId)])
    .then(([l, c, cs]) => { setLista(l); setCuenta(c); setCarpetas(cs); }, (e) => setError(String(e.message ?? e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { leer(); }, [sesion.empresaId]);
  /** La evaluación inicial de los clientes: viene con la app, no es un formulario propio. */
  const [evals, setEvals] = useState<number | null>(null);
  useEffect(() => { let vivo = true; contarEvaluaciones(sesion.empresaId).then((n) => vivo && setEvals(n), () => {}); return () => { vivo = false; }; }, [sesion.empresaId]);

  // El asistente de IA puede crear formularios desde aquí (en blanco o copiando otro) y seguir en su editor.
  const { registrar } = useAsistente();
  useEffect(() => {
    registrar(lista ? pantallaLista({
      lista, carpetas, editor,
      crear: (d) => crearFormulario(sesion.empresaId, d),
      abrir: (id) => router.push(`/formularios/${id}`),
    }) : null);
  });
  useEffect(() => () => registrar(null), [registrar]);

  const crear = async (modo: "asistente" | string) => {
    setCreando(true);
    try {
      const pl = PLANTILLAS.find((p) => p.k === modo);
      const n = nombre.trim() || (pl && pl.k !== "blanco" ? pl.t : "Formulario nuevo");
      const id = await crearFormulario(sesion.empresaId, { nombre: n, tipo: pl && pl.k !== "blanco" ? pl.tipo : tipo, contenido: pl ? pl.contenido() : contenidoVacio(), carpeta_id: carpetaNueva || null });
      router.push(`/formularios/${id}${modo === "asistente" ? "?asistente=1" : ""}`);
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); setCreando(false); }
  };

  const copiar = (slug: string) => { navigator.clipboard?.writeText(enlacePublico(slug)).then(() => aviso("Enlace copiado"), () => aviso(enlacePublico(slug))); };
  const activar = async (f: Formulario) => {
    if (!f.publicado && !f.activo) { aviso("Primero publícalo desde el editor"); return; }
    try { await guardarFormulario(f.id, { activo: !f.activo }); aviso(f.activo ? "Enlace desactivado: ya no se puede responder" : "Enlace activado"); leer(); }
    catch (e) { aviso("No se pudo cambiar: " + (e as Error).message); }
  };
  const dup = async (f: Formulario) => {
    try { const id = await duplicar(f); aviso("Duplicado (como borrador, con el enlace desactivado)"); router.push(`/formularios/${id}`); }
    catch (e) { aviso("No se pudo duplicar: " + (e as Error).message); }
  };

  const borrar = async (f: Formulario) => {
    const n = cuenta.get(f.id)?.completas ?? 0;
    const msg = `¿Borrar «${f.nombre}»?` + (n ? `\n\nSe borrarán también sus ${n} respuestas (con sus vídeos, archivos y tests con IA).` : "") + (f.publicado && f.activo ? "\n\nEl enlace dejará de funcionar." : "") + "\n\nNo se puede deshacer.";
    if (!window.confirm(msg)) return;
    try { await borrarFormulario(f.id); aviso("Formulario borrado"); leer(); }
    catch (e) { aviso("No se pudo borrar: " + (e as Error).message); }
  };
  const mover = async (f: Formulario, carpeta: string) => {
    const carpeta_id = carpeta || null;
    setLista((l) => l?.map((x) => (x.id === f.id ? { ...x, carpeta_id } : x)) ?? null);
    try { await guardarFormulario(f.id, { carpeta_id }); aviso(carpeta_id ? `Movido a «${carpetas.find((c) => c.id === carpeta_id)?.nombre}»` : "Sacado de la carpeta"); }
    catch (e) { aviso("No se pudo mover: " + (e as Error).message); leer(); }
  };
  const nuevaCarpeta = async () => {
    const n = window.prompt("Nombre de la carpeta (por ejemplo: Contratación)")?.trim();
    if (!n) return;
    try { const id = await crearCarpeta(sesion.empresaId, n, (carpetas.at(-1)?.orden ?? 0) + 1); await leer(); setVer(id); }
    catch (e) { aviso("No se pudo crear la carpeta: " + (e as Error).message); }
  };
  const renombrar = async (c: Carpeta) => {
    const n = window.prompt("Nuevo nombre de la carpeta", c.nombre)?.trim();
    if (!n || n === c.nombre) return;
    try { await guardarCarpeta(c.id, { nombre: n }); leer(); } catch (e) { aviso("No se pudo renombrar: " + (e as Error).message); }
  };
  const quitarCarpeta = async (c: Carpeta) => {
    const n = lista?.filter((f) => f.carpeta_id === c.id).length ?? 0;
    if (!window.confirm(`¿Borrar la carpeta «${c.nombre}»?` + (n ? `\n\nSus ${n} formularios NO se borran: pasan a «Sin carpeta».` : ""))) return;
    try { await borrarCarpeta(c.id); setVer("todas"); leer(); } catch (e) { aviso("No se pudo borrar la carpeta: " + (e as Error).message); }
  };
  const moverCarpeta = async (c: Carpeta, d: -1 | 1) => {
    const i = carpetas.findIndex((x) => x.id === c.id), j = i + d;
    if (j < 0 || j >= carpetas.length) return;
    const nueva = [...carpetas]; [nueva[i], nueva[j]] = [nueva[j], nueva[i]];
    setCarpetas(nueva);
    try { await Promise.all(nueva.map((x, k) => (x.orden !== k + 1 ? guardarCarpeta(x.id, { orden: k + 1 }) : null))); leer(); }
    catch (e) { aviso("No se pudo ordenar: " + (e as Error).message); leer(); }
  };

  if (error) return <div className="empty">No se pudieron cargar los formularios: {error}</div>;
  if (!lista) return <div className="empty">Cargando formularios…</div>;
  const ids = new Set(carpetas.map((c) => c.id));
  const sinCarpeta = lista.filter((f) => !f.carpeta_id || !ids.has(f.carpeta_id)).length;
  const actual = carpetas.find((c) => c.id === ver) ?? null;
  const visibles = ver === "todas" ? lista : ver === "sin" ? lista.filter((f) => !f.carpeta_id || !ids.has(f.carpeta_id)) : lista.filter((f) => f.carpeta_id === ver);

  return (
    <>
      <div className="bar"><h1>Formularios</h1><span className="sp" />
        {editor && <button className="btn primary" type="button" onClick={() => { setCarpetaNueva(ver !== "todas" && ver !== "sin" ? ver : ""); setNuevo(true); }}>+ Nuevo formulario</button>}</div>
      <p className="sub">Formularios con enlace propio para contratar, para clientes o para tests tipo lead magnet. Cada uno con su lógica, su puntuación y sus respuestas. Los formularios de las agendas siguen en Calendarios.</p>

      {nuevo && (
        <section className="frm-nuevo">
          <h2>Nuevo formulario</h2>
          <div className="frm-nuevo-fila">
            <label>Nombre<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Selección setter enero" autoFocus /></label>
            <label>Carpeta<select value={carpetaNueva} onChange={(e) => setCarpetaNueva(e.target.value)}>
              <option value="">Sin carpeta</option>{carpetas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
          </div>
          <div className="frm-cats" role="radiogroup" aria-label="Categoría">
            {TIPOS_FORM.map((t) => (
              <button key={t.k} type="button" role="radio" aria-checked={tipo === t.k} onClick={() => setTipo(t.k)}>{t.ico} {t.t}</button>
            ))}
          </div>
          <div className="frm-opciones-crear">
            <button type="button" className="frm-crear ia" disabled={creando} onClick={() => crear("asistente")}>
              <b>✨ Con el asistente de IA</b><span>Le dices qué quieres, te hace unas preguntas y lo monta. Queda como borrador.</span>
            </button>
            {PLANTILLAS.filter((p) => p.k === "blanco" || p.tipo === tipo).map((p) => (
              <button key={p.k} type="button" className="frm-crear" disabled={creando} onClick={() => crear(p.k)}><b>{p.k === "blanco" ? "En blanco" : `📋 ${p.t}`}</b><span>{p.sub}</span></button>
            ))}
          </div>
          {PLANTILLAS.some((p) => p.k !== "blanco" && p.tipo !== tipo) && (
            <details className="frm-otras">
              <summary>Plantillas de otras categorías</summary>
              <div className="frm-opciones-crear">
                {PLANTILLAS.filter((p) => p.k !== "blanco" && p.tipo !== tipo).map((p) => (
                  <button key={p.k} type="button" className="frm-crear" disabled={creando} onClick={() => crear(p.k)}><b>📋 {p.t}</b><span>{TIPOS_FORM.find((t) => t.k === p.tipo)?.t} · {p.sub}</span></button>
                ))}
              </div>
            </details>
          )}
          <div className="bar"><button className="btn ghost" type="button" onClick={() => setNuevo(false)}>Cancelar</button></div>
        </section>
      )}

      <div className="frm-carpetas-w">
        <nav className="frm-carpetas" aria-label="Carpetas">
          <button type="button" aria-pressed={ver === "todas"} onClick={() => setVer("todas")}><span>📂 Todos</span><small>{lista.length + 1}</small></button>
          {carpetas.map((c) => (
            <button key={c.id} type="button" aria-pressed={ver === c.id} onClick={() => setVer(c.id)}><span>📁 {c.nombre}</span><small>{lista.filter((f) => f.carpeta_id === c.id).length}</small></button>
          ))}
          {sinCarpeta > 0 && <button type="button" aria-pressed={ver === "sin"} onClick={() => setVer("sin")}><span>Sin carpeta</span><small>{sinCarpeta}</small></button>}
          {editor && <button type="button" className="frm-carpeta-nueva" onClick={nuevaCarpeta}>+ Nueva carpeta</button>}
        </nav>
        <div className="frm-carpeta-cont">
      {actual && editor && (
        <div className="frm-carpeta-bar"><h2>📁 {actual.nombre}</h2><span className="sp" />
          <button type="button" className="btn mini" onClick={() => moverCarpeta(actual, -1)} disabled={carpetas[0]?.id === actual.id} title="Subir">↑</button>
          <button type="button" className="btn mini" onClick={() => moverCarpeta(actual, 1)} disabled={carpetas.at(-1)?.id === actual.id} title="Bajar">↓</button>
          <button type="button" className="btn mini" onClick={() => renombrar(actual)}>Renombrar</button>
          <button type="button" className="btn mini danger" onClick={() => quitarCarpeta(actual)}>Borrar carpeta</button>
        </div>
      )}
      {!visibles.length && !nuevo && ver !== "todas" && <div className="empty">{lista.length ? "No hay formularios en esta carpeta." : "Aún no hay formularios. Crea el primero con «+ Nuevo formulario»."}</div>}
      <div className="frm-lista">
        {ver === "todas" && <div className="frm-card">
          <Link href="/formularios/evaluacion-inicial" className="frm-card-t"><b>🥗 Evaluación inicial</b><span className="meta">Clientes nuevos · {SECCIONES_EV.reduce((n, s) => n + s.preguntas.length, 0)} preguntas</span></Link>
          <div className="frm-estado"><span className="pill">Viene con la app</span></div>
          <span className="frm-cuenta">Se contesta en el enlace de bienvenida. Va a la ficha del cliente y con ella se crea su menú.</span>
          <Link href="/formularios/evaluacion-inicial" className="frm-cuenta"><b>{evals ?? "…"}</b> respuestas</Link>
          <div className="frm-acc"><Link className="btn mini primary" href="/formularios/evaluacion-inicial">Ver preguntas y respuestas</Link></div>
        </div>}
        {visibles.map((f) => {
          const c = cuenta.get(f.id);
          const cambios = !!f.publicado && JSON.stringify(f.publicado) !== JSON.stringify(f.borrador);
          return (
            <div key={f.id} className="frm-card">
              <Link href={`/formularios/${f.id}`} className="frm-card-t"><b>{f.nombre}</b>
                <span className="meta">{ver === "todas" && f.carpeta_id ? `📁 ${carpetas.find((c) => c.id === f.carpeta_id)?.nombre ?? ""} · ` : ""}{f.borrador.preguntas.length} pantallas</span></Link>
              <div className="frm-estado">
                {!f.publicado ? <span className="pill">Borrador</span> : f.activo ? <span className="pill good">● Activo</span> : <span className="pill warn">Desactivado</span>}
                {cambios && <span className="pill">Cambios sin publicar</span>}
              </div>
              <div className="frm-enlace"><code>/f/{f.slug}</code>{f.publicado && <button type="button" className="btn mini" onClick={() => copiar(f.slug)}>Copiar enlace</button>}</div>
              <Link href={`/formularios/${f.id}/respuestas`} className="frm-cuenta"><b>{c?.completas ?? 0}</b> respuestas{c?.enCurso ? ` · ${c.enCurso} a medias` : ""}{c?.ultima ? ` · última ${fecha(c.ultima)}` : ""}</Link>
              <div className="frm-acc">
                <Link className="btn mini primary" href={`/formularios/${f.id}/respuestas`}>📋 Respuestas{c?.completas ? ` (${c.completas})` : ""}</Link>
              {editor && (<>
                  <Link className="btn mini" href={`/formularios/${f.id}`}>Editar</Link>
                  <button type="button" className="btn mini" onClick={() => dup(f)}>Duplicar</button>
                  {f.publicado && <button type="button" className="btn mini" onClick={() => activar(f)}>{f.activo ? "Desactivar" : "Activar"}</button>}
                  <select className="frm-mover" aria-label="Mover a carpeta" value={f.carpeta_id ?? ""} onChange={(e) => mover(f, e.target.value)}>
                    <option value="">Sin carpeta</option>{carpetas.map((c) => <option key={c.id} value={c.id}>📁 {c.nombre}</option>)}
                  </select>
                  <button type="button" className="btn mini danger" onClick={() => borrar(f)}>Borrar</button>
              </>)}
              </div>
            </div>
          );
        })}
      </div>
        </div>
      </div>
    </>
  );
}
