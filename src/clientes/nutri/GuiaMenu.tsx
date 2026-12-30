// Textos fijos que acompañan al menú impreso: instrucciones, equivalencias y preguntas frecuentes.
// Son los del documento de entrega de FITMANPOWER (Carlos, 30-dic). «sinCantidades»: a quien no ve gramos no se le pide pesar.

const Barra = ({ children }: { children: React.ReactNode }) => <h2 className="ip-barra1">{children}</h2>;
const Sub = ({ children }: { children: React.ReactNode }) => <h3 className="ip-barra2">{children}</h3>;
const Paso = ({ children }: { children: React.ReactNode }) => <h4 className="ip-paso">{children}</h4>;
const Fila = ({ xs, clase = "" }: { xs: string[]; clase?: string }) => <div className={"ip-lista " + clase}>{xs.map((x) => <span key={x}>{x}</span>)}</div>;

export function Instrucciones({ sinCantidades }: { sinCantidades?: boolean }) {
  return <>
    <Barra>Instrucciones</Barra>
    <ol className="ip-num">
      {!sinCantidades && <li>Todos los alimentos <b>se pesan en crudo</b> salvo que el nombre indique lo contrario (ejemplo: legumbres en conserva).</li>}
      <li>Puedes <b>elegir en cada comida la opción que quieras</b>. Por ejemplo: opción 2 de desayuno con opción 5 de comida, opción 7 de cena y opción 2 de merienda.</li>
      <li><b>Puedes repetir opciones</b> tantas veces como quieras en la semana (por ejemplo, desayunar todos los días igual).</li>
      <li>Puedes añadir <b>café e infusiones o gelatina sin calorías tantas veces como quieras</b> a lo largo del día si no añades azúcar ni leche.</li>
      {!sinCantidades && <li>Debes <b>respetar las cantidades</b> y no añadir ningún alimento extra (en las siguientes páginas se explica cómo realizar cambios en el menú).</li>}
      <li>Salvo en alimentos más procesados (por ejemplo, fritada), <b>la marca del alimento no es relevante</b>.</li>
      <li>Los vegetales son cantidad libre. El <b>salmorejo y el gazpacho no se consideran vegetales libres</b>.</li>
      <li>Aunque se indican <b>vegetales</b> concretos, puedes sustituirlos por los que te gusten.</li>
    </ol>
    <Barra>Recomendaciones</Barra>
    <ol className="ip-num">
      <li>{sinCantidades ? <>En cada plato con vegetales, <b>pon una buena cantidad</b>.</> : <>En cada plato con vegetales, asegúrate de que incluyes <b>150 g de vegetales como mínimo</b>.</>}</li>
      <li>Los frutos secos serán crudos o tostados sin sal.</li>
      <li>Opciones de legumbres en conserva: garbanzos, alubias, lentejas.</li>
      {!sinCantidades && <li>No tienes que ser perfecta con las cantidades, pero si quieres conseguir resultados debes pesarlo todo, especialmente al principio, para tener una idea de tus raciones.</li>}
      <li>Incluye, como mínimo, una pieza de fruta al día.</li>
    </ol>
    {!sinCantidades && <>
      <Barra>Cambios y equivalencias de alimentos</Barra>
      <Sub>Frutas</Sub>
      <p className="ip-centro">Las raciones de fruta que se indican son válidas para todas las frutas con algunas excepciones:</p>
      <p className="ip-centro"><b>Come la MITAD de lo indicado para las siguientes frutas:</b></p>
      <Fila xs={["🍌 Plátano/Banana", "Chirimoyas", "Higos"]} />
      <p className="ip-centro"><b>Come EL DOBLE de lo indicado para las siguientes frutas:</b></p>
      <Fila xs={["🍓 Fresas", "Frambuesas", "🍉 Sandía y melón"]} />
      <p className="ip-centro"><b>NO cuentan como fruta:</b></p>
      <Fila xs={["🥥 Coco", "🥑 Aguacate"]} />
      <p className="ip-centro">Frutas de un tamaño medio como una manzana pesan 200 g aproximadamente. Las más pequeñas, como el plátano o el kiwi, unos 100 g.</p>
    </>}
  </>;
}

