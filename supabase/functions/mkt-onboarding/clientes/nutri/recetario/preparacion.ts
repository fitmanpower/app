// Preparación de un plato cuando se cambia un ingrediente.
// Si el alimento nuevo se cocina igual que el de antes (pollo → pavo, boniato → patata), basta con
// cambiar el nombre en los pasos (con su artículo y su género: «ásalo» → «ásala»). Si se cocina distinto
// (boniato → pan), se quitan las frases que preparaban el de antes, se quita de las listas donde iba con
// otros («Corta el boniato y la cebolla» → «Corta la cebolla»), se cambia el nombre donde solo se sirve
// («con boniato asado» → «con pan») y se añade cómo se prepara el nuevo («Tuesta el pan si te apetece.»).

import { normalizar } from './clasificar.ts'

/** Cómo se prepara un alimento en la cocina. */
export type Forma =
  | 'cocinar' // carne, pescado, marisco, tofu, seitán…: a la plancha, al horno, guisado
  | 'huevo'
  | 'lata'
  | 'fiambre'
  | 'lacteo'
  | 'polvo'
  | 'bebida'
  | 'legumbre'
  | 'legumbre_seca'
  | 'soja'
  | 'edamame'
  | 'grano'
  | 'grano_listo'
  | 'cuscus'
  | 'pasta'
  | 'tuberculo'
  | 'pan'
  | 'wrap'
  | 'tortitas'
  | 'avena'
  | 'cereal'
  | 'fruta'
  | 'aceite'
  | 'aguacate'
  | 'aceituna'
  | 'fruto_seco'
  | 'semilla'
  | 'crema'
  | 'queso'
  | 'chocolate'
  | 'otro'

const PESCADO = 'merluza|bacalao|pescad|salmon|atun|bonito|caballa|sardina|boqueron|anchoa|dorada|lubina|lenguado|rape|emperador|pez espada|trucha|panga|gallo|rodaballo|corvina|abadejo|perca|tilapia|arenque|caballa'
const MARISCO = 'gamba|langostino|calamar|pulpo|mejillon|almeja|sepia|marisco|chipiron|berberecho|navaja|cigala|surimi'
const CARNE = 'pollo|pavo|ternera|vacuno|buey|cerdo|lomo|solomillo|conejo|cordero|magro|carne|hamburguesa|burger|albondiga|contramuslo|muslo|secreto|presa|costilla|chuleta|entrecot|codorniz|pato'

