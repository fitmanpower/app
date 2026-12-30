// Motor de menús FITMANPOWER Nutrition: el mismo del prototipo del kit (generador de recetas, reparto de
// raciones, rangos por alimento, recetario del equipo con su preparación, equivalencias y la «Calculadora de
// Nivel 2.1»). Es lógica pura, sin React ni Supabase. Se porta casi literal para que se comporte igual.
/* eslint-disable */
// @ts-nocheck
import { DB, HOJA0, STEPS } from "./datos-equipo.ts";
const HOJA: any[] = JSON.parse(JSON.stringify(HOJA0));
let EXCL: string[] = [];
let GENCUCH = false;
let GENEXCL: string[] = [];
const F = [
 // Proteínas
 {id:'pollo',n:'Pechuga de pollo',t:'pollo',d:'la pechuga de pollo',g:90,m:'P',s:'ave',k:['pollo','carne','ave']},
 {id:'pavo',n:'Pechuga de pavo',t:'pavo',d:'la pechuga de pavo',g:90,m:'P',s:'ave',k:['pavo','carne','ave']},
 {id:'cerdo',n:'Lomo de cerdo',t:'lomo de cerdo',d:'el lomo de cerdo',g:85,m:'P',s:'cerdo',k:['cerdo','lomo','carne']},
 {id:'ternera',n:'Filete de ternera',t:'ternera',d:'la ternera',g:85,m:'P',s:'ternera',k:['ternera','vacuno','carne']},
 {id:'merluza',n:'Merluza',t:'merluza',d:'la merluza',g:130,m:'P',s:'pescado',k:['merluza','pescado','pescado blanco']},
 {id:'bacalao',n:'Bacalao',t:'bacalao',d:'el bacalao',g:135,m:'P',s:'pescado',k:['bacalao','pescado','pescado blanco']},
 {id:'atunf',n:'Atún fresco',t:'atún',d:'el atún',g:125,m:'P',s:'pescado',k:['atun','pescado']},
 {id:'atunl',n:'Atún al natural (lata)',t:'atún',d:'el atún',g:120,m:'P',s:'lata',k:['atun','pescado','lata']},
 {id:'langostinos',n:'Langostinos',t:'langostinos',d:'los langostinos',g:110,m:'P',s:'marisco',k:['langostino','marisco']},
 {id:'gambas',n:'Gambas peladas',t:'gambas',d:'las gambas',g:140,m:'P',s:'marisco',k:['gamba','marisco']},
 {id:'calamares',n:'Calamares',t:'calamares',d:'los calamares',g:130,m:'P',s:'marisco',k:['calamar','marisco']},
 {id:'sepia',n:'Sepia',t:'sepia',d:'la sepia',g:140,m:'P',s:'marisco',k:['sepia','marisco']},
 {id:'claras',n:'Claras de huevo',t:'claras',d:'las claras',g:205,m:'P',s:'claras',k:['clara','huevo']},
 {id:'batido',n:'Queso fresco batido 0%',t:'queso batido',d:'el queso fresco batido',g:215,m:'P',s:'lacteo',k:['queso','lacteo','lactosa','leche']},
 {id:'cottage',n:'Queso cottage light',t:'queso cottage',d:'el queso cottage',g:150,m:'P',s:'lacteo',k:['cottage','queso','lacteo','lactosa','leche']},
 {id:'skyr',n:'Skyr',t:'skyr',d:'los skyr',u:2,one:'skyr',many:'skyr',m:'P',s:'lacteo',k:['skyr','yogur','lacteo','lactosa','leche']},
 {id:'jamonc',n:'Jamón cocido natural',t:'jamón cocido',d:'el jamón cocido',g:100,m:'P',s:'fiambre',k:['jamon','cerdo','fiambre','embutido']},
 {id:'pavol',n:'Pavo en lonchas',t:'pavo en lonchas',d:'el pavo en lonchas',g:135,m:'P',s:'fiambre',k:['pavo','fiambre','embutido']},
 {id:'batidosl',n:'Queso fresco batido 0% sin lactosa',t:'queso batido',d:'el queso fresco batido',g:215,m:'P',s:'lacteo',k:['queso','lacteo','leche'],only:['lactosa'],alt:'Sin lactosa'},
 {id:'protveg',n:'Proteína vegana',t:'proteína vegana',d:'la proteína vegana',g:25,m:'P',s:'polvo',k:['proteina vegana','guisante'],only:['lactosa','lacteo','leche','whey'],alt:'Sin lácteos'},
 {id:'whey',n:'Proteína whey',t:'proteína',d:'la proteína en polvo',g:25,m:'P',s:'polvo',k:['whey','proteina en polvo','lacteo','lactosa']},
 // Proteína + grasa
 {id:'huevos',n:'Huevos',t:'huevo',d:'los huevos',u:2,one:'huevo',many:'huevos',m:'PG',s:'huevo',k:['huevo']},
 {id:'salmon',n:'Salmón',t:'salmón',d:'el salmón',g:100,m:'PG',s:'azul',k:['salmon','pescado','pescado azul']},
 {id:'caballa',n:'Caballa',t:'caballa',d:'la caballa',g:100,m:'PG',s:'azul',k:['caballa','pescado','pescado azul']},
 {id:'sardinas',n:'Sardinas',t:'sardinas',d:'las sardinas',g:125,m:'PG',s:'azul',k:['sardina','pescado','pescado azul']},
 {id:'muslo',n:'Muslo de pollo',t:'muslo de pollo',d:'el muslo de pollo',g:160,m:'PG',s:'ave',k:['pollo','carne','ave']},
 {id:'serrano',n:'Jamón serrano',t:'jamón serrano',d:'el jamón serrano',g:85,m:'PG',s:'fiambre',k:['jamon','cerdo','fiambre','embutido']},
 {id:'ahumado',n:'Salmón ahumado',t:'salmón ahumado',d:'el salmón ahumado',g:100,m:'PG',s:'ahumado',k:['salmon','pescado','ahumado']},
 {id:'tofu',n:'Tofu firme',t:'tofu',d:'el tofu',g:180,m:'PG',s:'tofu',k:['tofu','soja']},
 // Proteína + hidrato
 {id:'garbanzos',n:'Garbanzos cocidos (bote)',t:'garbanzos',d:'los garbanzos',g:210,m:'PC',s:'legumbre',k:['garbanzo','legumbre']},
 {id:'lentejas',n:'Lentejas cocidas (bote)',t:'lentejas',d:'las lentejas',g:230,m:'PC',s:'legumbre',k:['lenteja','legumbre']},
 {id:'alubias',n:'Alubias cocidas (bote)',t:'alubias',d:'las alubias',g:260,m:'PC',s:'legumbre',k:['alubia','judia blanca','legumbre']},
 {id:'soja',n:'Soja texturizada',t:'soja texturizada',d:'la soja texturizada',g:65,m:'PC',s:'soja',k:['soja']},
 {id:'edamame',n:'Edamame',t:'edamame',d:'el edamame',g:240,m:'PC',s:'edamame',k:['edamame','soja']},
 // Hidratos
 {id:'arroz',n:'Arroz blanco',t:'arroz',d:'el arroz',g:30,raw:1,m:'C',s:'grano',k:['arroz']},
 {id:'arrozi',n:'Arroz integral',t:'arroz integral',d:'el arroz integral',g:30,raw:1,m:'C',s:'grano',k:['arroz']},
 {id:'quinoa',n:'Quinoa',t:'quinoa',d:'la quinoa',g:25,raw:1,m:'C',s:'grano',k:['quinoa']},
 {id:'cuscus',n:'Cuscús',t:'cuscús',d:'el cuscús',g:30,raw:1,m:'C',s:'grano',k:['cuscus','cous cous','gluten','trigo']},
 {id:'pasta',n:'Pasta',t:'pasta',d:'la pasta',g:30,raw:1,m:'C',s:'pasta',k:['pasta','gluten','trigo']},
 {id:'pastai',n:'Pasta integral',t:'pasta integral',d:'la pasta integral',g:30,raw:1,m:'C',s:'pasta',k:['pasta','gluten','trigo']},
 {id:'gnocchi',n:'Gnocchi',t:'gnocchi',d:'los gnocchi',g:60,m:'C',s:'pasta',k:['gnocchi','gnoquis','gluten','trigo']},
 {id:'patata',n:'Patata',t:'patata',d:'la patata',g:130,m:'C',s:'tuberculo',k:['patata']},
 {id:'boniato',n:'Boniato',t:'boniato',d:'el boniato',g:115,m:'C',s:'tuberculo',k:['boniato','batata']},
 {id:'pan',n:'Pan blanco',t:'pan',d:'el pan',g:40,m:'C',s:'pan',k:['pan','gluten','trigo']},
 {id:'pani',n:'Pan integral',t:'pan integral',d:'el pan integral',g:45,m:'C',s:'pan',k:['pan','gluten','trigo']},
 {id:'tortitas',n:'Tortitas de arroz',t:'tortitas de arroz',d:'las tortitas de arroz',u:3,one:'tortita de arroz',many:'tortitas de arroz',m:'C',s:'tortitas',k:['tortita','arroz']},
 {id:'wrap',n:'Tortilla de trigo',t:'tortilla',d:'la tortilla de trigo',u:1,one:'tortilla de trigo',many:'tortillas de trigo',m:'C',s:'wrap',k:['tortilla de trigo','wrap','gluten','trigo']},
 {id:'pansg',n:'Pan sin gluten',t:'pan sin gluten',d:'el pan sin gluten',u:2,one:'rebanada de pan sin gluten',many:'rebanadas de pan sin gluten',m:'C',s:'pan',k:['pan'],only:['gluten','trigo','celiac'],alt:'Sin gluten'},
 {id:'tortmaiz',n:'Tortilla de maíz',t:'tortilla de maíz',d:'la tortilla de maíz',u:2,one:'tortilla de maíz',many:'tortillas de maíz',m:'C',s:'wrap',k:['maiz','tortilla'],only:['gluten','trigo','celiac'],alt:'Sin gluten'},
 {id:'avenasg',n:'Copos de avena sin gluten',t:'avena',d:'los copos de avena',g:30,m:'C',s:'avena',k:['avena'],only:['gluten','celiac'],alt:'Sin gluten'},
 {id:'fideosarroz',n:'Fideos de arroz',t:'fideos de arroz',d:'los fideos de arroz',g:30,raw:1,m:'C',s:'pasta',k:['arroz','fideos']},
 {id:'arrozinf',n:'Arroz inflado',t:'arroz inflado',d:'el arroz inflado',g:20,m:'C',s:'cereal',k:['arroz','cereal']},
 {id:'tortitasmaiz',n:'Tortitas de maíz',t:'tortitas de maíz',d:'las tortitas de maíz',g:27,m:'C',s:'tortitas',k:['maiz','tortita']},
 {id:'avena',n:'Copos de avena',t:'avena',d:'los copos de avena',g:30,m:'C',s:'avena',k:['avena','gluten']},
 {id:'cornflakes',n:'Cornflakes sin azúcar',t:'cornflakes',d:'los cornflakes',g:25,m:'C',s:'cereal',k:['cornflakes','cereal','gluten']},
 {id:'platano',n:'Plátano',t:'plátano',d:'el plátano',g:100,m:'C',s:'fruta',k:['platano','fruta']},
 {id:'manzana',n:'Manzana',t:'manzana',d:'la manzana',g:180,m:'C',s:'fruta',k:['manzana','fruta']},
 {id:'pera',n:'Pera',t:'pera',d:'la pera',g:145,m:'C',s:'fruta',k:['pera','fruta']},
 {id:'kiwi',n:'Kiwi',t:'kiwi',d:'el kiwi',g:135,m:'C',s:'fruta',k:['kiwi','fruta']},
 {id:'mandarina',n:'Mandarinas',t:'mandarina',d:'las mandarinas',g:260,m:'C',s:'fruta',k:['mandarina','fruta']},
 {id:'frutosrojos',n:'Fresas o frutos rojos',t:'frutos rojos',d:'los frutos rojos',g:265,m:'C',s:'fruta',k:['fresa','frutos rojos','fruta']},
 {id:'melocoton',n:'Melocotón',t:'melocotón',d:'el melocotón',g:230,m:'C',s:'fruta',k:['melocoton','fruta']},
 {id:'mango',n:'Mango',t:'mango',d:'el mango',g:190,m:'C',s:'fruta',k:['mango','fruta']},
 // Grasas
 {id:'aceite',n:'Aceite de oliva',t:'aceite de oliva',d:'el aceite de oliva',g:10,m:'G',s:'aceite',k:['aceite']},
 {id:'aguacate',n:'Aguacate',t:'aguacate',d:'el aguacate',g:55,m:'G',s:'aguacate',k:['aguacate']},
 {id:'guacamole',n:'Guacamole',t:'guacamole',d:'el guacamole',g:50,m:'G',s:'aguacate',k:['guacamole','aguacate']},
 {id:'aceitunas',n:'Aceitunas',t:'aceitunas',d:'las aceitunas',g:70,m:'G',s:'aceituna',k:['aceituna','oliva']},
 {id:'almendras',n:'Almendras',t:'almendras',d:'las almendras',g:15,m:'G',s:'fruto_seco',k:['almendra','frutos secos']},
 {id:'nueces',n:'Nueces',t:'nueces',d:'las nueces',g:15,m:'G',s:'fruto_seco',k:['nuez','nueces','frutos secos']},
 {id:'anacardos',n:'Anacardos',t:'anacardos',d:'los anacardos',g:20,m:'G',s:'fruto_seco',k:['anacardo','frutos secos']},
 {id:'avellanas',n:'Avellanas',t:'avellanas',d:'las avellanas',g:15,m:'G',s:'fruto_seco',k:['avellana','frutos secos']},
 {id:'cacahuetes',n:'Cacahuetes',t:'cacahuetes',d:'los cacahuetes',g:15,m:'G',s:'fruto_seco',k:['cacahuete','frutos secos']},
 {id:'pistachos',n:'Pistachos',t:'pistachos',d:'los pistachos',g:15,m:'G',s:'fruto_seco',k:['pistacho','frutos secos']},
 {id:'pipas',n:'Pipas de calabaza',t:'pipas de calabaza',d:'las pipas de calabaza',g:15,m:'G',s:'semilla',k:['pipas','semillas']},
 {id:'chia',n:'Semillas de chía',t:'chía',d:'las semillas de chía',g:25,m:'G',s:'semilla',k:['chia','semillas']},
 {id:'cremacac',n:'Crema de cacahuete',t:'crema de cacahuete',d:'la crema de cacahuete',g:15,m:'G',s:'crema',k:['cacahuete','frutos secos']},
 {id:'tahini',n:'Tahini',t:'tahini',d:'el tahini',g:15,m:'G',s:'crema',k:['tahini','sesamo']},
 {id:'choco',n:'Chocolate negro 85%',t:'chocolate negro',d:'el chocolate negro',g:20,m:'G',s:'chocolate',k:['chocolate']},
 {id:'queso',n:'Queso curado',t:'queso curado',d:'el queso curado',g:25,m:'G',s:'queso',k:['queso','lacteo','lactosa','leche']},
 {id:'feta',n:'Queso feta',t:'queso feta',d:'el queso feta',g:35,m:'G',s:'queso',k:['feta','queso','lacteo','lactosa','leche']}
];

