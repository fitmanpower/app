// Lo que el asistente de IA puede hacer en el editor de un formulario: cambiar TODO el borrador (pantallas, finales,
// reglas, ocultos, tareas, recordatorios, scorecard, ajustes) y los datos del formulario (nombre, tipo, carpeta, clasificación).
// Nunca publica: todo va al borrador y se puede deshacer.
import type { HerramientaPantalla, PantallaAsistente } from "@/asistente/Contexto";
import { TIPOS_FORM, type Carpeta, type Formulario, type TipoForm } from "../datos";
import { estadosDe, type EstadoDef } from "../estados";
import { normalizar, type Contenido, type Pregunta } from "../motor";

const PARTES = ["preguntas", "finales", "reglas", "ocultos", "acciones", "recordatorios", "scorecard", "ajustes"] as const;
type Datos = { nombre?: string; tipo?: TipoForm; carpeta_id?: string | null; estados?: EstadoDef[] };

export type CtxEditor = {
  f: Formulario; b: () => Contenido; carpetas: Carpeta[]; enlace: string; sinPublicar: boolean; editor: boolean;
  cambiar: (c: Contenido) => void; guardarDatos: (x: Datos) => Promise<void>;
  aviso: (t: string, deshacer?: () => void) => void; elegir: (id: string) => void;
};

/** Los recordatorios nuevos solo van a quien abandone a partir de ahora (como al crearlos a mano). */
function conDesde(nuevo: Contenido, antes: Contenido): Contenido {
  if (!nuevo.recordatorios) return nuevo;
  const ya = new Set((antes.recordatorios ?? []).map((r) => r.id));
  const ahora = new Date().toISOString();
  return { ...nuevo, recordatorios: nuevo.recordatorios.map((r) => (ya.has(r.id) || r.desde ? r : { ...r, desde: ahora })) };
}

function aplicarDatos(ctx: CtxEditor, a: Record<string, unknown>): Datos {
  const d: Datos = {};
  if (typeof a.nombre === "string" && a.nombre.trim()) d.nombre = a.nombre.trim().slice(0, 120);
  if (typeof a.tipo === "string" && TIPOS_FORM.some((t) => t.k === a.tipo)) d.tipo = a.tipo as TipoForm;
  if (a.carpeta_id !== undefined) {
    if (a.carpeta_id === null || a.carpeta_id === "") d.carpeta_id = null;
    else if (ctx.carpetas.some((c) => c.id === a.carpeta_id)) d.carpeta_id = String(a.carpeta_id);
    else throw new Error("Esa carpeta no existe. Carpetas: " + ctx.carpetas.map((c) => `${c.nombre} (${c.id})`).join(", "));
  }
  if (Array.isArray(a.estados)) {
    const lista = estadosDe({ estados: a.estados as EstadoDef[], tipo: d.tipo ?? ctx.f.tipo });
    if (!lista.length) throw new Error("La clasificación necesita al menos un estado");
    d.estados = lista;
  }
  return d;
}

