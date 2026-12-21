// Plantillas por categoría: cada una trae sus preguntas, su forma de evaluar (puntos, reglas, perfiles, pantallas finales)
// y entra con la clasificación de respuestas de su categoría (estados.ts). Todo se puede cambiar después en el editor.
import { normalizar, type Contenido } from "./motor";

const OCULTOS = [
  { id: "h_origen", nombre: "Origen", param: "origen" },
  { id: "h_campana", nombre: "Campaña", param: "campana" },
  { id: "h_palabra", nombre: "Palabra clave", param: "palabra" },
];
const contacto = (telefono = true) => [
  { id: "nombre", tipo: "corta", titulo: "¿Cómo te llamas?", obligatoria: true, cfg: { campo: "nombre", placeholder: "Nombre y apellidos" } },
  { id: "email", tipo: "email", titulo: "¿Cuál es tu email?", obligatoria: true, cfg: { campo: "email" } },
  ...(telefono ? [{ id: "telefono", tipo: "telefono", titulo: "¿Y tu WhatsApp?", ayuda: "Con el prefijo del país.", obligatoria: true, cfg: { campo: "telefono" } }] : []),
];
const op = (id: string, t: string, efecto?: "sumar" | "restar" | "eliminar", puntos?: number, extra: object = {}) => ({ id, t, ...(efecto ? { efecto, puntos: puntos ?? 0 } : {}), ...extra });
const si = (p: string, o: string, v: string | number, v2?: number) => ({ modo: "todas", c: [{ p, op: o, v, ...(v2 != null ? { v2 } : {}) }] });

// ─── Contratación: valoración de la entrevista (la rellena quien entrevista)
const ENTREVISTA = normalizar({
  ajustes: { atras: true, diseno: "simple" },
  preguntas: [
    { id: "bienvenida", tipo: "bienvenida", titulo: "Valoración de entrevista", ayuda: "Rellénalo nada más terminar la entrevista. Puntúa de 1 a 5 cada aspecto." },
    { id: "candidato", tipo: "corta", titulo: "Nombre de la persona entrevistada", obligatoria: true, cfg: { campo: "nombre" } },
    { id: "entrevistador", tipo: "corta", titulo: "Quién entrevista", obligatoria: true },
    { id: "fase", tipo: "unica", titulo: "Fase del proceso", obligatoria: true, opciones: [op("f1", "Primera entrevista"), op("f2", "Segunda entrevista / prueba práctica"), op("f3", "Entrevista final")] },
    ...[["comunicacion", "Comunicación y claridad"], ["empatia", "Empatía y escucha"], ["ventas", "Criterio comercial (cualifica, maneja objeciones)"], ["actitud", "Actitud y energía"], ["encaje", "Encaje con el equipo y la marca"]].map(([id, t]) => ({
      id, tipo: "escala", titulo: t, obligatoria: true, cfg: { min: 1, max: 5, estilo: "numeros", etqMin: "Flojo", etqMax: "Excelente" },
      reglas: [1, 2, 3, 4, 5].map((n) => ({ id: `r_${id}_${n}`, si: si(id, "es", n), efecto: n >= 3 ? "sumar" : "restar", puntos: n >= 3 ? (n - 2) * 2 : (3 - n) * 2, motivo: `${t}: ${n}/5` })),
    })),
    { id: "alarma", tipo: "sino", titulo: "¿Has visto alguna señal de alarma que la descarte?", obligatoria: true, opciones: [op("si", "Sí", "eliminar"), op("no", "No")] },
    { id: "alarma_cual", tipo: "larga", titulo: "¿Cuál?", obligatoria: true, mostrarSi: si("alarma", "es", "si") },
    { id: "decision", tipo: "unica", titulo: "Tu recomendación", obligatoria: true, opciones: [op("d_si", "Pasa a la siguiente fase", "sumar", 5), op("d_dudas", "Con dudas"), op("d_no", "No sigue", "eliminar")] },
    { id: "notas", tipo: "larga", titulo: "Notas de la entrevista", obligatoria: false },
  ],
  finales: [{ id: "final", titulo: "Valoración guardada", texto: "La tienes en Respuestas, ordenada por puntos junto al resto de candidaturas." }],
});

