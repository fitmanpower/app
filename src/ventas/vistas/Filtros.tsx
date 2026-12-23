"use client";
// Filtros comunes de Calendario, Lista y Pipeline: tipo de llamada (venta, contratación, equipo…), origen de las de venta, closer y estado.
// Vacío = todos. En el calendario el filtro de estado también tiene «Bloqueo» (ocupado en Google o día cerrado).
import { useEffect, useMemo, useState } from "react";
import { origenesActuales, sistemaDe } from "@/marketing/logica/origenes";
import { leerGrabsCitas } from "../datos";
import { ESTADOS_VISIBLES, estadoDe, type Agenda, type Cita, type Persona } from "../logica";
import { ESTADOS_SIMPLES, TIPOS_CITA, estadoSimple, tipoCita, type Grabs, type TipoCita } from "../tipos";
import { FiltroMulti } from "./FiltroMulti";

export type ValorFiltros = { tipo: TipoCita[]; origen: string[]; quien: string[]; estado: string[] };
export const BLOQUEO = "bloqueo";

export function useFiltros(tipo: TipoCita[] = []) {
  const [f, setF] = useState<ValorFiltros>({ tipo, origen: [], quien: [], estado: [] });
  return [f, setF] as const;
}

/** Grabación de cada llamada a la vista: para abrirla desde el calendario y para saber el tipo de las llamadas sueltas. */
export function useGrabs(citas: Cita[] | null): Grabs {
  const [grabs, setGrabs] = useState<Grabs>(() => new Map());
  const ids = useMemo(() => (citas ?? []).map((c) => c.id).sort().join(","), [citas]);
  useEffect(() => {
    if (!ids) return;
    let vivo = true;
    leerGrabsCitas(ids.split(",")).then((m) => { if (vivo) setGrabs(m); }, () => {});
    return () => { vivo = false; };
  }, [ids]);
  return grabs;
}

/** Estado que se enseña: el de venta tal cual; en el resto, pendiente, realizada, no asiste o cancelada. */
export const estadoVisto = (c: Pick<Cita, "estado">, tipo: TipoCita): { k: string; t: string; color: string } => (tipo === "leads" ? estadoDe(c.estado) : estadoSimple(c.estado));

/** ¿La llamada pasa los filtros elegidos? (el tipo se puede dejar fuera para contar cuántas hay de cada uno) */
export const pasaFiltros = (f: ValorFiltros, c: Cita, agendas: Agenda[], grabs: Grabs, conTipo = true) => {
  const tipo = tipoCita(c, agendas, grabs.get(c.id));
  return (!conTipo || !f.tipo.length || f.tipo.includes(tipo))
    && (!f.quien.length || f.quien.includes(c.equipo_id ?? ""))
    && (!f.origen.length || (tipo === "leads" && f.origen.includes(agendas.find((a) => a.id === c.agenda_id)?.fuente ?? "otra")))
    && (!f.estado.length || f.estado.includes(estadoVisto(c, tipo).k));
};

/** ¿Se enseñan los bloqueos? Sí si no se filtra por estado o si se ha marcado «Bloqueo». */
export const verBloqueos = (f: ValorFiltros) => !f.estado.length || f.estado.includes(BLOQUEO);
export const veVentas = (f: ValorFiltros) => !f.tipo.length || f.tipo.includes("leads");
export const veResto = (f: ValorFiltros) => !f.tipo.length || f.tipo.some((t) => t !== "leads");
export const hayFiltros = (f: ValorFiltros) => f.tipo.length + f.origen.length + f.quien.length + f.estado.length > 0;

/** Botones de tipo de llamada, con cuántas hay de cada uno. unico = siempre uno elegido (Pipeline: cada tipo tiene sus columnas). */
export function ChipsTipo({ f, setF, citas, agendas, grabs, unico = false }: {
  f: ValorFiltros; setF: (f: ValorFiltros) => void; citas: Cita[]; agendas: Agenda[]; grabs: Grabs; unico?: boolean;
}) {
  const n = new Map<TipoCita, number>();
  for (const c of citas) if (pasaFiltros({ ...f, estado: [], origen: [] }, c, agendas, grabs, false)) { const t = tipoCita(c, agendas, grabs.get(c.id)); n.set(t, (n.get(t) ?? 0) + 1); }
  // Al cambiar de tipo se quitan los filtros que ese tipo no tiene (si no, la vista saldría vacía sin saber por qué).
  const elegir = (tipo: TipoCita[]) => {
    const x = { ...f, tipo };
    const vale = (k: string) => k === BLOQUEO || (k.startsWith("s_") ? veResto(x) : veVentas(x));
    setF({ ...x, estado: f.estado.filter(vale), origen: veVentas(x) ? f.origen : [] });
  };
  return (
    <div className="gc-tipos" role="group" aria-label="Tipo de llamada">
      {!unico && <button type="button" aria-pressed={!f.tipo.length} className={"gc-tipo" + (!f.tipo.length ? " on" : "")} onClick={() => elegir([])}>Todas</button>}
      {TIPOS_CITA.map((t) => {
        const on = f.tipo.includes(t.k);
        return (
          <button key={t.k} type="button" aria-pressed={on} className={"gc-tipo" + (on ? " on" : "")} style={{ "--tc": t.color } as React.CSSProperties}
            onClick={() => elegir(unico ? [t.k] : on ? f.tipo.filter((x) => x !== t.k) : [...f.tipo, t.k])}>
            <span aria-hidden>{t.i}</span> {t.t} <b>{n.get(t.k) ?? 0}</b>
          </button>
        );
      })}
    </div>
  );
}

export function Filtros({ f, setF, agendas, equipo, conBloqueo = false }: {
  f: ValorFiltros; setF: (f: ValorFiltros) => void; agendas: Agenda[]; equipo: Persona[]; conBloqueo?: boolean;
}) {
  const ventas = veVentas(f), resto = veResto(f);
  const opEstados = [
    ...(ventas ? ESTADOS_VISIBLES.map((e) => ({ k: e.k, t: e.t, color: e.color })) : []),
    ...(resto ? ESTADOS_SIMPLES.map((e) => ({ k: e.k, t: ventas ? `${e.t} (no venta)` : e.t, color: e.color })) : []),
    ...(conBloqueo ? [{ k: BLOQUEO, t: "Bloqueo", color: "#98a2b3" }] : []),
  ];
  const deVenta = agendas.filter((a) => (a.tipo || "leads") === "leads");
  return (
    <div className="gc-filtros">
      {ventas && <FiltroMulti todos="Todos los orígenes" etiqueta="Filtrar por origen" valor={f.origen} onCambio={(origen) => setF({ ...f, origen })}
        opciones={[...new Map(deVenta.map((a) => [a.fuente, sistemaDe(origenesActuales(), a.fuente)?.nombre ?? a.fuente])).entries()].map(([k, t]) => ({ k, t }))} />}
      <FiltroMulti todos="Todo el equipo" etiqueta="Filtrar por persona" valor={f.quien} onCambio={(quien) => setF({ ...f, quien })}
        opciones={equipo.filter((p) => p.activo || p.roles.includes("closer")).map((p) => ({ k: p.id, t: p.nombre }))} />
      <FiltroMulti todos="Todos los estados" etiqueta="Filtrar por estado" valor={f.estado} onCambio={(estado) => setF({ ...f, estado })} opciones={opEstados} />
    </div>
  );
}
