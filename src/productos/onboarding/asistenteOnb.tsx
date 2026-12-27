"use client";
// Lo que el asistente de IA puede hacer en Onboarding: crear uno entero, cambiar el abierto y escribir explicaciones gráficas con sus dibujos. Nunca activa ni manda nada: la persona revisa y guarda.
import { useState } from "react";
import { useAsistente, type HerramientaPantalla, type PantallaAsistente } from "@/asistente/Contexto";
import { guardarGuia, guardarPlantilla, ilustrar, leerGuias, leerListas, type Guia, type Listas, type Plantilla } from "./datos";
import { contenidoDeIA, pantallasDeIA, porDibujar, ponerDibujo, type Catalogo } from "./desdeIA";
import { DIBUJOS } from "./Dibujo";
import { contenidoNuevo, revisar, type Contenido, type Pantalla } from "./onboarding";

export const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
const MAX_DIBUJOS = 8, A_LA_VEZ = 3;
const FORMATO_GUIA = `EXPLICACIÓN = pantallas que el cliente pasa en el móvil. Pantalla: {"titulo","bloques":[…]}. De 3 a 6 pantallas, una idea por pantalla, frases cortas y en tú. Los bloques van en el orden en que se ven:
{"tipo":"comparar","items":[{"vale":"bien"|"mal"|"","t":"pie corto",IMAGEN}]} lo que se hace bien y mal, con una imagen cada uno (2 a 6)
{"tipo":"imagen",IMAGEN,"movil":true si es una captura de pantalla,"marcas":[{"x":0-100,"y":0-100,"t"}]}
{"tipo":"lista","estilo":"numeros"|"bien"|"mal","items":["…"]} · {"tipo":"texto","t"} · {"tipo":"video","url"} (YouTube, Loom, Vimeo, Drive o /v/ de la app; solo si te dan el enlace) · {"tipo":"aviso","emoji","t","color":"amarillo"|"verde"|"rojo"|"azul"}
IMAGEN = "dibujo":"clave de dibujos_de_la_app" si hay uno que sirva (gratis) o "pide":"qué tiene que dibujar" y la IA lo dibuja al aplicar (como mucho ${MAX_DIBUJOS} por vez; cada uno cuesta unos céntimos). En «pide» describe la escena, sin texto escrito dentro. Las capturas de una app las sube la persona: deja la imagen sin nada.
Mantén los ids de lo que ya existe. Variables en cualquier texto: {{nombre}} {{nombre_completo}} {{programa}} {{coach}}. No inventes consejos médicos.`;
const FORMATO = `PASOS del cliente (en orden): {"id","tipo","titulo","texto"?,"opcional"?,"oculto"?: aún no lo ve}. Pon ids cortos a los nuevos. Tipos y sus campos:
contrato, evaluacion (la inicial; con ella se crea el menú), formulario {"formulario": id}, archivos {"piezas":[{"id","t","pose"?:"frente"|"perfil"|"espalda" (va a su progreso),"video"?: true si lo que sube es un vídeo suyo,"opcional"?}],"guia"?}, ejercicios {"piezas":[{"id","t": nombre,"texto": en qué fijarse}],"guia"?} (en archivos y ejercicios, «guia» es la explicación que ve antes, dentro del mismo paso: úsala en vez de un paso guia aparte) (ve el vídeo de cada uno y se graba; el vídeo lo pone la persona), intermedio {"boton","imagen":{"dibujo" o "pide"}} (pantalla que explica lo que viene ahora), video {"url"}, guia {"guia": id de explicación o ref de «explicaciones»}, texto (leer o hacer una tarea), cita {"agenda": id}, grupo (entrar en su grupo), app, enlace {"url","boton"}, confirmar {"boton"}.
FLUJO, como una automatización: [{"id","cuando":{"t":"empieza"|"grupo" (cuando el cliente entra en el grupo)|"paso","paso": id|"acaba"|"parado","dias","veces"},"haz":[ACCION en orden]}]. Acciones, con "id","tipo":
mensaje (WhatsApp) {"a":"grupo"|"cliente"|"coach"|"closer"|"equipo","equipo"?,"desde":""(el de su grupo)|"empresa"|"coach"|"closer","texto","media"?:{"tipo":"video"|"imagen"|"audio"|"documento"} (el archivo lo sube la persona),"respuestas"?: solo al equipo,"ia"?: {"di": qué más tiene que conseguir (puede ir vacío),"parar": true} (solo al cliente o al grupo: antes de mandarlo, la IA lee su conversación y adapta «texto»; null para quitarlo)}
email {"a","asunto","texto","respuestas"?} · esperar {"n","u":"minutos"|"horas"|"dias"} · menu {"publicar"} · programa {"programa","empieza":"inicio"|"lunes"|"manana"} · seguimiento {"cada":4|5|6} · etiqueta {"valor"}
grupo (crear su grupo, uno como mucho) {"nombre","desde":"empresa"|"closer"|"coach","miembros":["cliente","coach","closer","empresa"],"fijos":[{"id","t":"Head coach","equipo": id}],"admins":[roles o ids de fijos],"aprovechar": usar el de la prellamada,"foto":{"modo":"no"|"una"|"coach","una":{"emoji" o "logo":true,"fondo":"#rrggbb"}},"invitacion"}
Los mensajes al grupo van en la regla «grupo», para que salgan cuando el cliente ya ha entrado. Variables: {{nombre}} {{nombre_completo}} {{programa}} {{coach}} {{enlace}} (sus pasos); en la invitación, {{enlace_grupo}}.
No inventes enlaces, vídeos ni personas: lo que no sepas se queda por elegir y la app se lo señala.`;
const arr = { type: "array", items: { type: "object" } }, objeto = { type: "object" }, resumen = { type: "string", description: "Qué se hace, en una o dos frases para la persona" };
const PARTES = { nombre: { type: "string" }, bienvenida: { ...objeto, description: "{titulo, texto} de arriba de la página" }, fin: { ...objeto, description: "{titulo, texto} al acabar" }, orden: { type: "boolean", description: "Hay que hacerlos en orden" }, pasos: arr, flujo: arr,
  explicaciones: { ...arr, description: "Explicaciones gráficas nuevas: [{ref, nombre, pantallas}]. En el paso, «guia» lleva esa ref" } };

