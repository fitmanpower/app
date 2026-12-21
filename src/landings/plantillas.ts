// Plantillas de partida. Las de FitManPower copian la estructura de las páginas que había en GHL (vsl.fitmanpower.com):
// logo arriba, antetítulo, titular con la parte clave en amarillo, vídeo o imagen, botón amarillo grande y pie legal.
import { AJUSTES_BASE, nid, nuevaColumna, type Bloque, type Landing, type Seccion } from "./modelo";

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
// Imágenes de las páginas de GHL (siguen servidas por su CDN; se pueden cambiar por otras subidas a la app).
const GHL = "https://assets.cdn.filesafe.space/g7EUAiN6AU4jZubwxn6P/media/";
const RESULTADOS = ["68ff29f63f16b5034f28575e.png", "68ff29f7a6ad63a076deca41.png", "69017fcc209a0f6bab7b2525.jpeg", "69018276c45248554163df00.jpeg", "68ff29f704f127601ea49cc9.png", "68ff29f772a68f00cf9a80ef.png", "68ff29f69d3acffa52232eb1.png", "68ff29f7a6ad637001deca39.png", "68ff29f6a6ad6312d0deca2f.png"].map((x) => GHL + x);

const sec = (nombre: string, bloques: Bloque[], extra: Partial<Seccion> = {}): Seccion => ({ id: nid(), nombre, ancho: "normal", relleno: 40, columnas: [nuevaColumna(bloques)], ...extra });
const txt = (variante: "titular" | "subtitulo" | "parrafo" | "pretitular", texto: string, estilo: Bloque["estilo"] = {}): Bloque => ({ id: nid(), tipo: "texto", variante, texto, estilo: { alinear: variante === "parrafo" ? "izquierda" : "centro", ...estilo } });
const boton = (texto: string, accion: Extract<Bloque, { tipo: "boton" }>["accion"], destino = "", subtexto?: string): Bloque => ({ id: nid(), tipo: "boton", texto, subtexto, accion, destino, completo: true, estilo: { alinear: "centro", arriba: 20 } });

const cabecera = () => sec("Logo", [{ id: nid(), tipo: "imagen", url: LOGO, alt: "FitManPower", estilo: { alinear: "centro", ancho: 22 } }], { relleno: 14, borde: true });
const pie = () => sec("Pie", [
  { id: nid(), tipo: "imagen", url: LOGO, alt: "FitManPower", estilo: { alinear: "centro", ancho: 18 } },
  txt("parrafo", "Copyright 2026, FITMANPOWER. Todos los derechos reservados.\nEste sitio no forma parte de Facebook™ ni de Meta Platforms, Inc. y no está respaldado por Facebook™ de ninguna manera. FACEBOOK™ es una marca registrada de Meta Platforms, Inc.", { alinear: "centro", tamano: 12, color: "#777777" }),
], { relleno: 28, fondo: "#f6f6f6" });

const base = (titulo: string, descripcion: string, secciones: Seccion[]): Landing => ({ version: 1, ajustes: { ...AJUSTES_BASE, titulo, descripcion }, secciones });