/** En orden: la primera que encaja (los casos concretos antes que los generales). */
const REGLAS: [Forma, RegExp][] = [
  ['otro', /\b(harina|pan rallado|rebozad|empanad|croqueta|pizza|empanadilla|lasana precocinada|fritas de bolsa|chips|nachos|palomitas|barrita|galletas?\b(?! de arroz))/],
  ['bebida', /^(bebida|leche)\b|\bbebida (de|vegetal)/],
  ['polvo', /\b(whey|caseina|en polvo)\b|^proteina (vegana|de guisante|isolate)/],
  ['tortitas', /\btortitas? (de )?(arroz|maiz|quinoa|espelta)|\bcrackers?\b|\bgalletas? de arroz|\btortas? de (arroz|maiz)/],
  ['wrap', /\btortillas? (de )?(trigo|maiz|integral|mexicana|para)|\bwraps?\b|\bfajitas?\b|\bpan de pita\b|\bpitas?\b|\bburritos?\b|\bnaan\b/],
  ['pan', /^pan\b|\bpan (de|integral|blanco|tostado|multicereal|rustico|sin)|\btostadas?\b|\bbiscotes?\b|\bpanecillos?\b|\bbaguette\b|\bchapata\b|\bmollete\b|\bbagels?\b|\bpicos\b|\breganas?\b|\bcolines\b/],
  ['bebida', /\bbebida\b/],
  ['cereal', /\barroz inflado\b|\bcornflakes\b|\bcorn flakes\b|\bcopos de maiz\b|\bcereales?\b|\bmuesli\b|\bgranola\b|\bespelta inflada\b/],
  ['avena', /\bavena\b|\bsalvado\b/],
  ['pasta', /\b(pasta|macarron|espagueti|spaghetti|tallarin|fideo|fideua|lasana|noodle|tagliatelle|fusilli|penne|ravioli|tortellini|gnocchi|noqui|gnoqui|plumas|helices)/],
  ['cuscus', /\bcuscus\b|\bcous ?cous\b|\bbulgur\b/],
  ['grano_listo', /\b(arroz|quinoa)\b.*\b(cocid|vasito|microondas|listo|precocid)/],
  ['grano', /\barroz\b|\bquinoa\b|\btrigo sarraceno\b|\bmijo\b|\bamaranto\b|\bcebada\b|\btrigo (tierno|en grano)\b/],
  ['tuberculo', /\bpatatas?\b|\bboniatos?\b|\bbatatas?\b|\byuca\b|\bname\b|\bchirivias?\b/],
  ['crema', /\bcrema de (cacahuete|almendra|avellana|anacardo|frutos secos|pistacho)|\bmantequilla de (cacahuete|almendra|frutos secos)|\btahin|\bhummus\b|\bnocilla\b|\bnutella\b/],
  ['soja', /\bsoja texturizada\b|\btexturizad/],
  ['edamame', /\bedamame\b/],
  ['legumbre_seca', /\b(garbanzo|lenteja|alubia|judion|frijol|azuki|habas?\b|soja verde).*\b(secos?|secas?|crudos?|crudas?)\b/],
  ['legumbre', /\b(garbanzo|lenteja|alubia|judion|frijol|azuki|habas?\b|guisantes?\b)|\bjudias? (blancas?|pintas?|rojas?|negras?)/],
  ['lata', new RegExp(`\\b(${PESCADO}|${MARISCO})[a-z]*\\b.*\\b(lata|latas|conserva|al natural|en aceite|escabeche|bote)\\b|\\b(lata|conserva) de (${PESCADO}|${MARISCO})`)],
  ['fiambre', /\bjamon\b|\blonchas?\b|\bfiambre\b|\bembutido\b|\bchorizo\b|\bsalchichon\b|\bembuchado\b|\bcecina\b|\b(salmon|bacalao|trucha|caballa|sardina|pavo|pollo|lacon|bacon|panceta)[a-z]* ahumad|\bmortadela\b|\bbresaola\b|\bfuet\b|\bsalami\b|\bbraseada\b|\bpastrami\b|\bpechuga de pavo (cocida|asada)\b/],
  ['lacteo', /\byogur|\bskyr\b|\bkefir\b|\bcuajada\b|\bpetit|\brequeson\b|\bquark\b|\bcottage\b|\bqueso (fresco|batido|burgos|untable|crema)\b|\bnatillas\b|\bpostre lacteo\b|\bnata\b/],
  ['queso', /\bqueso\b|\bmozzarr?ella\b|\bburrata\b|\bparmesano\b|\bfeta\b|\bemmental\b|\bgouda\b|\bmanchego\b/],
  ['huevo', /\bhuevos?\b|\bclaras?\b|\byemas?\b/],
  ['aguacate', /\baguacates?\b|\bguacamole\b/],
  ['aceituna', /\baceitunas?\b/],
  ['aceite', /\baceite\b|\bmantequilla\b|\bmargarina\b|\bghee\b|\bmanteca\b/],
  ['semilla', /\bsemillas?\b|\bchia\b|\blino\b|\bsesamo\b|\bpipas?\b|\bcanamo\b/],
  ['fruto_seco', /\balmendras?\b|\bnuez\b|\bnueces\b|\bavellanas?\b|\banacardos?\b|\bcacahuetes?\b|\bpistachos?\b|\bpinones?\b|\bmacadamias?\b|\bfrutos secos\b|\bcastanas?\b|\bnueces\b/],
  ['chocolate', /\bchocolate\b|\bcacao\b/],
  [
    'fruta',
    /\b(manzana|pera|platano|banana|naranja|mandarina|kiwi|fresa|freson|frambuesa|arandano|mora|uva|melon|sandia|pina|mango|papaya|melocoton|nectarina|albaricoque|paraguayo|ciruela|cereza|higo|granada|frutos rojos|fruta|datil|pasa|pomelo|lichi|caqui|chirimoya|maracuya)(s|es)?\b/,
  ],
  ['cocinar', new RegExp(`\\b(${CARNE}|${PESCADO}|${MARISCO}|tofu|tempeh|seitan|heura|proteina vegetal)`)],
]

/** Cómo se prepara un alimento, por su nombre («BONIATO/BATATA» → tubérculo, «PAN INTEGRAL» → pan). */
export function formaDe(nombre: string): Forma {
  const n = normalizar(nombre)
  return REGLAS.find(([, re]) => re.test(n))?.[0] ?? 'otro'
}

/** Formas que se preparan casi igual: los pasos de una valen para la otra cambiando el nombre. */
const FAMILIA: Partial<Record<Forma, Forma>> = { grano_listo: 'grano', legumbre_seca: 'legumbre', semilla: 'fruto_seco' }

/** ¿Los pasos de uno valen para el otro cambiando solo el nombre? Con un alimento que no conocemos, sí. */
export function mismaPreparacion(a: Forma, b: Forma): boolean {
  if (a === 'otro' || b === 'otro') return true
  return (FAMILIA[a] ?? a) === (FAMILIA[b] ?? b)
}

// ===== Textos =====

