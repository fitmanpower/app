// deno-lint-ignore-file
export default [
 {
  "titulo": "Sobre ti",
  "preguntas": [
   {
    "id": "nombre",
    "tipo": "text",
    "texto": "Nombre y apellidos",
    "obligatoria": true,
    "contacto": true
   },
   {
    "id": "email",
    "tipo": "text",
    "texto": "Tu email",
    "obligatoria": true,
    "contacto": true
   },
   {
    "id": "tel",
    "tipo": "text",
    "texto": "Tu teléfono",
    "obligatoria": true,
    "contacto": true
   },
   {
    "id": "sexo",
    "tipo": "radio",
    "texto": "Sexo",
    "obligatoria": true,
    "opciones": [
     "Femenino",
     "Masculino"
    ]
   },
   {
    "id": "nac",
    "tipo": "date",
    "texto": "¿Cuándo naciste?",
    "obligatoria": true
   },
   {
    "id": "altura",
    "tipo": "number",
    "texto": "¿Cuánto mides?",
    "obligatoria": true,
    "unidad": "cm",
    "min": 120,
    "max": 230
   },
   {
    "id": "peso",
    "tipo": "number",
    "texto": "¿Cuánto pesas?",
    "obligatoria": true,
    "ayuda": "Si puedes, mídelo en ayunas. Sirve para calcular tu menú.",
    "unidad": "kg",
    "min": 30,
    "max": 350,
    "noDecir": {
     "id": "afecta",
     "texto": "Prefiero no hablar de mi peso"
    }
   }
  ]
 },
 {
  "titulo": "Tu objetivo",
  "preguntas": [
   {
    "id": "objetivo",
    "tipo": "radio",
    "texto": "¿Cuál es tu objetivo principal?",
    "obligatoria": true,
    "opciones": [
     "Pérdida de grasa",
     "Ganar masa muscular",
     "Mejorar mi salud y mi energía",
     "Mejorar mi relación con la comida"
    ]
   },
   {
    "id": "objetivoDef",
    "tipo": "area",
    "texto": "¿Qué te gustaría conseguir y por qué ahora?",
    "obligatoria": true,
    "ayuda": "Si tienes una fecha o un evento en mente, cuéntalo también.",
    "audio": true
   },
   {
    "id": "frenos",
    "tipo": "check",
    "texto": "¿Qué te ha frenado otras veces?",
    "obligatoria": true,
    "ayuda": "Marca todas las que quieras.",
    "opciones": [
     "La falta de tiempo",
     "Me quedo con hambre",
     "Los fines de semana y los eventos",
     "La ansiedad o el estrés",
     "Me cuesta ser constante",
     "Como fuera a menudo",
     "Pesar la comida",
     "El miedo a lesionarme",
     "No me gusta el ejercicio"
    ],
    "ninguna": "Nada de esto",
    "otro": "Otra cosa"
   },
   {
    "id": "trato",
    "tipo": "radio",
    "texto": "Si un día no cumples, ¿cómo quieres que te tratemos?",
    "obligatoria": true,
    "opciones": [
     "Quiero que me recuerdes mis objetivos y me animes",
     "Quiero que seas directo y me exijas",
     "Prefiero que me des espacio y me escribas más adelante"
    ]
   }
  ]
 },
 {
  "titulo": "Tu día a día",
  "preguntas": [
   {
    "id": "trabajo",
    "tipo": "radio",
    "texto": "¿Cómo es tu trabajo?",
    "obligatoria": true,
    "opciones": [
     "Casi todo el día sentado",
     "De pie o en movimiento",
     "A turnos",
     "Ahora no trabajo"
    ]
   },
   {
    "id": "pasos",
    "tipo": "radio",
    "texto": "¿Cuántos pasos das al día, más o menos?",
    "obligatoria": true,
    "opciones": [
     "Menos de 5.000",
     "Entre 5.000 y 9.000",
     "Entre 9.000 y 12.000",
     "Más de 12.000",
     "No lo sé, pero mi trabajo es casi todo el rato de pie y en movimiento (enfermera, repartidor...)",
     "No lo sé, pero mi trabajo es sedentario en oficina o desde casa"
    ]
   },
   {
    "id": "cuando",
    "tipo": "radio",
    "texto": "¿Cuándo te viene mejor entrenar?",
    "obligatoria": true,
    "opciones": [
     "Por la mañana",
     "A mediodía",
     "Por la tarde o la noche",
     "Cambia cada semana"
    ]
   },
   {
    "id": "convivencia",
    "tipo": "area",
    "texto": "¿Con quién vives y cómo influye en tu cambio?",
    "obligatoria": true,
    "ayuda": "Por ejemplo, si te apoyan o si comerían lo mismo que tú.",
    "audio": true
   },
   {
    "id": "estres",
    "tipo": "area",
    "texto": "¿Qué te estresa o te frustra en tu día a día?",
    "obligatoria": true,
    "audio": true
   },
   {
    "id": "diaEj",
    "tipo": "area",
    "texto": "¿Cómo sería tu día con un paseo de 30 minutos y 30 minutos de ejercicio?",
    "obligatoria": true,
    "ayuda": "¿Qué quitarías o reducirías para tener ese rato para ti?",
    "audio": true
   }
  ]
 },
 {
  "titulo": "Tu comida",
  "preguntas": [
   {
    "id": "comidas",
    "tipo": "comidas",
    "texto": "¿Cuántas veces quieres comer al día?",
    "obligatoria": true,
    "opciones": [
     "3",
     "4",
     "5"
    ]
   },
   {
    "id": "donde",
    "tipo": "check",
    "texto": "¿Dónde sueles comer?",
    "obligatoria": true,
    "opciones": [
     "En casa",
     "De táper",
     "Fuera, en bares o restaurantes"
    ]
   },
   {
    "id": "alergia",
    "tipo": "check",
    "texto": "¿Tienes alguna alergia o intolerancia?",
    "obligatoria": true,
    "opciones": [
     "Lactosa",
     "Gluten",
     "Frutos secos",
     "Marisco",
     "Huevo",
     "Pescado",
     "Soja"
    ],
    "ninguna": "Ninguna",
    "otro": "Otra",
    "enTexto": true
   },
   {
    "id": "noQuiere",
    "tipo": "quitar",
    "texto": "¿Qué alimentos no quieres en tu menú?",
    "ayuda": "Toca los que quieras quitar. Si comes de todo, sigue.",
    "otro": "¿Quitarías algo más?",
    "grupos": [
     {
      "t": "Proteína",
      "o": [
       "Pollo",
       "Pavo",
       "Ternera",
       "Cerdo",
       "Jamón",
       "Huevo",
       "Atún",
       "Salmón",
       "Merluza",
       "Gambas",
       "Yogur",
       "Queso",
       "Leche",
       "Tofu"
      ]
     },
     {
      "t": "Hidratos",
      "o": [
       "Arroz",
       "Pasta",
       "Patata",
       "Boniato",
       "Pan",
       "Avena",
       "Quinoa",
       "Garbanzos",
       "Lentejas",
       "Alubias"
      ]
     },
     {
      "t": "Fruta",
      "o": [
       "Plátano",
       "Manzana",
       "Fresa",
       "Kiwi",
       "Naranja"
      ]
     },
     {
      "t": "Verdura",
      "o": [
       "Tomate",
       "Lechuga",
       "Cebolla",
       "Ajo",
       "Pimiento",
       "Calabacín",
       "Berenjena",
       "Brócoli",
       "Coliflor",
       "Espinacas",
       "Champiñones",
       "Zanahoria",
       "Pepino"
      ]
     },
     {
      "t": "Grasas",
      "o": [
       "Aceite",
       "Aguacate",
       "Almendra",
       "Nueces",
       "Cacahuete",
       "Aceitunas",
       "Chocolate"
      ]
     }
    ]
   },
   {
    "id": "desayunoFav",
    "tipo": "area",
    "texto": "¿Qué sueles desayunar y qué platos no quieres perder?",
    "obligatoria": true,
    "audio": true
   },
   {
    "id": "situaciones",
    "tipo": "check",
    "texto": "¿Con qué te identificas al comer?",
    "obligatoria": true,
    "ayuda": "No hay respuestas buenas ni malas. Marca todas las que quieras.",
    "opciones": [
     "Si tengo un dulce o un alimento poco saludable delante, me cuesta no picar algo, aunque NO ARRASO",
     "A veces picoteo un poco fuera de los horarios de comida por estrés, aburrimiento, ansiedad...",
     "A veces como grandes cantidades de comida a escondidas o en compañía, pero siento que no puedo parar. Entro como en trance",
     "A veces salgo a comer o como de más en casa, pero no porque me cueste controlarme sino por decisión propia"
    ],
    "ninguna": "Ninguno"
   },
   {
    "id": "frecuencia",
    "tipo": "radio",
    "texto": "¿Cada cuánto sientes que no puedes parar de comer?",
    "obligatoria": true,
    "si": {
     "id": "situaciones",
     "es": "A veces como grandes cantidades de comida a escondidas o en compañía, pero siento que no puedo parar. Entro como en trance"
    },
    "opciones": [
     "Menos de una vez por semana",
     "1 o 2 veces por semana",
     "3 o más veces por semana"
    ]
   },
   {
    "id": "popStop",
    "tipo": "text",
    "texto": "¿Hay algún alimento con el que te cueste parar?"
   },
   {
    "id": "tca",
    "tipo": "radio",
    "texto": "¿Has tenido o crees que tienes un trastorno alimentario?",
    "obligatoria": true,
    "ayuda": "Nos ayuda a cuidarte mejor. Solo lo ve tu equipo.",
    "opciones": [
     "No",
     "Sí",
     "No lo sé"
    ]
   }
  ]
 },
 {
  "titulo": "Salud y entrenamiento",
  "preguntas": [
   {
    "id": "medicacion",
    "tipo": "siNo",
    "texto": "¿Tomas alguna medicación?",
    "obligatoria": true,
    "detalle": "¿Cuál?"
   },
   {
    "id": "dolorDesc",
    "tipo": "siNo",
    "texto": "¿Tienes algún dolor, una lesión o algo que un médico te haya prohibido?",
    "obligatoria": true,
    "detalle": "Cuéntanos qué"
   },
   {
    "id": "dondeEntrena",
    "tipo": "radio",
    "texto": "¿Dónde vas a entrenar?",
    "obligatoria": true,
    "opciones": [
     "En casa",
     "En gimnasio"
    ]
   },
   {
    "id": "equipo",
    "tipo": "check",
    "texto": "¿Qué material tienes en casa?",
    "obligatoria": true,
    "si": {
     "id": "dondeEntrena",
     "es": "En casa"
    },
    "opciones": [
     "Gomas elásticas",
     "Mancuernas",
     "Kettlebell",
     "Banco",
     "Rack"
    ],
    "ninguna": "Nada"
   },
   {
    "id": "expEj",
    "tipo": "radio",
    "texto": "¿Qué experiencia tienes con el ejercicio?",
    "obligatoria": true,
    "opciones": [
     "Nunca he entrenado",
     "He entrenado a temporadas",
     "Entreno con regularidad"
    ]
   },
   {
    "id": "extra",
    "tipo": "text",
    "texto": "¿Haces ya algún deporte? ¿Cuál?"
   }
  ]
 },
 {
  "titulo": "Para terminar",
  "preguntas": [
   {
    "id": "carta",
    "tipo": "area",
    "texto": "Escribe una carta a tu peso corporal",
    "obligatoria": true,
    "ayuda": "Háblale como si fuera una persona: qué has vivido con él, qué le agradeces, qué te ha hecho sufrir y qué quieres que cambie a partir de ahora.",
    "audio": true,
    "si": {
     "id": "afecta",
     "no": "Sí"
    }
   }
  ]
 }
]
