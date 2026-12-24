// Diseños de partida para un email nuevo. Lo que va entre [corchetes] hay que rellenarlo: la revisión no deja enviarlo si queda alguno.
import { estiloDe, type Bloque, type Estilo } from "./email";

export const nuevoId = () => Math.random().toString(36).slice(2, 9);
/** Dirección pública: los buzones descargan el logo de aquí (en PNG, porque Outlook no abre webp). */
export const LOGO = "https://team.fitmanpower.com/marca/logo-email.png";
export const ESTILO_MARCA: Estilo = { logo: LOGO, logoAncho: 96, logoAlin: "centro", franja: true, color: "#f9b900", fondo: "#f4f4f0", fuente: "moderna", boton: "suave" };
export const ESTILO_CARTA: Estilo = { color: "#f9b900", fondo: "#ffffff", fuente: "moderna", boton: "suave" };

type SinId = Bloque extends infer B ? (B extends { id: string } ? Omit<B, "id"> : never) : never;
export type Plantilla = { k: string; t: string; d: string; asunto: string; previo: string; estilo: Estilo; bloques: SinId[] };
const FIRMA = "Un abrazo,\nCarlos";
export const PLANTILLAS: Plantilla[] = [
  { k: "carta", t: "Carta personal", d: "Como un email escrito a mano. Es lo que mejor llega.", asunto: "", previo: "", estilo: ESTILO_CARTA, bloques: [
    { t: "texto", texto: `Hola {{nombre|qué tal}},\n\n[Escribe aquí tu mensaje]\n\n${FIRMA}` }] },
  { k: "consejo", t: "Newsletter semanal", d: "Una idea bien contada, con un resumen y un botón.", asunto: "", previo: "", estilo: ESTILO_MARCA, bloques: [
    { t: "titulo", texto: "[La idea de esta semana]", tam: "g" },
    { t: "texto", texto: "Hola {{nombre|qué tal}},\n\n[Cuenta el problema con una situación que reconozcan]\n\n[Explica qué hacer, paso a paso]" },
    { t: "destacado", texto: "**Quédate con esto:** [la idea en una frase]" },
    { t: "boton", texto: "[Texto del botón]", url: "", alin: "centro" },
    { t: "texto", texto: FIRMA }] },
  { k: "webinar", t: "Invitación a una clase", d: "Titular, qué van a aprender y botón de registro.", asunto: "{{nombre|Hola}}, te guardo sitio en la clase", previo: "Es gratis y en directo", estilo: ESTILO_MARCA, bloques: [
    { t: "titulo", texto: "[Título de la clase]", tam: "g", alin: "centro" },
    { t: "texto", texto: "[centro] Clase gratuita en directo · [día y hora]" },
    { t: "boton", texto: "Reservar mi sitio", url: "", alin: "centro" },
    { t: "linea" },
    { t: "texto", texto: "Hola {{nombre|qué tal}},\n\nEn esta clase vas a ver:\n\n- [Primera cosa]\n- [Segunda cosa]\n- [Tercera cosa]\n\nNos vemos dentro,\nCarlos" }] },
  { k: "recordatorio", t: "Recordatorio", d: "Corto y directo: cuándo es y el botón para entrar.", asunto: "{{nombre|Hola}}, empezamos [cuándo]", previo: "Aquí tienes tu enlace", estilo: ESTILO_MARCA, bloques: [
    { t: "titulo", texto: "Empezamos [cuándo]", tam: "g", alin: "centro" },
    { t: "destacado", texto: "[centro] **[Día y hora]**\n[centro] Hora de España" },
    { t: "boton", texto: "Entrar en la clase", url: "", ancho: true },
    { t: "texto", texto: "Entra cinco minutos antes, con papel y boli.\n\nNos vemos dentro,\nCarlos" }] },
  { k: "historia", t: "Caso de éxito", d: "La historia de una clienta, su opinión y una llamada.", asunto: "", previo: "", estilo: ESTILO_MARCA, bloques: [
    { t: "titulo", texto: "Cómo [nombre] consiguió [resultado]", tam: "g" },
    { t: "texto", texto: "Hola {{nombre|qué tal}},\n\n[Cómo estaba antes de empezar]\n\n[Qué cambió y cuánto tardó]" },
    { t: "testimonio", texto: "[Lo que dice con sus palabras]", autor: "[Nombre y edad]" },
    { t: "texto", texto: "Si quieres que veamos tu caso, reserva una llamada:" },
    { t: "boton", texto: "Reservar mi llamada", url: "", alin: "centro" },
    { t: "texto", texto: FIRMA }] },
  { k: "oferta", t: "Oferta con fecha límite", d: "Qué incluye, hasta cuándo y botón de compra.", asunto: "", previo: "", estilo: { ...ESTILO_MARCA, boton: "pildora" }, bloques: [
    { t: "titulo", texto: "[Lo que ofreces, en una frase]", tam: "g", alin: "centro" },
    { t: "texto", texto: "Hola {{nombre|qué tal}},\n\n[Para quién es y qué consigue]\n\n**Qué incluye:**\n\n- [Primera cosa]\n- [Segunda cosa]\n- [Tercera cosa]" },
    { t: "destacado", texto: "[centro] **[Precio]**\n[centro] Hasta el [fecha límite]" },
    { t: "boton", texto: "Quiero mi plaza", url: "", ancho: true },
    { t: "texto", texto: `¿Dudas? Responde a este email y te contesto yo.\n\n${FIRMA}` }] },
  { k: "blanco", t: "En blanco", d: "Con tu logo y tus colores, sin nada más.", asunto: "", previo: "", estilo: ESTILO_MARCA, bloques: [] },
];