/** Nombre de un alimento tal como aparece en una receta: sin lo que va entre paréntesis ni después de «/». */
export const nombreCorto = (nombre: string) => nombre.replace(/\s*\(.*$/, '').replace(/\s*\/.*$/, '').trim()

const GENERICAS = new Set(
  'de del la el los las en con y al a sin pechuga pechugas filete filetes lonchas loncha claro natural grande cocido cocidos cocida cocidas pelado pelados pelada peladas conserva fresco fresca frescos frescas tiras taquitos elegir blanco blanca crudo cruda crudos crudas seco seca secos secas entero entera light bote lata tipo extra virgen mini trozos dados rallado rallada magro magra integral integrales copos rebanada rebanadas vasito tarrina'.split(
    ' ',
  ),
)

/** Palabras que identifican al alimento («Pechuga de pollo (cruda)» → [pollo]). */
export function palabrasClave(nombre: string): string[] {
  return nombreCorto(nombre)
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((w) => w.length > 2 && !GENERICAS.has(normalizar(w)) && !/\d/.test(w))
}

/** Minúsculas y sin tildes, letra a letra (misma longitud que el original, para poder sustituir en él). */
export const plano = (s: string) => Array.from(s, (ch) => ch.normalize('NFD')[0].toLowerCase()).join('')
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

type Articulo = 'el' | 'la' | 'los' | 'las'
const FEMENINAS = new Set(['leche', 'carne', 'sal', 'miel', 'nuez', 'nueces', 'coliflor', 'col', 'flor', 'piel', 'base', 'mezcla', 'clave'])
const MASCULINAS = new Set(['dia', 'mapa', 'tofu', 'kale', 'pate', 'tahina', 'guacamole', 'hummus', 'cuscus', 'cacao'])

/** Artículo para una palabra según su terminación (con las excepciones más corrientes): «la merluza», «los garbanzos», «el pollo». */
export function articulo(palabra: string): Articulo {
  const w = plano(palabra)
  const plural = /[^aeiou]es$|[aeiou]s$/.test(w) && w.length > 3
  if (FEMENINAS.has(w)) return plural ? 'las' : 'la'
  if (MASCULINAS.has(w)) return 'el'
  if (/as$/.test(w)) return 'las'
  if (/(cion|sion|dad|tad|umbre)es$/.test(w)) return 'las'
  if (/[oe]s$/.test(w)) return 'los'
  if (/(a|cion|sion|dad|tad|umbre)$/.test(w)) return 'la'
  return 'el'
}

/** El pronombre que sustituye a algo con ese artículo: «el boniato» → «lo» (ásalo). */
const PRONOMBRE: Record<Articulo, string> = { el: 'lo', la: 'la', los: 'los', las: 'las' }
/** Participios y adjetivos que concuerdan con el alimento: «asado», «cocidas». */
const TERMINACION: Record<Articulo, string> = { el: 'o', la: 'a', los: 'os', las: 'as' }

/** «el pan integral», «la pechuga de pollo», «los garbanzos cocidos». */
export function conArticulo(nombre: string): string {
  const corto = nombreCorto(nombre).toLowerCase()
  return `${articulo(corto.split(' ')[0])} ${corto}`
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// ===== Buscar el alimento en un texto =====

/** Palabras genéricas con que las recetas nombran a veces al alimento: «Trocea la carne», «añade el pescado». */
const GENERICOS: [RegExp, string][] = [
  [new RegExp(`\\b(${CARNE})`), 'carne'],
  [new RegExp(`\\b(${PESCADO})`), 'pescado'],
  [new RegExp(`\\b(${MARISCO})`), 'marisco'],
]
const genericoDe = (nombre: string) => GENERICOS.find(([re]) => re.test(normalizar(nombre)))?.[1] ?? null

/**
 * Cómo puede salir el alimento en un texto, de más largo a más corto: «Lomo de cerdo (cinta)» →
 * [lomo de cerdo, lomo, cerdo]. Así «el lomo de cerdo» se cambia entero y no queda «el atún de cerdo».
 */
export function formasDeNombrar(nombre: string): string[] {
  // «HEURA / PROTEÍNA VEGETAL TROCEADA», «BONIATO/BATATA»: también por el otro nombre
  const [primero, ...otros] = nombre.replace(/\([^)]*\)/g, ' ').split('/')
  if (otros.length) return [...new Set([primero, ...otros].flatMap((n) => formasDeNombrar(n.trim())))]
  const claves = palabrasClave(nombre)
  const ws = nombreCorto(nombre).toLowerCase().split(/\s+/).filter(Boolean)
  const frases: string[] = []
  for (let largo = ws.length; largo >= 2; largo--)
    for (let i = 0; i + largo <= ws.length; i++) {
      const trozo = ws.slice(i, i + largo)
      if (!GENERICAS.has(normalizar(trozo[0])) && !GENERICAS.has(normalizar(trozo.at(-1)!)) && trozo.some((w) => claves.includes(w))) frases.push(trozo.join(' '))
    }
  // Sin las palabras genéricas: «Queso fresco batido 0%» → «queso batido»
  for (let largo = claves.length; largo >= 2; largo--) for (let i = 0; i + largo <= claves.length; i++) frases.push(claves.slice(i, i + largo).join(' '))
  return [...new Set([...frases, ...claves])]
}

/** Lo que suele acompañar al nombre y es de ese alimento: «pan integral», «arroz basmati», «pan de centeno». */
const APELLIDOS = '(?:\\s+(?:integral|integrales|blanco|blanca|basmati|salvaje|vaporizado|redondo|thai|jazmin|bomba|largo|de (?:centeno|molde|espelta|trigo|avena|semillas)|multicereal(?:es)?|en lonchas)|\\s+\\d+(?:[.,]\\d+)?\\s?%)*'

/** Expresión que encuentra el alimento en un texto: la primera de sus formas de nombrarlo que salga (con plural). */
export function buscar(texto: string, palabras: string[]): RegExp | null {
  const t = plano(texto)
  for (const w of palabras) {
    const ws = plano(w).split(' ')
    const raiz = ws.at(-1)!.replace(/(es|s)$/, '')
    if (raiz.length < 3) continue
    const delante = ws.slice(0, -1).map((x) => `${escapar(x)}[a-z]*\\s+`).join('')
    const re = new RegExp(`\\b${delante}${escapar(raiz)}[a-z]*${APELLIDOS}`, 'g')
    if (re.test(t)) return re
  }
  return null
}

const menciona = (texto: string, palabras: string[]) => !!buscar(texto, palabras)

// ===== Sustituir el nombre =====

/** Lo que va detrás del alimento y depende de cómo se ha cocinado: «asado», «en gajos», «al horno». */
const MODIFICADORES =
  /^(?:\s*\([^)]*\)|\s+(?:(?:asad|cocid|hervid|hornead|frit|saltead|tostad|cortad|trocead|pelad|machacad|chafad|rallad|dorad|cocinad|laminad|picad|aplastad|chascad|cascad|panader)(?:o|a|os|as)\b|a la plancha|al horno|al vapor|a la brasa|al microondas|en (?:gajos|dados|daditos|rodajas|tacos|tiras|cubos|trozos|laminas|bastones|pure|rebanadas|juliana|anillas|ramilletes|filetes)(?:\s+o\s+(?:gajos|dados|daditos|rodajas|tacos|tiras|cubos|trozos|laminas|bastones))?))+/

