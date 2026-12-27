// Explicaciones ya hechas, para cambiar lo que haga falta.
import { nid, type Bloque, type Pantalla } from "./onboarding.ts";

type Item = [string, "bien" | "mal" | "", string];
const comparar = (...xs: Item[]): Bloque => ({ id: nid(), tipo: "comparar", items: xs.map(([dibujo, vale, t]) => ({ id: nid(), dibujo, vale, t })) });
const lista = (estilo: "numeros" | "bien" | "mal", ...items: string[]): Bloque => ({ id: nid(), tipo: "lista", estilo, items });
const aviso = (emoji: string, t: string, color: "amarillo" | "verde" | "rojo" | "azul" = "amarillo"): Bloque => ({ id: nid(), tipo: "aviso", emoji, t, color });
const texto = (t: string): Bloque => ({ id: nid(), tipo: "texto", t });
const imagen = (dibujo: string | null, movil = false): Bloque => ({ id: nid(), tipo: "imagen", dibujo, movil, marcas: [] });
const pan = (titulo: string, ...bloques: Bloque[]): Pantalla => ({ id: nid(), titulo, bloques });
export const pantallaNueva = () => pan("");
export const PLANTILLAS_GUIA: { k: string; i: string; t: string; d: string; hacer: () => Pantalla[] }[] = [
  { k: "fotos", i: "📷", t: "Cómo hacerte las fotos", d: "Las 3 fotos, el móvil y los fallos típicos, con dibujos", hacer: () => [
    pan("Las 3 fotos que necesitamos", comparar(["frente", "bien", "De frente"], ["perfil", "bien", "De perfil"], ["espalda", "bien", "De espaldas"]), texto("Con ropa interior, bañador o ropa deportiva ajustada.")),
    pan("Cómo colocar el móvil", imagen("movil"), lista("numeros", "Apóyalo a la altura de la cintura.", "Ponte a unos 2 metros, para que salgas de la cabeza a los pies.", "Usa el temporizador, o pide a alguien que te la haga.")),
    pan("Así no", comparar(["cortada", "mal", "Cuerpo cortado"], ["lejos", "mal", "Muy lejos"], ["oscura", "mal", "Poca luz"], ["ropa", "mal", "Ropa ancha"], ["torcida", "mal", "Torcida"], ["espejo", "mal", "En el espejo"])),
    pan("Antes de subirlas", lista("bien", "Se me ve de la cabeza a los pies.", "Hay buena luz y la tengo de frente.", "Estoy en postura natural, sin meter tripa.", "El fondo está despejado."), aviso("💡", "Repítelas siempre en el mismo sitio y a la misma hora: así se nota el cambio."))] },
  { k: "peso", i: "⚖️", t: "Cómo pesarte", d: "Para que el peso sea comparable", hacer: () => [
    pan("Pésate siempre igual", imagen("bascula"), lista("numeros", "Por la mañana, después de ir al baño.", "En ayunas y con la mínima ropa.", "Con la báscula en suelo duro y llano.")),
    pan("Lo que lo cambia", lista("mal", "Pesarte por la noche o después de comer.", "Mover la báscula o ponerla en una alfombra.", "Asustarte por un día suelto."), aviso("💧", "El peso sube y baja por el agua. Miramos la media de la semana, no un día.", "azul"))] },
  { k: "medidas", i: "📏", t: "Cómo medirte", d: "Dónde se pone la cinta", hacer: () => [
    pan("Dónde poner la cinta", comparar(["pecho", "", "Pecho: en la parte más ancha"], ["cintura", "", "Cintura: en la parte más estrecha"], ["cadera", "", "Cadera: en la parte más ancha"], ["muslo", "", "Muslo: a mitad"])),
    pan("Cómo hacerlo bien", lista("bien", "La cinta recta y pegada, sin apretar.", "De pie, sin aguantar la respiración.", "Siempre en el mismo lado del cuerpo."), aviso("✏️", "Mide dos veces y apunta la segunda."))] },
  { k: "grabarse", i: "🎥", t: "Cómo grabarte haciendo los ejercicios", d: "El móvil, el encuadre y los fallos típicos, con dibujos", hacer: () => [
    pan("Coloca el móvil", imagen("tripode"), lista("numeros", "En vertical y apoyado en algo firme, a la altura de la cadera.", "A unos 2 o 3 metros de ti.", "Con la luz delante de ti, no detrás.")),
    pan("Que se te vea todo el cuerpo", comparar(["encuadre", "bien", "De la cabeza a los pies, también al bajar"], ["encuadre-mal", "mal", "Al bajar o subir te sales"], ["lejos", "mal", "Demasiado lejos"], ["oscura", "mal", "Poca luz"])),
    pan("Ponte de lado", imagen("sentadilla"), texto("De lado se ven bien la espalda, la cadera y las rodillas. Si en algún ejercicio hace falta de frente, te lo diremos en su vídeo.")),
    pan("Y a grabar", lista("bien", "Ropa ajustada o corta, para ver cómo te mueves.", "Haz 5 o 6 repeticiones, a tu ritmo.", "Al pulsar «Empezar a grabar» tienes 5 segundos para colocarte."), aviso("⚠️", "Si algo te duele, para. Súbelo hasta donde hayas llegado y cuéntanoslo por el grupo.", "rojo"))] },
  { k: "app", i: "📲", t: "Cómo funciona la app", d: "Una pantalla por apartado, para tus capturas con puntos", hacer: () => [
    pan("Tu día", imagen(null, true), texto("Aquí ves lo que te toca hoy: entrenamiento, menú y hábitos.")),
    pan("Tu entrenamiento", imagen(null, true), texto("Abre cada ejercicio para ver su vídeo y apunta lo que haces.")),
    pan("Tu menú", imagen(null, true), texto("Tus comidas de la semana y los cambios que puedes hacer."))] },
  { k: "captura", i: "📱", t: "Cómo funciona algo en el móvil", d: "Tus capturas dentro de un móvil, con puntos", hacer: () => [pan("Paso 1", imagen(null, true), texto("Sube tu captura y pulsa encima para poner los puntos."))] },
  { k: "blanco", i: "✏️", t: "En blanco", d: "Empieza con una pantalla vacía", hacer: () => [pantallaNueva()] },
];