type Alimento = [nombre: string, cantidad: string, medida?: string];
const SIMPLES: [string, Alimento[]][] = [
  ["Proteínas", [
    ["Pechuga de pollo/Pavo/Lomo de cerdo/Ternera magra", "85 g", "La palma de tu mano"], ["Atún claro al natural (Hacendado)", "120 g", "Peso de lata en envase"], ["Pescado blanco/Calamares", "130 g", "Palma de tu mano"],
    ["Queso fresco batido", "215 g", "Medio bote"], ["Queso Cottage Light (Aldi)", "150 g", "3/4 del bote"], ["Whey protein", "25 g", "1 cacito"], ["Clara de huevo (Mercadona)", "205 g", "Vaso pequeño"],
    ["Pavo en lonchas (Aldi)", "135 g", "3/4 del paquete"], ["Jamón cocido natural (Hacendado, Casa Tarradellas)", "100 g", "Medio paquete"], ["Yogur + Proteínas (Hacendado)", "175 g", "1/3 del paquete"],
    ["Yogur oveja desnatado (Aldi)", "280 g", "3/4 del envase"], ["Leche de soja calcio (Hacendado)", "665 ml", "2 vasos (sin azúcar)"], ["Hamburguesa de pavo o pollo (menos de 6 g de grasa/100 g)", "95 g"],
  ]],
  ["Hidratos de carbono", [
    ["Fruta", "200 g"], ["Patata", "130 g", "1 ud pequeña"], ["Tallarines de arroz", "30 g"], ["Pasta", "30 g", "1 puñadito"], ["Arroz/Pasta/Quinoa/Cous cous", "30 g", "3 cucharas soperas"], ["Pan blanco", "40 g"], ["Pan integral", "45 g"],
    ["Tortillas de trigo fajitas (36 g) Hacendado", "1 ud"], ["Pan Wasa fibre", "4 ud"], ["Boniato/Batata", "115 g"], ["Yuca", "80 g"], ["Maíz de lata", "170 g", "3/4 de lata"], ["Maíz crudo para palomitas (Hacendado)", "30 g", "3 cucharas soperas"],
    ["Tortitas de arroz (Hacendado)", "3 ud"], ["Bulgur", "30 g", "3 cucharas soperas"], ["Tortitas de maíz", "27 g", "3 ud"], ["Avena/Cornflakes sin azúcar/Weetabix/Crunchy de avena", "25 g", "2,5 cucharas soperas"],
  ]],
  ["Grasas", [
    ["Queso (genérico)", "25 g", "2 cuñas pequeñas"], ["Frutos secos o cacao 85 % o superior", "15 g"], ["Aguacate/Guacamole", "50 g"], ["Aceite de oliva", "10 g", "1 cucharada sopera"], ["Mantequilla", "15 g", "1 cucharada de postre"], ["Aceitunas", "70 g"],
    ["Gazpacho", "130 ml", "Medio vaso"], ["Salmorejo", "120 g", "Medio vaso"], ["Salmorejo sin pan (Aldi)", "150 g", "Medio vaso"], ["Crema de cacahuetes", "15 g"], ["Leche de almendras Zero (Hacendado)", "645 g", "2 vasos grandes"],
  ]],
];
const MIXTOS: [string, Alimento[]][] = [
  ["Proteínas + hidratos de carbono", [
    ["Legumbres en conserva", "210 g", "Medio paquete grande o uno pequeño"], ["Leche desnatada", "590 g", "2 vasos"], ["Soja texturizada (Hacendado)", "65 g"], ["Yogur natural desnatado", "530 g", "4 uds"], ["Yogur Proteína (pequeño, Hacendado)", "3 ud"],
    ["Batido de proteína (Hacendado)", "385 ml", "Ver recipiente"], ["Mousse Proteína Vainilla (Hacendado)", "280 g", "Ver recipiente"], ["Mousse Chocolate Proteína (Hacendado)", "270 g", "Ver recipiente"], ["Pasta de lentejas (Hacendado)", "65 g"], ["Levadura nutricional SaludViva", "50 g"], ["Flan proteico (Carrefour)", "2 ud"],
  ]],
  ["Proteínas + grasas", [
    ["Huevo grande", "2 ud"], ["Salmón/Salmón ahumado", "100 g", "1 rodaja"], ["Dorada", "150 g", "Palma de mano y media"], ["Caballa", "100 g"], ["Caballa del sur en aceite de oliva (escurrida)", "1 ud"], ["Emperador", "130 g", "Palma de mano"], ["Hamburguesa grasa (6-15 g de grasa por 100 g)", "100 g", "Unidad pequeña"],
    ["Tofu firme (Hacendado)", "180 g", "Medio paquete"], ["Salmonete", "225 g", "2 uds"], ["Hígado", "160 g", "3-4 filetitos"], ["Jamón serrano (Hacendado, Incarlopsa)", "85 g"], ["Sardina", "125 g", "1 o 2 uds"], ["Yogur Alpro de coco (Hacendado, Aldi)", "385 g", "Ver recipiente"], ["Cacahuete en polvo (Hacendado)", "50 g"],
    ["Muslo de pollo", "160 g", "Sin contar hueso"], ["Hamburguesa de pavo con espinacas", "155 g", "Ver recipiente"], ["Yogur de soja (Hacendado)", "5 ud"], ["Carne picada pollo y pavo (Hacendado)", "150 g"], ["Carne picada vacuno y cerdo (Lidl)", "110 g"],
  ]],
  ["Hidratos de carbono + grasas", [
    ["Fritada (Hacendado)", "235 g", "Medio paquete"], ["Leche entera", "195 g", "1 vaso"], ["Leche semidesnatada", "455 ml", "2 vasos"], ["Yogur natural entero", "365 g", "3 yogures"], ["Bebida de avena sin azúcar (Hacendado)", "540 ml", "2 vasos"], ["Bebida de avellanas", "685 ml", "3 vasos"], ["Muesli sin azúcar (Hacendado)", "50 g"],
    ["Pan de centeno 50 % (Hacendado)", "1 ud"], ["Kéfir", "340 g", "Ver recipiente"], ["Tomate frito con aceite de oliva", "265 g"], ["Yogur de avena Alpro", "435 g", "Ver recipiente"], ["Leche de soja con azúcar (Carrefour)", "470 ml", "2 vasos"], ["Pan sin gluten (Hacendado)", "3 ud"], ["Hummus", "120 g"],
    ["Leche de almendras", "315 g", "1 vaso grande"], ["Leche soja vainilla (Hacendado)", "420 ml", "2 vasos pequeños"], ["Philadelphia", "40 g"],
  ]],
];

