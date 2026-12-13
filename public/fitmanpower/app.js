/* Fitmanpower · lógica completa (vanilla JS, sin dependencias) */
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})

{
/* ================= utilidades ================= */
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const pad=n=>String(n).padStart(2,'0');
const ds=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>{const[y,m,d]=String(s||'').split('-').map(Number);return new Date(y||1970,(m||1)-1,d||1)};
const today=()=>ds(new Date());
const nowStamp=()=>{const d=new Date();return ds(d)+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
const addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ds(d)};
const MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const MESL=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DIA=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];const DL=['L','M','X','J','V','S','D'];
const fd=s=>{if(!s)return'—';const d=pd(s);return d.getDate()+' '+MES[d.getMonth()]};
const fdy=s=>{if(!s)return'—';const d=pd(s);return d.getDate()+' '+MES[d.getMonth()]+' '+d.getFullYear()};
const eur=n=>(Number(n)||0).toLocaleString('es-ES',{style:'currency',currency:'EUR',maximumFractionDigits:2});
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:null};
const ini=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase();
const mon=s=>{const d=pd(s);const w=(d.getDay()+6)%7;d.setDate(d.getDate()-w);return ds(d)};
const daysBetween=(a,b)=>Math.round((pd(b)-pd(a))/864e5);