/** Adjetivos que van justo detrás y concuerdan: «asado», «cocidas», «troceado». */
const ADJETIVO = /^\s+([a-z]+?)(ado|ada|ados|adas|ido|ida|idos|idas)\b/

interface Sustitucion {
  /** Quitar «asado», «en gajos»… (cuando el nuevo se prepara distinto). */
  quitarModificadores: boolean
  /** Cambiar los pronombres «ásalo» → «ásala» y los participios si cambia el género. */
  concordar: boolean
}

/**
 * Cambia cada vez que sale el alimento (o solo la primera, `todas` = false) por «nueva», con su artículo:
 * «el pollo» → «la merluza», «del pollo» → «de la merluza», «al pollo» → «a la merluza».
 */
export function sustituir(texto: string, re: RegExp, nueva: string, todas: boolean, conArt: boolean, opciones: Partial<Sustitucion> = {}): string {
  const t = plano(texto)
  let salida = ''
  let ultimo = 0
  const cambiosPronombre: [string, string][] = []
  const nuevo = articulo(nueva)
  re.lastIndex = 0
  for (let m = re.exec(t); m; m = todas ? re.exec(t) : null) {
    let inicio = m.index
    let fin = m.index + m[0].length
    let delante = ''
    const art = conArt ? /\b(el|la|los|las|del|al) $/.exec(t.slice(Math.max(ultimo, inicio - 5), inicio)) : null
    const viejo: Articulo = art && ['el', 'la', 'los', 'las'].includes(art[1]) ? (art[1] as Articulo) : art ? 'el' : articulo(m[0].split(' ')[0])
    if (art) {
      inicio -= art[0].length
      const prep = art[1] === 'del' ? 'de ' : art[1] === 'al' ? 'a ' : ''
      delante = prep && nuevo === 'el' ? (art[1] === 'del' ? 'del ' : 'al ') : `${prep}${nuevo} `
      if (/^[A-ZÁÉÍÓÚ]/.test(texto.charAt(inicio))) delante = cap(delante)
    }
    const original = texto.slice(m.index, fin)
    const palabra = !art && /^[A-ZÁÉÍÓÚÑ]/.test(original) ? cap(nueva) : nueva
    let detras = ''
    if (opciones.quitarModificadores) {
      const mod = MODIFICADORES.exec(t.slice(fin))
      if (mod) fin += mod[0].length
    } else if (opciones.concordar && viejo !== nuevo) {
      // «el boniato asado» → «la patata asada»
      for (let a = ADJETIVO.exec(t.slice(fin)); a; a = ADJETIVO.exec(t.slice(fin))) {
        detras += texto.slice(fin, fin + a[0].length - a[2].length) + a[2].slice(0, 2) + TERMINACION[nuevo]
        fin += a[0].length
      }
    }
    if (opciones.concordar && viejo !== nuevo) cambiosPronombre.push([PRONOMBRE[viejo], PRONOMBRE[nuevo]])
    salida += texto.slice(ultimo, inicio) + delante + palabra + detras
    ultimo = fin
    if (!todas) break
  }
  let resto = texto.slice(ultimo)
  // «Corta el boniato y ásalo» → «Corta la patata y ásala»: los pronombres pegados al verbo, en lo que queda de frase
  if (cambiosPronombre.length) {
    const [de, a] = cambiosPronombre[0]
    const fin = resto.search(/[.;]/)
    const frase = fin < 0 ? resto : resto.slice(0, fin)
    const cambiada = frase.replace(/(?<!\p{L})(\p{L}+?)(lo|la|los|las)(?!\p{L})/gu, (todo, verbo: string, pron: string) =>
      pron === de && (/[áéíóú]/.test(verbo) || /^(haz|pon|ten|di|sal)$/i.test(verbo)) ? verbo + a : todo,
    )
    resto = cambiada + (fin < 0 ? '' : resto.slice(fin))
  }
  return salida + resto
}

