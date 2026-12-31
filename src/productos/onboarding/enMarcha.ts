// Lo que se va haciendo solo con un cliente nuevo, en frases cortas para el closer: qué está hecho, qué falta y qué ha fallado. Sin dependencias: se prueba con node (enMarcha.test.ts).
import { accionesDe, avance, grupoDe, resumenAccion, type Contenido, type Grupo, type Hechos, type Resultado } from "./onboarding.ts";

export type Linea = {
  id: string; t: string; detalle?: string;
  /** espera = no falla, pero depende del cliente o aún no toca. */ estado: "hecho" | "yendo" | "espera" | "mal";
  /** Qué se puede hacer a mano. */ que?: "grupo" | "entrar" | "faltan" | "accion";
};
type O = { contenido: Contenido; grupo: Grupo; acciones: Record<string, Resultado>; pasos: Hechos; estado: string; cliente_nombre: string };

export function marchaDe(o: O): Linea[] {
  const r: Linea[] = [], g = o.grupo, nombre = o.cliente_nombre.split(" ")[0], conGrupo = !!o.contenido.soloGrupo || !!grupoDe(o.contenido);
  if (conGrupo && !g.no) {
    if (g.estado === "error" || (g.estado === "creando" && g.detalle && !g.jid)) r.push({ id: "grupo", t: "No se ha podido crear su grupo", detalle: g.detalle, estado: "mal", que: "grupo" });
    else if (!g.jid) r.push({ id: "grupo", t: "Creando su grupo de WhatsApp…", estado: "yendo" });
    else {
      r.push({ id: "grupo", t: g.previo ? "Se sigue con su grupo de WhatsApp" : "Grupo de WhatsApp creado", detalle: g.nombre, estado: "hecho" });
      const sinTel = g.sin_tel ?? [], fuera = [...sinTel.map((x) => `${x} (sin teléfono en Usuarios)`), ...(g.faltan ?? []).filter((x) => x !== o.cliente_nombre)];
      if (fuera.length && g.estado !== "creando") r.push({ id: "faltan", t: "Falta gente en su grupo", detalle: fuera.join(", "), estado: "mal", que: "faltan" });
      if (g.estado === "listo") r.push({ id: "entrar", t: `${nombre} está dentro del grupo`, estado: "hecho" });
      else if (g.estado === "esperando") r.push({ id: "entrar", t: `Falta que ${nombre} entre en el grupo`, detalle: g.detalle ?? "Lo que se le escriba allí sale cuando entre.", estado: g.detalle?.includes("no se pudo") || g.detalle?.includes("no ha salido") ? "mal" : "espera", que: "entrar" });
    }
  }
  if (o.contenido.soloGrupo) return r;
  // Del resto, lo del principio siempre; lo que viene después, solo si ha fallado.
  const alPrincipio = new Set(o.contenido.flujo.filter((x) => x.cuando.t === "empieza").flatMap((x) => x.haz.map((a) => a.id)));
  for (const a of accionesDe(o.contenido)) {
    if (a.tipo === "grupo" || a.tipo === "esperar") continue;
    const x = o.acciones[a.id]; if (!alPrincipio.has(a.id) && x?.ok !== false) continue;
    const enCola = a.tipo === "mensaje" && a.a === "grupo" && !g.no && x?.ok === true && g.estado !== "listo" && (!g.jid || !!g.cola?.length);
    r.push({ id: a.id, t: resumenAccion(a), detalle: x?.detalle ?? "Aún no toca", estado: !x || enCola ? "espera" : x.ok === null ? "yendo" : x.ok ? "hecho" : "mal", ...(x?.ok === false ? { que: "accion" as const } : {}) });
  }
  const n = avance(o.contenido, o.pasos), firma = o.contenido.pasos.find((p) => p.tipo === "contrato" && !p.oculto);
  if (firma) r.push({ id: "contrato", t: o.pasos[firma.id] ? "Contrato firmado" : "Falta que firme el contrato", estado: o.pasos[firma.id] ? "hecho" : "espera" });
  r.push({ id: "pasos", t: o.estado === "terminado" ? "Ha terminado sus pasos" : `Sus pasos: ${n.hechos} de ${n.total}`, estado: o.estado === "terminado" ? "hecho" : "espera" });
  return r;
}
/** Para una fila de la tabla. */
export const resumenMarcha = (o: O) => { const ls = marchaDe(o), n = avance(o.contenido, o.pasos); return { mal: ls.filter((x) => x.estado === "mal").length, yendo: ls.some((x) => x.estado === "yendo"), t: o.contenido.soloGrupo ? "Solo el grupo" : o.estado === "terminado" ? "Terminado" : `${n.hechos} de ${n.total}` }; };