const VEG = [
 {id:'calabacin',d:'el calabacín',n:'calabacín',v:['asar','saltear']},
 {id:'pimiento',d:'el pimiento',n:'pimiento',v:['asar','saltear','crudo']},
 {id:'berenjena',d:'la berenjena',n:'berenjena',v:['asar']},
 {id:'cebolla',d:'la cebolla',n:'cebolla',v:['asar','saltear','crudo']},
 {id:'brocoli',d:'el brócoli',n:'brócoli',v:['asar','saltear']},
 {id:'champi',d:'los champiñones',n:'champiñones',v:['asar','saltear']},
 {id:'esparragos',d:'los espárragos verdes',n:'espárragos verdes',v:['asar','saltear']},
 {id:'calabaza',d:'la calabaza',n:'calabaza',v:['asar']},
 {id:'coliflor',d:'la coliflor',n:'coliflor',v:['asar']},
 {id:'judias',d:'las judías verdes',n:'judías verdes',v:['saltear']},
 {id:'espinacas',d:'las espinacas',n:'espinacas',v:['saltear','crudo']},
 {id:'lechuga',d:'la lechuga',n:'lechuga',v:['crudo']},
 {id:'tomate',d:'el tomate',n:'tomate',v:['crudo']},
 {id:'pepino',d:'el pepino',n:'pepino',v:['crudo']},
 {id:'zanahoria',d:'la zanahoria rallada',n:'zanahoria rallada',v:['crudo']},
 {id:'rucula',d:'la rúcula',n:'rúcula',v:['crudo']}
];

const SAB = {
 ave:['pimentón, ajo y limón','orégano, limón y pimienta','curry y comino','ajo en polvo y tomillo'],
 cerdo:['pimentón ahumado y ajo','romero y ajo','mostaza y pimienta'],
 ternera:['pimienta negra y romero','tomillo y ajo','comino y pimentón'],
 pescado:['limón, perejil y ajo','eneldo y limón','pimentón dulce y ajo'],
 azul:['eneldo y lima','salsa de soja y jengibre','limón y pimienta'],
 marisco:['ajo y perejil','ajo y una pizca de guindilla','lima y cilantro'],
 lata:['orégano y pimienta','limón y perejil'],
 fiambre:['orégano y pimienta'],
 ahumado:['eneldo y pimienta'],
 huevo:['cebollino y pimienta','pimentón y cúrcuma','orégano y pimienta'],
 claras:['cebollino y pimienta','pimentón y cúrcuma','orégano y pimienta'],
 tofu:['salsa de soja, jengibre y ajo','curry y comino','pimentón ahumado'],
 soja:['salsa de soja, jengibre y ajo','comino y pimentón','orégano y tomate triturado'],
 edamame:['sal en escamas y lima'],
 legumbre:['comino y pimentón','curry suave','pimentón ahumado y laurel'],
 lacteo:['canela','vainilla','ralladura de limón','canela y vainilla'],
 polvo:['canela','vainilla']
};

const MILK = [
 {id:'semi',n:'Leche semidesnatada',ml:455,m:'CG',k:['leche','lacteo','lactosa']},
 {id:'desn',n:'Leche desnatada',ml:590,m:'PC',k:['leche','lacteo','lactosa']},
 {id:'entera',n:'Leche entera',ml:195,m:'CG',k:['leche','lacteo','lactosa']},
 {id:'sldesn',n:'Leche desnatada sin lactosa',ml:835,m:'PC',k:['leche','lacteo']},
 {id:'slsemi',n:'Leche semidesnatada sin lactosa',ml:455,m:'CG',k:['leche','lacteo']},
 {id:'bsoja',n:'Bebida de soja sin azúcar',ml:0,m:'',k:['soja'],veg:1},
 {id:'bavena',n:'Bebida de avena sin azúcar',ml:540,m:'CG',k:['avena','gluten'],veg:1},
 {id:'balmendra',n:'Bebida de almendras sin azúcar',ml:870,m:'G',k:['almendra','frutos secos'],veg:1},
 {id:'barroz',n:'Bebida de arroz',ml:205,m:'C',k:['arroz'],veg:1}
];
const CAFE_MEALS = ['desayuno','media','merienda'];
const TASTE = {tostSal:'salado',tostDul:'dulce',porridge:'dulce',yogur:'dulce',pancakes:'dulce',batido:'dulce',frutaG:'dulce',rollitos:'salado',punado:'ambos',tortilla:'salado',wrap:'salado'};

// ---------- Utilidades ----------
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const cap = s => s ? s.charAt(0).toUpperCase()+s.slice(1) : s;
const rnd = a => a[Math.floor(Math.random()*a.length)];
const r2 = n => Math.round(n*2)/2;
const rq = n => Math.round(n*4)/4;
const fmt = n => Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(2))).replace('.',',');
const joinY = arr => { const a = arr.filter(Boolean); if(!a.length) return ''; if(a.length===1) return a[0]; return a.slice(0,-1).join(', ')+' y '+a[a.length-1]; };
const isTub = c => c && c.s==='tuberculo';
const gTxt = g => g.s==='aceite' ? 'aliña con '+g.d : 'añade '+g.d;
const byId = id => F.find(f=>f.id===id);

function cookP(p, s, mode){
  if(!p) return null;
  const sab = s ? ', '+s : '';
  switch(p.s){
    case 'ave': case 'cerdo': case 'ternera':
      return `Seca ${p.d} con papel de cocina, sazona con sal${sab} y cocina en la plancha muy caliente, 4-5 min por cada lado. Deja reposar 3 min antes de cortar: así queda jugoso.`;
    case 'pescado': case 'azul':
      return `Sazona ${p.d} con sal${sab}. Cocina en la plancha 3-4 min por cada lado, sin tocar hasta que se dore (si tiene piel, empieza por ella).`;
    case 'marisco': return `Saltea ${p.d} 2-3 min en la sartén muy caliente con${s?' '+s:' ajo y perejil'}.`;
    case 'lata': return `Escurre bien ${p.d}.`;
    case 'fiambre': case 'ahumado': return `Corta ${p.d} en tiras.`;
    case 'huevo': return mode==='cocido'
      ? `Cuece ${p.d} 10 min, enfría en agua fría, pela y corta en cuartos.`
      : `Haz ${p.d} a la plancha en sartén antiadherente, con sal${sab}.`;
    case 'claras': return `Haz ${p.d} en revuelto en sartén antiadherente, con sal${sab}.`;
    case 'tofu': return `Seca bien ${p.d} con papel, córtalo en dados y dóralo en sartén antiadherente con${s?' '+s:' sal'}.`;
    case 'soja': return `Hidrata ${p.d} 10 min en caldo caliente, escurre y saltea 3 min con${s?' '+s:' ajo'}.`;
    case 'edamame': return `Cuece ${p.d} 3-4 min en agua con sal y escurre.`;
    case 'legumbre': return `Enjuaga ${p.d} y saltea 2 min con ajo${sab}.`;
    default: return null;
  }
}
function cookC(c){
  if(!c) return null;
  switch(c.id){
    case 'quinoa': return 'Lava la quinoa y cuécela 12-15 min en caldo.';
    case 'cuscus': return 'Hidrata el cuscús 5 min con el mismo volumen de caldo caliente y suéltalo con un tenedor.';
    case 'gnocchi': return 'Cuece los gnocchi hasta que suban a la superficie (2-3 min) y dóralos 2 min en la sartén.';
    case 'patata': return 'Lava la patata, pínchala con un tenedor y hazla 6-8 min en el microondas (o 35 min al horno a 200 °C).';
    case 'boniato': return 'Lava el boniato, pínchalo con un tenedor y hazlo 6-8 min en el microondas (o 35 min al horno a 200 °C).';
  }
  switch(c.s){
    case 'grano': return `Cuece ${c.d} en caldo con una hoja de laurel el tiempo que indique el paquete.`;
    case 'pasta': return `Cuece ${c.d} al dente en agua con sal.`;
    case 'pan': return `Tuesta ${c.d}.`;
    case 'wrap': return `Calienta ${c.d} 20 segundos en la sartén.`;
    case 'fruta': return `Trocea ${c.d}.`;
    default: return null;
  }
}

