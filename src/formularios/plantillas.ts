// Plantillas para empezar un formulario. La de setter es el primer caso real (candidatura de setter con IA, Cómete la Diabetes).
import { contenidoVacio, normalizar, type Contenido } from "./motor";
import type { TipoForm } from "./datos";
import { PLANTILLAS_CATEGORIA } from "./plantillas-categorias";

/** Lead de prueba por defecto (cámbialo por el guion del GPT «Prueba selección de setter»). */
const GUION_SETTER = `Te llamas Mari Carmen, tienes 54 años y vives en Valencia. Hace dos años te diagnosticaron diabetes tipo 2; tomas metformina y tu última glucosa en ayunas estaba en 160. Has dejado de comer pan blanco pero no ves resultados y estás cansada de dietas.
Has visto un reel de «Cómete la Diabetes» en Instagram y has comentado la palabra clave; también te apuntaste al webinar pero solo viste la mitad.
Al principio contestas con desconfianza y poco detalle. Te preocupa el precio y no tener tiempo para cocinar (trabajas en una tienda y cuidas de tu madre). Si la setter te hace sentir entendida, contarás que te da miedo acabar pinchándote insulina como tu padre.`;

const OCULTOS = [
  { id: "h_origen", nombre: "Origen", param: "origen" },
  { id: "h_campana", nombre: "Campaña", param: "campana" },
  { id: "h_palabra", nombre: "Palabra clave", param: "palabra" },
];

