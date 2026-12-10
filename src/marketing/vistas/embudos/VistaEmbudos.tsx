"use client";
// Apartado Embudos: lista de sistemas de captación (webinar, reto, lead magnet…) y alta de uno nuevo desde una plantilla o desde cero.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "../../Contexto";
import { contarEdiciones, crearEmbudo, leerEmbudos } from "../../embudos/datos";
import { PLANTILLAS, type Embudo } from "../../embudos/logica";
import { avisarEmbudos } from "../../componentes/Lateral";

const fecha = (d: string) => new Date(d + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });

export function VistaEmbudos() {
  const { sesion, editor, aviso } = useMarketing();
  const router = useRouter();
  const [lista, setLista] = useState<Embudo[] | null>(null);
  const [cuenta, setCuenta] = useState<Map<string, { n: number; ultima: string | null }>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [plantilla, setPlantilla] = useState("vacio");
  const [creando, setCreando] = useState(false);

  useEffect(() => {
    Promise.all([leerEmbudos(sesion.empresaId), contarEdiciones(sesion.empresaId)])
      .then(([e, c]) => { setLista(e); setCuenta(c); }, (e) => setError(String(e.message ?? e)));
  }, [sesion.empresaId]);

  const crear = async () => {
    const p = PLANTILLAS.find((x) => x.k === plantilla)!;
    if (!nombre.trim()) { aviso("Ponle un nombre al embudo"); return; }
    setCreando(true);
    try {
      const id = await crearEmbudo(sesion.empresaId, {
        nombre: nombre.trim(), descripcion: "", edicion_nombre: p.edicion, fecha_clave_nombre: p.fecha,
        metricas: p.ms, orden: lista?.length ?? 0,
      });
      avisarEmbudos();
      router.push(`/marketing/embudos/${id}${p.ms.length ? "" : "?ver=metricas"}`);
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); setCreando(false); }
  };

  if (error) return <div className="empty">No se pudieron cargar los embudos: {error}</div>;
  if (!lista) return <div className="empty">Cargando embudos…</div>;
  const activos = lista.filter((e) => !e.archivado), archivados = lista.filter((e) => e.archivado);

  return (
    <>
      <h1>Embudos</h1>
      <p className="sub">Cada sistema de captación con sus propias métricas. Dentro de cada uno, una columna por edición (cada webinar, cada mes…) para comparar.</p>

      <div className="emb-lista">
        {activos.map((e) => {
          const c = cuenta.get(e.id);
          return (
            <Link key={e.id} className="emb-card" href={`/marketing/embudos/${e.id}`}>
              <b>{e.nombre}</b>
              {e.descripcion && <span className="meta">{e.descripcion}</span>}
              <span className="meta">{e.metricas.length} métricas · {c?.n ?? 0} {(c?.n ?? 0) === 1 ? e.edicion_nombre.toLowerCase() : "ediciones"}{c?.ultima ? ` · última ${fecha(c.ultima)}` : ""}</span>
            </Link>
          );
        })}
        {editor && !nuevo && (
          <button type="button" className="emb-card nuevo" onClick={() => setNuevo(true)}>
            <b>+ Nuevo embudo</b>
            <span className="meta">Webinar, reto, lead magnet, VSL, eventos… con las métricas que quieras.</span>
          </button>
        )}
      </div>

      {nuevo && (
        <section className="con-card" style={{ maxWidth: 720 }}>
          <h3>Nuevo embudo</h3>
          <div className="formrow">
            <label style={{ flex: 1 }}>Nombre<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Reto 5 días, Lead magnet calculadora…" autoFocus /></label>
          </div>
          <div className="meta">Empezar con</div>
          <div className="seg" role="group" aria-label="Plantilla">
            {PLANTILLAS.map((p) => <button key={p.k} type="button" aria-pressed={plantilla === p.k} onClick={() => setPlantilla(p.k)}>{p.t}</button>)}
          </div>
          <p className="meta">{PLANTILLAS.find((p) => p.k === plantilla)!.sub} Luego puedes añadir, quitar o cambiar cualquier métrica.</p>
          <div className="bar">
            <button className="btn primary" type="button" disabled={creando} onClick={crear}>{creando ? "Creando…" : "Crear embudo"}</button>
            <button className="btn ghost" type="button" onClick={() => setNuevo(false)}>Cancelar</button>
          </div>
        </section>
      )}

      {archivados.length > 0 && (
        <>
          <h2>Archivados</h2>
          <div className="emb-lista">
            {archivados.map((e) => <Link key={e.id} className="emb-card" href={`/marketing/embudos/${e.id}`}><b>{e.nombre}</b><span className="meta">Archivado</span></Link>)}
          </div>
        </>
      )}
    </>
  );
}