// ─── Cualificación de leads (antes de la llamada): puntos por encaje y final según la nota
const CUALIFICACION = normalizar({
  ocultos: OCULTOS, ajustes: { atras: true },
  preguntas: [
    { id: "bienvenida", tipo: "bienvenida", titulo: "Vamos a ver si podemos ayudarte", ayuda: "Son 2 minutos. Así preparamos tu llamada con lo que de verdad necesitas." },
    { id: "situacion", tipo: "unica", titulo: "¿Cuál es tu situación ahora mismo?", obligatoria: true, opciones: [
      op("s_dt2", "Tengo diabetes tipo 2", "sumar", 5), op("s_pre", "Tengo prediabetes o resistencia a la insulina", "sumar", 4),
      op("s_peso", "Quiero perder peso y mejorar mi salud", "sumar", 3), op("s_dt1", "Tengo diabetes tipo 1", "eliminar"), op("s_otro", "Otra cosa", "sumar", 0)] },
    { id: "objetivo", tipo: "larga", titulo: "¿Qué te gustaría conseguir en los próximos 3 meses?", obligatoria: true },
    { id: "urgencia", tipo: "escala", titulo: "¿Cuánto te urge solucionarlo?", obligatoria: true, cfg: { min: 1, max: 10, estilo: "numeros", etqMin: "Nada", etqMax: "Muchísimo" },
      reglas: [{ id: "r_urg_alta", si: si("urgencia", "mayor", 7), efecto: "sumar", puntos: 5, motivo: "Urgencia alta" }, { id: "r_urg_media", si: si("urgencia", "entre", 5, 7), efecto: "sumar", puntos: 2, motivo: "Urgencia media" }, { id: "r_urg_baja", si: si("urgencia", "menor", 4), efecto: "restar", puntos: 3, motivo: "Poca urgencia" }] },
    { id: "intentos", tipo: "unica", titulo: "¿Has probado ya otras cosas?", obligatoria: true, opciones: [op("i_muchas", "Sí, muchas y no me han funcionado", "sumar", 3), op("i_alguna", "Alguna", "sumar", 1), op("i_no", "No, es la primera vez")] },
    { id: "inversion", tipo: "unica", titulo: "Si encontramos el plan adecuado para ti, ¿estarías en disposición de invertir en tu salud?", obligatoria: true, opciones: [
      op("inv_si", "Sí, si veo que funciona", "sumar", 5), op("inv_dudas", "Depende del precio", "sumar", 1), op("inv_no", "Ahora mismo no puedo invertir", "eliminar")] },
    { id: "decide", tipo: "unica", titulo: "¿La decisión la tomas tú?", obligatoria: true, opciones: [op("dec_yo", "Sí, yo", "sumar", 2), op("dec_pareja", "La hablo con mi pareja o familia")] },
    ...contacto(),
  ],
  finales: [
    { id: "f_cualificado", titulo: "¡Encajas con lo que hacemos!", texto: "Elige ahora el día y la hora de tu llamada.", boton: { t: "Reservar mi llamada", url: "https://team.fitmanpower.com/r/organico-ia" }, min: 12 },
    { id: "f_no", titulo: "¡Gracias por contárnoslo!", texto: "Te enviaremos por email contenido gratuito que te va a ayudar. Si tu situación cambia, aquí estaremos." },
  ],
});

// ─── Satisfacción (NPS): perfiles promotor / neutro / detractor
const SATISFACCION = normalizar({
  ajustes: { atras: true, dims: ["promotor", "neutro", "detractor"] },
  preguntas: [
    { id: "bienvenida", tipo: "bienvenida", titulo: "¿Qué tal tu experiencia con nosotros?", ayuda: "1 minuto. Nos ayuda muchísimo a mejorar." },
    { id: "nps", tipo: "opinion", titulo: "Del 0 al 10, ¿cuánto nos recomendarías a una amiga o familiar?", obligatoria: true, cfg: { min: 0, max: 10, etqMin: "Nada probable", etqMax: "Muy probable" },
      reglas: [
        { id: "r_prom", si: si("nps", "mayor", 8), efecto: "sumar", puntos: 1, dim: "promotor", motivo: "Promotora (9-10)" },
        { id: "r_neut", si: si("nps", "entre", 7, 8), efecto: "sumar", puntos: 1, dim: "neutro", motivo: "Neutra (7-8)" },
        { id: "r_detr", si: si("nps", "menor", 7), efecto: "sumar", puntos: 1, dim: "detractor", motivo: "Detractora (0-6)" },
      ] },
    { id: "lo_mejor", tipo: "larga", titulo: "¿Qué es lo que más te ha gustado?", obligatoria: false },
    { id: "mejorar", tipo: "larga", titulo: "¿Qué mejorarías?", obligatoria: false },
    { id: "trato", tipo: "escala", titulo: "¿Cómo valoras el trato del equipo?", obligatoria: true, cfg: { min: 1, max: 5, estilo: "estrellas" } },
    { id: "resultados", tipo: "escala", titulo: "¿Y los resultados que has conseguido?", obligatoria: true, cfg: { min: 1, max: 5, estilo: "estrellas" } },
    { id: "testimonio", tipo: "sino", titulo: "¿Nos dejarías compartir tu experiencia como testimonio?", obligatoria: true, mostrarSi: si("nps", "mayor", 8) },
    ...contacto(false),
  ],
  finales: [
    { id: "f_prom", titulo: "¡Gracias de corazón! 💛", texto: "Nos alegra muchísimo. Si te apetece, déjanos una reseña: ayuda a que nos encuentren más personas.", dim: "promotor" },
    { id: "f_detr", titulo: "Gracias por ser sincera", texto: "Lo vamos a revisar y alguien del equipo te escribirá para ver cómo mejorarlo.", dim: "detractor" },
    { id: "f_gen", titulo: "¡Gracias!", texto: "Hemos recibido tu opinión." },
  ],
});