const Tabla = ({ cols }: { cols: [string, Alimento[]][] }) => (
  <div className="ip-equi">{cols.map(([t, xs]) => (
    <section key={t}><h4>{t}</h4><ul>{xs.map(([n, q, m]) => <li key={n}><span>{n}{m && <small>{m}</small>}</span><b>{q}</b></li>)}</ul></section>))}
  </div>
);

export function Equivalencias() {
  return <>
    <Barra>Cambios y equivalencias de alimentos</Barra>
    <Sub>De crudo a cocinado</Sub>
    <div className="ip-crudo">
      {[["30 g de legumbres", "105 g de legumbres cocidas o en conserva", "x3,5"], ["30 g de arroz", "90 g de arroz cocido", "x3"], ["30 g de pasta", "60 g de pasta cocida", "x2"]].map(([a, b, c]) => <p key={a}><span>{a}</span><span>= {b}</span><b>{c}</b></p>)}
    </div>
    <p>Las bolsas de arroz congelado de Mercadona equivalen a 60 g de arroz crudo cada bolsita.</p>
    <Sub>Entre alimentos</Sub>
    <p>Puedes sustituir los alimentos de estas tablas por los del mismo tipo, siempre respetando las cantidades que tienen al lado. Por ejemplo, en proteínas podrías cambiar 85 g de pollo por 120 g de atún claro al natural. Si tuvieras el doble de pollo, podrías cambiarlo por el doble de atún o por una ración de atún y otra de otro alimento (170 g de pollo = 215 g de queso batido + 120 g de atún).</p>
    <p>Las medidas caseras son una aproximación y pueden variar mucho. <b>Te recomiendo que peses los alimentos</b> para tener los mejores resultados.</p>
    <Tabla cols={SIMPLES} />
    <p>En la siguiente tabla, cada cantidad equivale a una ración de cada macronutriente. Puedes cambiar estos alimentos por cualquiera de su columna o por 2 alimentos de la tabla de arriba: 210 g de legumbres por 85 g de pechuga de pollo y 130 g de patata.</p>
    <Tabla cols={MIXTOS} />
    <p>Si necesitas hacer otros cambios: <b>fitmanpower.com/equivalencias</b> o la hoja de cálculo <b>fitmanpower.com/cambios</b></p>
  </>;
}

