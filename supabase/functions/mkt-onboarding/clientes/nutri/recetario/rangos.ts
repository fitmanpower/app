// deno-lint-ignore-file
export default {
  "nota": "Rangos de cantidad por alimento fijados por Carlos. Nunca un alimento fuera de rango en un plato. Unidades: g salvo indicación.",
  "rangos": [
    {
      "grupo": "Carnes",
      "patron": "pollo|pavo|ternera|vacuno|cerdo|lomo|carne|hamburguesa",
      "min": 100,
      "max": 250,
      "nota": "menos si no se cocina"
    },
    {
      "grupo": "Pescado y marisco",
      "patron": "merluza|bacalao|atun|salmon|dorada|lubina|sardina|caballa|pescado|gamba|langostino|calamar|pulpo|sepia|mejillon",
      "min": 100,
      "max": 300
    },
    {
      "grupo": "Soja texturizada",
      "patron": "soja texturizada",
      "min": 20,
      "max": 50
    },
    {
      "grupo": "Tofu",
      "patron": "tofu",
      "min": 100,
      "max": 300
    },
    {
      "grupo": "Jamón y fiambres",
      "patron": "jamon|fiambre|lonchas|taquitos|lomo embuchado",
      "min": 30,
      "max": 100
    },
    {
      "grupo": "Huevos",
      "patron": "huevo",
      "min": 1,
      "max": 3,
      "unidad": "ud"
    },
    {
      "grupo": "Legumbres en conserva",
      "patron": "(garbanzo|lenteja|alubia|legumbre).*(conserva|bote|cocid)",
      "min": 100,
      "max": 250
    },
    {
      "grupo": "Patata y tubérculos",
      "patron": "^(patata|boniato|batata)",
      "min": 130,
      "max": 400
    },
    {
      "grupo": "Arroz y pasta",
      "patron": "^(arroz|pasta|fideo|quinoa|cous|tallarin)",
      "min": 30,
      "max": 120
    },
    {
      "grupo": "Cereales de desayuno y avena",
      "patron": "avena|cereal|cornflakes|muesli|granola|crunchy",
      "min": 15,
      "max": 45
    },
    {
      "grupo": "Frutos secos y cacao",
      "patron": "almendra|nuez|nueces|anacardo|avellana|cacahuete|pistacho|frutos secos|cacao|semillas",
      "min": 7.5,
      "max": 30
    },
    {
      "grupo": "Fruta pequeña",
      "patron": "fresa|frutos rojos|kiwi|mandarina|ciruela",
      "min": 100,
      "max": 300
    },
    {
      "grupo": "Fruta grande",
      "patron": "platano|manzana|melon|pina|pera|naranja|mango|sandia|melocoton",
      "min": 150,
      "max": 300
    },
    {
      "grupo": "Aceite, mantequilla y grasas líquidas",
      "patron": "^(aceite|mantequilla|mayonesa)",
      "min": 5,
      "max": 20
    },
    {
      "grupo": "Leche",
      "patron": "leche",
      "min": 150,
      "max": 500,
      "unidad": "ml",
      "nota": "máximo 250 ml si es para el café"
    },
    {
      "grupo": "Yogur",
      "patron": "yogur|kefir|skyr",
      "min": 100,
      "max": 300
    },
    {
      "grupo": "Aguacate y guacamole",
      "patron": "aguacate|guacamole",
      "min": 25,
      "max": 100
    }
  ],
  "pendiente": "Aplicar el mismo criterio a todos los alimentos de la base de datos (Carlos lo pidió)."
}