// ─── Seguimiento de clientas (check-in semanal): resta puntos si algo va mal → se ve quién necesita atención
const SEGUIMIENTO = normalizar({
  ajustes: { atras: true, diseno: "simple" },
  preguntas: [
    { id: "bienvenida", tipo: "bienvenida", titulo: "Revisión semanal", ayuda: "Cuéntanos cómo ha ido la semana. Tu coach lo revisa y te responde." },
    ...contacto(false),
    { id: "peso", tipo: "numero", titulo: "Peso de esta semana (kg)", obligatoria: false, cfg: { min: 30, max: 300, paso: 0.1 } },
    { id: "glucosa", tipo: "numero", titulo: "Glucosa en ayunas (mg/dL), si la has medido", obligatoria: false, cfg: { min: 40, max: 500 },
      reglas: [{ id: "r_gluc_alta", si: si("glucosa", "mayor", 180), efecto: "restar", puntos: 5, motivo: "Glucosa en ayunas alta" }] },
    { id: "adherencia", tipo: "escala", titulo: "¿Cuánto has seguido el plan de comidas?", obligatoria: true, cfg: { min: 1, max: 5, estilo: "estrellas" },
      reglas: [{ id: "r_adh_baja", si: si("adherencia", "menor", 3), efecto: "restar", puntos: 5, motivo: "Le cuesta seguir el plan" }, { id: "r_adh_alta", si: si("adherencia", "mayor", 3), efecto: "sumar", puntos: 3, motivo: "Sigue bien el plan" }] },
    { id: "ejercicio", tipo: "unica", titulo: "¿Cuántos días has hecho ejercicio?", obligatoria: true, opciones: [op("e0", "Ninguno", "restar", 3), op("e12", "1-2 días"), op("e34", "3-4 días", "sumar", 2), op("e5", "5 o más", "sumar", 3)] },
    { id: "energia", tipo: "escala", titulo: "¿Cómo está tu energía?", obligatoria: true, cfg: { min: 1, max: 5, estilo: "numeros", etqMin: "Muy baja", etqMax: "Genial" },
      reglas: [{ id: "r_energia", si: si("energia", "menor", 3), efecto: "restar", puntos: 2, motivo: "Energía baja" }] },
    { id: "dificultad", tipo: "larga", titulo: "¿Qué te ha costado más esta semana?", obligatoria: false },
    { id: "fotos", tipo: "archivo", titulo: "Fotos de progreso o de tus comidas (opcional)", obligatoria: false, cfg: { aceptar: "image/*", mb: 20 } },
  ],
  finales: [{ id: "final", titulo: "¡Gracias! Revisión enviada", texto: "Tu coach la verá y te responderá en tu app o por WhatsApp." }],
});

