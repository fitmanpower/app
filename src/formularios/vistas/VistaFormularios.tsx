"use client";
// Lista de formularios propios: crear (en blanco, con plantilla o con el asistente de IA), duplicar, activar o desactivar el enlace.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { contarRespuestas, crearFormulario, duplicar, guardarFormulario, leerFormularios, TIPOS_FORM, type Formulario, type TipoForm } from "../datos";
import { PLANTILLAS } from "../plantillas";
import { contenidoVacio } from "../motor";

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

  const leer = () => Promise.all([leerFormularios(sesion.empresaId), contarRespuestas(sesion.empresaId)])
    .then(([l, c]) => { setLista(l); setCuenta(c); }, (e) => setError(String(e.message ?? e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { leer(); }, [sesion.empresaId]);

  const crear = async (modo: "asistente" | string) => {
    setCreando(true);
    try {
      const pl = PLANTILLAS.find((p) => p.k === modo);
      const n = nombre.trim() || (pl && pl.k !== "blanco" ? pl.t : "Formulario nuevo");
      const id = await crearFormulario(sesion.empresaId, { nombre: n, tipo: pl && pl.k !== "blanco" ? pl.tipo : tipo, contenido: pl ? pl.contenido() : contenidoVacio() });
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

  if (error) return <div className="empty">No se pudieron cargar los formularios: {error}</div>;
  if (!lista) return <div className="empty">Cargando formularios…</div>;

  return (
    <>
      <div className="bar"><h1>Formularios</h1><span className="sp" />
        {editor && <button className="btn primary" type="button" onClick={() => setNuevo(true)}>+ Nuevo formulario</button>}</div>
      <p className="sub">Formularios con enlace propio para contratar, para clientes o para tests tipo lead magnet. Cada uno con su lógica, su puntuación y sus respuestas. Los formularios de las agendas siguen en Calendarios.</p>

      {nuevo && (
        <section className="frm-nuevo">
          <h2>Nuevo formulario</h2>
          <div className="frm-nuevo-fila">
            <label>Nombre<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Selección setter enero" autoFocus /></label>
            <label>Para<select value={tipo} onChange={(e) => setTipo(e.target.value as TipoForm)}>{TIPOS_FORM.map((t) => <option key={t.k} value={t.k}>{t.t}</option>)}</select></label>
          </div>
          <div className="frm-opciones-crear">
            <button type="button" className="frm-crear ia" disabled={creando} onClick={() => crear("asistente")}>
              <b>✨ Con el asistente de IA</b><span>Le dices qué quieres, te hace unas preguntas y lo monta. Queda como borrador.</span>
            </button>
            {PLANTILLAS.map((p) => (
              <button key={p.k} type="button" className="frm-crear" disabled={creando} onClick={() => crear(p.k)}><b>{p.t}</b><span>{p.sub}</span></button>
            ))}
          </div>
          <div className="bar"><button className="btn ghost" type="button" onClick={() => setNuevo(false)}>Cancelar</button></div>
        </section>
      )}

      {!lista.length && !nuevo && <div className="empty">Aún no hay formularios. Crea el primero con «+ Nuevo formulario».</div>}
      <div className="frm-lista">
        {lista.map((f) => {
          const c = cuenta.get(f.id);
          const cambios = !!f.publicado && JSON.stringify(f.publicado) !== JSON.stringify(f.borrador);
          return (
            <div key={f.id} className="frm-card">
              <Link href={`/formularios/${f.id}`} className="frm-card-t"><b>{f.nombre}</b>
                <span className="meta">{TIPOS_FORM.find((t) => t.k === f.tipo)?.t} · {f.borrador.preguntas.length} pantallas</span></Link>
              <div className="frm-estado">
                {!f.publicado ? <span className="pill">Borrador</span> : f.activo ? <span className="pill good">● Activo</span> : <span className="pill warn">Desactivado</span>}
                {cambios && <span className="pill">Cambios sin publicar</span>}
              </div>
              <div className="frm-enlace"><code>/f/{f.slug}</code>{f.publicado && <button type="button" className="btn mini" onClick={() => copiar(f.slug)}>Copiar enlace</button>}</div>
              <Link href={`/formularios/${f.id}/respuestas`} className="frm-cuenta"><b>{c?.completas ?? 0}</b> respuestas{c?.enCurso ? ` · ${c.enCurso} a medias` : ""}{c?.ultima ? ` · última ${fecha(c.ultima)}` : ""}</Link>
              {editor && (
                <div className="frm-acc">
                  <Link className="btn mini" href={`/formularios/${f.id}`}>Editar</Link>
                  <button type="button" className="btn mini" onClick={() => dup(f)}>Duplicar</button>
                  {f.publicado && <button type="button" className="btn mini" onClick={() => activar(f)}>{f.activo ? "Desactivar" : "Activar"}</button>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
