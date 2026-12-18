"use client";
// Sistemas del negocio: SOPs, playbooks y scorecards, agrupados por área. Hueco para el mapa/pizarra de sistemas (más adelante).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerPuestos, type Puesto } from "@/configuracion/permisos";
import { guardarSistema, leerSistemas, TIPOS_SISTEMA, USOS, type Sistema, type TipoSistema } from "./datos";

type Pest = "todos" | TipoSistema | "mapa";

export function VistaSistemas() {
  const { sesion, editor, admin, aviso } = useMarketing();
  const router = useRouter();
  const [lista, setLista] = useState<Sistema[] | null>(null);
  const [puestos, setPuestos] = useState<Puesto[]>([]);
  const [pest, setPest] = useState<Pest>("todos");
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [archivados, setArchivados] = useState(false);
  const [creando, setCreando] = useState(false);

  useEffect(() => {
    leerSistemas(sesion.empresaId).then(setLista, (e) => { aviso(e.message); setLista([]); });
    leerPuestos(sesion.empresaId).then(setPuestos, () => {});
  }, [sesion.empresaId, aviso]);

  const areas = useMemo(() => [...new Set((lista ?? []).map((s) => s.area?.trim()).filter(Boolean) as string[])].sort(), [lista]);
  const vis = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (lista ?? []).filter((s) =>
      (pest === "todos" || s.tipo === pest) && s.archivado === archivados && (!area || (s.area ?? "") === area)
      // Cada uno ve lo de su puesto (y lo que es para todos); los administradores, todo.
      && (admin || !s.puestos.length || (sesion.puesto && s.puestos.includes(sesion.puesto)))
      && (!t || [s.titulo, s.descripcion, s.area, s.contenido].some((x) => x?.toLowerCase().includes(t))));
  }, [lista, pest, q, area, archivados, admin, sesion.puesto]);
  const grupos = useMemo(() => {
    const m = new Map<string, Sistema[]>();
    for (const s of vis) { const k = s.area?.trim() || "Sin área"; m.set(k, [...(m.get(k) ?? []), s]); }
    return [...m.entries()].sort(([a], [b]) => (a === "Sin área" ? 1 : b === "Sin área" ? -1 : a.localeCompare(b)));
  }, [vis]);

  const crear = async (tipo: TipoSistema) => {
    setCreando(true);
    try {
      const s = await guardarSistema({
        empresa_id: sesion.empresaId, tipo, titulo: `Nuevo ${TIPOS_SISTEMA[tipo].t.toLowerCase()}`, area: area || null,
        ...(tipo === "scorecard" ? { scorecard: { instrucciones: "", criterios: [] }, usos: [] } : { contenido: "" }),
      });
      router.push(`/sistemas/${s.id}`);
    } catch (e) { aviso((e as Error).message); setCreando(false); }
  };
  const nombrePuesto = (k: string) => puestos.find((p) => p.k === k)?.t ?? k;
  const cuenta = (t: TipoSistema) => (lista ?? []).filter((s) => s.tipo === t && !s.archivado).length;

  return (
    <div className="sis">
      <div className="sis-cab">
        <h1>Sistemas</h1>
        <nav className="sis-tabs">
          <button type="button" className={"sis-tab" + (pest === "todos" ? " on" : "")} onClick={() => setPest("todos")}>Todos</button>
          {(Object.keys(TIPOS_SISTEMA) as TipoSistema[]).map((t) => (
            <button key={t} type="button" className={"sis-tab" + (pest === t ? " on" : "")} onClick={() => setPest(t)}>{TIPOS_SISTEMA[t].ico} {TIPOS_SISTEMA[t].plural} <small>{cuenta(t) || ""}</small></button>
          ))}
          <button type="button" className={"sis-tab" + (pest === "mapa" ? " on" : "")} onClick={() => setPest("mapa")}>🗺️ Mapa <small>(pronto)</small></button>
        </nav>
        <span style={{ flex: 1 }} />
        {editor && pest !== "mapa" && (
          <div className="sis-fila">
            {(pest === "todos" ? (Object.keys(TIPOS_SISTEMA) as TipoSistema[]) : [pest]).map((t) => (
              <button key={t} type="button" className="btn mini" disabled={creando} onClick={() => crear(t)}>+ {TIPOS_SISTEMA[t].t}</button>
            ))}
          </div>
        )}
      </div>

      {pest === "mapa" ? (
        <div className="sis-pizarra">
          <b>🗺️ Mapa de sistemas</b>
          Aquí irá la pizarra del negocio (tipo Miro): cajas enlazadas a formularios, calendarios, embudos, SOPs y scorecards, con sus métricas y permisos por equipo.
          <br />Está apartado para más adelante.
        </div>
      ) : (
        <>
          <p className="sis-mut" style={{ marginBottom: 12 }}>
            {pest === "todos" ? "Cómo funciona el negocio, en un solo sitio: procedimientos (SOPs), guías de cada puesto (playbooks) y scorecards para evaluar candidatos, llamadas y trabajadores." : TIPOS_SISTEMA[pest].d}
          </p>
          <div className="sis-filtros">
            <input type="search" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
            {areas.length > 0 && <select value={area} onChange={(e) => setArea(e.target.value)}><option value="">Todas las áreas</option>{areas.map((a) => <option key={a}>{a}</option>)}</select>}
            <label className="sis-checks"><input type="checkbox" checked={archivados} onChange={(e) => setArchivados(e.target.checked)} /> Archivados</label>
          </div>
          {!lista ? <p className="sis-mut">Cargando…</p> : !vis.length ? (
            <div className="sis-vacio">{lista.length ? "Nada con estos filtros." : "Aún no hay sistemas. Crea el primero con los botones de arriba."}</div>
          ) : grupos.map(([g, xs]) => (
            <section key={g} className="sis-grupo">
              <h2>{g}</h2>
              <div className="sis-lista">
                {xs.map((s) => (
                  <Link key={s.id} href={`/sistemas/${s.id}`} className="sis-card">
                    <div className="t"><span aria-hidden>{TIPOS_SISTEMA[s.tipo].ico}</span><span>{s.titulo}</span></div>
                    {s.descripcion && <p>{s.descripcion}</p>}
                    <div className="sis-chips">
                      <span className="sis-chip">{TIPOS_SISTEMA[s.tipo].t}</span>
                      {s.tipo === "scorecard" && <span className="sis-chip">{s.scorecard.criterios.length} criterios · {s.scorecard.criterios.reduce((a, k) => a + k.max, 0)} pts</span>}
                      {s.usos.map((u) => <span key={u} className="sis-chip y">{USOS[u]}</span>)}
                      {s.puestos.map((p) => <span key={p} className="sis-chip">{nombrePuesto(p)}</span>)}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