// ---------- Plantillas de recetas ----------
const MAIN = ['comida','cena'];
const DES = ['desayuno'];
const SNK = ['media','merienda'];
const T = [
 {id:'bowl',meals:MAIN,need:['p'],time:'25 min',veg:'saltear',
  p:['ave','cerdo','ternera','pescado','azul','marisco','lata','tofu','soja','legumbre','edamame','huevo'],c:['grano'],g:['aceite','aguacate','semilla','fruto_seco','queso'],
  title:x=>`Bowl de ${x.p.t}${x.c?' con '+x.c.t:''} y verduras salteadas`,
  steps:(x,s,v)=>[cookC(x.c), cookP(x.p,s), `En la misma sartén saltea ${v} con un ajo picado 4-5 min, que queden al dente.`, `Monta el bowl con ${joinY([x.c&&x.c.d, x.p.d, 'las verduras'])}${x.g?' y '+gTxt(x.g):''}. Termina con un chorrito de limón.`]},
 {id:'plancha',meals:MAIN,need:['p'],time:'35 min',veg:'asar',
  p:['ave','cerdo','ternera','pescado','azul','marisco','tofu'],c:['tuberculo'],g:['aceite'],
  title:x=>`${cap(x.p.t)} a la plancha con ${x.c?x.c.t+' y ':''}verduras asadas`,
  steps:(x,s,v)=>[`Precalienta el horno a 200 °C. Corta ${x.c?x.c.d+', ':''}${v} en trozos parecidos, ponlos en una bandeja sin amontonar, con sal, romero y pimentón, y hornea 25-30 min.`, cookP(x.p,s), `Sirve todo junto${x.g?' y '+gTxt(x.g):''}.`]},
 {id:'bandeja',meals:MAIN,need:['p'],time:'40 min',veg:'asar',
  p:['ave','pescado','azul','cerdo','tofu'],c:['tuberculo'],g:['aceite'],
  title:x=>`Bandeja al horno de ${x.p.t}${x.c?' con '+x.c.t:''}`,
  steps:(x,s,v)=>[`Precalienta el horno a 200 °C.`, `Pon en una bandeja ${joinY([x.c&&x.c.d+' en gajos', v+' en trozos'])}, con sal y una pizca de pimentón${x.g?', y riega con '+x.g.d:''}. Hornea 15 min.`, `Sazona ${x.p.d} con sal, ${s}; añádelo a la bandeja y hornea 12-15 min más, hasta que esté hecho por dentro.`, `Sirve con un chorrito de limón por encima. Solo has manchado una bandeja.`]},
 {id:'papillote',meals:MAIN,need:['p'],time:'25 min',veg:'asar',
  p:['pescado','azul'],c:['tuberculo','grano'],g:['aceite'],
  title:x=>`${cap(x.p.t)} en papillote${x.c?' con '+x.c.t:''}`,
  steps:(x,s,v)=>[cookC(x.c), `Precalienta el horno a 200 °C y corta ${v} en tiras finas.`, `Pon ${x.p.d} sobre papel de horno con las verduras, sal, ${s}${x.g?', y riega con '+x.g.d:''}. Cierra el paquete doblando bien los bordes.`, `Hornea 12-15 min. Ábrelo ya en el plato, con cuidado: sale vapor y todo el jugo.`]},
 {id:'pasta',meals:MAIN,need:['p','c'],time:'20 min',veg:'saltear',
  p:['ave','marisco','lata','ternera','azul','legumbre','tofu'],c:['pasta'],g:['aceite','queso','fruto_seco'],
  title:x=>`${cap(x.c.t)} con ${x.p.t} y verduras`,
  steps:(x,s,v)=>[cookC(x.c), cookP(x.p,s), `Saltea ${v} con ajo 4 min, añade 3 cucharadas de tomate triturado natural y un chorrito del agua de cocción.`, `Mezcla ${x.c.d} con la salsa y ${x.p.d}${x.g?'; '+gTxt(x.g):''}. Pimienta recién molida al final.`]},
 {id:'wok',meals:MAIN,need:['p'],time:'20 min',veg:'saltear',fixed:'salsa de soja, ajo y jengibre',
  p:['ave','cerdo','ternera','marisco','tofu','edamame','soja'],c:['grano'],g:['aceite','fruto_seco','semilla'],
  title:x=>`Salteado de ${x.p.t} con verduras${x.c?' y '+x.c.t:''}`,
  steps:(x,s,v)=>[cookC(x.c), ['edamame','soja','tofu'].includes(x.p.s)?cookP(x.p,''):`Corta ${x.p.d} en tiras y saltea a fuego fuerte 3-4 min. Reserva.`, `En la misma sartén saltea ${v} 3 min a fuego fuerte: deben quedar crujientes.`, `Añade ${joinY([x.p.d, x.c&&x.c.d])} con un chorrito de salsa de soja, ajo y jengibre rallado. Mezcla 1 min${x.g?' y '+gTxt(x.g):''}.`]},
 {id:'ensalada',meals:MAIN,need:['p'],time:'15 min',veg:'crudo',
  p:['lata','huevo','ave','marisco','legumbre','azul','ahumado','tofu'],c:['grano','pasta','tuberculo'],g:['aguacate','aceituna','queso','fruto_seco','semilla','aceite'],g2:['aceite'],
  title:x=>`Ensalada de ${x.p.t}${x.c?' con '+x.c.t:''}${x.g&&x.g.s!=='aceite'?' y '+x.g.t:''}`,
  steps:(x,s,v)=>[x.c?cookC(x.c)+' Deja enfriar.':null, cookP(x.p,s,'cocido'), `Corta ${v}.`, `Mezcla todo en un bol${x.g?', '+gTxt(x.g):''}${x.g2?' y '+gTxt(x.g2):''}. Sal y un chorrito de vinagre o limón justo antes de comer.`]},
 {id:'wrap',meals:['comida','cena','merienda'],need:['p','c'],time:'15 min',veg:'crudo',
  p:['ave','fiambre','lata','huevo','tofu','ahumado'],c:['wrap'],c2:['fruta'],g:['aguacate','queso','aceite'],
  title:x=>`Wrap de ${x.p.t}${x.g&&x.g.s!=='aceite'?' y '+x.g.t:''}`,
  steps:(x,s,v)=>[cookP(x.p,s), cookC(x.c), `Rellena con ${joinY([x.p.d, v, x.g&&x.g.d])}. Enrolla bien apretado y corta por la mitad.`, x.c2?`De postre: ${x.c2.d}.`:null]},
 {id:'tortilla',meals:['comida','cena','desayuno'],need:['p'],time:'15 min',veg:'saltear',
  p:['huevo','claras'],c:['pan','tuberculo'],g:['aceite','aguacate','queso'],
  title:x=>`Tortilla de ${x.p.s==='claras'?'claras':'huevo'} con verduras${x.c?' y '+x.c.t:''}`,
  steps:(x,s,v)=>[isTub(x.c)?cookC(x.c):null, `Saltea ${v} 4-5 min en sartén antiadherente${x.g&&x.g.s==='aceite'?' con '+x.g.d:''}.`, `Bate ${x.p.d} con sal, ${s}. Vierte la mezcla sobre las verduras y cuaja a fuego medio con tapa, 3-4 min.`, `Sirve${x.c?' con '+x.c.d+(x.c.s==='pan'?' tostado':''):''}${x.g&&x.g.s!=='aceite'?(x.c?' y ':' con ')+x.g.d:''}.`]},
 {id:'legumbre',meals:MAIN,need:['p'],time:'15 min',veg:'saltear',
  p:['legumbre'],c:['pan','grano'],g:['aceite','aguacate','queso'],
  title:x=>`Salteado de ${x.p.t} con verduras`,
  steps:(x,s,v)=>[x.c&&x.c.s!=='pan'?cookC(x.c):null, `Saltea ${v} con ajo 4-5 min.`, cookP(x.p,s), `Mezcla todo${x.g?' y '+gTxt(x.g):''}.${x.c?(x.c.s==='pan'?' Acompaña con '+x.c.d+' tostado.':' Sirve sobre '+x.c.d+'.'):''}`]},
 // Desayunos y snacks
 {id:'tostSal',meals:['desayuno','media','merienda'],need:['c'],time:'10 min',
  p:['fiambre','huevo','lata','ahumado','claras'],c:['pan','tortitas'],c2:['fruta'],g:['aguacate','aceite','queso'],
  title:x=>`${x.c.s==='tortitas'?'Tortitas de arroz':'Tostadas'} con ${joinY([x.p&&x.p.t, x.g&&x.g.t])||'tomate'}`,
  steps:(x,s,v)=>[x.c.s==='pan'?cookC(x.c):null, x.p&&['huevo','claras'].includes(x.p.s)?cookP(x.p,s):null, `Cubre ${x.c.d} con ${joinY([x.g&&(x.g.s==='aceite'?'un hilo de aceite de oliva':x.g.d), 'tomate en rodajas', x.p&&x.p.d])}. Termina con pimienta y orégano.`, x.c2?`Acompaña con ${x.c2.d}.`:null]},
 {id:'tostDul',meals:['desayuno','media','merienda'],need:['c'],time:'10 min',
  p:['lacteo'],c:['pan','tortitas'],c2:['fruta'],g:['crema','chocolate','fruto_seco','semilla'],
  title:x=>`${x.c.s==='tortitas'?'Tortitas de arroz':'Tostadas'} con ${joinY([x.p&&x.p.t, x.c2&&x.c2.t, x.g&&x.g.t])||'canela'}`,
  steps:(x,s,v)=>{ const unta = joinY([x.p&&x.p.d, x.g&&x.g.s==='crema'&&x.g.d]); const top = joinY([x.c2&&x.c2.d+' en láminas', x.g&&x.g.s!=='crema'&&x.g.d]);
    return [x.c.s==='pan'?cookC(x.c):null, unta?`Unta ${x.c.d} con ${unta}.`:null, `${top?'Pon por encima '+top+' y':'Termina con'} una pizca de canela.`]; }},
 {id:'porridge',meals:['desayuno','media','merienda'],need:['c'],time:'10 min',
  p:['lacteo','polvo','claras'],c:['avena'],c2:['fruta'],g:['fruto_seco','semilla','crema','chocolate'],
  title:x=>`Porridge de avena${(x.c2||x.g)?' con '+joinY([x.c2&&x.c2.t, x.g&&x.g.t]):''}`,
  steps:(x,s,v)=>{ const top = joinY([x.c2&&x.c2.d, x.g&&x.g.d]);
    return [`Cuece ${x.c.d} en 200 ml de agua (o bebida vegetal sin azúcar) 3-4 min, removiendo.`, x.p?(x.p.s==='claras'?`Añade ${x.p.d} los últimos 2 min sin dejar de remover: queda muy cremoso.`:`Fuera del fuego, mezcla con ${x.p.d}${x.p.s==='polvo'?' y un chorrito de agua':''}.`):null, top?`Corona con ${top}, y canela al gusto.`:'Termina con canela al gusto.']; }},
 {id:'yogur',meals:['desayuno','media','merienda'],need:['p'],time:'5 min',
  p:['lacteo'],c:['fruta','cereal','avena'],c2:['fruta'],g:['fruto_seco','semilla','chocolate','crema'],
  title:x=>`Bol de ${x.p.t}${x.c?' con '+x.c.t:''}${x.g?' y '+x.g.t:''}`,
  steps:(x,s,v)=>{ const top = joinY([x.c&&x.c.d, x.c2&&x.c2.d, x.g&&x.g.d]);
    return [`Pon ${x.p.d} en un bol con ${s||'canela'}.`, top?`Añade por encima ${top}.`:null, x.g&&['fruto_seco','semilla'].includes(x.g.s)?'Truco: tuéstalos 2 min en la sartén antes; saben mucho más.':null]; }},
 {id:'pancakes',meals:['desayuno','merienda'],need:['c','p'],time:'15 min',
  p:['claras','huevo','lacteo','polvo'],c:['avena'],c2:['fruta'],g:['crema','chocolate','fruto_seco'],
  title:x=>`Tortitas de avena y ${x.p.t}${x.c2?' con '+x.c2.t:''}`,
  steps:(x,s,v)=>{ const top = joinY([x.c2&&x.c2.d, x.g&&x.g.d]);
    return [`Tritura ${x.c.d} con ${x.p.d}, canela y una pizca de levadura${x.p.s==='polvo'?'; añade agua hasta tener una masa espesa':''}.`, 'Haz tortitas pequeñas en sartén antiadherente a fuego medio, 1-2 min por cada lado, hasta que se doren.', top?`Sirve con ${top}.`:null]; }},
 {id:'batido',meals:['desayuno','media','merienda'],need:['p'],time:'5 min',
  p:['polvo','lacteo'],c:['fruta','avena'],g:['crema','semilla','fruto_seco'],
  title:x=>x.c?`Batido de ${x.c.t} con ${x.p.t}`:`Batido de ${x.p.t}`,
  steps:(x,s,v)=>[`Pon en la batidora ${joinY([x.p.d, x.c&&x.c.d, x.g&&x.g.d])}, con 200 ml de agua fría y unos cubitos de hielo.`, 'Tritura 1 minuto hasta que quede cremoso. Truco: con la fruta congelada sale más espeso, como un helado.']},
 {id:'frutaG',meals:['desayuno','media','merienda'],need:['c'],time:'2 min',
  p:['lacteo'],c:['fruta'],g:['fruto_seco','crema','chocolate'],
  title:x=>`${cap(x.c.t)}${x.g?' con '+x.g.t:''}${x.p?' y '+x.p.t:''}`,
  steps:(x,s,v)=>{ const acomp = joinY([x.g&&x.g.d, x.p&&x.p.d+' con canela']); return [`Trocea ${x.c.d}.`, acomp?`Acompaña con ${acomp}.`:null]; }},
 {id:'rollitos',meals:['media','merienda'],need:['p'],time:'5 min',
  p:['fiambre','ahumado'],c:['tortitas','fruta'],g:['queso','aguacate'],
  title:x=>`Rollitos de ${x.p.t}${x.g?' con '+x.g.t:''}`,
  steps:(x,s,v)=>[`Extiende las lonchas de ${x.p.t} y pon en cada una ${x.g?'un poco de '+x.g.t+' y ':''}unas hojas de espinaca o rúcula.`, 'Enrolla y sujeta con un palillo.', x.c?`Acompaña con ${x.c.d}.`:null]},
 {id:'ensFruta',meals:['comida','cena','merienda'],mineOnly:true,need:['p','c'],time:'15 min',veg:'crudo',fixed:'vinagreta de limón y mostaza',
  p:['ave','pescado','marisco','lata','azul','ahumado','legumbre','huevo','tofu','fiambre'],c:['fruta'],c2:['grano','pasta','tuberculo'],g:['aguacate','queso','fruto_seco','semilla'],g2:['aceite'],
  title:x=>`Ensalada de ${x.p.t} con ${x.c.t}${x.g?' y '+x.g.t:''}`,
  steps:(x,s,v)=>[x.c2?cookC(x.c2)+' Deja enfriar.':null, cookP(x.p,'pimienta y un poco de limón','cocido'), `Prepara la vinagreta: zumo de medio limón (o un chorrito de vinagre balsámico), una cucharadita de mostaza, sal y pimienta${x.g2?', y '+x.g2.d:''}. Bate con un tenedor.`, `Pon de base ${v}${x.c2?' y '+x.c2.d:''}. Añade ${x.p.d} en tiras, ${x.c.d} en trozos${x.g?' y '+x.g.d:''}.`, 'Aliña justo antes de comer: el contraste de la fruta con la vinagreta ácida es lo que la hace especial.']},
 {id:'huevosCon',meals:['comida','cena','desayuno','merienda'],mineOnly:true,need:['p','p2'],time:'15 min',veg:'saltear',
  p:['huevo','claras'],p2:['fiambre','ahumado'],c:['pan','tuberculo','tortitas'],g:['aceite','aguacate','queso'],
  title:x=>`${x.p.s==='claras'?'Revuelto de claras':'Huevos'} con ${x.p2.t}${x.c?' y '+x.c.t:''}`,
  steps:(x,s,v)=>[isTub(x.c)?cookC(x.c):null, `Saltea ${v} 4-5 min en sartén antiadherente${x.g&&x.g.s==='aceite'?' con '+x.g.d:''} y apártalas a un lado.`, x.p.s==='claras'?`Echa ${x.p.d} con sal y ${s} y remueve a fuego medio hasta que cuajen, jugosas.`:`Haz ${x.p.d} en la misma sartén, con sal y ${s}, hasta que la clara cuaje y la yema siga líquida.`, `Añade ${x.p2.d} en tiras los últimos 30 segundos: se dora un poco y suelta todo su sabor.`, `Sirve${x.c?' con '+x.c.d+(x.c.s==='pan'?' tostado, perfecto para mojar':''):''}${x.g&&x.g.s!=='aceite'?(x.c?' y ':' con ')+x.g.d:''}.`]},
 {id:'cuchLeg',meals:['comida','cena'],cuchara:1,need:['p'],time:'35 min',veg:'saltear',
  p:['legumbre'],c:['tuberculo','grano'],g:['aceite'],
  title:x=>({lentejas:'Lentejas estofadas con verduras',garbanzos:'Potaje de garbanzos con espinacas',alubias:'Alubias blancas guisadas con verduras'}[x.p.id] || `Guiso de ${x.p.t} con verduras`) + (x.c ? (x.c.s==='tuberculo' ? ' y ' + x.c.t : ' con ' + x.c.t) : ''),
  steps:(x,s,v)=>[`Sofríe a fuego suave cebolla, pimiento, ajo y ${v}${x.g?' con '+x.g.d:' con una gota de aceite'} durante 8 min, hasta que estén blanditos.`, `Añade una cucharadita de pimentón, comino y una hoja de laurel; remueve 30 segundos sin que se queme.`, `Incorpora ${x.p.d} enjuagados${x.c?(x.c.s==='tuberculo'?', '+x.c.d+' en cachelos':', '+x.c.d):''}, 2 cucharadas de tomate triturado y caldo o agua hasta cubrir. Cuece a fuego medio 20 min.`, 'Prueba de sal y deja reposar 5 min: los guisos ganan sabor al reposar.', 'Para toda la familia: multiplica todas las cantidades por el número de personas (por ejemplo, ×4) y hazlo en una olla grande. Al servir, reparte en partes iguales: tu ración es una de esas partes. Quien quiera más, que repita de la olla, no de tu plato.', 'Se congela muy bien en tuppers individuales hasta 3 meses.']},
 {id:'cuchGuiso',meals:['comida','cena'],cuchara:1,need:['p','c'],time:'40 min',veg:'saltear',
  p:['ave','ternera','cerdo'],c:['tuberculo'],g:['aceite'],
  title:x=>`Guiso de ${x.p.t} con ${x.c.t}`,
  steps:(x,s,v)=>[`Corta ${x.p.d} en dados, sazona con sal y pimienta y dóralo en la olla${x.g?' con '+x.g.d:''}. Resérvalo.`, `En la misma olla pocha cebolla, ajo y ${v} 6 min. Añade pimentón, tomillo y una hoja de laurel.`, `Vuelve a poner la carne, añade 3 cucharadas de tomate triturado, ${x.c.d} cascada en trozos (suelta almidón y espesa el caldo) y caldo hasta cubrir.`, 'Cuece tapado a fuego suave 25 min, hasta que la patata esté tierna.', 'Para toda la familia: multiplica todas las cantidades por el número de personas y cocínalo en una olla grande. Reparte en platos iguales y quédate con el tuyo; si alguien quiere más, que repita de la olla.', 'Aguanta 4 días en la nevera y se congela perfectamente.']},
 {id:'cuchPesc',meals:['comida','cena'],cuchara:1,need:['p','c'],time:'30 min',veg:'saltear',
  p:['pescado','azul','marisco'],c:['tuberculo'],g:['aceite'],
  title:x=>['atunf','atunl','salmon','caballa'].includes(x.p.id) ? `Marmitako ligero de ${x.p.t}` : (x.p.s==='marisco' ? `Guiso marinero de ${x.p.t} con ${x.c.t}` : `${x.p.t.charAt(0).toUpperCase()+x.p.t.slice(1)} en salsa verde con ${x.c.t}`),
  steps:(x,s,v)=>[`Pocha cebolla, ajo, pimiento y ${v} en una cazuela${x.g?' con '+x.g.d:''} 6 min.`, `Añade ${x.c.d} cascada en trozos, una cucharadita de pimentón y caldo de pescado hasta cubrir. Cuece 15 min.`, `Añade ${x.p.d} en trozos y deja 4-5 min más, sin remover fuerte para que no se rompa.`, 'Termina con perejil picado y un chorrito de limón. Reposa 5 min antes de servir.', 'Para toda la familia: multiplica todas las cantidades por el número de personas. Reparte en platos iguales y quédate con el tuyo.', 'Mejor recién hecho; en la nevera aguanta 2 días.']},
 {id:'cuchSopa',meals:['cena'],cuchara:1,need:['p','c'],time:'25 min',veg:'saltear',
  p:['ave','huevo','claras'],c:['pasta','grano'],g:['aceite'],
  title:x=>`Sopa de ${x.p.s==='ave'?'pollo':'huevo'} con ${x.c.t}`,
  steps:(x,s,v)=>[`Pon a hervir 500 ml de caldo de verduras o de pollo con ${v}, un trozo de puerro y una hoja de laurel.`, x.p.s==='ave' ? `Añade ${x.p.d} en tiras y cuece 8 min.` : `Al final, añade ${x.p.d} batidos en hilo, removiendo: quedan en hebras.`, `Echa ${x.c.d} y cuece el tiempo del paquete.`, `Sirve${x.g?' con '+x.g.d+' en crudo por encima':''} y un poco de perejil. Reconforta y sacia mucho con muy pocas calorías.`, 'Para toda la familia: multiplica por el número de personas y reparte en cuencos iguales.']},
 {id:'punado',meals:['desayuno','media','merienda'],need:['g'],time:'1 min',
  g:['fruto_seco','chocolate','aceituna'],
  title:x=>`${cap(x.g.t)} para picar`,
  steps:(x,s,v)=>[`Pesa ${x.g.d} y sírvelo en un cuenco pequeño: así controlas la ración.`, x.g.s==='fruto_seco'?'Tuéstalos 2 min en la sartén: están mucho más ricos.':null]}
];
const match = (t, h) => h.includes(t) || (h.length>3 && t.includes(h));
// Sin tildes: quien escribe «atún» tampoco come «atun». Se guarda porque se pregunta por cada alimento.
let EXDE: string[] | null = null, EXN: string[] = [];
const exclNorm = () => { if(EXDE !== EXCL){ EXDE = EXCL; EXN = EXCL.map(norm).filter(Boolean); } return EXN; };
const isExcl = f => {
  const EX = exclNorm();
  if(f.only && !EX.some(t => f.only.some(o => match(t, o)))) return true; // alternativa: solo si hace falta
  if(!EX.length) return false;
  const hay = [norm(f.n).replace(/\bsin [a-z]+/g,''), ...(f.k||[]).map(norm)];
  return EX.some(t => hay.some(h => h.trim() && match(t, h.trim())));
};
function opts(t, slot, rac, used){
  const subs = t[slot]; if(!subs) return [];
  return F.filter(f => {
    if(!subs.includes(f.s) || isExcl(f) || used.includes(f.id)) return false;
    if(slot==='p') return f.m.includes('P') && (!f.m.includes('G') || rac.G>=rac.P) && (!f.m.includes('C') || rac.C>=rac.P);
    if(slot==='c'||slot==='c2') return f.m==='C';
    return f.m==='G';
  });
}
function plan(t, rac, pf){
  // devuelve [[slot, raciones]] para hidratos y grasas restantes, o null si no encaja
  let C = rac.C, G = rac.G; const out = [];
  if(pf){ if(pf.m.includes('G')) G = rq(G-rac.P); if(pf.m.includes('C')) C = rq(C-rac.P); }
  if(C>0){ if(t.c&&t.c2&&C>=2){ out.push(['c',C-1],['c2',1]); } else if(t.c) out.push(['c',C]); else if(t.c2) out.push(['c2',C]); else return null; }
  if(G>0){ if(t.g&&t.g2&&G>=2){ out.push(['g',G-1],['g2',1]); } else if(t.g) out.push(['g',G]); else if(t.g2) out.push(['g2',G]); else return null; }
  return out;
}
function vegOpts(t){ return t.veg ? VEG.filter(v => v.v.includes(t.veg) && !isExcl({n:v.n,k:[v.n]})) : []; }

