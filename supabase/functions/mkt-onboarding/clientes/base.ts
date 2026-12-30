// Utilidades, iconos y catálogos del módulo Clientes (portados del paquete Fitmanpower).
/* eslint-disable @typescript-eslint/no-explicit-any */

export const pad = (n: number) => String(n).padStart(2, "0");
export const ds = (d: Date) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
export const pd = (s: any) => { const [y, m, d] = String(s || "").split("-").map(Number); return new Date(y || 1970, (m || 1) - 1, d || 1); };
export const today = () => ds(new Date());
export const nowStamp = () => { const d = new Date(); return ds(d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
export const addD = (s: string, n: number) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
/** Mismo día n meses después (31 ene + 1 mes = 28 feb). */
export const sumaMeses = (s: string, n: number) => { const d = pd(s), dia = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return ds(d); };
export const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const MESL = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const DIA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const DL = ["L", "M", "X", "J", "V", "S", "D"];
export const fd = (s: any) => { if (!s) return "—"; const d = pd(s); return d.getDate() + " " + MES[d.getMonth()]; };
export const fdy = (s: any) => { if (!s) return "—"; const d = pd(s); return d.getDate() + " " + MES[d.getMonth()] + " " + d.getFullYear(); };
export const eur = (n: any) => (Number(n) || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
export const num = (v: any): number | null => { const n = parseFloat(String(v ?? "").replace(",", ".")); return isFinite(n) ? n : null; };
export const ini = (n: any) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase();
export const mon = (s: string) => { const d = pd(s); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return ds(d); };
export const daysBetween = (a: string, b: string) => Math.round((pd(b).getTime() - pd(a).getTime()) / 864e5);

export const P: Record<string, string> = {
home:'<path d="M4 10.5 12 4l8 6.5V20H14v-5h-4v5H4z"/>',
users:'<circle cx="9" cy="8.5" r="3.5"/><path d="M3 20c.5-3.6 3-5.5 6-5.5s5.5 1.9 6 5.5"/><path d="M16 5.5a3 3 0 0 1 0 6M18 14.5c1.8.6 2.8 2.4 3 5.5"/>',
team:'<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><path d="M17.25 14v6.5M14 17.25h6.5"/>',
book:'<path d="M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5z"/><path d="M12 6v13.5"/>',
cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.4" fill="currentColor"/>',
biz:'<path d="M4 20V10M10 20V5M16 20v-7M22 20H2"/>',
mega:'<path d="M4 10v4h3l7 4.5v-13L7 10z"/><path d="M17.5 9a4 4 0 0 1 0 6"/>',
plan:'<rect x="3.5" y="4.5" width="17" height="16" rx="3"/><path d="M8 2.5v4M16 2.5v4M8 13l2.5 2.5L16 10"/>',
info:'<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 8.5h8M8 12h8M8 15.5h5"/>',
food:'<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1.5-3 4-3 7h3v11"/>',
chart:'<path d="M4 20V4M4 20h16"/><path d="m7 15 4-4 3 3 5-6"/>',
chat:'<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z"/><path d="M8.5 9.5h7M8.5 12.5h4"/>',
dumb:'<path d="M3 12h18M6 8v8M18 8v8M3.5 10v4M20.5 10v4"/>',
bolt:'<path d="M13.5 2.5 5.5 13.5h6l-1.5 8 8.5-11.5h-6z"/>',
step:'<path d="M8 20c-2.5 0-3.5-2-3-4.5s2-4 3.5-4 2 1.5 1.5 4S10 20 8 20zM16 13c-2 0-3-1.6-2.5-3.8S15.2 6 16.5 6s1.8 1.3 1.4 3.5S18 13 16 13z"/>',
grid:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
bowl:'<path d="M3.5 11h17a8.5 8.5 0 0 1-17 0zM9 7c0-1.5 1-2 1-3.5M13 7c0-1.5 1-2 1-3.5"/>',
form:'<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M9 3.5V2h6v1.5M8.5 10h7M8.5 13.5h7M8.5 17h4"/>',
tag:'<path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/>',
list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.3" fill="currentColor"/><circle cx="4.5" cy="12" r="1.3" fill="currentColor"/><circle cx="4.5" cy="18" r="1.3" fill="currentColor"/>',
palette:'<circle cx="12" cy="12" r="8.5"/><circle cx="8.5" cy="10" r="1.3" fill="currentColor"/><circle cx="12" cy="7.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="10" r="1.3" fill="currentColor"/><path d="M12 20.5c-1.5 0-2-1.5-1-2.5s0-3 2-3h3"/>',
box:'<path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9z"/><path d="m3.5 7.5 8.5 4.5 8.5-4.5M12 12v9"/>',
ticket:'<path d="M3.5 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h17v-2a2 2 0 0 1 0-4 2 2 0 0 0 0-4V6h-17z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
receipt:'<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z"/><path d="M9 8h6M9 11.5h6M9 15h4"/>',
target:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
left:'<path d="m14.5 6-6 6 6 6"/>',right:'<path d="m9.5 6 6 6-6 6"/>',
collapse:'<path d="M15 6l-6 6 6 6M5 4v16"/>',
check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
camera:'<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
msg:'<path d="M4 5h16v11H8l-4 3.5z"/>',
ruler:'<path d="M3 16 16 3l5 5L8 21z"/><path d="m7 12 2 2M10 9l2 2M13 6l2 2"/>',
copy:'<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
trash:'<path d="M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13"/>',
x:'<path d="M6 6l12 12M18 6L6 18"/>',
swap:'<path d="M7 4L4 7l3 3M4 7h13M17 20l3-3-3-3M20 17H7"/>',
link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
phone:'<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
more:'<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
play:'<path d="M8 5.5v13l10.5-6.5z"/>',
calc:'<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
doc:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
video:'<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/>',
group:'<circle cx="12" cy="8" r="3"/><circle cx="5.5" cy="10" r="2.2"/><circle cx="18.5" cy="10" r="2.2"/><path d="M7 19c.4-3 2.4-4.6 5-4.6s4.6 1.6 5 4.6M2.5 18c.3-2 1.4-3.2 3-3.4M21.5 18c-.3-2-1.4-3.2-3-3.4"/>',
coupon:'<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 0 0-4V6H3z" transform="translate(0 -1)"/><path d="m9.5 15 5-6M9.5 9.5h.01M14.5 14.5h.01"/>',
repeat:'<path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3"/>',
eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
layers:'<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
flag:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
apple:'<path d="M12 7c-1.5-1.5-6-1.6-6.5 3.5C5 15 8 20 10 20c1 0 1.2-.5 2-.5s1 .5 2 .5c2 0 5-5 4.5-9.5C18 5.4 13.5 5.5 12 7z"/><path d="M12 7c0-2 1-3.5 3-4"/>',
gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 4.5 3.5 4.5M16 6h3.5c0 3-1.5 4.5-3.5 4.5M12 13v4M8.5 20h7l-1-3h-5z"/>',
asignar:'<circle cx="9" cy="8" r="4"/><path d="M2.5 20.5c.3-4 2.8-6 6.5-6s6.2 2 6.5 6M19 5v6M16 8h6"/>',
desasignar:'<circle cx="9" cy="8" r="4"/><path d="M2.5 20.5c.3-4 2.8-6 6.5-6s6.2 2 6.5 6M16 8h6"/>',
columnas:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M15 4v16"/>',
candado:'<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2"/>',
puntos:'<circle cx="12" cy="5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/>',
ordenar:'<path d="M7.5 20V4M3.5 8l4-4 4 4M16.5 4v16M12.5 16l4 4 4-4"/>',
subir:'<path d="M12 20V4M6 10l6-6 6 6"/>',bajar:'<path d="M12 4v16M6 14l6 6 6-6"/>',
fire:'<path d="M12 21c-4 0-6.5-2.6-6.5-6 0-4 3.5-5.5 3.5-9.5 3 1.5 4 4 4 6 1-1 1.5-2 1.5-3.5 2 1.5 4 4 4 7 0 3.4-2.5 6-6.5 6z"/>'
};
export const MUS=['Pecho','Espalda','Piernas','Glúteo','Hombro','Brazos','Core','Cardio','Rutinas','Otros'];
export const BASE: any[]=[
['Press de banca','Pecho','Barra','Escápulas retraídas, pies firmes, barra al esternón.'],
['Press inclinado con mancuernas','Pecho','Mancuernas','Banco a 30°, codos a 45° del torso.'],
['Flexiones','Pecho','Peso corporal','Cuerpo en bloque, pecho cerca del suelo.'],
['Aperturas en polea','Pecho','Polea','Ligera flexión de codo fija, juntar manos al frente.'],
['Fondos en paralelas','Pecho','Peso corporal','Ligera inclinación al frente, bajar hasta 90°.'],
['Dominadas','Espalda','Peso corporal','Partir de colgado completo, pecho hacia la barra.'],
['Remo con barra','Espalda','Barra','Bisagra de cadera, tirar hacia el ombligo.'],
['Jalón al pecho','Espalda','Polea','Bajar la barra a la clavícula sin balanceo.'],
['Remo con mancuerna','Espalda','Mancuernas','Apoyo en banco, codo pegado, sin girar el tronco.'],
['Peso muerto','Espalda','Barra','Barra pegada a las piernas, espalda neutra.'],
['Sentadilla trasera','Piernas','Barra','Rodillas siguiendo la punta del pie, profundidad bajo paralelo.'],
['Sentadilla goblet','Piernas','Kettlebell','Pesa al pecho, tronco erguido.'],
['Prensa de piernas','Piernas','Máquina','No bloquear rodillas arriba, lumbar apoyada.'],
['Zancadas','Piernas','Mancuernas','Paso largo, rodilla trasera cerca del suelo.'],
['Peso muerto rumano','Piernas','Barra','Rodillas semiflexionadas, cadera atrás, sentir isquios.'],
['Curl femoral','Piernas','Máquina','Controlar la bajada en 3 segundos.'],
['Extensión de cuádriceps','Piernas','Máquina','Pausa de 1 s arriba.'],
['Elevación de gemelos','Piernas','Máquina','Rango completo, pausa abajo.'],
['Hip thrust','Glúteo','Barra','Mentón al pecho, extender cadera sin arquear la lumbar.'],
['Puente de glúteo','Glúteo','Peso corporal','Talones cerca, apretar glúteo arriba.'],
['Patada de glúteo en polea','Glúteo','Polea','Tronco estable, extender cadera.'],
['Abducción de cadera','Glúteo','Máquina','Tronco ligeramente inclinado al frente.'],
['Press militar','Hombro','Barra','Glúteo y abdomen firmes, barra en línea con la cabeza.'],
['Elevaciones laterales','Hombro','Mancuernas','Subir hasta la altura del hombro, codo guía.'],
['Face pull','Hombro','Polea','Tirar a la cara separando las manos.'],
['Pájaros','Hombro','Mancuernas','Tronco inclinado, abrir brazos con codo fijo.'],
['Curl de bíceps','Brazos','Mancuernas','Codos quietos, supinar arriba.'],
['Curl martillo','Brazos','Mancuernas','Agarre neutro, sin balanceo.'],
['Extensión de tríceps en polea','Brazos','Polea','Codos pegados, extender completo.'],
['Press francés','Brazos','Barra Z','Bajar a la frente controlando codos.'],
['Plancha','Core','Peso corporal','Glúteo activo, línea recta de hombros a tobillos.'],
['Plancha lateral','Core','Peso corporal','Cadera alta, hombro sobre el codo.'],
['Dead bug','Core','Peso corporal','Lumbar pegada al suelo en todo momento.'],
['Pallof press','Core','Polea','Resistir la rotación, brazos al frente.'],
['Rueda abdominal','Core','Rueda','Sin hundir la cadera, rango controlado.'],
['Remo ergómetro','Cardio','Máquina','Piernas, tronco, brazos; volver en orden inverso.'],
['Bicicleta estática','Cardio','Máquina','Cadencia 80-95 rpm.'],
['Burpees','Cardio','Peso corporal','Ritmo constante, aterrizaje suave.'],
['Comba','Cardio','Comba','Saltos cortos sobre metatarsos.'],
['Kettlebell swing','Cardio','Kettlebell','Bisagra de cadera explosiva, brazos relajados.']
].map((e: any,i: number)=>({id:'b'+i,name:e[0],muscle:e[1],equip:e[2],cues:e[3],base:true}));
export const HAB_BASE: any[]=[['Dar 8.000 pasos','Pasos'],['Dar 10.000 pasos','Pasos'],['Caminar 30 minutos','Cardio'],['Correr 5 km','Cardio'],['Bicicleta 45 minutos','Cardio'],['Nadar 30 minutos','Cardio'],['Elíptica 20 minutos','Cardio'],['Beber 2 litros de agua','Nutrición'],['Pesar alimentos','Nutrición'],['Subir fotos de comida','Nutrición'],['Dormir 8 horas','Descanso'],['Mindfulness 10 minutos','Bienestar'],['Escritura diaria','Bienestar'],['Planificar la semana','Bienestar']].map((h: any,i: number)=>({id:'h'+i,name:h[0],cat:h[1],base:true}));
export const TT: Record<string,[string,string]>={workout:['Entreno','dumb'],habito:['Hábito','step'],metricas:['Métricas','ruler'],foto:['Foto de progreso','camera'],mensaje:['Mensaje programado','msg'],nutri:['Plan nutricional','bowl'],cardio:['Cardio','fire'],recordatorio:['Recordatorio','flag'],formulario:['Formulario','form'],video:['Vídeo','video'],documento:['Documento','doc']};
export const SCOL=['#121212','#ffd400','#8c8c8c','#d6453d','#2f6fde','#13998a','#f07a1a','#8754c9','#b89b6a'];
export const FIGP: Record<string,string>={Pecho:'<rect x="8" y="40" width="84" height="6" rx="3"/><rect x="14" y="30" width="10" height="26" rx="3"/><rect x="76" y="30" width="10" height="26" rx="3"/><path d="M34 60h32l-4 6H38z"/>',Espalda:'<rect x="10" y="6" width="80" height="5" rx="2.5"/><circle cx="50" cy="22" r="7"/><path d="M36 32h28l-5 32H41z"/>',Piernas:'<circle cx="50" cy="10" r="7"/><rect x="12" y="19" width="76" height="5" rx="2.5"/><path d="M40 28h20l7 18-8 20h-6l5-18-8-8-8 8 5 18h-6l-8-20z"/>',Glúteo:'<rect x="6" y="58" width="88" height="6" rx="3"/><path d="M18 56l22-18h32l12 18z"/><circle cx="14" cy="44" r="7"/>',Hombro:'<circle cx="50" cy="30" r="7"/><path d="M41 40h18v26H41z"/><rect x="26" y="10" width="48" height="5" rx="2.5"/>',Brazos:'<circle cx="32" cy="18" r="8"/><rect x="28" y="27" width="8" height="34" rx="4"/><path d="M36 40h28l4 6H36z"/><rect x="66" y="34" width="8" height="18" rx="3"/>',Core:'<rect x="6" y="58" width="88" height="5" rx="2.5"/><path d="M16 50l62-10 4 6-62 12z"/><circle cx="86" cy="38" r="6"/>',Cardio:'<path d="M50 66S20 48 20 30a14 14 0 0 1 30-6 14 14 0 0 1 30 6c0 18-30 36-30 36z"/>'};