/** La IA rellena lo que falta por dibujar, de tres en tres. Devuelve cuántas no han salido. */
async function dibujar(eid: string, faltan: { id: string; pide: string }[], pon: (id: string, url: string) => void): Promise<string> {
  const cola = faltan.slice(0, MAX_DIBUJOS); let mal = 0, error = "";
  await Promise.all(Array.from({ length: A_LA_VEZ }, async () => { for (let x = cola.shift(); x; x = cola.shift()) try { pon(x.id, await ilustrar(eid, x.pide)); } catch (e) { mal++; error = (e as Error).message; } }));
  const quedan = mal + Math.max(0, faltan.length - MAX_DIBUJOS);
  return quedan ? `Quedan ${quedan} imágenes sin dibujar${error ? ` (${error})` : ""}. Se pueden hacer con «Dibujar con IA» en cada una.` : "";
}
const cuantos = (n: number) => (n ? ` · ${Math.min(n, MAX_DIBUJOS)} ${n === 1 ? "dibujo" : "dibujos"} con IA (unos céntimos cada uno)` : "");
const contarDibujos = (x: unknown): number => (x && typeof x === "object" ? (typeof (x as { pide?: unknown }).pide === "string" ? 1 : 0) + Object.values(x).reduce((s: number, y) => s + contarDibujos(y), 0) : 0);
const claves = DIBUJOS.map((d) => d.k), dibujos = () => DIBUJOS.map((d) => `${d.k}: ${d.t}`);
const catalogo = (li: Listas, gs: { id: string; nombre: string }[], numeros: string[]): Catalogo => ({ formularios: li.formularios, agendas: li.agendas, programas: li.programas, menus: li.menus, equipo: li.equipo, guias: gs, dibujos: claves, numeros });
const corta = (xs: { id: string; nombre: string }[]) => xs.map((x) => ({ id: x.id, nombre: x.nombre }));

