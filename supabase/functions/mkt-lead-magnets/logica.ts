// Lead magnets a partir de un artefacto de Claude: funciones puras, sin importar nada. La función mkt-lead-magnets lleva una copia (npm run copiar-lead-magnets).

export const MAX_HTML = 3_000_000;
export const WEB = "https://team.fitmanpower.com";

/** Enlace de un artefacto de Claude, sin lo que venga detrás. null = no lo es. */
export function enlaceArtefacto(t: string): string | null {
  const m = t.trim().match(/^https:\/\/claude\.ai\/((?:code\/|public\/)?artifacts?\/[A-Za-z0-9-]{10,80})(?:[/?#].*)?$/);
  return m ? `https://claude.ai/${m[1]}` : null;
}
export const slugDe = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
/** Código de React (JSX), que no se puede enseñar tal cual. */
export const esReact = (t: string) => !/<(!doctype|html|body)\b/i.test(t) && (/^\s*import\s[^\n]*from\s+["']/m.test(t) || /\bexport\s+default\b/.test(t));
export function tituloDe(html: string): string {
  const t = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "";
  return t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim().slice(0, 200);
}
/** Por qué no se puede usar como página. Vacío = vale. */
export function malHtml(t: string): string {
  if (t.length > MAX_HTML) return "Pesa demasiado (3 MB como mucho): suele ser por fotos muy grandes.";
  if (esReact(t)) return "Es código de React. Pide a Claude que lo haga como página HTML.";
  if (!/<(html|body|div|main|section|h1|form|button)\b/i.test(t)) return "Esto no parece una página: falta el código entero del artefacto.";
  return "";
}
/** Lo que conviene saber antes de publicar. */
export function avisos(html: string): string[] {
  if (!html) return [];
  const out: string[] = [];
  if (!/type=["']?(email|tel)|LM\.lead/i.test(html)) out.push("No pide email ni teléfono, así que no guardará leads. Pide a Claude que añada esos campos.");
  if (/(?:src|href)=["'](?:\.?\/)?(?:_blob|assets?|img|images)\//i.test(html)) out.push("Alguna imagen o archivo no se ha traído con la página. Mírala antes de publicar.");
  if (/claude\.use\(\s*["'](db|mcp|sample|room|user|assets)["']/.test(html)) out.push("Usa alguna función que solo existe dentro de Claude: esa parte no hará nada aquí.");
  return out;
}

export type Formato = "pagina" | "pdf" | "presentacion";
export type CasoEncargo = { nombre: string; resultado: string; historia: string; frase: string; temas: string; fotos: string[]; enlace: string };
const QUE: Record<Formato, string> = {
  pagina: "Una página interactiva: preguntas y explicaciones cortas que se van alternando y un resultado que cambia de verdad con lo que ha contestado. Una cosa por pantalla y la sensación de avanzar.",
  pdf: "Una página corta que presenta el PDF, pide los datos y, al darlos, lo descarga con un botón. El PDF va dentro del propio HTML y se genera ahí mismo, con lo que haya contestado si hay preguntas. Tiene que ser un PDF de verdad, con diseño cuidado, texto que se pueda seleccionar y enlaces que funcionen. Ábrelo y míralo página a página antes de subirlo.",
  presentacion: "Una presentación en horizontal (16:9) que se pasa con las flechas del teclado, con clic y deslizando con el dedo. Poco texto por diapositiva y grande: Carlos la va a grabar hablando encima. En el móvil también se tiene que leer. Pide los datos en una diapositiva antes de la parte más útil; si LM.prueba es true, esa diapositiva se puede pasar sin rellenar.",
};
/** Lo que se le pide a Claude para hacer una página desde la app o cambiar una que ya está. */
export function encargoClaude(d: { formato: Formato; encargo: string; cambio?: string; casos: CasoEncargo[]; fotos: string[]; subida: string }): string {
  const casos = d.casos.map((c) => `- ${c.nombre}. ${[c.resultado, c.historia, c.frase && `Lo dice así: «${c.frase}»`, c.temas && `Temas: ${c.temas}`, c.fotos.length && `Fotos: ${c.fotos.join(" ")}`, c.enlace && `Dónde lo cuenta: ${c.enlace}`].filter(Boolean).join(" | ").replace(/\s+/g, " ")}`);
  return [
    d.cambio ? `Cambia este lead magnet de la app de Carlos (FitManPower). Baja la página de ahora con GET a la dirección de Subida, haz el cambio, deja lo demás igual y súbela.\n\nCambio que pide:\n${d.cambio}\n\nEl encargo original, por si ayuda:\n${d.encargo || "(no hay: se trajo ya hecha)"}`
      : `Haz un lead magnet para la app de Carlos (FitManPower, ayuda a perder peso) y súbelo.\n\nLo que pide Carlos:\n${d.encargo}`,
    `Qué es: ${QUE[d.formato]}`,
    `Tiene que cumplir dos cosas a la vez: darle a la persona algo útil para ella y recoger sus datos.
- Las preguntas buscan saber qué come hoy, qué le cuesta y qué quiere, y lo que recibe usa esas respuestas.
- Pide nombre, email y teléfono (WhatsApp) con <input type="email">, <input type="tel"> y etiquetas claras, justo antes de dar lo más valioso. El email es obligatorio. Añade una casilla sin marcar, data-lm="acepta", para que diga si quiere que le contactemos por el servicio personalizado, y una línea que diga para qué se usan sus datos.
- Al enviarlos llama a LM.lead({nombre, email, telefono, acepta}). Cada respuesta, con LM.responder("pregunta corta", "respuesta"). Si LM.guardado tiene datos es que vuelve desde su email: enséñale directamente su resultado con esas respuestas, sin pedir nada otra vez.
- Al final, una llamada directa a hablar del servicio personalizado: un enlace normal <a href="https://wa.me/34679424382?text=…"> con el mensaje ya escrito y personalizado.`,
    `Cómo habla Carlos: español de España, cercano y directo, de tú. Habla de kilos. Nunca uses «grasa», «barriga», «atracón», «composición corporal» ni «glucosa», aunque salgan en el encargo. «Dieta» nunca como algo bueno. «Juntos», nunca «juntas». No te inventes datos, cifras ni testimonios.`,
    casos.length ? `Casos de éxito reales, con permiso. Mételos donde refuercen lo que se está contando, sin cambiar ni adornar nada:\n${casos.join("\n")}` : "No hay casos de éxito: no pongas ninguno ni dejes el hueco.",
    d.fotos.length ? `Fotos de Carlos, para usarlas donde toquen (míralas antes):\n${d.fotos.join("\n")}` : "No hay fotos de Carlos: no pongas dibujos ni imágenes que se hagan pasar por fotos de productos.",
    `Técnica: un solo archivo HTML con todo dentro (estilos, código y tipografías) y <title>. Solo pueden ir por enlace las fotos de arriba. Corre aislado: sin cookies ni peticiones a otros sitios. Las descargas, con un <a download> normal. Pensado para el móvil y cómodo en el ordenador. Diseño propio y cuidado, sin aspecto de plantilla.
Antes de subirlo, recórrelo entero en un navegador a 390 px y a 1280 px, con capturas, y arregla lo que veas.`,
    `Subida: ${d.subida}
Súbelo con: curl --data-binary @index.html -H "content-type: text/html" "<Subida>". Si contesta un error, corrígelo y vuelve a subirlo. Si no puedes hacerlo, manda el motivo en una frase con: curl --data-binary "motivo" "<Subida>&fallo=1"`,
  ].join("\n\n");
}

/** Un dato que ha escrito cualquiera, antes de ponerlo en un email nuestro: sin enlaces ni formato. */
export const datoSeguro = (t: unknown, n = 120) => { const x = String(t ?? "").replace(/[<>*_[\]{}]/g, "").replace(/\s+/g, " ").trim(); return /https?:|www\.|\w\.(com|net|org|es|io|ru|co|info|xyz|link)\b|@/i.test(x) ? "" : x.slice(0, n); };
/** {{nombre}}, {{enlace}} y {{cualquier respuesta}}. {{nombre|hola}} = lo de detrás si no se sabe. */
export function rellenar(t: string, d: { nombre?: string | null; enlace: string; respuestas?: Record<string, unknown> }): string {
  const r = new Map(Object.entries(d.respuestas ?? {}).map(([k, v]) => [slugDe(k), v]));
  const pila = datoSeguro(d.nombre, 40).split(" ")[0] ?? "";
  return t.replace(/\{\{\s*([^{}|]+?)\s*(?:\|([^{}]*))?\}\}/g, (_, k: string, alt = "") => {
    const c = slugDe(k), v = c === "enlace" ? d.enlace : c === "nombre" ? pila && pila.charAt(0).toUpperCase() + pila.slice(1) : datoSeguro(r.get(c));
    return v || String(alt).trim();
  }).replace(/ +([,.!?;:])/g, "$1");
}
