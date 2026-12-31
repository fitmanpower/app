// Para la lista de la compra: el mismo alimento sale con varios nombres en la base (cruda, fiambre, marca, bote…).
// Aquí se decide cuáles se compran juntos y cuáles son de despensa.
const plano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** [qué nombres, cómo se llama en la lista, si se dice entre paréntesis qué tipos lleva] */
const FAMILIAS: [RegExp, string, boolean?][] = [
  [/^pechuga de pollo(?!.*lonchas)/, "Pechuga de pollo"],
  [/^pechuga de pavo(?!.*(lonchas|fiambre))/, "Pechuga de pavo"],
  [/^(pechuga de )?pavo en lonchas/, "Pavo en lonchas"],
  [/^huevos?( entero| grande| cocido|s cocidos|$| \()/, "Huevos"],
  [/^claras?( de huevo| liquidas)/, "Claras de huevo"],
  [/^arroz (blanco|basmati|integral)/, "Arroz", true],
  [/^pasta (blanca|integral)/, "Pasta", true],
  [/^pan (blanco|integral|de centeno|de espelta)/, "Pan", true],
  [/^leche (semi)?desnatada/, "Leche", true],
  [/^patatas?( nueva)?$/, "Patata"],
  [/^datiles/, "Dátiles"],
  [/^jamon serrano/, "Jamón serrano"],
  [/^(gambas|langostinos)/, "Gambas o langostinos"],
  [/^mostaza/, "Mostaza"],
  [/^aceite de oliva/, "Aceite de oliva"],
  [/^(cebolla|cebolleta)/, "Cebolla"],
  [/^tomate( cherry)?$/, "Tomate"],
  [/^pimiento (rojo|verde)|^pimientos?$/, "Pimiento"],
  [/^pimientos? asados?/, "Pimiento asado"],
  [/^(setas|champinones)/, "Setas y champiñones"],
];
const DESPENSA = /^(aceite|vinagre|mostaza|miel|salsa|especias|hierbas|canela|edulcorante|cacao puro|levadura quimica|harina de maiz|pan rallado|sirope|caldo|ketchup|crema de balsamico|vino|pasta de miso|mermelada|mayonesa|gelatina neutra|oregano|comino|pimenton|adobo|soja$)/;

export const deDespensa = (nombre: string) => DESPENSA.test(plano(nombre));

/** Con qué nombre va en la lista y, si importa, de qué tipo es («integral», «centeno»). */
export function familia(nombre: string): { nombre: string; tipo?: string } {
  const p = plano(nombre), f = FAMILIAS.find(([re]) => re.test(p));
  if (!f) return { nombre: nombre.replace(/\s*\(.*$/, "").trim() || nombre };
  if (!f[2]) return { nombre: f[1] };
  const tipo = nombre.replace(/\s*\(.*$/, "").trim().toLowerCase().replace(new RegExp("^" + f[1].toLowerCase() + "\\b\\s*(de )?"), "");
  return { nombre: f[1], ...(tipo ? { tipo } : {}) };
}

/** Las recetas de plantilla nombran sus verduras en un paso («Libre, no cuenta raciones: cebolla, tomate.»), no como ingredientes. */
export const libresDePasos = (pasos: string[] = []) => pasos.flatMap((p) => (/^Libres?, no cuentan? raciones: (.+?)\.?$/.exec(p)?.[1] || "").split(/, | y /)).map((x) => x.trim()).filter(Boolean).map((x) => x.charAt(0).toUpperCase() + x.slice(1));

/** Cantidad de compra redondeada: nadie compra 142 g. */
export const redondearCompra = (n: number) => (n < 20 ? Math.max(1, Math.round(n)) : n < 100 ? Math.ceil(n / 5) * 5 : Math.ceil(n / 10) * 10);
