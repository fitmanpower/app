// Puntos de partida para una campaña nueva.
import type { Bloque } from "./email";

export const nuevoId = () => Math.random().toString(36).slice(2, 9);
export const PLANTILLAS: { k: string; t: string; d: string; asunto: string; previo: string; bloques: () => Bloque[] }[] = [
  { k: "carta", t: "Carta personal", d: "Como un email escrito a mano. Es lo que mejor llega.", asunto: "", previo: "", bloques: () => [
    { id: nuevoId(), t: "texto", texto: "Hola {{nombre|qué tal}},\n\n[Escribe aquí tu mensaje]\n\nUn abrazo,\nCarlos" }] },
  { k: "webinar", t: "Invitación a un webinar", d: "Titular, qué van a aprender y botón de registro.", asunto: "{{nombre|Hola}}, te guardo sitio en la clase", previo: "Es gratis y en directo", bloques: () => [
    { id: nuevoId(), t: "titulo", texto: "[Título de la clase]" },
    { id: nuevoId(), t: "texto", texto: "Hola {{nombre|qué tal}},\n\nEl [día y hora] doy una clase gratuita en directo. Vas a ver:\n\n- [Primera cosa]\n- [Segunda cosa]\n- [Tercera cosa]" },
    { id: nuevoId(), t: "boton", texto: "Reservar mi sitio", url: "" },
    { id: nuevoId(), t: "texto", texto: "Nos vemos dentro,\nCarlos" }] },
  { k: "blanco", t: "En blanco", d: "Empieza desde cero.", asunto: "", previo: "", bloques: () => [] },
];