// ===== Cómo se prepara cada forma =====

interface Preparar {
  /** Lo que hay que hacer antes (cocinarlo, tostarlo…), donde se preparaba el de antes. */
  antes?: (d: string, lo: string) => string
  /** Cómo entra en el plato, si no se nombra en ningún paso. */
  servir: (d: string, lo: string) => string
  /** Se puede tomar tal cual: el paso de «antes» solo se pone si se ha quitado la preparación del de antes. */
  listo?: boolean
}

const acompana = (d: string) => `Acompaña el plato con ${d}.`
const alServir = (d: string) => `Añade ${d} al servir.`

const PREPARAR: Record<Forma, Preparar> = {
  cocinar: { antes: (d, lo) => `Sazona ${d} con sal y especias y cocína${lo} en la plancha o la sartén bien caliente hasta que se haga por dentro.`, servir: acompana },
  huevo: { antes: (d) => `Haz ${d} en una sartén antiadherente (en revuelto o a la plancha), con una pizca de sal.`, servir: acompana },
  lata: { antes: (d) => `Escurre bien ${d}.`, servir: alServir, listo: true },
  fiambre: { antes: (d) => `Corta ${d} en tiras.`, servir: alServir, listo: true },
  lacteo: { servir: (d) => `Acompaña con ${d}.`, listo: true },
  polvo: { antes: (d) => `Mezcla ${d} con un poco de agua o bebida vegetal hasta que no queden grumos.`, servir: (d) => `Mezcla ${d} con el resto.` },
  bebida: { servir: (d) => `Acompaña con ${d}.`, listo: true },
  legumbre: { antes: (d, lo) => `Enjuaga ${d}, escurre y saltéa${lo} 2 min con ajo y especias.`, servir: acompana },
  legumbre_seca: { antes: (d) => `Pon ${d} en remojo la noche anterior y cuece en agua hasta que estén tiernas (en olla rápida, unos 15 min).`, servir: acompana },
  soja: { antes: (d) => `Hidrata ${d} 10 min en caldo caliente, escurre y saltea 3 min con ajo.`, servir: acompana },
  edamame: { antes: (d) => `Cuece ${d} 3-4 min en agua con sal y escurre.`, servir: acompana },
  grano: { antes: (d) => `Cuece ${d} en agua con sal el tiempo que indique el paquete y escurre.`, servir: acompana },
  grano_listo: { antes: (d) => `Calienta ${d} 1-2 min en el microondas.`, servir: acompana },
  cuscus: { antes: (d, lo) => `Hidrata ${d} 5 min con el mismo volumen de caldo caliente y suélta${lo} con un tenedor.`, servir: acompana },
  pasta: { antes: (d) => `Cuece ${d} al dente en agua con sal y escurre.`, servir: acompana },
  tuberculo: { antes: (d, lo) => `Lava ${d}, píncha${lo} con un tenedor y haz${lo} 6-8 min en el microondas (o 35 min al horno a 200 °C).`, servir: acompana },
  pan: { antes: (d) => `Tuesta ${d} si te apetece.`, servir: acompana, listo: true },
  wrap: { antes: (d) => `Calienta ${d} 20-30 segundos en la sartén.`, servir: acompana },
  tortitas: { servir: acompana, listo: true },
  avena: { servir: (d) => `Añade ${d}.`, listo: true },
  cereal: { servir: (d) => `Añade ${d} justo antes de comer, para que no se ablanden.`, listo: true },
  fruta: { antes: (d, lo) => `Lava o pela ${d} y trocéa${lo}.`, servir: (d) => `Toma ${d} de postre o troceada por encima.`, listo: true },
  aceite: { servir: (d) => `Aliña con ${d} al servir.`, listo: true },
  aguacate: { servir: (d, lo) => `Corta ${d} en láminas y añáde${lo} al servir.`, listo: true },
  aceituna: { servir: alServir, listo: true },
  fruto_seco: { servir: (d) => `Añade ${d} por encima al servir.`, listo: true },
  semilla: { servir: (d) => `Añade ${d} por encima al servir.`, listo: true },
  crema: { servir: (d) => `Unta o añade ${d} al servir.`, listo: true },
  queso: { servir: alServir, listo: true },
  chocolate: { servir: (d) => `Toma ${d} de postre.`, listo: true },
  otro: { servir: alServir, listo: true },
}

/** Los pasos para preparar un alimento que entra nuevo en el plato. */
export function pasosDe(nombre: string): { antes: string | null; servir: string; listo: boolean } {
  const p = PREPARAR[formaDe(nombre)]
  const d = conArticulo(nombre)
  const lo = PRONOMBRE[d.split(' ')[0] as Articulo]
  return { antes: p.antes?.(d, lo) ?? null, servir: p.servir(d, lo), listo: !!p.listo }
}

// ===== Frases de preparación =====

