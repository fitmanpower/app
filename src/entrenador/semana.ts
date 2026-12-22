// Marco semanal del entrenador (Carlos, 22-dic): qué toca cada día y a qué apartado lleva cada tarea.
// La clave de cada tarea se guarda en mkt_ent_hechas: si se cambia, las marcas antiguas dejan de verse.
import { addD, mon, pd } from "../clientes/base.ts";

export type Area = "seguimientos" | "soporte" | "menus" | "llamadas" | "numeros" | "reunion" | "programar" | "onboarding";
export type TareaDia = { k: string; area: Area; t: string; d?: string };

/** Apartado de la app al que lleva cada tarea (sin ruta = aún no tiene sitio propio). */
export const AREAS: Record<Area, { /** Emoji; Soporte lleva el icono de WhatsApp. */ ico?: string; ruta?: string; abrir?: string }> = {
  seguimientos: { ico: "👀", ruta: "/clientes", abrir: "Planificador" },
  soporte: { ruta: "/servicio/soporte", abrir: "Soporte" },
  menus: { ico: "🥗", ruta: "/clientes/nutricion/clientas", abrir: "Nutrición" },
  llamadas: { ico: "📞", ruta: "/ventas/mi-agenda", abrir: "Mi agenda" },
  numeros: { ico: "📊" },
  reunion: { ico: "👥" },
  programar: { ico: "🗓️", ruta: "/clientes/lista", abrir: "Mis clientes" },
  onboarding: { ico: "🌱", ruta: "/clientes/nutricion/clientas", abrir: "Nutrición" },
};

const SOPORTE: TareaDia[] = [
  { k: "soporte_1", area: "soporte", t: "Soporte · 1.ª tanda" },
  { k: "soporte_2", area: "soporte", t: "Soporte · 2.ª tanda" },
];
const LLAMADAS: TareaDia = { k: "llamadas", area: "llamadas", t: "Llamadas de seguimiento u onboarding" };
const MENUS: TareaDia = { k: "menus", area: "menus", t: "Menús", d: "Los entregables que hay que darle a cada clienta" };

/** 1 = lunes … 5 = viernes. */
export const SEMANA: Record<number, TareaDia[]> = {
  1: [{ k: "seguimientos", area: "seguimientos", t: "Seguimientos de las clientas" }, ...SOPORTE],
  2: [MENUS, ...SOPORTE, LLAMADAS],
  3: [MENUS, ...SOPORTE, LLAMADAS],
  4: [
    { k: "menus", area: "menus", t: "Terminar los menús", d: "Los entregables que queden de martes y miércoles" },
    { k: "numeros", area: "numeros", t: "Rellenar KPIs y OKRs" },
    { k: "reunion", area: "reunion", t: "Reunión semanal" },
    ...SOPORTE, LLAMADAS,
  ],
  5: [
    { k: "programar", area: "programar", t: "Programar la semana que viene", d: "Con las modificaciones que necesite cada clienta" },
    ...SOPORTE, LLAMADAS,
    { k: "onboarding", area: "onboarding", t: "Dejar hecho el onboarding de las clientas nuevas" },
  ],
};

export const NOMBRE_DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const diaSemana = (fecha: string) => pd(fecha).getDay();
/** Tareas de una fecha (fin de semana: ninguna). */
export const tareasDe = (fecha: string): TareaDia[] => SEMANA[diaSemana(fecha)] ?? [];
/** De lunes a viernes de la semana de esa fecha. */
export const laborables = (fecha: string): string[] => [0, 1, 2, 3, 4].map((n) => addD(mon(fecha), n));
/** Cuántas tareas de ese día están hechas. «hechas» son claves fecha|tarea. */
export function progreso(fecha: string, hechas: Set<string>) {
  const ts = tareasDe(fecha);
  return { total: ts.length, hechas: ts.filter((t) => hechas.has(`${fecha}|${t.k}`)).length };
}
