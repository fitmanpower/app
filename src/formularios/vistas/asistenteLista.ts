// Lo que el asistente de IA puede hacer en la lista de formularios: crear uno nuevo (en blanco o copiando otro,
// con todas sus pantallas o solo algunas) y abrir su editor, donde sigue con cambiar_formulario.
// Nunca publica: el formulario nuevo queda como borrador con el enlace desactivado.
import type { PantallaAsistente } from "@/asistente/Contexto";
import { TIPOS_FORM, type Carpeta, type Formulario, type TipoForm } from "../datos";
import { contenidoVacio, normalizar, type Contenido, type Grupo } from "../motor";

export type CtxLista = {
  lista: Formulario[]; carpetas: Carpeta[]; editor: boolean;
  crear: (d: { nombre: string; tipo: TipoForm; contenido: Contenido; carpeta_id?: string | null; estados?: Formulario["estados"] }) => Promise<string>;
  abrir: (id: string) => void;
};

/** Quita las condiciones que miran pantallas que ya no están (un grupo vacío deja de existir). */
function limpiarGrupo(g: Grupo | null | undefined, ids: Set<string>): Grupo | null {
  if (!g || !Array.isArray(g.c)) return null;
  const c = g.c.filter((x) => ids.has(x.p));
  return c.length ? { ...g, c } : null;
}

/** Copia de un formulario con solo algunas pantallas; lo que dependía de las quitadas se limpia. */
export function soloPantallas(c: Contenido, mantener: string[]): Contenido {
  const quedan = new Set(mantener);
  const preguntas = c.preguntas.filter((p) => quedan.has(p.id));
  if (!preguntas.length) throw new Error("Ninguna de esas pantallas existe en el formulario de origen. Pantallas: " + c.preguntas.map((p) => `${p.id} (${p.titulo.slice(0, 40)})`).join(", "));
  const ids = new Set([...preguntas.map((p) => p.id), ...(c.ocultos ?? []).map((o) => o.id)]);
  const conSi = <T extends { si?: Grupo | null }>(x: T): T | null => {
    if (!x.si || !x.si.c?.length) return x;
    const si = limpiarGrupo(x.si, ids);
    return si ? { ...x, si } : null;
  };
  return {
    ...c,
    preguntas: preguntas.map((p) => {
      const mostrarSi = limpiarGrupo(p.mostrarSi, ids);
      const saltos = (p.saltos ?? []).filter((s) => s.ir === "fin" || s.ir.startsWith("fin:") || ids.has(s.ir)).flatMap((s) => { const si = limpiarGrupo(s.si, ids); return si ? [{ ...s, si }] : []; });
      const reglas = (p.reglas ?? []).flatMap((r) => { const x = conSi(r); return x ? [x] : []; });
      const resto = { ...p };
      delete resto.mostrarSi; delete resto.saltos; delete resto.reglas;
      return { ...resto, ...(mostrarSi ? { mostrarSi } : {}), ...(saltos.length ? { saltos } : {}), ...(reglas.length ? { reglas } : {}),
        ...(p.opciones ? { opciones: p.opciones.map((o) => (o.si ? { ...o, si: limpiarGrupo(o.si, ids) } : o)) } : {}) };
    }),
    reglas: (c.reglas ?? []).flatMap((r) => { const x = conSi(r); return x ? [x] : []; }),
    finales: c.finales.map((f) => (f.si?.c?.length ? { ...f, si: limpiarGrupo(f.si, ids) } : f)),
    acciones: (c.acciones ?? []).flatMap((a) => { const x = conSi(a); return x ? [x] : []; }),
  };
}

export function pantallaLista(ctx: CtxLista): PantallaAsistente {
  return {
    id: "formularios_lista",
    titulo: "Formularios",
    datos: () => ({
      formularios: ctx.lista.map((f) => ({
        id: f.id, nombre: f.nombre, tipo: f.tipo, enlace: f.slug, activo: f.activo, publicado: !!f.publicado,
        carpeta: ctx.carpetas.find((c) => c.id === f.carpeta_id)?.nombre ?? null,
        pantallas: f.borrador.preguntas.map((p) => ({ id: p.id, tipo: p.tipo, titulo: p.titulo.slice(0, 80) })),
      })),
      carpetas: ctx.carpetas.map((c) => ({ id: c.id, nombre: c.nombre })),
    }),
    herramientas: !ctx.editor ? [] : [{
      nombre: "crear_formulario",
      descripcion: "Crea un formulario nuevo (como borrador, sin publicar) y abre su editor, donde puedes seguir cambiándolo con cambiar_formulario. Puede ser en blanco o copia de otro (copiar_de); con «mantener» la copia se queda solo con esas pantallas (ids de la lista) y conserva lo demás (finales, tareas, campos ocultos, evaluación…).",
      parametros: {
        type: "object",
        properties: {
          resumen: { type: "string", description: "Qué se va a crear, en una frase para la persona" },
          nombre: { type: "string" },
          tipo: { type: "string", enum: TIPOS_FORM.map((t) => t.k) },
          copiar_de: { type: "string", description: "Opcional: id del formulario que se copia" },
          mantener: { type: "array", items: { type: "string" }, description: "Opcional, con copiar_de: ids de las pantallas que se quedan, en el orden del original" },
          carpeta_id: { type: ["string", "null"], description: "Opcional: id de una carpeta" },
        },
        required: ["resumen", "nombre"],
      },
      cambia: true, reversible: false,
      resumen: (a) => String(a.resumen ?? "") || `Crear el formulario «${String(a.nombre ?? "")}»`,
      ejecutar: async (a) => {
        const nombre = String(a.nombre ?? "").trim().slice(0, 120);
        if (!nombre) throw new Error("Falta el nombre");
        const origen = a.copiar_de ? ctx.lista.find((f) => f.id === a.copiar_de) : undefined;
        if (a.copiar_de && !origen) throw new Error("No encuentro ese formulario. Ids: " + ctx.lista.map((f) => `${f.nombre} (${f.id})`).join(", "));
        const tipo = (TIPOS_FORM.some((t) => t.k === a.tipo) ? a.tipo : origen?.tipo ?? "otro") as TipoForm;
        const carpeta = a.carpeta_id ? ctx.carpetas.find((c) => c.id === a.carpeta_id)?.id : origen?.carpeta_id;
        let contenido = origen ? structuredClone(origen.borrador) : contenidoVacio();
        if (origen && Array.isArray(a.mantener) && a.mantener.length) contenido = soloPantallas(contenido, a.mantener.map(String));
        contenido = normalizar(contenido);
        // Los recordatorios se quedan, pero solo para quien empiece el formulario nuevo.
        if (contenido.recordatorios?.length) contenido = { ...contenido, recordatorios: contenido.recordatorios.map((r) => ({ ...r, desde: new Date().toISOString() })) };
        const id = await ctx.crear({ nombre, tipo, contenido, carpeta_id: carpeta ?? null, ...(origen ? { estados: origen.estados } : {}) });
        ctx.abrir(id);
        return {
          creado: id, nombre, pantallas: contenido.preguntas.map((p) => ({ id: p.id, tipo: p.tipo, titulo: p.titulo.slice(0, 80) })),
          nota: "Creado como borrador con el enlace desactivado, y abierto su editor. Para cambiar algo más usa cambiar_formulario o cambiar_pregunta. Nunca publiques: la persona revisa y publica.",
        };
      },
    }],
  };
}