const SETTER: Contenido = normalizar({
  ocultos: OCULTOS,
  ajustes: { atras: true },
  preguntas: [
    { id: "bienvenida", tipo: "bienvenida", titulo: "Candidatura: Setter con IA · Cómete la Diabetes", ayuda: "Buscamos a una persona que atienda por mensaje privado a quienes nos escriben desde Instagram y desde el webinar, con ayuda de la IA.\n\nSon unos 10 minutos. Al final hay un vídeo corto y una prueba de conversación.", cfg: { boton: "Empezar" } },
    { id: "nombre", tipo: "corta", titulo: "¿Cómo te llamas?", obligatoria: true, cfg: { campo: "nombre", placeholder: "Nombre y apellidos" } },
    { id: "email", tipo: "email", titulo: "¿Cuál es tu email?", obligatoria: true, cfg: { campo: "email" } },
    { id: "telefono", tipo: "telefono", titulo: "¿Y tu WhatsApp?", ayuda: "Con el prefijo del país.", obligatoria: true, cfg: { campo: "telefono" } },
    {
      id: "experiencia", tipo: "unica", titulo: "¿Tienes experiencia como setter o vendiendo por chat?", obligatoria: true,
      opciones: [
        { id: "exp_mas6", t: "Sí, más de 6 meses", efecto: "sumar", puntos: 5 },
        { id: "exp_menos6", t: "Sí, menos de 6 meses", efecto: "sumar", puntos: 3 },
        { id: "exp_afin", t: "No, pero he trabajado en ventas o atención al cliente", efecto: "sumar", puntos: 2 },
        { id: "exp_no", t: "Ninguna" },
      ],
    },
    { id: "info_formacion", tipo: "info", titulo: "Sin problema 🙂", ayuda: "Te formamos con el método y los guiones que ya funcionan. Lo que más nos importa es tu actitud y cómo conectas con la gente.", mostrarSi: { modo: "todas", c: [{ p: "experiencia", op: "es", v: "exp_no" }] } },
    {
      id: "horas", tipo: "unica", titulo: "¿Cuántas horas al día podrías dedicarle?", obligatoria: true,
      opciones: [
        // Ejemplo de regla condicional: «menos de 2 h» solo elimina si además no tiene experiencia.
        { id: "h_menos2", t: "Menos de 2 horas", efecto: "eliminar", si: { modo: "todas", c: [{ p: "experiencia", op: "es", v: "exp_no" }] } },
        { id: "h_2a4", t: "Entre 2 y 4 horas", efecto: "sumar", puntos: 3 },
        { id: "h_4a6", t: "Entre 4 y 6 horas", efecto: "sumar", puntos: 5 },
        { id: "h_mas6", t: "Más de 6 horas", efecto: "sumar", puntos: 5 },
      ],
    },
    {
      id: "horario", tipo: "multiple", titulo: "¿En qué franjas estarías disponible?", ayuda: "Hora de España. Marca todas las que puedas.", obligatoria: true,
      opciones: [
        { id: "f_manana", t: "Mañanas (9-14 h)", efecto: "sumar", puntos: 1 },
        { id: "f_tarde", t: "Tardes (15-20 h)", efecto: "sumar", puntos: 2 },
        { id: "f_noche", t: "Noches (20-23 h)", efecto: "sumar", puntos: 2 },
        { id: "f_finde", t: "Fines de semana", efecto: "sumar", puntos: 1 },
      ],
    },
    {
      id: "ia", tipo: "unica", titulo: "¿Usas herramientas de IA en tu día a día (ChatGPT, setters automáticos…)?", obligatoria: true,
      opciones: [
        { id: "ia_mucho", t: "Sí, a diario", efecto: "sumar", puntos: 3 },
        { id: "ia_algo", t: "Alguna vez", efecto: "sumar", puntos: 1 },
        { id: "ia_no", t: "No, nunca" },
      ],
    },
    {
      id: "comision", tipo: "unica", titulo: "El puesto es a comisión por cada venta que sale de tus conversaciones. ¿Te encaja?", obligatoria: true,
      opciones: [
        { id: "com_si", t: "Sí, me encaja" },
        { id: "com_dudas", t: "Me encaja, pero quiero saber más", efecto: "restar", puntos: 1 },
        { id: "com_no", t: "No, solo busco un sueldo fijo", efecto: "eliminar" },
      ],
    },
    {
      id: "comodidad", tipo: "escala", titulo: "¿Cómo de cómoda o cómodo te sientes hablando de salud y diabetes con personas de 45 a 65 años?", obligatoria: true,
      cfg: { min: 1, max: 5, estilo: "estrellas", etqMin: "Nada", etqMax: "Muchísimo" },
      reglas: [
        { id: "r_com_alta", si: { modo: "todas", c: [{ p: "comodidad", op: "mayor", v: 3 }] }, efecto: "sumar", puntos: 3, motivo: "Se siente cómoda con el público" },
        { id: "r_com_baja", si: { modo: "todas", c: [{ p: "comodidad", op: "menor", v: 3 }] }, efecto: "restar", puntos: 2, motivo: "Poca comodidad con el público" },
      ],
    },
    { id: "porque", tipo: "larga", titulo: "¿Por qué quieres este puesto?", ayuda: "Cuéntanoslo con tus palabras.", obligatoria: true, cfg: { manual: { max: 5, criterios: "Motivación real, conexión con la salud, claridad al escribir." } } },
    { id: "video", tipo: "video", titulo: "Preséntate en un vídeo de un minuto", ayuda: "Quién eres, qué has hecho y por qué crees que encajas. No hace falta que sea perfecto: queremos verte tal cual.", obligatoria: true, cfg: { segundos: 90, manual: { max: 10, criterios: "Energía, cercanía, cómo comunica, si genera confianza." } } },
    {
      id: "roleplay", tipo: "roleplay", titulo: "Prueba de conversación con un lead", obligatoria: true,
      ayuda: "La IA hace de lead que ha comentado un reel de Cómete la Diabetes. Tú eres la setter: llévala a una llamada si encaja.",
      cfg: {
        intentos: 2, turnos: 20,
        instrucciones: "Escribe como lo harías por Instagram. Tienes 2 intentos y se guardan los dos. Cuando creas que la conversación ha terminado, pulsa «Terminar intento».",
        guion: GUION_SETTER, primerMensaje: "Hola! He comentado en vuestro vídeo, me ha llegado vuestro mensaje. De qué va esto?",
        manual: { max: 20, criterios: "Rapport, preguntas de cualificación, escucha, manejo de objeciones, propone la llamada en el momento adecuado." },
      },
    },
  ],
  finales: [{ id: "final", titulo: "¡Gracias por tu candidatura!", texto: "Revisamos todas las candidaturas personalmente. Si encajas, te escribiremos por WhatsApp en los próximos días." }],
});

export const PLANTILLAS: { k: string; t: string; sub: string; tipo: TipoForm; contenido: () => Contenido }[] = [
  { k: "blanco", t: "En blanco", sub: "Empiezas desde cero.", tipo: "otro", contenido: () => ({ ...contenidoVacio(), ocultos: OCULTOS.map((o) => ({ ...o })) }) },
  { k: "setter", t: "Selección de setter con IA", sub: "Datos, filtros que eliminan o suman, vídeo de presentación y test de roleplay con IA.", tipo: "contratacion", contenido: () => structuredClone(SETTER) },
  ...(PLANTILLAS_CATEGORIA as { k: string; t: string; sub: string; tipo: TipoForm; contenido: () => Contenido }[]),
];