// ─── Interno del equipo: propuestas de mejora, priorizadas por impacto y urgencia
const MEJORA = normalizar({
  ajustes: { atras: true, diseno: "simple" },
  preguntas: [
    { id: "bienvenida", tipo: "bienvenida", titulo: "Propuesta de mejora", ayuda: "Cualquier cosa que haría que trabajemos mejor: procesos, herramientas, clientes, comunicación…" },
    { id: "quien", tipo: "corta", titulo: "Tu nombre", obligatoria: true, cfg: { campo: "nombre" } },
    { id: "area", tipo: "desplegable", titulo: "Área", obligatoria: true, opciones: [op("a_mkt", "Marketing y contenido"), op("a_setting", "Setting"), op("a_ventas", "Ventas / llamadas"), op("a_clientes", "Atención a clientas"), op("a_app", "App y herramientas"), op("a_equipo", "Equipo y organización"), op("a_otra", "Otra")] },
    { id: "problema", tipo: "larga", titulo: "¿Qué problema has visto?", obligatoria: true },
    { id: "propuesta", tipo: "larga", titulo: "¿Qué propones?", obligatoria: true },
    { id: "impacto", tipo: "escala", titulo: "Impacto si lo hacemos", obligatoria: true, cfg: { min: 1, max: 5, estilo: "numeros", etqMin: "Poco", etqMax: "Muchísimo" },
      reglas: [1, 2, 3, 4, 5].map((n) => ({ id: `r_imp_${n}`, si: si("impacto", "es", n), efecto: "sumar", puntos: n * 2, motivo: `Impacto ${n}/5` })) },
    { id: "urgencia", tipo: "unica", titulo: "¿Es urgente?", obligatoria: true, opciones: [op("u_ya", "Sí, nos está costando dinero o clientas", "sumar", 5), op("u_pronto", "Pronto", "sumar", 2), op("u_no", "Puede esperar")] },
    { id: "esfuerzo", tipo: "unica", titulo: "¿Cuánto costaría hacerlo?", obligatoria: true, opciones: [op("es_poco", "Poco (horas)", "sumar", 3), op("es_medio", "Medio (días)", "sumar", 1), op("es_mucho", "Mucho (semanas)")] },
  ],
  finales: [{ id: "final", titulo: "¡Gracias por proponerlo!", texto: "Lo revisamos en la próxima reunión de equipo. Las propuestas se ordenan por puntos (impacto, urgencia y esfuerzo)." }],
});

// ─── Registro desde una landing (webinar, reto, lead magnet): lo justo para no perder registros
export const REGISTRO = normalizar({
  ocultos: OCULTOS, ajustes: { atras: false, diseno: "simple" },
  preguntas: contacto(),
  finales: [{ id: "final", titulo: "¡Ya estás dentro!", texto: "Te acabamos de enviar los detalles. Revisa tu email y tu WhatsApp." }],
});

// ─── Eventos: inscripción con lo necesario para organizarlo
const EVENTO = normalizar({
  ocultos: OCULTOS, ajustes: { atras: true, diseno: "simple" },
  preguntas: [
    { id: "bienvenida", tipo: "bienvenida", titulo: "Inscripción al evento", ayuda: "Reserva tu plaza. Te enviaremos los detalles por email y WhatsApp." },
    ...contacto(),
    { id: "modalidad", tipo: "unica", titulo: "¿Cómo vas a asistir?", obligatoria: true, opciones: [op("m_pres", "Presencial"), op("m_online", "Online")] },
    { id: "acompanantes", tipo: "numero", titulo: "¿Cuántas personas vienen contigo?", obligatoria: true, mostrarSi: si("modalidad", "es", "m_pres"), cfg: { min: 0, max: 5 } },
    { id: "alergias", tipo: "corta", titulo: "¿Alguna alergia o intolerancia?", obligatoria: false, mostrarSi: si("modalidad", "es", "m_pres") },
    { id: "clienta", tipo: "sino", titulo: "¿Ya eres clienta?", obligatoria: true },
    { id: "pregunta", tipo: "larga", titulo: "¿Qué te gustaría preguntar o aprender en el evento?", obligatoria: false },
  ],
  finales: [{ id: "final", titulo: "¡Plaza reservada!", texto: "Te llegará la confirmación con la dirección o el enlace unos días antes." }],
});

