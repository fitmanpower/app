// deno-lint-ignore-file
export default [
  {
    "titulo": "Tus datos",
    "intro": "¡Enhorabuena por haber empezado tu cambio! Esto no es un simple test inicial para conocerte: también quiero que te sirva como un ejercicio de autorreflexión que te ayudará a iniciar el cambio. Dedícale tiempo, así podré ayudarte mucho mejor. ¿Empezamos?",
    "preguntas": [
      {
        "id": "email",
        "texto": "Email",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "tel",
        "texto": "Tu número de teléfono (para que podamos crear tu grupo de seguimiento)",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "nombre",
        "texto": "Nombre y apellidos",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "sexo",
        "texto": "Sexo",
        "tipo": "radio",
        "opciones": [
          "Femenino",
          "Masculino"
        ],
        "obligatoria": true
      },
      {
        "id": "edad",
        "texto": "Edad",
        "tipo": "number",
        "obligatoria": true
      },
      {
        "id": "nac",
        "texto": "Fecha de nacimiento",
        "tipo": "date",
        "obligatoria": true
      },
      {
        "id": "afecta",
        "texto": "¿Te afecta conocer tu peso corporal o hablar sobre él?",
        "ayuda": "Es imprescindible que te sientas cómoda durante el programa, por eso si el peso te incomoda no es necesario que lo midamos. Este programa va más enfocado a sentirte bien que a perder peso.",
        "tipo": "radio",
        "opciones": [
          "Sí",
          "No"
        ],
        "obligatoria": true
      },
      {
        "id": "peso",
        "texto": "Peso (kg) (a ser posible en ayunas)",
        "ayuda": "El primer día es necesario para ver tu estado inicial y gasto energético.",
        "tipo": "number",
        "obligatoria": true
      },
      {
        "id": "altura",
        "texto": "Altura (cm)",
        "tipo": "number",
        "obligatoria": true
      }
    ]
  },
  {
    "titulo": "Evaluación psicológica",
    "intro": "Piensa con calma cada respuesta: te ayudará a tener claro tu porqué.",
    "preguntas": [
      {
        "id": "objetivo",
        "texto": "Marca cuál es tu objetivo PRIORITARIO",
        "tipo": "radio",
        "opciones": [
          "Pérdida de grasa",
          "Ganar masa muscular",
          "Mejorar mi salud y mi energía",
          "Mejorar mi relación con la comida"
        ],
        "obligatoria": true
      },
      {
        "id": "objetivoDef",
        "texto": "Define ese objetivo un poco más",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "evento",
        "texto": "¿Tienes un evento o fecha para lograrlo? En caso positivo, ¿cuándo?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "motivacion",
        "texto": "¿Qué te motivará a alcanzar tus metas?",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "obstaculos",
        "texto": "¿Qué obstáculos te encuentras para conseguirlo?",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "pensamientos",
        "texto": "Marca los pensamientos con los que te identifiques (si no te identificas con ninguno, marca «Ninguno»)",
        "tipo": "check",
        "opciones": [
          "Nunca he sido de hacer deporte",
          "Soy perezos@ y siempre abandono",
          "Necesito comer bastante, si no no me sacio",
          "Siento miedo a lesionarme cuando hago ejercicio",
          "Ninguno"
        ],
        "obligatoria": true
      },
      {
        "id": "fortalezas",
        "texto": "Piensa en todos los ámbitos de tu vida (si has aprendido idiomas, sacado una carrera, dejado de fumar...). ¿Cuáles dirías que son tus fortalezas? Podrás usarlas también en este proceso.",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "carta",
        "texto": "Escribe aquí la carta a tu peso corporal",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "convivencia",
        "texto": "Describe una por una a las personas con las que vives y cuál es su actitud o influencia ante tu cambio (si lo apoya, si colaboran, si están dispuestos a ajustar horarios, etc.)",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "estres",
        "texto": "Haz una lista de todo lo que te estresa o te frustra en tu día a día",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "dia",
        "texto": "Describe en detalle un día normal tuyo: ¿qué haces desde que te levantas hasta que te acuestas?",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "diaEj",
        "texto": "Ahora describe el mismo día, pero incluyendo un paseo de al menos 30 minutos y 30 minutos de ejercicio. ¿Qué eliminarás o reducirás de tu día para dedicar tiempo a ti?",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "relEj",
        "texto": "Marca aquello con lo que te identifiques en tu relación con el ejercicio físico",
        "tipo": "check",
        "opciones": [
          "No me gusta hacer ejercicio",
          "Solo he hecho ejercicio cuando quería perder peso",
          "Me gusta hacer ejercicio, pero me cuesta ser constante",
          "Hago ejercicio con regularidad",
          "Ninguno"
        ],
        "obligatoria": true
      },
      {
        "id": "gym",
        "texto": "Cuando piensas en ir a un gimnasio, ¿con cuáles de estos pensamientos te identificas?",
        "tipo": "check",
        "opciones": [
          "Me avergüenzo porque no se me da bien los ejercicios y pienso que podría hacer el ridículo",
          "Me da vergüenza ir con ropa deportiva o ajustada",
          "Me siento bien al hacer deporte e ir al gimnasio",
          "Ninguno"
        ],
        "obligatoria": true
      },
      {
        "id": "expEj",
        "texto": "Describe en mayor detalle tu experiencia con el ejercicio y cómo lo has vivido a lo largo de tu vida",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "trato",
        "texto": "En caso de que no estés siguiendo el plan de acción, ¿cómo quieres que me comporte?",
        "tipo": "radio",
        "opciones": [
          "Quiero que me recuerdes mis objetivos y me animes",
          "Quiero que seas directo y me exijas",
          "Prefiero que me des espacio y me escribas más adelante"
        ],
        "obligatoria": true
      }
    ]
  },
  {
    "titulo": "Estilo de vida",
    "intro": "Así podremos adaptar el plan a tu día a día.",
    "preguntas": [
      {
        "id": "trabajo",
        "texto": "¿De qué trabajas? Cuenta un poco en qué consiste",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "horas",
        "texto": "¿Cuántas horas, de media, trabajas a la semana?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "horarios",
        "texto": "¿Cuáles son tus horarios de trabajo?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "actividades",
        "texto": "¿Qué otras actividades haces durante el día y durante la noche?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "pasos",
        "texto": "¿Cuántos pasos, de media, das al día?",
        "tipo": "radio",
        "opciones": [
          "Menos de 5.000",
          "Entre 5.000 y 9.000",
          "Entre 9.000 y 12.000",
          "Más de 12.000",
          "No lo sé, pero mi trabajo es casi todo el rato de pie y en movimiento (enfermera, repartidor...)",
          "No lo sé, pero mi trabajo es sedentario en oficina o desde casa"
        ],
        "obligatoria": true
      }
    ]
  },
  {
    "titulo": "Alimentación y conductas",
    "intro": "No hay respuestas buenas ni malas: cuanto más sincera seas, mejor te podré ayudar.",
    "preguntas": [
      {
        "id": "dietas",
        "texto": "¿Realizas o has realizado algún tipo de dieta? ¿Cómo eran?",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "facil",
        "texto": "Si la respuesta anterior es afirmativa, ¿qué es lo que te ha resultado más fácil a la hora de seguirla?",
        "tipo": "area",
        "obligatoria": true,
        "ayuda": "Si no aplica, escribe «No»."
      },
      {
        "id": "dificil",
        "texto": "¿Y lo más difícil?",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "tca",
        "texto": "¿Crees que podrías tener o has tenido en el pasado algún trastorno de la conducta alimentaria?",
        "tipo": "radio",
        "opciones": [
          "No",
          "Sí",
          "No estoy segura"
        ],
        "obligatoria": true
      },
      {
        "id": "situaciones",
        "texto": "Indica las situaciones con las que te identifiques",
        "tipo": "check",
        "opciones": [
          "Si tengo un dulce o un alimento poco saludable delante, me cuesta no picar algo, aunque NO ARRASO",
          "A veces picoteo un poco fuera de los horarios de comida por estrés, aburrimiento, ansiedad...",
          "A veces como grandes cantidades de comida a escondidas o en compañía, pero siento que no puedo parar. Entro como en trance",
          "A veces salgo a comer o como de más en casa, pero no porque me cueste controlarme sino por decisión propia",
          "Ninguno"
        ],
        "obligatoria": true
      },
      {
        "id": "frecuencia",
        "texto": "Si has marcado la última, ¿con qué frecuencia te sucede?",
        "tipo": "radio",
        "opciones": [
          "No me pasa",
          "Menos de una vez por semana",
          "1 o 2 veces por semana",
          "3 o más veces por semana"
        ],
        "obligatoria": true
      },
      {
        "id": "despues",
        "texto": "En caso de tener un episodio de descontrol o un evento en el que comes más de lo que te habría gustado, ¿cómo actúas después?",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "obstComida",
        "texto": "Marca aquellos obstáculos que puedas encontrarte con la comida",
        "tipo": "check",
        "opciones": [
          "Como sano, pero me pierde el fin de semana y los eventos sociales",
          "Tengo resistencia a pesar la comida porque pienso que me quedaré con hambre o que perderé mucho tiempo",
          "No tengo tiempo para cocinar",
          "Como fuera de casa a menudo",
          "Ninguno"
        ],
        "obligatoria": true
      },
      {
        "id": "comidas",
        "texto": "¿Cuántas veces al día te gustaría comer por comodidad?",
        "tipo": "radio",
        "opciones": [
          "3",
          "4",
          "5"
        ],
        "obligatoria": true
      },
      {
        "id": "horasComida",
        "texto": "¿A qué horas del día te gustaría comer?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "donde",
        "texto": "¿Dónde realizas esas comidas y cómo? Indícalo para cada comida",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "popStop",
        "texto": "¿Hay algún alimento que «cuando haces pop, ya no hay stop»? ¿Cuál?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "alergia",
        "texto": "¿Tienes alguna alergia, intolerancia o alguna condición especial de alimentación? ¿Cuál?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "medicacion",
        "texto": "¿Tomas medicación? ¿Cuál?",
        "tipo": "text",
        "obligatoria": true
      }
    ]
  },
  {
    "titulo": "Tus alimentos",
    "intro": "Con esto tu menú tendrá lo que te gusta y nada de lo que no.",
    "preguntas": [
      {
        "id": "desayunoFav",
        "texto": "Si sueles desayunar todos los días algo parecido, descríbelo aquí",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "leche",
        "texto": "¿Tomas leche en el desayuno? ¿Cuánta y de qué tipo?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "platosFav",
        "texto": "Escribe algunos platos que sean indispensables en tu semana",
        "tipo": "area",
        "obligatoria": true
      },
      {
        "id": "indispensable",
        "texto": "¿Hay algún ALIMENTO que sea indispensable en tu día a día?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "noQuiere",
        "texto": "Indica los alimentos que NO quieras incluir en tu alimentación (por intolerancias, alergias o porque no te gusten)",
        "ayuda": "Sepáralos con comas.",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "fPdes",
        "texto": "Marca los alimentos con PROTEÍNA que te gustaría incluir en tu DESAYUNO y SNACKS",
        "tipo": "foods",
        "grupo": "P",
        "obligatoria": true
      },
      {
        "id": "fCdes",
        "texto": "Marca las fuentes de HIDRATOS DE CARBONO que te gustaría incluir en tu DESAYUNO y SNACKS",
        "tipo": "foods",
        "grupo": "C",
        "obligatoria": true
      },
      {
        "id": "fGdes",
        "texto": "Marca las fuentes de GRASA que te gustaría incluir en tu DESAYUNO y SNACKS",
        "tipo": "foods",
        "grupo": "G",
        "obligatoria": true
      },
      {
        "id": "fPcom",
        "texto": "Marca los alimentos PROTEICOS que sueles consumir en la COMIDA y CENA",
        "tipo": "foods",
        "grupo": "P",
        "obligatoria": true
      },
      {
        "id": "fCcom",
        "texto": "Marca las fuentes de HIDRATOS DE CARBONO que sueles incluir en tu COMIDA y CENA",
        "tipo": "foods",
        "grupo": "C",
        "obligatoria": true
      },
      {
        "id": "fGcom",
        "texto": "Marca las fuentes de GRASA que te gustaría incluir en tu COMIDA y CENA",
        "tipo": "foods",
        "grupo": "G",
        "obligatoria": true
      }
    ]
  },
  {
    "titulo": "Evaluación física y de ejercicio",
    "intro": "Último paso: así adaptamos tu entrenamiento.",
    "preguntas": [
      {
        "id": "dolor",
        "texto": "¿Tienes algún tipo de dolor en las articulaciones o los músculos al hacer ejercicio?",
        "tipo": "radio",
        "opciones": [
          "Sí",
          "No"
        ],
        "obligatoria": true
      },
      {
        "id": "dolorDesc",
        "texto": "Si has marcado que sí, descríbelo",
        "tipo": "text",
        "obligatoria": true,
        "ayuda": "Si no aplica, escribe «No»."
      },
      {
        "id": "contra",
        "texto": "¿Tienes contraindicaciones para el ejercicio que te haya comunicado un profesional sanitario?",
        "tipo": "radio",
        "opciones": [
          "Sí",
          "No"
        ],
        "obligatoria": true
      },
      {
        "id": "contraDesc",
        "texto": "Describe tus contraindicaciones si existen",
        "tipo": "text",
        "obligatoria": true,
        "ayuda": "Si no aplica, escribe «No»."
      },
      {
        "id": "extra",
        "texto": "¿Estás realizando o te gustaría realizar algún ejercicio extra al entrenamiento de fuerza del programa? ¿Cuál?",
        "tipo": "text",
        "obligatoria": true
      },
      {
        "id": "dondeEntrena",
        "texto": "¿Cómo te resultaría más fácil cumplir con los entrenamientos?",
        "tipo": "radio",
        "opciones": [
          "En casa",
          "En gimnasio"
        ],
        "obligatoria": true
      },
      {
        "id": "equipo",
        "texto": "¿Qué equipamiento del siguiente tienes en casa?",
        "tipo": "check",
        "opciones": [
          "Gomas elásticas",
          "Mancuernas",
          "Kettlebell",
          "Banco",
          "Rack",
          "Nada"
        ],
        "obligatoria": true
      }
    ]
  }
]