export function Preguntas() {
  return <>
    <Barra>Preguntas frecuentes</Barra>
    <Sub>¿Qué alimentos puedo incluir sin contar?</Sub>
    <p>En general, puedes incluir casi cualquier alimento que tenga cero o muy pocas calorías. En el caso de los vegetales es obligatorio incluirlos y no se incluirán en esta lista. Algunos de los alimentos que más se consumen y no hay que contar son:</p>
    <Fila xs={["Café", "Infusiones", "Gelatina sin kcal", "Pepinillos"]} />
    <Sub>¿Puedo comer pucheros y platos de cuchara?</Sub>
    <p>Sí, pero al ser platos en los que es más difícil estimar la cantidad de cada ingrediente, te recomiendo que no lo hagas al principio hasta que tengas cierta experiencia estimando cantidades, o que al menos no lo hagas de forma muy frecuente.</p>
    <p>La forma más fácil de hacerlo es multiplicando las raciones que tienes en tu menú por un número entero. Por ejemplo, si vas a cocinar para 3 personas puedes echar 5 veces lo que te corresponde a ti. Después divide el total en 5 raciones y quédate una para ti (es mejor que sobre algo por si los demás quieren más).</p>
    <Sub>¿No hay comidas libres?</Sub>
    <p>Eres libre en todo lo que decides comer y no pasa nada por que salgas a comer algo diferente de vez en cuando, salirte del plan es parte del plan y no vas a poder hacer todo perfecto. Sea como sea, para ver resultados, lo adecuado sería <b>que no haya más de 2 comidas a la semana en las que te salgas de los alimentos y cantidades del menú</b>.</p>
    <Sub>¿Si me he pasado, tengo que compensar?</Sub>
    <p>No, nunca deberías compensar por pensar que has comido mucho. Si llegas a la cena y no tienes hambre, no pasa nada porque ese día no comas o comas menos, pero si tienes hambre, come.</p>
    <p>Todo lo que vas a conseguir compensando es generarte más hambre y ansiedad a futuro y aumentar las posibilidades de volver a pasarte. La clave es volver a tu plan lo antes posible, porque salirse del plan es parte del plan, pero no tienes que compensar esas salidas.</p>
    <Sub>Voy a pasar varios días de viaje, ¿qué hago?</Sub>
    <p>Lo primero, que no cunda el pánico: unos días de viaje son solo un granito de arena en un cambio que debe ser para toda la vida. Lo segundo, disfruta del viaje. Lo tercero, muévete todo lo que puedas: si vas a ver una ciudad, hazlo a pie. Por último, puedes aplicar la guía para comer fuera de la página siguiente.</p>
  </>;
}