const conId = (b: SinId): Bloque => ({ ...structuredClone(b), id: nuevoId() }) as Bloque;
export const bloqueEstilo = (e: Estilo): Bloque => ({ ...e, id: nuevoId(), t: "estilo" });
/** Bloques de una plantilla listos para guardar. «marca» = el diseño que ya se usa en otros emails (la carta va siempre sin adornos). */
export function bloquesDe(p: Plantilla, marca?: Estilo | null): Bloque[] {
  return [bloqueEstilo(p.k === "carta" || !marca ? p.estilo : { ...p.estilo, ...marca }), ...p.bloques.map(conId)];
}
/** El último diseño con logo que se haya usado, para que un email nuevo salga igual sin volver a elegirlo. */
export function marcaUsada(emails: { bloques: Bloque[] }[]): Estilo | null {
  for (const x of emails) { const e = { ...estiloDe(x.bloques) } as Estilo & { id?: string; t?: string }; if (e.logo) { delete e.id; delete e.t; return e; } }
  return null;
}
/** Sin nada escrito todavía: el editor ofrece las plantillas. */
export const vacioDe = (bs: Bloque[]) => bs.every((b) => b.t === "estilo" || ("texto" in b && !b.texto.trim() && !("url" in b)));

/** Rellena lo que falta de un bloque para enseñarlo en el editor (un botón sin enlace no se envía, pero ahí se tiene que ver). */
export function deMuestra(b: Bloque): Bloque {
  if (b.t === "boton") return { ...b, texto: b.texto.trim() ? b.texto : "Texto del botón", url: "https://ejemplo.com" };
  if (b.t === "video") return { ...b, url: b.url.trim() || "https://ejemplo.com" };
  if (b.t === "redes" && !b.redes.some((x) => x.n.trim() && x.url.trim())) return { ...b, redes: [{ n: "Instagram", url: "https://ejemplo.com" }, { n: "YouTube", url: "https://ejemplo.com/2" }] };
  if (b.t === "redes") return { ...b, redes: b.redes.map((x) => ({ n: x.n, url: x.url.trim() ? "https://ejemplo.com" : "" })) };
  return b;
}