/** Guarda las explicaciones nuevas, ya dibujadas, y las deja a mano por su «ref» para los pasos. */
async function crearGuias(eid: string, x: unknown): Promise<{ guias: { id: string; nombre: string }[]; ref: Record<string, string>; avisos: string[] }> {
  const r = { guias: [] as { id: string; nombre: string }[], ref: {} as Record<string, string>, avisos: [] as string[] }; let libres = MAX_DIBUJOS;
  // Antes de dibujar o guardar nada, que todas estén bien.
  const listas = (Array.isArray(x) ? x : []).slice(0, 6).map((g: Record<string, unknown>) => ({ ref: String(g.ref ?? g.nombre ?? ""), nombre: String(g.nombre ?? "Explicación").slice(0, 120), pantallas: pantallasDeIA(g.pantallas, [], claves) }));
  for (const g of listas) {
    const faltan = porDibujar(g.pantallas); let ps = g.pantallas;
    const a = await dibujar(eid, faltan.slice(0, libres), (id, url) => { ps = ponerDibujo(ps, id, url); }); if (a) r.avisos.push(`${g.nombre}: ${a}`); else if (faltan.length > libres) r.avisos.push(`${g.nombre}: quedan imágenes por dibujar.`);
    libres = Math.max(0, libres - faltan.length);
    const id = await guardarGuia({ empresa_id: eid, nombre: g.nombre, pantallas: ps }); r.guias.push({ id, nombre: g.nombre }); if (g.ref) r.ref[g.ref] = id;
  }
  return r;
}
const conRef = (pasos: unknown, ref: Record<string, string>) => (Array.isArray(pasos) ? pasos.map((p: Record<string, unknown>) => (typeof p?.guia === "string" && ref[p.guia] ? { ...p, guia: ref[p.guia] } : p)) : pasos);
/** Las imágenes de las pantallas intermedias. */
async function dibujarPasos(eid: string, c: Contenido): Promise<{ c: Contenido; aviso: string }> {
  let pasos = c.pasos; const aviso = await dibujar(eid, pasos.filter((p) => p.imagen?.pide && !p.imagen.url && !p.imagen.dibujo).map((p) => ({ id: p.id, pide: p.imagen!.pide! })), (id, url) => { pasos = pasos.map((p) => (p.id === id ? { ...p, imagen: { ...p.imagen, url } } : p)); });
  return { c: { ...c, pasos }, aviso };
}
const falta = (c: Contenido, li: Listas, gs: { id: string }[]) => revisar(c, { formularios: li.formularios.map((f) => f.id), guias: gs.map((g) => g.id), agendas: li.agendas.map((a) => a.id) });