/* ================= iconos propios ================= */
const P={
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
fire:'<path d="M12 21c-4 0-6.5-2.6-6.5-6 0-4 3.5-5.5 3.5-9.5 3 1.5 4 4 4 6 1-1 1.5-2 1.5-3.5 2 1.5 4 4 4 7 0 3.4-2.5 6-6.5 6z"/>'
};
const I=(k,c='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${c}>${P[k]||''}</svg>`;

/* ================= catálogos ================= */
const MUS=['Pecho','Espalda','Piernas','Glúteo','Hombro','Brazos','Core','Cardio'];
const BASE=[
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
].map((e,i)=>({id:'b'+i,name:e[0],muscle:e[1],equip:e[2],cues:e[3],base:true}));
const HAB_BASE=[['Dar 8.000 pasos','Pasos'],['Dar 10.000 pasos','Pasos'],['Caminar 30 minutos','Cardio'],['Correr 5 km','Cardio'],['Bicicleta 45 minutos','Cardio'],['Nadar 30 minutos','Cardio'],['Elíptica 20 minutos','Cardio'],['Beber 2 litros de agua','Nutrición'],['Pesar alimentos','Nutrición'],['Subir fotos de comida','Nutrición'],['Dormir 8 horas','Descanso'],['Mindfulness 10 minutos','Bienestar'],['Escritura diaria','Bienestar'],['Planificar la semana','Bienestar']].map((h,i)=>({id:'h'+i,name:h[0],cat:h[1],base:true}));
const TT={workout:['Entreno','dumb'],habito:['Hábito','step'],metricas:['Métricas','ruler'],foto:['Foto de progreso','camera'],mensaje:['Mensaje programado','msg'],nutri:['Plan nutricional','bowl'],cardio:['Cardio','fire'],recordatorio:['Recordatorio','flag']};
const SCOL=['#121212','#ffd400','#8c8c8c','#d6453d','#2f6fde','#13998a','#f07a1a','#8754c9','#b89b6a'];
const FIGP={Pecho:'<rect x="8" y="40" width="84" height="6" rx="3"/><rect x="14" y="30" width="10" height="26" rx="3"/><rect x="76" y="30" width="10" height="26" rx="3"/><path d="M34 60h32l-4 6H38z"/>',Espalda:'<rect x="10" y="6" width="80" height="5" rx="2.5"/><circle cx="50" cy="22" r="7"/><path d="M36 32h28l-5 32H41z"/>',Piernas:'<circle cx="50" cy="10" r="7"/><rect x="12" y="19" width="76" height="5" rx="2.5"/><path d="M40 28h20l7 18-8 20h-6l5-18-8-8-8 8 5 18h-6l-8-20z"/>',Glúteo:'<rect x="6" y="58" width="88" height="6" rx="3"/><path d="M18 56l22-18h32l12 18z"/><circle cx="14" cy="44" r="7"/>',Hombro:'<circle cx="50" cy="30" r="7"/><path d="M41 40h18v26H41z"/><rect x="26" y="10" width="48" height="5" rx="2.5"/>',Brazos:'<circle cx="32" cy="18" r="8"/><rect x="28" y="27" width="8" height="34" rx="4"/><path d="M36 40h28l4 6H36z"/><rect x="66" y="34" width="8" height="18" rx="3"/>',Core:'<rect x="6" y="58" width="88" height="5" rx="2.5"/><path d="M16 50l62-10 4 6-62 12z"/><circle cx="86" cy="38" r="6"/>',Cardio:'<path d="M50 66S20 48 20 30a14 14 0 0 1 30-6 14 14 0 0 1 30 6c0 18-30 36-30 36z"/>'};
const fig=m=>`<div class="fig"><svg viewBox="0 0 100 70" fill="currentColor" aria-hidden="true">${FIGP[m]||FIGP.Core}</svg></div>`;

/* ================= datos ================= */
const COLS=['clients','programs','sessions','payments','plans','exercises','tasks','stypes','products','vouchers','leads','workouts','forms','team','recipes','foods','achievements','docs','videos','groups','coupons','schedules','plangroups','tags','settings'];
const S=Object.fromEntries(COLS.map(c=>[c,{}]));
let mode='loading';const LKEY='kinetik-v1';
const arr=c=>Object.values(S[c]);
const CFG=()=>({cancelHours:24,recovery:false,recoveryDays:30,bookAhead:7,viewAhead:0,initialFormId:'',welcome:'',welcomeVideo:'',appName:'Fitmanpower',...(S.settings.app||{})});
const vOk=v=>!v.archived&&v.used<v.total&&(!v.until||v.until>=today());
const vLog=(v,txt)=>[...(v.log||[]),{date:nowStamp(),txt}].slice(-40);
/* Persistencia: la app de FitManPower (ventana padre) guarda en Supabase a través de window.parent.fpDatos. */
const BR=(()=>{try{return window.parent!==window&&window.parent.fpDatos||null}catch(e){return null}})();
function saveLocal(){try{localStorage.setItem(LKEY,JSON.stringify(S))}catch(e){}}
function loadLocal(){try{const d=JSON.parse(localStorage.getItem(LKEY)||'{}');COLS.forEach(c=>S[c]=d[c]||{})}catch(e){}}
const queue={};
function put(c,o,quiet){
  o={...o};S[c][o.id]=o;if(!quiet)render();
  if(mode==='db'){const k=c+o.id;queue[k]=(queue[k]||Promise.resolve()).then(()=>BR.put(c,JSON.parse(JSON.stringify(o)))).catch(e=>toast(e?.message==='solo-lectura'?'Solo tienes permiso para ver':'No se pudo guardar'))}
  else saveLocal();
}
function del(c,id,label,quiet){
  const old=S[c][id];if(!old)return;delete S[c][id];if(!quiet)render();
  if(mode==='db')BR.del(c,id).catch(e=>toast(e?.message==='solo-lectura'?'Solo tienes permiso para ver':'No se pudo borrar'));else saveLocal();
  if(label)toast(label+' eliminado',()=>put(c,old));return old;
}

/* ================= helpers de dominio ================= */
const cname=id=>S.clients[id]?.name||'Cliente eliminado';
const parts=s=>s.participants||(s.clientId?[s.clientId]:[]);
const stOf=s=>S.stypes[s.stypeId];
const sesName=s=>stOf(s)?.name||s.type||'Sesión';
const sesColor=s=>stOf(s)?.color||'#121212';
const allEx=()=>[...BASE,...arr('exercises').filter(e=>e.kind!=='habito')];
const allHab=()=>[...HAB_BASE,...arr('exercises').filter(e=>e.kind==='habito')];
const exById=id=>allEx().find(e=>e.id===id);
const exName=id=>exById(id)?.name||'Ejercicio';
const tasksOf=id=>arr('tasks').filter(t=>t.clientId===id);
function compliance(id,days=30){const t=today(),from=addD(t,-days);const ts=tasksOf(id).filter(x=>x.date>=from&&x.date<=t);if(!ts.length)return null;return Math.round(ts.filter(x=>x.done).length/ts.length*100)}
const lastAct=id=>tasksOf(id).filter(t=>t.done&&t.doneAt).map(t=>t.doneAt).sort().pop()||'';
const lastTask=id=>tasksOf(id).map(t=>t.date).sort().pop()||'';
const lastPay=id=>arr('payments').filter(p=>p.clientId===id&&p.paid).sort((a,b)=>a.date<b.date?1:-1)[0];
const repsN=r=>num(String(r).split(/[^0-9.,]/)[0])||0;
function volumeOf(t){if(t.type!=='workout'||!t.done)return[];return(t.items||[]).map((it,i)=>{if(!isEx(it))return null;const kg=num(t.loads?.[i])??num(it.load)??0;return{ex:it.ex,muscle:exById(it.ex)?.muscle||'Otro',kg,vol:(num(it.sets)||0)*repsN(it.reps)*kg}}).filter(Boolean)}
const isEx=it=>!it.kind||it.kind==='ex';
const exCount=items=>(items||[]).filter(isEx).length;
const meterH=v=>v==null?'<span class="muted">—</span>':`<span class="meter"><i style="width:${v}%"></i></span><b>${v}%</b>`;
const planState=c=>{const v=arr('vouchers').filter(x=>x.clientId===c.id&&vOk(x));const lp=lastPay(c.id);const pend=arr('payments').some(p=>p.clientId===c.id&&!p.paid);return pend?['Pago pendiente','bad']:lp&&daysBetween(lp.date,today())<=35?['Al día','ok']:v.length?['Bono activo','ok']:['Sin plan','']};

/* ================= toast ================= */
let tT,tFn;
function toast(msg,undo){$('#tmsg').textContent=msg;tFn=undo;$('#tund').style.display=undo?'':'none';$('#toast').style.display='flex';clearTimeout(tT);tT=setTimeout(()=>$('#toast').style.display='none',6000)}
$('#tund').onclick=()=>{tFn&&tFn();$('#toast').style.display='none'};

/* ================= navegación ================= */
const SEC={
 inicio:{l:'Inicio',i:'home'},
 clientes:{l:'Clientes',i:'users',items:[['lista','Mis clientes','Activos, archivados y leads con su plan, pagos y cumplimiento','users'],['grupos','Grupos','Asigna programas y planes a varios clientes a la vez','group'],['etiquetas','Etiquetas','Agrupa clientes y automatiza lo que reciben','tag'],['app','App del cliente','Bienvenida, reservas, cancelaciones y formulario inicial','phone']]},
 equipo:{l:'Equipo',i:'team',items:[['lista','Colaboradores','Profesionales de tu equipo y los clientes que llevan','team']]},
 biblioteca:{l:'Librería',i:'book',items:[['ejercicios','Ejercicios','Crea y organiza los ejercicios de tus entrenamientos','dumb'],['workouts','Workouts','Rutinas por bloques con descansos y superseries','bolt'],['habitos','Cardio y hábitos','Pasos, cardio y rutinas diarias para asignar','step'],['programas','Programas','Semanas de tareas listas para asignar','grid'],['nutricion','Planes nutricionales','Planes diarios o semanales con alimentos y macros','bowl'],['recetas','Recetas','Recetas con alimentos y macros para tus planes','food'],['alimentos','Alimentos','Medidas y valores nutricionales para tus planes','apple'],['agrupaciones','Agrupaciones de planes','Conjuntos de planes nutricionales para asignar','layers'],['videos','Vídeos','Vídeos con etiquetas para tus clientes','video'],['documentos','Documentos','Archivos y guías con su visibilidad','doc'],['formularios','Formularios','Cuestionario inicial y formularios de seguimiento','form'],['plantillas','Plantillas','Rutinas listas para duplicar por nivel y lugar','copy'],['logros','Logros','Insignias que tus clientes desbloquean','trophy']]},
 agenda:{l:'Agenda',i:'cal',items:[['calendario','Calendario','Mes, semana, día o lista con tus sesiones','cal'],['sesiones','Sesiones agendadas','Listado de sesiones pasadas y futuras','list'],['horarios','Horario de citas','Huecos que tus clientes pueden reservar','clock'],['tipos','Tipos de sesión','Color, plazas y precio de cada servicio','palette']]},
 negocio:{l:'Negocio',i:'biz',items:[['panel','Panel de control','Ingresos, ventas por producto y cumplimiento','chart'],['comprobantes','Comprobantes de pago','Cobros con su estado, método y descuento','receipt'],['suscripciones','Planes de suscripción','Cobros recurrentes con prueba y bonos incluidos','repeat'],['productos','Productos de pago único','Bonos de sesiones y servicios sueltos','box'],['cupones','Cupones','Descuentos por porcentaje o importe fijo','coupon'],['bonos','Bonos de clientes','Sesiones disponibles y consumidas por cliente','ticket']]},
 marketing:{l:'Marketing',i:'mega',items:[['leads','Leads','Personas interesadas y su estado de captación','target']]}
};
const CSEC=[['plan','Planificación','Entrenos, hábitos, métricas y mensajes en el calendario','plan'],['info','Información','Perfil, formularios, historial, plan y pagos','info'],['nutri','Nutrición','Plan nutricional asignado y sus macros','food'],['archivos','Archivos','Documentos y vídeos que ve tu cliente','doc'],['evol','Evolución','Medidas, panel de progreso, logros y cumplimiento','chart'],['seg','Seguimiento','Check-ins y notas de cada revisión','chat']];
// Pestañas ocultas por ahora (Carlos, 13-dic): no salen en el menú y su enlace lleva a Inicio.
const OCULTAS=new Set(['negocio']);
const route=()=>{const h=(location.hash||'#inicio').slice(1)||'inicio';const p=h.split('-');return OCULTAS.has(p[0])?['inicio']:p};
let ui={t:{},calM:0,week:0,calView:'mes',calF:'',month:today().slice(0,7),draft:null,col:false,ctab:{},per:'mes',cTab:'activos'};
try{ui.col=localStorage.getItem('fmp-col')==='1'}catch(e){}

let pendingRender=false,after=[];
function render(){
  const a=document.activeElement;
  if(a&&$('#frame').contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.dataset.live!==undefined){pendingRender=true;return}
  pendingRender=false;
  if(mode!=='loading'&&!render.arch){render.arch=1;arr('clients').filter(c=>c.archiveOn&&c.archiveOn<=today()&&c.status!=='archivado').forEach(c=>put('clients',{...c,status:'archivado'},true))}
  const r=route();let sec=r[0];if(sec==='cliente')sec='clientes';if(!SEC[sec])sec='inicio';
  $('#top').innerHTML=Object.entries(SEC).filter(([k])=>k!=='inicio'&&!OCULTAS.has(k)).map(([k,v])=>`<a href="#${k}" class="${sec===k?'on':''}">${I(v.i)}${v.l}</a>`).join('');
  const content=$('#frame .content');const st=content?content.scrollTop:0;const phst=$('#phbd')?.scrollTop||0;if(crono&&!$('#phov')?.hidden)ovClose();
  if(mode==='loading'){$('#frame').innerHTML='<div class="crumb"><b>Fitmanpower</b></div><div class="content"><p class="muted">Cargando tus datos…</p></div>';return}
  let crumb='',side=null,html='';
  if(r[0]==='cliente'){
    const c=S.clients[r[1]];const tab=r[2]||'plan';
    crumb=`<a href="#clientes">${I('users','style="width:18px;height:18px"')}</a><a href="#clientes">Clientes</a><span class="sep">/</span><a href="#clientes-lista">Mis clientes</a><span class="sep">/</span><span class="who"><span class="av y" style="width:26px;height:26px;font-size:11px">${esc(ini(c?.name))}</span><b>${esc(c?.name||'Cliente')}</b></span>`;
    side=CSEC.map(([k,l,d,ic])=>[`#cliente-${r[1]}-${k}`,l,d,ic,k===tab]);
    html=c?vCliente(c,tab):'<h1>Cliente no encontrado</h1><p><a href="#clientes">Volver a clientes</a></p>';
  }else if(r[0]==='app'){
    sec='clientes';crumb=`<a href="#clientes">${I('users','style="width:18px;height:18px"')}</a><a href="#clientes">Clientes</a><span class="sep">/</span><b>App del cliente</b>`;html=appView(r[1]);
  }else if(sec==='inicio'){crumb=`<a href="#inicio">${I('home','style="width:18px;height:18px"')}</a><b>Inicio</b>`;html=vInicio()}
  else{
    const S2=SEC[sec];const sub=S2.items.some(x=>x[0]===r[1])?r[1]:S2.items[0][0];
    const it=S2.items.find(x=>x[0]===sub);
    crumb=`<a href="#${sec}">${I(S2.i,'style="width:18px;height:18px"')}</a><a href="#${sec}">${S2.l}</a><span class="sep">/</span><b>${it[1]}</b>`;
    if(S2.items.length>1)side=S2.items.map(([k,l,d,ic])=>[`#${sec}-${k}`,l,d,ic,k===sub]);
    html=(V[sec+'-'+sub]||(()=>'<p>Próximamente</p>'))(r.slice(2));
  }
  $('#frame').innerHTML=`<div class="crumb">${crumb}</div><div class="body ${side?(ui.col?'col':''):'nos'}">${side?`<aside><div class="hd"><span>Menú</span><button class="g ic s" data-act="col" aria-label="${ui.col?'Abrir':'Cerrar'} menú lateral">${I(ui.col?'right':'collapse')}</button></div>${side.map(([h,l,d,ic,on])=>`<a href="${h}" class="${on?'on':''}">${I(ic)}<div><b>${l}</b><span>${d}</span></div></a>`).join('')}</aside>`:''}<div class="content" id="content">${html}</div></div>`;
  const nc=$('#content');if(nc&&!render.reset)nc.scrollTop=st;render.reset=false;
  const nn=notifs().length;const hb=$('#hbn');if(hb){hb.hidden=!nn;hb.textContent=nn>9?'9+':nn;$('#hbell').setAttribute('aria-label',nn?`Notificaciones: ${nn} sin leer`:'Notificaciones')}
  const pb=$('#phbd');if(pb&&!ap.reset)pb.scrollTop=phst;ap.reset=false;
  $('#top').querySelectorAll('a').forEach(a=>a.classList.remove('on'));if(r[0]!=='app')$('#top a[href="#'+sec+'"]')?.classList.add('on');
  $('#mnav').innerHTML=[['inicio','Inicio','home'],['clientes','Clientes','users'],['biblioteca','Librería','book'],['agenda','Agenda','cal']].map(([k,l,ic])=>`<a href="#${k}" class="${sec===k&&r[0]!=='app'?'on':''}" ${sec===k?'aria-current="page"':''}>${I(ic)}<span>${l}</span></a>`).join('')+`<button type="button" class="${['marketing','equipo'].includes(sec)||r[0]==='app'?'on':''}" id="mmore">${I('more')}<span>Más</span></button>`;
  after.forEach(f=>f());after=[];
}
document.addEventListener('focusout',()=>setTimeout(()=>{if(pendingRender)render()},0));
addEventListener('hashchange',()=>{render.reset=true;ui.draft=ui.draft&&location.hash.includes(ui.draft.id)?ui.draft:null;render()});

/* ================= tabla genérica ================= */
function table(id,cols,rows,o={}){
  const t=ui.t[id]=ui.t[id]||{q:'',s:null,d:1,p:0};
  let rs=rows;
  if(t.q&&o.find){const q=t.q.toLowerCase();rs=rs.filter(r=>o.find(r).toLowerCase().includes(q))}
  if(t.s!=null){const c=cols[t.s];rs=rs.slice().sort((a,b)=>{const x=c.s(a),y=c.s(b);return(x>y?1:x<y?-1:0)*t.d})}
  const per=o.per||10,pages=Math.max(1,Math.ceil(rs.length/per));if(t.p>=pages)t.p=pages-1;
  const pg=rs.slice(t.p*per,t.p*per+per);
  return `<div class="tbar">${o.find?`<div class="search">${I('search')}<input id="s-${id}" data-tq="${id}" data-live placeholder="${esc(o.ph||'Buscar…')}" value="${esc(t.q)}" aria-label="${esc(o.ph||'Buscar')}"></div>`:''}<span class="sp"></span>${o.actions||''}</div>
  ${rs.length?`<div class="scroll"><table class="stack"><thead><tr>${cols.map((c,i)=>`<th>${c.s?`<button data-sort="${id}" data-k="${i}">${c.l}${t.s===i?(t.d>0?' ↑':' ↓'):''}</button>`:c.l}</th>`).join('')}</tr></thead><tbody>
  ${pg.map(r=>`<tr ${o.href?`class="click" data-go="${esc(o.href(r))}"`:''}>${cols.map(c=>`<td>${c.v(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="pager"><span class="muted">Mostrando ${t.p*per+1}–${Math.min(rs.length,t.p*per+per)} de ${rs.length}</span>${pages>1?`<div class="row"><button class="s ic" data-pg="${id}" data-k="-1" aria-label="Página anterior" ${t.p?'':'disabled'}>${I('left')}</button><span class="muted">${t.p+1} / ${pages}</span><button class="s ic" data-pg="${id}" data-k="1" aria-label="Página siguiente" ${t.p<pages-1?'':'disabled'}>${I('right')}</button></div>`:''}</div>`
  :`<p class="muted">${rows.length?'Ningún resultado para esa búsqueda.':(o.empty||'Todavía no hay nada aquí.')}</p>`}`;
}
const whoH=(c,sub)=>`<div class="who"><span class="av ${c?'y':''}">${esc(ini(c?.name))}</span><div><b>${esc(c?.name||'—')}</b>${sub?`<small>${esc(sub)}</small>`:''}</div></div>`;

/* ================= vistas ================= */
const V={};
function emptyAll(){return `<div class="empty"><h2>Empieza con tu primer cliente</h2><p>Añade clientes, planifica sus entrenos y hábitos en el calendario, organiza tu agenda y controla cobros y bonos desde un solo sitio.</p><div class="row" style="justify-content:center"><button class="p" data-act="newClient">${I('plus')}Añadir cliente</button><button data-act="seed">Cargar datos de ejemplo</button></div></div>`}

function vInicio(){
  const cl=arr('clients'),act=cl.filter(c=>c.status!=='archivado'&&c.status!=='pausado');const t=today();
  const quick=[['newClient','users','Añade un cliente'],['newWorkout','bolt','Crea un workout'],['newProgram','grid','Crea un programa'],['newPlan','bowl','Crea un plan nutricional'],['newSession','cal','Agenda una sesión'],['newProduct','box','Crea un producto']];
  const recent=arr('tasks').filter(x=>x.done&&x.doneAt).sort((a,b)=>a.doneAt<b.doneAt?1:-1).slice(0,8);
  const idle=act.map(c=>({c,f:tasksOf(c.id).filter(x=>x.date>=t).length,l:lastTask(c.id)})).filter(x=>!x.f).sort((a,b)=>a.l<b.l?-1:1).slice(0,8);
  const up=arr('tasks').filter(x=>!x.done&&x.date>=t).sort((a,b)=>a.date<b.date?-1:1);
  const nw=addD(mon(t),7),nw2=addD(nw,7);
  const todayS=arr('sessions').filter(s=>s.date===t).sort((a,b)=>(a.time||'')<(b.time||'')?-1:1);
  const d=new Date();
  const pend=arr('payments').filter(p=>!p.paid);
  return `<div class="head"><div><h1>Hola de nuevo</h1><p class="muted" style="margin:4px 0 0">${DIA[d.getDay()]} ${d.getDate()} de ${MESL[d.getMonth()]} · ${todayS.length} ${todayS.length===1?'sesión':'sesiones'} hoy · ${act.length} clientes activos</p></div></div>
  ${!cl.length?emptyAll():`
  <div class="quick">${quick.map(([a,ic,l])=>`<button data-act="${a}">${I(ic)}<span>${l}</span></button>`).join('')}</div>
  <div class="grid g4" style="margin-bottom:16px">
    <div class="card kpi"><b>${act.length}</b><span>Clientes activos</span></div>
    <div class="card kpi"><b>${arr('tasks').filter(x=>x.done&&x.doneAt&&x.doneAt.slice(0,10)>=addD(t,-6)).length}</b><span>Tareas completadas en 7 días</span></div>
    <div class="card kpi"><b>${(()=>{const v=act.map(c=>compliance(c.id)).filter(x=>x!=null);return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length)+'%':'—'})()}</b><span>Cumplimiento medio (30 días)</span></div>
    <div class="card kpi ${pend.length?'y':''}"><b>${eur(pend.reduce((a,p)=>a+(+p.amount||0),0))}</b><span>Pendiente de cobro (${pend.length})</span></div>
  </div>
  <div class="grid g2">
   <div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2 style="margin:0">Actividad de tus clientes</h2></div>
    ${recent.length?`<ul class="list">${recent.map(x=>`<li>${whoH(S.clients[x.clientId])}<div class="grow"><b style="font-weight:600">${esc(x.title)}</b><div class="muted">${TT[x.type]?.[0]||''} · ${esc(fd(x.doneAt.slice(0,10)))} ${esc(x.doneAt.slice(11))}${x.rpe?' · RPE '+esc(x.rpe):''}</div></div><span class="pill ok">${I('check','style="width:14px;height:14px"')}Hecha</span></li>`).join('')}</ul>`:'<p class="muted">Cuando tus clientes completen tareas aparecerán aquí.</p>'}</div>
   <div class="card"><h2>Hoy en la agenda</h2>${todayS.length?`<ul class="list">${todayS.map(sesLi).join('')}</ul>`:'<p class="muted">Sin sesiones hoy.</p>'}
    <h2 style="margin-top:18px">Clientes sin tareas futuras</h2>${idle.length?`<ul class="list">${idle.map(x=>`<li>${whoH(x.c)}<div class="grow muted">${x.l?'lleva sin tareas desde hace '+daysBetween(x.l,t)+' días':'nunca ha tenido tareas'}</div><button class="s" data-go="cliente-${esc(x.c.id)}-plan">Planificar</button></li>`).join('')}</ul>`:'<p class="muted">Todos tus clientes activos tienen tareas programadas.</p>'}</div>
   <div class="card"><h2>Próximas tareas</h2>${[['Esta semana',up.filter(x=>x.date<nw)],['La semana que viene',up.filter(x=>x.date>=nw&&x.date<nw2)],['Más adelante',up.filter(x=>x.date>=nw2)]].map(([l,xs])=>`<h3 style="margin-top:10px">${l} <span class="muted">(${xs.length})</span></h3>${xs.length?`<ul class="list">${xs.slice(0,4).map(x=>`<li><span class="chip ${x.type}" style="max-width:46%">${I(TT[x.type]?.[1])}${esc(x.title)}</span><span class="grow muted">${esc(cname(x.clientId))}</span><span class="muted">${fd(x.date)}</span></li>`).join('')}</ul>`:'<p class="muted" style="margin:4px 0">Nada programado.</p>'}`).join('')}</div>
   <div class="card"><h2>Cobros pendientes</h2>${pend.length?`<ul class="list">${pend.slice(0,6).map(p=>`<li>${whoH(S.clients[p.clientId],p.concept+' · '+fd(p.date))}<span class="grow"></span><b>${eur(p.amount)}</b><button class="s" data-act="pay" data-id="${esc(p.id)}">Cobrado</button></li>`).join('')}</ul>`:'<p class="muted">Todo cobrado.</p>'}</div>
  </div>`}`;
}
function sesLi(s){const ps=parts(s);return `<li><span class="dot" style="background:${esc(sesColor(s))}"></span><b style="width:50px">${esc(s.time)}</b><div class="grow"><b style="font-weight:600">${esc(sesName(s))}</b><div class="muted">${s.date!==today()?fd(s.date)+' · ':''}${ps.map(cname).map(esc).join(', ')||'Sin participantes'} · ${esc(s.mode||'Presencial')}</div></div>${s.done?'<span class="pill ok">Hecha</span>':`<button class="s" data-act="sesDone" data-id="${esc(s.id)}">Hecha</button>`}</li>`}

/* ---- clientes ---- */
V['clientes-lista']=()=>{
  const all=arr('clients');
  const groups={activos:all.filter(c=>!c.status||c.status==='activo'),pausados:all.filter(c=>c.status==='pausado'),archivados:all.filter(c=>c.status==='archivado'),leads:arr('leads').filter(l=>l.status!=='ganado'&&l.status!=='perdido')};
  const tab=ui.cTab;
  const tabs=`<div class="tabs">${[['activos','Activos'],['pausados','Pausados'],['archivados','Archivados'],['leads','Leads']].map(([k,l])=>`<button class="${tab===k?'on':''}" data-ctab="${k}">${l} <sup>${groups[k].length}</sup></button>`).join('')}</div>`;
  if(!all.length&&!groups.leads.length)return `<div class="head"><h1>Mis clientes</h1></div>${emptyAll()}`;
  if(tab==='leads')return `<div class="head"><h1>Mis clientes</h1></div>${tabs}${leadsTable(groups.leads)}`;
  return `<div class="head"><h1>Mis clientes <sup>${groups[tab].length}</sup></h1></div>${tabs}`+table('cl',[
    {l:'Cliente',v:c=>whoH(c,c.email),s:c=>c.name.toLowerCase()},
    {l:'Etiquetas',v:c=>(c.tags||[]).map(t=>`<span class="pill">${esc(t)}</span>`).join(' ')||'<span class="muted">—</span>'},
    {l:'Profesional',v:c=>esc(S.team[c.coachId]?.name||'Yo'),s:c=>S.team[c.coachId]?.name||''},
    {l:'Plan',v:c=>{const lp=lastPay(c.id);return esc(lp?S.products[lp.productId]?.name||lp.concept:'—')}},
    {l:'Estado del plan',v:c=>{const[s,k]=planState(c);return `<span class="pill ${k}">${s}</span>`},s:c=>planState(c)[0]},
    {l:'Último pago',v:c=>fd(lastPay(c.id)?.date),s:c=>lastPay(c.id)?.date||''},
    {l:'Cumplimiento',v:c=>meterH(compliance(c.id)),s:c=>compliance(c.id)??-1},
    {l:'Última actividad',v:c=>{const a=lastAct(c.id);return a?fd(a.slice(0,10)):'—'},s:c=>lastAct(c.id)}
  ],groups[tab],{find:c=>c.name+' '+(c.email||'')+' '+(c.tags||[]).join(' '),ph:'Buscar cliente por nombre o email…',href:c=>'cliente-'+c.id+'-plan',actions:`<button class="p" data-act="newClient">${I('plus')}Añadir nuevo cliente</button>`,empty:'No hay clientes en esta pestaña.'});
};
const tagNames=()=>[...new Set([...arr('tags').map(t=>t.name),...arr('clients').flatMap(c=>c.tags||[])])].sort();
const tagRec=n=>arr('tags').find(t=>t.name===n);
const autoTxt=t=>[t?.programId&&S.programs[t.programId]&&'Programa: '+S.programs[t.programId].name,t?.planId&&S.plans[t.planId]&&'Plan: '+S.plans[t.planId].name,t?.groupId&&S.groups[t.groupId]&&'Grupo: '+S.groups[t.groupId].name].filter(Boolean);
V['clientes-etiquetas']=()=>{
  const rows=tagNames().map(n=>({id:n,t:n,cs:arr('clients').filter(c=>(c.tags||[]).includes(n)),r:tagRec(n)}));
  return `<div class="head"><h1>Etiquetas <sup>${rows.length}</sup></h1></div>`+table('tg',[
    {l:'Etiqueta',v:r=>`<span class="pill y">${esc(r.t)}</span>`,s:r=>r.t},
    {l:'Clientes',v:r=>r.cs.length,s:r=>r.cs.length},
    {l:'Automatizaciones',v:r=>autoTxt(r.r).map(x=>`<span class="pill">${esc(x)}</span>`).join(' ')||'<span class="muted">Ninguna</span>'},
    {l:'',v:r=>`<div class="row"><button class="s" data-act="tagEdit" data-k="${esc(r.t)}">Detalles</button><button class="s" data-act="tagAssign" data-k="${esc(r.t)}">Asignar programa</button><button class="s g" data-act="tagDel" data-k="${esc(r.t)}">Borrar</button></div>`}
  ],rows,{find:r=>r.t,ph:'Buscar etiquetas',actions:`<button class="p" data-act="tagEdit">${I('plus')}Añadir nueva etiqueta</button>`,empty:'Crea etiquetas para agrupar clientes y automatizar lo que reciben.'})+'<p class="note">Cuando añades una etiqueta a un cliente, se le asigna lo que indiquen sus automatizaciones.</p>';
};
function runTagAuto(c,added){added.forEach(n=>{const t=tagRec(n);if(!t)return;if(t.programId&&S.programs[t.programId])placeProgram(S.programs[t.programId],c.id,addD(today(),1));if(t.planId&&S.plans[t.planId])put('clients',{...S.clients[c.id]||c,nutritionId:t.planId},true);if(t.groupId&&S.groups[t.groupId]){const g=S.groups[t.groupId];if(!(g.members||[]).includes(c.id))put('groups',{...g,members:[...(g.members||[]),c.id]},true)}})}
function tagForm(name){
  const t=name&&tagRec(name)||{id:uid(),name:name||''};const isNew=!name;
  form(isNew?'Nueva etiqueta':'Etiqueta · '+esc(name),`${fld('name','Nombre de la etiqueta',t.name,'text','required')}<h3 style="margin:6px 0 0">Automatizaciones</h3><p class="muted" style="margin:0">Se aplican al añadir esta etiqueta a un cliente.</p>
  ${sel('programId','Asignar programa (empieza al día siguiente)',t.programId||'',[['','Ninguno'],...arr('programs').map(x=>[x.id,x.name])])}${sel('planId','Asignar plan nutricional',t.planId||'',[['','Ninguno'],...arr('plans').map(x=>[x.id,x.name])])}${sel('groupId','Añadir al grupo',t.groupId||'',[['','Ninguno'],...arr('groups').map(x=>[x.id,x.name])])}`,
  f=>{const nn=f.name.trim();if(!nn)return false;put('tags',{...t,...f,name:nn},true);if(name&&nn!==name)arr('clients').filter(c=>(c.tags||[]).includes(name)).forEach(c=>put('clients',{...c,tags:c.tags.map(x=>x===name?nn:x)},true));render();toast('Etiqueta guardada')});
}
/* ---- grupos ---- */
V['clientes-app']=()=>{const cf=CFG();const fs=arr('forms');
  return `<div class="head"><div><h1>App del cliente</h1><span class="muted">Lo que ven tus clientes en su app y las reglas de reserva.</span></div><a class="s hbtn" href="#app">${I('phone')}Abrir la app del cliente</a></div>
  <div class="grid g2"><div class="card f"><h2 style="margin:0">Bienvenida</h2><label>Mensaje de bienvenida<textarea id="cf-welcome" placeholder="Ej: ¡Hola! Aquí tienes tu plan. Escríbeme por la comunidad si tienes dudas.">${esc(cf.welcome)}</textarea></label><label>Vídeo de bienvenida <small>(enlace https)</small><input id="cf-welcomeVideo" type="url" value="${esc(cf.welcomeVideo)}" placeholder="https://"></label><p class="note" style="margin:0">Se muestra la primera vez que el cliente abre la app.</p>
   <label>Cuestionario inicial obligatorio<select id="cf-initialFormId"><option value="">Ninguno</option>${fs.map(f=>`<option value="${esc(f.id)}" ${f.id===cf.initialFormId?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label><p class="note" style="margin:0">El cliente lo rellena antes de ver su plan.</p></div>
  <div class="card f"><h2 style="margin:0">Reservas y planificación</h2><div class="f2"><label>Antelación para reservar (días)<input id="cf-bookAhead" type="number" min="1" max="90" value="${esc(cf.bookAhead)}"></label><label>Planificación futura visible (días) <small>0 = toda</small><input id="cf-viewAhead" type="number" min="0" max="365" value="${esc(cf.viewAhead)}"></label></div>
   <h3 style="margin:8px 0 0">Política de cancelación</h3><label>Límite para cancelar (horas antes)<input id="cf-cancelHours" type="number" min="0" max="168" value="${esc(cf.cancelHours)}"></label>
   <label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="checkbox" id="cf-recovery" ${cf.recovery?'checked':''} style="width:20px;min-height:20px">Generar un bono de recuperación al cancelar</label><label>Validez del bono de recuperación (días) <small>0 = ilimitada</small><input id="cf-recoveryDays" type="number" min="0" value="${esc(cf.recoveryDays)}"></label></div></div>
  <div class="row" style="margin-top:14px"><span class="sp"></span><button class="p" data-act="saveCfg">Guardar ajustes</button></div>`};
V['clientes-grupos']=a=>{
  if(a[0])return groupView(a[0]);
  return `<div class="head"><h1>Grupos <sup>${arr('groups').length}</sup></h1></div>`+table('gr',[
    {l:'Nombre',v:g=>`<b>${esc(g.name)}</b>`,s:g=>g.name},{l:'Descripción',v:g=>esc(g.desc||'')},{l:'Clientes',v:g=>(g.members||[]).length,s:g=>(g.members||[]).length},
    {l:'Programas asignados',v:g=>(g.programs||[]).length},{l:'Publicaciones',v:g=>(g.posts||[]).length}
  ],arr('groups'),{find:g=>g.name,ph:'Buscar grupo',href:g=>'clientes-grupos-'+g.id,actions:`<button class="p" data-act="newGroup">${I('plus')}Crear grupo</button>`,empty:'Crea grupos para asignar programas y planes a varios clientes a la vez.'});
};
function groupView(id){
  const g=S.groups[id];if(!g)return '<h1>Grupo no encontrado</h1>';const ms=(g.members||[]).map(i=>S.clients[i]).filter(Boolean);const t=ui.gtab||'clientes';
  return `<div class="head"><div class="row"><button class="ic" data-go="clientes-grupos" aria-label="Volver">${I('left')}</button><div><h1>${esc(g.name)}</h1><span class="muted">${esc(g.desc||'')}</span></div></div><div class="row"><button data-act="editGroup" data-id="${esc(id)}">${I('edit')}Editar</button><button data-act="groupProg" data-id="${esc(id)}">${I('grid')}Asignar programa</button><button class="p" data-act="groupPlan" data-id="${esc(id)}">${I('bowl')}Asignar plan nutricional</button></div></div>
  <div class="tabs">${[['clientes','Clientes'],['publicaciones','Publicaciones'],['eventos','Eventos'],['programas','Programas']].map(([k,l])=>`<button class="${t===k?'on':''}" data-act="gtab" data-k="${k}">${l}</button>`).join('')}</div>
  ${t==='clientes'?(ms.length?`<ul class="list">${ms.map(c=>`<li>${whoH(c,c.goal)}<span class="grow"></span>${meterH(compliance(c.id))}<button class="s" data-go="cliente-${esc(c.id)}-plan">Ver ficha</button></li>`).join('')}</ul>`:'<p class="muted">Sin clientes. Añádelos desde Editar.</p>')
  :t==='eventos'?`<div class="row" style="margin-bottom:12px"><span class="muted grow">Los eventos aparecen en el calendario de la app de cada miembro.</span><button class="p" data-act="groupEvent" data-id="${esc(id)}">${I('plus')}Nuevo evento</button></div>${(g.events||[]).length?`<ul class="list">${g.events.slice().sort((a,b)=>a.date<b.date?-1:1).map(e=>`<li><b style="width:110px;flex:none">${fd(e.date)}${e.time?' · '+esc(e.time):''}</b><div class="grow"><b>${esc(e.title)}</b><div class="muted" style="font-size:13px">${esc(e.place||'')}${e.place&&e.desc?' · ':''}${esc(e.desc||'')}</div></div><button class="s" data-act="groupEvent" data-id="${esc(id)}" data-k="${esc(e.id)}">${I('edit')}Editar</button></li>`).join('')}</ul>`:'<p class="muted">Sin eventos. Crea quedadas, retos o sesiones especiales para el grupo.</p>'}`
  :t==='publicaciones'?`<div class="card f" style="margin-bottom:12px"><label>Nueva publicación para el grupo<textarea id="gpost" placeholder="Escribe un aviso para todos los miembros"></textarea></label><div class="row"><span class="muted grow">${g.canComment?'Los miembros pueden comentar':'Solo tú puedes publicar'}</span><button class="p" data-act="groupPost" data-id="${esc(id)}">Publicar</button></div></div>${(g.posts||[]).slice().reverse().map(x=>`<div class="card" style="margin-bottom:8px"><div class="muted" style="font-size:13px">${x.author?esc(cname(x.author))+(x.type==='result'?' · resultado compartido':' · comentario')+' · ':''}${esc(x.date)}</div><div style="white-space:pre-wrap">${esc(x.text)}</div></div>`).join('')||'<p class="muted">Sin publicaciones.</p>'}`
  :((g.programs||[]).length?`<ul class="list">${g.programs.map(x=>`<li><b class="grow">${esc(S.programs[x.pid]?.name||'Programa eliminado')}</b><span class="muted">Desde ${fdy(x.start)}</span></li>`).join('')}</ul>`:'<p class="muted">Sin programas asignados.</p>')}`;
}
function groupForm(g){
  const isNew=!g;g=g||{id:uid(),members:[],canComment:true};
  form(isNew?'Crear grupo':'Editar grupo',`${fld('name','Nombre del grupo',g.name,'text','required placeholder="Escribe un nombre"')}${ta('desc','Descripción',g.desc,'placeholder="Escribe una descripción breve…"')}
  <fieldset style="border:1px solid var(--line);border-radius:12px;padding:10px 12px;max-height:220px;overflow:auto"><legend style="font-weight:600;font-size:14px;padding:0 6px">Clientes</legend>${clientOpts().map(([id,n])=>`<label style="display:flex;gap:10px;align-items:center;font-weight:500;min-height:36px"><input type="checkbox" name="m" value="${esc(id)}" ${(g.members||[]).includes(id)?'checked':''} style="width:20px;min-height:20px">${esc(n)}</label>`).join('')}</fieldset>
  <b style="font-size:14px">Permisos</b><label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="checkbox" name="canComment" value="1" ${g.canComment?'checked':''} style="width:20px;min-height:20px">Los miembros pueden comentar en el grupo</label>`,
  f=>{put('groups',{...g,name:f.name,desc:f.desc,members:[].concat(f.m||[]),canComment:!!f.canComment});toast('Grupo guardado')},{del:isNew?null:()=>{del('groups',g.id,'Grupo');go('clientes-grupos')}});
}

/* ================= app del cliente (vista móvil) ================= */
const APT=[['inicio','Inicio','home'],['nutri','Nutrición','bowl'],['reservas','Reservas','cal'],['evol','Evolución','chart'],['mas','Más','more']];
let ap={tab:'inicio',day:today(),wk:0,open:null,more:null,pday:0};
const firstN=c=>String(c?.name||'').split(' ')[0];
function appView(cid){
  const cs=arr('clients').filter(c=>c.status!=='archivado').sort((a,b)=>a.name.localeCompare(b.name));
  const c=S.clients[cid]||cs[0];
  if(!c)return `<div class="empty"><h2>Sin clientes</h2><p>Añade un cliente para ver su app.</p></div>`;
  if(ap.cid!==c.id){ap={tab:'inicio',day:today(),wk:0,open:null,more:null,pday:0,cid:c.id}}
  const cf=CFG();const needInit=cf.initialFormId&&S.forms[cf.initialFormId]&&!(c.forms||[]).some(f=>f.formId===cf.initialFormId);
  if(needInit&&!ap.more)ap.more='form-'+cf.initialFormId;
  if(cf.welcome&&!c.welcomed&&!ap.wshown){ap.wshown=1;after.push(()=>ovOpen(['¡Te damos la bienvenida!',`<div class="card f" style="white-space:pre-wrap">${esc(cf.welcome)}</div>${/^https:\/\//.test(cf.welcomeVideo||'')?`<a class="s hbtn" href="${esc(cf.welcomeVideo)}" target="_blank" rel="noopener">${I('play')}Ver vídeo de bienvenida</a>`:''}<button class="p" data-act="apWelcome">Empezar</button>`]))}
  const scr=ap.open?appTask(c,S.tasks[ap.open]):ap.more?appMore(c,ap.more):{inicio:appHome,nutri:appNutri,reservas:appBook,evol:appEvol,mas:appMas}[ap.tab](c);
  const title=ap.open?(S.tasks[ap.open]?.title||''):ap.more?({cuenta:'Mi cuenta',completados:'Entrenamientos completados',compras:'Productos comprados',tienda:'Tienda',videos:'Vídeos',docs:'Documentos',comunidad:'Comunidad',logros:'Logros',formularios:'Formularios',bonos:'Mis bonos',ayuda:'Ayuda',privacidad:'Política de privacidad',terminos:'Términos y condiciones',cancelacion:'Política de cancelación'}[ap.more]||(ap.more.startsWith('form-')?'Formulario':'')):APT.find(t=>t[0]===ap.tab)[1];
  return `<div class="appwrap"><div><div class="phone" role="region" aria-label="App de ${esc(c.name)}">
   <div class="ph-hd">${ap.open||ap.more?`<button class="ic s g" data-act="apBack" aria-label="Volver">${I('left')}</button>`:`<span class="lg"><svg viewBox="0 0 24 24"><path d="M13.5 2 5 13.5h6L9.5 22 19 9.5h-6.2z" fill="#ffd400"/></svg></span>`}<h2>${esc(title)}</h2><span class="av y" style="width:32px;height:32px;font-size:12px">${esc(ini(c.name))}</span></div>
   <div class="ph-bd" id="phbd">${scr}</div>
   <nav class="ph-nav" aria-label="Menú de la app">${APT.map(([k,l,ic])=>`<button class="${ap.tab===k&&!ap.open&&!ap.more?'on':''}" data-act="apTab" data-k="${k}" aria-current="${ap.tab===k?'page':'false'}">${I(ic)}${l}</button>`).join('')}</nav>
   <div class="ph-ov" id="phov" hidden></div></div></div>
   <div class="appside"><h1 class="apx" style="margin-top:0">App del cliente</h1><p class="muted apx">Así ve tu cliente su app en el móvil, con tus colores y tu logo. Todo lo que marques aquí queda guardado como si lo hubiera hecho él: completar entrenos con sus kilos, registrar medidas, reservar sesiones o escribir en la comunidad.</p>
   <label>Ver como<select id="apcli">${cs.map(x=>`<option value="${esc(x.id)}" ${x.id===c.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
   <div class="row apx" style="margin-top:12px"><button data-go="cliente-${esc(c.id)}-plan">${I('users')}Ver su ficha</button></div>
   <div class="card apx" style="margin-top:16px"><h3 style="margin-top:0">Secciones de la app</h3><ul class="list">${[['Inicio','Calendario de la semana, tareas del día, cumplimiento y esfuerzo'],['Nutrición','Plan asignado con sus comidas y macros'],['Reservas','Sus sesiones, bonos y huecos libres para reservar'],['Evolución','Peso, medidas, fotos y logros'],['Más','Cuenta, tienda, vídeos, documentos y comunidad']].map(([a,b])=>`<li><b style="width:90px;flex:none">${a}</b><span class="muted">${b}</span></li>`).join('')}</ul></div></div></div>`;
}
const tIcon=t=>TT[t.type]?.[1]||'check';
const tState=t=>t.done?(t.result==='partial'?'Parcial':'Completado'):t.result==='missed'?'No realizado':'Pendiente';
function tCard(t){return `<button class="tcard ${t.type} ${t.done?'done':''}" data-act="apOpen" data-id="${esc(t.id)}"><span class="ti">${I(tIcon(t))}</span><span class="grow"><b style="display:block">${esc(t.title)}</b><span class="muted" style="font-size:13px">${TT[t.type]?.[0]||''}${t.type==='workout'&&t.wtype!=='simple'?' · '+exCount(t.items)+' ejercicios':''}${t.type==='cardio'&&cardioTxt(t)?' · '+esc(cardioTxt(t)):''}${t.type==='recordatorio'&&t.time?' · '+esc(t.time):''}</span></span><span class="pill ${t.done?'ok':t.result==='missed'?'bad':''}">${tState(t)}</span></button>`}
function appHome(c){
  const ws=addD(mon(today()),ap.wk*7);const days=[...Array(7)].map((_,i)=>addD(ws,i));const ts=tasksOf(c.id);
  const cf=CFG();const lim=cf.viewAhead?addD(today(),+cf.viewAhead):null;const hidden=lim&&ap.day>lim;
  const dayT=hidden?[]:ts.filter(t=>t.date===ap.day);const rem=ts.filter(t=>t.type==='recordatorio'&&t.date===today()&&!t.done);
  const evs=arr('groups').filter(g=>(g.members||[]).includes(c.id)).flatMap(g=>(g.events||[]).map(e=>({...e,g}))).filter(e=>e.date===ap.day);
  const freq=(c.formsReq||[]).filter(r=>S.forms[r.formId]&&!(c.forms||[]).some(f=>f.formId===r.formId&&f.date>=r.date));const wkT=ts.filter(t=>t.date>=days[0]&&t.date<=days[6]&&t.date<=today());const cmp=wkT.length?Math.round(wkT.filter(t=>t.done).length/wkT.length*100):null;
  const rp=ts.filter(t=>t.rpe&&t.date>=addD(today(),-30)).map(t=>+t.rpe);const eff=rp.length?(rp.reduce((a,b)=>a+b,0)/rp.length).toFixed(1).replace('.',','):'—';
  const pend=arr('payments').filter(p=>p.clientId===c.id&&!p.paid);const ses=arr('sessions').filter(s=>parts(s).includes(c.id)&&s.date>=today()).sort((a,b)=>(a.date+a.time)<(b.date+b.time)?-1:1)[0];
  const nextP=[...new Set(ts.filter(t=>t.programName&&t.date>today()).map(t=>t.programName.split(' · ')[0]))].slice(0,2);
  return `<div><b style="font-size:20px">Hola, ${esc(firstN(c))}</b><div class="muted">${DIA[pd(today()).getDay()]} ${pd(today()).getDate()} de ${MESL[pd(today()).getMonth()]}</div></div>
  ${pend.length?`<div class="card f" style="background:var(--y);border-color:var(--y);color:#121212"><b>Tienes ${pend.length===1?'un pago pendiente':pend.length+' pagos pendientes'}</b><span>${esc(pend[0].concept)} · ${eur(pend[0].amount)}</span><button class="s" data-act="apMore" data-k="tienda" style="align-self:flex-start;background:#121212;color:#fff;border-color:#121212">Ver tienda</button></div>`:''}
  <div class="row" style="justify-content:space-between"><button class="ic s g" data-act="apWk" data-k="-1" aria-label="Semana anterior">${I('left')}</button><b>${fd(days[0])} - ${fd(days[6])}</b><button class="ic s g" data-act="apWk" data-k="1" aria-label="Semana siguiente">${I('right')}</button></div>
  <div class="strip">${days.map(d=>`<button class="${d===ap.day?'on':''}" data-act="apDay" data-k="${d}" aria-label="${DIA[pd(d).getDay()]} ${pd(d).getDate()}"><span>${DL[(pd(d).getDay()+6)%7]}</span><b>${pd(d).getDate()}</b><i class="${ts.some(t=>t.date===d)?'':'no'}"></i></button>`).join('')}</div>
  <div class="grid g2" style="gap:8px"><div class="card kpi" style="padding:10px"><b>${cmp==null?'—':cmp+'%'}</b><span>Cumplimiento semana</span></div><div class="card kpi" style="padding:10px"><b>${eff}</b><span>Esfuerzo medio</span></div></div>
  ${rem.length?`<button class="card f" style="text-align:start;border-color:var(--ink)" data-act="apOpen" data-id="${esc(rem[0].id)}"><b>${I('flag','style="width:16px;height:16px;vertical-align:-3px"')} Tienes ${rem.length} recordatorio${rem.length>1?'s':''} hoy</b><span class="muted">${esc(rem.map(r=>(r.time?r.time+' · ':'')+r.title).join(' · '))}</span></button>`:''}
  ${freq.length?`<button class="card f" style="text-align:start" data-act="apMore" data-k="form-${esc(freq[0].formId)}"><b>${I('form','style="width:16px;height:16px;vertical-align:-3px"')} Tienes ${freq.length===1?'un formulario':freq.length+' formularios'} por rellenar</b><span class="muted">${esc(S.forms[freq[0].formId].name)}</span></button>`:''}
  <b>${ap.day===today()?'Hoy':DIA[pd(ap.day).getDay()]+' '+fd(ap.day)}</b>
  ${ap.day<today()&&dayT.length?`<div class="muted" style="font-size:13px">Resultados del día: ${dayT.filter(t=>t.done).length} de ${dayT.length} completadas</div>`:''}
  ${hidden?'<p class="muted" style="margin:0">Tu entrenador publicará pronto la planificación de este día.</p>':dayT.map(tCard).join('')||'<p class="muted" style="margin:0">No hay tareas para este día. ¡Actividad libre!</p>'}
  ${evs.map(e=>`<button class="tcard" data-act="apEvent" data-id="${esc(e.g.id)}" data-k="${esc(e.id)}"><span class="ti">${I('cal')}</span><span class="grow"><b style="display:block">${esc(e.title)}</b><span class="muted" style="font-size:13px">Evento · ${esc(e.g.name)}${e.time?' · '+esc(e.time):''}</span></span></button>`).join('')}
  ${ses?`<b>Próxima sesión</b><div class="ses" style="border-left-color:${esc(sesColor(ses))}"><b>${fd(ses.date)} · ${esc(ses.time)} · ${esc(sesName(ses))}</b><span class="muted">${esc(ses.mode||'Presencial')} · ${esc(ses.dur)} min</span></div>`:''}
  ${nextP.length?`<b>Próximos planes</b>${nextP.map(n=>`<div class="card" style="padding:10px">${I('grid','style="width:16px;height:16px;vertical-align:-3px"')} ${esc(n)}</div>`).join('')}`:''}`;
}
function appTask(c,t){
  if(!t)return '<p class="muted">Tarea no encontrada.</p>';
  const head=`<div class="muted">${TT[t.type]?.[0]} · ${DIA[pd(t.date).getDay()]} ${fd(t.date)}${t.programName?' · '+esc(t.programName):''}</div>`;
  const grp=arr('groups').filter(g=>(g.members||[]).includes(c.id));
  const shareChk=grp.length&&(t.type==='workout'||t.type==='cardio')?`<label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="checkbox" id="apshare" style="width:20px;min-height:20px">Compartir el resultado con mi grupo</label>`:'';
  const grpBtn=grp.length&&t.type==='workout'?`<button class="s" data-act="apGroupRes" data-id="${esc(t.id)}">${I('group')}Resultados del grupo</button>`:'';
  if(t.done||t.result==='missed')return head+`<div class="card f"><span class="pill ${t.done?'ok':'bad'}" style="align-self:flex-start">${tState(t)}</span>${t.res?`<span>Resultado: <b>${esc(cardioTxt(t.res))}</b>${t.res.dist&&t.res.mins?' · ritmo '+pace(t.res)+' /km':''}</span>`:''}${t.rpe?`<span>Esfuerzo: <b>${esc(t.rpe)}/10</b></span>`:''}${t.note?`<span style="white-space:pre-wrap">${esc(t.note)}</span>`:''}</div>${t.type==='workout'&&t.wtype!=='simple'?`<div class="scroll"><table><tbody>${taskRows(t,false)}</tbody></table></div>`:''}<div class="row">${grpBtn}<button data-act="apUndo" data-id="${esc(t.id)}">Volver a pendiente</button></div>`;
  if(t.type==='workout'&&t.wtype!=='simple'){
    ap.sets=ap.sets&&ap.sets.tid===t.id?ap.sets:{tid:t.id,v:{}};let n=0;
    return head+`<div class="row"><button class="s" data-act="apTool" data-k="crono">${I('clock')}Cronómetro</button><button class="s" data-act="apTool" data-k="rm">${I('calc')}Calculadora RM</button>${grpBtn}</div>
    ${(t.items||[]).map((it,i)=>{if(it.kind==='block')return `<div class="pblk" style="background:#121212;color:#fff;font-weight:700;border-radius:10px;padding:8px 12px">${esc(it.title||'Bloque')}</div>`;
      if(it.kind==='rest')return `<button class="rst" style="justify-content:flex-start;width:100%;min-height:44px" data-act="apRest" data-k="${esc(it.secs)}">${I('clock')}<span style="text-align:start">Descansa durante ${esc(it.secs)}</span>${I('play')}</button>`;
      n++;const e=exById(it.ex);const ns=Math.max(1,Math.min(12,num(it.sets)||1));
      return `<div class="card" style="padding:12px"><div class="row" style="flex-wrap:nowrap"><span class="num" style="display:inline-grid;place-items:center;width:28px;height:28px;border-radius:8px;background:var(--soft);font-weight:700;font-size:13px;flex:none">${n}</span><b class="grow">${esc(exName(it.ex))}</b>${it.ss?'<span class="pill y">Superserie</span>':''}</div>
       <div class="muted" style="font-size:13px;margin-top:4px">${esc(it.sets)} series × ${esc(it.reps)}${it.rest?' · '+esc(it.rest)+' de descanso':''}</div>${e?.cues?`<details style="font-size:13px"><summary class="muted" style="cursor:pointer">Instrucciones</summary>${esc(e.cues)}</details>`:''}
       <div class="setrow muted" style="font-size:12px;font-weight:600"><span>Serie</span><span>Kg</span><span>Reps</span><span></span></div>
       ${[...Array(ns)].map((_,si)=>{const v=ap.sets.v[i+'.'+si]||{};return `<div class="setrow"><b style="text-align:center">${si+1}</b><input inputmode="decimal" data-live data-ps="${i}.${si}.kg" value="${esc(v.kg??(num(it.load)??''))}" aria-label="Kilos serie ${si+1}"><input inputmode="numeric" data-live data-ps="${i}.${si}.reps" value="${esc(v.reps??(String(it.reps).match(/\d+/)?.[0]||''))}" aria-label="Repeticiones serie ${si+1}"><button class="ok ${v.ok?'on':''}" data-act="apSet" data-k="${i}.${si}" aria-label="Serie ${si+1} hecha" aria-pressed="${!!v.ok}">${I('check')}</button></div>`}).join('')}
       <div class="row" style="margin-top:8px">${e?.video&&/^https:\/\//.test(e.video)?`<a href="${esc(e.video)}" target="_blank" rel="noopener" class="s">${I('video','style="width:16px;height:16px;vertical-align:-3px"')} Ver vídeo</a>`:''}<span class="sp"></span><button class="s g" data-act="apHist" data-k="${esc(it.ex)}">${I('chart')}Historial</button></div></div>`}).join('')}
    <div class="card f"><b>¿Qué esfuerzo te ha supuesto?</b><div class="rpe" role="radiogroup" aria-label="Esfuerzo del 1 al 10">${[1,2,3,4,5,6,7,8,9,10].map(v=>`<label><input type="radio" name="aprpe" value="${v}" ${v===(ap.rpe||7)?'checked':''}><span>${v}</span></label>`).join('')}</div><label>Comentario para tu entrenador<textarea id="apnote" data-live placeholder="¿Cómo te has sentido?">${esc(ap.note||'')}</textarea></label>${shareChk}</div>
    <button class="p" data-act="apFinish" data-id="${esc(t.id)}">${I('check')}Guardar entrenamiento</button><button class="g" data-act="apMiss" data-id="${esc(t.id)}">No lo he podido hacer</button>`;
  }
  let body='';
  if(t.type==='workout')body=`<div class="card f" style="white-space:pre-wrap">${esc(t.text||'Sigue las indicaciones de tu entrenador.')}</div><div class="row"><button class="s" data-act="apTool" data-k="crono">${I('clock')}Cronómetro</button></div>`;
  if(t.type==='habito')body=`<div class="card f"><b>${esc(t.title)}</b><span class="muted">Marca el hábito cuando lo hayas cumplido.</span></div>`;
  if(t.type==='recordatorio')body=`<div class="card f"><b style="font-size:20px">${esc(t.time||'')}</b><span style="white-space:pre-wrap">${esc(t.text||t.title)}</span></div>`;
  if(t.type==='cardio'){body=`<div class="card f">${t.text?`<span style="white-space:pre-wrap">${esc(t.text)}</span>`:''}${cardioTxt(t)?`<span>Objetivo: <b>${esc(cardioTxt(t))}</b></span>`:''}</div><div class="row"><button class="s" data-act="apTool" data-k="crono">${I('clock')}Cronómetro</button></div>
    <div class="card f"><b>Tu resultado</b><div class="f2"><label>Distancia recorrida (km)<input id="apcd" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(t.dist??'')}"></label><label>Tiempo (min)<input id="apcm" type="number" min="0" inputmode="numeric" value="${esc(t.mins??'')}"></label></div>
    <b>¿Qué esfuerzo te ha supuesto?</b><div class="rpe" role="radiogroup" aria-label="Esfuerzo del 1 al 10">${[1,2,3,4,5,6,7,8,9,10].map(v=>`<label><input type="radio" name="aprpe" value="${v}" ${v===(ap.rpe||7)?'checked':''}><span>${v}</span></label>`).join('')}</div>${shareChk}</div>`}
  if(t.type==='mensaje')body=`<div class="card f" style="white-space:pre-wrap">${esc(t.msg||'')}</div>`;
  if(t.type==='nutri')body=S.plans[t.planId]?planView(S.plans[t.planId]):'<p class="muted">Plan no disponible.</p>';
  if(t.type==='metricas'){const l=(c.metrics||[]).slice(-1)[0]||{};body=`<div class="card f"><b>Registra tus métricas de hoy</b><div class="f2"><label>Peso (kg)<input id="apw" type="number" step="0.1" value="${esc(l.weight??'')}"></label><label>% grasa<input id="apf" type="number" step="0.1" value="${esc(l.fat??'')}"></label><label>Cintura (cm)<input id="apwa" type="number" step="0.5" value="${esc(l.waist??'')}"></label><label>Cadera (cm)<input id="aphi" type="number" step="0.5" value="${esc(l.hip??'')}"></label></div></div>`}
  if(t.type==='foto')body=`<div class="card f"><b>Fotos de progreso</b><span class="muted">Frente, perfil y espalda, con la misma luz cada vez.</span><input type="file" id="apph" accept="image/*" multiple></div>`;
  return head+body+`<label>Comentario <small>(opcional)</small><textarea id="apnote" data-live>${esc(ap.note||'')}</textarea></label><button class="p" data-act="apDone" data-id="${esc(t.id)}">${I('check')}${t.type==='mensaje'?'Marcar como leído':t.type==='recordatorio'?'Entendido':t.type==='cardio'?'He completado el cardio':'Completar'}</button>`;
}
function appNutri(c){
  const p=S.plans[c.nutritionId];const g=S.plangroups[c.planGroupId];
  if(!p)return `<div class="empty"><h2>Sin plan nutricional</h2><p>Tu entrenador aún no te ha asignado un plan.</p></div>${g?`<b>${esc(g.name)}</b>`+(g.planIds||[]).map(i=>S.plans[i]).filter(Boolean).map(x=>`<button class="tcard" data-act="apPickPlan" data-id="${esc(x.id)}"><span class="ti">${I('bowl')}</span><b class="grow">${esc(x.name)}</b><span class="muted">${Math.round(planMac(x).kcal)} kcal</span></button>`).join(''):''}`;
  const ds=planDays(p);const di=Math.min(ap.pday,ds.length-1);const d=ds[di];const key=today();const done=(c.mealsDone||{})[key]||[];const m=planMac(p);
  return `<div class="card" style="padding:12px"><b>${esc(p.name)}</b><div class="row" style="margin-top:6px;gap:6px"><span class="pill y">${Math.round(m.kcal)} kcal</span><span class="pill">P ${Math.round(m.p)} g</span><span class="pill">C ${Math.round(m.c)} g</span><span class="pill">G ${Math.round(m.f)} g</span></div></div>
  ${ds.length>1?`<div class="tabs" style="margin:0">${ds.map((x,i)=>`<button class="${i===di?'on':''}" data-act="apPday" data-k="${i}">${esc(x.name.slice(0,3))}</button>`).join('')}</div>`:''}
  ${d.meals.map((ml,mi)=>{const mm=mealMac(ml);const ok=done.includes(di+'.'+mi);return `<div class="card" style="padding:12px"><div class="row" style="flex-wrap:nowrap"><b class="grow">${esc(ml.name)}</b><span class="muted" style="font-size:13px">${Math.round(mm.kcal)} kcal</span><button class="s ${ok?'y':''}" data-act="apMeal" data-k="${mi}" aria-pressed="${ok}">${ok?'Hecha':'Marcar'}</button></div>
   <ul style="margin:6px 0 0;padding-inline-start:18px;font-size:14px">${(ml.foods||[]).map(it=>{const f=foodById(it.fid);return `<li>${esc(it.qty)} ${esc(f?.unit==='ud'?'ud':f?.unit||'g')} ${esc(f?.name||'')}</li>`}).join('')}${(ml.recipes||[]).map(r=>`<li>${esc(S.recipes[r.rid]?.name||'')} (${esc(r.rations||1)} rac.)</li>`).join('')}</ul>${ml.text?`<div class="muted" style="font-size:13px;white-space:pre-wrap">${esc(ml.text)}</div>`:''}</div>`}).join('')}
  <button data-act="shopList" data-id="${esc(p.id)}">Lista de la compra</button>`;
}
function appBook(c){
  const cf=CFG();const now=new Date();
  const mine=arr('sessions').filter(s=>parts(s).includes(c.id)&&s.date>=today()).sort((a,b)=>(a.date+a.time)<(b.date+b.time)?-1:1);
  const vs=arr('vouchers').filter(v=>v.clientId===c.id&&vOk(v));const days=[...Array(Math.max(1,+cf.bookAhead||7))].map((_,i)=>addD(today(),i+1));
  const canCancel=s=>(new Date(s.date+'T'+(s.time||'00:00'))-now)/36e5>=(+cf.cancelHours||0);
  return `<b>Mis reservas</b>${mine.map(s=>`<div class="ses" style="border-left-color:${esc(sesColor(s))}"><b>${DIA[pd(s.date).getDay()]} ${fd(s.date)} · ${esc(s.time)}</b><span class="muted">${esc(sesName(s))} · ${esc(s.mode||'Presencial')}${s.voucherIds?.[c.id]&&S.vouchers[s.voucherIds[c.id]]?' · '+esc(S.vouchers[s.voucherIds[c.id]].name):''}</span>${canCancel(s)?`<button class="s g" style="align-self:flex-start" data-act="apCancel" data-id="${esc(s.id)}">Cancelar reserva</button>`:`<span class="muted" style="font-size:13px">Ya no se puede cancelar: el límite es ${esc(cf.cancelHours)} h antes.</span>`}</div>`).join('')||'<p class="muted" style="margin:0">No tienes sesiones reservadas.</p>'}
  <div class="row"><b class="grow">Mis bonos</b><button class="s g" data-act="apMore" data-k="bonos">Historial</button></div>${vs.length?vs.map(v=>`<div class="card" style="padding:10px"><div class="row"><b class="grow">${esc(v.name)}</b><span class="pill y">${v.total-v.used} de ${v.total}</span></div>${v.until?`<div class="muted" style="font-size:13px">Válido hasta el ${fdy(v.until)}</div>`:''}</div>`).join(''):'<p class="muted" style="margin:0">No tienes bonos activos.</p>'}
  <b>Reservar</b><span class="muted" style="font-size:13px">Puedes reservar con ${esc(cf.bookAhead)} días de antelación. <button class="g s" style="min-height:0;padding:0;border:0;text-decoration:underline" data-act="apMore" data-k="cancelacion">Política de cancelación</button></span>
  ${arr('schedules').map(h=>`<div class="card" style="padding:12px"><b>${esc(h.title)}</b><div class="muted" style="font-size:13px">${esc(h.mode)} · ${esc(h.dur)} min</div>${days.map(d=>{const sl=slotsOf(h,d);return sl.length?`<div style="margin-top:8px;font-size:13px;font-weight:600">${DIA[pd(d).getDay()]} ${fd(d)}</div><div class="row" style="gap:6px">${sl.slice(0,6).map(t=>`<button class="s" data-act="apBook" data-id="${esc(h.id)}" data-k="${d}|${t}">${t}</button>`).join('')}</div>`:''}).join('')||'<p class="muted">Sin huecos en estos días.</p>'}</div>`).join('')||'<p class="muted" style="margin:0">Tu entrenador no tiene horarios de citas publicados.</p>'}`;
}
function appEvol(c){
  const ms=(c.metrics||[]).slice().sort((a,b)=>a.date<b.date?-1:1);const l=ms[ms.length-1];const f=ms[0];
  const L=achList().map(x=>({...x,st:achState(x,c)}));const got=L.filter(x=>x.st.ok);
  const W=330,H=110;const ws=ms.map(m=>+m.weight);const mn=Math.min(...ws)-0.5,mx=Math.max(...ws)+0.5;const pts=ms.map((m,i)=>[(i/(Math.max(1,ms.length-1)))*(W-20)+10,H-10-(+m.weight-mn)/(mx-mn||1)*(H-20)]);
  return `${ms.length?`<div class="card" style="padding:12px"><div class="row"><b class="grow">Peso</b><b style="font-size:22px">${esc(l.weight)} kg</b></div>${ms.length>1?`<span class="${l.weight<=f.weight?'muted':''}" style="font-size:13px">${(l.weight-f.weight>0?'+':'')+String(Math.round((l.weight-f.weight)*10)/10).replace('.',',')} kg desde ${fd(f.date)}</span><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Evolución del peso"><path d="M${pts.map(p=>p.join(',')).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2.5"/>${pts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(--y)" stroke="var(--ink)" stroke-width="2"/>`).join('')}</svg>`:''}</div>`:'<p class="muted" style="margin:0">Aún no hay medidas registradas.</p>'}
  ${l?`<div class="grid g2" style="gap:8px">${[['% grasa',l.fat],['Cintura',l.waist&&l.waist+' cm'],['Cadera',l.hip&&l.hip+' cm'],['Registros',ms.length]].map(([a,b])=>`<div class="card kpi" style="padding:10px"><b style="font-size:18px">${esc(b??'—')}</b><span>${a}</span></div>`).join('')}</div>`:''}
  <div class="row"><b class="grow">Logros</b><button class="s g" data-act="apMore" data-k="logros">Ver todos (${got.length}/${L.length})</button></div><div class="row" style="gap:8px">${got.slice(0,6).map(x=>`<span class="badge on" title="${esc(x.name)}">${I(ACAT[x.cat]?.[1]||'trophy')}</span>`).join('')||'<span class="muted">Aún sin logros. ¡A por el primero!</span>'}</div>
  <b>Imágenes de progreso</b>${(c.photos||[]).length?`<div class="grid" style="grid-template-columns:repeat(3,1fr);gap:6px">${c.photos.slice().reverse().map(ph=>`<figure style="margin:0"><button class="g" style="padding:0;border:0;min-height:0;width:100%;display:block" data-act="apPhoto" data-k="${esc(ph.src.slice(-24))}" aria-label="Ver foto del ${fd(ph.date)} en grande"><img src="${esc(ph.src)}" alt="Foto de progreso del ${fd(ph.date)}" style="width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px;display:block"></button><figcaption class="muted" style="font-size:12px">${fd(ph.date)}</figcaption></figure>`).join('')}</div>`:'<p class="muted" style="margin:0">Sin fotos todavía.</p>'}`;
}
function appMas(c){
  const it=(k,ic,l,x)=>`<button class="mitem" data-act="apMore" data-k="${k}">${I(ic)}<span>${l}</span><span class="sp"></span>${x?`<span class="pill">${x}</span>`:''}${I('right')}</button>`;
  const vis=arr('docs').filter(d=>docVisible(d,c)).length,vv=arr('videos').filter(d=>docVisible(d,c)).length,gr=arr('groups').filter(g=>(g.members||[]).includes(c.id)).length;
  return `<div class="who"><span class="av y" style="width:48px;height:48px">${esc(ini(c.name))}</span><div><b>${esc(c.name)}</b><small>${esc(c.email||'')}</small></div></div>
  <div>${it('cuenta','users','Mi cuenta')}${it('completados','check','Entrenamientos completados',tasksOf(c.id).filter(t=>t.done&&t.type==='workout').length)}${it('compras','receipt','Productos comprados')}${it('tienda','box','Tienda',arr('products').filter(p=>p.visible!==false).length)}${it('videos','video','Vídeos',vv)}${it('docs','doc','Documentos',vis)}${it('comunidad','group','Comunidad',gr||'')}${it('logros','trophy','Logros')}${it('formularios','form','Formularios',(c.formsReq||[]).filter(r=>S.forms[r.formId]&&!(c.forms||[]).some(f=>f.formId===r.formId&&f.date>=r.date)).length||'')}${it('bonos','ticket','Mis bonos',arr('vouchers').filter(v=>v.clientId===c.id&&vOk(v)).length||'')}</div>
  <div><b class="muted" style="font-size:13px">Otros</b>${[['ayuda','Ayuda'],['cancelacion','Política de cancelación'],['privacidad','Política de privacidad'],['terminos','Términos y condiciones']].map(([k,x])=>it(k,'info',x)).join('')}<button class="mitem" data-go="cliente-${esc(c.id)}-plan">${I('left')}<span>Cerrar sesión</span></button></div>`;
}
function appMore(c,k){
  if(k==='cuenta')return `<div class="row" style="flex-wrap:nowrap">${c.avatar?`<img src="${esc(c.avatar)}" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover">`:`<span class="av y" style="width:64px;height:64px">${esc(ini(c.name))}</span>`}<label class="grow">Foto de perfil<input type="file" id="apav" accept="image/*"></label></div>
   <div class="card f"><label>Nombre<input value="${esc(c.name)}" disabled></label><label>Email<input id="apem" type="email" value="${esc(c.email||'')}"></label><label>Teléfono<input id="apte" type="tel" value="${esc(c.phone||'')}"></label><label>Dirección<input id="apad" value="${esc(c.address||'')}"></label>
   <label>Recibir notificaciones<select id="apno">${[['all','Por email y en el móvil'],['email','Solo por email'],['mobile','Solo en el móvil'],['none','No recibir']].map(([v,l])=>`<option value="${v}" ${(c.notif||'all')===v?'selected':''}>${l}</option>`).join('')}</select></label></div>
   <p class="muted" style="margin:0">Estado: ${esc({pausado:'Pausado',archivado:'Archivado'}[c.status]||'Activo')} · ${tasksOf(c.id).filter(t=>t.done).length} tareas completadas</p><button class="p" data-act="apProfile">Guardar cambios</button>`;
  if(k==='formularios'){const req=(c.formsReq||[]).filter(r=>S.forms[r.formId]);const pend=req.filter(r=>!(c.forms||[]).some(f=>f.formId===r.formId&&f.date>=r.date));
    return `<b>Por rellenar</b>${pend.map(r=>`<button class="tcard" data-act="apMore" data-k="form-${esc(r.formId)}"><span class="ti">${I('form')}</span><span class="grow"><b style="display:block">${esc(S.forms[r.formId].name)}</b><span class="muted" style="font-size:13px">Enviado el ${fd(r.date)}</span></span><span class="pill y">Pendiente</span></button>`).join('')||'<p class="muted" style="margin:0">No tienes formularios pendientes.</p>'}
    <b>Rellenados</b>${(c.forms||[]).slice().reverse().map(f=>`<details class="card" style="padding:10px"><summary style="cursor:pointer"><b>${esc(f.name)}</b> <span class="muted" style="font-size:13px">${fd(f.date)}</span></summary>${(f.answers||[]).map(a=>`<p style="margin:8px 0 0;font-size:14px"><b>${esc(a.q)}</b><br>${esc(a.a||'—')}</p>`).join('')}</details>`).join('')||'<p class="muted" style="margin:0">Aún no has rellenado ninguno.</p>'}`}
  if(k.startsWith('form-')){const fm=S.forms[k.slice(5)];if(!fm)return '<p class="muted">Formulario no disponible.</p>';const ini0=CFG().initialFormId===fm.id&&!(c.forms||[]).some(f=>f.formId===fm.id);
    return `${ini0?`<div class="card f" style="background:var(--y);border-color:var(--y);color:#121212"><b>Antes de empezar</b><span>Tu entrenador necesita estos datos para preparar tu plan.</span></div>`:''}<form id="apform" class="f" data-id="${esc(fm.id)}"><b style="font-size:18px">${esc(fm.name)}</b>${(fm.questions||[]).map(qIn).join('')}<button class="p" type="submit">Enviar respuestas</button></form>`}
  if(k==='bonos'){const all=arr('vouchers').filter(v=>v.clientId===c.id);const act=all.filter(vOk),hist=all.filter(v=>!vOk(v));
    const card=v=>`<div class="card f" style="padding:12px"><div class="row"><b class="grow">${esc(v.name)}</b><span class="pill ${vOk(v)?'y':''}">${v.total-v.used} de ${v.total}</span></div><span class="muted" style="font-size:13px">Desde ${fd(v.date)}${v.until?' · válido hasta '+fdy(v.until):''}${v.recovery?' · bono de recuperación':''}${v.archived?' · en el historial':v.until&&v.until<today()?' · caducado':v.used>=v.total?' · agotado':''}</span>${(v.log||[]).length?`<details><summary class="muted" style="cursor:pointer;font-size:13px">Movimientos (${v.log.length})</summary><ul style="margin:6px 0 0;padding-inline-start:18px;font-size:13px">${v.log.slice().reverse().map(l=>`<li>${esc(l.date)} · ${esc(l.txt)}</li>`).join('')}</ul></details>`:''}</div>`;
    return `<b>Activos</b>${act.map(card).join('')||'<p class="muted" style="margin:0">No tienes bonos activos.</p>'}<b>Historial de bonos</b>${hist.map(card).join('')||'<p class="muted" style="margin:0">Sin bonos en el historial.</p>'}`}
  if(k==='cancelacion'){const cf=CFG();return `<div class="card f"><b>Cancelación de reservas</b><span>Puedes cancelar una reserva hasta <b>${esc(cf.cancelHours)} horas</b> antes de su inicio. Después ya no se puede cancelar desde la app.</span><span>${cf.recovery?(+cf.recoveryDays?`Al cancelar se generará un bono de recuperación válido durante ${esc(cf.recoveryDays)} días.`:'Al cancelar se generará un bono de recuperación con validez ilimitada.'):'Al cancelar a tiempo, la sesión se devuelve a tu bono.'}</span></div>`}
  if(k==='ayuda')return `<div class="card f"><b>¿Necesitas ayuda?</b><span>Escribe a tu entrenador desde la comunidad o en el comentario de cualquier tarea. Para problemas con pagos o reservas, contacta directamente con tu entrenador.</span></div>`;
  if(k==='privacidad'||k==='terminos')return `<div class="card f"><span class="muted">Tu entrenador publicará aquí ${k==='privacidad'?'su política de privacidad':'los términos y condiciones del servicio'}.</span></div>`;
  if(k==='completados'){const h=tasksOf(c.id).filter(t=>t.done&&t.type==='workout').sort((a,b)=>a.date<b.date?1:-1);return h.map(tCard).join('')||'<p class="muted">Aún no has completado entrenamientos.</p>'}
  if(k==='compras'){const ps=arr('payments').filter(p=>p.clientId===c.id).sort((a,b)=>a.date<b.date?1:-1);return ps.map(p=>`<div class="card" style="padding:10px"><div class="row"><b class="grow">${esc(p.concept)}</b><b>${eur(p.amount)}</b></div><div class="row"><span class="muted grow" style="font-size:13px">${fdy(p.date)}</span><span class="pill ${p.paid?'ok':'y'}">${p.paid?'Pagado':'Pendiente'}</span></div></div>`).join('')||'<p class="muted">Sin compras.</p>'}
  if(k==='tienda')return arr('products').filter(p=>p.visible!==false).map(p=>`<div class="card f"><b>${esc(p.name)}</b><span class="muted" style="font-size:13px">${esc(p.desc||'')}</span><div class="row"><b class="grow" style="font-size:20px">${eur(p.price)}${p.kind==='suscripcion'?`<small class="muted" style="font-size:13px"> / ${esc(freqTxt(p).replace('Cada ','').toLowerCase())}</small>`:''}</b>${p.sessions?`<span class="pill y">${esc(p.sessions)} sesiones</span>`:''}</div>${p.trial?`<span class="muted" style="font-size:13px">${esc(p.trial)} días de prueba</span>`:''}<button class="p" data-act="apBuy" data-id="${esc(p.id)}">${p.kind==='suscripcion'?'Suscribirme':'Comprar'}</button></div>`).join('')+'<p class="note">El pago con tarjeta necesita la pasarela de pagos; aquí la compra queda como pago pendiente para tu entrenador.</p>';
  if(k==='videos'){const vs=arr('videos').filter(v=>docVisible(v,c));return vs.map(v=>`<div class="card f"><b>${esc(v.name)}</b><div class="row">${(v.cats||[]).map(t=>`<span class="pill">${esc(t)}</span>`).join('')}</div>${/^https:\/\//.test(v.url||'')?`<a href="${esc(v.url)}" target="_blank" rel="noopener">${I('play','style="width:16px;height:16px;vertical-align:-3px"')} Ver vídeo</a>`:''}</div>`).join('')||'<p class="muted">No hay vídeos que mostrar.</p>'}
  if(k==='docs'){const ds=arr('docs').filter(d=>docVisible(d,c));return ds.map(d=>`<div class="card f"><b>${esc(d.name)}</b><span class="muted" style="font-size:13px">${esc(d.desc||'')}</span>${/^https:\/\//.test(d.url||'')?`<a href="${esc(d.url)}" target="_blank" rel="noopener">Abrir documento</a>`:''}</div>`).join('')||'<p class="muted">No hay documentos.</p>'}
  if(k==='logros')return achList().map(x=>({...x,st:achState(x,c)})).map(x=>`<div class="row" style="flex-wrap:nowrap"><span class="badge ${x.st.ok?'on':''}">${I(ACAT[x.cat]?.[1]||'trophy')}</span><div class="grow"><b>${esc(x.name)}</b><div class="muted" style="font-size:13px">${esc(achCond(x))}</div>${x.st.ok?'':`<span class="meter"><i style="width:${Math.round(x.st.p*100)}%"></i></span>`}</div></div>`).join('');
  if(k==='comunidad'){const gs=arr('groups').filter(g=>(g.members||[]).includes(c.id));return gs.map(g=>`<div class="card f"><b>${esc(g.name)}</b>${(g.events||[]).filter(e=>e.date>=today()).sort((a,b)=>a.date<b.date?-1:1).slice(0,3).map(e=>`<button class="tcard" data-act="apEvent" data-id="${esc(g.id)}" data-k="${esc(e.id)}"><span class="ti">${I('cal')}</span><span class="grow"><b style="display:block">${esc(e.title)}</b><span class="muted" style="font-size:13px">${fd(e.date)}${e.time?' · '+esc(e.time):''}</span></span></button>`).join('')}${(g.posts||[]).slice(-6).reverse().map(x=>`<div style="border-top:1px solid var(--line);padding-top:6px"><div class="muted" style="font-size:12px">${esc(x.author?cname(x.author):'Tu entrenador')} · ${esc(x.date)}</div><div style="white-space:pre-wrap;font-size:14px">${esc(x.text)}</div></div>`).join('')}${g.canComment?`<div class="row" style="flex-wrap:nowrap"><input id="apc-${esc(g.id)}" placeholder="Escribe un comentario" aria-label="Comentario en ${esc(g.name)}"><button class="s p" data-act="apPost" data-id="${esc(g.id)}">Enviar</button></div>`:'<span class="muted" style="font-size:13px">Solo tu entrenador puede publicar.</span>'}</div>`).join('')||'<p class="muted">No perteneces a ningún grupo.</p>'}
  return '';
}
/* herramientas: cronómetro y calculadora */
let crono=null;
function ovOpen(html){const o=$('#phov');if(!o)return;o.hidden=false;o.innerHTML=`<div class="ph-hd"><button class="ic s g" data-act="ovClose" aria-label="Cerrar">${I('left')}</button><h2>${html[0]}</h2></div><div class="ph-bd">${html[1]}</div>`}
function ovClose(){clearInterval(crono?.iv);crono=null;const o=$('#phov');if(o){o.hidden=true;o.innerHTML=''}}
const mmss=s=>pad(Math.floor(Math.max(0,s)/60))+':'+pad(Math.max(0,s)%60);
function cronoUI(mode,preset){
  clearInterval(crono?.iv);crono={mode,run:false,t:0,ph:'ready',r:1,work:40,rest:20,rounds:6,left:preset||60};
  const tabs=`<div class="seg" role="tablist">${[['crono','Cronómetro'],['timer','Temporizador'],['int','Intervalos']].map(([k,l])=>`<button class="${mode===k?'on':''}" data-act="crMode" data-k="${k}">${l}</button>`).join('')}</div>`;
  const cfg=mode==='timer'?`<label>Tiempo (segundos)<input id="crl" type="number" min="5" value="${crono.left}"></label>`:mode==='int'?`<div class="f2"><label>Trabajo (s)<input id="crw" type="number" min="5" value="40"></label><label>Descanso (s)<input id="crr" type="number" min="0" value="20"></label><label>Rondas<input id="crn" type="number" min="1" value="6"></label></div>`:'';
  ovOpen(['Cronómetro',`${tabs}${cfg}<div class="phase" id="crph" style="background:var(--soft)">${mode==='int'?'Prepárate':mode==='timer'?'Temporizador':'Tiempo'}</div><div class="clock" id="crck" aria-live="polite">${mode==='timer'?mmss(crono.left):'00:00'}</div><div class="row" style="justify-content:center"><button class="p" id="crgo" data-act="crGo">${I('play')}Iniciar</button><button data-act="crReset">Reiniciar</button></div>`]);
}
function crTick(){const c=crono;if(!c)return;const ck=$('#crck'),ph=$('#crph');if(!ck){clearInterval(c.iv);return}
  if(c.mode==='crono'){c.t++;ck.textContent=mmss(c.t);return}
  if(c.mode==='timer'){c.left--;ck.textContent=mmss(c.left);if(c.left<=0){clearInterval(c.iv);c.run=false;ph.textContent='¡Finalizado!';ph.style.background='var(--y)';$('#crgo').innerHTML=I('play')+'Iniciar'}return}
  c.left--;if(c.left<=0){if(c.ph==='ready'||c.ph==='rest'){if(c.ph==='rest')c.r++;if(c.r>c.rounds){clearInterval(c.iv);c.run=false;ph.textContent='¡Finalizado!';ph.style.background='var(--y)';ck.textContent='00:00';return}c.ph='work';c.left=c.work}else{c.ph=c.rest?'rest':'work';if(!c.rest)c.r++;if(c.r>c.rounds){clearInterval(c.iv);c.run=false;ph.textContent='¡Finalizado!';ph.style.background='var(--y)';ck.textContent='00:00';return}c.left=c.rest||c.work}}
  ph.textContent=(c.ph==='work'?'Trabajo':c.ph==='rest'?'Descanso':'Prepárate')+(c.ph!=='ready'?` · ronda ${c.r} de ${c.rounds}`:'');ph.style.background=c.ph==='work'?'#121212':c.ph==='rest'?'var(--y)':'var(--soft)';ph.style.color=c.ph==='work'?'#fff':'#121212';ck.textContent=mmss(c.left)}
function rmUI(){ovOpen(['Calculadora de RM',`<p class="muted" style="margin:0">Calcula el peso máximo orientativo que puedes levantar por repetición.</p><div class="f2"><label>Peso (kg)<input id="rmw" type="number" step="0.5" min="0"></label><label>Repeticiones<input id="rmr" type="number" min="1" max="12"></label></div><button class="p" data-act="rmCalc">Calcular</button><div id="rmo"><p class="muted">Introduce los datos para ver los resultados.</p></div><p class="note">Fórmula de Brzycki: peso / (1,0278 − 0,0278 × repeticiones). Orientativa hasta 10-12 repeticiones.</p>`])}
function histUI(c,ex){const rows=tasksOf(c.id).filter(t=>t.done&&t.type==='workout').sort((a,b)=>a.date<b.date?-1:1).map(t=>{let kg=0,reps=0;(t.items||[]).forEach((it,i)=>{if(isEx(it)&&it.ex===ex){kg=Math.max(kg,num(t.loads?.[i])??num(it.load)??0);reps+=(num(it.sets)||0)*repsN(it.reps)}});return{d:t.date,kg,reps}}).filter(x=>x.reps);const mx=Math.max(1,...rows.map(r=>r.kg));
  ovOpen([esc(exName(ex)),rows.length?`<div class="grid g2" style="gap:8px"><div class="card kpi" style="padding:10px"><b>${String(mx).replace('.',',')} kg</b><span>Peso máximo</span></div><div class="card kpi" style="padding:10px"><b>${rows.length}</b><span>Sesiones</span></div></div>${rows.slice(-10).reverse().map(r=>`<div class="bar" style="grid-template-columns:52px minmax(0,1fr) 90px"><span>${fd(r.d)}</span><div><i style="width:${r.kg/mx*100}%"></i></div><b>${String(r.kg).replace('.',',')} kg · ${r.reps}</b></div>`).join('')}`:'<p class="muted">Aún no hay registros de este ejercicio.</p>'])}

function vCliente(c,tab){
  const id=c.id;
  const top=`<div class="head"><div class="who"><span class="av y" style="width:52px;height:52px;font-size:18px">${esc(ini(c.name))}</span><div><h1>${esc(c.name)}</h1><div class="row" style="margin-top:4px">${(c.tags||[]).map(t=>`<span class="pill">${esc(t)}</span>`).join('')}<span class="pill ${planState(c)[1]}">${planState(c)[0]}</span><span class="muted">${esc(c.goal||'')}</span></div></div></div><div class="row"><a class="s hbtn" href="#app-${esc(id)}">${I('phone')}Ver como cliente</a><button data-act="editClient" data-id="${esc(id)}">${I('edit')}Editar</button></div></div>`;
  return top+({plan:cPlan,info:cInfo,nutri:cNutri,archivos:cFiles,evol:cEvol,seg:cSeg}[tab]||cPlan)(c);
}
function cPlan(c){
  const id=c.id,base=new Date();base.setDate(1);base.setMonth(base.getMonth()+ui.calM);
  const y=base.getFullYear(),m=base.getMonth();const first=ds(base);const last=ds(new Date(y,m+1,0));
  let ts=tasksOf(id);if(ui.calF)ts=ts.filter(t=>t.type===ui.calF);
  const inM=ts.filter(t=>t.date>=first&&t.date<=last);
  const done=inM.filter(t=>t.done).length,pending=inM.filter(t=>!t.done&&t.date<=today()).length;
  const head=`<div class="row" style="margin-bottom:14px"><button class="ic" data-act="calM" data-k="-1" aria-label="Mes anterior">${I('left')}</button><button class="ic" data-act="calM" data-k="1" aria-label="Mes siguiente">${I('right')}</button><button data-act="calM" data-k="0">Hoy</button>
   <div class="seg">${[['mes','Mes'],['lista','Lista']].map(([k,l])=>`<button class="${ui.calView===k?'on':''}" data-act="calView" data-k="${k}">${l}</button>`).join('')}</div>
   <h2 style="margin:0 10px">${MESL[m][0].toUpperCase()+MESL[m].slice(1)} ${y}</h2><span class="sp"></span>
   <select id="calF" aria-label="Filtrar tareas" style="width:auto;border-radius:999px"><option value="">Todas las tareas</option>${Object.entries(TT).map(([k,[l]])=>`<option value="${k}" ${ui.calF===k?'selected':''}>${l}</option>`).join('')}</select>
   <button data-act="assignProg" data-id="${esc(id)}">${I('grid')}Asignar programa</button><button class="p" data-act="newTask" data-id="${esc(id)}">${I('plus')}Tarea</button></div>
   <div class="row" style="gap:28px;margin-bottom:14px"><div class="row"><span class="pill ok">${I('check','style="width:14px;height:14px"')}${done}</span><span class="muted">Tareas completadas</span></div><div class="row"><span class="pill ${pending?'bad':''}">${pending}</span><span class="muted">Sin completar (hasta hoy)</span></div><div class="row"><span class="pill">${inM.length-done-pending}</span><span class="muted">Futuras</span></div></div>`;
  if(ui.calView==='lista'){
    const ls=inM.slice().sort((a,b)=>a.date<b.date?-1:1);
    return head+(ls.length?`<ul class="list">${ls.map(t=>`<li><b style="width:70px">${fd(t.date)}</b><span class="chip ${t.type} ${t.done?'done':''} ${t.result==='missed'?'missed':''}" data-task="${esc(t.id)}" style="max-width:55%">${I(TT[t.type]?.[1])}${esc(t.title)}</span><span class="grow muted">${t.programName?esc(t.programName):''}</span>${t.done?`<span class="pill ok">Hecha${t.rpe?' · RPE '+esc(t.rpe):''}</span>`:`<button class="s" data-task="${esc(t.id)}">Abrir</button>`}</li>`).join('')}</ul>`:'<p class="muted">Sin tareas este mes.</p>');
  }
  const start=mon(first);const cells=[...Array(42)].map((_,i)=>addD(start,i));
  const by={};ts.forEach(t=>(by[t.date]=by[t.date]||[]).push(t));
  return head+`<div class="cal">${DL.map(d=>`<div class="dh">${d}</div>`).join('')}${cells.map(d=>{const l=(by[d]||[]).sort((a,b)=>(a.type>b.type?1:-1));return `<div class="c ${d.slice(0,7)!==first.slice(0,7)?'out':''} ${d===today()?'td':''}" data-day="${d}" data-id="${esc(id)}"><div class="n">${pd(d).getDate()}</div>${l.slice(0,4).map(t=>`<span class="chip ${t.type} ${t.done?'done':''} ${t.result==='missed'?'missed':''}" data-task="${esc(t.id)}" title="${esc(t.title)}">${I(TT[t.type]?.[1])}${esc(t.title)}</span>`).join('')}${l.length>4?`<span class="muted" style="font-size:12px">+${l.length-4} más</span>`:''}</div>`}).join('')}</div><p class="note">Pulsa un día para añadir una tarea, o una tarea para completarla o editarla.</p>`;
}
function cInfo(c){
  const t=ui.ctab.info||'general';const id=c.id;
  const tabs=`<div class="tabs">${[['general','General'],['formularios','Formularios'],['historial','Historial'],['plan','Plan y productos']].map(([k,l])=>`<button class="${t===k?'on':''}" data-itab="${k}">${l}</button>`).join('')}</div>`;
  let b='';
  if(t==='general')b=`<div class="grid g2"><div class="card"><h2>Datos personales</h2><table><tbody>${[['Email',c.email],['Teléfono',c.phone],['Objetivo',c.goal],['Fecha de nacimiento',c.birth&&fdy(c.birth)],['Edad',c.age&&c.age+' años'],['Altura',c.height&&c.height+' cm'],['Sexo',c.sex==='m'?'Mujer':c.sex==='h'?'Hombre':''],['Alta',c.start&&fdy(c.start)],['Profesional',S.team[c.coachId]?.name||'Yo'],['Estado',{pausado:'Pausado',archivado:'Archivado'}[c.status]||'Activo']].map(([k,v])=>`<tr><td class="muted" style="width:40%">${k}</td><td>${esc(v||'—')}</td></tr>`).join('')}</tbody></table></div>
  <div class="card"><h2>Salud y observaciones</h2><p><b>Alergias e intolerancias</b><br>${esc(c.allergies||'Ninguna indicada')}</p><p><b>Lesiones y datos clínicos</b><br>${esc(c.clinical||'Ninguno indicado')}</p><p style="white-space:pre-wrap"><b>Observaciones</b><br>${esc(c.notes||'—')}</p><button data-act="editClient" data-id="${esc(id)}">${I('edit')}Editar datos</button></div></div>`;
  if(t==='formularios'){const fa=c.forms||[];const pend=(c.formsReq||[]).filter(r=>S.forms[r.formId]&&!fa.some(f=>f.formId===r.formId&&f.date>=r.date));b=`${pend.length?`<div class="card" style="margin-bottom:12px"><b>Pendientes de rellenar en su app</b><ul class="list">${pend.map(r=>`<li><b class="grow">${esc(S.forms[r.formId].name)}</b><span class="muted">Enviado el ${fd(r.date)}</span><button class="s g" data-act="unsendForm" data-id="${esc(id)}" data-k="${esc(r.formId)}">Retirar</button></li>`).join('')}</ul></div>`:''}<div class="row" style="margin-bottom:12px"><span class="sp"></span><button data-act="sendForm" data-id="${esc(id)}" ${arr('forms').length?'':'disabled'}>${I('phone')}Enviar a su app</button><button class="p" data-act="fillForm" data-id="${esc(id)}" ${arr('forms').length?'':'disabled'}>${I('form')}Rellenar formulario</button></div>${!arr('forms').length?'<p class="muted">Crea un formulario en Biblioteca, Formularios.</p>':''}${fa.length?fa.slice().reverse().map(f=>`<div class="card" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><h3>${esc(f.name)}</h3><span class="muted">${fdy(f.date)}</span></div>${(f.answers||[]).map(a=>`<p style="margin:8px 0"><b>${esc(a.q)}</b><br>${esc(a.a||'—')}</p>`).join('')}</div>`).join(''):'<p class="muted">Sin formularios respondidos.</p>'}`}
  if(t==='historial'){const h=tasksOf(id).filter(x=>x.done).sort((a,b)=>(a.doneAt||a.date)<(b.doneAt||b.date)?1:-1);b=h.length?`<ul class="list">${h.slice(0,60).map(x=>`<li><span class="chip ${x.type}" style="max-width:50%">${I(TT[x.type]?.[1])}${esc(x.title)}</span><span class="grow muted">${x.note?esc(x.note):''}</span>${x.rpe?`<span class="pill">RPE ${esc(x.rpe)}</span>`:''}<span class="muted">${esc(x.doneAt||fd(x.date))}</span></li>`).join('')}</ul>`:'<p class="muted">Aún no ha completado tareas.</p>'}
  if(t==='plan'){const vs=arr('vouchers').filter(v=>v.clientId===id);const ps=arr('payments').filter(p=>p.clientId===id).sort((a,b)=>a.date<b.date?1:-1);
    b=`<div class="row" style="margin-bottom:12px"><span class="sp"></span><button data-act="newPay" data-id="${esc(id)}">${I('receipt')}Nuevo comprobante</button><button class="p" data-act="sellProduct" data-id="${esc(id)}">${I('box')}Asignar producto</button></div>
    <h2>Bonos</h2>${vs.filter(v=>!v.archived).length?`<div class="grid g3" style="margin-bottom:18px">${vs.filter(v=>!v.archived).map(voucherCard).join('')}</div>`:'<p class="muted">Sin bonos.</p>'}${vs.some(v=>v.archived)?`<h2>Historial de bonos</h2><div class="grid g3" style="margin-bottom:18px">${vs.filter(v=>v.archived).map(voucherCard).join('')}</div>`:''}<h2>Pagos</h2>${payTable(ps,false)}`}
  return tabs+b;
}
function voucherCard(v){const left=v.total-v.used;return `<div class="card f"><div class="row" style="justify-content:space-between"><h3>${esc(v.name)}</h3><span class="pill ${left?'y':''}">${left} de ${v.total}</span></div><div class="squares" style="grid-template-columns:repeat(${Math.min(10,v.total)},1fr)">${[...Array(Math.min(v.total,20))].map((_,i)=>`<i class="${i<v.used?'':'on'}"></i>`).join('')}</div><div class="row"><span class="muted grow">Comprado el ${fd(v.date)}</span><button class="s" data-act="useVoucher" data-id="${esc(v.id)}" ${vOk(v)?'':'disabled'}>Consumir 1</button></div>${v.until||v.recovery||v.archived?`<span class="muted" style="font-size:13px">${v.recovery?'Bono de recuperación · ':''}${v.until?'Válido hasta '+fdy(v.until):'Sin caducidad'}${v.archived?' · en el historial':''}</span>`:''}${(v.log||[]).length?`<details><summary class="muted" style="cursor:pointer;font-size:13px">Movimientos (${v.log.length})</summary><ul style="margin:6px 0 0;padding-inline-start:18px;font-size:13px">${v.log.slice().reverse().map(l=>`<li>${esc(l.date)} · ${esc(l.txt)}</li>`).join('')}</ul></details>`:''}<div class="row"><button class="s g" data-act="voucherHist" data-id="${esc(v.id)}">${v.archived?'Recuperar del historial':'Mandar al historial'}</button><button class="s g" data-act="voucherDel" data-id="${esc(v.id)}">${I('trash')}Eliminar</button></div></div>`}
function cNutri(c){
  const pl=S.plans[c.nutritionId];const g=S.plangroups[c.planGroupId];
  return `<div class="card" style="margin-bottom:16px"><div class="f2"><label>Plan nutricional asignado<select id="selPlan" data-id="${esc(c.id)}"><option value="">Sin plan</option>${arr('plans').map(p=>`<option value="${esc(p.id)}" ${p.id===c.nutritionId?'selected':''}>${esc(p.name)} · ${Math.round(planMac(p).kcal)} kcal</option>`).join('')}</select></label><label>Agrupación de planes <small>(tu cliente elige entre ellos)</small><select id="selPG" data-id="${esc(c.id)}"><option value="">Ninguna</option>${arr('plangroups').map(x=>`<option value="${esc(x.id)}" ${x.id===c.planGroupId?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label></div><div class="row" style="margin-top:10px"><button data-act="calcFor" data-id="${esc(c.id)}">Calcular con sus datos</button></div>${c.allergies?`<p class="note" style="margin-top:10px">Alergias e intolerancias: ${esc(c.allergies)}</p>`:''}</div>${pl?planView(pl):'<div class="empty"><h2>Sin plan asignado</h2><p>Asígnale un plan de tu librería o crea uno con la calculadora de macros.</p></div>'}
  ${g?`<h2 style="margin-top:18px">${esc(g.name)}</h2><div class="grid g3">${(g.planIds||[]).map(i=>S.plans[i]).filter(Boolean).map(p=>`<div class="card"><b>${esc(p.name)}</b><p class="muted" style="margin:4px 0 8px">${Math.round(planMac(p).kcal)} kcal · ${p.ptype==='semanal'?'Semanal':'Diario'}</p><button class="s" data-act="viewPlan" data-id="${esc(p.id)}">${I('eye')}Ver</button></div>`).join('')}</div>`:''}`;
}
const docVisible=(d,c)=>d.vis!=='tags'||(d.tags||[]).some(t=>(c.tags||[]).includes(t));
function cFiles(c){
  const ds=arr('docs').filter(d=>docVisible(d,c)),vs=arr('videos').filter(v=>docVisible(v,c));
  return `<p class="muted" style="margin-top:0">Lo que tu cliente ve en sus apartados de Documentos y Vídeos, según la visibilidad de cada elemento.</p><h2>Documentos <sup>${ds.length}</sup></h2>${ds.length?`<ul class="list">${ds.map(d=>`<li>${I('doc','style="width:22px;height:22px;flex:none"')}<div class="grow"><b>${esc(d.name)}</b><div class="muted" style="font-size:13px">${esc(d.desc||'')}</div></div>${d.url&&/^https:\/\//.test(d.url)?`<a href="${esc(d.url)}" target="_blank" rel="noopener">Abrir</a>`:''}</li>`).join('')}</ul>`:'<p class="muted">Ningún documento visible para este cliente.</p>'}
  <h2>Vídeos <sup>${vs.length}</sup></h2>${vs.length?`<ul class="list">${vs.map(v=>`<li>${I('video','style="width:22px;height:22px;flex:none"')}<b class="grow">${esc(v.name)}</b>${v.url&&/^https:\/\//.test(v.url)?`<a href="${esc(v.url)}" target="_blank" rel="noopener">Ver</a>`:''}</li>`).join('')}</ul>`:'<p class="muted">Ningún vídeo visible para este cliente.</p>'}`;
}
function cEvol(c){
  const t=ui.ctab.evol||'panel';const id=c.id;
  const tabs=`<div class="tabs">${[['panel','Panel de progreso'],['corporal','Evolución corporal'],['fotos','Imágenes de progreso'],['cumplimiento','Cumplimiento'],['logros','Logros']].map(([k,l])=>`<button class="${t===k?'on':''}" data-etab="${k}">${l}</button>`).join('')}</div>`;
  if(t==='corporal'){const ms=(c.metrics||[]).slice().sort((a,b)=>a.date<b.date?-1:1);
    if(ms.length>1)after.push(()=>chart(ms));
    return tabs+`<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Peso corporal</h2><button class="p" data-act="newMetric" data-id="${esc(id)}">${I('plus')}Registrar medidas</button></div>${ms.length>1?'<svg class="chart" id="wchart" role="img" aria-label="Evolución del peso"></svg>':'<p class="muted">Registra al menos dos mediciones para ver la gráfica.</p>'}</div>
    ${ms.length?`<div class="scroll"><table class="stack"><thead><tr><th>Fecha</th><th>Peso (kg)</th><th>% grasa</th><th>Cintura (cm)</th><th>Cadera (cm)</th><th></th></tr></thead><tbody>${ms.slice().reverse().map(m=>`<tr><td>${fdy(m.date)}</td><td>${esc(m.weight)}</td><td>${esc(m.fat??'—')}</td><td>${esc(m.waist??'—')}</td><td>${esc(m.hip??'—')}</td><td><button class="s g" data-act="delMetric" data-id="${esc(id)}" data-k="${esc(m.date)}">Borrar</button></td></tr>`).join('')}</tbody></table></div>`:''}`}
  if(t==='fotos'){const ph=(c.photos||[]).slice().reverse();return tabs+(ph.length?`<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px">${ph.map(x=>`<figure style="margin:0"><a href="${esc(x.src)}" target="_blank" rel="noopener"><img src="${esc(x.src)}" alt="Foto de progreso del ${fd(x.date)}" style="width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:12px;display:block"></a><figcaption class="muted" style="font-size:13px">${fdy(x.date)}</figcaption></figure>`).join('')}</div>`:'<p class="muted">Tu cliente aún no ha subido fotos. Programa una tarea de «Foto de progreso» para pedírselas.</p>')}
  if(t==='cumplimiento'){const wk=[...Array(8)].map((_,i)=>{const s=addD(mon(today()),-7*(7-i)),e=addD(s,6);const ts=tasksOf(id).filter(x=>x.date>=s&&x.date<=e&&x.date<=today());return[s,ts.length?Math.round(ts.filter(x=>x.done).length/ts.length*100):null,ts.length]});
    const byT=Object.keys(TT).map(k=>{const ts=tasksOf(id).filter(x=>x.type===k&&x.date<=today()&&x.date>=addD(today(),-30));return[TT[k][0],ts.length?Math.round(ts.filter(x=>x.done).length/ts.length*100):null]}).filter(x=>x[1]!=null);
    return tabs+`<div class="grid g2"><div class="card"><h2>Por semana</h2>${wk.map(([s,v,n])=>`<div class="bar"><span>${fd(s)}</span><div><i style="width:${v||0}%"></i></div><b>${v==null?'—':v+'%'}</b></div>`).join('')}<p class="note">Tareas completadas sobre las programadas hasta hoy.</p></div><div class="card"><h2>Por tipo de tarea (30 días)</h2>${byT.length?byT.map(([l,v])=>`<div class="bar"><span>${l}</span><div><i style="width:${v}%;background:var(--ink)"></i></div><b>${v}%</b></div>`).join(''):'<p class="muted">Sin tareas en los últimos 30 días.</p>'}</div></div>`}
  if(t==='logros'){const L=achList().map(x=>({...x,st:achState(x,c)}));const got=L.filter(x=>x.st.ok).length;
    return tabs+`<p class="muted" style="margin-top:0">${got} de ${L.length} logros conseguidos.</p><div class="grid g3">${L.map(x=>`<div class="card ${x.st.ok?'kpi y':''}" style="display:flex;gap:12px;align-items:center"><span class="badge ${x.st.ok?'on':''}">${I(ACAT[x.cat]?.[1]||'trophy')}</span><div class="grow"><b style="font-size:15px">${esc(x.name)}</b><span style="display:block;font-size:13px" class="${x.st.ok?'':'muted'}">${esc(achCond(x))}</span>${x.st.ok?'<span style="font-size:13px;font-weight:700">Conseguido</span>':`<span class="meter" style="margin-top:6px"><i style="width:${Math.round(x.st.p*100)}%"></i></span>`}</div></div>`).join('')}</div><p class="note">Los logros se calculan con la actividad del cliente. Créalos o edítalos en Librería, Logros.</p>`}
  // panel
  const days={semana:7,mes:30,'3m':90,anio:365}[ui.per];const from=addD(today(),-days+1);
  const ws=tasksOf(id).filter(x=>x.type==='workout'&&x.done&&x.date>=from&&x.date<=today());
  const rp=ws.map(x=>num(x.rpe)).filter(x=>x);const rpe=rp.length?(rp.reduce((a,b)=>a+b,0)/rp.length):0;
  const vs=ws.flatMap(volumeOf);const pr=vs.reduce((a,v)=>v.kg>a.kg?v:a,{kg:0});
  const byM={};vs.forEach(v=>byM[v.muscle]=(byM[v.muscle]||0)+v.vol);const mm=Object.entries(byM).sort((a,b)=>b[1]-a[1]);const mx=Math.max(1,...mm.map(x=>x[1]));
  const byE={};vs.forEach(v=>byE[v.ex]=(byE[v.ex]||0)+v.vol);const ee=Object.entries(byE).sort((a,b)=>b[1]-a[1]).slice(0,6);const mxe=Math.max(1,...ee.map(x=>x[1]));
  return tabs+`<div class="row" style="margin-bottom:14px"><div class="seg">${[['semana','Semana'],['mes','Mes'],['3m','3 meses'],['anio','Año']].map(([k,l])=>`<button class="${ui.per===k?'on':''}" data-act="per" data-k="${k}">${l}</button>`).join('')}</div><span class="muted">${ws.length} entrenos completados en el periodo</span></div>
  <div class="grid g2">
   <div class="card"><div class="who">${I('fire','style="width:26px;height:26px"')}<div><b>RPE medio</b><small>Intensidad media del entrenamiento en el periodo</small></div></div><div class="big" style="margin-top:14px">${rpe.toFixed(1).replace('.',',')}<small>/ 10</small></div><div class="squares">${[...Array(10)].map((_,i)=>`<i class="${i<Math.round(rpe)?'on':''}"></i>`).join('')}</div><span class="muted">Esfuerzo percibido medio</span></div>
   <div class="card"><div class="who">${I('trophy','style="width:26px;height:26px"')}<div><b>Récord personal</b><small>La mayor carga registrada en el periodo</small></div></div><div class="big" style="margin-top:14px">${String(pr.kg||0).replace('.',',')}<small>kg</small></div><p class="muted">${pr.ex?esc(exName(pr.ex)):'Sin cargas registradas'}</p></div>
   <div class="card"><div class="who">${I('dumb','style="width:26px;height:26px"')}<div><b>Volumen por ejercicio</b><small>Series × repeticiones × kg en el periodo</small></div></div><div style="margin-top:14px">${ee.length?ee.map(([e,v])=>`<div class="bar" style="grid-template-columns:minmax(0,11em) minmax(0,1fr) 80px"><span>${esc(exName(e))}</span><div><i style="width:${v/mxe*100}%"></i></div><b>${Math.round(v).toLocaleString('es-ES')} kg</b></div>`).join(''):'<p class="muted">Sin datos de volumen.</p>'}</div></div>
   <div class="card"><div class="who">${I('chart','style="width:26px;height:26px"')}<div><b>Volumen por grupo muscular</b><small>Total levantado por grupo en el periodo</small></div></div><div style="margin-top:14px">${mm.length?mm.map(([k,v])=>`<div class="bar" style="grid-template-columns:minmax(0,7em) minmax(0,1fr) 80px"><span>${esc(k)}</span><div><i style="width:${v/mx*100}%;background:var(--ink)"></i></div><b>${Math.round(v).toLocaleString('es-ES')} kg</b></div>`).join(''):'<p class="muted">Sin datos de volumen.</p>'}</div></div>
  </div>`;
}
function cSeg(c){
  const ck=(c.checkins||[]).slice().sort((a,b)=>a.date<b.date?1:-1);
  return `<div class="row" style="margin-bottom:12px"><p class="muted grow" style="margin:0">Revisiones con tu cliente: sensaciones, adherencia y ajustes.</p><button class="p" data-act="newCheck" data-id="${esc(c.id)}">${I('plus')}Nuevo check-in</button></div>${ck.length?`<ul class="list">${ck.map(k=>`<li style="align-items:flex-start"><div style="width:80px;flex:none"><b>${fd(k.date)}</b><div class="muted">${pd(k.date).getFullYear()}</div></div><div class="grow"><div class="row" style="margin-bottom:4px"><span class="pill y">Energía ${esc(k.energy)}/5</span><span class="pill">Adherencia ${esc(k.adh)}%</span></div><div style="white-space:pre-wrap">${esc(k.text)}</div></div><button class="s g" data-act="delCheck" data-id="${esc(c.id)}" data-k="${esc(k.id)}">Borrar</button></li>`).join('')}</ul>`:'<p class="muted">Sin check-ins todavía.</p>'}`;
}
let ro=null;
function chart(ms){
  const svg=$('#wchart');if(!svg)return;
  const draw=()=>{
    const W=svg.clientWidth||600,H=220,L=44,R=14,T=14,B=28;const ws=ms.map(m=>+m.weight),mn=Math.min(...ws)-1,mx=Math.max(...ws)+1;
    const t0=pd(ms[0].date).getTime(),t1=pd(ms[ms.length-1].date).getTime();
    const x=d=>L+(pd(d).getTime()-t0)/Math.max(1,t1-t0)*(W-L-R),y=w=>T+(mx-w)/(mx-mn)*(H-T-B);
    const pts=ms.map(m=>[x(m.date),y(+m.weight)]);const step=Math.max(1,Math.ceil(ms.length/Math.max(2,Math.floor((W-L)/70))));
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
    svg.innerHTML=[mn,(mn+mx)/2,mx].map(v=>Math.round(v*10)/10).map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end" font-size="12" fill="var(--mut)">${v}</text>`).join('')+
    `<path d="M${pts[0][0]},${H-B}L${pts.map(p=>p.join(',')).join('L')}L${pts[pts.length-1][0]},${H-B}Z" fill="var(--y)" opacity=".35"/><path d="M${pts.map(p=>p.join(',')).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>`+
    pts.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="var(--y)" stroke="var(--ink)" stroke-width="2"><title>${fd(ms[i].date)}: ${esc(ms[i].weight)} kg</title></circle>`+(i%step===0||i===pts.length-1?`<text x="${p[0]}" y="${H-8}" text-anchor="${i===0?'start':i===pts.length-1?'end':'middle'}" font-size="12" fill="var(--mut)">${fd(ms[i].date)}</text>`:'')).join('');
  };
  ro&&ro.disconnect();ro=new ResizeObserver(draw);ro.observe(svg);
}

/* ---- equipo ---- */
V['equipo-lista']=()=>{
  const rows=[{id:'',name:'Yo',role:'Titular',me:true},...arr('team')];
  const cs=r=>arr('clients').filter(c=>(c.coachId||'')===r.id&&c.status!=='archivado');
  return `<div class="head"><h1>Equipo <sup>${rows.length}</sup></h1></div>`+table('tm',[
    {l:'Nombre',v:r=>whoH(r,r.email),s:r=>r.name},{l:'Rol',v:r=>esc(r.role||'Entrenador')},
    {l:'Clientes activos',v:r=>cs(r).length,s:r=>cs(r).length},
    {l:'Cumplimiento',v:r=>{const v=cs(r).map(c=>compliance(c.id)).filter(x=>x!=null);return meterH(v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length):null)}},
    {l:'',v:r=>r.me?'':`<button class="s" data-act="editTeam" data-id="${esc(r.id)}">Editar</button>`}
  ],rows,{find:r=>r.name,ph:'Buscar colaborador por nombre',actions:`<button class="p" data-act="newTeam">${I('plus')}Añadir colaborador</button>`})+'<p class="note">Asigna un profesional a cada cliente desde Editar en su ficha.</p>';
};

/* ---- biblioteca ---- */
V['biblioteca-ejercicios']=()=>{
  const m=ui.mus||'';const ex=allEx().filter(e=>!m||e.muscle===m);const q=(ui.t.ex?.q||'').toLowerCase();
  const f=ex.filter(e=>!q||(e.name+' '+e.equip).toLowerCase().includes(q));
  ui.t.ex=ui.t.ex||{q:''};
  return `<div class="head"><h1>Ejercicios <sup>${allEx().length}</sup></h1><button class="p" data-act="newEx">${I('plus')}Crear un ejercicio</button></div>
  <div class="tbar"><div class="search">${I('search')}<input id="s-ex" data-tq="ex" data-live placeholder="Busca por nombre o material…" value="${esc(ui.t.ex.q)}" aria-label="Buscar ejercicio"></div></div>
  <div class="tabs">${['',...MUS].map(x=>`<button class="${m===x?'on':''}" data-mus="${x}">${x||'Todos'}</button>`).join('')}</div>
  <div class="lib">${f.map(e=>`<div class="card">${fig(e.muscle)}<h3>${esc(e.name)}</h3><div class="row"><span class="pill">${esc(e.muscle)}</span><span class="pill">${esc(e.equip)}</span>${e.base?'':'<span class="pill y">Propio</span>'}</div><p class="muted" style="margin:0">${esc(e.cues)}</p>${e.video&&/^https:\/\//.test(e.video)?`<a href="${esc(e.video)}" target="_blank" rel="noopener" class="muted">Ver vídeo</a>`:''}${e.base?'':`<div class="row"><button class="s" data-act="editEx" data-id="${esc(e.id)}">Editar</button><button class="s g" data-act="delExo" data-id="${esc(e.id)}">Eliminar</button></div>`}</div>`).join('')}</div>${f.length?'':'<p class="muted">Sin resultados.</p>'}`;
};
V['biblioteca-workouts']=a=>{
  if(a[0]==='editar')return workoutEditor(a[1]);
  return `<div class="head"><h1>Workouts <sup>${arr('workouts').length}</sup></h1></div>`+table('wk',[
    {l:'Nombre',v:w=>`<b>${esc(w.name)}</b>`,s:w=>w.name.toLowerCase()},{l:'Descripción',v:w=>esc(w.desc||'')},
    {l:'Tipo',v:w=>`<span class="pill">${w.wtype==='simple'?'Sencillo':'Normal'}</span>`},{l:'Ejercicios',v:w=>exCount(w.items),s:w=>exCount(w.items)},{l:'Grupos',v:w=>esc([...new Set((w.items||[]).filter(isEx).map(i=>exById(i.ex)?.muscle).filter(Boolean))].join(', '))},
    {l:'Creación',v:w=>fd(w.created),s:w=>w.created||''}
  ],arr('workouts'),{find:w=>w.name+' '+(w.desc||''),ph:'Buscar por nombre o descripción…',href:w=>'biblioteca-workouts-editar-'+w.id,actions:`<button class="p" data-act="newWorkout">${I('plus')}Añadir workout</button>`,empty:'Crea tu primer workout para asignarlo en la planificación.'});
};
function exOpts(sel){return MUS.map(m=>`<optgroup label="${m}">${allEx().filter(e=>e.muscle===m).map(e=>`<option value="${esc(e.id)}" ${e.id===sel?'selected':''}>${esc(e.name)}</option>`).join('')}</optgroup>`).join('')}
const RESTS=['15 s','30 s','45 s','60 s','90 s','2 min','3 min'];
function itemsEditor(items,path){
  let n=0;
  return (items||[]).map((it,ii)=>{const k=path+'.'+ii;const mv=`<button type="button" class="g ic s" aria-label="Subir" data-act="mvItem" data-k="${k}" data-d="-1">${I('left','style="transform:rotate(90deg)"')}</button>`;
   if(it.kind==='block')return `<div class="blk"><input data-live data-ef="${k}.title" value="${esc(it.title||'')}" placeholder="Nombre del bloque (calentamiento, bloque 1…)" aria-label="Nombre del bloque">${mv}<button type="button" class="g ic s" aria-label="Quitar bloque" data-act="delItem" data-k="${k}">${I('trash')}</button></div>`;
   if(it.kind==='rest')return `<div class="rst">${I('clock')}<span>Descansa durante</span><select data-ef="${k}.secs" aria-label="Tiempo de descanso">${RESTS.map(r=>`<option ${r===it.secs?'selected':''}>${r}</option>`).join('')}</select>${mv}<button type="button" class="g ic s" aria-label="Quitar descanso" data-act="delItem" data-k="${k}">${I('trash')}</button></div>`;
   n++;return `<div class="exrow"><span class="num">${n}</span><button type="button" class="ssb ${it.ss?'on':''}" data-act="ssToggle" data-k="${k}" title="Superserie con el anterior" aria-label="Superserie con el anterior" aria-pressed="${!!it.ss}">SS</button><label class="exn">Ejercicio<select data-ef="${k}.ex">${exOpts(it.ex)}</select></label><label>Series<input data-live data-ef="${k}.sets" value="${esc(it.sets)}"></label><label>Reps<input data-live data-ef="${k}.reps" value="${esc(it.reps)}"></label><label>Descanso<input data-live data-ef="${k}.rest" value="${esc(it.rest)}"></label><label>Carga<input data-live data-ef="${k}.load" value="${esc(it.load||'')}"></label><button type="button" class="g ic" aria-label="Quitar ejercicio" data-act="delItem" data-k="${k}">${I('trash')}</button></div>`}).join('')+
  `<div class="row" style="margin-top:6px"><button class="s" data-act="addItem" data-k="${path}">${I('plus')}Ejercicio</button><button class="s" data-act="addBlock" data-k="${path}">${I('layers')}Bloque</button><button class="s" data-act="addRest" data-k="${path}">${I('clock')}Descanso</button></div>`;
}
function wkPreview(w){
  let n=0;const ex=(w.items||[]);
  return `<div class="pvw"><h3 style="margin:0 0 4px">${esc(w.name)}</h3>${w.desc?`<p class="muted" style="margin:0 0 10px">${esc(w.desc)}</p>`:''}
  ${w.wtype==='simple'?`<div class="card f" style="white-space:pre-wrap">${esc(w.text||'Sin instrucciones.')}</div>`:ex.map(it=>it.kind==='block'?`<div class="pblk">${esc(it.title||'Bloque')}</div>`:it.kind==='rest'?`<div class="prst"><span>Descansa durante ${esc(it.secs)}</span>${I('clock')}</div>`:`<details class="pex"><summary><span class="num">${++n}</span><b>${esc(exName(it.ex))}</b>${it.ss?'<span class="pill y">Superserie</span>':''}<span class="sp"></span><span class="muted">${esc(it.sets)} series × ${esc(it.reps)}</span></summary><div class="muted" style="padding:6px 0 4px 40px">Descanso ${esc(it.rest||'—')}${it.load?' · Carga '+esc(it.load)+' kg':''}${exById(it.ex)?.cues?'<br>'+esc(exById(it.ex).cues):''}</div></details>`).join('')||'<p class="muted">Sin ejercicios.</p>'}</div>`;
}
function workoutEditor(id){
  const src=S.workouts[id];if(!src)return '<h1>Workout no encontrado</h1>';
  if(!ui.draft||ui.draft.id!==id)ui.draft=JSON.parse(JSON.stringify(src));const w=ui.draft;w.wtype=w.wtype||'standard';
  return `<div class="head"><div class="row"><button class="ic" data-go="biblioteca-workouts" aria-label="Volver">${I('left')}</button><h1>Editar workout</h1></div><div class="row"><button class="g" data-act="delWorkout" data-id="${esc(id)}">Eliminar</button><button data-act="dupWorkout" data-id="${esc(id)}">${I('copy')}Duplicar</button><button data-act="previewWk">${I('eye')}Así lo verá tu cliente</button><button data-act="cancelDraft" data-k="biblioteca-workouts">Descartar</button><button class="p" data-act="saveWorkout">Guardar workout</button></div></div>
  <div class="card f" style="margin-bottom:16px"><div class="seg" role="radiogroup" aria-label="Tipo de workout">${[['standard','Normal','Ejercicios por bloques con series, descansos y superseries'],['simple','Sencillo','Solo un texto con las instrucciones']].map(([k,l,d])=>`<button class="${w.wtype===k?'on':''}" data-act="wtype" data-k="${k}" title="${d}" role="radio" aria-checked="${w.wtype===k}">${l}</button>`).join('')}</div>
  <div class="f2"><label>Nombre<input data-live data-wf="name" value="${esc(w.name)}"></label><label>Descripción <small>(opcional)</small><input data-live data-wf="desc" value="${esc(w.desc||'')}"></label></div></div>
  ${w.wtype==='simple'?`<div class="card f"><label>Instrucciones del entreno<textarea data-live data-wf="text" style="min-height:220px" placeholder="Ej.: 20 minutos de rodaje suave, 6 rectas de 80 m, 10 minutos de estiramientos">${esc(w.text||'')}</textarea></label></div>`:
  `<div class="exday">${itemsEditor(w.items,'w')}</div><p class="note">Organiza el entreno en bloques (calentamiento, bloque 1, vuelta a la calma), añade descansos entre ejercicios y marca SS para unir un ejercicio en superserie con el anterior.</p>`}`;
}
V['biblioteca-habitos']=()=>`<div class="head"><h1>Cardio y hábitos <sup>${allHab().length}</sup></h1><button class="p" data-act="newHab">${I('plus')}Crear hábito</button></div>`+table('hb',[
  {l:'Nombre',v:h=>`<b>${esc(h.name)}</b>`,s:h=>h.name},{l:'Categoría',v:h=>`<span class="pill">${esc(h.cat||'—')}</span>`,s:h=>h.cat||''},
  {l:'Creador',v:h=>h.base?'Fitmanpower':'Yo'},{l:'Asignados',v:h=>arr('tasks').filter(t=>t.habId===h.id).length,s:h=>arr('tasks').filter(t=>t.habId===h.id).length},
  {l:'',v:h=>h.base?'':`<button class="s g" data-act="delExo" data-id="${esc(h.id)}">Eliminar</button>`}
],allHab(),{find:h=>h.name+' '+(h.cat||''),ph:'Busca cardio o hábitos por nombre',per:15});
function progWeeks(p){if(p.plan)return p.plan;const off=[0,2,4,1,3,5,6];const wk=[...Array(Math.max(1,+p.weeks||1))].map(()=>({days:[[],[],[],[],[],[],[]]}));
  wk.forEach(w=>(p.days||[]).forEach((d,i)=>w.days[off[i%7]].push({id:uid(),type:'workout',title:d.name,items:JSON.parse(JSON.stringify(d.items||[]))})));return wk}
const ptLabel=t=>t.type==='nutri'?(S.plans[t.planId]?.name||'Plan nutricional'):t.title||TT[t.type]?.[0];
const progTasks=p=>progWeeks(p).reduce((a,w)=>a+w.days.reduce((b,d)=>b+d.length,0),0);
const progClients=p=>new Set(arr('tasks').filter(t=>t.programId===p.id).map(t=>t.clientId)).size;
V['biblioteca-programas']=a=>{
  if(a[0]==='editar')return programEditor(a[1]);
  return `<div class="head"><h1>Programas <sup>${arr('programs').length}</sup></h1></div>`+table('pg',[
    {l:'Nombre',v:p=>`<b>${esc(p.name)}</b>`,s:p=>p.name.toLowerCase()},{l:'Descripción',v:p=>esc(p.desc||p.level||'')},
    {l:'Semanas',v:p=>progWeeks(p).length,s:p=>progWeeks(p).length},{l:'Tareas',v:p=>progTasks(p)},
    {l:'Clientes',v:p=>progClients(p)},{l:'Enlazado',v:p=>p.nextProgram&&S.programs[p.nextProgram]?`<span class="pill y">${esc(S.programs[p.nextProgram].name)}</span>`:'—'},
    {l:'',v:p=>`<div class="row"><button class="s" data-act="viewProg" data-id="${esc(p.id)}">${I('eye')}Ver</button><button class="s" data-act="dupProg" data-id="${esc(p.id)}">Duplicar</button></div>`}
  ],arr('programs'),{find:p=>p.name+' '+(p.desc||''),ph:'Buscar por nombre o descripción…',href:p=>'biblioteca-programas-editar-'+p.id,actions:`<button class="p" data-act="newProgram">${I('plus')}Añadir programa</button>`,empty:'Crea un programa de varias semanas y asígnalo a tus clientes.'});
};
function programEditor(id){
  const src=S.programs[id];if(!src)return '<h1>Programa no encontrado</h1>';
  if(!ui.draft||ui.draft.id!==id){ui.draft=JSON.parse(JSON.stringify(src));ui.draft.plan=progWeeks(ui.draft);delete ui.draft.days}const p=ui.draft;
  const nx=p.nextProgram&&S.programs[p.nextProgram];
  return `<div class="head"><div class="row"><button class="ic" data-go="biblioteca-programas" aria-label="Volver">${I('left')}</button><h1>Editar programa</h1></div><div class="row"><button class="g" data-act="delProg" data-id="${esc(id)}">Eliminar</button><button data-act="viewDraft">${I('eye')}Ver el programa completo</button><button data-act="cancelDraft" data-k="biblioteca-programas">Descartar</button><button class="p" data-act="saveProg">Guardar programa</button></div></div>
  <div class="grid g2" style="margin-bottom:16px;grid-template-columns:minmax(0,2fr) minmax(0,1fr)">
   <div class="card f"><h2 style="margin:0">Datos del programa</h2><label>Nombre <small>(tus clientes no verán este campo)</small><input data-live data-wf="name" value="${esc(p.name)}"></label><label>Descripción <small>(tus clientes no verán este campo)</small><input data-live data-wf="desc" value="${esc(p.desc||'')}"></label></div>
   <div class="card f"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Automatizaciones</h2><button class="s" data-act="progCfg">${I('gear')}Configurar</button></div>
    <div class="row" style="justify-content:space-between"><div><b>Programa enlazado</b><div class="muted" style="font-size:13px">${nx?'Al terminar empieza '+esc(nx.name):'¿Quieres que al acabar este programa comience otro automáticamente?'}</div></div><span class="pill ${nx?'y':''}">${nx?'Activado':'Desactivado'}</span></div>
    <div class="row" style="justify-content:space-between"><div><b>Archivar cliente</b><div class="muted" style="font-size:13px">¿Quieres archivar a tus clientes cuando terminen este programa?</div></div><span class="pill ${p.archiveEnd?'y':''}">${p.archiveEnd?'Activado':'Desactivado'}</span></div></div>
  </div>
  <div class="row" style="margin-bottom:8px"><h2 style="margin:0">Contenido del programa</h2><span class="muted">El día 1 es el día en que empieza el programa al asignarlo.</span></div>
  ${p.plan.map((w,wi)=>`<div class="exday"><div class="row" style="margin-bottom:10px"><h3 style="margin:0">Semana ${wi+1}</h3><span class="sp"></span><button class="s g" data-act="dupWeek" data-k="${wi}">${I('copy')}Duplicar semana</button>${p.plan.length>1?`<button class="s g" data-act="delWeek" data-k="${wi}">${I('trash')}Borrar</button>`:''}</div>
   <div class="wkt">${w.days.map((d,di)=>`<div class="dcol"><h4>Día ${wi*7+di+1}</h4>${d.map((t,ti)=>`<span class="chip ${t.type}" role="button" tabindex="0" data-act="editPT" data-k="${wi}.${di}.${ti}" title="${esc(ptLabel(t))}">${I(TT[t.type]?.[1])}${esc(ptLabel(t))}</span>`).join('')}<button class="s g ic" style="align-self:center;margin-top:auto" data-act="addPT" data-k="${wi}.${di}" aria-label="Añadir tarea el día ${wi*7+di+1}">${I('plus')}</button></div>`).join('')}</div></div>`).join('')}
  <button data-act="addWeek">${I('plus')}Añadir semana</button>`;
}
function progTaskForm(path,t){
  const [wi,di,ti]=path.split('.').map(Number);const isNew=t==null;const p=ui.draft;
  t=t||{id:uid(),type:'workout'};const wks=arr('workouts');
  form(isNew?`Nueva tarea · Semana ${wi+1}, día ${wi*7+di+1}`:'Editar tarea del programa',`${sel('type','Tipo de tarea',t.type,Object.entries(TT).map(([k,[l]])=>[k,l]))}
  <div data-ty="workout">${wks.length?sel('wid','Workout de tu librería',t.wid||'',[['','Elige un workout…'],...wks.map(w=>[w.id,w.name])]):'<p class="note">Crea primero un workout en Librería.</p>'}</div>
  <div data-ty="habito">${sel('habId','Hábito o cardio',t.habId||'',allHab().map(h=>[h.id,h.name]))}</div>
  <div data-ty="nutri">${arr('plans').length?sel('planId','Plan nutricional',t.planId||'',arr('plans').map(x=>[x.id,x.name])):'<p class="note">Crea primero un plan nutricional.</p>'}</div>
  <div data-ty="mensaje">${ta('msg','Mensaje para el cliente',t.msg)}</div>
  <div data-ty="cardio"><div class="f2">${fld('cdist','Distancia objetivo (km)',t.dist??'','number','step="0.1" min="0"')}${fld('cmin','Duración objetivo (min)',t.mins??'','number','min="0"')}</div>${ta('ctext','Indicaciones',t.type==='cardio'?t.text:'','placeholder="Ej: rodaje suave en zona 2"')}</div>
  <div data-ty="recordatorio">${fld('rtime','Hora',t.time||'09:00','time')}${ta('rtext','Descripción',t.type==='recordatorio'?t.text:'')}</div>
  ${fld('title','Título <small>opcional</small>',t.title||'')}`,
  f=>{const w=S.workouts[f.wid];const h=allHab().find(x=>x.id===f.habId);
    const o={id:t.id,type:f.type,title:f.title.trim()||(f.type==='workout'?w?.name:f.type==='habito'?h?.name:f.type==='nutri'?S.plans[f.planId]?.name:TT[f.type][0])||TT[f.type][0]};
    if(f.type==='workout'){o.wid=f.wid;const src=w||t;o.items=JSON.parse(JSON.stringify(src.items||[]));o.wtype=src.wtype||'standard';o.text=src.text||''}
    if(f.type==='habito')o.habId=f.habId;if(f.type==='mensaje')o.msg=f.msg;if(f.type==='nutri')o.planId=f.planId;ctFields(o,f);
    const d=p.plan[wi].days[di];if(isNew)d.push(o);else d[ti]=o;render()},
  {del:isNew?null:()=>{p.plan[wi].days[di].splice(ti,1);render()},init:()=>{const s=$('#f-type');const up=()=>dlgf.querySelectorAll('[data-ty]').forEach(x=>x.hidden=x.dataset.ty!==s.value);s.addEventListener('change',up);up()}});
}
function progViewer(p){
  const W=progWeeks(p);let wsel=0;
  const body=()=>`<label style="max-width:220px">Semana<select id="pvw-w">${W.map((_,i)=>`<option value="${i}" ${i===wsel?'selected':''}>Semana ${i+1}</option>`).join('')}</select></label>
   <ol class="tl" style="margin-top:14px">${W[wsel].days.map((d,di)=>`<li><span class="dn">${wsel*7+di+1}</span><div>${d.length?d.map(t=>`<div class="row" style="margin-bottom:4px"><span class="chip ${t.type}" style="max-width:100%">${I(TT[t.type]?.[1])}${esc(ptLabel(t))}</span><span class="muted" style="font-size:13px">${TT[t.type]?.[0]}${t.type==='workout'?(t.wtype==='simple'?' · Sencillo':' · '+exCount(t.items)+' ejercicios'):''}</span></div>`).join(''):'<span class="muted">No hay tareas para este día</span>'}</div></li>`).join('')}</ol>`;
  form('Ver el programa completo · '+esc(p.name),`<div id="pvb">${body()}</div>`,()=>{},{ok:'Cerrar',init:()=>{$('#pvb').addEventListener('change',e=>{if(e.target.id==='pvw-w'){wsel=+e.target.value;$('#pvb').innerHTML=body()}})}});
}
function progCfg(){
  const p=ui.draft;
  form('Automatizaciones',`<p class="muted" style="margin:0">Configura las acciones automáticas cuando finalice este programa.</p>
  <div class="card f"><b>Programa enlazado</b><span class="muted">Comienza otro programa de tu elección en el calendario de tus clientes cuando finaliza el programa en curso.</span>${sel('nextProgram','Programa enlazado',p.nextProgram||'',[['','Ninguno'],...arr('programs').filter(x=>x.id!==p.id).map(x=>[x.id,x.name])])}</div>
  <div class="card f"><b>Archivar cliente</b><span class="muted">Archiva al cliente una vez finalice el programa. Si hay un programa enlazado, se archiva al terminar el último.</span><label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="checkbox" name="archiveEnd" value="1" ${p.archiveEnd?'checked':''} style="width:20px;min-height:20px">Archivar cliente al finalizar el programa</label></div>`,
  f=>{p.nextProgram=f.nextProgram;p.archiveEnd=!!f.archiveEnd;render()},{ok:'Guardar configuración'});
}
const ACT=[[1.2,'Sedentario'],[1.375,'Ligero (1-3 días/sem)'],[1.55,'Moderado (3-5 días/sem)'],[1.725,'Alto (6-7 días/sem)'],[1.9,'Muy alto']];
const GOAL=[[-0.2,'Perder grasa (-20 %)'],[-0.1,'Definir suave (-10 %)'],[0,'Mantener'],[0.1,'Ganar músculo (+10 %)']];
let calc={sex:'h',age:32,height:175,weight:78,act:1.55,goal:-0.2,prot:2};
function macros(k){const bmr=k.sex==='m'?10*k.weight+6.25*k.height-5*k.age-161:10*k.weight+6.25*k.height-5*k.age+5;const tdee=Math.round(bmr*k.act);const kcal=Math.round(tdee*(1+k.goal)/10)*10;const p=Math.round(k.prot*k.weight),f=Math.round(kcal*0.27/9),c=Math.max(0,Math.round((kcal-p*4-f*9)/4));return{kcal,p,f,c,tdee,bmr:Math.round(bmr)}}
function macroBars(r){const t=Math.max(1,r.p*4+r.c*4+r.f*9);return [['Proteína',r.p,4],['Carbohidratos',r.c,4],['Grasas',r.f,9]].map(([l,g,k])=>`<div class="bar" style="grid-template-columns:minmax(0,8em) minmax(0,1fr) 60px"><span>${l}</span><div><i style="width:${g*k/t*100}%"></i></div><b>${g} g</b></div>`).join('')}
/* ---- nutrición: alimentos, planes diarios o semanales ---- */
const FOOD_BASE=[['Pechuga de pollo',110,23,0,1.5,0],['Pechuga de pavo en lonchas',104,19,1.5,2,0],['Ternera magra',131,21,0,5,0],['Salmón',208,20,0,13,0],['Atún al natural (lata)',110,25,0,1,0],['Merluza',86,17,0,2,0],['Huevo',143,12.6,0.7,9.5,0,'ud',60],['Claras de huevo',52,11,0.7,0.2,0],['Leche semidesnatada',46,3.2,4.7,1.6,0,'ml'],['Leche entera',65,3.1,4.7,3.6,0,'ml'],['Bebida de soja',39,3.3,2.5,1.8,0.6,'ml'],['Yogur griego natural',115,6,4,9,0],['Queso fresco batido 0 %',46,8,3.5,0.2,0],['Queso curado',390,25,1,32,0],['Arroz blanco (crudo)',354,7,78,0.6,1.3],['Arroz integral (crudo)',350,7.5,72,2.7,3.5],['Pasta (cruda)',357,12,72,1.5,3],['Copos de avena',372,13.5,58.7,7,10],['Pan integral',247,13,41,3.4,7],['Pan de centeno',228,6,46,1.2,6],['Tortitas de arroz',387,8,81,2.8,4.2,'ud',8],['Patata',77,2,17,0.1,2.2],['Boniato',86,1.6,20,0.1,3],['Garbanzos cocidos',139,7.2,18,2.6,7.6],['Lentejas cocidas',116,9,20,0.4,7.9],['Plátano',89,1.1,22.8,0.3,2.6,'ud',120],['Manzana',52,0.3,14,0.2,2.4,'ud',180],['Naranja',47,0.9,12,0.1,2.4,'ud',150],['Frutos rojos',50,0.7,12,0.3,4],['Brócoli',34,2.8,7,0.4,2.6],['Espinacas',23,2.9,3.6,0.4,2.2],['Tomate',18,0.9,3.9,0.2,1.2],['Lechuga',15,1.4,2.9,0.2,1.3],['Calabacín',17,1.2,3.1,0.3,1],['Aguacate',160,2,8.5,14.7,6.7],['Aceite de oliva virgen extra',884,0,0,100,0,'ml'],['Nueces',654,15,14,65,6.7],['Almendras',579,21,22,50,12.5],['Crema de cacahuete',588,25,20,50,6],['Chocolate negro 85 %',600,10,20,46,11],['Hummus',166,8,14,9.6,6],['Miel',304,0.3,82,0,0.2],['Proteína de suero',380,78,6,5,0,'g',0,'suplemento'],['Creatina monohidrato',0,0,0,0,0,'g',0,'suplemento'],['Cafeína',0,0,0,0,0,'g',0,'suplemento']]
  .map(([name,kcal,p,c,f,fib,unit,udg,kind],i)=>({id:'f'+i,name,kcal,p,c,f,fib,unit:unit||'g',udg:udg||0,kind:kind||'generico',base:true}));
const allFoods=()=>[...FOOD_BASE,...arr('foods')];
const foodById=id=>allFoods().find(f=>f.id===id);
const FK=[['especifico','Específico'],['generico','Genérico'],['suplemento','Suplemento'],['mio','Creados por mí']];
const r1=v=>(Math.round(v*10)/10).toLocaleString('es-ES');
function foodMac(it){const f=foodById(it.fid);if(!f)return{kcal:0,p:0,c:0,f:0,fib:0};const g=(num(it.qty)||0)*(f.unit==='ud'?(f.udg||100):1)/100;return{kcal:f.kcal*g,p:f.p*g,c:f.c*g,f:f.f*g,fib:(f.fib||0)*g}}
function recMac(rr){const r=S.recipes[rr.rid];const k=num(rr.rations)||1;return r?{kcal:(+r.kcal||0)*k,p:(+r.p||0)*k,c:(+r.c||0)*k,f:(+r.f||0)*k,fib:(+r.fib||0)*k}:{kcal:0,p:0,c:0,f:0,fib:0}}
const addM=(a,b)=>({kcal:a.kcal+b.kcal,p:a.p+b.p,c:a.c+b.c,f:a.f+b.f,fib:a.fib+b.fib});const Z={kcal:0,p:0,c:0,f:0,fib:0};
const mealMac=m=>[...(m.foods||[]).map(foodMac),...(m.recipes||[]).map(recMac)].reduce(addM,Z);
const planDays=p=>p.days&&p.days.length?p.days:[{name:'Día',meals:(p.meals||[])}];
const hasFoods=p=>planDays(p).some(d=>d.meals.some(m=>(m.foods||[]).length||(m.recipes||[]).length));
function planMac(p){if(!hasFoods(p))return{kcal:+p.kcal||0,p:+p.p||0,c:+p.c||0,f:+p.f||0,fib:0};const ds=planDays(p).map(d=>d.meals.map(mealMac).reduce(addM,Z));const t=ds.reduce(addM,Z);const n=ds.length;return{kcal:t.kcal/n,p:t.p/n,c:t.c/n,f:t.f/n,fib:t.fib/n}}
function macRow(m,target){const kc=Math.max(1,m.p*4+m.c*4+m.f*9);const pc=(g,k)=>Math.round(g*k/kc*100);
  return `<div class="macro" style="margin:12px 0"><div><b>${Math.round(m.kcal)} kcal</b><span class="muted">Total calorías${target?.kcal?' · objetivo '+esc(target.kcal):''}</span></div><div><b><span class="mdot" style="background:#121212"></span>${Math.round(m.p)} g <small class="muted">(${pc(m.p,4)} %)</small></b><span class="muted">Proteínas</span></div><div><b><span class="mdot" style="background:var(--y)"></span>${Math.round(m.c)} g <small class="muted">(${pc(m.c,4)} %)</small></b><span class="muted">Carbohidratos</span></div><div><b><span class="mdot" style="background:#8c8c8c"></span>${Math.round(m.f)} g <small class="muted">(${pc(m.f,9)} %)</small></b><span class="muted">Grasas</span></div><div><b>${r1(m.fib)} g</b><span class="muted">Fibra</span></div></div>`}
function mealTable(m){const fs=m.foods||[],rs=m.recipes||[];if(!fs.length&&!rs.length)return m.text?`<div style="white-space:pre-wrap">${esc(m.text)}</div>`:'<p class="muted">Sin alimentos.</p>';const t=mealMac(m);
  return `<div class="scroll"><table class="ftab"><thead><tr><th>Cantidad</th><th>Alimento</th><th>Calorías (kcal)</th><th>Proteínas (g)</th><th>Carbs (g)</th><th>Grasas (g)</th><th>Fibra (g)</th></tr></thead><tbody>${fs.map(it=>{const f=foodById(it.fid),x=foodMac(it);return `<tr><td>${esc(it.qty)} ${esc(f?.unit==='ud'?'ud':f?.unit||'g')}</td><td>${esc(f?.name||'Alimento eliminado')}</td><td>${Math.round(x.kcal)}</td><td>${Math.round(x.p)}</td><td>${Math.round(x.c)}</td><td>${Math.round(x.f)}</td><td>${r1(x.fib)}</td></tr>`}).join('')}${rs.map(rr=>{const r=S.recipes[rr.rid],x=recMac(rr);return `<tr><td>${esc(rr.rations||1)} rac.</td><td>${I('food','style="width:14px;height:14px;vertical-align:-2px"')} ${esc(r?.name||'Receta eliminada')}</td><td>${Math.round(x.kcal)}</td><td>${Math.round(x.p)}</td><td>${Math.round(x.c)}</td><td>${Math.round(x.f)}</td><td>${r1(x.fib)}</td></tr>`}).join('')}</tbody><tfoot><tr><td colspan="2">Total comida</td><td>${Math.round(t.kcal)} kcal</td><td>${Math.round(t.p)}</td><td>${Math.round(t.c)}</td><td>${Math.round(t.f)}</td><td>${r1(t.fib)}</td></tr></tfoot></table></div>${m.text?`<p class="muted" style="white-space:pre-wrap;margin:6px 0 0">${esc(m.text)}</p>`:''}`}
function planView(p){const ds=planDays(p);return `<div class="card"><div class="row" style="justify-content:space-between"><div><h2 style="margin:0">${esc(p.name)}</h2><span class="pill">${p.ptype==='semanal'?'Semanal':'Diario'}</span></div><div class="row"><button class="s" data-act="copyPlan" data-id="${esc(p.id)}">${I('copy')}Copiar</button><button class="s" data-act="shopList" data-id="${esc(p.id)}">Lista de la compra</button>${S.plans[p.id]?`<button class="s" data-go="biblioteca-nutricion-editar-${esc(p.id)}">${I('edit')}Editar plan</button>`:''}</div></div>
  ${p.desc?`<p class="muted">${esc(p.desc)}</p>`:''}<h3 style="margin:14px 0 0">Calorías y macros${ds.length>1?' <small class="muted">(media diaria)</small>':''}</h3>${macRow(planMac(p),p.target)}
  <h3>Planificación de comidas</h3>${ds.map(d=>`${ds.length>1?`<h3 style="background:var(--soft);border-radius:8px;padding:6px 10px">${esc(d.name)}</h3>`:''}${d.meals.map(m=>`<div style="padding:10px 0;border-top:1px solid var(--line)"><b>${esc(m.name)}</b>${mealTable(m)}</div>`).join('')}`).join('')}</div>`}
const WD=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
V['biblioteca-nutricion']=a=>{
  if(a[0]==='editar')return planEditor(a[1]);
  const r=macros(calc);
  return `<div class="head"><h1>Planes nutricionales <sup>${arr('plans').length}</sup></h1></div>`+table('pl',[
    {l:'Nombre',v:p=>`<b>${esc(p.name)}</b>`,s:p=>p.name},{l:'Descripción',v:p=>esc(p.desc||'')},{l:'Tipo',v:p=>`<span class="pill">${p.ptype==='semanal'?'Semanal':'Diario'}</span>`,s:p=>p.ptype||''},{l:'Kcal día',v:p=>Math.round(planMac(p).kcal)+' kcal',s:p=>planMac(p).kcal},
    {l:'Clientes',v:p=>arr('clients').filter(c=>c.nutritionId===p.id).length},
    {l:'',v:p=>`<div class="row"><button class="s" data-act="viewPlan" data-id="${esc(p.id)}">${I('eye')}Ver</button><button class="s" data-act="dupPlan" data-id="${esc(p.id)}">Duplicar</button></div>`}
  ],arr('plans'),{find:p=>p.name+' '+(p.desc||''),ph:'Buscar por nombre o descripción…',href:p=>'biblioteca-nutricion-editar-'+p.id,actions:`<button data-act="newPlan" data-k="diario">${I('plus')}Plan diario</button><button class="p" data-act="newPlan" data-k="semanal">${I('plus')}Plan semanal</button>`,empty:'Crea un plan diario o semanal con alimentos y recetas.'})+
  `<div class="grid g2" style="margin-top:18px">
   <div class="card f"><h2>Calculadora de macros</h2><div class="f2">
    <label>Sexo<select data-cf="sex"><option value="h" ${calc.sex==='h'?'selected':''}>Hombre</option><option value="m" ${calc.sex==='m'?'selected':''}>Mujer</option></select></label>
    <label>Edad<input type="number" data-live data-cf="age" value="${calc.age}"></label><label>Altura (cm)<input type="number" data-live data-cf="height" value="${calc.height}"></label><label>Peso (kg)<input type="number" data-live data-cf="weight" value="${calc.weight}"></label>
    <label>Actividad<select data-cf="act">${ACT.map(([v,l])=>`<option value="${v}" ${calc.act==v?'selected':''}>${l}</option>`).join('')}</select></label>
    <label>Objetivo<select data-cf="goal">${GOAL.map(([v,l])=>`<option value="${v}" ${calc.goal==v?'selected':''}>${l}</option>`).join('')}</select></label>
    <label>Proteína (g/kg)<input type="number" step="0.1" data-live data-cf="prot" value="${calc.prot}"></label></div></div>
   <div class="card" style="background:var(--blk);color:#fff;border-color:var(--blk)"><h2 style="color:#fff">Resultado</h2><div class="big" style="color:var(--y)" id="ck">${r.kcal}<small style="color:#bbb">kcal/día</small></div><p style="color:#bbb;margin:6px 0 14px" id="ct">Metabolismo basal ${r.bmr} kcal · Gasto diario ${r.tdee} kcal</p><div id="cm" style="--soft:#2a2a2a">${macroBars(r)}</div><button class="y" style="margin-top:14px" data-act="newPlan" data-k="diario">Crear plan con este objetivo</button><p class="note" style="color:#999">Fórmula de Mifflin-St Jeor.</p></div>
  </div>`;
};
function foodOpts(sel){return FK.filter(k=>k[0]!=='mio').map(([k,l])=>{const fs=allFoods().filter(f=>f.kind===k);return fs.length?`<optgroup label="${l}">${fs.map(f=>`<option value="${esc(f.id)}" ${f.id===sel?'selected':''}>${esc(f.name)}${f.unit==='ud'?' (ud)':''}</option>`).join('')}</optgroup>`:''}).join('')}
function planEditor(id){
  const src=S.plans[id];if(!src)return '<h1>Plan no encontrado</h1>';
  if(!ui.draft||ui.draft.id!==id){const d=JSON.parse(JSON.stringify(src));d.days=planDays(d).map(x=>({...x,meals:x.meals.map(m=>({foods:[],recipes:[],...m}))}));if(!src.days&&!d.target&&src.kcal)d.target={kcal:src.kcal,p:src.p,c:src.c,f:src.f};delete d.meals;d.ptype=d.ptype||(d.days.length>1?'semanal':'diario');ui.draft=d;ui.pday=0}
  const p=ui.draft;const di=Math.min(ui.pday||0,p.days.length-1);const day=p.days[di];const recs=arr('recipes');
  return `<div class="head"><div class="row"><button class="ic" data-go="biblioteca-nutricion" aria-label="Volver">${I('left')}</button><h1>Editar plan nutricional</h1></div><div class="row"><button class="g" data-act="delPlan" data-id="${esc(id)}">Eliminar</button><button data-act="viewDraftPlan">${I('eye')}Vista previa</button><button data-act="cancelDraft" data-k="biblioteca-nutricion">Descartar</button><button class="p" data-act="savePlan">Guardar plan</button></div></div>
  <div class="card f" style="margin-bottom:14px"><div class="seg">${[['diario','Plan diario'],['semanal','Plan semanal']].map(([k,l])=>`<button class="${p.ptype===k?'on':''}" data-act="ptype" data-k="${k}">${l}</button>`).join('')}</div>
   <div class="f2"><label>Nombre<input data-live data-wf="name" value="${esc(p.name)}"></label><label>Descripción<input data-live data-wf="desc" value="${esc(p.desc||'')}"></label></div>
   <div class="f2" style="grid-template-columns:repeat(4,minmax(0,1fr))">${[['kcal','Objetivo kcal'],['p','Proteínas (g)'],['c','Carbohidratos (g)'],['f','Grasas (g)']].map(([k,l])=>`<label>${l}<input type="number" data-live data-tg="${k}" value="${esc(p.target?.[k]??'')}"></label>`).join('')}</div></div>
  ${p.ptype==='semanal'?`<div class="tabs">${p.days.map((d,i)=>`<button class="${i===di?'on':''}" data-act="pday" data-k="${i}">${esc(d.name)}</button>`).join('')}</div>`:''}
  ${macRow(day.meals.map(mealMac).reduce(addM,Z),p.target)}
  ${day.meals.map((m,mi)=>{const pth=di+'.'+mi;const t=mealMac(m);return `<div class="exday"><div class="row" style="margin-bottom:8px"><input data-live data-mn="${pth}" value="${esc(m.name)}" style="max-width:300px;font-weight:700" aria-label="Nombre de la comida"><span class="sp"></span><span class="pill">${Math.round(t.kcal)} kcal · P ${Math.round(t.p)} · C ${Math.round(t.c)} · G ${Math.round(t.f)}</span><button class="s g" data-act="delMeal" data-k="${pth}">${I('trash')}Quitar comida</button></div>
    ${(m.foods||[]).map((it,fi)=>{const f=foodById(it.fid);const x=foodMac(it);return `<div class="row" style="margin-bottom:6px;flex-wrap:nowrap"><input type="number" min="0" step="any" data-live data-nf="${pth}.${fi}.qty" value="${esc(it.qty)}" style="max-width:90px" aria-label="Cantidad"><span class="muted" style="width:26px">${esc(f?.unit==='ud'?'ud':f?.unit||'g')}</span><select data-nf="${pth}.${fi}.fid" aria-label="Alimento">${foodOpts(it.fid)}</select><span class="muted" style="white-space:nowrap;width:150px;text-align:end">${Math.round(x.kcal)} kcal · P ${Math.round(x.p)}</span><button class="g ic s" data-act="delFood" data-k="${pth}.${fi}" aria-label="Quitar alimento">${I('trash')}</button></div>`}).join('')}
    ${(m.recipes||[]).map((rr,ri)=>`<div class="row" style="margin-bottom:6px;flex-wrap:nowrap"><input type="number" min="0.5" step="0.5" data-live data-nr="${pth}.${ri}" value="${esc(rr.rations||1)}" style="max-width:90px" aria-label="Raciones"><span class="muted" style="width:26px">rac.</span><b class="grow">${esc(S.recipes[rr.rid]?.name||'Receta eliminada')}</b><span class="muted">${Math.round(recMac(rr).kcal)} kcal</span><button class="g ic s" data-act="delRec" data-k="${pth}.${ri}" aria-label="Quitar receta">${I('trash')}</button></div>`).join('')}
    <div class="row"><button class="s" data-act="addFood" data-k="${pth}">${I('plus')}Alimento</button>${recs.length?`<select data-addr="${pth}" style="width:auto;min-height:34px" aria-label="Añadir receta"><option value="">Añadir receta…</option>${recs.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select>`:''}</div>
    <label style="margin-top:8px">Observaciones <small>(opcional)</small><input data-live data-mt="${pth}" value="${esc(m.text||'')}"></label></div>`}).join('')}
  <div class="row"><button data-act="addMeal">${I('plus')}Añadir comida</button>${p.ptype==='semanal'&&di>0?`<button data-act="copyPrevDay">${I('copy')}Copiar del día anterior</button>`:''}</div>`;
}
V['biblioteca-recetas']=()=>{
  const rs=arr('recipes');ui.t.rc=ui.t.rc||{q:''};const q=ui.t.rc.q.toLowerCase();const f=rs.filter(r=>!q||(r.name+' '+(r.tags||'')).toLowerCase().includes(q));
  return `<div class="head"><h1>Recetas <sup>${rs.length}</sup></h1><button class="p" data-act="newRecipe">${I('plus')}Añadir receta</button></div>
  <div class="tbar"><div class="search">${I('search')}<input id="s-rc" data-tq="rc" data-live placeholder="Buscar por nombre o etiqueta…" value="${esc(ui.t.rc.q)}" aria-label="Buscar receta"></div></div>
  ${f.length?`<div class="lib">${f.map(r=>`<div class="card"><div class="fig" style="background:var(--y)">${I('food','style="width:44px;height:44px;color:#121212"')}</div><h3>${esc(r.name)}</h3><div class="row"><span class="pill">${esc(r.mins||'?')} min</span><span class="pill">${esc(r.kcal||'?')} kcal</span>${r.tags?`<span class="pill">${esc(r.tags)}</span>`:''}</div><p class="muted" style="margin:0">P ${esc(r.p||0)} g · C ${esc(r.c||0)} g · G ${esc(r.f||0)} g</p><div class="row"><button class="s" data-act="editRecipe" data-id="${esc(r.id)}">Ver y editar</button><button class="s g" data-act="delRecipe" data-id="${esc(r.id)}">Eliminar</button></div></div>`).join('')}</div>`:`<p class="muted">${rs.length?'Sin resultados.':'Añade recetas con sus ingredientes y macros para usarlas en tus planes.'}</p>`}`;
};
/* ---- alimentos y agrupaciones ---- */
V['biblioteca-alimentos']=()=>{
  const k=ui.fk||'generico';const fs=k==='mio'?arr('foods'):allFoods().filter(f=>f.kind===k);
  return `<div class="head"><h1>Alimentos <sup>${allFoods().length}</sup></h1><button class="p" data-act="newFood">${I('plus')}Crear alimento</button></div>
  <div class="tabs" role="radiogroup" aria-label="Tipo de alimento">${FK.map(([v,l])=>`<button class="${k===v?'on':''}" data-act="fk" data-k="${v}" role="radio" aria-checked="${k===v}">${l}</button>`).join('')}</div>`+table('fo',[
    {l:'Nombre',v:f=>`<b>${esc(f.name)}</b>${f.unit==='ud'?` <span class="muted">(1 ud = ${esc(f.udg)} g)</span>`:''}`,s:f=>f.name},{l:'Energía',v:f=>esc(f.kcal)+' kcal',s:f=>+f.kcal},{l:'Proteínas',v:f=>esc(f.p)+' g',s:f=>+f.p},{l:'Carbs',v:f=>esc(f.c)+' g',s:f=>+f.c},{l:'Grasas',v:f=>esc(f.f)+' g',s:f=>+f.f},{l:'Fibra',v:f=>esc(f.fib||0)+' g',s:f=>+f.fib||0},
    {l:'Creador',v:f=>f.base?'Fitmanpower':'Yo'},{l:'',v:f=>f.base?'':`<button class="s" data-act="editFood" data-id="${esc(f.id)}">Editar</button>`}
  ],fs,{find:f=>f.name,ph:'Busca alimentos por nombre',per:15,empty:k==='especifico'?'Añade aquí alimentos de marca con sus valores de la etiqueta.':'Sin alimentos.'})+'<p class="note">Valores por 100 g o 100 ml.</p>';
};
function foodForm(f){
  const isNew=!f;f=f||{id:uid(),kind:'especifico',unit:'g'};
  form(isNew?'Crear alimento':'Editar alimento',`${fld('name','Nombre',f.name,'text','required placeholder="Ej.: Yogur proteico natural"')}<div class="f2">${sel('kind','Tipo',f.kind,FK.filter(x=>x[0]!=='mio'))}${sel('unit','Medida',f.unit,[['g','Gramos'],['ml','Mililitros'],['ud','Unidades']])}${fld('udg','Gramos por unidad',f.udg,'number','min="0"')}${fld('kcal','Energía (kcal/100 g)',f.kcal,'number','step="any" required')}${fld('p','Proteínas (g)',f.p,'number','step="any"')}${fld('c','Carbohidratos (g)',f.c,'number','step="any"')}${fld('f','Grasas (g)',f.f,'number','step="any"')}${fld('fib','Fibra (g)',f.fib,'number','step="any"')}</div>`,
  x=>{put('foods',{...f,...x,kcal:num(x.kcal)||0,p:num(x.p)||0,c:num(x.c)||0,f:num(x.f)||0,fib:num(x.fib)||0,udg:num(x.udg)||0});toast('Alimento guardado')},{del:isNew?null:()=>del('foods',f.id,'Alimento')});
}
V['biblioteca-agrupaciones']=()=>`<div class="head"><h1>Agrupaciones de planes <sup>${arr('plangroups').length}</sup></h1></div>`+table('pgp',[
  {l:'Nombre',v:g=>`<b>${esc(g.name)}</b>`,s:g=>g.name},{l:'Descripción',v:g=>esc(g.desc||'')},{l:'Planes',v:g=>esc((g.planIds||[]).map(i=>S.plans[i]?.name).filter(Boolean).join(', '))},
  {l:'Clientes',v:g=>arr('clients').filter(c=>c.planGroupId===g.id).length},{l:'',v:g=>`<button class="s" data-act="editPG" data-id="${esc(g.id)}">Editar</button>`}
],arr('plangroups'),{find:g=>g.name,ph:'Buscar agrupación',actions:`<button class="p" data-act="newPG">${I('plus')}Crear agrupación</button>`,empty:'Agrupa varios planes (por ejemplo, 1.500, 1.800 y 2.100 kcal) para asignarlos juntos.'});
function pgForm(g){const isNew=!g;g=g||{id:uid(),planIds:[]};
  form(isNew?'Nueva agrupación de planes':'Editar agrupación',`${fld('name','Nombre',g.name,'text','required')}${ta('desc','Descripción',g.desc)}<fieldset style="border:1px solid var(--line);border-radius:12px;padding:10px 12px"><legend style="font-weight:600;font-size:14px;padding:0 6px">Planes</legend>${arr('plans').map(p=>`<label style="display:flex;gap:10px;align-items:center;font-weight:500;min-height:36px"><input type="checkbox" name="pl" value="${esc(p.id)}" ${(g.planIds||[]).includes(p.id)?'checked':''} style="width:20px;min-height:20px">${esc(p.name)}</label>`).join('')||'<span class="muted">Aún no tienes planes.</span>'}</fieldset>`,
  f=>{put('plangroups',{...g,name:f.name,desc:f.desc,planIds:[].concat(f.pl||[])});toast('Agrupación guardada')},{del:isNew?null:()=>del('plangroups',g.id,'Agrupación')})}
/* ---- vídeos y documentos ---- */
const visTxt=d=>d.vis==='tags'?'Etiquetas: '+(d.tags||[]).join(', '):'Todos mis clientes';
const ytId=u=>{const m=String(u||'').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);return m?m[1]:''};
V['biblioteca-videos']=()=>{const vs=arr('videos');return `<div class="head"><h1>Vídeos <sup>${vs.length}</sup></h1><button class="p" data-act="newVideo">${I('plus')}Añadir vídeo</button></div>
  ${vs.length?`<div class="lib">${vs.map(v=>`<div class="card"><div class="fig" style="background:var(--blk)">${I('video','style="width:44px;height:44px;color:var(--y)"')}</div><h3>${esc(v.name)}</h3><div class="row">${(v.cats||[]).map(t=>`<span class="pill">${esc(t)}</span>`).join('')}</div><p class="muted" style="margin:0;font-size:13px">${esc(visTxt(v))}</p><div class="row">${/^https:\/\//.test(v.url||'')?`<a href="${esc(v.url)}" target="_blank" rel="noopener">Ver vídeo</a>`:''}<span class="sp"></span><button class="s" data-act="editVideo" data-id="${esc(v.id)}">Editar</button></div></div>`).join('')}</div>`:'<p class="muted">Añade vídeos de YouTube o Vimeo con etiquetas para que tus clientes los vean en su app.</p>'}`};
function visFields(d){return `<fieldset style="border:1px solid var(--line);border-radius:12px;padding:10px 12px"><legend style="font-weight:600;font-size:14px;padding:0 6px">Visibilidad</legend><label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="radio" name="vis" value="all" ${d.vis!=='tags'?'checked':''} style="width:20px;min-height:20px">Visible para todos mis clientes</label><label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="radio" name="vis" value="tags" ${d.vis==='tags'?'checked':''} style="width:20px;min-height:20px">Visible para los clientes con estas etiquetas:</label>${fld('tags','Etiquetas <small>separadas por comas</small>',(d.tags||[]).join(', '),'text',`list="tagl"`)}<datalist id="tagl">${tagNames().map(t=>`<option value="${esc(t)}">`).join('')}</datalist></fieldset>`}
const splitT=v=>String(v||'').split(',').map(x=>x.trim()).filter(Boolean);
function videoForm(v){const isNew=!v;v=v||{id:uid(),vis:'all'};
  form(isNew?'Añadir vídeo':'Editar vídeo',`${fld('name','Título',v.name,'text','required')}${fld('url','Enlace <small>YouTube o Vimeo</small>',v.url,'url','required placeholder="https://"')}${fld('cats','Categorías <small>separadas por comas</small>',(v.cats||[]).join(', '),'text','placeholder="Ej.: movilidad, técnica"')}${visFields(v)}`,
  f=>{put('videos',{...v,name:f.name,url:f.url,cats:splitT(f.cats),vis:f.vis,tags:splitT(f.tags)});toast('Vídeo guardado')},{del:isNew?null:()=>del('videos',v.id,'Vídeo')})}
V['biblioteca-documentos']=()=>`<div class="head"><h1>Documentos <sup>${arr('docs').length}</sup></h1></div>`+table('dc',[
  {l:'Nombre',v:d=>`<b>${esc(d.name)}</b>`,s:d=>d.name},{l:'Descripción',v:d=>esc(d.desc||'')},{l:'Visibilidad',v:d=>esc(visTxt(d))},{l:'Enlace',v:d=>/^https:\/\//.test(d.url||'')?`<a href="${esc(d.url)}" target="_blank" rel="noopener">Abrir</a>`:'—'},
  {l:'',v:d=>`<button class="s" data-act="editDoc" data-id="${esc(d.id)}">Editar</button>`}
],arr('docs'),{find:d=>d.name+' '+(d.desc||''),ph:'Buscar documento',actions:`<button class="p" data-act="newDoc">${I('plus')}Añadir documento</button>`,empty:'Comparte guías, pautas y PDF con tus clientes.'});
function docForm(d){const isNew=!d;d=d||{id:uid(),vis:'all'};
  form(isNew?'Añadir documento':'Editar documento',`${fld('url','Archivo <small>enlace a tu PDF o documento compartido</small>',d.url,'url','placeholder="https://"')}${fld('name','Nombre del documento',d.name,'text','required placeholder="Ej.: Pautas de descanso y recuperación"')}${ta('desc','Descripción <small>(opcional)</small>',d.desc)}${visFields(d)}`,
  f=>{put('docs',{...d,name:f.name,url:f.url,desc:f.desc,vis:f.vis,tags:splitT(f.tags)});toast('Documento guardado')},{del:isNew?null:()=>del('docs',d.id,'Documento')})}
/* ---- plantillas ---- */
const TPL=(()=>{const it=(e,sets,reps,rest)=>({ex:'b'+e,sets,reps,rest,load:''});const B=t=>({kind:'block',title:t});const R={kind:'rest',secs:'60 s'};
 return [['Gimnasio','Principiante','Full body A',[B('Calentamiento'),it(36,'1','8 min',''),B('Bloque 1'),it(10,'3','10','90 s'),it(0,'3','10','90 s'),R,B('Bloque 2'),it(7,'3','12','60 s'),it(22,'3','12','60 s'),it(30,'3','30 s','30 s')]],
  ['Gimnasio','Principiante','Full body B',[B('Calentamiento'),it(35,'1','6 min',''),B('Bloque 1'),it(14,'3','10','90 s'),it(6,'3','10','90 s'),R,B('Bloque 2'),it(12,'3','12','60 s'),it(1,'3','12','60 s'),it(32,'3','10','30 s')]],
  ['Gimnasio','Intermedio','Empuje',[B('Calentamiento'),it(24,'2','15','30 s'),B('Bloque 1'),it(0,'4','6-8','2 min'),it(1,'3','8-10','90 s'),R,B('Bloque 2'),it(22,'3','8-10','90 s'),{...it(23,'3','12-15','45 s')},{...it(28,'3','12','45 s'),ss:true}]],
  ['Gimnasio','Intermedio','Tracción',[B('Calentamiento'),it(24,'2','15','30 s'),B('Bloque 1'),it(9,'4','5','2 min'),it(5,'4','6-8','2 min'),R,B('Bloque 2'),it(8,'3','10','60 s'),it(26,'3','12','45 s'),{...it(27,'3','12','45 s'),ss:true}]],
  ['Gimnasio','Avanzado','Tren inferior hipertrofia',[B('Calentamiento'),it(19,'2','15','30 s'),B('Bloque 1'),it(10,'5','5','3 min'),it(14,'4','8','2 min'),R,B('Bloque 2'),it(18,'4','10','90 s'),it(15,'3','12','60 s'),{...it(17,'3','15','45 s'),ss:true}]],
  ['En casa con material','Principiante','Full body con mancuernas',[B('Calentamiento'),it(38,'3','40 s','20 s'),B('Bloque 1'),it(11,'4','12','60 s'),it(8,'4','12','60 s'),R,B('Bloque 2'),it(13,'3','10','45 s'),it(39,'3','15','45 s')]],
  ['En casa con material','Intermedio','Tren superior con gomas y mancuernas',[B('Bloque 1'),it(2,'4','12','60 s'),it(8,'4','12','60 s'),R,B('Bloque 2'),it(23,'3','15','45 s'),{...it(27,'3','12','45 s'),ss:true}]],
  ['Sin material','Principiante','Full body sin material',[B('Calentamiento'),it(37,'2','8','30 s'),B('Bloque 1'),it(2,'4','10','60 s'),it(13,'4','12','60 s'),it(19,'4','15','45 s'),R,B('Bloque 2'),it(30,'3','40 s','30 s'),it(32,'3','12','30 s')]],
  ['Sin material','Intermedio','HIIT 20 minutos',[B('Bloque único · 4 rondas'),it(37,'4','40 s','20 s'),it(13,'4','40 s','20 s'),it(2,'4','40 s','20 s'),it(31,'4','40 s','20 s'),{kind:'rest',secs:'90 s'}]]
 ].map(([place,level,name,items],i)=>({id:'t'+i,place,level,name,items}))})();
V['biblioteca-plantillas']=()=>{const pl=[...new Set(TPL.map(t=>t.place))];return `<div class="head"><h1>Plantillas <sup>${TPL.length}</sup></h1></div><p class="muted" style="margin-top:-8px">Rutinas listas por lugar y nivel. Duplícalas a tus workouts y adáptalas.</p>
  ${pl.map(p=>`<h2>${esc(p)}</h2><div class="lib" style="margin-bottom:18px">${TPL.filter(t=>t.place===p).map(t=>`<div class="card"><div class="row"><span class="pill y">${esc(t.level)}</span><span class="pill">${exCount(t.items)} ejercicios</span></div><h3>${esc(t.name)}</h3><p class="muted" style="margin:0;font-size:13px">${esc(t.items.filter(isEx).slice(0,4).map(i=>exName(i.ex)).join(' · '))}</p><div class="row"><button class="s" data-act="tplView" data-k="${t.id}">${I('eye')}Ver</button><button class="s p" data-act="tplDup" data-k="${t.id}">${I('copy')}Duplicar</button></div></div>`).join('')}</div>`).join('')}`};
/* ---- logros ---- */
const ACAT={custom:['Logros personalizados','trophy'],trofeos:['Trofeos','trophy'],hitos:['Hitos','flag'],cumplimiento:['Cumplimiento','check']};
const ACOND={workouts:['Entrenos completados','Completar un número de entrenos','entrenos'],weight:['Alcanzar un peso objetivo en un ejercicio','Levantar un peso objetivo en un ejercicio concreto','kg'],reps:['Total de repeticiones','Acumular un número total de repeticiones de un ejercicio','repeticiones'],streak:['Racha de actividad','Días seguidos completando alguna tarea','días'],bodyweight:['Peso corporal','Bajar o subir de peso corporal','kg'],time:['Tiempo contigo','Días desde el alta del cliente','días'],subscription:['Suscripción activa','Meses pagados de una suscripción','meses'],compliance:['Cumplimiento','Porcentaje de tareas completadas en 30 días','%'],habits:['Hábitos cumplidos','Completar un número de hábitos o cardios','hábitos']};
const ACH_BASE=[['hitos','Primer entreno','workouts',1],['hitos','10 entrenos','workouts',10],['hitos','25 entrenos','workouts',25],['hitos','50 entrenos','workouts',50],['hitos','Un mes juntos','time',30],['hitos','Seis meses juntos','time',180],['hitos','Un año juntos','time',365],['trofeos','Racha de 7 días','streak',7],['trofeos','Racha de 30 días','streak',30],['trofeos','1.000 repeticiones','reps',1000],['trofeos','Primeros 3 kg menos','bodyweight',3,'down'],['cumplimiento','Cumplimiento del 80 %','compliance',80],['cumplimiento','Cumplimiento perfecto','compliance',100],['cumplimiento','20 hábitos cumplidos','habits',20]]
  .map(([cat,name,cond,goal,dir],i)=>({id:'a'+i,cat,name,cond,goal,dir:dir||'down',dur:'unlimited',base:true}));
const achList=()=>[...ACH_BASE,...arr('achievements')];
const achCond=x=>{const c=ACOND[x.cond];if(!c)return '';const e=x.ex?' en '+exName(x.ex):'';return x.cond==='bodyweight'?`${x.dir==='up'?'Subir':'Bajar'} ${x.goal} kg de peso corporal`:x.cond==='compliance'?`${x.goal} % de cumplimiento`:x.cond==='weight'?`Levantar ${x.goal} kg${e}`:`${Number(x.goal).toLocaleString('es-ES')} ${+x.goal===1?{entrenos:'entreno',días:'día',repeticiones:'repetición',meses:'mes',hábitos:'hábito'}[c[2]]||c[2]:c[2]}${e}`};
function achState(x,c){
  const from=x.dur==='range'?x.from||'0000':x.dur==='assign'?(c.start||'0000'):'0000';const to=x.dur==='range'?x.to||'9999':x.dur==='assign'?addD(c.start||today(),+x.days||30):'9999';
  const ts=tasksOf(c.id).filter(t=>t.done&&t.date>=from&&t.date<=to);const g=+x.goal||1;let v=0;
  if(x.cond==='workouts')v=ts.filter(t=>t.type==='workout').length;
  if(x.cond==='habits')v=ts.filter(t=>t.type==='habito').length;
  if(x.cond==='weight')ts.forEach(t=>(t.items||[]).forEach((it,i)=>{if(isEx(it)&&(!x.ex||it.ex===x.ex))v=Math.max(v,num(t.loads?.[i])??num(it.load)??0)}));
  if(x.cond==='reps')ts.forEach(t=>(t.items||[]).forEach(it=>{if(isEx(it)&&(!x.ex||it.ex===x.ex))v+=(num(it.sets)||0)*repsN(it.reps)}));
  if(x.cond==='streak'){const d=[...new Set(ts.map(t=>t.date))].sort();let run=0,best=0,prev='';d.forEach(x=>{run=prev&&addD(prev,1)===x?run+1:1;best=Math.max(best,run);prev=x});v=best}
  if(x.cond==='bodyweight'){const ms=(c.metrics||[]).filter(m=>m.date>=from&&m.date<=to).sort((a,b)=>a.date<b.date?-1:1);if(ms.length>1){const d=ms[ms.length-1].weight-ms[0].weight;v=x.dir==='up'?d:-d}}
  if(x.cond==='time')v=c.start?daysBetween(c.start,today()):0;
  if(x.cond==='subscription')v=new Set(arr('payments').filter(p=>p.clientId===c.id&&p.paid&&S.products[p.productId]?.kind==='suscripcion').map(p=>p.date.slice(0,7))).size;
  if(x.cond==='compliance')v=compliance(c.id)||0;
  return{ok:v>=g,p:Math.max(0,Math.min(1,v/g)),v};
}
V['biblioteca-logros']=()=>{const q=(ui.t.lg?.q||'').toLowerCase();ui.t.lg=ui.t.lg||{q:''};const L=achList().filter(x=>!q||x.name.toLowerCase().includes(q));
  return `<div class="head"><div><h1>Logros <sup>${achList().length}</sup></h1><p class="muted" style="margin:4px 0 0">Crea logros personalizados para tus clientes y motívalos a seguir avanzando hacia sus metas.</p></div><button class="p" data-act="newAch">${I('plus')}Añadir logro</button></div>
  <div class="tbar"><div class="search">${I('search')}<input id="s-lg" data-tq="lg" data-live placeholder="Buscar por nombre…" value="${esc(ui.t.lg.q)}" aria-label="Buscar logro"></div></div>
  ${Object.entries(ACAT).map(([k,[l,ic]])=>{const xs=L.filter(x=>x.cat===k);return `<div class="card" style="margin-bottom:14px"><div class="row" style="margin-bottom:10px">${I(ic,'style="width:20px;height:20px"')}<h2 style="margin:0">${l}</h2><span class="pill">${xs.length}</span></div>${xs.length?`<div class="grid g3">${xs.map(x=>`<div class="row" style="flex-wrap:nowrap;align-items:flex-start"><span class="badge on">${I(ic)}</span><div class="grow"><b>${esc(x.name)}</b><div class="muted" style="font-size:13px">${esc(achCond(x))}</div><div class="muted" style="font-size:12px">${arr('clients').filter(c=>achState(x,c).ok).length} clientes lo han conseguido</div></div><div class="row" style="flex-wrap:nowrap">${x.base?`<button class="s g" data-act="dupAch" data-k="${esc(x.id)}" aria-label="Duplicar">${I('copy')}</button>`:`<button class="s g" data-act="editAch" data-id="${esc(x.id)}">Editar</button>`}</div></div>`).join('')}</div>`:`<p class="muted" style="margin:0">Aún no hay logros en esta categoría.</p>`}</div>`}).join('')}`};
function achForm(x){const isNew=!x||x.base;x=x?{...x}:{cat:'custom',cond:'workouts',goal:10,dur:'unlimited',dir:'down'};if(isNew){x.id=uid();delete x.base;if(x.cat!=='custom'&&!S.achievements[x.id])x.cat='custom'}
  form(isNew?'Añadir nuevo logro':'Editar logro',`<p class="muted" style="margin:0">Define el logro que verá tu cliente en la app.</p>${fld('name','Nombre',x.name,'text','required placeholder="Ej.: 20 entrenamientos completados"')}${ta('desc','Descripción',x.desc,'placeholder="Describe el logro e indica qué tiene que hacer tu cliente para conseguirlo"')}${sel('cat','Categoría',x.cat,Object.entries(ACAT).map(([k,[l]])=>[k,l]))}
  <h3 style="margin:6px 0 0">Condiciones</h3><p class="muted" style="margin:0">Define qué tiene que cumplir tu cliente para desbloquear este logro.</p>${sel('cond','Condición',x.cond,Object.entries(ACOND).map(([k,[l]])=>[k,l]))}
  <div class="f2">${fld('goal','Objetivo',x.goal,'number','min="0" step="any" required')}<div data-c="weight reps">${sel('ex','Ejercicio',x.ex||'',[['','Cualquier ejercicio'],...allEx().map(e=>[e.id,e.name])])}</div><div data-c="bodyweight">${sel('dir','Dirección',x.dir,[['down','Bajar de peso'],['up','Subir de peso']])}</div></div>
  <h3 style="margin:6px 0 0">Duración</h3>${sel('dur','Periodo',x.dur,[['unlimited','Ilimitado'],['range','Entre dos fechas'],['assign','Días desde el alta del cliente']])}<div class="f2"><div data-d="range">${fld('from','Desde',x.from,'date')}</div><div data-d="range">${fld('to','Hasta',x.to,'date')}</div><div data-d="assign">${fld('days','Número de días',x.days||30,'number','min="1"')}</div></div>`,
  f=>{put('achievements',{...x,...f,goal:num(f.goal)||1,days:num(f.days)});toast('Logro guardado')},{ok:isNew?'Crear logro':'Guardar',del:isNew?null:()=>del('achievements',x.id,'Logro'),init:()=>{const up=()=>{const c=$('#f-cond').value,d=$('#f-dur').value;dlgf.querySelectorAll('[data-c]').forEach(e=>e.hidden=!e.dataset.c.split(' ').includes(c));dlgf.querySelectorAll('[data-d]').forEach(e=>e.hidden=e.dataset.d!==d)};dlgf.addEventListener('change',up);up()}})}
/* ---- formularios ---- */
const QT={short:['Respuesta corta','edit'],long:['Respuesta larga','list'],single:['Opción única','check'],multi:['Opción múltiple','check'],number:['Número','ruler'],scale:['Escala lineal (del 1 al 5)','chart'],yesno:['Respuesta Sí / No','check'],file:['Archivo / Media','camera']};
V['biblioteca-formularios']=a=>{
  if(a[0]==='editar')return formEditor(a[1]);
  return `<div class="head"><h1>Formularios <sup>${arr('forms').length}</sup></h1></div>`+table('fm',[
  {l:'Nombre',v:f=>`<b>${esc(f.name)}</b>`,s:f=>f.name},{l:'Tipo',v:f=>`<span class="pill">${esc(f.kind||'Inicial')}</span>`},{l:'Preguntas',v:f=>(f.questions||[]).length},
  {l:'Respuestas',v:f=>arr('clients').reduce((a,c)=>a+(c.forms||[]).filter(x=>x.formId===f.id).length,0)},
  {l:'',v:f=>`<button class="s" data-act="dupForm" data-id="${esc(f.id)}">Duplicar</button>`}
],arr('forms'),{find:f=>f.name,ph:'Buscar por nombre…',href:f=>'biblioteca-formularios-editar-'+f.id,actions:`<button class="p" data-act="newForm">${I('plus')}Añadir formulario</button><button data-act="parq">Crear PAR-Q</button>`,empty:'Crea un cuestionario inicial para tus nuevos clientes.'})};
function formEditor(id){
  const src=S.forms[id];if(!src)return '<h1>Formulario no encontrado</h1>';
  if(!ui.draft||ui.draft.id!==id){ui.draft=JSON.parse(JSON.stringify(src));ui.draft.questions=(ui.draft.questions||[]).map(q=>({type:'long',...q}))}const f=ui.draft;
  return `<div class="head"><div class="row"><button class="ic" data-go="biblioteca-formularios" aria-label="Volver">${I('left')}</button><h1>Editar formulario</h1></div><div class="row"><button class="g" data-act="delForm" data-id="${esc(id)}">Eliminar</button><button data-act="cancelDraft" data-k="biblioteca-formularios">Cancelar</button><button class="p" data-act="saveForm">${I('check')}Guardar formulario</button></div></div>
  <div class="card f" style="margin-bottom:14px"><div class="f2"><label>Nombre<input data-live data-wf="name" value="${esc(f.name||'')}"></label><label>Tipo<select data-wf="kind">${['Inicial','Seguimiento','Salud'].map(k=>`<option ${f.kind===k?'selected':''}>${k}</option>`).join('')}</select></label></div></div>
  ${f.questions.map((q,i)=>`<div class="exday"><div class="row" style="margin-bottom:8px"><span class="pill y">${i+1}</span><span class="pill">${I(QT[q.type]?.[1],'style="width:14px;height:14px"')}${QT[q.type]?.[0]}</span><span class="sp"></span><label style="display:flex;gap:8px;align-items:center;font-weight:500;font-size:14px"><input type="checkbox" data-qreq="${i}" ${q.req?'checked':''} style="width:18px;min-height:18px">Obligatoria</label><button class="s g ic" data-act="qUp" data-k="${i}" aria-label="Subir pregunta">${I('left','style="transform:rotate(90deg)"')}</button><button class="s g ic" data-act="qDel" data-k="${i}" aria-label="Quitar pregunta">${I('trash')}</button></div>
   <label>Pregunta<input data-live data-q="${i}" value="${esc(q.q)}"></label>${q.type==='single'||q.type==='multi'?`<label>Opciones <small>una por línea</small><textarea data-live data-qo="${i}">${esc((q.opts||[]).join('\n'))}</textarea></label>`:''}</div>`).join('')}
  <div class="card f" style="text-align:center"><b>${f.questions.length?'Añade otra pregunta':'Empieza por el principio'}</b><span class="muted">Añade preguntas y recoge información valiosa para entender mejor a tus clientes.</span><div class="qtype">${Object.entries(QT).map(([k,[l,ic]])=>`<button class="s" data-act="qAdd" data-k="${k}">${I(ic)}${l}</button>`).join('')}</div></div>`;
}
/* ---- agenda ---- */
function sesCard(s){const ps=parts(s);const cap=stOf(s)?.capacity||s.capacity;return `<div class="ses ${s.done?'done':''}" style="border-left-color:${esc(sesColor(s))}" data-act="editSession" data-id="${esc(s.id)}" tabindex="0" role="button"><b>${esc(s.time)} · ${esc(sesName(s))}</b><span class="muted">${esc(ps.length===1?cname(ps[0]):ps.length+' participantes')}${cap?' · '+ps.length+'/'+esc(cap):''} · ${esc(s.mode||'Presencial')}</span></div>`}
V['agenda-calendario']=()=>{
  const v=ui.agv||'semana',t=today(),ss=arr('sessions').filter(s=>!ui.agf||s.stypeId===ui.agf);const bySort=l=>l.sort((a,b)=>(a.time||'')<(b.time||'')?-1:1);
  const bd=d=>arr('clients').filter(c=>c.birth&&c.birth.slice(5)===d.slice(5)).map(c=>`<span class="pill y" style="white-space:normal">Cumpleaños de ${esc(c.name)}</span>`).join('');
  let title='',body='';
  if(v==='mes'){const base=new Date();base.setDate(1);base.setMonth(base.getMonth()+ui.week);const first=ds(base);const start=mon(first);const cells=[...Array(42)].map((_,i)=>addD(start,i));title=MESL[base.getMonth()][0].toUpperCase()+MESL[base.getMonth()].slice(1)+' '+base.getFullYear();
    body=`<div class="cal">${DL.map(d=>`<div class="dh">${d}</div>`).join('')}${cells.map(d=>{const l=bySort(ss.filter(s=>s.date===d));return `<div class="c ${d.slice(0,7)!==first.slice(0,7)?'out':''} ${d===t?'td':''}"><div class="n">${pd(d).getDate()}</div>${l.slice(0,3).map(s=>`<span class="chip" style="background:${esc(sesColor(s))};color:${['#ffd400','#b89b6a'].includes(sesColor(s))?'#121212':'#fff'}" data-act="editSession" data-id="${esc(s.id)}" role="button" tabindex="0">${esc(s.time)} ${esc(sesName(s))}</span>`).join('')}${l.length>3?`<span class="muted" style="font-size:12px">+${l.length-3} más</span>`:''}</div>`}).join('')}</div>`}
  else if(v==='dia'){const d=addD(t,ui.week);title=DIA[pd(d).getDay()]+' '+fdy(d);const l=bySort(ss.filter(s=>s.date===d));body=`${bd(d)}<div class="grid" style="gap:8px">${l.map(sesCard).join('')||'<p class="muted">Sin sesiones este día.</p>'}</div>`}
  else if(v==='lista'){const from=addD(t,ui.week*30);const to=addD(from,29);title=`Del ${fd(from)} al ${fd(to)}`;const l=ss.filter(s=>s.date>=from&&s.date<=to).sort((a,b)=>(a.date+a.time)<(b.date+b.time)?-1:1);const g={};l.forEach(s=>(g[s.date]=g[s.date]||[]).push(s));body=Object.keys(g).length?Object.entries(g).map(([d,xs])=>`<h3 style="margin:14px 0 6px">${DIA[pd(d).getDay()]} ${fdy(d)}</h3>${xs.map(sesCard).join('')}`).join(''):'<p class="muted">Sin sesiones en este periodo.</p>'}
  else{const ws=addD(mon(t),ui.week*7);const days=[...Array(7)].map((_,i)=>addD(ws,i));title=`Semana del ${fd(days[0])} al ${fd(days[6])}`;
    body=`<div class="week">${days.map(d=>`<div class="day ${d===t?'td':''}"><h3><span>${DIA[pd(d).getDay()]} ${pd(d).getDate()}</span><button class="s g ic" style="min-height:30px;width:30px" data-act="newSession" data-k="${d}" aria-label="Añadir sesión el ${fd(d)}">${I('plus')}</button></h3>${bd(d)}${bySort(ss.filter(s=>s.date===d)).map(sesCard).join('')}</div>`).join('')}</div>`}
  return `<div class="head"><div><h1>Agenda</h1><p class="muted" style="margin:4px 0 0">${title}</p></div><div class="row"><button class="ic" data-act="wk" data-k="-1" aria-label="Anterior">${I('left')}</button><button data-act="wk" data-k="0">Hoy</button><button class="ic" data-act="wk" data-k="1" aria-label="Siguiente">${I('right')}</button>
   <select id="agv" aria-label="Vista" style="width:auto;border-radius:999px">${[['mes','Mes'],['semana','Semana'],['dia','Día'],['lista','Lista']].map(([k,l])=>`<option value="${k}" ${v===k?'selected':''}>${l}</option>`).join('')}</select>
   <select id="agf" aria-label="Filtrar por tipo de sesión" style="width:auto;border-radius:999px"><option value="">Todos los tipos</option>${arr('stypes').map(x=>`<option value="${esc(x.id)}" ${ui.agf===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select>
   <button class="p" data-act="newSession">${I('plus')}Crear</button></div></div>${body}`;
};
/* ---- horario de citas ---- */
const slotsOf=(h,d)=>{const wd=(pd(d).getDay()+6)%7;const out=[];(h.hours?.[wd]||[]).forEach(([a,b])=>{let [x,y]=a.split(':').map(Number);const [e,f]=b.split(':').map(Number);while(x*60+y+(+h.dur||60)<=e*60+f){out.push(pad(x)+':'+pad(y));const m=x*60+y+(+h.dur||60);x=Math.floor(m/60);y=m%60}});
  const toM=t=>{const[a,b]=(t||'0:0').split(':').map(Number);return a*60+b};return out.filter(t=>!arr('sessions').some(s=>s.date===d&&Math.abs(toM(s.time)-toM(t))<Math.max(+s.dur||60,+h.dur||60)&&(!h.org||s.org===h.org||!s.org)))};
V['agenda-horarios']=()=>{const hs=arr('schedules');return `<div class="head"><div><h1>Horario de citas <sup>${hs.length}</sup></h1><p class="muted" style="margin:4px 0 0">Define tus horas disponibles y reserva huecos para tus clientes en un clic.</p></div><button class="p" data-act="newSched">${I('plus')}Crear horario</button></div>
  ${hs.length?hs.map(h=>{const days=[...Array(7)].map((_,i)=>addD(today(),i+1));return `<div class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between"><div><h2 style="margin:0">${esc(h.title)}</h2><div class="row" style="margin-top:4px"><span class="pill">${esc(h.mode)}</span><span class="pill">${esc(h.dur)} min</span>${stOf(h)?`<span class="pill"><span class="dot" style="background:${esc(stOf(h).color)}"></span>${esc(stOf(h).name)}</span>`:''}<span class="muted">Organiza: ${esc(h.org?S.team[h.org]?.name||'—':'Yo')}</span></div></div><button class="s" data-act="editSched" data-id="${esc(h.id)}">Editar</button></div>${h.desc?`<p class="muted">${esc(h.desc)}</p>`:''}
   <h3>Próximos huecos libres</h3><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:8px">${days.map(d=>{const sl=slotsOf(h,d);return `<div class="dcol" style="border:1px solid var(--line);border-radius:12px;padding:8px"><b style="font-size:13px">${DIA[pd(d).getDay()]} ${fd(d)}</b>${sl.slice(0,6).map(t=>`<button class="s" style="margin-top:4px;width:100%" data-act="bookSlot" data-id="${esc(h.id)}" data-k="${d}|${t}">${t}</button>`).join('')||'<div class="muted" style="font-size:13px">Sin huecos</div>'}${sl.length>6?`<div class="muted" style="font-size:12px">+${sl.length-6} más</div>`:''}</div>`}).join('')}</div></div>`}).join(''):'<div class="empty"><h2>Sin horarios</h2><p>Crea un horario con tus horas disponibles cada día de la semana.</p></div>'}`};
function schedForm(h){const isNew=!h;h=h||{id:uid(),mode:'Presencial',dur:60,stypeId:arr('stypes')[0]?.id||'',hours:{0:[['09:00','13:00']],1:[['09:00','13:00']],2:[['09:00','13:00']],3:[['09:00','13:00']],4:[['09:00','13:00']]}};
  const hv=i=>(h.hours?.[i]||[]).map(([a,b])=>a+'-'+b).join(', ');
  form(isNew?'Crear horario de citas':'Editar horario de citas',`${fld('title','Título',h.title,'text','required placeholder="Ej.: Valoración inicial"')}<div class="f2">${sel('mode','Modo',h.mode,['Presencial','Online'])}${sel('org','Organizador',h.org||'',[['','Yo'],...arr('team').map(t=>[t.id,t.name])])}${sel('stypeId','Tipo de sesión',h.stypeId,[['','Sin tipo'],...arr('stypes').map(t=>[t.id,t.name])])}${fld('dur','Duración de cada cita (min)',h.dur,'number','min="10" step="5"')}</div>${ta('desc','Descripción',h.desc)}
  <h3 style="margin:6px 0 0">Horas disponibles</h3><p class="muted" style="margin:0">Franjas como 09:00-13:00, 16:00-20:00. Déjalo vacío si no trabajas ese día.</p><div class="f2">${WD.map((d,i)=>fld('h'+i,d,hv(i),'text','placeholder="09:00-13:00"')).join('')}</div>`,
  f=>{const hours={};for(let i=0;i<7;i++){const r=String(f['h'+i]||'').split(',').map(x=>x.trim().match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/)).filter(Boolean).map(m=>[m[1].padStart(5,'0'),m[2].padStart(5,'0')]);if(r.length)hours[i]=r}
    put('schedules',{...h,title:f.title,mode:f.mode,org:f.org,stypeId:f.stypeId,dur:num(f.dur)||60,desc:f.desc,hours});toast('Horario guardado')},{del:isNew?null:()=>del('schedules',h.id,'Horario')})}
V['agenda-sesiones']=()=>`<div class="head"><h1>Sesiones agendadas <sup>${arr('sessions').length}</sup></h1></div>`+table('ss',[
  {l:'Fecha',v:s=>`<b>${fd(s.date)}</b> ${esc(s.time)}`,s:s=>s.date+' '+s.time},{l:'Tipo',v:s=>`<span class="row"><span class="dot" style="background:${esc(sesColor(s))}"></span>${esc(sesName(s))}</span>`,s:sesName},
  {l:'Participantes',v:s=>esc(parts(s).map(cname).join(', ')||'—')},{l:'Modo',v:s=>esc(s.mode||'Presencial')},{l:'Duración',v:s=>esc(s.dur)+' min'},
  {l:'Estado',v:s=>s.done?'<span class="pill ok">Realizada</span>':s.date<today()?'<span class="pill bad">Sin cerrar</span>':'<span class="pill">Programada</span>',s:s=>s.done?2:s.date<today()?0:1}
],arr('sessions').sort((a,b)=>a.date<b.date?1:-1),{find:s=>sesName(s)+' '+parts(s).map(cname).join(' '),ph:'Buscar por cliente o tipo…',href:s=>'sesion-'+s.id,actions:`<button class="p" data-act="newSession">${I('plus')}Crear</button>`});
V['agenda-tipos']=()=>`<div class="head"><h1>Tipos de sesión <sup>${arr('stypes').length}</sup></h1></div><p class="muted" style="margin-top:-8px">Los tipos de sesión ordenan tus sesiones y bonos: cada uno con su color, plazas y precio.</p>`+table('st',[
  {l:'Nombre',v:s=>`<b>${esc(s.name)}</b>`,s:s=>s.name},{l:'Color',v:s=>`<span class="dot" style="background:${esc(s.color)};width:22px;height:22px"></span>`},
  {l:'Plazas',v:s=>esc(s.capacity||1)},{l:'Duración',v:s=>esc(s.dur||60)+' min'},{l:'Precio',v:s=>s.price?eur(s.price):'—'},
  {l:'Sesiones',v:s=>arr('sessions').filter(x=>x.stypeId===s.id).length},
  {l:'',v:s=>`<div class="row"><button class="s" data-act="editStype" data-id="${esc(s.id)}">Editar</button><button class="s g" data-act="delStype" data-id="${esc(s.id)}">Eliminar</button></div>`}
],arr('stypes'),{find:s=>s.name,ph:'Buscar tipo de sesión',actions:`<button class="p" data-act="newStype">${I('plus')}Crear tipo de sesión</button>`,empty:'Crea tu primer tipo de sesión: entrenamiento personal, grupal, online…'});

/* ---- negocio ---- */
function payTable(ps,showC=true){
  return table(showC?'py':'pyc',[
    ...(showC?[{l:'Cliente',v:p=>whoH(S.clients[p.clientId]),s:p=>cname(p.clientId)}]:[]),
    {l:'Fecha',v:p=>fd(p.date),s:p=>p.date},{l:'Producto',v:p=>esc(S.products[p.productId]?.name||p.concept)},
    {l:'Tipo',v:p=>esc({unico:'Pago único',suscripcion:'Suscripción'}[S.products[p.productId]?.kind]||'Manual')},
    {l:'Importe',v:p=>`<b>${eur(p.amount)}</b>`,s:p=>+p.amount},{l:'Descuento',v:p=>p.discount?eur(p.discount):'—'},{l:'Método',v:p=>esc(p.method||'—')},
    {l:'Estado',v:p=>p.paid?'<span class="pill ok">Cobrado</span>':`<button class="s y" data-act="pay" data-id="${esc(p.id)}">Marcar cobrado</button>`,s:p=>p.paid?1:0},
    {l:'',v:p=>`<button class="s g" data-act="editPay" data-id="${esc(p.id)}">Editar</button>`}
  ],ps,{find:p=>cname(p.clientId)+' '+(p.concept||'')+' '+p.amount,ph:'Busca por cliente, producto o importe',empty:'Sin comprobantes.'});
}
V['negocio-panel']=()=>{
  const pays=arr('payments'),t=today(),m=t.slice(0,7);
  const cob=pays.filter(p=>p.paid&&p.date.slice(0,7)===m).reduce((a,p)=>a+(+p.amount||0),0);const pend=pays.filter(p=>!p.paid).reduce((a,p)=>a+(+p.amount||0),0);
  const months=[...Array(6)].map((_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-5+i);const k=d.getFullYear()+'-'+pad(d.getMonth()+1);return[MES[d.getMonth()],pays.filter(p=>p.paid&&p.date.slice(0,7)===k).reduce((a,p)=>a+(+p.amount||0),0)]});const mx=Math.max(1,...months.map(x=>x[1]));
  const byP={};pays.filter(p=>p.paid).forEach(p=>{const k=S.products[p.productId]?.name||p.concept||'Otros';byP[k]=byP[k]||{n:0,s:0};byP[k].n++;byP[k].s+=+p.amount||0});
  const act=arr('clients').filter(c=>!c.status||c.status==='activo');const rank=act.map(c=>[c,compliance(c.id)]).filter(x=>x[1]!=null).sort((a,b)=>a[1]-b[1]).slice(0,6);
  return `<div class="head"><h1>Panel de control</h1><div class="row"><button data-act="newProduct">${I('box')}Crear producto</button><button class="p" data-act="newPay">${I('receipt')}Crear comprobante</button></div></div>
  <div class="grid g4" style="margin-bottom:16px"><div class="card kpi y"><b>${eur(cob)}</b><span>Cobrado este mes</span></div><div class="card kpi"><b>${eur(pend)}</b><span>Pendiente de cobro</span></div><div class="card kpi"><b>${act.length}</b><span>Clientes activos</span></div><div class="card kpi"><b>${eur(act.length?cob/act.length:0)}</b><span>Ingreso medio por cliente</span></div></div>
  <div class="grid g2"><div class="card"><h2>Ingresos cobrados</h2>${months.map(([l,v])=>`<div class="bar" style="grid-template-columns:44px minmax(0,1fr) 90px"><span>${l}</span><div><i style="width:${v/mx*100}%"></i></div><b>${eur(v)}</b></div>`).join('')}</div>
  <div class="card"><h2>Ventas por producto</h2>${Object.keys(byP).length?`<table><thead><tr><th>Nombre</th><th>Unidades</th><th>Ingresos</th></tr></thead><tbody>${Object.entries(byP).sort((a,b)=>b[1].s-a[1].s).map(([k,v])=>`<tr><td>${esc(k)}</td><td>${v.n}</td><td><b>${eur(v.s)}</b></td></tr>`).join('')}</tbody></table>`:'<p class="muted">Sin ventas.</p>'}</div>
  <div class="card"><h2>Cumplimiento más bajo</h2>${rank.length?`<ul class="list">${rank.map(([c,v])=>`<li>${whoH(c)}<span class="grow"></span>${meterH(v)}</li>`).join('')}</ul>`:'<p class="muted">Sin datos.</p>'}</div>
  <div class="card"><h2>Bonos activos</h2>${arr('vouchers').filter(vOk).length?`<ul class="list">${arr('vouchers').filter(vOk).slice(0,6).map(v=>`<li>${whoH(S.clients[v.clientId],v.name)}<span class="grow"></span><span class="pill y">${v.total-v.used} de ${v.total}</span></li>`).join('')}</ul>`:'<p class="muted">Sin bonos activos.</p>'}</div></div>`;
};
V['negocio-comprobantes']=()=>`<div class="head"><h1>Comprobantes de pago</h1><div class="row"><button data-act="genFees">Generar cuotas del mes</button><button class="p" data-act="newPay">${I('plus')}Crear comprobante</button></div></div>`+payTable(arr('payments').sort((a,b)=>a.date<b.date?1:-1));
const prodCols=sub=>[
  {l:'Nombre',v:p=>`<b>${esc(p.name)}</b>`,s:p=>p.name},{l:'Descripción',v:p=>esc(p.desc||'')},
  ...(sub?[{l:'Frecuencia',v:p=>`<span class="pill">${esc(freqTxt(p))}</span>`},{l:'Prueba',v:p=>p.trial?esc(p.trial)+' días':'—'}]:[]),
  {l:'Precio',v:p=>`<b>${eur(p.price)}</b>`,s:p=>+p.price},{l:'IVA',v:p=>esc(p.tax??21)+' %'},{l:'Bono',v:p=>p.sessions?`<span class="pill y">${esc(p.sessions)} sesiones${sub?' / periodo':''}</span>`:'—'},
  {l:sub?'Suscritos':'Vendidos',v:p=>sub?new Set(arr('payments').filter(x=>x.productId===p.id).map(x=>x.clientId)).size:arr('payments').filter(x=>x.productId===p.id).length},
  {l:'',v:p=>`<button class="s" data-act="editProduct" data-id="${esc(p.id)}">Editar</button>`}];
const freqTxt=p=>{const n=+p.every||1,u=p.unit||({trimestral:'month',anual:'month'}[p.period]?'month':'month');const nn=p.every?n:{trimestral:3,anual:12}[p.period]||1;return 'Cada '+(nn>1?nn+' ':'')+(u==='week'?(nn>1?'semanas':'semana'):(nn>1?'meses':'mes'))};
V['negocio-suscripciones']=()=>`<div class="head"><h1>Planes de suscripción <sup>${arr('products').filter(p=>p.kind==='suscripcion').length}</sup></h1></div>`+table('sb',prodCols(true),arr('products').filter(p=>p.kind==='suscripcion'),{find:p=>p.name+' '+(p.desc||''),ph:'Buscar plan de suscripción',actions:`<button class="p" data-act="newProduct" data-k="suscripcion">${I('plus')}Crear plan de suscripción</button>`,empty:'Crea planes con cobro recurrente, periodo de prueba y sesiones incluidas.'});
V['negocio-productos']=()=>`<div class="head"><h1>Productos de pago único <sup>${arr('products').filter(p=>p.kind!=='suscripcion').length}</sup></h1></div>`+table('pr',prodCols(false),arr('products').filter(p=>p.kind!=='suscripcion'),{find:p=>p.name+' '+(p.desc||'')+' '+p.price,ph:'Busca productos por nombre, descripción o precio',actions:`<button class="p" data-act="newProduct" data-k="unico">${I('plus')}Crear producto de pago único</button>`,empty:'Crea bonos de sesiones y servicios sueltos.'});
const cpTxt=c=>c.ctype==='fixed'?eur(c.off):c.off+' %';const cpDur=c=>c.dur==='forever'?'Para siempre':c.dur==='repeating'?`${c.months} meses`:'Una vez';
const cpValid=c=>(!c.until||c.until>=today())&&(!c.max||(c.used||0)<c.max);
V['negocio-cupones']=()=>`<div class="head"><h1>Cupones <sup>${arr('coupons').length}</sup></h1></div>`+table('cp',[
  {l:'Código',v:c=>`<b>${esc(c.code)}</b>`,s:c=>c.code},{l:'Descuento',v:c=>`<span class="pill y">${cpTxt(c)}</span>`},{l:'Duración',v:c=>esc(cpDur(c))},
  {l:'Canjes',v:c=>`${c.used||0}${c.max?' / '+esc(c.max):''}`,s:c=>c.used||0},{l:'Válido hasta',v:c=>c.until?fdy(c.until):'Sin fecha'},
  {l:'Estado',v:c=>cpValid(c)?'<span class="pill ok">Activo</span>':'<span class="pill bad">Caducado</span>'},{l:'',v:c=>`<button class="s" data-act="editCoupon" data-id="${esc(c.id)}">Editar</button>`}
],arr('coupons'),{find:c=>c.code,ph:'Buscar cupón',actions:`<button class="p" data-act="newCoupon">${I('plus')}Crear cupón</button>`,empty:'Crea cupones de descuento para tus planes y productos.'});
function couponForm(c){const isNew=!c;c=c||{id:uid(),ctype:'percent',off:10,dur:'once',used:0};
  form(isNew?'Crear cupón':'Editar cupón',`${fld('code','Código',c.code,'text','required pattern="[A-Za-z0-9_-]+" title="Solo letras, números, guiones" placeholder="Ej.: BLACKFRIDAY"')}<div class="f2">${sel('ctype','Tipo de descuento',c.ctype,[['percent','Porcentaje'],['fixed','Importe fijo (€)']])}${fld('off','Descuento',c.off,'number','min="0" step="0.01" required')}${sel('dur','Duración en suscripciones',c.dur,[['once','Una vez'],['repeating','Varios meses'],['forever','Para siempre']])}${fld('months','Número de meses',c.months||3,'number','min="1"')}${fld('max','Máximo de canjes <small>(vacío = sin límite)</small>',c.max,'number','min="1"')}${fld('until','Canjeable hasta',c.until,'date')}</div>`,
  f=>{const code=f.code.trim().toUpperCase();if(arr('coupons').some(x=>x.code===code&&x.id!==c.id)){toast('Ese código ya existe');return false}put('coupons',{...c,...f,code,off:num(f.off)||0,months:num(f.months),max:num(f.max)});toast('Cupón guardado')},{del:isNew?null:()=>del('coupons',c.id,'Cupón')})}
V['negocio-bonos']=()=>{const vs=arr('vouchers');return `<div class="head"><h1>Bonos de clientes <sup>${vs.length}</sup></h1></div>`+(vs.length?`<div class="grid g3">${vs.sort((a,b)=>(b.total-b.used)-(a.total-a.used)).map(v=>`<div><div class="muted" style="margin-bottom:6px">${esc(cname(v.clientId))}</div>${voucherCard(v)}</div>`).join('')}</div>`:'<p class="muted">Los bonos aparecen al asignar a un cliente un producto con sesiones incluidas.</p>')};

/* ---- marketing ---- */
const LST=[['nuevo','Nuevo'],['contactado','Contactado'],['prueba','Sesión de prueba'],['ganado','Cliente'],['perdido','Perdido']];
function leadsTable(ls){return table('ld',[
  {l:'Nombre',v:l=>whoH(null,l.email).replace('<b>—</b>','<b>'+esc(l.name)+'</b>'),s:l=>l.name},{l:'Teléfono',v:l=>esc(l.phone||'—')},{l:'Origen',v:l=>esc(l.source||'—')},{l:'Interés',v:l=>esc(S.products[l.productId]?.name||'—')},
  {l:'Estado',v:l=>`<span class="pill ${l.status==='ganado'?'ok':l.status==='perdido'?'bad':l.status==='nuevo'?'y':''}">${esc((LST.find(x=>x[0]===l.status)||LST[0])[1])}</span>`,s:l=>LST.findIndex(x=>x[0]===l.status)},
  {l:'Alta',v:l=>fd(l.date),s:l=>l.date},
  {l:'',v:l=>`<div class="row"><button class="s" data-act="editLead" data-id="${esc(l.id)}">Editar</button>${l.status!=='ganado'?`<button class="s y" data-act="convertLead" data-id="${esc(l.id)}">Pasar a cliente</button>`:''}</div>`}
],ls,{find:l=>l.name+' '+(l.email||'')+' '+(l.source||''),ph:'Busca por nombre',actions:`<button class="p" data-act="newLead">${I('plus')}Añadir lead</button>`,empty:'Sin leads. Añade aquí a las personas interesadas en tus servicios.'})}
V['marketing-leads']=()=>{const ls=arr('leads');const cnt=k=>ls.filter(l=>l.status===k).length;return `<div class="head"><h1>Leads <sup>${ls.length}</sup></h1></div>
  <div class="grid g4" style="margin-bottom:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr))">${LST.map(([k,l])=>`<div class="card kpi ${k==='ganado'?'y':''}"><b>${cnt(k)}</b><span>${l}</span></div>`).join('')}</div>
  <div class="card f" style="margin-bottom:16px"><b>Conversión</b> <span class="muted">${ls.length?Math.round(cnt('ganado')/ls.length*100):0} % de los leads se han convertido en clientes.</span></div>${leadsTable(ls)}`};

/* ================= formularios (diálogo) ================= */
const dlg=$('#dlg'),dlgf=$('#dlgf');let onSave=null;
function form(title,html,save,o={}){
  dlgf.innerHTML=`<h2>${title}<button type="button" class="g ic" data-close aria-label="Cerrar">✕</button></h2>${html}<div class="row" style="justify-content:space-between"><div>${o.del?`<button type="button" class="g" data-dlgdel>${I('trash')}Eliminar</button>`:''}${o.extra||''}</div><div class="row">${o.ok==='Cerrar'?'':'<button type="button" data-close>Cancelar</button>'}<button class="p" type="submit">${o.ok||'Guardar'}</button></div></div>`;
  onSave=save;dlgf._del=o.del;dlgf._x=o.onx;dlg.showModal();const f=dlgf.querySelector('input:not([type=radio]):not([type=hidden]),select,textarea');f&&f.focus();o.init&&o.init();
}
dlgf.addEventListener('submit',e=>{e.preventDefault();const fdt=new FormData(dlgf);const o={};for(const[k,v]of fdt){if(k in o)o[k]=[].concat(o[k],v);else o[k]=v}if(onSave&&onSave(o,fdt)!==false)dlg.close()});
dlgf.addEventListener('click',e=>{if(e.target.closest('[data-close]'))dlg.close();if(e.target.closest('[data-dlgdel]')){dlg.close();dlgf._del&&dlgf._del()}const x=e.target.closest('[data-dx]');if(x&&dlgf._x)dlgf._x(x.dataset.dx,x)});
const fld=(n,l,v='',t='text',x='')=>`<label>${l}<input id="f-${n}" name="${n}" type="${t}" value="${esc(v??'')}" ${x}></label>`;
const sel=(n,l,v,opts,x='')=>`<label>${l}<select id="f-${n}" name="${n}" ${x}>${opts.map(o=>{const[val,lab]=Array.isArray(o)?o:[o,o];return `<option value="${esc(val)}" ${String(val)===String(v??'')?'selected':''}>${esc(lab)}</option>`}).join('')}</select></label>`;
const ta=(n,l,v='',x='')=>`<label>${l}<textarea id="f-${n}" name="${n}" ${x}>${esc(v||'')}</textarea></label>`;
const clientOpts=()=>arr('clients').filter(c=>c.status!=='archivado').sort((a,b)=>a.name.localeCompare(b.name)).map(c=>[c.id,c.name]);
const need=()=>{if(!arr('clients').length){toast('Primero añade un cliente');return false}return true};

function clientForm(c){
  const isNew=!c;c=c||{id:uid(),status:'activo',start:today(),metrics:[],checkins:[],tags:[]};
  form(isNew?'Nuevo cliente':'Editar cliente',`<div class="f2">${fld('name','Nombre completo',c.name,'text','required')}${fld('email','Email',c.email,'email')}${fld('phone','Teléfono',c.phone,'tel')}
  ${sel('goal','Objetivo',c.goal||'Perder grasa',['Perder grasa','Ganar músculo','Rendimiento','Salud general','Recomposición','Rehabilitación'])}${sel('sex','Sexo',c.sex||'',[['','—'],['m','Mujer'],['h','Hombre']])}${fld('birth','Fecha de nacimiento',c.birth,'date')}${fld('age','Edad',c.age,'number','min="10" max="100"')}${fld('height','Altura (cm)',c.height,'number')}
  ${fld('start','Fecha de alta',c.start,'date')}${sel('status','Estado',c.status||'activo',[['activo','Activo'],['pausado','Pausado'],['archivado','Archivado']])}${sel('coachId','Profesional',c.coachId||'',[['','Yo'],...arr('team').map(t=>[t.id,t.name])])}${fld('fee','Cuota mensual (€)',c.fee,'number','min="0" step="0.01"')}</div>
  ${fld('tags','Etiquetas <small>separadas por comas</small>',(c.tags||[]).join(', '))}
  <div class="f2">${ta('allergies','Alergias e intolerancias',c.allergies)}${ta('clinical','Lesiones y datos clínicos',c.clinical)}</div>${ta('notes','Observaciones',c.notes)}`,
  f=>{if(!f.name.trim())return false;const n={...c,...f,name:f.name.trim(),age:num(f.age),height:num(f.height),fee:num(f.fee),tags:f.tags.split(',').map(s=>s.trim()).filter(Boolean)};if(n.birth&&!n.age){n.age=Math.floor(daysBetween(n.birth,today())/365.25)}put('clients',n);const added=n.tags.filter(x=>!(c.tags||[]).includes(x));if(added.length)runTagAuto(n,added);if(isNew)location.hash='cliente-'+n.id+'-plan';toast(added.some(x=>autoTxt(tagRec(x)).length)?'Cliente guardado · automatizaciones de etiqueta aplicadas':'Cliente guardado')},
  {del:isNew?null:()=>{del('clients',c.id,'Cliente');location.hash='clientes'}});
}
function ctFields(o,f){if(f.type==='cardio'){o.text=f.ctext||'';o.dist=num(f.cdist);o.mins=num(f.cmin)}if(f.type==='recordatorio'){o.text=f.rtext||'';o.time=f.rtime||''}}
const cardioTxt=t=>[t.dist!=null&&t.dist!==''?String(t.dist).replace('.',',')+' km':'',t.mins?t.mins+' min':''].filter(Boolean).join(' · ');
function taskForm(clientId,date,t){
  const isNew=!t;t=t||{id:uid(),clientId,date:date||today(),type:'workout'};
  const wks=arr('workouts');
  form(isNew?'Nueva tarea':'Editar tarea',`<div class="f2">${sel('type','Tipo de tarea',t.type,Object.entries(TT).map(([k,[l]])=>[k,l]))}${fld('date','Fecha',t.date,'date','required')}</div>
  <div data-ty="workout">${wks.length?sel('wid','Workout',t.wid||'',[['','Elige un workout…'],...wks.map(w=>[w.id,w.name])]):'<p class="note">No tienes workouts. Puedes escribir un título y añadir ejercicios después en Biblioteca.</p>'}</div>
  <div data-ty="habito">${sel('habId','Hábito o cardio',t.habId||'',allHab().map(h=>[h.id,h.name]))}</div>
  <div data-ty="mensaje">${ta('msg','Mensaje para el cliente',t.msg)}</div>
  <div data-ty="nutri">${arr('plans').length?sel('planId','Plan nutricional',t.planId||'',arr('plans').map(x=>[x.id,x.name])):'<p class="note">Crea primero un plan nutricional.</p>'}</div>
  <div data-ty="cardio"><div class="f2">${fld('cdist','Distancia objetivo (km)',t.dist??'','number','step="0.1" min="0"')}${fld('cmin','Duración objetivo (min)',t.mins??'','number','min="0"')}</div>${ta('ctext','Indicaciones',t.type==='cardio'?t.text:'','placeholder="Ej: rodaje suave en zona 2"')}</div>
  <div data-ty="recordatorio">${fld('rtime','Hora',t.time||'09:00','time')}${ta('rtext','Descripción',t.type==='recordatorio'?t.text:'')}</div>
  ${fld('title','Título <small>opcional, si lo dejas vacío se usa el nombre</small>',isNew?'':t.title)}
  ${isNew?`<div class="f2">${sel('rep','Repetir',"no",[['no','No repetir'],['d','Cada día'],['w','Cada semana']])}${fld('times','Número de veces','1','number','min="1" max="60"')}</div>`:''}`,
  f=>{
    const n=isNew?Math.max(1,Math.min(60,+f.times||1)):1;const w=S.workouts[f.wid];const h=allHab().find(x=>x.id===f.habId);
    const title=f.title.trim()||(f.type==='workout'?w?.name||'Entreno':f.type==='habito'?h?.name||'Hábito':f.type==='nutri'?S.plans[f.planId]?.name||'Plan nutricional':TT[f.type][0]);
    for(let i=0;i<n;i++){const d=f.rep==='d'?addD(f.date,i):f.rep==='w'?addD(f.date,i*7):f.date;
      const o={...t,id:i?uid():t.id,type:f.type,date:d,title,wid:f.type==='workout'?f.wid:'',habId:f.type==='habito'?f.habId:'',msg:f.type==='mensaje'?f.msg:'',planId:f.type==='nutri'?f.planId:''};
      if(f.type==='workout'&&w&&(isNew||t.wid!==f.wid)){o.items=JSON.parse(JSON.stringify(w.items||[]));o.wtype=w.wtype||'standard';o.text=w.text||''}
      ctFields(o,f);
      put('tasks',o,i<n-1)}
    toast(n>1?n+' tareas creadas':'Tarea guardada')},
  {del:isNew?null:()=>del('tasks',t.id,'Tarea'),init:()=>{const s=$('#f-type');const up=()=>dlgf.querySelectorAll('[data-ty]').forEach(x=>x.hidden=x.dataset.ty!==s.value);s.addEventListener('change',up);up()}});
}
const RST=[['completed','Completado','ok'],['partial','Parcialmente completado','y'],['missed','No realizado','bad']];
function taskRows(t,edit){let n=0;return (t.items||[]).map((it,i)=>it.kind==='block'?`<tr><td colspan="5" style="background:var(--blk);color:#fff;font-weight:700;border-radius:6px">${esc(it.title||'Bloque')}</td></tr>`:it.kind==='rest'?`<tr><td colspan="5" class="muted">${I('clock','style="width:16px;height:16px;vertical-align:-3px"')} Descansa durante ${esc(it.secs)}</td></tr>`:`<tr><td>${it.ss?'<span class="pill y">SS</span>':++n}</td><td><b>${esc(exName(it.ex))}</b></td><td>${esc(it.sets)} × ${esc(it.reps)}</td><td>${esc(it.rest||'')}</td><td>${edit?`<input name="load${i}" inputmode="decimal" value="${esc(num(it.load)??'')}" aria-label="Carga de ${esc(exName(it.ex))}" style="max-width:110px">`:`<b>${esc(t.loads?.[i]||it.load||'—')}</b>`}</td></tr>`).join('')}
const pace=r=>{const s=Math.round(r.mins*60/r.dist);return Math.floor(s/60)+':'+pad(s%60)};
function completeTask(t){
  const w=t.type==='workout',simple=w&&t.wtype==='simple';
  const extra=t.type==='cardio'?`<div class="card f">${t.text?`<span style="white-space:pre-wrap">${esc(t.text)}</span>`:''}<span>Objetivo: <b>${esc(cardioTxt(t)||'libre')}</b></span>${t.res?`<span>Resultado: <b>${esc(cardioTxt(t.res))}</b>${t.res.dist&&t.res.mins?' · ritmo '+pace(t.res)+' /km':''}</span>`:''}</div>`:t.type==='recordatorio'?`<div class="card f"><b>${esc(t.time||'')}</b><span style="white-space:pre-wrap">${esc(t.text||'')}</span></div>`:t.type==='nutri'&&S.plans[t.planId]?planView(S.plans[t.planId]):t.type==='mensaje'?`<div class="card f" style="white-space:pre-wrap">${esc(t.msg||'')}</div>`:simple?`<div class="card f" style="white-space:pre-wrap">${esc(t.text||'')}</div>`:'';
  const tbl=edit=>w&&!simple?((t.items||[]).length?`<div class="scroll"><table><thead><tr><th></th><th>Ejercicio</th><th>Series × reps</th><th>Descanso</th><th>${edit?'Carga real (kg)':'Carga'}</th></tr></thead><tbody>${taskRows(t,edit)}</tbody></table></div>`:'<p class="muted">Este entreno no tiene ejercicios.</p>'):'';
  if(t.done){const r=RST.find(x=>x[0]===(t.result||'completed'));form('Tarea completada',`<p><b>${esc(t.title)}</b> · ${fdy(t.date)}</p><div class="row"><span class="pill ${r[2]}">${r[1]}</span><span class="muted">${esc(t.doneAt||'')}${t.rpe?' · RPE '+esc(t.rpe):''}</span></div>${t.note?`<p style="white-space:pre-wrap">${esc(t.note)}</p>`:''}${extra}${tbl(false)}`,()=>{put('tasks',{...t,done:false,doneAt:'',rpe:'',result:''});toast('Marcada como pendiente')},{ok:'Marcar como pendiente',extra:`<button type="button" data-dx="edit">${I('edit')}Editar</button>`,onx:()=>{dlg.close();taskForm(t.clientId,t.date,t)}});return}
  form(esc(t.title),`<p class="muted" style="margin:0">${TT[t.type]?.[0]} · ${fdy(t.date)}${t.programName?' · '+esc(t.programName):''}</p>${extra}${tbl(true)}
  ${w?`<div class="f2">${sel('result','Resultado','completed',RST.map(([k,l])=>[k,l]))}${sel('rpe','Esfuerzo percibido (RPE 1-10)','7',[1,2,3,4,5,6,7,8,9,10].map(String))}</div>`:''}
  ${ta('note','Comentario <small>opcional</small>',t.note)}`,
  f=>{const loads=w?(t.items||[]).map((_,i)=>f['load'+i]||''):[];put('tasks',{...t,done:f.result!=='missed',result:w?f.result:'completed',doneAt:nowStamp(),rpe:w&&f.result!=='missed'?f.rpe:'',loads,note:f.note});toast(f.result==='missed'?'Marcada como no realizada':'Tarea completada')},
  {ok:'Guardar resultado',del:()=>del('tasks',t.id,'Tarea'),extra:`<button type="button" data-dx="edit">${I('edit')}Editar</button>`,onx:()=>{dlg.close();taskForm(t.clientId,t.date,t)}});
}
function placeProgram(p,cid,start,depth=0){
  const W=progWeeks(p);let n=0;let firstPlan=null;
  W.forEach((w,wi)=>w.days.forEach((d,di)=>d.forEach(t=>{const date=addD(start,wi*7+di);
    const o={id:uid(),clientId:cid,type:t.type,date,title:ptLabel(t),programId:p.id,programName:p.name+' · semana '+(wi+1)};
    if(t.type==='workout'){o.items=JSON.parse(JSON.stringify(t.items||[]));o.wtype=t.wtype||'standard';o.text=t.text||'';o.wid=t.wid||''}
    if(t.type==='habito')o.habId=t.habId;if(t.type==='mensaje')o.msg=t.msg;if(t.type==='nutri'){o.planId=t.planId;firstPlan=firstPlan||t.planId}
    if(t.type==='cardio'){o.text=t.text||'';o.dist=t.dist;o.mins=t.mins}if(t.type==='recordatorio'){o.text=t.text||'';o.time=t.time||''}
    put('tasks',o,true);n++})));
  const end=addD(start,W.length*7);const c=S.clients[cid];
  if(c){const u={...c};if(firstPlan)u.nutritionId=firstPlan;if(p.archiveEnd&&!(p.nextProgram&&S.programs[p.nextProgram]&&depth<4))u.archiveOn=end;if(firstPlan||u.archiveOn!==c.archiveOn)put('clients',u,true)}
  const nx=p.nextProgram&&S.programs[p.nextProgram];if(nx&&depth<4){if(p.archiveEnd)S.programs[nx.id]&&(n+=placeProgram({...nx,archiveEnd:true},cid,end,depth+1));else n+=placeProgram(nx,cid,end,depth+1)}
  return n;
}
function assignProgram(ids,groupId){
  if(!arr('programs').length){toast('Crea antes un programa en Librería');return}
  const p0=arr('programs')[0];
  form(ids.length>1?`Asignar programa a ${ids.length} clientes`:'Asignar programa',`${sel('pid','Programa',p0.id,arr('programs').map(p=>[p.id,p.name+' · '+progWeeks(p).length+' semanas']))}${fld('start','Fecha de inicio (día 1)',addD(today(),1),'date','required')}<p class="hint" id="pinfo"></p>`,
  f=>{const p=S.programs[f.pid];let n=0;ids.forEach(cid=>{n+=placeProgram(p,cid,f.start)});if(groupId){const g=S.groups[groupId];put('groups',{...g,programs:[...(g.programs||[]),{pid:p.id,start:f.start}]},true)}render();toast(n+' tareas asignadas')},
  {ok:'Asignar',init:()=>{const up=()=>{const p=S.programs[$('#f-pid').value];const nx=p.nextProgram&&S.programs[p.nextProgram];$('#pinfo').textContent=`${progTasks(p)} tareas en ${progWeeks(p).length} semanas.`+(nx?` Al terminar empieza «${nx.name}».`:'')+(p.archiveEnd?' El cliente se archiva al terminar.':'')};$('#f-pid').addEventListener('change',up);up()}});
}
function sessionForm(s,preClient,preDate,pre){
  if(!need())return;const isNew=!s;const st0=arr('stypes')[0];
  s=s||{id:uid(),participants:preClient?[preClient]:[],date:preDate||today(),time:'10:00',dur:st0?.dur||60,mode:'Presencial',stypeId:st0?.id||'',...(pre||{})};
  const ps=parts(s);
  form(isNew?'Nueva sesión':'Editar sesión',`<div class="f2">${sel('stypeId','Tipo de sesión',s.stypeId,[['','Sin tipo'],...arr('stypes').map(t=>[t.id,t.name])])}${sel('mode','Modo',s.mode||'Presencial',['Presencial','Online'])}${fld('date','Fecha',s.date,'date','required')}${fld('time','Hora',s.time,'time','required')}${fld('dur','Duración (min)',s.dur,'number','min="5"')}${sel('done','Estado',s.done?'1':'',[['','Programada'],['1','Realizada']])}</div>
  <fieldset style="border:1px solid var(--line);border-radius:12px;padding:10px 12px;max-height:200px;overflow:auto"><legend style="font-weight:600;font-size:14px;padding:0 6px">Participantes</legend>${clientOpts().map(([id,n])=>`<label style="display:flex;gap:10px;align-items:center;font-weight:500;min-height:36px"><input type="checkbox" name="p" value="${esc(id)}" ${ps.includes(id)?'checked':''} style="width:20px;min-height:20px">${esc(n)}</label>`).join('')}</fieldset>
  ${isNew?`<label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="checkbox" name="voucher" value="1" style="width:20px;min-height:20px">Descontar una sesión del bono de cada participante</label><div class="f2">${fld('rep','Repetir semanalmente (nº de semanas)','1','number','min="1" max="26"')}</div>`:''}${fld('note','Nota',s.note||'')}`,
  f=>{const p=[].concat(f.p||[]);const n=+f.rep||1;
    for(let i=0;i<n;i++)put('sessions',{...s,stypeId:f.stypeId,mode:f.mode,time:f.time,note:f.note,id:i?uid():s.id,date:addD(f.date,i*7),dur:num(f.dur)||60,done:!!f.done,participants:p,clientId:null},i<n-1);
    if(f.voucher){let used=0;p.forEach(cid=>{const v=arr('vouchers').find(v=>v.clientId===cid&&vOk(v));if(v){put('vouchers',{...v,used:v.used+1,log:vLog(v,'Sesión del '+fd(f.date))},true);used++}});render();toast(used?`Sesión guardada · ${used} bonos descontados`:'Sesión guardada · ningún participante tenía bono')}
    else toast(n>1?n+' sesiones creadas':'Sesión guardada')},
  {del:isNew?null:()=>del('sessions',s.id,'Sesión')});
}
function stypeForm(t){
  const isNew=!t;t=t||{id:uid(),color:SCOL[0],capacity:1,dur:60};
  const prev=()=>{const n=$('#f-name')?.value||'Título de la sesión';const c=dlgf.querySelector('[name=color]:checked')?.value||t.color;const cap=$('#f-capacity')?.value||1;const p=$('#pv');if(p)p.innerHTML=`<div class="row"><span class="dot" style="background:${esc(c)};width:14px;height:14px"></span><b>${esc(n)}</b></div><div class="row" style="margin-top:6px"><span class="pill" style="background:${esc(c)};border-color:${esc(c)};color:${c==='#ffd400'||c==='#b89b6a'?'#121212':'#fff'}">${esc(n)}</span><span class="pill k">Presencial</span><span class="pill">Recurrente</span></div><p class="muted" style="margin:6px 0 0">10:00 - 11:00 · 0/${esc(cap)} plazas</p>`};
  form(isNew?'Nuevo tipo de sesión':'Editar tipo de sesión',`<p class="muted" style="margin:0">Personaliza y ordena tus sesiones, horarios y bonos.</p>${fld('name','Nombre del tipo de sesión <small>visible para tus clientes</small>',t.name,'text','required placeholder="Ej.: Entrenamiento personal"')}
  <div><b style="font-size:14px">Color</b><div class="colors" style="margin-top:8px">${SCOL.map(c=>`<label><input type="radio" name="color" value="${c}" ${c===t.color?'checked':''} aria-label="Color ${c}"><span style="background:${c}"></span></label>`).join('')}</div></div>
  <div class="f2">${fld('capacity','Plazas',t.capacity,'number','min="1" max="200"')}${fld('dur','Duración (min)',t.dur,'number','min="5"')}${fld('price','Precio por sesión (€)',t.price,'number','min="0" step="0.01"')}</div><div><b style="font-size:14px">Vista previa</b><div class="prev" id="pv" style="margin-top:6px"></div></div>`,
  f=>{put('stypes',{...t,...f,capacity:num(f.capacity)||1,dur:num(f.dur)||60,price:num(f.price)});toast('Tipo de sesión guardado')},
  {del:isNew?null:()=>del('stypes',t.id,'Tipo de sesión'),init:()=>{prev();dlgf.addEventListener('input',prev);dlgf.addEventListener('change',prev)}});
}
function payForm(p,pre){
  if(!need())return;const isNew=!p;const c0=pre||clientOpts()[0][0];
  p=p||{id:uid(),clientId:c0,date:today(),amount:S.clients[c0]?.fee||'',concept:'Cuota mensual',paid:false,method:'Transferencia'};
  form(isNew?'Nuevo comprobante':'Editar comprobante',`<div class="f2">${sel('clientId','Cliente',p.clientId,clientOpts())}${fld('concept','Concepto',p.concept,'text','required')}${fld('amount','Importe (€)',p.amount,'number','min="0" step="0.01" required')}${fld('discount','Descuento (€)',p.discount,'number','min="0" step="0.01"')}${fld('date','Fecha',p.date,'date','required')}${sel('method','Método',p.method,['Transferencia','Bizum','Tarjeta','Efectivo','Domiciliación'])}${sel('paid','Estado',p.paid?'1':'',[['','Pendiente'],['1','Cobrado']])}</div>`,
  f=>{put('payments',{...p,...f,amount:num(f.amount)||0,discount:num(f.discount),paid:!!f.paid});toast('Comprobante guardado')},{del:isNew?null:()=>del('payments',p.id,'Comprobante')});
}
function productForm(p,kind){
  const isNew=!p;p=p||{id:uid(),kind:kind||'unico',tax:21,every:1,unit:'month',sessions:0,visible:true};const sub=p.kind==='suscripcion';
  form(isNew?(sub?'Crear plan de suscripción':'Crear producto de pago único'):'Editar '+(sub?'plan de suscripción':'producto'),`${fld('name','Nombre <small>visible para clientes</small>',p.name,'text','required placeholder="'+(sub?'Ej.: Plan online mensual':'Ej.: Bono 10 sesiones')+'"')}${ta('desc','Descripción',p.desc)}
  <div class="f2">${fld('price','Precio (€) <small>impuestos incluidos</small>',p.price,'number','min="0" step="0.01" required')}${sel('tax','IVA incluido',p.tax,[[21,'IVA 21 %'],[10,'IVA 10 %'],[4,'IVA 4 %'],[0,'Exento']])}
  ${sub?`${fld('every','Cobrar cada',p.every||1,'number','min="1" max="12"')}${sel('unit','Periodo',p.unit||'month',[['week','Semanas'],['month','Meses']])}${fld('trial','Periodo de prueba (días)',p.trial,'number','min="0"')}${fld('setup','Cuota de alta (€) <small>se suma al primer pago</small>',p.setup,'number','min="0" step="0.01"')}`:''}
  ${fld('sessions',sub?'Sesiones incluidas por periodo':'Sesiones incluidas (bono)',p.sessions,'number','min="0" max="100"')}${sel('stypeId','Tipo de sesión del bono',p.stypeId||'',[['','Cualquiera'],...arr('stypes').map(t=>[t.id,t.name])])}</div>
  <h3 style="margin:6px 0 0">Automatizaciones</h3>${sel('programId','Al comprar, asignar el programa',p.programId||'',[['','Ninguno'],...arr('programs').map(x=>[x.id,x.name])])}${sel('tag','Al comprar, añadir la etiqueta',p.tag||'',[['','Ninguna'],...tagNames().map(x=>[x,x])])}
  <label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="checkbox" name="visible" value="1" ${p.visible!==false?'checked':''} style="width:20px;min-height:20px">Visible para todos los clientes en la tienda de su app</label>`,
  f=>{put('products',{...p,...f,price:num(f.price)||0,tax:num(f.tax)??21,sessions:num(f.sessions)||0,every:num(f.every)||1,trial:num(f.trial),setup:num(f.setup),visible:!!f.visible});toast(sub?'Plan de suscripción guardado':'Producto guardado')},{del:isNew?null:()=>del('products',p.id,'Producto')});
}
function sellForm(cid){
  if(!arr('products').length){toast('Crea antes un producto en Negocio');return}
  const cps=arr('coupons').filter(cpValid);
  form('Asignar plan o producto',`${sel('pid','Plan o producto',arr('products')[0].id,arr('products').map(p=>[p.id,(p.kind==='suscripcion'?'Suscripción · ':'')+p.name+' · '+eur(p.price)]))}<div class="f2">${fld('date','Fecha de inicio',today(),'date')}${sel('paid','Estado del primer pago',"1",[['1','Pagado'],['','Pendiente']])}${sel('method','Método','Tarjeta',['Transferencia','Bizum','Tarjeta','Efectivo','Domiciliación'])}${sel('coupon','Cupón',"",[['','Sin cupón'],...cps.map(c=>[c.id,c.code+' · '+cpTxt(c)])])}</div><p class="hint" id="sinfo"></p>`,
  f=>{const p=S.products[f.pid];const c=S.clients[cid];const cp=S.coupons[f.coupon];const sub=p.kind==='suscripcion';
    const disc=base=>cp?Math.min(base,cp.ctype==='fixed'?+cp.off:base*(+cp.off)/100):0;
    const start=sub&&p.trial?addD(f.date,+p.trial):f.date;const base=(+p.price||0)+(sub?+p.setup||0:0);const d=Math.round(disc(+p.price||0)*100)/100;
    put('payments',{id:uid(),clientId:cid,productId:p.id,concept:p.name+(sub&&p.setup?' + alta':''),amount:Math.max(0,base-d),discount:d||null,coupon:cp?.code||'',date:start,paid:!!f.paid&&!(sub&&p.trial),method:f.method},true);
    if(cp)put('coupons',{...cp,used:(cp.used||0)+1},true);
    if(sub){const u={...c,subId:p.id,subStart:start,subCoupon:cp&&cp.dur!=='once'?cp.id:'',subCouponLeft:cp&&cp.dur==='repeating'?(+cp.months||1)-1:null};if(!c.fee)u.fee=p.price;put('clients',u,true)}
    if(p.sessions)put('vouchers',{id:uid(),clientId:cid,productId:p.id,name:p.name,total:p.sessions,used:0,date:f.date},true);
    if(p.programId&&S.programs[p.programId])placeProgram(S.programs[p.programId],cid,addD(f.date,1));
    if(p.tag&&!(S.clients[cid].tags||[]).includes(p.tag)){const cc=S.clients[cid];put('clients',{...cc,tags:[...(cc.tags||[]),p.tag]},true);runTagAuto(cc,[p.tag])}
    render();toast((sub?'Suscripción activada':'Producto asignado')+(p.sessions?' con bono de '+p.sessions+' sesiones':'')+(cp?' · cupón '+cp.code:''))},
  {ok:'Asignar',init:()=>{const up=()=>{const p=S.products[$('#f-pid').value];$('#sinfo').textContent=p.kind==='suscripcion'?`${freqTxt(p)}${p.trial?' · '+p.trial+' días de prueba':''}${p.setup?' · alta '+eur(p.setup):''}${p.programId&&S.programs[p.programId]?' · asigna «'+S.programs[p.programId].name+'»':''}`:(p.programId&&S.programs[p.programId]?'Asigna «'+S.programs[p.programId].name+'»':'')};$('#f-pid').addEventListener('change',up);up()}});
}
function recipeForm(r){
  const isNew=!r;r=r||{id:uid()};
  form(isNew?'Nueva receta':'Editar receta',`${fld('name','Nombre',r.name,'text','required')}<div class="f2">${fld('mins','Tiempo (min)',r.mins,'number')}${fld('kcal','Kcal por ración',r.kcal,'number')}${fld('p','Proteína (g)',r.p,'number')}${fld('c','Carbohidratos (g)',r.c,'number')}${fld('f','Grasas (g)',r.f,'number')}${fld('tags','Etiqueta',r.tags,'text','placeholder="Ej.: sin gluten"')}</div>${ta('ingredients','Ingredientes <small>uno por línea</small>',r.ingredients)}${ta('steps','Preparación',r.steps)}`,
  f=>{put('recipes',{...r,...f,mins:num(f.mins),kcal:num(f.kcal),p:num(f.p),c:num(f.c),f:num(f.f)});toast('Receta guardada')},{del:isNew?null:()=>del('recipes',r.id,'Receta')});
}
function leadForm(l){
  const isNew=!l;l=l||{id:uid(),status:'nuevo',date:today(),source:'Instagram'};
  form(isNew?'Nuevo lead':'Editar lead',`<div class="f2">${fld('name','Nombre',l.name,'text','required')}${fld('email','Email',l.email,'email')}${fld('phone','Teléfono',l.phone,'tel')}${sel('source','Origen',l.source,['Instagram','Web','Recomendación','Google','WhatsApp','Otro'])}${sel('status','Estado',l.status,LST)}${sel('productId','Interesado en',l.productId||'',[['','—'],...arr('products').map(p=>[p.id,p.name])])}</div>${ta('notes','Notas',l.notes)}`,
  f=>{put('leads',{...l,...f});toast('Lead guardado')},{del:isNew?null:()=>del('leads',l.id,'Lead')});
}

/* ================= acciones ================= */
const copy=async t=>{try{await navigator.clipboard.writeText(t);toast('Copiado al portapapeles')}catch(e){toast('No se pudo copiar')}};
const go=h=>{location.hash=h};
const apC=()=>S.clients[ap.cid];
const shareRes=(t,text)=>{const c=apC();arr('groups').filter(g=>(g.members||[]).includes(c.id)).forEach(g=>put('groups',{...g,posts:[...(g.posts||[]),{id:uid(),date:nowStamp(),text,author:c.id,type:'result'}]},true))};
const apGo=o=>{Object.assign(ap,o);ap.reset=true;render()};
const secsOf=v=>{v=String(v||'');const m=v.match(/(\d+):(\d+)/);if(m)return +m[1]*60+ +m[2];const n=parseFloat(v.replace(',','.'))||60;return /min|'/.test(v)?Math.round(n*60):Math.round(n)};
function thumb(file,max=720){return new Promise(res=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height));const cv=document.createElement('canvas');cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);res(cv.toDataURL('image/jpeg',.7))};im.onerror=()=>res(null);im.src=r.result};r.onerror=()=>res(null);r.readAsDataURL(file)})}
const qIn=(q,i)=>{const t=q.type||'long',n='a'+i,L=esc(q.q)+(q.req?' *':''),rq=q.req?'required':'';
   if(t==='short')return fld(n,L,'','text',rq);if(t==='number')return fld(n,L,'','number','step="any" '+rq);
   if(t==='single'||t==='yesno'||t==='scale'){const o=t==='yesno'?['Sí','No']:t==='scale'?['1','2','3','4','5']:(q.opts||[]);return `<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;font-size:14px;margin-bottom:6px">${L}</legend><div class="row">${o.map(x=>`<label style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="radio" name="${n}" value="${esc(x)}" ${rq} style="width:18px;min-height:18px">${esc(x)}</label>`).join('')}</div></fieldset>`}
   if(t==='multi')return `<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;font-size:14px;margin-bottom:6px">${L}</legend><div class="row">${(q.opts||[]).map(x=>`<label style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" name="${n}" value="${esc(x)}" style="width:18px;min-height:18px">${esc(x)}</label>`).join('')}</div></fieldset>`;
   if(t==='file')return fld(n,L+' <small>enlace al archivo</small>','','url','placeholder="https://" '+rq);return ta(n,L,'',rq)};
const A={
apTab:(_,k)=>apGo({tab:k,open:null,more:null}),apBack:()=>apGo({open:null,more:null}),apMore:(_,k)=>apGo({more:k,open:null}),
apOpen:id=>apGo({open:id,note:'',rpe:7,sets:null}),apDay:(_,k)=>{ap.day=k;render()},
apWk:(_,k)=>{ap.wk+=+k;ap.day=ap.wk?addD(mon(today()),ap.wk*7):today();render()},apPday:(_,k)=>{ap.pday=+k;render()},
apSet:(_,k)=>{const v=ap.sets.v[k]=ap.sets.v[k]||{};v.ok=!v.ok;render()},
apTool:(_,k)=>k==='rm'?rmUI():cronoUI('crono'),apRest:(_,k)=>{cronoUI('timer',secsOf(k));A.crGo()},apHist:(_,k)=>histUI(apC(),k),
ovClose:()=>ovClose(),crMode:(_,k)=>cronoUI(k),crReset:()=>cronoUI(crono.mode,crono.mode==='timer'?num($('#crl')?.value)||60:0),
crGo:()=>{const c=crono;if(!c)return;const b=$('#crgo');
  if(c.run){clearInterval(c.iv);c.run=false;b.innerHTML=I('play')+'Reanudar';return}
  if(!c.started){c.started=1;if(c.mode==='timer'){c.left=Math.max(1,num($('#crl')?.value)||c.left);$('#crck').textContent=mmss(c.left)}if(c.mode==='int'){c.work=Math.max(1,num($('#crw').value)||40);c.rest=Math.max(0,num($('#crr').value)||0);c.rounds=Math.max(1,num($('#crn').value)||1);c.left=5;$('#crck').textContent=mmss(5)}}
  if(c.mode==='timer'&&c.left<=0)return;c.run=true;b.innerHTML='Pausar';c.iv=setInterval(crTick,1000)},
rmCalc:()=>{const w=num($('#rmw').value),r=num($('#rmr').value);const o=$('#rmo');if(!w||!r||r<1||r>12){o.innerHTML='<p class="muted">Introduce un peso y entre 1 y 12 repeticiones.</p>';return}
  const rm=w/(1.0278-0.0278*r);const f=x=>(Math.round(x*2)/2).toLocaleString('es-ES');
  o.innerHTML=`<div class="card kpi" style="padding:12px;text-align:center"><b style="font-size:30px">${f(rm)} kg</b><span>1RM estimado</span></div><table><thead><tr><th>%</th><th>Peso</th><th>Reps aprox.</th></tr></thead><tbody>${[[100,1],[95,2],[90,4],[85,6],[80,8],[75,10],[70,12],[65,15],[60,20]].map(([p,n])=>`<tr><td>${p}%</td><td><b>${f(rm*p/100)} kg</b></td><td>${n}</td></tr>`).join('')}</tbody></table>`},
apFinish:id=>{const t=S.tasks[id];const v=ap.sets?.v||{};const loads=[];let tot=0,ok=0;
  (t.items||[]).forEach((it,i)=>{if(!isEx(it)){loads[i]='';return}const ns=Math.max(1,Math.min(12,num(it.sets)||1));let mx=null;for(let si=0;si<ns;si++){tot++;const x=v[i+'.'+si]||{};if(x.ok)ok++;const kg=num(x.kg??it.load);if(kg!=null&&(mx==null||kg>mx))mx=kg}loads[i]=mx==null?'':String(mx)});
  const res=ok===0||ok===tot?'completed':'partial';const rpe=document.querySelector('input[name=aprpe]:checked')?.value||ap.rpe||'7';
  const note=$('#apnote')?.value||ap.note||'';if($('#apshare')?.checked)shareRes(t,`${firstN(apC())} ha completado «${t.title}»${res==='partial'?' (parcial)':''} · RPE ${rpe}${note?'\n'+note:''}`);
  put('tasks',{...t,done:true,result:res,doneAt:nowStamp(),rpe,loads,sets:v,note,fromApp:true,seen:false});ap.open=null;ap.reset=true;render();toast(res==='partial'?'Entreno guardado como parcial':'¡Entreno completado!')},
apMiss:id=>{const t=S.tasks[id];put('tasks',{...t,done:false,result:'missed',doneAt:nowStamp(),rpe:'',note:$('#apnote')?.value||''});ap.open=null;ap.reset=true;render();toast('Marcado como no realizado')},
apUndo:id=>{const t=S.tasks[id];put('tasks',{...t,done:false,doneAt:'',rpe:'',result:''});toast('Tarea pendiente de nuevo')},
apDone:async id=>{const t=S.tasks[id];const c=apC();const note=$('#apnote')?.value||'';
  if(t.type==='metricas'){const m={date:today(),weight:num($('#apw').value),fat:num($('#apf').value),waist:num($('#apwa').value),hip:num($('#aphi').value)};if(m.weight==null&&m.fat==null&&m.waist==null){toast('Escribe al menos una medida');return}put('clients',{...c,metrics:[...(c.metrics||[]).filter(x=>x.date!==m.date),m]},true)}
  if(t.type==='foto'){const fs=[...($('#apph')?.files||[])].slice(0,3);if(!fs.length){toast('Elige al menos una foto');return}const th=(await Promise.all(fs.map(thumb))).filter(Boolean);put('clients',{...c,photos:[...(c.photos||[]),...th.map(src=>({date:today(),src}))].slice(-12)},true)}
  const o={...t,done:true,result:'completed',doneAt:nowStamp(),note,fromApp:true,seen:false};
  if(t.type==='cardio'){const r={dist:num($('#apcd').value),mins:num($('#apcm').value)};if(r.dist==null&&r.mins==null){toast('Escribe la distancia o el tiempo');return}o.res=r;o.rpe=document.querySelector('input[name=aprpe]:checked')?.value||'7';if($('#apshare')?.checked)shareRes(t,`${firstN(c)} ha completado el cardio «${t.title}»: ${cardioTxt(r)}${r.dist&&r.mins?' · ritmo '+pace(r)+' /km':''}`)}
  put('tasks',o,true);ap.open=null;ap.reset=true;render();toast(t.type==='mensaje'?'Mensaje leído':t.type==='cardio'?'Cardio guardado con éxito':'Tarea completada')},
apMeal:(_,k)=>{const c=apC();const key=ap.pday+'.'+k;const md={...(c.mealsDone||{})};const l=md[today()]||[];md[today()]=l.includes(key)?l.filter(x=>x!==key):[...l,key];Object.keys(md).filter(d=>d<addD(today(),-30)).forEach(d=>delete md[d]);put('clients',{...c,mealsDone:md})},
apPickPlan:id=>{put('clients',{...apC(),nutritionId:id});toast('Plan elegido')},
apCancel:id=>{const s=S.sessions[id];const c=apC();const cf=CFG();
  if((new Date(s.date+'T'+(s.time||'00:00'))-new Date())/36e5<(+cf.cancelHours||0)){toast(`Ya no se puede cancelar: el límite es ${cf.cancelHours} h antes`);return}
  const vid=s.voucherIds?.[c.id];const v=S.vouchers[vid];const until=+cf.recoveryDays?addD(today(),+cf.recoveryDays):'';
  form('¿Quieres cancelar la reserva?',`<p>${esc(sesName(s))} · ${DIA[pd(s.date).getDay()]} ${fd(s.date)} a las ${esc(s.time)}</p>${v?(cf.recovery?`<p class="note">${until?`Se generará un bono de recuperación válido hasta: <b>${fdy(until)}</b>`:'Se generará un bono de recuperación con validez ilimitada.'}</p>`:`<p class="note">La sesión se devolverá a tu bono «${esc(v.name)}».</p>`):''}`,()=>{
    const p=parts(s).filter(x=>x!==c.id);const vi={...(s.voucherIds||{})};delete vi[c.id];
    if(p.length)put('sessions',{...s,participants:p,clientId:null,voucherIds:vi},true);else del('sessions',id,'Reserva',true);
    if(v){if(cf.recovery){put('vouchers',{...v,log:vLog(v,'Reserva del '+fd(s.date)+' cancelada · se genera bono de recuperación')},true);put('vouchers',{id:uid(),clientId:c.id,name:'Recuperación · '+v.name,total:1,used:0,date:today(),until,recovery:true,log:[{date:nowStamp(),txt:'Generado al cancelar la reserva del '+fd(s.date)}]},true)}
      else put('vouchers',{...v,used:Math.max(0,v.used-1),log:vLog(v,'Devuelta la sesión del '+fd(s.date)+' por cancelación')},true)}
    render();toast('Reserva cancelada')},{ok:'Sí, cancelar'})},
apBook:(id,k)=>{const c=apC();const vs=arr('vouchers').filter(v=>v.clientId===c.id&&vOk(v));const[d,tm]=k.split('|');
  if(vs.length===1)return A.apBookV(id,k+'|'+vs[0].id);
  ovOpen([vs.length?'Elige tu bono':'Sin bonos disponibles',vs.length?`<p class="muted" style="margin:0">Reserva del ${DIA[pd(d).getDay()]} ${fd(d)} a las ${esc(tm)}. ¿Con qué bono la pagas?</p>${vs.map(v=>`<button class="tcard" data-act="apBookV" data-id="${esc(id)}" data-k="${esc(k+'|'+v.id)}"><span class="ti">${I('ticket')}</span><span class="grow"><b style="display:block">${esc(v.name)}</b><span class="muted" style="font-size:13px">Quedan ${v.total-v.used} de ${v.total}${v.until?' · hasta '+fd(v.until):''}</span></span></button>`).join('')}`
   :`<div class="card f"><b>No tienes bonos activos</b><span class="muted">Puedes comprar uno en la tienda o reservar igualmente y pagar la sesión a tu entrenador.</span></div><button class="p" data-act="apShop">Ir a la tienda</button><button data-act="apBookV" data-id="${esc(id)}" data-k="${esc(k+'|')}">Reservar sin bono</button>`])},
apBookV:(id,k)=>{const h=S.schedules[id];const c=apC();const[d,tm,vid]=k.split('|');const v=S.vouchers[vid];
  put('sessions',{id:uid(),date:d,time:tm,dur:h.dur||60,mode:h.mode,stypeId:h.stypeId,note:h.title,participants:[c.id],clientId:null,done:false,voucherIds:v?{[c.id]:v.id}:{}},true);
  if(v)put('vouchers',{...v,used:v.used+1,log:vLog(v,'Reserva '+fd(d)+' '+tm)},true);ovClose();render();toast(`Reservado ${fd(d)} a las ${tm}`+(v?' · 1 sesión descontada de «'+v.name+'»':''))},
apShop:()=>{ovClose();apGo({more:'tienda',open:null})},
apWelcome:()=>{ovClose();put('clients',{...apC(),welcomed:true})},
apEvent:(gid,eid)=>{const g=S.groups[gid];const e=(g?.events||[]).find(x=>x.id===eid);if(!e)return;ovOpen([esc(e.title),`<div class="card f"><span class="pill y" style="align-self:flex-start">${esc(g.name)}</span><b>${DIA[pd(e.date).getDay()]} ${fdy(e.date)}${e.time?' · '+esc(e.time):''}</b>${e.place?`<span>${I('flag','style="width:16px;height:16px;vertical-align:-3px"')} ${esc(e.place)}</span>`:''}<span style="white-space:pre-wrap">${esc(e.desc||'')}</span></div>`])},
apPhoto:(_,k)=>{const c=apC();const ph=(c.photos||[]).slice().reverse();let i=Math.max(0,ph.findIndex(x=>x.src.slice(-24)===k));
  const show=()=>ovOpen(['Foto de progreso',`<img src="${esc(ph[i].src)}" alt="Foto de progreso del ${fd(ph[i].date)}" style="width:100%;border-radius:12px"><div class="row" style="justify-content:space-between"><button class="s" data-act="apPhNav" data-k="-1" ${i?'':'disabled'}>${I('left')}Anterior</button><b>${fdy(ph[i].date)}</b><button class="s" data-act="apPhNav" data-k="1" ${i<ph.length-1?'':'disabled'}>Siguiente${I('right')}</button></div>`]);
  A.apPhNav=(_,d)=>{i=Math.min(ph.length-1,Math.max(0,i+ +d));show()};show()},
apGroupRes:id=>{const t=S.tasks[id];const c=apC();const mem=[...new Set(arr('groups').filter(g=>(g.members||[]).includes(c.id)).flatMap(g=>g.members||[]))];
  const rows=arr('tasks').filter(x=>mem.includes(x.clientId)&&x.done&&x.type==='workout'&&(x.wid&&x.wid===t.wid||x.title===t.title)).map(x=>({x,vol:(x.items||[]).reduce((a,it,i)=>a+(isEx(it)?(num(x.loads?.[i])||0)*(num(it.sets)||0)*repsN(it.reps):0),0)})).sort((a,b)=>b.vol-a.vol);
  ovOpen(['Resultados del grupo',`<p class="muted" style="margin:0">${esc(t.title)} · volumen total (series × reps × kg)</p>${rows.length?rows.map((r,i)=>`<div class="row" style="flex-wrap:nowrap;border-bottom:1px solid var(--line);padding:8px 0"><b style="width:24px">${i+1}</b><span class="av ${r.x.clientId===c.id?'y':''}" style="width:30px;height:30px;font-size:11px">${esc(ini(cname(r.x.clientId)))}</span><span class="grow"><b style="display:block">${esc(r.x.clientId===c.id?'Tú':firstN(S.clients[r.x.clientId]))}</b><span class="muted" style="font-size:12px">${fd(r.x.date)}${r.x.rpe?' · RPE '+esc(r.x.rpe):''}</span></span><b>${Math.round(r.vol).toLocaleString('es-ES')} kg</b></div>`).join(''):'<p class="muted">Aún no hay resultados.</p>'}`])},
apProfile:async()=>{const c=apC();const f=$('#apav')?.files?.[0];const av=f?await thumb(f,240):c.avatar;const em=$('#apem').value.trim();if(em&&!/^\S+@\S+\.\S+$/.test(em)){toast('Revisa el email');return}
  put('clients',{...c,email:em,phone:$('#apte').value.trim(),address:$('#apad').value.trim(),notif:$('#apno').value,avatar:av||''});toast('Perfil actualizado')},
apBuy:id=>{const p=S.products[id];const c=apC();const sub=p.kind==='suscripcion';put('payments',{id:uid(),clientId:c.id,productId:p.id,concept:p.name+(sub&&p.setup?' + alta':''),amount:(+p.price||0)+(sub?+p.setup||0:0),date:sub&&p.trial?addD(today(),+p.trial):today(),paid:false,method:'Tarjeta'},true);
  if(sub)put('clients',{...c,subId:p.id,subStart:today(),fee:c.fee||p.price},true);if(p.sessions)put('vouchers',{id:uid(),clientId:c.id,productId:p.id,name:p.name,total:p.sessions,used:0,date:today()},true);
  if(p.programId&&S.programs[p.programId])placeProgram(S.programs[p.programId],c.id,addD(today(),1));render();toast('Compra registrada · pago pendiente')},
apPost:id=>{const g=S.groups[id];const i=document.getElementById('apc-'+id);const t=i?.value.trim();if(!t)return;put('groups',{...g,posts:[...(g.posts||[]),{id:uid(),date:nowStamp(),text:t,author:ap.cid,seen:false}]});toast('Comentario publicado')},
col:()=>{ui.col=!ui.col;try{localStorage.setItem('fmp-col',ui.col?'1':'0')}catch(e){}render()},
newClient:()=>clientForm(),editClient:id=>clientForm(S.clients[id]),
newTask:id=>taskForm(id,today()),assignProg:id=>assignProgram([id]),
calM:(_,k)=>{ui.calM=+k===0?0:ui.calM+(+k);render()},calView:(_,k)=>{ui.calView=k;render()},per:(_,k)=>{ui.per=k;render()},
newSession:(id,k)=>sessionForm(null,id,k),editSession:id=>sessionForm(S.sessions[id]),sesDone:id=>put('sessions',{...S.sessions[id],done:true}),
wk:(_,k)=>{ui.week=+k===0?0:ui.week+(+k);render()},
newStype:()=>stypeForm(),editStype:id=>stypeForm(S.stypes[id]),delStype:id=>del('stypes',id,'Tipo de sesión'),
pay:id=>{const p=S.payments[id];put('payments',{...p,paid:true});toast('Marcado como cobrado',()=>put('payments',p))},
newPay:id=>payForm(null,id),editPay:id=>payForm(S.payments[id]),
genFees:()=>{const m=today().slice(0,7);let n=0;arr('clients').filter(c=>(!c.status||c.status==='activo')&&(c.fee||c.subId)).forEach(c=>{const p=S.products[c.subId];const concept=p?p.name:'Cuota mensual';if(p&&c.subStart&&c.subStart.slice(0,7)>m)return;if(arr('payments').some(x=>x.clientId===c.id&&(x.productId?x.productId===c.subId:x.concept===concept)&&x.date.slice(0,7)===m))return;
  let amount=p?+p.price:+c.fee;let disc=0;const cp=S.coupons[c.subCoupon];const u={...c};if(cp&&(cp.dur==='forever'||(u.subCouponLeft||0)>0)){disc=Math.min(amount,cp.ctype==='fixed'?+cp.off:amount*cp.off/100);if(cp.dur==='repeating')u.subCouponLeft=(u.subCouponLeft||0)-1;put('clients',u,true)}
  put('payments',{id:uid(),clientId:c.id,productId:p?.id,concept,amount:Math.round((amount-disc)*100)/100,discount:disc||null,coupon:disc?cp.code:'',date:m+'-01',paid:false,method:'Domiciliación'},true);n++});render();toast(n?n+' cuotas generadas':'No hay cuotas nuevas este mes')},
newProduct:(_,k)=>productForm(null,k),editProduct:id=>productForm(S.products[id]),newCoupon:()=>couponForm(),editCoupon:id=>couponForm(S.coupons[id]),
newSched:()=>schedForm(),editSched:id=>schedForm(S.schedules[id]),bookSlot:(id,k)=>{const h=S.schedules[id];const[d,t]=k.split('|');sessionForm(null,null,d,{time:t,dur:h.dur,mode:h.mode,stypeId:h.stypeId,org:h.org,note:h.title})},delProduct:id=>del('products',id,'Producto'),
sellProduct:id=>sellForm(id),saveCfg:()=>{const g=k=>$('#cf-'+k);put('settings',{id:'app',...CFG(),welcome:g('welcome').value.trim(),welcomeVideo:g('welcomeVideo').value.trim(),initialFormId:g('initialFormId').value,bookAhead:Math.max(1,num(g('bookAhead').value)||7),viewAhead:Math.max(0,num(g('viewAhead').value)||0),cancelHours:Math.max(0,num(g('cancelHours').value)??24),recovery:g('recovery').checked,recoveryDays:Math.max(0,num(g('recoveryDays').value)||0)});toast('Ajustes guardados')},
sendForm:id=>{const c=S.clients[id];const fs=arr('forms');form('Enviar formulario a su app',`${sel('fid','Formulario',fs[0].id,fs.map(f=>[f.id,f.name]))}<p class="note">Le aparecerá en Inicio y en Más › Formularios hasta que lo rellene.</p>`,f=>{put('clients',{...c,formsReq:[...(c.formsReq||[]).filter(r=>r.formId!==f.fid),{formId:f.fid,date:today()}]});toast('Formulario enviado a la app')},{ok:'Enviar'})},
unsendForm:(id,k)=>{const c=S.clients[id];put('clients',{...c,formsReq:(c.formsReq||[]).filter(r=>r.formId!==k)});toast('Formulario retirado')},
groupEvent:(id,k)=>{const g=S.groups[id];const e=(g.events||[]).find(x=>x.id===k);const isNew=!e;const x=e||{id:uid(),date:today(),time:'10:00'};
  form(isNew?'Nuevo evento del grupo':'Editar evento',`${fld('title','Título',x.title,'text','required placeholder="Ej: Quedada para correr"')}<div class="f2">${fld('date','Fecha',x.date,'date','required')}${fld('time','Hora',x.time,'time')}</div>${fld('place','Lugar',x.place)}${ta('desc','Descripción',x.desc)}`,
  f=>{const ev={...x,title:f.title,date:f.date,time:f.time,place:f.place,desc:f.desc};put('groups',{...g,events:[...(g.events||[]).filter(y=>y.id!==x.id),ev]});toast('Evento guardado')},{del:isNew?null:()=>put('groups',{...g,events:g.events.filter(y=>y.id!==x.id)})})},
voucherHist:id=>{const v=S.vouchers[id];put('vouchers',{...v,archived:!v.archived,log:vLog(v,v.archived?'Recuperado del historial':'Enviado al historial')});toast(v.archived?'Bono recuperado':'El bono se ha mandado al historial correctamente')},
voucherDel:id=>del('vouchers',id,'Bono'),
useVoucher:id=>{const v=S.vouchers[id];put('vouchers',{...v,used:Math.min(v.total,v.used+1),log:vLog(v,'Sesión consumida por el entrenador')});toast('Sesión descontada',()=>put('vouchers',v))},
newMetric:id=>{const c=S.clients[id],l=(c.metrics||[]).slice(-1)[0]||{};form('Registrar medidas',`<div class="f2">${fld('date','Fecha',today(),'date','required')}${fld('weight','Peso (kg)',l.weight,'number','step="0.1" required')}${fld('fat','% grasa',l.fat,'number','step="0.1"')}${fld('waist','Cintura (cm)',l.waist,'number','step="0.5"')}${fld('hip','Cadera (cm)',l.hip,'number','step="0.5"')}</div>`,f=>{const m={date:f.date,weight:num(f.weight),fat:num(f.fat),waist:num(f.waist),hip:num(f.hip)};put('clients',{...c,metrics:[...(c.metrics||[]).filter(x=>x.date!==m.date),m]});toast('Medidas guardadas')})},
delMetric:(id,k)=>{const c=S.clients[id];put('clients',{...c,metrics:(c.metrics||[]).filter(m=>m.date!==k)});toast('Medición eliminada',()=>put('clients',c))},
newCheck:id=>{const c=S.clients[id];form('Nuevo check-in',`<div class="f2">${fld('date','Fecha',today(),'date')}${sel('energy','Energía (1-5)','4',['1','2','3','4','5'])}${fld('adh','Adherencia al plan (%)','90','number','min="0" max="100"')}</div>${ta('text','Comentarios y ajustes','','required')}`,f=>{put('clients',{...c,checkins:[...(c.checkins||[]),{id:uid(),...f}]});toast('Check-in guardado')})},
delCheck:(id,k)=>{const c=S.clients[id];put('clients',{...c,checkins:(c.checkins||[]).filter(x=>x.id!==k)});toast('Check-in eliminado',()=>put('clients',c))},
fillForm:id=>{const c=S.clients[id];const fs=arr('forms');
  form('Rellenar formulario',`${sel('fid','Formulario',fs[0].id,fs.map(f=>[f.id,f.name]))}<div id="fq" class="f"></div>`,f=>{const fm=S.forms[f.fid];put('clients',{...c,forms:[...(c.forms||[]),{formId:fm.id,name:fm.name,date:today(),answers:fm.questions.map((q,i)=>({q:q.q,a:[].concat(f['a'+i]||'').join(', ')}))}]});toast('Respuestas guardadas')},{init:()=>{const up=()=>{$('#fq').innerHTML=(S.forms[$('#f-fid').value].questions||[]).map(qIn).join('')};$('#f-fid').addEventListener('change',up);up()}})},
calcFor:id=>{const c=S.clients[id],w=(c.metrics||[]).slice(-1)[0]?.weight;calc={...calc,sex:c.sex==='m'?'m':'h',age:c.age||calc.age,height:c.height||calc.height,weight:w||calc.weight,goal:c.goal==='Ganar músculo'?0.1:c.goal==='Perder grasa'?-0.2:0};go('biblioteca-nutricion')},
tagAssign:(_,k)=>{const ids=arr('clients').filter(c=>(c.tags||[]).includes(k)).map(c=>c.id);assignProgram(ids)},
newWorkout:()=>{const w={id:uid(),name:'Nuevo workout',desc:'',wtype:'standard',created:today(),items:[{kind:'block',title:'Calentamiento'},{ex:'b30',sets:'2',reps:'40 s',rest:'30 s',load:''},{kind:'block',title:'Bloque 1'},{ex:'b10',sets:'4',reps:'8-10',rest:'90 s',load:''},{kind:'rest',secs:'60 s'}]};put('workouts',w,true);go('biblioteca-workouts-editar-'+w.id)},
saveWorkout:()=>{put('workouts',ui.draft,true);ui.draft=null;toast('Workout guardado');go('biblioteca-workouts')},
delWorkout:id=>{ui.draft=null;del('workouts',id,'Workout',true);go('biblioteca-workouts')},
cancelDraft:(_,k)=>{ui.draft=null;go(k)},
newProgram:()=>{const p={id:uid(),name:'Nuevo programa',desc:'',plan:[{days:[[],[],[],[],[],[],[]]}]};put('programs',p,true);go('biblioteca-programas-editar-'+p.id)},
viewProg:id=>progViewer(S.programs[id]),viewDraft:()=>progViewer(ui.draft),progCfg:()=>progCfg(),
addWeek:()=>{ui.draft.plan.push({days:[[],[],[],[],[],[],[]]});render()},dupWeek:(_,k)=>{const w=JSON.parse(JSON.stringify(ui.draft.plan[+k]));w.days.forEach(d=>d.forEach(t=>t.id=uid()));ui.draft.plan.splice(+k+1,0,w);render()},delWeek:(_,k)=>{ui.draft.plan.splice(+k,1);render()},
addPT:(_,k)=>progTaskForm(k),editPT:(_,k)=>{const[w,d,t]=k.split('.').map(Number);progTaskForm(k,ui.draft.plan[w].days[d][t])},
wtype:(_,k)=>{ui.draft.wtype=k;render()},previewWk:()=>form('Así lo verá tu cliente',wkPreview(ui.draft),()=>{},{ok:'Cerrar'}),
dupWorkout:id=>{const w=JSON.parse(JSON.stringify(ui.draft&&ui.draft.id===id?ui.draft:S.workouts[id]));w.id=uid();w.name+=' (copia)';w.created=today();put('workouts',w,true);ui.draft=null;toast('Workout duplicado');go('biblioteca-workouts-editar-'+w.id)},
addBlock:(_,k)=>{itemsAt(k).push({kind:'block',title:'Bloque '+(itemsAt(k).filter(x=>x.kind==='block').length+1)});render()},addRest:(_,k)=>{itemsAt(k).push({kind:'rest',secs:'60 s'});render()},
mvItem:(_,k)=>{const[p,i]=k.split('.');const a=itemsAt(p),j=+i;if(j>0){[a[j-1],a[j]]=[a[j],a[j-1]];render()}},
saveProg:()=>{put('programs',ui.draft,true);ui.draft=null;toast('Programa guardado');go('biblioteca-programas')},
delProg:id=>{ui.draft=null;del('programs',id,'Programa',true);go('biblioteca-programas')},
dupProg:id=>{const p=JSON.parse(JSON.stringify(S.programs[id]));p.id=uid();p.name+=' (copia)';put('programs',p);toast('Programa duplicado')},
addItem:(_,k)=>{itemsAt(k).push({ex:'b0',sets:'3',reps:'10-12',rest:'60 s',load:''});render()},
delItem:(_,k)=>{const[p,i]=k.split('.');itemsAt(p).splice(+i,1);render()},
ssToggle:(_,k)=>{const[p,i]=k.split('.');const it=itemsAt(p)[+i];it.ss=!it.ss;render()},
newPlan:(_,k)=>{const r=macros(calc);const ml=()=>['Desayuno','Comida','Merienda','Cena'].map(name=>({name,foods:[],recipes:[],text:''}));const p={id:uid(),name:k==='semanal'?'Plan semanal':'Plan diario',desc:'',ptype:k||'diario',target:{kcal:r.kcal,p:r.p,c:r.c,f:r.f},days:k==='semanal'?WD.map(name=>({name,meals:ml()})):[{name:'Día',meals:ml()}]};put('plans',p,true);go('biblioteca-nutricion-editar-'+p.id)},
editPlan:id=>go('biblioteca-nutricion-editar-'+id),delPlan:id=>{ui.draft=null;del('plans',id,'Plan',true);go('biblioteca-nutricion')},
viewPlan:id=>form('Plan nutricional',planView(S.plans[id]),()=>{},{ok:'Cerrar'}),viewDraftPlan:()=>form('Vista previa',planView(ui.draft),()=>{},{ok:'Cerrar'}),
dupPlan:id=>{const p=JSON.parse(JSON.stringify(S.plans[id]));p.id=uid();p.name+=' (copia)';put('plans',p);toast('Plan duplicado')},
savePlan:()=>{const p=ui.draft;const m=planMac(p);put('plans',{...p,kcal:Math.round(m.kcal),p:Math.round(m.p),c:Math.round(m.c),f:Math.round(m.f)},true);ui.draft=null;toast('Plan guardado');go('biblioteca-nutricion')},
ptype:(_,k)=>{const p=ui.draft;if(p.ptype===k)return;p.ptype=k;if(k==='semanal'){const d0=p.days[0];p.days=WD.map(name=>({...JSON.parse(JSON.stringify(d0)),name}))}else{p.days=[{...p.days[0],name:'Día'}]}ui.pday=0;render()},
pday:(_,k)=>{ui.pday=+k;render()},
addMeal:()=>{const d=ui.draft.days[ui.pday||0];d.meals.push({name:'Comida '+(d.meals.length+1),foods:[],recipes:[],text:''});render()},
delMeal:(_,k)=>{const[d,m]=k.split('.').map(Number);ui.draft.days[d].meals.splice(m,1);render()},
addFood:(_,k)=>{const[d,m]=k.split('.').map(Number);ui.draft.days[d].meals[m].foods.push({fid:'f0',qty:100});render()},
delFood:(_,k)=>{const[d,m,f]=k.split('.').map(Number);ui.draft.days[d].meals[m].foods.splice(f,1);render()},
delRec:(_,k)=>{const[d,m,r]=k.split('.').map(Number);ui.draft.days[d].meals[m].recipes.splice(r,1);render()},
copyPrevDay:()=>{const i=ui.pday||0;const p=ui.draft;p.days[i]={...JSON.parse(JSON.stringify(p.days[i-1])),name:p.days[i].name};render()},
copyPlan:id=>{const p=S.plans[id]||ui.draft;const m=planMac(p);copy(`${p.name}\n${Math.round(m.kcal)} kcal · P ${Math.round(m.p)} g · C ${Math.round(m.c)} g · G ${Math.round(m.f)} g\n`+planDays(p).map(d=>(planDays(p).length>1?`\n== ${d.name} ==`:'')+d.meals.map(ml=>`\n${ml.name}:\n`+[...(ml.foods||[]).map(it=>`- ${it.qty} ${foodById(it.fid)?.unit==='ud'?'ud':foodById(it.fid)?.unit||'g'} ${foodById(it.fid)?.name||''}`),...(ml.recipes||[]).map(r=>`- ${S.recipes[r.rid]?.name||''} (${r.rations||1} rac.)`),ml.text||''].filter(Boolean).join('\n')).join('\n')).join('\n'))},
shopList:id=>{const p=S.plans[id];const tot={};const extra=new Set();planDays(p).forEach(d=>d.meals.forEach(m=>{(m.foods||[]).forEach(it=>{const f=foodById(it.fid);if(!f)return;tot[f.id]=(tot[f.id]||0)+(num(it.qty)||0)});(m.recipes||[]).forEach(r=>(S.recipes[r.rid]?.ingredients||'').split('\n').map(x=>x.trim()).filter(Boolean).forEach(x=>extra.add(x)));if(!(m.foods||[]).length&&m.text)m.text.split(/[\n,+]/).map(x=>x.replace(/\(.*?\)/g,'').trim()).filter(x=>x.length>2).forEach(x=>extra.add(x))}));
  const items=[...Object.entries(tot).map(([fid,q])=>{const f=foodById(fid);return `${f.name}: ${Math.round(q)} ${f.unit==='ud'?'ud':f.unit}`}),...extra];form('Lista de la compra',`<p class="muted" style="margin:0">${esc(p.name)}${planDays(p).length>1?' · cantidades para toda la semana':''}</p><ul class="list">${items.map(i=>`<li><input type="checkbox" style="width:20px;min-height:20px" aria-label="${esc(i)}">${esc(i)}</li>`).join('')||'<li class="muted">El plan no tiene alimentos.</li>'}</ul>`,()=>{copy('Lista de la compra · '+p.name+'\n'+items.map(i=>'- '+i).join('\n'))},{ok:'Copiar lista'})},
newRecipe:()=>recipeForm(),editRecipe:id=>recipeForm(S.recipes[id]),delRecipe:id=>del('recipes',id,'Receta'),
newForm:()=>{const f={id:uid(),name:'Nuevo formulario',kind:'Inicial',questions:[]};put('forms',f,true);go('biblioteca-formularios-editar-'+f.id)},editForm:id=>go('biblioteca-formularios-editar-'+id),
delForm:id=>{ui.draft=null;del('forms',id,'Formulario',true);go('biblioteca-formularios')},dupForm:id=>{const f=JSON.parse(JSON.stringify(S.forms[id]));f.id=uid();f.name+=' (copia)';put('forms',f);toast('Formulario duplicado')},
saveForm:()=>{const f=ui.draft;f.questions=f.questions.filter(q=>q.q.trim());put('forms',f,true);ui.draft=null;toast('Formulario guardado');go('biblioteca-formularios')},
qAdd:(_,k)=>{ui.draft.questions.push({q:'',type:k,opts:k==='single'||k==='multi'?['Opción 1','Opción 2']:undefined});render();setTimeout(()=>{const l=document.querySelectorAll('[data-q]');l[l.length-1]?.focus()},30)},
qDel:(_,k)=>{ui.draft.questions.splice(+k,1);render()},qUp:(_,k)=>{const q=ui.draft.questions,i=+k;if(i>0){[q[i-1],q[i]]=[q[i],q[i-1]];render()}},
newFood:()=>foodForm(),editFood:id=>foodForm(S.foods[id]),fk:(_,k)=>{ui.fk=k;render()},
newPG:()=>pgForm(),editPG:id=>pgForm(S.plangroups[id]),
newVideo:()=>videoForm(),editVideo:id=>videoForm(S.videos[id]),newDoc:()=>docForm(),editDoc:id=>docForm(S.docs[id]),
tplView:(_,k)=>{const t=TPL.find(x=>x.id===k);form('Plantilla',wkPreview(t),()=>{},{ok:'Cerrar'})},
tplDup:(_,k)=>{const t=TPL.find(x=>x.id===k);const w={id:uid(),name:t.name,desc:t.place+' · '+t.level,wtype:'standard',created:today(),items:JSON.parse(JSON.stringify(t.items))};put('workouts',w,true);toast('Plantilla añadida a tus workouts');go('biblioteca-workouts-editar-'+w.id)},
newAch:()=>achForm(),editAch:id=>achForm(S.achievements[id]),dupAch:(_,k)=>achForm({...ACH_BASE.find(x=>x.id===k),name:ACH_BASE.find(x=>x.id===k).name+' (copia)'}),
tagEdit:(_,k)=>tagForm(k),tagDel:(_,k)=>{const t=tagRec(k);if(t)del('tags',t.id,null,true);arr('clients').filter(c=>(c.tags||[]).includes(k)).forEach(c=>put('clients',{...c,tags:c.tags.filter(x=>x!==k)},true));render();toast('Etiqueta borrada')},
newGroup:()=>groupForm(),editGroup:id=>groupForm(S.groups[id]),gtab:(_,k)=>{ui.gtab=k;render()},
groupProg:id=>{const g=S.groups[id];if(!(g.members||[]).length){toast('El grupo no tiene clientes');return}assignProgram(g.members,id)},
groupPlan:id=>{const g=S.groups[id];if(!arr('plans').length){toast('Crea antes un plan nutricional');return}form('Asignar plan nutricional al grupo',sel('pid','Plan',arr('plans')[0].id,arr('plans').map(p=>[p.id,p.name])),f=>{(g.members||[]).forEach(cid=>{const c=S.clients[cid];if(c)put('clients',{...c,nutritionId:f.pid},true)});render();toast('Plan asignado a '+(g.members||[]).length+' clientes')},{ok:'Asignar'})},
groupPost:id=>{const g=S.groups[id];const t=$('#gpost').value.trim();if(!t)return;put('groups',{...g,posts:[...(g.posts||[]),{id:uid(),date:nowStamp(),text:t}]});toast('Publicado en el grupo')},
parq:()=>{put('forms',{id:uid(),name:'PAR-Q (aptitud para la actividad física)',kind:'Salud',questions:['¿Te ha dicho un médico que tienes un problema de corazón y que solo debes hacer actividad física recomendada por un médico?','¿Sientes dolor en el pecho cuando haces actividad física?','En el último mes, ¿has tenido dolor en el pecho sin hacer actividad física?','¿Pierdes el equilibrio por mareos o has perdido alguna vez el conocimiento?','¿Tienes algún problema en huesos o articulaciones que pueda empeorar con la actividad física?','¿Tomas medicación para la tensión arterial o el corazón?','¿Conoces alguna otra razón por la que no debas hacer actividad física?'].map(q=>({q}))});toast('PAR-Q añadido a tus formularios')},
newEx:()=>exForm(),editEx:id=>exForm(S.exercises[id]),delExo:id=>del('exercises',id,'Elemento'),
newHab:()=>{form('Nuevo hábito o cardio',`${fld('name','Nombre','','text','required placeholder="Ej.: Dar 12.000 pasos"')}${sel('cat','Categoría','Cardio',['Pasos','Cardio','Nutrición','Descanso','Bienestar'])}`,f=>{put('exercises',{id:uid(),kind:'habito',name:f.name,cat:f.cat});toast('Hábito creado')})},
newTeam:()=>teamForm(),editTeam:id=>teamForm(S.team[id]),
newLead:()=>leadForm(),editLead:id=>leadForm(S.leads[id]),
convertLead:id=>{const l=S.leads[id];const c={id:uid(),name:l.name,email:l.email,phone:l.phone,status:'activo',start:today(),metrics:[],checkins:[],tags:[l.source].filter(Boolean)};put('clients',c,true);put('leads',{...l,status:'ganado',clientId:c.id},true);toast('Lead convertido en cliente');go('cliente-'+c.id+'-info')},
seed:()=>seed()
};
function itemsAt(p){ui.draft.items=ui.draft.items||[];return ui.draft.items}
function exForm(e){
  const isNew=!e;e=e||{id:uid(),muscle:'Pecho',equip:'Mancuernas'};
  form(isNew?'Crear un ejercicio':'Editar ejercicio',`${fld('name','Nombre del ejercicio',e.name,'text','required placeholder="Ej.: Remo con barra"')}<div class="f2">${sel('muscle','Grupo muscular',e.muscle,MUS)}${fld('equip','Material',e.equip)}</div>${fld('video','Vídeo <small>enlace de YouTube o Vimeo, opcional</small>',e.video,'url','placeholder="https://"')}${ta('cues','Instrucciones',e.cues)}`,
  f=>{put('exercises',{...e,...f});toast('Ejercicio guardado')},{del:isNew?null:()=>del('exercises',e.id,'Ejercicio')});
}
function teamForm(t){
  const isNew=!t;t=t||{id:uid(),role:'Entrenador'};
  form(isNew?'Añadir colaborador':'Editar colaborador',`<div class="f2">${fld('name','Nombre',t.name,'text','required')}${fld('email','Email',t.email,'email')}${sel('role','Rol',t.role,['Entrenador','Nutricionista','Fisioterapeuta','Recepción'])}</div><p class="hint">Es una ficha interna para asignar clientes; tu colaborador no recibe acceso.</p>`,
  f=>{put('team',{...t,...f});toast('Colaborador guardado')},{del:isNew?null:()=>del('team',t.id,'Colaborador')});
}
const frame=$('#frame');
frame.addEventListener('click',e=>{
  const tk=e.target.closest('[data-task]');if(tk){e.stopPropagation();completeTask(S.tasks[tk.dataset.task]);return}
  const t=e.target.closest('[data-act],[data-go],[data-ctab],[data-itab],[data-etab],[data-mus],[data-sort],[data-pg],[data-day]');if(!t)return;
  const d=t.dataset;
  if(d.ctab){ui.cTab=d.ctab;render();return}
  if(d.itab){ui.ctab.info=d.itab;render();return}
  if(d.etab){ui.ctab.evol=d.etab;render();return}
  if(d.mus!==undefined){ui.mus=d.mus;render();return}
  if(d.sort){const s=ui.t[d.sort];const k=+d.k;s.d=s.s===k?-s.d:1;s.s=k;render();return}
  if(d.pg){ui.t[d.pg].p+=+d.k;render();return}
  if(d.day){taskForm(d.id,d.day);return}
  if(d.go!==undefined&&!d.act){if(d.go.startsWith('sesion-')){sessionForm(S.sessions[d.go.slice(7)]);return}if(t.tagName==='BUTTON'||!e.target.closest('a,button,input,select')){go(d.go)}return}
  const f=A[d.act];if(f){e.preventDefault();f(d.id,d.k)}
});
function notifs(){const L=[];
  arr('groups').forEach(g=>(g.posts||[]).forEach(x=>{if(x.author&&x.seen===false)L.push({k:'post',g,x,date:x.date,ic:'group',t:`${cname(x.author)} ${x.type==='result'?'ha compartido un resultado':'ha comentado'} en «${g.name}»`,d:x.text,href:'clientes-grupos-'+g.id})}));
  arr('tasks').forEach(t=>{if(t.fromApp&&t.seen===false)L.push({k:'task',x:t,date:t.doneAt||t.date,ic:TT[t.type]?.[1]||'check',t:`${cname(t.clientId)} ha completado «${t.title}»${t.result==='partial'?' (parcial)':''}`,d:t.note||(t.res?cardioTxt(t.res):''),href:'cliente-'+t.clientId+'-plan'})});
  arr('clients').forEach(c=>(c.forms||[]).forEach((f,i)=>{if(f.fromApp&&f.seen===false)L.push({k:'form',c,i,date:f.date,ic:'form',t:`${c.name} ha rellenado «${f.name}»`,d:'',href:'cliente-'+c.id+'-info'})}));
  return L.sort((a,b)=>String(a.date)<String(b.date)?1:-1)}
function seenAll(){arr('groups').forEach(g=>{if((g.posts||[]).some(x=>x.seen===false))put('groups',{...g,posts:g.posts.map(x=>x.seen===false?{...x,seen:true}:x)},true)});
  arr('tasks').forEach(t=>{if(t.fromApp&&t.seen===false)put('tasks',{...t,seen:true},true)});
  arr('clients').forEach(c=>{if((c.forms||[]).some(f=>f.seen===false))put('clients',{...c,forms:c.forms.map(f=>f.seen===false?{...f,seen:true}:f)},true)});render()}
$('#hbell').addEventListener('click',()=>{const L=notifs();
  form('Notificaciones',L.length?`<p class="muted" style="margin:0">Lo que tus clientes han hecho desde su app y aún no has visto.</p><div>${L.slice(0,40).map(n=>`<a class="mitem" href="#${esc(n.href)}" data-close>${I(n.ic)}<span class="grow"><b style="display:block;font-weight:600">${esc(n.t)}</b>${n.d?`<small class="muted" style="display:block;white-space:pre-wrap">${esc(String(n.d).slice(0,140))}</small>`:''}<small class="muted">${esc(String(n.date))}</small></span></a>`).join('')}</div>`:'<p class="muted">No tienes notificaciones nuevas.</p>',()=>{if(L.length)seenAll()},{ok:L.length?'Marcar todo como leído':'Cerrar'})});
frame.addEventListener('submit',e=>{if(e.target.id!=='apform')return;e.preventDefault();const c=apC();const fm=S.forms[e.target.dataset.id];const fd0=new FormData(e.target);const o={};for(const[k,v]of fd0){if(k in o)o[k]=[].concat(o[k],v);else o[k]=v}
  put('clients',{...c,forms:[...(c.forms||[]),{formId:fm.id,name:fm.name,date:today(),answers:fm.questions.map((q,i)=>({q:q.q,a:[].concat(o['a'+i]||'').join(', ')})),fromApp:true,seen:false}]});ap.more=null;ap.reset=true;render();toast('Respuestas enviadas a tu entrenador')});
$('#mnav').addEventListener('click',e=>{if(!e.target.closest('#mmore'))return;
  const L=[['negocio','Negocio','biz','Pagos, productos, suscripciones y cupones'],['marketing','Marketing','mega','Leads y captación'],['equipo','Equipo','team','Tu equipo y permisos'],['app','App del cliente','phone','Ver la app como la ve tu cliente']].filter(x=>x[0]==='app'||SEC[x[0]]&&!OCULTAS.has(x[0]));
  form('Más',`<div class="f">${L.map(([k,l,ic,d])=>`<a class="mitem" href="#${k}" data-close>${I(ic)}<span><b style="display:block">${l}</b><small class="muted">${d}</small></span></a>`).join('')}</div>`,()=>{},{ok:'Cerrar'})});
frame.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[role=button][data-act]'))e.target.click()});
frame.addEventListener('input',e=>{
  const t=e.target,d=t.dataset;
  if(d.ps){const[i,si,k]=d.ps.split('.');const v=ap.sets.v[i+'.'+si]=ap.sets.v[i+'.'+si]||{};v[k]=t.value;return}
  if(t.id==='apnote'){ap.note=t.value;return}
  if(d.tq){ui.t[d.tq]=ui.t[d.tq]||{};ui.t[d.tq].q=t.value;ui.t[d.tq].p=0;const pos=t.selectionStart,id=t.id;t.blur();pendingRender=false;render();const q=document.getElementById(id);if(q){q.focus();q.setSelectionRange(pos,pos)}return}
  if(d.wf)ui.draft[d.wf]=t.value;
  if(d.q!==undefined)ui.draft.questions[+d.q].q=t.value;
  if(d.qo!==undefined)ui.draft.questions[+d.qo].opts=t.value.split('\n').map(x=>x.trim()).filter(Boolean);
  if(d.qreq!==undefined)ui.draft.questions[+d.qreq].req=t.checked;
  if(d.tg){ui.draft.target=ui.draft.target||{};ui.draft.target[d.tg]=num(t.value)}
  if(d.mn){const[a,b]=d.mn.split('.').map(Number);ui.draft.days[a].meals[b].name=t.value}
  if(d.mt){const[a,b]=d.mt.split('.').map(Number);ui.draft.days[a].meals[b].text=t.value}
  if(d.nf){const[a,b,c,k]=d.nf.split('.');ui.draft.days[+a].meals[+b].foods[+c][k]=k==='qty'?num(t.value):t.value}
  if(d.nr){const[a,b,c]=d.nr.split('.').map(Number);ui.draft.days[a].meals[b].recipes[c].rations=num(t.value)||1}
  if(d.ef){const[p,i,k]=d.ef.split('.');itemsAt(p)[+i][k]=t.value}
  if(d.cf){calc[d.cf]=d.cf==='sex'?t.value:(num(t.value)??0);const r=macros(calc);const k=$('#ck'),m=$('#cm'),ct=$('#ct');if(k)k.innerHTML=`${r.kcal}<small style="color:#bbb">kcal/día</small>`;if(m)m.innerHTML=macroBars(r);if(ct)ct.textContent=`Metabolismo basal ${r.bmr} kcal · Gasto diario ${r.tdee} kcal`}
});
frame.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='selPlan'){const c=S.clients[t.dataset.id];put('clients',{...c,nutritionId:t.value});toast('Plan asignado')}
  if(t.id==='selPG'){const c=S.clients[t.dataset.id];put('clients',{...c,planGroupId:t.value});toast('Agrupación asignada')}
  if(t.id==='apcli'){go('app-'+t.value);return}
  if(t.name==='aprpe'){ap.rpe=+t.value;return}
  if(t.id==='calF'){ui.calF=t.value;render()}
  if(t.id==='agv'){ui.agv=t.value;ui.week=0;render()}
  if(t.id==='agf'){ui.agf=t.value;render()}
  if(t.dataset.nf||t.dataset.nr!==undefined||t.dataset.ef&&t.tagName==='SELECT')render();
  if(t.dataset.addr&&t.value){const[a,b]=t.dataset.addr.split('.').map(Number);ui.draft.days[a].meals[b].recipes.push({rid:t.value,rations:1});render()}
});

/* ================= datos de ejemplo ================= */
function seed(){
  const t=today(),Q=true;
  const st=[['Entrenamiento personal','#121212',1,60,45],['Entrenamiento en pareja','#ffd400',2,60,30],['Grupo reducido','#2f6fde',8,50,15],['Valoración inicial','#13998a',1,45,0]].map(([name,color,capacity,dur,price])=>({id:uid(),name,color,capacity,dur,price}));st.forEach(x=>put('stypes',x,Q));
  const team=[{id:uid(),name:'Laura Medina',email:'laura@ejemplo.com',role:'Entrenador'},{id:uid(),name:'Sergio Paredes',email:'sergio@ejemplo.com',role:'Nutricionista'}];team.forEach(x=>put('team',x,Q));
  const it=(ex,sets,reps,rest,load,ss)=>({ex,sets,reps,rest,load,ss:!!ss});
  const wks=[
    {name:'Fuerza A · tren inferior',desc:'Básicos de pierna y core',items:[it('b10','4','6-8','2 min','60'),it('b14','3','8-10','90 s','50'),it('b13','3','10','60 s','12'),it('b30','3','40 s','45 s','')]},
    {name:'Fuerza B · empuje',desc:'Pecho, hombro y tríceps',items:[it('b0','4','6-8','2 min','50'),it('b22','3','8','90 s','30'),it('b23','3','12-15','45 s','6'),it('b28','3','12','45 s','20',1)]},
    {name:'Fuerza C · tracción',desc:'Espalda y bíceps',items:[it('b9','3','5','2 min','80'),it('b7','4','10','90 s','45'),it('b8','3','10','60 s','20'),it('b26','3','12','45 s','10',1)]},
    {name:'Full body en casa',desc:'Peso corporal y gomas',items:[it('b2','4','12','60 s',''),it('b19','4','15','45 s',''),it('b13','3','12','45 s',''),it('b32','3','10','30 s','')]}
  ].map(w=>({...w,wtype:'standard',items:[{kind:'block',title:'Calentamiento'},it('b36','1','8 min','',''),{kind:'block',title:'Bloque 1'},...w.items.slice(0,2),{kind:'rest',secs:'90 s'},{kind:'block',title:'Bloque 2'},...w.items.slice(2),{kind:'rest',secs:'60 s'}],id:uid(),created:addD(t,-40)}));
  wks.push({id:uid(),name:'Rodaje suave 30 minutos',desc:'Cardio aeróbico',wtype:'simple',text:'10 minutos de calentamiento caminando rápido.\n20 minutos de carrera suave (puedes mantener una conversación).\n5 minutos de estiramientos.',items:[],created:addD(t,-30)});wks.forEach(x=>put('workouts',x,Q));
  const pt=(w)=>({id:uid(),type:'workout',title:w.name,wid:w.id,wtype:w.wtype,text:w.text||'',items:w.items});
  const progs=[{id:uid(),name:'Fuerza 3 días',desc:'Base de fuerza para principiantes',level:'Principiante',weeks:8,days:wks.slice(0,3).map(w=>({name:w.name,items:w.items}))},{id:uid(),name:'Vacaciones en casa',desc:'Mantenimiento sin material',level:'Intermedio',weeks:2,days:[{name:wks[3].name,items:wks[3].items},{name:wks[3].name+' (B)',items:wks[3].items}]}];progs.forEach(x=>put('programs',x,Q));
  const p3={id:uid(),name:'Arranque 4 semanas',desc:'Fuerza, cardio y hábitos para empezar',plan:[0,1,2,3].map(w=>({days:[[pt(wks[0]),{id:uid(),type:'habito',habId:'h1',title:'Dar 10.000 pasos'}],[],[pt(wks[1])],[pt(wks[4])],[pt(wks[2])],[{id:uid(),type:'metricas',title:'Métricas personales'}],w===0?[{id:uid(),type:'mensaje',title:'Mensaje programado',msg:'¡Primera semana completada! Cuéntame qué tal te has sentido.'}]:[]]})),nextProgram:progs[0].id};put('programs',p3,Q);
  const recs=[{name:'Bowl de yogur griego, avena y frutos rojos',mins:5,kcal:420,p:28,c:52,f:11,tags:'desayuno',ingredients:'Yogur griego 200 g\nAvena 40 g\nFrutos rojos 100 g\nNueces 10 g',steps:'Mezclar y servir.'},{name:'Pollo al curry con arroz basmati',mins:25,kcal:610,p:45,c:70,f:14,tags:'comida',ingredients:'Pechuga de pollo 150 g\nArroz basmati 80 g\nLeche de coco 50 ml\nCurry',steps:'Dorar el pollo, añadir curry y leche de coco, servir con el arroz.'},{name:'Salmón al horno con patata',mins:30,kcal:560,p:36,c:45,f:24,tags:'cena',ingredients:'Salmón 150 g\nPatata 200 g\nEspárragos 100 g',steps:'Hornear 20 minutos a 200 °C.'}].map(r=>({...r,id:uid()}));recs.forEach(x=>put('recipes',x,Q));
  const F=(fid,qty)=>({fid,qty});const ml=(name,foods,text)=>({name,foods,recipes:[],text:text||''});
  const plans=[{id:uid(),name:'Plan equilibrado 2.000 kcal',desc:'Tres comidas y dos tentempiés sin excluir ningún alimento.',ptype:'diario',target:{kcal:2000,p:140,c:210,f:65},days:[{name:'Día',meals:[ml('Desayuno',[F('f8',250),F('f19',60),F('f1',60),F('f25',1)]),ml('Comida',[F('f14',80),F('f0',150),F('f29',150),F('f35',10)]),ml('Merienda',[F('f11',150),F('f28',100),F('f36',15)]),ml('Cena',[F('f3',150),F('f21',250),F('f32',100),F('f35',10)])]}]},{id:uid(),name:'Déficit 1.900 kcal',kcal:1900,p:150,c:190,f:57,meals:[{name:'Desayuno',text:'Bowl de yogur griego, avena y frutos rojos'},{name:'Comida',text:'Pollo al curry con arroz basmati, ensalada'},{name:'Merienda',text:'Tostada integral con pavo, fruta'},{name:'Cena',text:'Salmón al horno con patata'}]},{id:uid(),name:'Volumen 2.800 kcal',kcal:2800,p:160,c:360,f:80,meals:[{name:'Desayuno',text:'Avena 100 g, leche, plátano, crema de cacahuete 20 g'},{name:'Comida',text:'Pasta 120 g, ternera 150 g, tomate'},{name:'Merienda',text:'Bocadillo de atún, fruta'},{name:'Cena',text:'Arroz 100 g, huevos 3, verduras'}]}];plans.forEach(x=>put('plans',x,Q));
  const prods=[{id:uid(),name:'Plan online mensual',desc:'Planificación, nutrición y seguimiento semanal',kind:'suscripcion',period:'mensual',price:69,tax:21,sessions:0},{id:uid(),name:'Bono 10 sesiones',desc:'Entrenamiento personal presencial',kind:'unico',price:400,tax:21,sessions:10,stypeId:st[0].id},{id:uid(),name:'Bono 4 sesiones en pareja',desc:'Entrenamiento compartido',kind:'unico',price:110,tax:21,sessions:4,stypeId:st[1].id}];prods.forEach(x=>put('products',x,Q));
  put('forms',{id:uid(),name:'Cuestionario inicial',kind:'Inicial',questions:[{q:'¿Cuál es tu objetivo principal?',type:'single',opts:['Perder grasa','Ganar músculo','Rendimiento','Salud'],req:true},{q:'¿Tienes alguna lesión o patología?',type:'long'},{q:'¿Cuántos días a la semana puedes entrenar?',type:'number',req:true},{q:'¿Qué material tienes disponible?',type:'multi',opts:['Gimnasio','Mancuernas','Gomas','Ninguno']},{q:'¿Cómo valoras tu descanso?',type:'scale'},{q:'¿Has entrenado antes con un entrenador?',type:'yesno'}]},Q);
  prods[0].every=1;prods[0].unit='month';prods[0].trial=7;prods[0].visible=true;put('products',prods[0],Q);
  put('products',{id:uid(),name:'Plan presencial 2 sesiones/semana',desc:'8 sesiones al mes con seguimiento',kind:'suscripcion',every:1,unit:'month',price:180,tax:21,sessions:8,stypeId:st[0].id,setup:30,visible:true},Q);
  put('coupons',{id:uid(),code:'BIENVENIDA',ctype:'percent',off:20,dur:'repeating',months:3,used:1,max:50},Q);put('coupons',{id:uid(),code:'AMIGO10',ctype:'fixed',off:10,dur:'once',used:0},Q);
  put('schedules',{id:uid(),title:'Valoración inicial',mode:'Presencial',dur:45,stypeId:st[3].id,org:'',desc:'Primera cita: entrevista, test de movilidad y objetivos.',hours:{0:[['09:00','13:00']],2:[['16:00','20:00']],4:[['09:00','13:00']]}},Q);
  put('docs',{id:uid(),name:'Pautas de descanso y recuperación',desc:'Cómo recuperar y mantenerte activo los días de descanso.',url:'https://example.com/descanso.pdf',vis:'all',tags:[]},Q);put('docs',{id:uid(),name:'Guía para entrenar online',desc:'Cómo registrar tus cargas y tu RPE.',url:'',vis:'tags',tags:['Online']},Q);
  put('videos',{id:uid(),name:'Técnica de sentadilla',url:'https://www.youtube.com/watch?v=aclHkVaku9U',cats:['Técnica'],vis:'all',tags:[]},Q);
  put('achievements',{id:uid(),cat:'custom',name:'Sentadilla de 70 kg',desc:'Supera los 70 kg en sentadilla trasera.',cond:'weight',ex:'b10',goal:70,dur:'unlimited'},Q);
  put('tags',{id:uid(),name:'Online',programId:'',planId:''},Q);
  const N=[['Lucía Martín','Perder grasa','m',34,165,72.4,-0.35,['Online'],'',0],['Javier Ruiz','Ganar músculo','h',27,181,74.0,0.22,['Presencial'],'',1],['Marta Gómez','Salud general','m',52,160,64.1,-0.12,['Presencial','Mayores'],'Lactosa',2],['Carlos Pérez','Rendimiento','h',38,176,79.5,-0.08,['Online'],'',0],['Ana Torres','Recomposición','m',29,170,61.8,-0.05,['Online'],'Gluten',1],['Pablo Vidal','Perder grasa','h',45,178,91.2,-0.4,['Presencial'],'',2]];
  const cs=N.map(([name,goal,sex,age,height,w0,dw,tags,allergies,coach],i)=>({id:uid(),name,goal,sex,age,height,tags,allergies,fee:[69,0,60,69,69,0][i],status:i===5?'pausado':'activo',coachId:coach?team[coach-1].id:'',email:name.split(' ')[0].toLowerCase()+'@ejemplo.com',phone:'555 01'+(10+i),start:addD(t,-120+i*9),birth:(new Date().getFullYear()-age)+'-'+pad((i*2)%12+1)+'-'+pad(5+i*3),
    nutritionId:plans[goal==='Ganar músculo'?1:0].id,clinical:i===0?'Molestia leve en rodilla derecha: evitar saltos.':'',notes:'',
    metrics:[...Array(6)].map((_,k)=>({date:addD(t,-100-i+k*20),weight:Math.round((w0+dw*k*2.5+(k%2?0.2:-0.1))*10)/10,fat:null,waist:null})),
    checkins:[{id:uid(),date:addD(t,-3-i),energy:String(3+(i%3)),adh:String(70+i*5),text:i===2?'Semana con mucho trabajo, solo 2 sesiones.':'Buenas sensaciones. Subimos carga en básicos.'}]}));
  cs.forEach(c=>put('clients',c,Q));
  const st0=mon(addD(t,-28));
  cs.slice(0,5).forEach((c,ci)=>{const p=progs[ci===4?1:0];const wk=ci===4?2:6;for(let w=0;w<wk;w++)p.days.forEach((d,i)=>{const date=addD(st0,w*7+[0,2,4][i]);const past=date<t;const done=past&&Math.random()<[.92,.8,.55,.88,.7][ci];const loads=d.items.map(x=>x.load?String(Math.round((+x.load)*(1+w*0.03))):'');put('tasks',{id:uid(),clientId:c.id,type:'workout',date,title:d.name,items:d.items,programId:p.id,programName:p.name+' · semana '+(w+1),done,doneAt:done?date+' '+pad(8+((ci*3+i)%11))+':'+pad((w*7)%60):'',rpe:done?String(6+((w+i+ci)%4)):'',loads},Q)});
    for(let k=-21;k<=10;k+=3){const date=addD(t,k);const done=k<=0&&Math.random()<.75;put('tasks',{id:uid(),clientId:c.id,type:'habito',habId:'h1',date,title:'Dar 10.000 pasos',done,doneAt:done?date+' 21:'+pad(10+ci):''},Q)}
    put('tasks',{id:uid(),clientId:c.id,type:'metricas',date:addD(mon(t),5),title:'Métricas personales'},Q);
    put('tasks',{id:uid(),clientId:c.id,type:'foto',date:addD(mon(t),5),title:'Foto de progreso'},Q);
    put('tasks',{id:uid(),clientId:c.id,type:'mensaje',date:addD(mon(t),7),title:'Mensaje programado',msg:'¡Nueva semana! Recuerda registrar tus cargas y contarme qué tal.'},Q)});
  const ws=mon(t);[[0,'09:00',[0],0],[0,'18:30',[1,4],1],[1,'10:00',[2],0],[2,'19:00',[0,1,2,3],2],[3,'18:30',[1],0],[4,'09:00',[0],0],[4,'12:00',[2],0],[5,'10:00',[5],3]].forEach(([d,time,ps,s])=>{const date=addD(ws,d);put('sessions',{id:uid(),stypeId:st[s].id,participants:ps.map(i=>cs[i].id),date,time,dur:st[s].dur,mode:'Presencial',done:date<t,note:''},Q)});
  for(let k=5;k>=0;k--){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-k);const m=d.getFullYear()+'-'+pad(d.getMonth()+1);
    cs.forEach((c,i)=>{if(!c.fee||m<c.start.slice(0,7))return;put('payments',{id:uid(),clientId:c.id,productId:prods[0].id,concept:prods[0].name,amount:c.fee,date:m+'-0'+(1+i),paid:k>0||i<2,method:['Tarjeta','Bizum','Transferencia'][i%3]},Q)})}
  [[1,1,4],[2,1,7],[4,2,1]].forEach(([ci,pi,used])=>{const p=prods[pi];const date=addD(t,-20);put('payments',{id:uid(),clientId:cs[ci].id,productId:p.id,concept:p.name,amount:p.price,date,paid:true,method:'Tarjeta'},Q);put('vouchers',{id:uid(),clientId:cs[ci].id,productId:p.id,name:p.name,total:p.sessions,used,date},Q)});
  put('groups',{id:uid(),name:'Reto verano',desc:'Grupo con programa común de 4 semanas',members:cs.slice(0,4).map(c=>c.id),canComment:true,posts:[{id:uid(),date:nowStamp(),text:'¡Bienvenidos al reto! Esta semana empezamos con fuerza y 10.000 pasos diarios.'}],programs:[]},Q);
  put('plangroups',{id:uid(),name:'Opciones de definición',desc:'Planes para elegir según el día',planIds:plans.map(p=>p.id)},Q);
  [['Elena Ríos','Instagram','nuevo'],['Diego Santos','Web','contactado'],['Nuria Blanco','Recomendación','prueba'],['Raúl Ortega','Google','perdido']].forEach(([name,source,status],i)=>put('leads',{id:uid(),name,source,status,email:name.split(' ')[0].toLowerCase()+'@ejemplo.com',phone:'555 02'+(10+i),date:addD(t,-i*4),productId:prods[i%2].id},Q));
  {const cs=arr('clients').filter(c=>c.status!=='archivado').sort((a,b)=>a.name.localeCompare(b.name));const fm=arr('forms')[0];
   put('settings',{id:'app',welcome:'¡Hola! Aquí tienes tu planificación. Marca cada tarea al terminarla y escríbeme en la comunidad si tienes dudas.',welcomeVideo:'',initialFormId:'',bookAhead:7,viewAhead:0,cancelHours:24,recovery:true,recoveryDays:30},Q);
   cs.slice(0,3).forEach((c,i)=>{put('tasks',{id:uid(),clientId:c.id,type:'cardio',date:addD(t,i%2?1:0),title:'Rodaje suave',text:'Ritmo cómodo, que puedas hablar. Zona 2.',dist:5,mins:30},Q);
     put('tasks',{id:uid(),clientId:c.id,type:'cardio',date:addD(t,-3),title:'Rodaje suave',text:'Zona 2.',dist:5,mins:30,done:true,result:'completed',doneAt:addD(t,-3)+' 19:10',rpe:'6',res:{dist:5.4,mins:31}},Q);
     put('tasks',{id:uid(),clientId:c.id,type:'recordatorio',date:t,title:'Pesarte en ayunas',text:'Antes de desayunar y después de ir al baño.',time:'08:00'},Q)});
   if(cs[0]&&fm)put('clients',{...S.clients[cs[0].id],formsReq:[{formId:fm.id,date:t}]},Q);
   const g0=arr('groups')[0];const g=g0&&cs[0]?{...g0,members:[...new Set([cs[0].id,...(g0.members||[])])]}:g0;if(g)put('groups',{...g,events:[{id:uid(),date:addD(t,2),time:'09:30',title:'Quedada para correr',place:'Parque del Retiro, puerta de Alcalá',desc:'5 km a ritmo suave para todo el grupo. Trae agua.'}],posts:[...(g.posts||[]),...(g.members||[]).slice(0,1).map(m=>({id:uid(),date:addD(t,-1)+' 20:15',text:'¡Hoy he hecho el entreno completo! Las sentadillas costaron 😅',author:m,seen:false}))]},Q);}
  render();toast('Datos de ejemplo cargados');
}

/* ================= arranque ================= */
async function boot(){
  render();
  if(!BR){mode='local';loadLocal();render();return}
  try{
    let d=await BR.cargar(COLS);
    if(COLS.every(c=>!Object.keys(d[c]||{}).length)&&BR.sembrar){
      try{const ej=await (await fetch('datos-ejemplo.json')).json();await BR.sembrar(ej);d=await BR.cargar(COLS);}catch(e){}
    }
    COLS.forEach(c=>S[c]=d[c]||{});
    mode='db';render();
  }catch(e){mode='db';render();toast('Error de conexión con tus datos')}
}
boot();
}
