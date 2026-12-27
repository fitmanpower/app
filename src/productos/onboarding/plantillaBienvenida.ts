// «Bienvenida completa»: un onboarding ya montado de principio a fin. Lo que depende de cada empresa (vídeos, calendario, quién es el head coach) queda señalado como pendiente y no deja activarlo hasta ponerlo.
import { nid, type Contenido, type Pantalla } from "./onboarding.ts";
import { PLANTILLAS_GUIA } from "./plantillasGuia.ts";

/** Las explicaciones que usa. Si ya hay una con ese nombre, se aprovecha. */
export const GUIAS_BIENVENIDA = (["fotos", "grabarse", "app"] as const).map((k) => { const g = PLANTILLAS_GUIA.find((x) => x.k === k)!; return { k, nombre: g.t, hacer: g.hacer as () => Pantalla[] }; });
export function bienvenidaCompleta(guias: Record<"fotos" | "grabarse" | "app", string>): Contenido {
  const ejercicio = (n: number) => ({ id: nid(), t: `Ejercicio ${n}`, video: true });
  return {
    bienvenida: { titulo: "¡Hola, {{nombre}}!", texto: "Estos son tus primeros pasos para empezar. Hazlos con calma: lo que lleves se queda guardado y puedes seguir por donde lo dejaste con este mismo enlace." }, orden: true,
    pasos: [
      { id: nid(), tipo: "contrato", titulo: "Firma tu contrato" },
      { id: nid(), tipo: "evaluacion", titulo: "Rellena tu evaluación inicial", texto: "Con esto preparamos tu menú y tu entrenamiento." },
      { id: nid(), tipo: "guia", titulo: "Cómo deben ser tus fotos", guia: guias.fotos },
      { id: nid(), tipo: "archivos", titulo: "Sube tus fotos iniciales", texto: "Solo las ve tu equipo. Sirven para comparar tu progreso.", piezas: [{ id: nid(), t: "De frente", pose: "frente" }, { id: nid(), t: "De perfil", pose: "perfil" }, { id: nid(), t: "De espaldas", pose: "espalda" }] },
      { id: nid(), tipo: "intermedio", titulo: "Ahora, tus vídeos", texto: "Vas a ver vídeos de cómo se hacen unos ejercicios. Después de cada uno, grábate haciéndolo y súbelo aquí mismo.\n\nNo buscamos que salga perfecto: queremos ver cómo te mueves para preparar tu entrenamiento.", boton: "Entendido, vamos" },
      { id: nid(), tipo: "guia", titulo: "Cómo grabarte", guia: guias.grabarse },
      { id: nid(), tipo: "ejercicios", titulo: "Tu test inicial", texto: "Mira cada vídeo y grábate haciendo lo mismo.", piezas: [ejercicio(1), ejercicio(2), ejercicio(3)] },
      { id: nid(), tipo: "cita", titulo: "Reserva la llamada con tu coach", texto: "Elige el día y la hora que mejor te vengan.", agenda: null },
      { id: nid(), tipo: "app", titulo: "Instala la app", oculto: true },
      { id: nid(), tipo: "guia", titulo: "Cómo funciona la app", guia: guias.app, oculto: true },
    ],
    fin: { titulo: "¡Listo, {{nombre}}!", texto: "Ya lo tenemos todo. Tu coach lo está preparando y te escribe por el grupo." }, app: { ios: "", android: "", texto: "" },
    flujo: [
      { id: nid(), cuando: { t: "empieza" }, haz: [{
        id: nid(), tipo: "grupo", nombre: "Seg. {{nombre_completo}}", desde: "closer", aprovechar: false, miembros: ["cliente", "closer", "empresa"], fijos: [{ id: "head", t: "Head coach", equipo: null }], admins: ["empresa", "head"], foto: { modo: "una", una: { emoji: "💪", fondo: "#f9b900" } },
        invitacion: "¡Hola, {{nombre}}! WhatsApp no nos deja añadirte directamente a tu grupo de seguimiento. Entra desde aquí: {{enlace_grupo}}" }] },
      { id: nid(), cuando: { t: "grupo" }, haz: [
        { id: nid(), tipo: "mensaje", a: "grupo", desde: "", texto: "{{nombre}} te dejo por aquí las tareas que tienes que realizar en estos días. Cualquier duda, puedes preguntarle a {{coach}}, que en un ratito se presentará :)\n\nPara empezar el programa lo único que tienes que hacer es seguir lo que te dice este enlace. Lleva algo de tiempo, pero no te preocupes porque si lo dejas a medias luego puedes seguir por donde lo dejaste:\n\n{{enlace}}\n\nA partir de ahora, todas las dudas las comentas por aquí, vale?" },
        { id: nid(), tipo: "esperar", n: 10, u: "minutos" },
        { id: nid(), tipo: "mensaje", a: "grupo", desde: "empresa", texto: "¡Bienvenida, {{nombre}}!", media: { tipo: "video", url: "" } }] },
      { id: nid(), cuando: { t: "acaba" }, haz: [{ id: nid(), tipo: "email", a: "coach", asunto: "{{nombre_completo}} ha terminado su onboarding", texto: "{{nombre_completo}} ha terminado sus primeros pasos de {{programa}}: evaluación, fotos y vídeos del test.", respuestas: true }] },
    ],
  };
}