/** Verbos de cocina (imperativo o infinitivo, con su pronombre): «Lava», «ásalo», «cuécelo», «hornear»… */
const PREPARA =
  /\b(?:lava|pela|pincha|corta|trocea|pica|ralla|asa|hornea|cuece|cocer|hierve|hervir|tuesta|tosta|hidrata|remoja|escurre|escurrir|enjuaga|saltea|sofrie|sofreir|dora|frie|freir|cocina|haz|hacer|calienta|machaca|chafa|pocha|rehoga|bate|batir|marina|sazona|salpimienta|salpimenta|cuaja|sella|filetea|lamina|tritura|aplasta|guisa|estofa|desala|descongela|nacara|sofrie)(?:r|lo|la|los|las|le)?\b|\b(?:microondas|plancha|horno|vapor|freidora|olla|cazuela|paellera|sarten|wok|bandeja|parrilla|fuego|ebullicion|caldo|agua|minutos?|min)\b/
/** Verbos de echar algo a lo que se está cocinando. */
const INCORPORA = /\b(?:anade|incorpora|agrega|echa|pon|mete|introduce|coloca|junta|mezcla|cubre)(?:lo|la|los|las)?\b/
/** Verbos de servir o montar el plato: lo que va detrás ya está hecho. */
const SIRVE = /\b(?:sirve|acompana|monta|emplata|reparte|toma|decora|termina|presenta|disfruta)(?:lo|la|los|las|le)?\b/

/** Dónde sale por última vez una expresión en un texto (-1 si no sale). */
function ultima(re: RegExp, t: string): number {
  let pos = -1
  for (const m of t.matchAll(new RegExp(re.source, 'g'))) pos = m.index
  return pos
}

/**
 * ¿Esta frase prepara el alimento (que sale en «donde»)? Manda el último verbo antes de nombrarlo:
 * «Sirve el salmón con boniato asado y brócoli al vapor» → no (se sirve); «Hornea el boniato y sirve…» → sí.
 * Si no hay verbo delante («Los garbanzos, en los últimos 10 minutos»), cuenta toda la frase.
 */
function preparaAlimento(t: string, donde: number, pasoCocina: boolean): boolean {
  const antes = t.slice(0, donde)
  const sirve = ultima(SIRVE, antes)
  const prepara = Math.max(ultima(PREPARA, antes), pasoCocina ? ultima(INCORPORA, antes) : -1)
  if (sirve > prepara) return false
  if (prepara >= 0) return true
  return PREPARA.test(t) || (INCORPORA.test(t) && pasoCocina)
}

/** Frases de un paso: se corta por «.» y «;» (los dos puntos no, que suelen presentar una lista). */
const frases = (paso: string) => paso.split(/(?<=[.;])\s+/).filter(Boolean)

function unir(partes: string[]): string {
  let s = ''
  for (const p of partes) s = s ? `${s} ${/[.!?]$/.test(s) ? cap(p) : p}` : p
  s = s.replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').replace(/,([.;])/g, '$1').trim()
  if (!s) return ''
  s = s.replace(/[;,]$/, '.')
  if (!/[.!?:)]$/.test(s)) s += '.'
  return cap(s)
}

const ARTICULO_DELANTE = /\b(el|la|los|las|un|una|unos|unas)\s$/
const EMPIEZA_ARTICULO = /^(?:el|la|los|las|un|una|unos|unas)\b/

/** Dónde empieza y acaba el alimento como elemento de una lista («el boniato en rodajas»), y qué artículo lleva. */
function elemento(t: string, re: RegExp): { inicio: number; fin: number; art: Articulo | null; m: RegExpExecArray } | null {
  re.lastIndex = 0
  const m = re.exec(t)
  if (!m) return null
  const a = ARTICULO_DELANTE.exec(t.slice(Math.max(0, m.index - 6), m.index))
  const inicio = a ? m.index - a[0].length : m.index
  const resto = t.slice(m.index + m[0].length)
  const corte = resto.search(/,|;|\.|:|\)|\s(?:y|e|con)\s/)
  const art = a ? ((['el', 'la', 'los', 'las'].includes(a[1]) ? a[1] : /s$/.test(a[1]) ? (a[1] === 'unas' ? 'las' : 'los') : a[1] === 'una' ? 'la' : 'el') as Articulo) : null
  return { inicio, fin: m.index + m[0].length + (corte < 0 ? resto.length : corte), art, m }
}

/**
 * Quita el alimento de una lista: «Corta el boniato en rodajas y la cebolla en gajos» → «Corta la cebolla en gajos»;
 * «añade el tomate y el boniato en dados» → «añade el tomate»;
 * «el relleno (pollo y champiñones)» → «el relleno (champiñones)».
 */
function quitarDeLista(frase: string, re: RegExp): string | null {
  const t = plano(frase)
  const e = elemento(t, re)
  if (!e) return null
  const antes = t.slice(0, e.inicio)
  const despues = t.slice(e.fin)
  // Va detrás de otro: «…el tomate y el boniato en dados»
  const sep = /(,|\sy|\se)\s$/.exec(antes)
  if (sep && /^(?:[,;.:)]|$|\s(?:y|e|con)\s)/.test(despues)) return frase.slice(0, e.inicio - sep[0].length) + frase.slice(e.fin)
  // Va delante de otro: «el boniato en rodajas y la cebolla…», «(pollo y champiñones)»
  const sig = /^(?:,|\sy|\se)\s/.exec(despues)
  if (sig && (e.art ? EMPIEZA_ARTICULO.test(despues.slice(sig[0].length)) : /\(\s*$/.test(antes))) return frase.slice(0, e.inicio) + frase.slice(e.fin + sig[0].length)
  return null
}