export type Plantilla = { k: string; t: string; d: string; ico: string; crear: () => Landing };
export const PLANTILLAS: Plantilla[] = [
  { k: "blanco", t: "En blanco", d: "Empieza desde cero con los colores de FitManPower.", ico: "⬜", crear: () => base("", "", []) },
  {
    k: "vsl", t: "VSL (vídeo de venta)", ico: "▶️", d: "Como vsl.fitmanpower.com: titular, vídeo y botón para reservar la llamada.",
    crear: () => base("Pierde peso después de los 40", "Mira el vídeo y descubre cómo funciona el método.", [
      cabecera(),
      sec("Titular y vídeo", [
        txt("pretitular", "Para mujeres de más de 40 años"),
        txt("titular", "El método difícil de creer que ha hecho que más de 500 mujeres pierdan ==más de 10 kg== sin dejar de comer ningún alimento (ni siquiera dulces)", { tamano: 34, peso: 600 }),
        txt("subtitulo", "Haz clic en el vídeo de abajo para ver cómo funciona"),
        { id: nid(), tipo: "video", url: "", estilo: { arriba: 16 } },
        boton("Quiero reservar mi llamada gratuita", "emergente", "", "Plazas limitadas esta semana"),
      ], { ancho: "estrecho", relleno: 24 }),
      sec("Resultados", [txt("titular", "Resultados de nuestras clientas", { tamano: 28 }), { id: nid(), tipo: "galeria", urls: RESULTADOS, columnas: 3, estilo: { arriba: 12 } }]),
      sec("Llamada a la acción", [txt("subtitulo", "¿Quieres ser la siguiente?"), boton("Reservar mi llamada", "emergente")], { ancho: "estrecho" }),
      pie(),
    ]),
  },
  {
    k: "registro", t: "Registro a taller o webinar", ico: "🎥", d: "Como registro-vsl-a1: titular, imagen del taller, botón que abre el formulario y resultados.",
    crear: () => base("Taller gratuito · FitManPower", "Regístrate gratis al taller.", [
      cabecera(),
      sec("Titular", [
        txt("pretitular", "Para mujeres de más de 40 años"),
        txt("titular", "El método difícil de creer que ha hecho que más de 500 mujeres pierdan ==más de 10 kg== sin dejar de comer ningún alimento (ni siquiera dulces)", { tamano: 34, peso: 600 }),
        txt("subtitulo", "Revisa el taller si quieres perder peso comiendo y disfrutando más"),
        { id: nid(), tipo: "imagen", url: GHL + "69294e1fbc52feac05f1e6b8.png", alt: "Taller gratuito", estilo: { alinear: "centro", arriba: 12 } },
        boton("Mira el taller gratuito", "emergente"),
      ], { ancho: "estrecho", relleno: 24 }),
      sec("Resultados", [{ id: nid(), tipo: "galeria", urls: RESULTADOS, columnas: 3, estilo: {} }]),
      pie(),
    ]),
  },
  {
    k: "lead", t: "Lead magnet (guía o test)", ico: "🎁", d: "Titular, qué se lleva, y el formulario en la misma página.",
    crear: () => base("Descarga la guía gratuita", "", [
      cabecera(),
      { id: nid(), nombre: "Portada", ancho: "normal", relleno: 48, columnas: [
        nuevaColumna([
          txt("pretitular", "Guía gratuita", { alinear: "izquierda", color: "#b38600" }),
          txt("titular", "Los 5 errores que te impiden ==perder peso después de los 40==", { alinear: "izquierda", tamano: 32 }),
          { id: nid(), tipo: "lista", icono: "check", items: ["Por qué las dietas estrictas te hacen engordar más", "Qué comer para tener menos ansiedad por la noche", "Cómo entrenar en casa 3 días a la semana"], estilo: { arriba: 10 } },
        ]),
        nuevaColumna([{ id: nid(), tipo: "formulario", slug: "", estilo: {} }]),
      ] },
      sec("Testimonios", [txt("titular", "Lo que dicen nuestras clientas", { tamano: 26 }), { id: nid(), tipo: "testimonios", items: [
        { nombre: "Clienta 1", detalle: "-11 kg", texto: "Escribe aquí su testimonio." },
        { nombre: "Clienta 2", detalle: "-8 kg", texto: "Escribe aquí su testimonio." },
        { nombre: "Clienta 3", detalle: "-14 kg", texto: "Escribe aquí su testimonio." },
      ], estilo: { arriba: 12 } }], { fondo: "#fafafa" }),
      pie(),
    ]),
  },
  {
    k: "gracias", t: "Gracias / confirmación", ico: "✅", d: "Después de registrarse: vídeo, grupo de WhatsApp y cuenta atrás.",
    crear: () => base("¡Ya estás dentro!", "", [
      cabecera(),
      sec("Confirmación", [
        { id: nid(), tipo: "progreso", valor: 80, texto: "Casi lo tienes: falta un paso", estilo: {} },
        txt("titular", "¡Ya estás dentro! ==Último paso:==", { tamano: 32 }),
        txt("subtitulo", "Únete al grupo de WhatsApp para recibir el enlace del directo"),
        boton("Unirme al grupo de WhatsApp", "url", "", "Ahí enviaremos el enlace y los recordatorios"),
        { id: nid(), tipo: "cuenta", modo: "fecha", fecha: "", textoFin: "¡Empezamos!", estilo: { alinear: "centro", arriba: 24 } },
        { id: nid(), tipo: "video", url: "", estilo: { arriba: 20 } },
      ], { ancho: "estrecho" }),
      pie(),
    ]),
  },
  {
    k: "venta", t: "Página de venta larga", ico: "💳", d: "Problema, solución, qué incluye, testimonios, preguntas y botón de compra.",
    crear: () => base("Programa FitManPower", "", [
      cabecera(),
      sec("Portada", [txt("titular", "Pierde peso sin dietas estrictas: ==programa de 12 semanas==", { tamano: 36 }), txt("subtitulo", "Acompañamiento diario, menús que te gustan y entrenos en casa"), { id: nid(), tipo: "video", url: "", estilo: { arriba: 14 } }, boton("Quiero entrar", "seccion", "")], { ancho: "estrecho" }),
      sec("Problema", [txt("titular", "¿Te suena esto?", { tamano: 28 }), { id: nid(), tipo: "lista", icono: "cruz", items: ["Has probado mil dietas y vuelves a recuperar el peso", "Tienes ansiedad por la comida por la noche", "No tienes tiempo para ir al gimnasio"], estilo: { arriba: 10 } }], { fondo: "#fafafa", ancho: "estrecho" }),
      sec("Qué incluye", [txt("titular", "Qué incluye el programa", { tamano: 28 }), { id: nid(), tipo: "lista", icono: "check", items: ["Plan de nutrición personalizado", "Entrenos en casa de 30 minutos", "Seguimiento semanal con tu coach", "Comunidad privada"], estilo: { arriba: 10 } }], { ancho: "estrecho" }),
      sec("Testimonios", [{ id: nid(), tipo: "testimonios", items: [{ nombre: "Clienta", detalle: "-10 kg", texto: "Escribe aquí su testimonio." }, { nombre: "Clienta", detalle: "-7 kg", texto: "Escribe aquí su testimonio." }], estilo: {} }], { fondo: "#fafafa" }),
      sec("Preguntas", [txt("titular", "Preguntas frecuentes", { tamano: 28 }), { id: nid(), tipo: "faq", items: [{ p: "¿Tengo que dejar de comer lo que me gusta?", r: "No. Escribe aquí la respuesta." }, { p: "¿Cuánto tiempo necesito al día?", r: "Escribe aquí la respuesta." }], estilo: { arriba: 10 } }], { ancho: "estrecho" }),
      sec("Comprar", [txt("titular", "Empieza hoy", { tamano: 30 }), boton("Quiero empezar", "url", "")], { ancho: "estrecho" }),
      pie(),
    ]),
  },
];