function build(t, rac, picks){
  const used = [], lines = [], chosen = {};
  const take = (slot) => {
    const op = slot==='p' ? pOpts(t, rac, used) : opts(t, slot, rac, used);
    let f = picks[slot] && op.find(o => o.id===picks[slot]);
    if(!f){ if(!op.length) return null; f = rnd(op); }
    used.push(f.id); chosen[slot] = f.id; return f;
  };
  let pf = null;
  if(rac.P>0){ if(!t.p) return null; pf = take('p'); if(!pf) return null; lines.push({slot:'p',f:pf,n:rac.P}); }
  const pl = plan(t, rac, pf); if(!pl) return null;
  for(const [slot,n] of pl){ const f = take(slot); if(!f) return null; lines.push({slot,f,n}); }
  if(!t.need.every(s => chosen[s])) return null;
  return {lines, chosen};
}
function restCount(t, rac, pf){
  const pl = plan(t, rac, pf); if(!pl) return 0; const slots = pl.map(x=>x[0]);
  if(!t.need.every(s => s==='p' ? !!pf : slots.includes(s))) return 0;
  let n = 1; for(const s of slots){ const k = opts(t, s, rac, pf?[pf.id]:[]).length; if(!k) return 0; n *= k; } return n;
}
function pOpts(t, rac, used){ return opts(t, 'p', rac, used).filter(pf => restCount(t, rac, pf) > 0); }
function countFor(t, rac){
  const vo = vegOpts(t).length; const vc = t.veg ? Math.max(1, vo*(vo-1)/2) : 1;
  const sab = (pf) => t.fixed ? 1 : ((pf && SAB[pf.s]) ? SAB[pf.s].length : 1);
  if(rac.P>0){ if(!t.p) return 0; return opts(t,'p',rac,[]).reduce((a,pf)=>a + restCount(t,rac,pf)*sab(pf), 0) * vc; }
  return restCount(t, rac, null) * vc;
}
function pickVeg(t, keep){
  const vo = vegOpts(t); if(!vo.length) return [];
  const res = (keep||[]).filter(id => vo.some(v=>v.id===id));
  const pool = vo.filter(v => !res.includes(v.id));
  while(res.length < Math.min(2, vo.length) && pool.length){ const i = Math.floor(Math.random()*pool.length); res.push(pool.splice(i,1)[0].id); }
  return res;
}
// ---------- Plato equilibrado: cantidades lógicas por alimento ----------
const CAPP = {ave:1.5,cerdo:1.5,ternera:1.5,pescado:1.5,azul:1.5,marisco:1.5,lata:1.5,huevo:1.5,tofu:1,soja:1,edamame:1,legumbre:1,claras:1,lacteo:1,polvo:1,fiambre:1,ahumado:1};
const MAXG = {ave:170,cerdo:150,ternera:150,pescado:220,azul:160,marisco:220,lata:180,legumbre:260,edamame:250,claras:250,lacteo:250,fiambre:140,ahumado:120,tofu:200,fruta:250,tuberculo:300,pan:90,grano:70,pasta:70};
function capRaw(f, savory){
  if(f.m.includes('P')) return CAPP[f.s] || 1.5;
  if(f.m==='C'){ if(f.s==='fruta') return savory ? 1 : 1.5; if(f.s==='cereal') return 1.5; return 2; }
  if(f.s==='aceite') return 1.5;
  return 1;
}
function capFood(f, savory){
  let c = capRaw(f, savory);
  if(f.g && MAXG[f.s]) c = Math.min(c, Math.max(0.5, Math.floor(MAXG[f.s] / f.g * 4) / 4));
  return c;
}
const COMP_P = {ave:['claras','fiambre'],cerdo:['claras','fiambre'],ternera:['claras'],pescado:['marisco','pescado'],azul:['marisco'],marisco:['pescado','marisco'],lata:['claras','marisco'],legumbre:['fiambre','ave'],tofu:['claras'],soja:['claras'],edamame:['claras'],huevo:['claras','fiambre'],claras:['fiambre'],lacteo:['polvo','lacteo'],polvo:['lacteo'],fiambre:['lacteo','claras'],ahumado:['lacteo','marisco']};
function companions(k, lines, savory){
  let subs = [];
  if(k==='P'){ const main = lines.find(l => l.f.m.includes('P')); subs = main ? (COMP_P[main.f.s] || ['huevo']) : (savory ? ['huevo','claras'] : ['lacteo','polvo']); }
  else if(k==='C'){ const mc = lines.find(l => l.f.m==='C'); subs = savory ? ((mc && ['pan','wrap','tortitas'].includes(mc.f.s)) ? ['fruta'] : ['pan','fruta']) : ['fruta','avena','cereal']; }
  else { const hasOil = lines.some(l => l.f.s==='aceite'); subs = savory ? (hasOil ? ['aguacate','aceituna','queso'] : ['aceite','aguacate']) : ['fruto_seco','crema','semilla','chocolate']; }
  if(k==='P') subs = subs.concat(savory ? ['claras','fiambre','ave','marisco','pescado','lata'] : ['lacteo','polvo','claras']);
  if(k==='C') subs = subs.concat(savory ? ['pan','grano','fruta'] : ['fruta','cereal','pan']);
  if(k==='G') subs = subs.concat(savory ? ['aceite','aguacate','aceituna','queso'] : ['fruto_seco','crema','semilla']);
  const res = [];
  subs.forEach(s => F.filter(f => f.s===s && f.m===k && !f.only && !isExcl(f) && !res.includes(f)).forEach(f => res.push(f)));
  return res;
}
function balance(lines, savory, store){
  const out = lines.map(l => Object.assign({}, l));
  const used = new Set(out.map(l => l.f.id));
  const need = {P:0,C:0,G:0};
  out.forEach(l => { const cp = capFood(l.f, savory); if(l.n > cp + 1e-9){ const e = l.n - cp; l.n = cp; [...l.f.m].forEach(k => need[k] += e); } });
  ['P','C','G'].forEach(k => out.forEach(l => { if(need[k] > 1e-9 && l.f.m===k){ const room = capFood(l.f, savory) - l.n; if(room > 1e-9){ const tk = Math.min(room, need[k]); l.n += tk; need[k] -= tk; } } }));
  let i = 0;
  for(const k of ['P','C','G']){
    let guard = 0;
    while(need[k] >= 0.24 && guard++ < 6){
      const cands = companions(k, out, savory).filter(f => !used.has(f.id));
      let f = cands.find(c => c.id === store['x'+k+guard]);
      if(!f){ f = cands.length ? cands[Math.floor(Math.random()*Math.min(cands.length, 3))] : null; }
      if(!f) break;
      store['x'+k+guard] = f.id;
      const n = rq(Math.min(need[k], capFood(f, savory)));
      if(n < 0.25) break;
      out.push({f, n, slot:'x'+k+(i++), extra:true}); used.add(f.id); need[k] -= n;
    }
    if(need[k] >= 0.24){ const big = out.filter(l => l.f.m===k).sort((a,b)=>b.n-a.n)[0] || out.filter(l => l.f.m.includes(k)).sort((a,b)=>b.n-a.n)[0]; if(big) big.n += need[k]; need[k] = 0; }
  }
  return out.filter(l => l.n >= 0.24).map(l => Object.assign(l, {n: rq(l.n)}));
}
function extraSteps(extras, savory, s){
  return extras.map(l => {
    const f = l.f;
    if(f.m.includes('P')){
      if(['lacteo','polvo'].includes(f.s)) return savory ? `Acompaña con ${f.d}.` : `Mezcla también ${f.d}.`;
      if(['fiambre','ahumado'].includes(f.s)) return `Añade ${f.d} en tiras al montar el plato.`;
      const c = cookP(f, s || 'pimienta', 'cocido'); return c ? 'Para completar la proteína: ' + c.charAt(0).toLowerCase() + c.slice(1) : `Añade ${f.d}.`;
    }
    if(f.m==='C'){ if(f.s==='fruta') return savory ? `De postre: ${f.d}.` : `Añade ${f.d} troceado por encima.`; if(f.s==='pan') return `Acompaña con ${f.d} tostado.`; return `Añade ${f.d}.`; }
    if(f.s==='aceite') return `Aliña con ${f.d} al servir.`;
    return `Añade ${f.d} por encima al servir.`;
  });
}
// ===== Alimentos extra y utilidades =====
F.push(
 {id:'sepia',n:'Sepia',t:'sepia',d:'la sepia',g:140,m:'P',s:'marisco',k:['sepia','marisco']},
 {id:'lubina',n:'Lubina',t:'lubina',d:'la lubina',g:123,m:'P',s:'pescado',k:['lubina','pescado']},
 {id:'mozza',n:'Perlas de mozzarella',t:'mozzarella',d:'las perlas de mozzarella',g:105,m:'PG',s:'mozza',k:['mozzarella','queso','lacteo']},
 {id:'datiles',n:'Dátiles',t:'dátiles',d:'los dátiles',g:30,m:'C',s:'fruta',k:['datil','fruta']},
 {id:'melon',n:'Melón',t:'melón',d:'el melón',g:270,m:'C',s:'fruta',k:['melon','fruta']},
 {id:'fideos',n:'Fideos',t:'fideos',d:'los fideos',g:30,raw:1,m:'C',s:'pasta',k:['fideos','pasta','gluten']}
);
DB.forEach((d: any,i: number) => { if(d[1]==='V' || !d[3]) return; const nm = d[0].charAt(0) + d[0].slice(1).toLowerCase(); const o = {id:'db'+i, n:nm, t:nm.toLowerCase(), d:'el '+nm.toLowerCase(), m:d[1], s:'db', casa:d[4].toLowerCase(), k:[], db:1, per:[d[5],d[6],d[7]]};
  if(d[2]==='UD'){ o.u = d[3]; o.one = 'ud'; o.many = 'uds'; } else o.g = d[3]; F.push(o); });