const CANTIDAD = '(?:(?:un|una|unas|unos)\\s+(?:gotas?|chorrito|chorro|poco|pizca|cucharadas?|cucharaditas?|hilo)\\s+(?:de\\s+)?|(?:parte|la mitad|un poco|el resto)\\s+(?:de\\s+|del\\s+))?'
const CON_DELANTE = new RegExp(`\\s+con\\s+${CANTIDAD}(?:(?:el|la|los|las|del)\\s+)?$`)

/** Quita «con el aceite», «con parte del aceite», «con el boniato asado» de una frase que cocina otra cosa. */
function quitarAcompanante(frase: string, palabras: string[]): string | null {
  const re = buscar(frase, palabras)
  if (!re) return null
  const t = plano(frase)
  re.lastIndex = 0
  const m = re.exec(t)!
  const con = CON_DELANTE.exec(t.slice(0, m.index))
  if (!con) return null
  let fin = m.index + m[0].length
  const mod = MODIFICADORES.exec(t.slice(fin))
  if (mod) fin += mod[0].length
  return frase.slice(0, con.index) + frase.slice(fin)
}

interface Trozo {
  sep: string
  texto: string
}

/** Trozos de una frase separados por «, », « y » o « e » (fuera de paréntesis): «Corta el boniato, el calabacín y el pimiento». */
function trozos(frase: string): Trozo[] {
  const t = plano(frase)
  const salida: Trozo[] = []
  let nivel = 0
  let inicio = 0
  let sep = ''
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '(') nivel++
    else if (t[i] === ')') nivel = Math.max(0, nivel - 1)
    if (nivel) continue
    const m = /^(?:,\s+|\s+(?:y|e)\s+)/.exec(t.slice(i))
    if (m && i > inicio) {
      salida.push({ sep, texto: frase.slice(inicio, i) })
      sep = frase.slice(i, i + m[0].length)
      inicio = i + m[0].length
      i = inicio - 1
    }
  }
  salida.push({ sep, texto: frase.slice(inicio) })
  return salida
}

/** «ásalo a 200 ºC», «resérvalo», «nácaralo 1 minuto»: un verbo con el pronombre del alimento quitado. */
function soloPronombre(texto: string, pron: string): boolean {
  const w = /^\s*(\p{L}+)/u.exec(texto)?.[1]
  if (!w) return false
  const pw = plano(w)
  return pw.length > pron.length + 1 && pw.endsWith(pron) && (/[áéíóú]/.test(w) || /^(haz|pon)/.test(pw))
}

/**
 * Una frase que prepara el alimento de antes junto con otras cosas: se quita lo suyo y se deja lo demás.
 * Si no queda nada (o solo preparaba el de antes), devuelve ''.
 */
function quitarDeFrase(f: string, palabrasDe: string[], conOtros: (x: string) => boolean): string {
  let s = f
  for (let i = 0; i < 3; i++) {
    const x = quitarAcompanante(s, palabrasDe)
    if (x === null) break
    s = x
  }
  const final = /[.;]\s*$/.exec(f)?.[0].trim() ?? ''
  const conFinal = (x: string) => (x && final && !/[.;]\s*$/.test(x) ? `${x.trimEnd()}${final}` : x)
  if (!buscar(s, palabrasDe)) return conFinal(s)
  if (!conOtros(s)) return ''

  const ts = trozos(s)
  const quedan: (Trozo | null)[] = [...ts]
  let pron = ''
  for (let i = 0; i < ts.length; i++) {
    const x = quedan[i]
    if (!x) continue
    const re = buscar(x.texto, palabrasDe)
    if (!re) {
      if (pron && soloPronombre(x.texto, pron) && !conOtros(x.texto)) quedan[i] = null
      continue
    }
    const e = elemento(plano(x.texto), re)!
    pron ||= PRONOMBRE[e.art ?? articulo(e.m[0].split(' ')[0])]
    if (conOtros(x.texto)) {
      let sin = quitarDeLista(x.texto, re)
      for (let k = 0; sin && k < 3 && buscar(sin, palabrasDe); k++) sin = quitarDeLista(sin, buscar(sin, palabrasDe)!)
      if (sin && !buscar(sin, palabrasDe)) {
        quedan[i] = { ...x, texto: sin }
        continue
      }
    }
    // El verbo pasa al siguiente: «Corta el boniato en rodajas y la cebolla en gajos» → «Corta la cebolla en gajos»
    const prefijo = x.texto.slice(0, e.inicio)
    const sig = quedan[i + 1]
    if (sig && prefijo.trim() && e.art && EMPIEZA_ARTICULO.test(plano(sig.texto)) && !buscar(sig.texto, palabrasDe)) {
      quedan[i + 1] = { sep: x.sep, texto: prefijo + sig.texto }
    }
    quedan[i] = null
  }

  const vivos = quedan.filter((q): q is Trozo => !!q)
  if (!vivos.length || !vivos.some((v) => conOtros(v.texto))) return ''
  const ultimoFuera = !quedan.at(-1) && /^\s+(?:y|e)\s+$/.test(ts.at(-1)!.sep)
  let out = ''
  vivos.forEach((v, k) => {
    let sep = k === 0 ? '' : v.sep
    if (k === vivos.length - 1 && k > 0 && ultimoFuera && sep.trim() === ',') sep = ' y '
    out += sep + v.texto
  })
  if (/^[A-ZÁÉÍÓÚÑ]/.test(f)) out = cap(out.trimStart())
  return conFinal(out)
}