export function pantallaEditor(ctx: CtxEditor): PantallaAsistente {
  const { f } = ctx;
  const herramientas: HerramientaPantalla[] = !ctx.editor ? [] : [
    {
      nombre: "cambiar_formulario",
      descripcion: "Cambia el formulario abierto (borrador; nunca publica). Manda solo las partes que cambian y cada una ENTERA: preguntas, finales, reglas, ocultos, acciones (tareas automáticas), recordatorios, scorecard (evaluación con IA), ajustes. También nombre, tipo, carpeta_id y estados (clasificación de respuestas). Sirve también para crear el formulario entero desde cero.",
      parametros: {
        type: "object",
        properties: {
          resumen: { type: "string", description: "Qué cambia, en una frase para la persona" },
          nombre: { type: "string" }, tipo: { type: "string", enum: TIPOS_FORM.map((t) => t.k) },
          carpeta_id: { type: ["string", "null"], description: "id de una carpeta existente o null para sacarlo de la carpeta" },
          estados: { type: "array", items: { type: "object" }, description: "Clasificación completa de las respuestas" },
          preguntas: { type: "array", items: { type: "object" } }, finales: { type: "array", items: { type: "object" } },
          reglas: { type: "array", items: { type: "object" } }, ocultos: { type: "array", items: { type: "object" } },
          acciones: { type: "array", items: { type: "object" } }, recordatorios: { type: "array", items: { type: "object" } },
          scorecard: { type: ["object", "null"] }, ajustes: { type: "object" },
        },
        required: ["resumen"],
      },
      cambia: true, reversible: true,
      resumen: (a) => {
        const qué = [...PARTES.filter((k) => a[k] !== undefined), ...(["nombre", "tipo", "carpeta_id", "estados"] as const).filter((k) => a[k] !== undefined)];
        return "Cambiar " + (qué.join(", ") || "el formulario");
      },
      ejecutar: async (a) => {
        const antes = ctx.b();
        const mezcla: Record<string, unknown> = { ...antes };
        let partes = 0;
        for (const k of PARTES) if (a[k] !== undefined) { mezcla[k] = a[k] === null ? undefined : a[k]; partes++; }
        const datos = aplicarDatos(ctx, a);
        if (!partes && !Object.keys(datos).length) throw new Error("No has mandado nada que cambiar");
        let nuevo = antes;
        if (partes) {
          nuevo = conDesde(normalizar(mezcla), antes);
          if (antes.ajustes?.color && !(a.ajustes as { color?: string } | undefined)?.color) nuevo = { ...nuevo, ajustes: { ...nuevo.ajustes, color: antes.ajustes.color } };
          if (!nuevo.preguntas.length && antes.preguntas.length) throw new Error("El formulario se quedaría sin pantallas: revisa las preguntas que mandas");
          ctx.cambiar(nuevo);
        }
        const datosAntes: Datos = { nombre: f.nombre, tipo: f.tipo, carpeta_id: f.carpeta_id, estados: f.estados };
        if (Object.keys(datos).length) await ctx.guardarDatos(datos);
        ctx.aviso("Formulario cambiado por el asistente (borrador)", () => {
          if (partes) ctx.cambiar(antes);
          if (Object.keys(datos).length) ctx.guardarDatos(Object.fromEntries(Object.keys(datos).map((k) => [k, datosAntes[k as keyof Datos]])) as Datos);
        });
        if (partes && nuevo.preguntas[0] && !antes.preguntas.length) ctx.elegir(nuevo.preguntas[0].id);
        return { hecho: true, pantallas: nuevo.preguntas.length, finales: nuevo.finales.length, tareas: nuevo.acciones?.length ?? 0, recordatorios: nuevo.recordatorios?.length ?? 0, scorecard: !!nuevo.scorecard, datos: Object.keys(datos), nota: "Guardado en el borrador. La persona publica cuando quiera." };
      },
    },
    {
      nombre: "cambiar_pregunta",
      descripcion: "Cambia una sola pantalla del formulario abierto (o la añade si el id no existe). Manda la pantalla completa o solo los campos que cambian (se mezclan con los actuales). Con borrar: true, la quita.",
      parametros: {
        type: "object",
        properties: {
          resumen: { type: "string" },
          id: { type: "string", description: "id de la pantalla (nuevo para añadirla)" },
          pregunta: { type: "object", description: "Campos de la pantalla: tipo, titulo, ayuda, obligatoria, opciones, cfg, mostrarSi, saltos, reglas, filtro" },
          despues_de: { type: "string", description: "Al añadir: id de la pantalla tras la que va (si no, al final, antes de nada)" },
          borrar: { type: "boolean" },
        },
        required: ["resumen", "id"],
      },
      cambia: true, reversible: true,
      ejecutar: (a) => {
        const antes = ctx.b();
        const id = String(a.id ?? "");
        const i = antes.preguntas.findIndex((p) => p.id === id);
        let preguntas: Pregunta[];
        if (a.borrar) {
          if (i < 0) throw new Error("No hay ninguna pantalla con ese id");
          preguntas = antes.preguntas.filter((p) => p.id !== id);
        } else if (i >= 0) {
          preguntas = antes.preguntas.map((p) => (p.id === id ? { ...p, ...(a.pregunta as object), id } as Pregunta : p));
        } else {
          const np = { ...(a.pregunta as object), id } as Pregunta;
          const j = a.despues_de ? antes.preguntas.findIndex((p) => p.id === a.despues_de) : -1;
          preguntas = j >= 0 ? [...antes.preguntas.slice(0, j + 1), np, ...antes.preguntas.slice(j + 1)] : [...antes.preguntas, np];
        }
        const nuevo = normalizar({ ...antes, preguntas });
        if (antes.ajustes?.color) nuevo.ajustes = { ...nuevo.ajustes, color: antes.ajustes.color };
        const queda = nuevo.preguntas.find((p) => p.id === id);
        if (!a.borrar && !queda) throw new Error("La pantalla no es válida (revisa el tipo y los campos)");
        ctx.cambiar(nuevo);
        if (queda) ctx.elegir(id);
        ctx.aviso("Pantalla cambiada por el asistente (borrador)", () => ctx.cambiar(antes));
        return { hecho: true, pantalla: queda ?? null };
      },
    },
  ];
  return {
    id: "formulario_editor",
    titulo: `Editor del formulario «${f.nombre}»`,
    datos: () => ({
      formulario: {
        id: f.id, nombre: f.nombre, tipo: f.tipo, enlace: ctx.enlace, activo: f.activo, publicado: !!f.publicado,
        cambios_sin_publicar: ctx.sinPublicar, carpeta_id: f.carpeta_id, carpetas: ctx.carpetas.map((c) => ({ id: c.id, nombre: c.nombre })),
        estados: estadosDe(f),
      },
      borrador: ctx.b(),
    }),
    herramientas,
  };
}
