// Ejemplo precargado: diagnóstico de Diciembre 2026 y plan de Enero 2027 (José Antonio, 15/12/2026).
// No se escribe en la base: la pantalla lo muestra como sugerencia y Carlos pulsa «Cargar ejemplo» si lo quiere.
import type { PasoId } from "./cuellosBotella";

/** Objetivos que Carlos vio el 15/12 (lo que ya se consiguió en meses buenos). Fracciones; CPM en €. */
export const OBJETIVOS_EJEMPLO: Partial<Record<PasoId, number>> = {
  cierre: 0.30, cpm: 5.5, optin: 0.27, c2_c3: 0.82, grupo: 0.72, c1_c2: 0.69,
};

export const DIAGNOSTICO_DIC_2026 = [
  "A la Clase 3 (venta) llegaron 92 personas frente a 204–235 en jul–oct, con un gasto parecido (6.165 €).",
  "Captación: CPL 1,53 € (jul–oct 0,72–0,94 €). Sube el CPM (6,89 €) y baja el optin de la página (22,1 %).",
  "Clases: de la Clase 2 a la Clase 3 sigue el 68 % frente al 78–84 % de siempre. Es el paso más anómalo del mes.",
  "Agendas desde la Clase 3: 14 % del pico el día de venta hasta las 18:35, igual que en meses buenos.",
  "Cierre en llamada: diciembre aún sin cerrar; en noviembre cerró el 15,9 % (7/44) frente al 28,6–32,5 % de abr–sep.",
  "Cambios de este mes: comunidad de WhatsApp en vez de grupo; vídeo corto de 12 min en vez del directo previo; setters menos activos por un viaje; previo a Navidad.",
];

export interface AccionEjemplo { accion: string; paso: PasoId | null; responsable: string; estado: "pendiente"; notas: string; }
export const PLAN_ENE_2027: AccionEjemplo[] = [
  { accion: "Volver al grupo de WhatsApp en lugar de la comunidad", paso: "c2_c3", responsable: "", estado: "pendiente", notas: "Coincide con la caída de la Clase 2 a la 3 (68 % frente a 78–84 %). Gratis y reversible." },
  { accion: "Arreglar la landing para que diga lo mismo que los anuncios nuevos (mismo gancho, misma mujer)", paso: "optin", responsable: "", estado: "pendiente", notas: "Optin 22 % frente a 27 %: unas 900 leads más con el mismo gasto." },
  { accion: "Creatividades nuevas para bajar el CPM, probadas antes en la campaña de seguidores", paso: "cpm", responsable: "", estado: "pendiente", notas: "CPM 6,89 € frente a 5,50 €: +25 % de visitas a la página." },
  { accion: "Setters a tope de la Clase 1 a la Clase 3 con un plan cerrado (quién escribe, cuándo y a quién)", paso: "c1_c2", responsable: "", estado: "pendiente", notas: "Prioridad: quien no vino a la Clase 2 y quien vino y no agendó. En diciembre estuvieron menos activos por el viaje." },
  { accion: "Revisar con los closers las objeciones de noviembre y diciembre", paso: "cierre", responsable: "", estado: "pendiente", notas: "Cierre 16 % (nov) frente a 30 %: es el paso que más multiplica (×1,9 ventas)." },
  { accion: "Mantener el vídeo corto de 12 min en lugar del directo previo", paso: "c1_grupo", responsable: "", estado: "pendiente", notas: "La asistencia a la Clase 1 por lead subió del 5,2 % al 5,4 %." },
];