export function pantallaListaOnb({ eid, ps, abrir }: { eid: string; ps: Plantilla[]; abrir: (id: string) => void }): PantallaAsistente {
  return { titulo: "Onboarding de clientes", datos: () => ({ onboardings: ps.map((p) => ({ id: p.id, nombre: p.nombre, activo: p.activa, pasos: p.contenido.pasos.map((x) => x.titulo), editor: `/productos/onboarding/${p.id}` })), nota: "Para cambiar uno, abre su editor con ir_a. Antes de crear uno, mira con ver_opciones_onboarding qué formularios, calendarios y explicaciones hay.", formato: FORMATO, explicaciones_formato: FORMATO_GUIA, dibujos_de_la_app: dibujos() }), herramientas: [
    { nombre: "ver_opciones_onboarding", descripcion: "Lo que hay para usar en un onboarding: formularios publicados, calendarios, explicaciones gráficas, programas, plantillas de menú y equipo, con sus ids.", parametros: { type: "object", properties: {} },
      ejecutar: async () => { const [li, gs] = await Promise.all([leerListas(eid), leerGuias(eid)]); return { formularios: corta(li.formularios), calendarios: corta(li.agendas), explicaciones: corta(gs), programas: corta(li.programas), menus: corta(li.menus), equipo: corta(li.equipo) }; } },
    { nombre: "crear_onboarding", descripcion: "Crea un onboarding entero, desactivado, y abre su editor: página de bienvenida, pasos del cliente, automatización (grupo, mensajes, esperas, emails…) y las explicaciones gráficas nuevas que necesite. Usa el «formato» de los datos de la pantalla.", parametros: { type: "object", properties: { resumen, ...PARTES }, required: ["resumen", "nombre", "pasos", "flujo"] }, cambia: true,
      resumen: (a) => (String(a.resumen ?? "") || `Crear el onboarding «${String(a.nombre ?? "")}»`) + cuantos(contarDibujos(a)),
      ejecutar: async (a) => {
        const [li, gs] = await Promise.all([leerListas(eid), leerGuias(eid)]), nuevo = contenidoNuevo("app"), vacio: Contenido = { ...nuevo, pasos: [], flujo: [], fin: { ...nuevo.fin, texto: "Ya lo tenemos todo. Tu coach lo está preparando y te escribe pronto." } };
        contenidoDeIA(a, vacio, catalogo(li, gs, []), LOGO); // si algo está mal, que falle antes de crear nada
        const g = await crearGuias(eid, a.explicaciones), todas = [...gs, ...g.guias], x = await dibujarPasos(eid, contenidoDeIA({ ...a, pasos: conRef(a.pasos, g.ref) }, vacio, catalogo(li, todas, []), LOGO));
        const id = await guardarPlantilla({ empresa_id: eid, nombre: String(a.nombre ?? "").trim().slice(0, 120) || "Onboarding", contenido: x.c }); abrir(id);
        return { creado: id, explicaciones: g.guias, falta_por_poner: falta(x.c, li, todas), avisos: [...g.avisos, x.aviso].filter(Boolean), nota: "Creado sin activar y abierto su editor. Di en una frase qué falta por poner. Lo activa la persona." };
      } }] };
}
type CtxEditor = { eid: string; p: () => Plantilla; poner: (f: (p: Plantilla | null | undefined) => Plantilla | null | undefined) => void; gs: Guia[]; li: Listas; numeros: { id: string }[]; aviso: (t: string, deshacer?: () => void) => void; recargarGuias: () => Promise<Guia[]> };
export function pantallaOnboarding({ eid, p, poner, gs, li, numeros, aviso, recargarGuias }: CtxEditor): PantallaAsistente {
  const wa = numeros.map((n) => n.id);
  return { titulo: `Onboarding «${p().nombre}»`, datos: () => {
    const { nombre, contenido: c } = p(), usados = new Set(c.pasos.map((x) => x.formulario));
    return { nombre, contenido: { bienvenida: c.bienvenida, orden: c.orden, pasos: c.pasos, flujo: c.flujo, fin: c.fin }, falta_por_poner: falta(c, li, gs), formularios: li.formularios.map((f) => ({ id: f.id, nombre: f.nombre, ...(usados.has(f.id) ? { preguntas: f.preguntas } : {}) })), calendarios: corta(li.agendas), explicaciones: corta(gs), programas: corta(li.programas), menus: corta(li.menus), equipo: corta(li.equipo), formato: FORMATO, explicaciones_formato: FORMATO_GUIA, dibujos_de_la_app: dibujos() };
  }, herramientas: [{ nombre: "cambiar_onboarding", descripcion: "Cambia el onboarding abierto (la persona guarda después). Manda solo las partes que cambian; pasos y flujo, si cambian, ENTEROS y con los ids que ya tienen (lo que no mandes se quita). Con «explicaciones» crea además explicaciones gráficas nuevas y las usa en los pasos.", parametros: { type: "object", properties: { resumen, ...PARTES }, required: ["resumen"] }, cambia: true, reversible: true,
    resumen: (a) => (String(a.resumen ?? "") || "Cambiar el onboarding") + cuantos(contarDibujos({ e: a.explicaciones })),
    ejecutar: async (a) => {
      contenidoDeIA(a, p().contenido, catalogo(li, gs, wa), LOGO);
      const g = await crearGuias(eid, a.explicaciones), todas = g.guias.length ? await recargarGuias() : gs, antes = p(), b = { ...a, pasos: conRef(a.pasos, g.ref) };
      const c = contenidoDeIA(b, antes.contenido, catalogo(li, todas, wa), LOGO), nombre = String(a.nombre ?? "").trim().slice(0, 120) || antes.nombre;
      poner((x) => (x ? { ...x, nombre, contenido: c } : x)); aviso("Cambiado con la IA. Revísalo y guarda.", () => poner((x) => (x ? { ...x, nombre: antes.nombre, contenido: antes.contenido } : x)));
      const d = await dibujarPasos(eid, c), nuevas = new Map(d.c.pasos.map((x) => [x.id, x.imagen])); if (d.c.pasos !== c.pasos) poner((x) => (x ? { ...x, contenido: { ...x.contenido, pasos: x.contenido.pasos.map((y) => (y.imagen?.pide && !y.imagen.url && nuevas.get(y.id)?.url ? { ...y, imagen: nuevas.get(y.id) } : y)) } } : x));
      return { hecho: true, explicaciones: g.guias, falta_por_poner: falta(c, li, todas), avisos: [...g.avisos, d.aviso].filter(Boolean), nota: "Cambiado en pantalla, sin guardar: la persona lo revisa y pulsa Guardar." };
    } }] };
}
const GUIA_PARAM = { nombre: { type: "string" }, pantallas: arr };
export function pantallaListaGuias({ eid, gs, abrir }: { eid: string; gs: Guia[]; abrir: (id: string) => void }): PantallaAsistente {
  return { titulo: "Explicaciones gráficas", datos: () => ({ explicaciones: gs.map((g) => ({ id: g.id, nombre: g.nombre, pantallas: g.pantallas.map((p) => p.titulo), editor: `/productos/onboarding/guias/${g.id}` })), nota: "Para cambiar una, abre su editor con ir_a.", formato: FORMATO_GUIA, dibujos_de_la_app: dibujos() }), herramientas: [
    { nombre: "crear_explicacion", descripcion: "Crea una explicación gráfica para el cliente, con sus pantallas y sus dibujos, y abre su editor. Usa el «formato» de los datos de la pantalla.", parametros: { type: "object", properties: { resumen, ...GUIA_PARAM }, required: ["resumen", "nombre", "pantallas"] }, cambia: true, resumen: (a) => (String(a.resumen ?? "") || `Crear «${String(a.nombre ?? "")}»`) + cuantos(contarDibujos(a.pantallas)),
      ejecutar: async (a) => { const g = await crearGuias(eid, [a]); abrir(g.guias[0].id); return { creada: g.guias[0], avisos: g.avisos, nota: "Creada y abierto su editor. Para cambiarla usa cambiar_explicacion." }; } }] };
}
export function pantallaGuia({ eid, g, poner, aviso }: { eid: string; g: () => Guia; poner: (f: (g: Guia | null | undefined) => Guia | null | undefined) => void; aviso: CtxEditor["aviso"] }): PantallaAsistente {
  const con = (f: (ps: Pantalla[]) => Pantalla[]) => poner((x) => (x ? { ...x, pantallas: f(x.pantallas) } : x));
  const h: HerramientaPantalla = { nombre: "cambiar_explicacion", descripcion: "Cambia la explicación gráfica abierta (la persona guarda después). «pantallas» va ENTERA y con los ids que ya tienen: lo que no mandes se quita. Sirve también para escribirla entera desde cero.", parametros: { type: "object", properties: { resumen, ...GUIA_PARAM }, required: ["resumen"] }, cambia: true, reversible: true,
    resumen: (a) => { let n = 0; try { n = a.pantallas ? porDibujar(pantallasDeIA(a.pantallas, g().pantallas, claves)).length : 0; } catch { /* se dirá al aplicar */ } return (String(a.resumen ?? "") || "Cambiar la explicación") + cuantos(n); },
    ejecutar: async (a) => {
      const antes = g(), ps = a.pantallas === undefined ? antes.pantallas : pantallasDeIA(a.pantallas, antes.pantallas, claves);
      poner((x) => (x ? { ...x, nombre: String(a.nombre ?? "").trim().slice(0, 120) || x.nombre, pantallas: ps } : x)); aviso("Cambiada con la IA. Revísala y guarda.", () => poner((x) => (x ? { ...x, nombre: antes.nombre, pantallas: antes.pantallas } : x)));
      const av = a.pantallas === undefined ? "" : await dibujar(eid, porDibujar(ps), (id, url) => con((y) => ponerDibujo(y, id, url)));
      return { hecho: true, avisos: av ? [av] : [], nota: "Cambiada en pantalla, sin guardar: la persona la revisa y pulsa Guardar." };
    } };
  return { titulo: `Explicación gráfica «${g().nombre}»`, datos: () => ({ nombre: g().nombre, pantallas: g().pantallas, formato: FORMATO_GUIA, dibujos_de_la_app: dibujos() }), herramientas: [h] };
}

/** «Cuéntaselo a la IA»: abre el asistente con lo que pide. */
export function PideIA({ t, ej, pide }: { t: string; ej: string; pide: (x: string) => string }) {
  const { abrir } = useAsistente(), [v, setV] = useState("");
  return <form className="ob-pide" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { abrir(pide(v.trim())); setV(""); } }}><label>{t}<textarea rows={3} value={v} placeholder={"Por ejemplo: " + ej} onChange={(e) => setV(e.target.value)} /></label><button className="btn primary" disabled={!v.trim()}>✨ Crear con la IA</button></form>;
}