function amt(f,n){ if(f.u){ const q = Math.round(f.u*n*2)/2; return fmt(q)+' '+(q===1?f.one:f.many); } return Math.round(f.g*n)+' g'+(f.raw?' (crudo)':''); }
const MACN = {P:'Proteína',C:'Hidrato',G:'Grasa',PG:'Proteína + grasa',PC:'Proteína + hidrato',CG:'Hidrato + grasa'};
const SAVSUB = ['ave','cerdo','ternera','pescado','azul','marisco','lata','fiambre','ahumado','huevo','claras','tofu','soja','edamame','legumbre','grano','pasta','tuberculo','pan','tortitas','wrap'];
function isSav(meal, items){ return ['comida','cena'].includes(meal) || items.some(([id]) => SAVSUB.includes(byId(id).s)); }
function totals(items){ const t={P:0,C:0,G:0}; items.forEach(([id,r]) => [...byId(id).m].forEach(k => t[k]+=r)); return t; }
function scaleTo(items, rac){ const t = totals(items); const fac={}; ['P','C','G'].forEach(k => fac[k] = t[k]>0 ? rac[k]/t[k] : 1);
  return items.map(([id,r]) => { const ks=[...byId(id).m]; const f = ks.reduce((a,k)=>a+fac[k],0)/ks.length; return [id, Math.max(.25, rq(r*f))]; }); }
// «Ajustar»: escala el plato a sus raciones y, si le falta un macro que el plato no tiene (p. ej. proteína en un gazpacho), añade un alimento sencillo.
const RELLENO = {P:['batido','batidosl','pavol','jamonc'], C:['pani','manzana','tortitas'], G:['nueces','almendras','aceite']};
function ajustar(items, rac, excl){
  const a = scaleTo(items, rac); if(fits(a, rac)) return {items:a, added:[]};
  let b = null; try { b = allocTo(items, rac); } catch(e) { b = null; } if(b && fits(b, rac)) return {items:b, added:[]};
  const it = a.slice(); const added = []; const t = totals(it);
  ['P','C','G'].forEach(k => { const falta = rq((rac[k]||0) - t[k]); if(falta < .25) return;
    const f = RELLENO[k].map(byId).find(x => x && !excluido(x, excl) && !it.some(([id]) => id===x.id));
    if(f){ it.push([f.id, falta]); added.push(f); } });
  return {items: it, added};
}
function fits(items, rac){ const t = totals(items); return ['P','C','G'].every(k => Math.abs(t[k]-rac[k]) < .26); }
// ===== Motor automático (el mismo de Recetas FITMANPOWER) =====
function genRecipe(meal, rac, avoid){ avoid = avoid || []; EXCL = GENEXCL.slice();
  const cs = T.filter(t => !t.mineOnly && t.meals.includes(meal) && (!GENCUCH || t.cuchara) && countFor(t, rac) > 0);
  const fresh = cs.filter(t => !avoid.includes(t.id)); const pool = fresh.length ? fresh : cs;
  let t=null, b=null; for(let i=0; i<40 && !b; i++){ t = rnd(pool); b = t ? build(t, rac, {}) : null; }
  if(!b) return null;
  const x = {}; b.lines.forEach(l => x[l.slot] = l.f);
  const sav = isSav(meal, b.lines.map(l=>[l.f.id]));
  const bal = balance(b.lines, sav, {});
  const vs = pickVeg(t).map(id => VEG.find(v=>v.id===id)).filter(Boolean);
  const pf = x.p; const sabor = t.fixed || (pf && SAB[pf.s] ? rnd(SAB[pf.s]) : '');
  const steps = t.steps(x, sabor, joinY(vs.map(v=>v.d)) || 'las verduras que tengas').filter(Boolean).concat(extraSteps(bal.filter(l=>l.extra), sav, sabor));
  return {name:t.title(x), time:t.time, items: bal.map(l => [l.f.id, l.n]), veg: vs.map(v=>v.n), steps, sabor, src:'auto', tid:t.id, mod:false};
}
const PL = {
 des:[['Quesadilla de pavo y queso',[['wrap',1],['pavol',.5],['queso',1],['mandarina',.5]],'Orégano'],['Torrija exprés con crema de cacahuete',[['pani',1.5],['claras',.5],['cremacac',1]],'Canela'],['Pudding de chía y mango',[['chia',1],['skyr',.5],['mango',.5],['cornflakes',1]],'Bebida de soja sin azúcar'],['Muffins de huevo, pimiento y aceitunas',[['huevos',.5],['aceitunas',.5],['pani',1],['kiwi',.5]],'Pimiento y cebolla'],['Barritas de avena, plátano y cacahuete',[['avena',1],['platano',.5],['whey',.5],['cremacac',1]],'Canela'],['Arroz con leche proteico',[['arroz',1],['manzana',.5],['whey',.5],['nueces',1]],'Canela y limón'],['Crepe de avena con espinacas y queso',[['avena',1.5],['huevos',.5],['queso',.5]],'Espinacas y champiñones']],
 com:[['Poke de pollo teriyaki',[['pollo',1],['edamame',.5],['arroz',.5],['aguacate',1]],'Pepino, cebolleta, soja y jengibre'],['Albóndigas de pavo en tomate con cuscús',[['pavo',1.5],['cuscus',1],['aceite',1]],'Tomate, cebolla y comino'],['Pastel de boniato y pollo gratinado',[['pollo',1.5],['boniato',1],['queso',1]],'Cebolla, pimiento y tomate'],['Lomo adobado con patatas panaderas',[['cerdo',1.5],['patata',1],['aceite',1]],'Cebolla, pimiento y adobo'],['Fideuá exprés de sepia',[['sepia',1.5],['fideos',1],['aceite',1]],'Pimiento, tomate y caldo'],['Chili de ternera con arroz y aguacate',[['ternera',1.5],['arrozi',1],['aguacate',1]],'Tomate, cebolla y especias'],['Atún a la plancha con romesco y patata',[['atunf',1.5],['patata',1],['almendras',1]],'Tomate y pimiento asados']],
 cen:[['Crema de calabaza con pavo especiado',[['pavo',1.5],['patata',1],['pipas',1]],'Calabaza, cebolla y puerro'],['Pimientos rellenos de atún y arroz',[['atunl',1.5],['arroz',1],['queso',1]],'Pimientos, cebolla y tomate'],['Ramen casero de gambas y huevo',[['gambas',1],['huevos',.5],['fideosarroz',1],['aceite',.5]],'Caldo, champiñones y cebolleta'],['Pollo al ajillo con arroz',[['pollo',1.5],['arroz',1],['aceite',1]],'Ajo, perejil y ensalada'],['Shakshuka (huevos en salsa de tomate)',[['huevos',1],['claras',.5],['pani',1]],'Tomate, pimiento y cebolla'],['Ensalada César con pollo',[['pollo',1.5],['pani',1],['queso',1]],'Lechuga y salsa de mostaza'],['Lubina a la espalda con patata',[['lubina',1.5],['patata',1],['aceite',1]],'Ajo, pimentón y vinagre']],
 snk:[['Edamame con sal y lima',[['edamame',.5]],'Lima'],['Rollitos de pavo y queso',[['pavol',.5],['queso',.5]],'Pepino'],['Garbanzos crujientes especiados',[['garbanzos',.5]],'Especias'],['Brochetas caprese',[['mozza',.5]],'Tomate cherry y albahaca'],['Melón con jamón',[['melon',.5],['serrano',.25]],''],['Dátiles rellenos de crema de cacahuete',[['datiles',.5],['cremacac',.5]],'Canela'],['Mug de claras con espinacas',[['claras',1]],'Espinacas']]
};
const PLKEY = {desayuno:'des', media:'snk', comida:'com', merienda:'snk', cena:'cen'};
function fromPlantilla(meal, i, rac){ const k = PLKEY[meal]; let idx = i % 7;
  if(k==='snk'){ const all = PL.snk.map((r,j)=>j); const eq = all.filter(j => { const t = totals(PL.snk[j][1]); return ['P','C','G'].every(m => (t[m]>0) === (rac[m]>0)); });
    const sub = all.filter(j => { const t = totals(PL.snk[j][1]); return ['P','C','G'].every(m => t[m]===0 || rac[m]>0); }); const ok = eq.length ? eq : sub; if(ok.length) idx = ok[i % ok.length]; }
  const r = PL[k][idx];
  return {name:r[0], time: k==='snk'?'5 min':(k==='des'?'10 min':'20 min'), items: scaleTo(r[1], rac), veg: r[2] ? [r[2]] : [], steps: STEPS[k][idx].slice(), sabor:'', src:'plantilla', mod:false}; }
// ===== Estado =====
const MN = {desayuno:'Desayuno', media:'Media mañana', comida:'Comida', merienda:'Merienda', cena:'Cena'};
const ALLM = ['desayuno','media','comida','merienda','cena'];
const DAYS = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
function weekFrom(c, how){ GENEXCL = c.excl || []; const out = sinRepetir(weekFrom0(c, how), c); GENEXCL = []; return out; }
// Ningún plato se repite en la misma comida dentro de la semana (las meriendas de plantilla u hoja tienen pocas opciones):
// si sale repetido, se cambia por una receta del generador con las mismas raciones.
function sinRepetir(w, c){ c.meals.forEach(m => { const vistos = new Set(), tids = [];
  w.forEach(day => { const r = day[m]; if(!r) return; if(r.tid) tids.push(r.tid);
    if(vistos.has(r.name)){ for(let k=0; k<12; k++){ const x = genRecipe(m, c.rac[m], tids); if(x && !vistos.has(x.name)){ day[m] = x; if(x.tid) tids.push(x.tid); break; } } }
    vistos.add(day[m].name); }); }); return w; }