export function ComerFuera() {
  return <>
    <Barra>¿Qué hago cuando coma fuera?</Barra>
    <p>La comida es mucho más que nutrientes, nos permite socializar y probar experiencias nuevas. Y yo quiero que sigas disfrutando de ello sin culpa pero, para ver los mejores resultados posibles, es importante que tengas algunas consideraciones en cuenta.</p>
    <p>No siempre vas a poder aplicar todas estas recomendaciones, y no pasa absolutamente nada. Incluso habrá veces que te apetezca salir a comer simplemente para disfrutar y podrás hacerlo, pero siempre quédate con que <b>no se trata de hacerlo perfecto, sino de hacerlo lo mejor posible durante todo el tiempo posible</b>. Si sales con más frecuencia, será necesario que seas más estricta con las recomendaciones que si es algo esporádico.</p>
    <Paso>Paso 1: responsabilízate del lugar y la frecuencia de tus salidas</Paso>
    <p>No siempre que alguien te invite a comer fuera tienes que hacerlo. Tú eres la dueña de tu vida y, si estás comprometida con tu objetivo, puedes proponer otros planes o lugares en los que sea más probable encontrar opciones saludables:</p>
    <div className="ip-sitios si"><b>Más probable elegir opciones saludables</b><Fila xs={["Poké", "Noodles y wok vegetales", "Restaurantes de carne (priorizar opciones magras)", "Restaurantes de pescado (no frito)", "Restaurantes «healthy»"]} /></div>
    <div className="ip-sitios no"><b>Menos probable elegir opciones saludables</b><Fila xs={["Pizzería", "Hamburguesería", "Comida rápida sin opciones saludables", "Buffet libre", "Comida china (salvo woks vegetales)"]} /></div>
    <Paso>Paso 2: revisa el menú antes y ve con la decisión tomada si es posible</Paso>
    <p>Si vas a esperar a que pidan otros, acabarás sintiendo la presión del grupo y probablemente no elijas de forma consciente. Si vas con una decisión tomada será mucho más probable que sea una BUENA decisión.</p>
    <Paso>Paso 3: si no quieres comer pan, pide que se lo lleven</Paso>
    <p>Si vas a pedir una fuente de hidratos de carbono más adelante, lo más probable es que no necesites comer pan. No pasa nada si un día quieres comerlo, pero si quieres ser tú (y no tu instinto) quien tome la decisión, la forma más fácil es pedirle al camarero que se lleve tu pan cuando lo traiga. Todos sabemos que cuando lo tenemos en el plato es muy difícil no comerlo mientras esperamos a que nos sirvan. Puedes aplicar esto a cualquier aperitivo que te pongan mientras sirven la comida principal.</p>
    <Paso>Paso 4: elige bebida</Paso>
    <p>Trata de priorizar siempre lo que está más a la izquierda en esta lista. Si te cuesta, siempre puedes tomarte algo que te guste (por ejemplo, una cerveza) y luego seguir con lo que te sientas más cómoda (por ejemplo, Coca Cola Zero). Esto no es una cuestión de todo o nada.</p>
    <Fila xs={["1. Agua natural o con gas", "2. Refrescos sin calorías", "3. Sin alcohol", "4. Con alcohol"]} />
    <Paso>Paso 5: pide una fuente de vegetales (obligatorio, si hay posibilidad)</Paso>
    <p>Pide siempre una opción de vegetales y empieza por comerlos, así estarás saciada y no comerás algo más calórico con ansia.</p>
    <Fila xs={["Pregunta si las ensaladas tienen salsa o frituras", "Pide la salsa aparte y echa una cantidad razonable", "Las verduras a la brasa nunca fallan", "En el poke, pide base mezclando lechuga y arroz"]} />
    <Paso>Paso 6: pide una fuente de proteína (carne o pescado)</Paso>
    <p>Es lo que hará que te sientas satisfecha con la comida sin necesidad de comer muchas calorías.</p>
    <Fila xs={["Prioriza cortes magros (pollo, conejo, solomillo, pavo, ternera, pescado blanco…)", "Prioriza las que no tengan salsas", "Cambia las patatas fritas (por cocidas, asadas, verduras a la brasa, arroz…) o no las comas", "Pregunta la forma de cocinado para evitar sorpresas"]} />
    <Paso>Paso 7: no siempre necesitas incluir carbohidratos</Paso>
    <p>Cuando comemos fuera los platos suelen llevar más aceites que en casa. Con lo anterior ya tendrías un plato completo. Si quieres puedes completarlo con arroz, pasta, patata, legumbres, etc., pero no es necesario, especialmente si comes fuera con mucha frecuencia.</p>
    <Paso>Paso 8: tampoco necesitas postre</Paso>
    <p><b>No es necesario</b> incluir un postre en cada comida, pero te dejo algunos consejos para cuando elijas fuera:</p>
    <Fila xs={["Café", "Yogur", "Fruta", "Comparte en lugar de pedir un postre para ti sola"]} />
  </>;
}