// ===== Cambiar un ingrediente en la preparación =====

/** Justo antes del último paso si es el de servir o montar el plato; si no, al final. */
const alFinal = (pasos: string[]) => (pasos.length && SIRVE.test(plano(pasos.at(-1)!.split(/\s+/)[0])) ? pasos.length - 1 : pasos.length)

/**
 * La preparación con un ingrediente cambiado: «de» pasa a ser «a[0]» (y, si se ha cambiado por uno de
 * cada grupo, entran también los demás de «a»). «otros»: los demás ingredientes del plato (para saber si
 * una frase prepara solo el de antes o también otras cosas).
 */
export function pasosConCambio(pasos: string[], de: string, a: string[], otros: string[] = []): string[] {
  const [nueva, ...extras] = a
  if (!nueva) return pasos
  const palabraNueva = palabrasClave(nueva)[0]
  if (!palabraNueva) return pasos
  const palabrasOtros = otros.filter((o) => normalizar(o) !== normalizar(de) && !a.some((x) => normalizar(x) === normalizar(o))).map(formasDeNombrar)
  const igual = mismaPreparacion(formaDe(de), formaDe(nueva))

  // «la carne», «el pescado»: solo si es la única carne (o pescado) del plato y el nuevo no lo es también
  const generico = genericoDe(de)
  const usaGenerico = !!generico && formaDe(de) === 'cocinar' && genericoDe(nueva) !== generico && !otros.some((o) => normalizar(o) !== normalizar(de) && genericoDe(o) === generico)
  const palabrasDe = [...formasDeNombrar(de), ...(usaGenerico ? [generico!] : [])]

  let salida: string[]
  let donde = -1
  if (igual) {
    salida = pasos.map((p) => {
      const re = buscar(p, palabrasDe)
      return re ? sustituir(p, re, palabraNueva, true, true, { concordar: true }) : p
    })
  } else {
    salida = []
    const conOtros = (x: string) => palabrasOtros.some((o) => menciona(x, o)) || /\b(verduras?|hortalizas?)\b/.test(plano(x))
    for (const paso of pasos) {
      const partes = frases(paso)
      const cocina = partes.some((f) => PREPARA.test(plano(f)))
      let tocado = false
      let quitada = false
      const quedan: string[] = []
      for (const f of partes) {
        const re = buscar(f, palabrasDe)
        if (!re) {
          // «Deja templar.» detrás de la frase que se ha quitado: era del alimento de antes
          if (quitada && !conOtros(f) && f.trim().split(/\s+/).length <= 4) continue
          quitada = false
          quedan.push(f)
          continue
        }
        const t = plano(f)
        re.lastIndex = 0
        if (!preparaAlimento(t, re.exec(t)!.index, cocina)) {
          // Solo se sirve o se monta: cambia el nombre, sin «asado» ni «en gajos»
          quedan.push(sustituir(f, re, palabraNueva, true, true, { quitarModificadores: true }))
          quitada = false
          continue
        }
        tocado = true
        const sin = quitarDeFrase(f, palabrasDe, conOtros)
        quitada = !sin
        if (sin) quedan.push(sin)
      }
      const nuevo = unir(quedan)
      if (tocado && donde < 0) donde = salida.length + (nuevo ? 1 : 0)
      if (nuevo) salida.push(nuevo)
    }
    const p = pasosDe(nueva)
    const nombrada = salida.some((s) => menciona(s, formasDeNombrar(nueva)))
    // Lo que hay que cocinar, donde se cocinaba el de antes; lo que se toma tal cual (tostar el pan…), al final
    if (p.antes && (donde >= 0 || !p.listo || !nombrada)) salida.splice(p.listo ? alFinal(salida) : Math.max(0, donde), 0, p.antes)
    if (!nombrada) salida.push(p.servir)
  }

  // Uno de cada grupo: los demás alimentos nuevos, con su preparación si no salen ya
  for (const x of extras) {
    if (salida.some((s) => menciona(s, formasDeNombrar(x)))) continue
    const p = pasosDe(x)
    if (p.antes && !p.listo) salida.splice(Math.max(0, donde), 0, p.antes)
    else salida.push(p.servir)
  }
  return salida
}

/** «Salmorejo y pollo» → «Salmorejo y merluza»; «Salmón con boniato asado» → «Salmón con pan». */
export function nombreConCambio(nombre: string, de: string, a: string): string {
  const nueva = palabrasClave(a)[0]
  const re = nueva ? buscar(nombre, formasDeNombrar(de)) : null
  if (!re) return nombre
  const igual = mismaPreparacion(formaDe(de), formaDe(a))
  return sustituir(nombre, re, nueva, false, false, igual ? { concordar: true } : { quitarModificadores: true })
}