// Reparte las raciones de la clienta entre los ingredientes de una receta del recetario
function allocTo(items, t){ const q = x => Math.max(.25, Math.round(x*4)/4); const ids = items.map(([id]) => id); const tp = {}; ids.forEach(id => tp[id] = [...byId(id).m].filter(k => 'PCG'.includes(k)));
  const rac = {}; const mixed = ids.filter(id => tp[id].length > 1); const pureOf = k => ids.filter(id => tp[id].length===1 && tp[id][0]===k);
  const mixSum = k => mixed.filter(id => tp[id].includes(k)).reduce((a,id) => a + rac[id], 0);
  mixed.forEach(id => { const lim = Math.min(...tp[id].map(k => t[k])); rac[id] = lim >= .5 ? .5 : .25; });
  mixed.forEach(id => { if(tp[id].some(k => pureOf(k).length && t[k] - mixSum(k) < .5)) rac[id] = .25; });
  const drop = new Set();
  ['P','C','G'].forEach(k => { const rem = t[k] - mixSum(k); const pure = pureOf(k);
    if(pure.length){ if(rem <= 0) pure.forEach(id => rac[id] = .25);
      else if(rem / pure.length < .5){ rac[pure[0]] = q(rem); pure.slice(1).forEach(id => drop.add(id)); }
      else pure.forEach(id => rac[id] = q(rem / pure.length)); }
    else if(rem > 0){ const mk = mixed.filter(id => tp[id].includes(k)); mk.forEach(id => rac[id] = q(rac[id] + rem / mk.length)); } });
  return clampRange(ids.filter(id => !drop.has(id)).map(id => [id, rac[id]])); }
function weekHoja(c){ const w = [], used = {}; for(let d=0; d<7; d++){ const day = {}; c.meals.forEach(m => { const k = MK[m]; const pool = HOJA.map((r,i) => [r,i]).filter(([r]) => r.meal===k || (k==='cen' && r.meal==='com') || (k==='com' && r.meal==='cen'));
    const need = ['P','C','G'].filter(x => c.rac[m][x] > 0); const has = r => { const s = new Set(); r.items.forEach(([id]) => [...byId(id).m].forEach(x => s.add(x))); return s; };
    const good = pool.filter(([r]) => { const s = has(r); return need.every(x => s.has(x)) && [...s].every(x => !'PCG'.includes(x) || need.includes(x)); });
    const pool2 = good.length ? good : pool.filter(([r]) => need.every(x => has(r).has(x))).length ? pool.filter(([r]) => need.every(x => has(r).has(x))) : pool;
    used[m] = used[m] || []; let opts = pool2.filter(([r,i]) => !used[m].includes(i)); if(!opts.length){ used[m] = []; opts = pool2; }
    const [r,i] = opts[Math.floor(Math.random() * opts.length)]; /* al azar: cada menú creado desde el recetario sale distinto */ used[m].push(i); const dd = {name:r.name, time:r.time, items: allocTo(r.items, c.rac[m]), veg: r.veg.slice(), steps: [], sabor:'', src:'plantilla', hj:i, mod:false}; dd.steps = prepFor(dd); day[m] = dd; }); w.push(day); } return w; }
function weekFrom0(c, how){ if(how==='hoja') return weekHoja(c); const w = [], used = {}; for(let d=0; d<7; d++){ const day={}; c.meals.forEach((m,mi) => { used[m] = used[m] || []; if(how==='auto'){ const r = genRecipe(m, c.rac[m], used[m]); if(r){ used[m].push(r.tid); if(used[m].length >= 5) used[m].shift(); } day[m] = r; } else day[m] = fromPlantilla(m, d + (m==='merienda'?3:0), c.rac[m]); }); w.push(day); } return w; }
function dayRac(c){ const t={P:0,C:0,G:0}; c.meals.forEach(m => ['P','C','G'].forEach(k => t[k]+=c.rac[m][k])); return t; }
// ===== Imagen del plato (sin fotos: ilustración por tipo) =====
const EMO = {ave:'🍗',cerdo:'🥩',ternera:'🥩',pescado:'🐟',azul:'🐟',marisco:'🦐',lata:'🐟',huevo:'🍳',claras:'🍳',lacteo:'🥣',polvo:'🥤',fiambre:'🥪',ahumado:'🐟',legumbre:'🫘',tofu:'🥢',soja:'🥢',edamame:'🫛',mozza:'🧀'};
const EMOK = [[/pollo|pavo|tiras de pollo/,'🍗'],[/ternera|carne|hamburguesa|lomo|cerdo/,'🥩'],[/gamba|langostino|calamar|pulpo|mejill/,'🦐'],[/merluza|bacalao|pescado|atun|salmon|caballa|dorada|sardina|mero/,'🐟'],[/huevo|clara/,'🍳'],[/legumbre|garbanzo|lenteja|alubia|soja texturizada/,'🫘'],[/yogur|kefir|cottage|queso fresco batido|skyr/,'🥣'],[/pan |pan$|tostada|tortilla de trigo|wasa/,'🥪'],[/fruta|melon|fresa|kiwi|platano|manzana|pina/,'🍓']];
function dishEmoji(r){ const nm = r.items.map(([id]) => byId(id)).filter(Boolean).map(f => norm(f.n)); for(const [re,e] of EMOK){ if(nm.some(x => re.test(x))) return e; } const p = r.items.map(([id])=>byId(id)).find(f => f && f.m.includes('P')); if(p && EMO[p.s]) return EMO[p.s];
  const c = r.items.map(([id])=>byId(id)).find(f => f && f.m.includes('C')); if(c) return c.s==='fruta' ? '🍓' : (c.s==='avena'||c.s==='cereal' ? '🥣' : (c.s==='pan'||c.s==='wrap' ? '🥪' : '🍽️')); return '🥜'; }