// ─── Lead magnet: test con resultado por perfil
const TEST = normalizar({
  ocultos: OCULTOS, ajustes: { atras: true, dims: ["emocional", "desordenada", "restrictiva"] },
  preguntas: [
    { id: "bienvenida", tipo: "bienvenida", titulo: "¿Qué tipo de comedora eres?", ayuda: "Responde 5 preguntas y descubre qué te frena para controlar tu glucosa (y qué hacer)." },
    { id: "p1", tipo: "unica", titulo: "Cuando tienes un mal día…", obligatoria: true, opciones: [op("a", "Acabo picando algo dulce", "sumar", 2, { dim: "emocional" }), op("b", "Ni me acuerdo de comer", "sumar", 2, { dim: "desordenada" }), op("c", "Me castigo comiendo menos", "sumar", 2, { dim: "restrictiva" })] },
    { id: "p2", tipo: "unica", titulo: "Tu horario de comidas es…", obligatoria: true, opciones: [op("a", "Más o menos fijo, pero como por ansiedad", "sumar", 2, { dim: "emocional" }), op("b", "Un caos, cada día distinto", "sumar", 2, { dim: "desordenada" }), op("c", "Muy estricto: me salto comidas", "sumar", 2, { dim: "restrictiva" })] },
    { id: "p3", tipo: "unica", titulo: "Con las dietas…", obligatoria: true, opciones: [op("a", "Las dejo cuando me agobio", "sumar", 2, { dim: "emocional" }), op("b", "No llego ni a empezarlas", "sumar", 2, { dim: "desordenada" }), op("c", "Las cumplo a rajatabla… hasta que reviento", "sumar", 2, { dim: "restrictiva" })] },
    { id: "p4", tipo: "unica", titulo: "El fin de semana…", obligatoria: true, opciones: [op("a", "Me doy caprichos para compensar la semana", "sumar", 2, { dim: "emocional" }), op("b", "Como fuera y sin pensar", "sumar", 2, { dim: "desordenada" }), op("c", "Lo paso mal en comidas sociales", "sumar", 2, { dim: "restrictiva" })] },
    { id: "p5", tipo: "unica", titulo: "Lo que más te cuesta es…", obligatoria: true, opciones: [op("a", "Controlar la ansiedad por comer", "sumar", 2, { dim: "emocional" }), op("b", "Organizarme y planificar", "sumar", 2, { dim: "desordenada" }), op("c", "Disfrutar de comer sin culpa", "sumar", 2, { dim: "restrictiva" })] },
    ...contacto(false),
  ],
  finales: [
    { id: "f_emo", titulo: "Eres comedora emocional", texto: "La comida es tu forma de gestionar el estrés. Te enviamos por email 3 estrategias para cortar el picoteo sin pasar hambre.", dim: "emocional" },
    { id: "f_des", titulo: "Eres comedora desordenada", texto: "Tu glucosa sube y baja porque no hay rutina. Te enviamos por email un plan de 7 días fácil de seguir.", dim: "desordenada" },
    { id: "f_res", titulo: "Eres comedora restrictiva", texto: "Te exiges tanto que acabas rebotando. Te enviamos por email cómo comer de todo sin disparar la glucosa.", dim: "restrictiva" },
    { id: "f_gen", titulo: "¡Gracias!", texto: "Te enviamos tu resultado por email." },
  ],
});

export type PlantillaCat = { k: string; t: string; sub: string; tipo: string; contenido: () => Contenido };
const c = (x: Contenido) => () => structuredClone(x);

export const PLANTILLAS_CATEGORIA: PlantillaCat[] = [
  { k: "registro", t: "Registro para una landing", sub: "Nombre, email y WhatsApp en una sola pantalla. Para ponerlo en una landing (webinar, reto, lead magnet) o en su ventana emergente; guarda de dónde viene cada registro.", tipo: "lead_magnet", contenido: c(REGISTRO) },
  { k: "entrevista", t: "Valoración de entrevista", sub: "La rellena quien entrevista: 5 aspectos de 1 a 5, señales de alarma y recomendación. Ordena candidaturas por nota.", tipo: "contratacion", contenido: c(ENTREVISTA) },
  { k: "cualificacion", t: "Cualificación de leads", sub: "Situación, objetivo, urgencia, inversión y decisión. Puntúa el encaje y manda a reservar llamada solo a quien encaja.", tipo: "cualificacion", contenido: c(CUALIFICACION) },
  { k: "satisfaccion", t: "Satisfacción (NPS)", sub: "Recomendación 0-10, qué gusta y qué mejorar. Separa promotoras, neutras y detractoras, y pide testimonio a las promotoras.", tipo: "satisfaccion", contenido: c(SATISFACCION) },
  { k: "seguimiento", t: "Revisión semanal de clientas", sub: "Peso, glucosa, adherencia, ejercicio, energía y fotos. Resta puntos cuando algo va mal: arriba de la lista, quien necesita atención.", tipo: "clientes", contenido: c(SEGUIMIENTO) },
  { k: "mejora", t: "Propuesta de mejora del equipo", sub: "Problema, propuesta, impacto, urgencia y esfuerzo. Las propuestas salen ordenadas por prioridad.", tipo: "interno", contenido: c(MEJORA) },
  { k: "evento", t: "Inscripción a evento", sub: "Datos, presencial u online, acompañantes y alergias. Para organizar asistentes.", tipo: "eventos", contenido: c(EVENTO) },
  { k: "test", t: "Test con resultado por perfil", sub: "Lead magnet o VSL con test tipo «¿Qué tipo de comedora eres?»: cada respuesta suma a un perfil y, según el que más suma, enseña su resultado y lleva a su landing (pon el enlace en cada pantalla final).", tipo: "lead_magnet", contenido: c(TEST) },
];