const PRESETS = {'10':{desayuno:{P:.5,C:1.5,G:1},comida:{P:1.5,C:1,G:1},cena:{P:1.5,C:0,G:1},snack:{P:.5,C:.5,G:0},snacks:1}, '11':{desayuno:{P:.5,C:1.5,G:1},comida:{P:1.5,C:1,G:1},cena:{P:1.5,C:1,G:1},snack:{P:.5,C:.5,G:0},snacks:1}, '12':{desayuno:{P:.5,C:1.5,G:1},comida:{P:1.5,C:1,G:1},cena:{P:1.5,C:1,G:1},snack:{P:.5,C:.5,G:0},snacks:2}, '13':{desayuno:{P:.5,C:1.5,G:1},comida:{P:1.5,C:1,G:1.5},cena:{P:1.5,C:1,G:1.5},snack:{P:.5,C:.5,G:0},snacks:2}, '14':{desayuno:{P:.5,C:1.5,G:1},comida:{P:2,C:1.5,G:1.5},cena:{P:1.5,C:1,G:1.5},snack:{P:.5,C:.5,G:0},snacks:2}, '15':{desayuno:{P:.5,C:1.5,G:1.5},comida:{P:2,C:2,G:1.5},cena:{P:1.5,C:1,G:1.5},snack:{P:.5,C:.5,G:0},snacks:2}, '16':{desayuno:{P:.5,C:1.5,G:1.5},comida:{P:2,C:2,G:2},cena:{P:1.5,C:1.5,G:1.5},snack:{P:.5,C:.5,G:0},snacks:2}, '17':{desayuno:{P:1.5,C:1.5,G:1.5},comida:{P:2,C:2,G:2},cena:{P:1.5,C:1.5,G:1.5},snack:{P:.5,C:.5,G:0},snacks:2}, '19':{desayuno:{P:1,C:1.5,G:1.5},comida:{P:2,C:1.5,G:1.5},cena:{P:2,C:1.5,G:1.5},snack:{P:.5,C:1,G:1},snacks:2}, '21':{desayuno:{P:1,C:1,G:2},comida:{P:1.5,C:2,G:2},cena:{P:1.5,C:2,G:2},snack:{P:1,C:.5,G:1.5},snacks:2}};
// ===== Recetario del equipo: clasificación, preparación al estilo de la app y reglas de cantidades =====
const SKW = [[/clara/,'claras'],[/huevo/,'huevo'],[/pavo en lonchas|jamon|fiambre|taquitos|lacon|lomo embuchado|pechuga de pavo cocida|braseada/,'fiambre'],[/pollo|pavo|pechuga/,'ave'],[/ternera|vacuno|carne picada|hamburguesa|cerdo|lomo|solomillo/,'ternera'],[/ahumad/,'ahumado'],[/salmon|caballa|sardina|atun fresco|bonito/,'azul'],[/atun claro|atun en|en conserva de|lata/,'lata'],[/merluza|bacalao|dorada|lubina|pescado|mero|rape|calamar/,'pescado'],[/gamba|langostino|pulpo|sepia|mejillon/,'marisco'],[/garbanzo|lenteja|alubia|legumbre/,'legumbre'],[/tofu/,'tofu'],[/soja texturizada/,'soja'],[/whey|proteina en polvo|batido de proteina/,'polvo'],[/yogur|kefir|skyr|cottage|queso fresco batido|requeson|queso untar|philadelphia|queso de untar/,'lacteo'],[/arroz|quinoa|cuscus|cous|bulgur/,'grano'],[/pasta|tallarin|fideo|espagueti|macarron|noodle/,'pasta'],[/patata|boniato|batata/,'tuberculo'],[/^pan|tostada|wasa|biscote|tortilla(s)? de trigo|fajita|thins/,'pan'],[/avena|cereal|cornflakes|muesli|granola|crunchy|weetabix/,'avena'],[/aceite/,'aceite'],[/almendra|nuez|nueces|anacardo|avellana|cacahuete|pistacho|frutos secos|semillas|crema de|mantequilla de|cacao/,'fseco'],[/aguacate|guacamole/,'aguacate'],[/gazpacho|salmorejo/,'frio'],[/queso/,'queso'],[/leche|nata/,'leche'],[/fresa|frutos rojos|fruta|platano|manzana|kiwi|melon|pina|pera|naranja|mango|mandarina|higo|melocoton/,'fruta']];
function cleanName(n){ return n.replace(/\s*\(.*$/,'').replace(/\s*\/.*$/,'').toLowerCase().trim(); }
function artOf(t){ const w = t.split(' ')[0]; return /as$/.test(w) ? 'las ' : /[oe]s$/.test(w) ? 'los ' : /a$/.test(w) ? 'la ' : 'el '; }
F.forEach(f => { if(!f.db) return; const k = norm(f.n); const hit = SKW.find(([re]) => re.test(k)); f.s = hit ? hit[1] : 'otro'; f.t = cleanName(f.n); f.d = artOf(f.t) + f.t; });
const RANG = [[/huevo/,1,3,'U'],[/clara/,100,300],[/jamon|fiambre|lonchas|taquitos|lomo embuchado/,30,100],[/pollo|pavo|ternera|vacuno|cerdo|lomo|carne|hamburguesa/,100,250],[/merluza|bacalao|atun|salmon|dorada|lubina|sardina|caballa|pescado|gamba|langostino|calamar|pulpo|sepia|mejillon/,100,300],[/soja texturizada/,20,50],[/tofu/,100,300],[/(garbanzo|lenteja|alubia|legumbre).*(conserva|bote|cocid|elegir)|legumbres en conserva/,100,250],[/^(patata|boniato|batata)/,130,400],[/^(arroz|pasta|fideo|quinoa|cous|tallarin)/,30,120],[/avena|cereal|cornflakes|muesli|granola|crunchy/,15,45],[/almendra|nuez|nueces|anacardo|avellana|cacahuete|pistacho|frutos secos|cacao|semillas/,7.5,30],[/^(fruta|fresa|platano|manzana|kiwi|melon|pina|pera|naranja|mango)/,100,300],[/^(aceite|mantequilla|mayonesa)/,5,20],[/leche/,150,500],[/yogur|kefir|skyr/,100,300],[/aguacate|guacamole/,25,100]];
function clampRange(items){ return items.map(it => { const f = byId(it[0]); if(!f) return it; const k = norm(f.n); const rg = RANG.find(([re]) => re.test(k)); if(!rg) return it; const per = f.u || f.g; if(!per) return it;
  let n = it[1], q = per*n; if(q < rg[1]) n = rg[1]/per; if(q > rg[2]) n = rg[2]/per; if(f.u) n = Math.max(1/f.u, Math.round(n*f.u)/f.u); return [it[0], Math.round(n*100)/100].concat(it.slice(2)); }); }
function classify(r){ const nm = norm(r.name); const fs = r.items.map(([id]) => byId(id)).filter(Boolean); const has = s => fs.some(f => f.s===s);
  if(/tostad|tortitas|francesas|megayogur|gachas|kefir|pan tumaca|porridge|bol de|desayuno/.test(nm) || (has('avena') && !has('ave'))) return 'des';
  if(/melon con|especiados|palomitas|polos|bolitas|con frutos rojos|palitos/.test(nm) || fs.length <= 2 && !fs.some(f => ['ave','ternera','pescado','azul','marisco'].includes(f.s))) return 'snk';
  if(/gazpacho|salpicon|wok|fajita|tortilla|sopa|crema de|berenjena|pisto|merluza|revuelto|pescado blanco/.test(nm)) return 'cen';
  return 'com'; }
function dishType(nm){ nm = norm(nm);
  for(const [re,t] of [[/ensalada|salpicon/,'ensalada'],[/megayogur|kefir|bol de|cottage con|yogur|gachas/,'bol'],[/tortitas|francesas|bizcocho|fitmancocho/,'tortitas'],[/tostad|pan tumaca|sandwich|panini/,'tostada'],[/fajita|wrap|fajipiz/,'fajita'],[/gazpacho|salmorejo/,'frio'],[/tortilla|revuelto/,'tortilla'],[/puchero|guiso|potaje|curry|caldoso|sopa|crema de|cocido|garbanzos con|lentejas|alubias/,'cuchara'],[/wok|salteado|arroz con|pasta con|tallarin|chino|fideua/,'wok'],[/horno|asado|rellen|bandeja|papillote|pastel|gratinad|lasa/,'horno'],[/melon con|especiados|palomitas/,'snack']]) if(re.test(nm)) return t;
  return 'plancha'; }
const cap1 = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
function cookCarb(c, cold){ if(!c) return null; const e = cold ? ' Deja que se enfríe.' : '';
  switch(c.s){ case 'grano': return `Cuece ${c.d} en caldo con una hoja de laurel (unos 15 min) y escúrrelo.${e}`; case 'pasta': return `Cuece ${c.d} al dente en agua con sal.${e}`;
    case 'tuberculo': { const o = /^la /.test(c.d) ? 'a' : 'o'; return `Lava ${c.d}, córtal${o} en dados y hazl${o} 6-8 min en el microondas tapad${o} con un chorrito de agua (o 30 min al horno a 200 °C).${e}`; } case 'pan': return `Tuesta ${c.d}.`;
    case 'legumbre': return `Escurre y enjuaga ${c.d} bajo el grifo.`; case 'fruta': return `Trocea ${c.d}.`; default: return null; } }
function cookProt(p, sab, mode){ if(!p) return null;
  if(['ave','ternera','pescado','azul','marisco','lata','fiambre','ahumado'].includes(p.s)){ const t = cookP(Object.assign({}, p, {s: p.s==='ternera' ? 'ternera' : p.s}), sab); if(t) return t; }
  if(p.s==='huevo') return mode==='cocido' ? `Cuece ${p.d} 10 min; después enfría en agua fría, pela y corta.` : mode==='poche' ? `Pon agua a hervir con unas gotas de vinagre, baja el fuego, haz un remolino con una cuchara y echa el huevo con cuidado: 3 min sin tocarlo.` : `Bate ${p.d} con una pizca de sal y cuájalo en la sartén con unas gotas de aceite, sin remover para que quede jugoso.`;
  if(p.s==='claras') return `Bate ${p.d} con una pizca de sal y pimienta.`; if(p.s==='tofu') return `Seca ${p.d}, córtalo en dados y dóralo 5 min en la sartén con ${sab||'pimentón y ajo en polvo'}.`;
  if(p.s==='soja') return `Hidrata ${p.d} 10 min en caldo caliente y escúrrela bien.`; if(p.s==='legumbre') return `Escurre y enjuaga ${p.d}.`; return null; }
function fatTxt(g){ if(!g) return null; switch(g.s){ case 'aceite': return `aliña con ${g.d} en crudo`; case 'aguacate': return `añade ${g.d} en láminas`; case 'queso': return `añade ${g.d} desmenuzado o rallado`; case 'fseco': return `termina con ${g.d} por encima`; default: return `añade ${g.d}`; } }
function prepFor(r){ const fs = r.items.map(([id]) => byId(id)).filter(Boolean); const nm = norm(r.name); const tp = dishType(r.name);
  const PS = ['ave','ternera','pescado','azul','marisco','lata','fiambre','ahumado','huevo','claras','tofu','soja'];
  const prot = fs.filter(f => PS.includes(f.s)), lact = fs.filter(f => ['lacteo','polvo'].includes(f.s)), leg = fs.filter(f => f.s==='legumbre'), carb = fs.filter(f => ['grano','pasta','tuberculo','pan','avena'].includes(f.s));
  const fruit = fs.filter(f => f.s==='fruta'), fat = fs.filter(f => ['aceite','aguacate','queso','fseco','otro'].includes(f.s) && !f.m.includes('P') || (f.s==='queso')), cold = fs.filter(f => f.s==='frio'), milk = fs.filter(f => f.s==='leche');
  const p0 = prot[0], sab = r.sabor || (p0 && SAB[p0.s] ? SAB[p0.s][0] : 'sal, pimienta y ajo en polvo'); r.sabor = r.sabor || (p0 && SAB[p0.s] ? sab : '');
  const veg = (r.veg && r.veg.length ? r.veg.join(', ').toLowerCase() : 'las verduras que más te gusten'); const D = a => joinY(a.map(f => f.d));
  const fatEnd = fat.length ? cap1(joinY(fat.map(fatTxt))) + '.' : null; const out = [];
  switch(tp){
    case 'ensalada': prot.forEach(p => out.push(cookProt(p, sab, 'cocido'))); carb.forEach(c => out.push(cookCarb(c, true))); leg.forEach(l => out.push(cookCarb(l)));
      out.push(`Pon de base ${veg} en un bol grande.`); out.push(`Añade ${D(prot.concat(leg, lact, carb, fruit)) || 'el resto de ingredientes'}.`); out.push(`Aliña justo antes de comer${fat.length ? ': ' + joinY(fat.map(fatTxt)) : ''}, un chorrito de vinagre o limón, sal y pimienta.`); break;
    case 'bol': out.push(`Pon ${D(lact.filter(f => f.s!=='polvo')) || D(milk) || 'la base'} en un bol${lact.some(f => f.s==='polvo') ? ' y mézclalo con ' + D(lact.filter(f => f.s==='polvo')) : ''}.`);
      if(carb.length || fruit.length) out.push(`Añade por encima ${D(carb.concat(fruit))}${fruit.length ? ' troceada' : ''}.`); if(fat.length) out.push(fatEnd); out.push('Si te apetece, espolvorea canela: le da un toque dulce sin añadir nada.'); break;
    case 'tortitas': out.push(`Bate ${D(prot.concat(carb.filter(c => c.s==='avena'))) || 'los ingredientes'}${milk.length ? ' con un chorrito de ' + milk[0].t : ''} hasta tener una masa lisa.`);
      if(carb.some(c => c.s==='pan')) out.push(`Empapa ${D(carb.filter(c => c.s==='pan'))} en la mezcla con canela.`);
      out.push('Cocina en una sartén antiadherente a fuego medio con unas gotas de aceite, 2 min por cada lado, hasta que se doren.'); if(lact.length || fat.length || fruit.length) out.push(`Sirve con ${D(lact.concat(fat, fruit))} por encima.`); break;
    case 'tostada': carb.forEach(c => out.push(cookCarb(c))); if(/tomate/.test(veg)) out.push('Ralla un tomate maduro por encima con una pizca de sal.');
      fs.filter(f => f.s==='aguacate').forEach(a => out.push(`Machaca ${a.d} con sal y unas gotas de limón y úntalo.`)); lact.forEach(l => out.push(`Unta ${l.d}.`));
      prot.forEach(p => out.push(['fiambre','ahumado','lata'].includes(p.s) ? `Coloca ${p.d} por encima.` : cookProt(p, sab, /poch/.test(nm) ? 'poche' : /cocid/.test(nm) ? 'cocido' : 'tortilla')));
      fs.filter(f => ['aceite','fseco'].includes(f.s)).forEach(g => out.push(cap1(fatTxt(g)) + '.')); if(fruit.length) out.push(`Acompaña con ${D(fruit)}.`); break;
    case 'fajita': out.push(`Saltea ${veg} 4 min a fuego fuerte.`); prot.forEach(p => out.push(cookProt(p, sab))); out.push(`Calienta ${D(carb) || 'la tortilla'} 30 segundos en la sartén, rellena con todo${fat.length ? ' y ' + joinY(fat.map(fatTxt)) : ''} antes de cerrar.`); out.push('Truco: que sobre relleno de verdura, así queda un plato grande y saciante.'); break;
    case 'frio': out.push(`Sirve ${D(cold)} bien frío.`); prot.forEach(p => out.push(cookProt(p, sab, 'cocido'))); carb.forEach(c => out.push(cookCarb(c))); out.push(`Acompaña con ${veg} salteadas o en ensalada${fat.length ? ', y ' + joinY(fat.map(fatTxt)) : ''}.`); break;
    case 'tortilla': carb.filter(c => c.s==='tuberculo').forEach(c => out.push(cookCarb(c))); out.push(`Pocha ${veg} en la sartén con una gota de aceite.`);
      out.push(`Bate ${D(prot.filter(p => ['huevo','claras'].includes(p.s))) || 'los huevos'} con sal, mézclalo con lo anterior y cuaja a fuego medio; dale la vuelta con ayuda de un plato.`);
      prot.filter(p => !['huevo','claras'].includes(p.s)).forEach(p => out.push(['fiambre','lata'].includes(p.s) ? `Añade ${p.d} picado dentro o sírvelo aparte.` : cookProt(p, sab))); carb.filter(c => c.s==='pan').forEach(c => out.push(`Acompaña con ${c.d} tostado.`)); if(fatEnd) out.push(fatEnd); break;
    case 'cuchara': out.push(`Sofríe ${veg} a fuego suave 6-8 min${fs.some(f => f.s==='aceite') ? ' con ' + fs.find(f => f.s==='aceite').d : ' con una gota de aceite'}.`);
      out.push(`Añade ${/curry/.test(nm) ? 'una cucharadita de curry' : 'pimentón, comino y una hoja de laurel'} y remueve 30 segundos.`);
      prot.filter(p => ['ave','ternera','fiambre'].includes(p.s)).forEach(p => out.push(`Incorpora ${p.d} en dados y dóralo 3 min.`));
      const cc = leg.concat(carb.filter(c => ['tuberculo','grano','pasta'].includes(c.s))); if(cc.length) out.push(`Añade ${D(cc)}${carb.some(c => c.s==='tuberculo') ? ' (la patata, cascada para que espese el caldo)' : ''}, 2 cucharadas de tomate triturado y caldo o agua hasta cubrir. Cuece 20 min.`);
      prot.filter(p => ['pescado','azul','marisco','lata','huevo'].includes(p.s)).forEach(p => out.push(`En los últimos 4-5 min añade ${p.d}.`)); lact.forEach(l => out.push(`Fuera del fuego, mezcla ${l.d}.`));
      out.push('Para toda la familia: multiplica las cantidades por el número de personas y cocínalo en una olla grande. Reparte en partes iguales y quédate con tu plato; quien quiera más, que repita de la olla.'); out.push('Se congela muy bien en tuppers individuales.'); break;
    case 'wok': carb.forEach(c => out.push(cookCarb(c))); out.push(`Saltea ${veg} a fuego fuerte 3-4 min${fs.some(f => f.s==='aceite') ? ' con ' + fs.find(f => f.s==='aceite').d : ''}.`); prot.forEach(p => out.push(cookProt(p, sab)));
      lact.concat(milk).forEach(l => out.push(`Añade ${l.d} y remueve hasta que quede una salsa cremosa.`)); out.push(`Mezcla todo${carb.length ? ' con ' + D(carb) : ''} en la sartén 1 minuto más con ${/curry/.test(nm) ? 'curry' : 'un chorrito de salsa de soja'}.`); break;
    case 'horno': out.push('Precalienta el horno a 200 °C.'); out.push(`Pon en una bandeja ${veg}${carb.length ? ' y ' + D(carb) + ' en rodajas' : ''}${fs.some(f => f.s==='aceite') ? ' con ' + fs.find(f => f.s==='aceite').d : ''}, sal y especias.`);
      prot.forEach(p => out.push(`Coloca encima ${p.d} sazonado con ${sab}${fruit.length ? ' y ' + D(fruit) + ' en taquitos' : ''}.`)); out.push(`Hornea 25-30 min${prot.some(p => ['pescado','azul'].includes(p.s)) ? ' (el pescado, solo los últimos 12-15 min)' : ''}.`); break;
    case 'snack': if(/especiados/.test(nm)){ out.push(`Escurre bien ${D(leg) || 'los garbanzos'} y sécalos con papel.`); out.push('Mézclalos con zumo de limón, pimentón, comino y ajo en polvo.'); out.push('Hornéalos 35-40 min a 200 °C, removiendo de vez en cuando, hasta que crujan.'); }
      else out.push(`Prepara ${D(fs)} y ¡listo! Un snack rápido y saciante.`); break;
    default: prot.forEach(p => out.push(cookProt(p, sab))); leg.forEach(l => out.push(cookCarb(l))); carb.forEach(c => out.push(cookCarb(c))); out.push(`Saltea ${veg} con ajo 4-5 min.`); lact.forEach(l => out.push(`Añade ${l.d}.`)); if(fatEnd) out.push(fatEnd);
  }
  return out.filter(Boolean); }
const GENW = new Set(['de','del','la','el','los','las','en','con','y','al','pechuga','filete','lonchas','claro','natural','grande','cocidos','cocido','peladas','conserva','fresco','fresca','tiras','taquitos','a','elegir','blanco']);
function keyWords(t){ return t.split(/[\s/,]+/).filter(w => w.length > 2 && !GENW.has(w)); }
function renameDish(name, oldF, newF){ const nk = keyWords(newF.t); if(!nk.length) return name; const nn = norm(name);
  for(const w of keyWords(oldF.t)){ const root = norm(w).replace(/(es|s)$/,''); const m = nn.match(new RegExp('\\b' + root + '\\w*')); if(m){ const i = m.index; return name.slice(0, i) + nk[0] + name.slice(i + m[0].length); } }
  return name; }
function afterSwap(r, oldId, newIds){ if(r.hj != null || r.src==='plantilla' || r.src==='auto'){ const of = byId(oldId), nf = byId(newIds[0]); if(of && nf) r.name = cap1(renameDish(r.name, of, nf)); r.sabor = ''; r.steps = prepFor(r); } }
HOJA.forEach(r => { r.items = r.items.map(it => it.slice()); r.meal = classify(r); r.steps = prepFor(r); });

function libAll(lib){ const out = []; HOJA.forEach((r,i) => out.push(Object.assign({key:'hj|'+i, src:'Recetario FITMANPOWER'}, r))); ['des','com','cen','snk'].forEach(k => PL[k].forEach((r,i) => out.push({key:'pl|'+k+'|'+i, name:r[0], meal:k, src:'Plantilla FITMANPOWER', items:r[1], veg:r[2]?[r[2]]:[], steps:STEPS[k][i], time: k==='snk'?'5 min':(k==='des'?'10 min':'20 min')})));
  (lib||[]).forEach((r,i) => out.push(Object.assign({key:'lib|'+(r.id||i), src:r.src||'Guardada del generador'}, r))); return out; }
const MK = {desayuno:'des', media:'snk', comida:'com', merienda:'snk', cena:'cen'}; const MKN = {des:'Desayuno', com:'Comida', cen:'Cena', snk:'Snack / merienda'};
// ===== Topes lógicos por alimento (rangos FITMANPOWER) =====
const TOPES=[
 [/^(pan|tostada|biscote|bollito|base pizza|masa)/,null,"ANY"],
 [/soja texturizada/,50,"G"],[/tofu/,300,"G"],
 [/jamon|fiambre|lonchas|lacon|lomo embuchado|chorizo|bacon|panceta|tocino/,100,"G"],
 [/huevo/,3,"UD"],
 [/(alubia|garbanzo|lenteja|legumbre).*(conserva|bote|elegir)/,250,"G"],
 [/^(patata|boniato|batata|yuca|platano macho)/,400,"G"],
 [/^(arroz|pasta|fideos|quinoa|cous|bulgur|noodles|noddles|gnoquis|ñoquis)/,120,"G"],
 [/avena|cereal|cornflakes|muesli|granola|weetabix|special k|crunchy/,45,"G"],
 [/almendra|anacardo|avellana|cacahuete|nuez|nueces|pistacho|pipas|frutos secos|cacao|chocolat|semillas/,30,"G"],
 [/^(aceite|mantequilla|mayonesa|manteca)/,20,"G"],
 [/aguacate|guacamole/,100,"G"],
 [/leche|bebida de (soja|avena|almendra|arroz)|bebida soja/,500,"ML"],[/leche/,500,"G"],
 [/yogur|skyr|kefir|cuajada|fage|queso fresco batido/,300,"G"],
 [/merluza|bacalao|atun|salmon|dorada|lubina|sardina|caballa|emperador|mero|trucha|besugo|pargo|lenguado|pescada|brotola|salmonete|jurel|calamar|pulpo|langostino|gamba|mejillon|almeja|fletan|txitxarro|verdel|abadejo|boqueron|anchoa/,300,"G"],
 [/pollo|pavo|ternera|vacuno|cerdo|lomo|solomillo|conejo|cordero|codorniz|carne|hamburguesa|higado|carrillera|jabali|corzo|seitan|saitan/,250,"G"],
 [/manzana|pera|platano|kiwi|naranja|mandarina|melocoton|ciruela|fresa|frutos rojos|arandano|mango|piña|uva|caqui|higo|melon|sandia|fruta|albaricoque/,300,"G"],
];
function tope(f){for(const [re,max,u] of TOPES){if(!re.test(f.key))continue;if(u==="ANY")return null;if(u===f.u)return max}return null}

function fitsTope(f, n){ const key = norm(f.n); const u = f.u ? 'UD' : 'G'; for(const [re,max,uu] of TOPES){ if(!re.test(key)) continue; if(uu==='ANY') return true; if(uu===u) return (f.u ? f.u*n : f.g*n) <= max + 1e-9; } return true; }
// ===== Equivalencias con toda la base de datos =====
const SPLIT = {PG:[['pollo','aceite'],['pavo','aguacate'],['merluza','aceite']], PC:[['pollo','arroz'],['pavo','patata'],['merluza','pani']], CG:[['pani','aceite'],['avena','nueces']]};
function eqList(id, n, q){ const f = byId(id); q = norm(q||'');
  const pool = F.filter(x => x.id!==id && x.m===f.m && !x.only && fitsTope(x, n) && (!q || norm(x.n).includes(q)));
  pool.sort((a,b) => ((b.s===f.s)-(a.s===f.s)) || ((!b.db)-(!a.db)) || a.n.localeCompare(b.n,'es'));
  const seenN = new Set([norm(f.n)]); const uniq = pool.filter(x => { const k = norm(x.n).replace(/\s*\(.*$/,''); if(seenN.has(k)) return false; seenN.add(k); return true; });
  pool.length = 0; uniq.forEach(x => pool.push(x));
  return pool.slice(0, q ? 40 : 14).map(x => ({items:[[x.id,n]], label:x.n, q:amt(x,n), casa:x.casa||''}))
    .concat(q ? [] : (SPLIT[f.m]||[]).map(([a,b2]) => ({items:[[a,n],[b2,n]], label:byId(a).n+' + '+byId(b2).n, q:amt(byId(a),n)+' + '+amt(byId(b2),n), split:true}))); }
function eqGroup(m, n, q){ q = norm(q||''); const seen = new Set();
  return F.filter(x => x.m===m && !x.only && fitsTope(x, n) && (!q || norm(x.n).includes(q))).sort((a,b) => ((!b.db)-(!a.db)) || a.n.localeCompare(b.n,'es'))
    .filter(x => { const k2 = norm(x.n).replace(/\s*\(.*$/,''); if(seen.has(k2)) return false; seen.add(k2); return true; }).slice(0, q ? 40 : 14).map(x => ({items:[[x.id,n]], label:x.n, q:amt(x,n), casa:x.casa||''})); }
function fromLib(key, m, rac, lib){ const r = libAll(lib).find(x => x.key===key); if(key.startsWith('hj')){ const dd = {name:r.name, time:r.time, items: allocTo(r.items, rac), veg: r.veg.slice(), steps: [], sabor:'', src:'plantilla', hj:+key.split('|')[1], mod:false}; dd.steps = prepFor(dd); return dd; } return {name:r.name, time:r.time, items: scaleTo(r.items, rac), veg: r.veg.slice(), steps: r.steps.slice(), sabor: r.sabor||'', src: r.key.startsWith('pl')?'plantilla':'auto', mod:false}; }
// ===== Evaluación inicial: exclusiones y calculadora =====
const EXKW = ['lactosa','gluten','frutos secos','marisco','huevo','pescado','lechuga','cebolla','ajo','soja','cacahuete','nueces','fresa','kiwi','pimiento','tomate','champiñon','setas','cerdo','ternera'];
function exclFrom(a){ const out = []; const nq = String(a.noQuiere||'').trim(); const none = /^(no|nada|ninguno|ninguna|todo|no tengo)|todo .*(me gusta|puedo)/i;
  if(nq && !none.test(nq)) nq.split(/,|;|\by\b/i).map(s => s.trim().toLowerCase()).filter(s => s && s.length < 30).forEach(s => out.push(s));
  const al = norm(a.alergia||''); EXKW.forEach(kw => { if(al.includes(norm(kw))) out.push(kw); }); return [...new Set(out)]; }
const PASOS = {'Menos de 5.000':4000,'Entre 5.000 y 9.000':7000,'Entre 9.000 y 12.000':10000,'Más de 12.000':13000,'No lo sé, pero mi trabajo es casi todo el rato de pie y en movimiento (enfermera, repartidor...)':10000,'No lo sé, pero mi trabajo es sedentario en oficina o desde casa':5000};
const factorAct = p => p < 5000 ? 1.2 : p < 9000 ? 1.375 : p < 12000 ? 1.45 : p < 16000 ? 1.55 : 1.7;
const mround = (x, m) => Math.round(x / m) * m;
const TRANCE = 'A veces como grandes cantidades de comida a escondidas o en compañía, pero siento que no puedo parar. Entro como en trance';
// Fórmulas de la «Calculadora de Nivel 2.1»
function calc(c){ const a = c.eval.a; const num = x => parseFloat(String(x||'').replace(',','.')); const peso = num(a.peso), alt = num(a.altura), edad = num(a.edad); const fem = a.sexo!=='Masculino' ? 1 : 0;
  const pasos = c.pasos != null ? c.pasos : (PASOS[a.pasos] || 7000); const deficit = c.deficit || 'std';
  if(!peso || !alt || !edad) return {pasos, sinPeso:true};
  const imc = peso / Math.pow(alt/100, 2);
  const graso = -44.988 + 0.503*edad + 10.689*fem + 3.172*imc - 0.026*imc*imc + 0.181*imc*fem - 0.02*imc*edad - 0.005*imc*imc*fem + 0.00021*imc*imc*edad;
  const clas = imc < 18.5 ? 'Bajo peso' : imc < 25 ? 'Peso normal' : imc < 30 ? 'Sobrepeso' : imc < 35 ? 'Obesidad tipo I' : imc < 40 ? 'Obesidad tipo II' : 'Obesidad tipo III';
  const pIdeal = 25 * Math.pow(alt/100, 2); const pCalc = clas==='Peso normal' ? peso : pIdeal;
  const tmb = 10*pCalc + 6.25*alt - 5*edad + (fem ? -161 : 5); const fa = factorAct(pasos), gasto = tmb*fa;
  const objStd = Math.max(gasto*0.75 - 200, tmb - 200), objAlt = Math.max(gasto - 700, tmb - 200); const obj = deficit==='alt' ? objAlt : objStd;
  const protG = (alt - 100) * 1.6, grasaG = alt - 100, hcG = Math.max(0, Math.round((obj - protG*4 - grasaG*9) / 4));
  const rP = mround(protG, 12.5)/25, rG = mround(grasaG, 5.5)/11, rC = mround(hcG, 12.5)/25; const total = Math.round(protG/25 + grasaG/11 + hcG/25);
  return {imc, graso, clas, pIdeal, usaIdeal: clas!=='Peso normal', tmb, pasos, fa, gasto, objStd, objAlt, obj, deficit, protG, grasaG, hcG, rP, rG, rC, rac: total}; }
function flags(a){ const sit = a.situaciones || []; return {atracones: sit.includes(TRANCE), gym: a.dondeEntrena==='En gimnasio', rack: (a.equipo||[]).includes('Rack'), ajuste: a.dolor==='Sí' || a.contra==='Sí'}; }
const MEALSBY = {'3':['desayuno','comida','cena'], '4':['desayuno','comida','merienda','cena'], '5':['desayuno','media','comida','merienda','cena']};
// Modelo de raciones más cercano por abajo (con menos de 10, el de 10); lo que falte o sobre lo cuadra repartir().
function presetFor(n){ const ks = Object.keys(PRESETS).map(Number).sort((a,b) => a-b); return JSON.parse(JSON.stringify(PRESETS[String(ks.filter(k => k <= n).pop() || ks[0])])); }
// Raciones de cada comida que suman justo n. Se parte del modelo y se quita o se pone de media en media: primero hidratos, luego grasa y al final proteína.
function repartir(meals, n){ const P0 = presetFor(n), rac = {}; meals.forEach(m => { rac[m] = Object.assign({}, m==='merienda' || m==='media' ? P0.snack : P0[m]); });
  const suma = () => meals.reduce((a,m) => a + rac[m].P + rac[m].C + rac[m].G, 0); const pral = ['cena','comida','desayuno'].filter(m => meals.includes(m));
  while(suma() - n >= .5){ let hay = false; for(const k of ['C','G','P']){ const m = ['desayuno','comida','cena'].filter(x => meals.includes(x) && rac[x][k] > .5).sort((a,b) => rac[b][k]-rac[a][k])[0]; if(m){ rac[m][k] -= .5; hay = true; break; } } if(!hay) break; }
  while(pral.length && n - suma() >= .5){ const m = pral.slice().sort((a,b) => rac[a].C-rac[b].C)[0]; rac[m].C += .5; }
  return rac; }
function applyEval(c, racN){ const a = c.eval.a; c.meals = (MEALSBY[a.comidas] || MEALSBY['4']).slice(); const P0 = presetFor(racN);
  // Snacks flexibles como en vuestros menús modelo: 1 o 2 snacks (merienda y media mañana) con sus raciones
  ['merienda','media'].slice(0, P0.snacks || 1).forEach(m => { if(!c.meals.includes(m)) c.meals.push(m); });
  c.meals.sort((x,y) => ALLM.indexOf(x) - ALLM.indexOf(y)); Object.assign(c.rac, repartir(c.meals, racN)); }
// ===== API para la app =====
function generar(meal, rac, opts){ opts = opts || {}; GENCUCH = !!opts.cuchara; GENEXCL = opts.excl || []; try { return genRecipe(meal, rac, opts.avoid); } finally { GENCUCH = false; GENEXCL = []; } }
function semana(c, how){ return weekFrom(c, how); }
function excluido(f, excl){ const prev = EXCL; EXCL = excl || []; try { return isExcl(f); } finally { EXCL = prev; } }
const M: any = { generar, semana, excluido, F, VEG, SAB, MN, ALLM, DAYS, MK, MKN, MACN, PRESETS, PASOS, TRANCE, MEALSBY, byId, norm, fmt, amt, totals, scaleTo, fits, ajustar, allocTo, clampRange, classify, dishType, prepFor, renameDish, afterSwap, libAll, fromLib, fromPlantilla, eqList, eqGroup, fitsTope, dishEmoji, dayRac, calc, flags, exclFrom, presetFor, repartir, applyEval, cap1 };
export default M;
