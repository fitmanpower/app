{
/* Estados del proceso: vienen de la empresa (configurables en Datos). Publicado siempre es el último. */
const DEF_ESTADOS=[{n:'Idea',todo:'escribir el guion',ayuda:'Falta el guion'},{n:'Guión',todo:'grabar',ayuda:'Falta grabar'},{n:'Grabado',todo:'subir a Drive',ayuda:'Falta subir a Drive'},{n:'Subido a Drive',todo:'editar',ayuda:'Falta editar'},{n:'Editado',todo:'revisar',ayuda:'Falta revisar (y reutilizados)'},{n:'Revisado',todo:'programar',ayuda:'Falta programar'},{n:'Programado',todo:'publicar',ayuda:'Listos para salir'},{n:'Publicado',todo:'',ayuda:'Últimos 14 días'}];
let EST=[],PIPE=[],ESTADOS=[],NEXT={},TODO={},COLHELP={},LISTO=5,GRAB=2,REUT=4;
const SHORT={'Subido a Drive':'Drive','Programado':'Programado'};
function applyEstados(list){
  EST=(Array.isArray(list)&&list.length>1?list:DEF_ESTADOS).filter(e=>e&&e.n);
  PIPE=EST.map(e=>e.n);ESTADOS=[...PIPE,'Reutilizar','Descartado'];
  NEXT={};TODO={};COLHELP={};
  EST.forEach((e,i)=>{if(i<EST.length-1){NEXT[e.n]=PIPE[i+1];TODO[e.n]=e.todo||('pasar a '+PIPE[i+1].toLowerCase())}COLHELP[e.n]=e.ayuda||''});
  const ix=(n,d)=>{const i=PIPE.indexOf(n);return i>=0?i:d};
  LISTO=ix('Programado',PIPE.length-2);GRAB=ix('Grabado',Math.min(2,LISTO));REUT=Math.max(0,LISTO-1);
  NEXT['Reutilizar']=PIPE[LISTO];TODO['Reutilizar']=TODO[PIPE[LISTO-1]]||'programar';
}
applyEstados(DEF_ESTADOS);
const FORMATOS=['Reel','Carrusel','Historias','Infografía','Directo'];
const PERSONAS=['Carlos','Marina','Clienta','Patri','Mariví'];
const DEF_IDEAS=['Relación con la comida','Comer más','Fuerza','Mentalidad','Casos de éxito'];
const DEF_ESTILOS=['A cámara','POV','Lista','Voz en off','Entrevista','Reacción','Tutorial'];
let IDEAS=[...DEF_IDEAS],ESTILOS=[...DEF_ESTILOS],CTAS=[],LISTAS={};
function applyListas(l){LISTAS=l&&typeof l==='object'&&!Array.isArray(l)?l:{};const ok=a=>Array.isArray(a)&&a.length?a.map(x=>String(x).trim()).filter(Boolean):null;
  IDEAS=ok(LISTAS.ideas)||[...DEF_IDEAS];ESTILOS=ok(LISTAS.estilos)||[...DEF_ESTILOS];CTAS=(ok(LISTAS.ctas)||[]).map(x=>x.toUpperCase())}
function ctasAll(){const c=new Map();for(const p of items.values()){const k=String(p.cta||'').trim().toUpperCase();if(k)c.set(k,(c.get(k)||0)+1)}
  const base=CTAS.length?CTAS:[...c.keys()].sort((a,b)=>c.get(b)-c.get(a)||a.localeCompare(b));return base}
const IDEA_ALIAS={'puedes comer mas de lo que crees':'Comer más','no necesitas dieta, necesitas mejor relacion con la comida':'Relación con la comida','sin fuerza no hay cambio, y menos en menopausia':'Fuerza','en menopausia tienes que hacer fuerza':'Fuerza','tu momento es ahora: priorizate':'Mentalidad','es posible: casos reales':'Casos de éxito','testimonios':'Casos de éxito','cambio fisico':'Casos de éxito'};
const ideaOf=t=>{if(typeof t!=='string')return t;const k=t.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');return IDEA_ALIAS[k]||t.trim()};
const T=p=>p.titulo||p.angulo||p.tema||'Sin título';
const NUM=['visitas','visualizaciones','inicios','retenidas','respuestasCTA','seguidores','conversaciones','llamadas','ventas'];
const LAB={visitas:'Visitas',visualizaciones:'Visualizaciones',inicios:'Inician la reproducción',retenidas:'Ven más del X % del vídeo',respuestasCTA:'Respuestas CTA',seguidores:'Nuevos seguidores',conversaciones:'Conversaciones generadas',llamadas:'Llamadas agendadas',ventas:'Ventas'};
const TXT=['fecha','titulo','tema','formato','cta','lugar','estilo','guion','estado','linkMateriales','linkTestimonio','linkVideo','notion','fuente','actualizado'];
const LMEST=['Listo','Por preparar','No hace falta'];
const SCHEMA=[['id','texto','Nombre del documento; si falta se crea uno'],['fecha','AAAA-MM-DD','2026-12-05'],['titulo','texto','Título del reel: de qué va'],['tema','texto','Idea ganadora, el mensaje del vídeo: '+IDEAS.join(' / ')+'. Los vídeos que enseñan un cambio físico son «Casos de éxito»'],['formato','texto',FORMATOS.join(', ')],['quien','lista','["Carlos","Marina"]'],['cta','texto','Palabra clave: CAMBIO'],['lugar','texto','Dónde se graba: Casa, Cocina, Gimnasio…'],['estilo','texto','Cómo está hecho el vídeo: POV, A cámara, Lista…'],['guion','texto','Guion completo'],['estado','texto',ESTADOS.join(', ')],['linkMateriales','url https','Carpeta de brutos'],['linkTestimonio','url https','Materiales del testimonio'],['linkVideo','url https','Reel publicado'],['portada','/_blob/…','Imagen subida como asset de esta página'],['video','/_blob/…','Vídeo mp4 subido como asset de esta página'],...NUM.map(k=>[k,'número',LAB[k]]),['fuente','texto','"grokbot" si lo escribe el bot'],['actualizado','fecha ISO','Momento de la escritura']];

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=x=>String(x).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>{const[a,b,c]=String(s).split('-').map(Number);return new Date(a,(b||1)-1,c||1)};
const TODAY=ymd(new Date());
const addDays=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const diffDays=(a,b)=>Math.round((pd(a)-pd(b))/864e5);
const WD=['dom','lun','mar','mié','jue','vie','sáb'],MO=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const dshort=s=>{if(!s)return'';const d=pd(s);return`${WD[d.getDay()]} ${d.getDate()} ${MO[d.getMonth()]}`};
const relDay=s=>{const n=diffDays(s,TODAY);return n===0?'hoy':n===1?'mañana':n===-1?'ayer':n<0?`hace ${-n} días`:`en ${n} días`};
const num=v=>typeof v==='number'&&isFinite(v)?v:null;
const fmt=v=>v==null?'—':Math.round(v).toLocaleString('es-ES');
const pct=v=>v==null?'—':(v*100).toLocaleString('es-ES',{maximumFractionDigits:v<.1?2:0})+' %';
const dec=(v,d=1)=>v==null?'—':v.toLocaleString('es-ES',{maximumFractionDigits:d});
const https=u=>typeof u==='string'&&/^https:\/\//i.test(u.trim())?u.trim():'';
const ecls=e=>'e-'+String(e||PIPE[0]).split(' ')[0];
const quienOf=p=>Array.isArray(p.quien)?p.quien.filter(x=>typeof x==='string'):(typeof p.quien==='string'&&p.quien?[p.quien]:[]);
const ii=t=>IDEAS.indexOf(t);
const icol=t=>{const i=ii(t);return i<0?'var(--gr)':`var(--i${i%10})`};
const ideaTag=t=>t?`<span class="it" style="--ic:${icol(t)}"><i></i>${esc(t)}</span>`:'<span class="it none"><i></i>Sin idea</span>';
const stepOf=e=>e==='Reutilizar'?REUT:Math.max(0,PIPE.indexOf(e||PIPE[0]));

let items=new Map(),col=null,ready=false,readOnly=false,lms=new Map(),lmCol=null;
let cur=new Date();cur.setDate(1);
let wk=TODAY,pMode=localStorage.getItem('fmpPlan2')||'mes',ifil=new Set();
let sortK='fecha',sortD=-1,editId=null,pending=null;

function note(t){const n=$('#note');n.hidden=!t;n.textContent=t||''}
function toast(msg,undo){const t=$('#toast');t.innerHTML=`<span>${esc(msg)}</span>`+(undo?'<button class="btn" type="button" id="undo">Deshacer</button>':'');t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,6000);if(undo)$('#undo').onclick=()=>{t.hidden=true;undo()}}

/* ---------- métricas y semáforo ---------- */
/* Escalera para decidir qué impulsar con anuncios, todo por visualización:
   1 ventas ÷ visualizaciones → 2 llamadas ÷ visualizaciones → 3 respuestas al CTA ÷ visualizaciones → 4 gancho (impacto y visualizaciones).
   fv = visualizaciones de las piezas que tienen apuntado algún dato del embudo (las demás no cuentan en el denominador). */
const FUN=['respuestasCTA','conversaciones','llamadas','ventas'];
function agg(list){
  const s={n:list.length};let ri=0,rk=0,rr=0,rc=0,fv=0,fvV=0,fvL=0,fvR=0;
  for(const k of NUM){s[k]=0;s['h_'+k]=false}
  for(const p of list){
    for(const k of NUM){const v=num(p[k]);if(v!=null){s[k]+=v;s['h_'+k]=true}}
    const vz=num(p.visualizaciones);
    if(num(p.inicios)&&num(p.retenidas)!=null){ri+=p.inicios;rk+=p.retenidas}
    if(vz&&FUN.some(k=>num(p[k])!=null)){fv+=vz;fvV+=num(p.ventas)||0;fvL+=num(p.llamadas)||0;fvR+=num(p.respuestasCTA)||0}
    if(num(p.respuestasCTA)&&num(p.conversaciones)!=null){rr+=p.respuestasCTA;rc+=p.conversaciones}
  }
  Object.assign(s,{fv,fvV,fvL,fvR});
  s.impacto=ri?rk/ri:null;s.resp=rr?rc/rr:null;
  s.v10k=fv?fvV/fv*1e4:null;s.l10k=fv?fvL/fv*1e4:null;s.r10k=fv?fvR/fv*1e4:null;s.conv=fv?fvR/fv:null;
  s.funnel=fv>0;
  return s;
}
// orden de la escalera: ventas/visualiz. → llamadas/visualiz. → respuestas/visualiz. → impacto → visualizaciones
const ladder=(a,b)=>(b.v10k??-1)-(a.v10k??-1)||(b.l10k??-1)-(a.l10k??-1)||(b.r10k??-1)-(a.r10k??-1)||(b.impacto??-1)-(a.impacto??-1)||(b.visualizaciones||0)-(a.visualizaciones||0);
function verdict(s,base){
  if(!s.fv)return['gris',s.h_visualizaciones?'Faltan datos del CTA':'Sin datos'];
  if(s.fvV>0)return['verde','Impulsar: vende'];
  if(s.fvL>0)return s.l10k>=(base.l10k||0)?['verde','Impulsar: agenda']:['ambar','Probar: agenda poco'];
  if(s.fvR>0&&s.r10k>=(base.r10k||0))return['ambar','Probar: comentan'];
  return['rojo','No impulsar'];
}
function vIdea(s,base){
  if(!s.fv)return['gris','Faltan datos','○'];
  if(s.fvV>0&&s.v10k>=(base.v10k||0))return['verde','Vende: haz más','▲'];
  const rl=base.l10k?s.l10k/base.l10k:null;
  if(rl!=null&&rl>=1.15)return['verde','Agenda: haz más','▲'];
  if(rl!=null&&rl>=.75)return['ambar','Mantén','■'];
  if(base.r10k&&s.r10k/base.r10k>=1.15)return['ambar','Comentan, no agendan','■'];
  return['rojo','Haz menos','▼'];
}
// "1 cada 12.116" visualizaciones; coste estimado si se impulsa con un CPM dado
const oneIn=(n,d)=>!d?'—':n?'1 cada '+fmt(d/n):'Ninguna';
let CPM=Number(localStorage.getItem('fmpCPM'))||0;
const eur=v=>v.toLocaleString('es-ES',{maximumFractionDigits:v<10?1:0})+' €';
const costOf=(n,d)=>CPM&&n&&d?eur(d/n*CPM/1000):'';
// qué peldaño de la escalera explica el resultado
function stepLine(s){
  if(!s.fv)return'sin datos del embudo';
  if(s.fvV)return`${fmt(s.fvV)} ${s.fvV===1?'venta':'ventas'}: 1 cada ${fmt(s.fv/s.fvV)} visualizaciones`;
  if(s.fvL)return`${fmt(s.fvL)} ${s.fvL===1?'llamada':'llamadas'}: 1 cada ${fmt(s.fv/s.fvL)} visualizaciones`;
  if(s.fvR)return`${fmt(s.fvR)} respuestas al CTA: 1 cada ${fmt(s.fv/s.fvR)} visualizaciones`;
  return`ninguna respuesta en ${fmt(s.fv)} visualizaciones`;
}
const vPill=v=>`<span class="vd ${v[0]}">${v[2]?v[2]+' ':''}${esc(v[1])}</span>`;
const vdHTML=v=>`<span class="vd ${v[0]}"><span class="dot ${v[0]}"></span>${esc(v[1])}</span>`;
function ideaRows(list,base){return IDEAS.map(k=>{const ps=list.filter(p=>p.tema===k),s=agg(ps);return{k,ps,s,v:vIdea(s,base)}})}
const blobUrl=v=>{if(typeof v!=='string')return'';v=v.trim();if(/^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/[\w.\/-]+$/i.test(v))return v;if(/^\/_blob\/[\w.~:@+-]+$/.test(v))return v;if(/^[\w-]{8,}$/.test(v))return'/_blob/'+v;return''};
function cover(p){const c=blobUrl(p.portada);return c?`<img src="${esc(c)}" alt="" loading="lazy">`:`<div class="ph"><strong>${esc(p.cta||p.formato||'REEL')}</strong><span>${esc(T(p))}</span></div>`}
const luz=(v,a)=>v==null||!a?'':v/a>=1.2?'verde':v/a>=.8?'ambar':'rojo';
const visible=()=>[...items.values()];
const published=list=>list.filter(p=>p.fecha&&p.fecha<=TODAY&&p.estado!=='Descartado');
const lastDays=d=>{const from=d?addDays(TODAY,-d):'';return published(visible()).filter(p=>!from||p.fecha>=from)};
const upcoming=d=>{const to=addDays(TODAY,d);return visible().filter(p=>p.fecha&&p.fecha>=TODAY&&p.fecha<=to&&p.estado!=='Descartado'&&p.estado!=='Publicado')};
function nextFreeDay(){for(let i=1;i<90;i++){const k=addDays(TODAY,i);if(!visible().some(p=>p.fecha===k&&p.estado!=='Descartado'))return k}return addDays(TODAY,1)}

/* ---------- lead magnets ---------- */
const ctaKey=c=>String(c||'').trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ');
const lmId=k=>k.replace(/[^A-Z0-9_-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60)||'SIN';
const lmOf=cta=>{const k=ctaKey(cta);return k?(lms.get(lmId(k))||{cta:k,estado:''}):null};
function lmBadge(p){
  const l=lmOf(p.cta);if(!l)return'';const k=esc(ctaKey(p.cta));
  if(l.estado==='Listo')return`<button class="lm ok" type="button" data-lm="${k}" title="${esc(l.nombre||'Lead magnet listo')}">✓ ${k} · lead magnet listo</button>`;
  if(l.estado==='Por preparar')return`<button class="lm warn" type="button" data-lm="${k}">⚠ Preparar lead magnet ${k}</button>`;
  if(l.estado==='No hace falta')return`<button class="lm no" type="button" data-lm="${k}">${k} · sin lead magnet</button>`;
  return`<button class="lm ask" type="button" data-lm="${k}">¿Existe el lead magnet ${k}?</button>`;
}
const lmUses=k=>visible().filter(p=>p.estado!=='Descartado'&&ctaKey(p.cta)===k).sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)));
function lmRow(k,withUses){
  const l=lms.get(lmId(k))||{},e=l.estado||'',cls=e==='Listo'?'ok':e==='Por preparar'?'warn':e?'no':'ask';
  const uses=withUses?lmUses(k):null,nx=uses&&uses.find(p=>p.fecha>=TODAY);
  return`<div class="lmr ${cls}" data-lmkey="${esc(k)}"><div class="lmh"><b class="kw">${esc(k)}</b>${uses?`<span class="meta">${uses.length} ${uses.length===1?'pieza':'piezas'}${nx?` · la próxima sale el ${esc(dshort(nx.fecha))}`:''}</span>`:''}</div>
  <div class="seg3">${LMEST.map(x=>`<button type="button" data-lmset="${esc(x)}" aria-pressed="${e===x}">${x==='Listo'?'✓ Ya existe':x==='Por preparar'?'Hay que prepararlo':'No hace falta'}</button>`).join('')}</div>
  <div class="lmf"><input type="text" data-lmf="nombre" placeholder="Qué recibe: guía, clase, test…" aria-label="Qué recibe" value="${esc(l.nombre||'')}"><span class="lk"><input type="url" data-lmf="link" placeholder="https://… enlace al lead magnet" aria-label="Enlace al lead magnet" value="${esc(l.link||'')}">${https(l.link)?`<a href="${esc(https(l.link))}" target="_blank" rel="noopener">Abrir</a>`:''}</span></div></div>`;
}
async function saveLM(k,patch){
  if(!lmCol||readOnly)throw new Error('Solo puedes ver');
  const id=lmId(k),prev=lms.get(id)||{};
  const d={cta:k,estado:'',nombre:'',link:'',...prev,...patch,actualizado:new Date().toISOString()};delete d.id;
  for(const f of ['estado','nombre','link'])d[f]=typeof d[f]==='string'?d[f].trim():'';
  if(!LMEST.includes(d.estado))d.estado='';d.link=https(d.link);
  await lmCol.doc(id).set(d);
}
function openLM(k){$('#lmTit').textContent='Lead magnet de «'+k+'»';$('#lmBody').innerHTML=lmRow(k,true);$('#lmMsg').textContent='';const d=$('#lmDlg');if(!d.open)d.showModal()}
function refreshLMViews(){
  const a=document.activeElement,typing=a&&a.tagName==='INPUT';
  const d=$('#lmDlg');if(d.open&&!(typing&&d.contains(a))){const k=$('#lmBody [data-lmkey]');if(k)$('#lmBody').innerHTML=lmRow(k.dataset.lmkey,true)}
  if($('#dlg').open&&!(typing&&$('#fLM').contains(a)))renderFormLM();
}

/* ---------- pasos del proceso (configurables) ---------- */
let estDraft=null;
/* ---------- listas editables (ideas, estilos, CTA) ---------- */
const LCFG=[['ideas','Ideas ganadoras','El mensaje del vídeo. Si renombras una, sus piezas cambian solas.'],['estilos','Estilos de vídeo','Cómo está hecho: POV, a cámara, lista…'],['ctas','CTA','Palabras clave que pides en el vídeo.']];
let lDraft=null,lDirty=false;
function renderListasCfg(){const box=$('#lstCfg');if(!box)return;
  if(!lDraft)lDraft={ideas:IDEAS.map(v=>({v,o:v})),estilos:ESTILOS.map(v=>({v,o:v})),ctas:ctasAll().map(v=>({v,o:v}))};
  const ro=readOnly;
  box.innerHTML='<div class="lcols">'+LCFG.map(([k,t,h])=>`<div class="lcol"><h3>${t}</h3><p class="meta">${h}</p>${lDraft[k].map((x,i)=>`<div class="lrow">${k==='ideas'?`<i style="background:var(--i${i%10})"></i>`:''}<input data-lk="${k}" data-li="${i}" value="${esc(x.v)}" ${ro?'disabled':''}>${ro?'':`<button type="button" class="x" data-ldel="${k}" data-li="${i}" aria-label="Quitar">✕</button>`}</div>`).join('')}${ro?'':`<button type="button" class="addslot" data-ladd="${k}">+ Añadir</button>`}</div>`).join('')+'</div>'+
  (ro?'':'<div class="bar" style="margin-top:10px"><button class="btn primary" type="button" id="lSave">Guardar listas</button><span class="meta" id="lMsg" aria-live="polite"></span></div>');
}
$('#lstCfg')&&$('#lstCfg').addEventListener('input',e=>{const t=e.target;if(t.dataset.lk){lDraft[t.dataset.lk][+t.dataset.li].v=t.value;lDirty=true}});
$('#lstCfg')&&$('#lstCfg').addEventListener('click',async e=>{const t=e.target.closest('button');if(!t)return;
  lDirty=true;
  if(t.dataset.ladd){lDraft[t.dataset.ladd].push({v:'',o:''});renderListasCfg();const ins=$('#lstCfg').querySelectorAll(`input[data-lk="${t.dataset.ladd}"]`);ins[ins.length-1].focus();return}
  if(t.dataset.ldel){lDraft[t.dataset.ldel].splice(+t.dataset.li,1);renderListasCfg();return}
  if(t.id==='lSave'){const out={},ren={ideas:{},estilos:{},ctas:{}};
    for(const[k]of LCFG){const seen=new Set();out[k]=[];for(const x of lDraft[k]){let v=x.v.trim();if(k==='ctas')v=v.toUpperCase();if(!v||seen.has(v))continue;seen.add(v);out[k].push(v);if(x.o&&x.o!==v)ren[k][x.o]=v}}
    if(!out.ideas.length){$('#lMsg').textContent='Deja al menos una idea.';return}
    t.disabled=true;$('#lMsg').textContent='Guardando…';
    try{await window.fmpData.guardarListas({...LISTAS,...out},ren);LISTAS={...LISTAS,...out};applyListas(LISTAS);lDraft=null;lDirty=false;fillOptions();renderListasCfg();render();$('#lMsg')&&($('#lMsg').textContent='Guardado.')}
    catch(err){$('#lMsg').textContent='No se pudo guardar: '+(err.message||err);t.disabled=false}}
});
function renderEstadosCfg(){
  const box=$('#estCfg');if(!box)return;const db=window.fmpData||{};
  if(!estDraft)estDraft=EST.map(e=>({n:e.n,todo:e.todo||'',ayuda:e.ayuda||'',orig:e.n}));
  const cnt=n=>[...items.values()].filter(p=>(p.estado||PIPE[0])===n).length;
  if(!db.esAdmin){box.innerHTML=`<div class="flow">${PIPE.map(e=>`<span>${esc(e)}</span>`).join(' → ')}</div><p class="meta">Solo un administrador puede cambiar los pasos.</p>`;return}
  const last=estDraft.length-1;
  box.innerHTML=`<div class="ecfg">${estDraft.map((e,i)=>{const fixed=i===last;return`<div class="erow" data-i="${i}">
    <span class="enum">${i+1}</span>
    <input data-ef="n" value="${esc(e.n)}" ${fixed?'readonly title="Publicado siempre es el último paso: lo usa la conexión con Instagram"':''} aria-label="Nombre del paso ${i+1}" placeholder="Nombre del paso">
    <input data-ef="todo" value="${esc(e.todo)}" placeholder="${fixed?'—':'Qué toca hacer después'}" ${fixed?'readonly':''} aria-label="Qué toca hacer">
    <span class="eact">${fixed?'<span class="meta">fijo</span>':`<button type="button" class="ib" data-emove="-1" ${i===0?'disabled':''} title="Subir">↑</button><button type="button" class="ib" data-emove="1" ${i>=last-1?'disabled':''} title="Bajar">↓</button><button type="button" class="ib" data-edel title="Quitar${e.orig&&cnt(e.orig)?` (tiene ${cnt(e.orig)} piezas)`:''}">✕</button>`}</span>
  </div>`}).join('')}</div>
  <div class="bar"><button class="btn" type="button" data-eadd>+ Añadir paso</button><button class="btn primary" type="button" data-esave>Guardar pasos</button><button class="btn ghost" type="button" data-ereset>Descartar cambios</button><span class="meta" id="estMsg"></span></div>`;
}
function readEstDraft(){document.querySelectorAll('#estCfg .erow').forEach(r=>{const e=estDraft[+r.dataset.i];r.querySelectorAll('[data-ef]').forEach(inp=>e[inp.dataset.ef]=inp.value.trim())})}
document.addEventListener('click',async ev=>{
  const t=ev.target;if(!t.closest||!t.closest('#estCfg'))return;
  const row=t.closest('.erow'),i=row?+row.dataset.i:-1,msg=m=>{const x=$('#estMsg');if(x)x.textContent=m};
  if(t.closest('[data-emove]')){readEstDraft();const d=+t.closest('[data-emove]').dataset.emove,j=i+d;[estDraft[i],estDraft[j]]=[estDraft[j],estDraft[i]];renderEstadosCfg();return}
  if(t.closest('[data-edel]')){readEstDraft();const e=estDraft[i],n=e.orig?[...items.values()].filter(p=>(p.estado||PIPE[0])===e.orig).length:0;
    if(n){msg(`«${e.orig}» tiene ${n} piezas: muévelas a otro paso antes de quitarlo.`);return}estDraft.splice(i,1);renderEstadosCfg();return}
  if(t.closest('[data-eadd]')){readEstDraft();estDraft.splice(estDraft.length-1,0,{n:'',todo:'',ayuda:'',orig:null});renderEstadosCfg();const ins=document.querySelectorAll('#estCfg .erow input[data-ef="n"]');ins[ins.length-2]?.focus();return}
  if(t.closest('[data-ereset]')){estDraft=null;renderEstadosCfg();return}
  if(t.closest('[data-esave]')){readEstDraft();
    const names=estDraft.map(e=>e.n);
    if(names.some(n=>!n))return msg('Hay un paso sin nombre.');
    if(new Set(names.map(n=>n.toLowerCase())).size!==names.length)return msg('Hay dos pasos con el mismo nombre.');
    if(names.some(n=>['reutilizar','descartado'].includes(n.toLowerCase())))return msg('«Reutilizar» y «Descartado» ya existen aparte.');
    const ren={};estDraft.forEach(e=>{if(e.orig&&e.orig!==e.n)ren[e.orig]=e.n});
    const list=estDraft.map((e,k)=>({n:e.n,todo:k<estDraft.length-1?(e.todo||''):'',ayuda:e.ayuda||''}));
    const b=t.closest('[data-esave]');b.disabled=true;msg('Guardando…');
    try{await window.fmpData.guardarEstados(list,ren);msg('Guardado. Recargando…');setTimeout(()=>location.reload(),600)}
    catch(err){b.disabled=false;msg('No se pudo guardar: '+(err.message||err.code))}}
});

/* ---------- tarjeta de pieza ---------- */
function stepperOf(p){
  const st=stepOf(p.estado),cur=p.estado==='Reutilizar'?PIPE[REUT]:(p.estado||PIPE[0]);
  return`<div class="stp" role="group" aria-label="Estado">${PIPE.map((e,i)=>`<button type="button" class="${i<st?'on':''}${e===cur?' cur':''}" ${e===cur||readOnly?'disabled':''} data-setest="${esc(e)}" data-sid="${esc(p.id)}" title="${e===cur?'Ahora: ':'Marcar como '}${esc(e)}"><span>${esc(SHORT[e]||e)}</span></button>`).join('')}</div>`;
}

function card(p,o={}){
  const st=stepOf(p.estado),nx=NEXT[p.estado||PIPE[0]],n=p.fecha?diffDays(p.fecha,TODAY):null,pub=p.estado==='Publicado';
  let fl='';
  if(!pub&&n!=null){if(n<0)fl='<span class="fl bad">⏰ Se pasó la fecha</span>';else if(st<LISTO&&n<=2)fl=`<span class="fl bad">⚠ Sale ${n?relDay(p.fecha):'hoy'}</span>`;else if(st<GRAB&&n<=7)fl='<span class="fl warn">Toca grabar ya</span>'}
  if(st>=LISTO&&!pub)fl='<span class="fl good">✓ Listo</span>';
  const segs=PIPE.map((e,i)=>`<i class="${i<=st?'on':''}"></i>`).join('');
  const stepper=stepperOf(p);
  const body=`<div class="pch">${ideaTag(p.tema)}${o.date&&p.fecha?`<span class="dd">${esc(dshort(p.fecha))}</span>`:''}</div>
    <button class="pt" type="button" data-id="${esc(p.id)}">${esc(T(p))}</button>
    ${stepper}
    <div class="ps">${p.formato&&p.formato!=='Reel'?`<span>${esc(p.formato)}</span>`:''}${nx?`<span class="pn">Siguiente: <b>${esc(TODO[p.estado||PIPE[0]])}</b></span>`:''}${fl}</div>
    ${lmBadge(p)}`;
  if(o.big)return`<article class="pc big ${pub?'done':''}" style="--ic:${icol(p.tema)}"><button class="cv" type="button" data-ver="${esc(p.id)}" style="border:0;padding:0;cursor:pointer" aria-label="Ver">${cover(p)}</button><div class="bd">${body}</div></article>`;
  return`<article class="pc ${pub?'done':''}" data-card="${esc(p.id)}" draggable="true" style="--ic:${icol(p.tema)}">${body}</article>`;
}
async function setEstado(id,e){
  const p=items.get(id);if(!p||!e)return;const prev=p.estado||PIPE[0];
  try{await save(id,{...p,estado:e});toast(`«${T(p).slice(0,38)}»: ${e}`,()=>{const q=items.get(id);if(q)save(id,{...q,estado:prev}).catch(()=>{})})}
  catch(err){toast('No se pudo guardar: '+(err.message||err.code))}
}
async function moveTo(id,fecha){
  const p=items.get(id);if(!p||p.fecha===fecha)return;const prev=p.fecha;
  try{await save(id,{...p,fecha});toast(`Movido al ${dshort(fecha)}`,()=>{const q=items.get(id);if(q)save(id,{...q,fecha:prev}).catch(()=>{})})}
  catch(err){toast('No se pudo mover: '+(err.message||err.code))}
}

/* ---------- HOY ---------- */
function renderHoy(){
  const d=new Date(),dl=d.toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});
  $('#hoyT').textContent='Hoy, '+dl;
  const all=visible().filter(p=>p.estado!=='Descartado');
  const today=all.filter(p=>p.fecha===TODAY);
  const WEEKS=3,horizon=upcoming(WEEKS*7).filter(p=>p.fecha>TODAY);
  const pend=horizon.filter(p=>stepOf(p.estado)<LISTO).sort((a,b)=>a.fecha.localeCompare(b.fecha));
  const todayPend=today.filter(p=>p.estado!=='Publicado'&&stepOf(p.estado)<LISTO);
  const late=all.filter(p=>p.fecha&&p.fecha<TODAY&&p.fecha>=addDays(TODAY,-45)&&p.estado!=='Publicado').sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const keys=new Map();for(const p of [...today,...horizon]){const k=ctaKey(p.cta);if(!k)continue;const l=lmOf(p.cta);if(l.estado==='Por preparar'||!l.estado){if(!keys.has(k))keys.set(k,{l,first:p.fecha})}}
  const prep=[...keys].filter(([,v])=>v.l.estado==='Por preparar'),ask=[...keys].filter(([,v])=>!v.l.estado);
  const urg=pend.filter(p=>diffDays(p.fecha,TODAY)<=2);
  // estado general
  const probs=[];
  if(todayPend.length)probs.push(`${todayPend.length} de hoy sin terminar`);
  if(urg.length)probs.push(`${urg.length} sale${urg.length>1?'n':''} en 2 días y no está${urg.length>1?'n':''} list${urg.length>1?'as':'a'}`);
  if(prep.length)probs.push(`${prep.length} lead magnet${prep.length>1?'s':''} por preparar`);
  const sub=[today.length?`Hoy sale${today.length>1?'n':''} ${today.length}.`:'Hoy no sale nada.',pend.length?`${pend.length} pieza${pend.length>1?'s':''} por preparar en las próximas ${WEEKS} semanas.`:`Todo lo de las próximas ${WEEKS} semanas está listo.`].join(' ');
  $('#pulse').innerHTML=probs.length
    ?`<div class="status warn"><b>⚠ ${esc(probs.join(' · '))}</b><span>${esc(sub)}</span></div>`
    :`<div class="status ok"><b>✓ Estás al día</b><span>${esc(sub)}</span></div>`;
  // hoy
  $('#today').innerHTML=today.length?`<h2>Hoy se publica</h2><div class="hl">${today.map(p=>hrow(p,true)).join('')}</div>`:'';
  // lead magnets
  $('#lmAlert').innerHTML=(prep.length?`<div class="alert bad"><b>Prepara estos lead magnets:</b> ${prep.map(([k,v])=>`<button class="lm warn" type="button" data-lm="${esc(k)}">${esc(k)} · ${esc(dshort(v.first))}</button>`).join(' ')}</div>`:'')+
    (ask.length?`<div class="alert"><b>¿Existen estos lead magnets?</b> ${ask.map(([k])=>`<button class="lm ask" type="button" data-lm="${esc(k)}">${esc(k)}</button>`).join(' ')}</div>`:'');
  // próximas semanas, agrupado por semana
  const mon=x=>{const t=new Date(x+'T12:00:00');t.setDate(t.getDate()-((t.getDay()+6)%7));return t.toISOString().slice(0,10)};
  const thisMon=mon(TODAY),groups=new Map();
  for(const p of pend){const k=mon(p.fecha);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p)}
  const readyIn=k=>horizon.filter(p=>mon(p.fecha)===k&&stepOf(p.estado)>=LISTO).length;
  const wkName=k=>{const n=Math.round(diffDays(k,thisMon)/7);return n===0?'Esta semana':n===1?'La semana que viene':'Dentro de '+n+' semanas'};
  $('#todo').innerHTML=pend.length?[...groups].map(([k,ps])=>{const r=readyIn(k);return`<div class="wk"><h3>${wkName(k)} <span class="meta">· ${esc(dshort(k))}${r?` · ✓ ${r} lista${r>1?'s':''}`:''}</span></h3><div class="hl">${ps.map(p=>hrow(p)).join('')}</div></div>`}).join('')
    :`<div class="empty">✓ No hay nada pendiente en las próximas ${WEEKS} semanas.</div>`;
  // atrasadas: plegado
  const seen=late.filter(p=>num(p.visitas)||/instagram\.com/i.test(p.linkVideo||''));
  const show=renderHoy.allLate?late:late.slice(0,8);
  $('#late').innerHTML=late.length?`<details class="box"><summary>Con la fecha pasada y sin marcar como publicadas (${late.length})</summary>
    ${seen.length?`<div class="alert" style="margin-top:10px"><span>${seen.length} ya tienen visitas o enlace de Instagram: seguramente se publicaron.</span><button class="btn primary" type="button" data-bulkpub>Marcar esas ${seen.length} como publicadas</button></div>`:''}
    <div class="late">${show.map(p=>`<div class="lr">${ideaTag(p.tema)}<span class="dd">${esc(dshort(p.fecha))}</span><span class="t">${esc(T(p))} <span class="meta">· ${esc(p.estado||PIPE[0])}${num(p.visitas)?' · '+fmt(p.visitas)+' visitas':''}</span></span><span class="acts"><button class="btn" type="button" data-setest="Publicado" data-sid="${esc(p.id)}">✓ Publicado</button><button class="btn" type="button" data-id="${esc(p.id)}">Cambiar fecha</button><button class="btn ghost" type="button" data-setest="Descartado" data-sid="${esc(p.id)}">Descartar</button></span></div>`).join('')}</div>
    ${late.length>8?`<button class="btn more" type="button" data-allate>${renderHoy.allLate?'Ver menos':'Ver las '+late.length}</button>`:''}</details>`:'';
  renderDecisions();
}
function hrow(p,isToday){
  const n=diffDays(p.fecha,TODAY),st=stepOf(p.estado),nx=NEXT[p.estado||PIPE[0]],pub=p.estado==='Publicado';
  const fl=pub?'<span class="fl good">✓ Publicado</span>':st>=LISTO?'<span class="fl good">✓ Listo</span>':(!isToday&&n<=2)?`<span class="fl bad">Sale ${esc(relDay(p.fecha))}</span>`:(st<GRAB&&n<=7)?'<span class="fl warn">Toca grabar</span>':'';
  return`<div class="hr" style="--ic:${icol(p.tema)}">
    <div class="hh"><span class="dd">${isToday?'Hoy':esc(dshort(p.fecha))}</span><button class="pt" type="button" data-id="${esc(p.id)}">${esc(T(p))}</button>${fl}</div>
    ${stepperOf(p)}
    ${nx&&!pub&&st<LISTO?`<div class="hn">Siguiente: <b>${esc(TODO[p.estado||PIPE[0]])}</b>${p.cta?` <span class="meta">· CTA ${esc(p.cta)}</span>`:''}</div>`:''}
  </div>`;
}
function renderDecisions(){
  const list=lastDays(365),base=agg(list),rows=ideaRows(list,base),up=upcoming(28),cnt=k=>up.filter(p=>p.tema===k).length;
  const out=[];
  const topR=list.map(p=>({p,s:agg([p])})).filter(x=>x.s.fv&&(x.s.fvV||x.s.fvL||x.s.fvR)).sort((a,b)=>ladder(a.s,b.s))[0];
  if(topR){const{p,s}=topR,c=costOf(s.fvV||s.fvL||s.fvR,s.fv);
    out.push(`<div class="dc verde"><h3>Impulsa con anuncios «${esc(T(p))}»</h3><p>Es el reel que mejor convierte por visualización: ${esc(stepLine(s))}${c?` (≈ ${c} cada una con tu CPM)`:''}. Ponlo en retargeting y haz una variante con otro gancho y el mismo CTA (${esc(p.cta||'—')}).</p><div class="acts"><button class="btn" type="button" data-ver="${esc(p.id)}">Ver el reel</button><button class="btn primary" type="button" data-variant="${esc(p.id)}">Hacer variante</button></div></div>`)}
  const ranked=rows.filter(r=>r.s.fv).sort((a,b)=>ladder(a.s,b.s)),best=ranked[0]&&(ranked[0].s.fvV||ranked[0].s.fvL||ranked[0].s.fvR)?ranked[0]:null;
  if(best)out.push(`<div class="dc verde"><h3>Haz más «${esc(best.k)}»</h3><p>Es la idea que mejor convierte: ${esc(stepLine(best.s))} (media de la cuenta: ${best.s.fvV?oneIn(base.fvV,base.fv):best.s.fvL?oneIn(base.fvL,base.fv):oneIn(base.fvR,base.fv)}). En las próximas 4 semanas tiene ${cnt(best.k)} de ${up.length} piezas.</p><div class="acts"><button class="btn primary" type="button" data-plan="${esc(best.k)}">+ Planificar una</button></div></div>`);
  const worst=ranked.filter(r=>r.v[0]==='rojo'&&r!==best).pop();
  if(worst)out.push(`<div class="dc rojo"><h3>Menos «${esc(worst.k)}»</h3><p>Es la que peor convierte: ${esc(stepLine(worst.s))}. Tienes ${cnt(worst.k)} planificadas en 4 semanas: cambia alguna por «${esc(best?best.k:'la idea verde')}» o prueba otro CTA.</p><div class="acts"><button class="btn" type="button" data-seeidea="${esc(worst.k)}">Ver cuáles</button></div></div>`);
  else{const g=rows.find(r=>r.v[0]==='gris'&&cnt(r.k)>0);if(g)out.push(`<div class="dc"><h3>Mide «${esc(g.k)}»</h3><p>Sus reels no tienen respuestas, llamadas ni ventas apuntadas, así que no sabemos si vende. Tienes ${cnt(g.k)} planificadas: apunta esos datos (o que lo haga grokbot).</p><div class="acts"><button class="btn" type="button" data-seeidea="${esc(g.k)}">Ver cuáles</button></div></div>`)}
  if(!$('#decs'))return;
  $('#decs').innerHTML=out.join('')||'<div class="empty">Cuando apuntes llamadas y ventas en los reels publicados, aquí aparecerá qué hacer.</div>';
  const mx=Math.max(1,...IDEAS.map(cnt)),none=up.filter(p=>ii(p.tema)<0).length;
  $('#mix').innerHTML=rows.map(r=>`<div class="mr" style="--ic:${icol(r.k)}">${ideaTag(r.k)}<span class="bw" title="${cnt(r.k)} piezas"><i style="width:${(cnt(r.k)/mx*100).toFixed(1)}%"></i></span><span class="n">${cnt(r.k)}</span>${vPill(r.v)}</div>`).join('')+(none?`<p class="meta">Y ${none} sin idea asignada.</p>`:'');
}

/* ---------- PLANIFICAR ---------- */
const weekStart=s=>{const d=pd(s);d.setDate(d.getDate()-((d.getDay()+6)%7));return ymd(d)};
let flt={};try{flt=JSON.parse(localStorage.getItem('fmpFlt')||'{}')||{}}catch{flt={}}
const FLT=[['estado','Estado'],['formato','Formato'],['estilo','Estilo'],['tema','Idea'],['cta','CTA'],['quien','Quién'],['lugar','Lugar']];
const fval=(p,k)=>k==='quien'?quienOf(p):k==='cta'?[ctaKey(p.cta)]:k==='estado'?[p.estado||PIPE[0]]:[String(p[k]||'').trim()];
function passF(p){for(const[k]of FLT){const v=flt[k];if(v&&!fval(p,k).includes(v))return false}return true}
function planList(){return visible().filter(p=>p.estado!=='Descartado'&&passF(p)&&(!ifil.size||ifil.has(p.tema)))}
function renderFilters(){
  const all=visible().filter(p=>p.estado!=='Descartado'),opts=k=>{const c=new Map();for(const p of all)for(const v of fval(p,k))if(v)c.set(v,(c.get(v)||0)+1);
    let a=[...c.keys()];if(k==='estado')a=ESTADOS.filter(e=>c.has(e));else if(k==='tema')a=IDEAS.filter(e=>c.has(e)).concat(a.filter(x=>!IDEAS.includes(x)).sort());else a.sort((x,y)=>(c.get(y)-c.get(x))||x.localeCompare(y));return a};
  const n=Object.values(flt).filter(Boolean).length;
  $('#fBar').innerHTML=FLT.map(([k,l])=>`<label class="fsel ${flt[k]?'on':''}"><span>${l}</span><select data-flt="${k}" aria-label="Filtrar por ${l}"><option value="">Todos</option>${opts(k).map(v=>`<option ${flt[k]===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`).join('')+(n?`<button class="btn ghost" type="button" id="fClear">Quitar filtros (${n})</button>`:'');
}
$('#fBar').addEventListener('change',e=>{const k=e.target.dataset&&e.target.dataset.flt;if(!k)return;if(e.target.value)flt[k]=e.target.value;else delete flt[k];try{localStorage.setItem('fmpFlt',JSON.stringify(flt))}catch{}renderPlan()});
$('#fBar').addEventListener('click',e=>{if(e.target.id==='fClear'){flt={};try{localStorage.removeItem('fmpFlt')}catch{}renderPlan()}});

/* ---------- plantilla semanal (texto libre) ---------- */
// PLAN = {filas:['Publicación 1',...], celdas:{'fila-dia':'texto libre'}}; dia 0 = lunes.
let PLAN={filas:[],celdas:{}},planT=null;const DOW=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const dowOf=k=>(pd(k).getDay()+6)%7;
function normPlan(x){
  if(x&&!Array.isArray(x)&&Array.isArray(x.filas))return{filas:x.filas.map(String).slice(0,30),celdas:Object.fromEntries(Object.entries(x.celdas||{}).filter(([k,v])=>/^\d+-[0-6]$/.test(k)&&typeof v==='string'))};
  const out={filas:[],celdas:{}},n=[0,0,0,0,0,0,0];
  for(const o of Array.isArray(x)?x:[]){if(!(o&&o.d>=0&&o.d<7))continue;const f=n[o.d]++;while(out.filas.length<=f)out.filas.push('Publicación '+(out.filas.length+1));
    out.celdas[f+'-'+o.d]=[o.formato,o.tema,o.cta?String(o.cta).toUpperCase():''].filter(Boolean).join(' · ')}
  return out;
}
const FMT_RX=[[/\breels?\b|v[ií]deo/i,'Reel'],[/carrusel/i,'Carrusel'],[/historia|stor(y|ies)/i,'Historias'],[/infograf/i,'Infografía'],[/directo|live/i,'Directo']];
function leerHueco(t){
  const fm=(FMT_RX.find(([r])=>r.test(t))||[])[1]||'',k=' '+ctaKey(t).replace(/[^A-Z0-9Ñ ]/g,' ')+' ';
  const known=[...new Set([...items.values()].map(p=>ctaKey(p.cta)).filter(Boolean))].sort((x,y)=>y.length-x.length);
  const cta=known.find(c=>k.includes(' '+c+' '))||((t.match(/\b[A-ZÁÉÍÓÚÑ]{3,}\b/)||[])[0]||'');
  const tema=IDEAS.find(i=>t.toLowerCase().includes(i.toLowerCase()))||'';
  return{formato:fm,cta,tema};
}
const slotsDe=d=>PLAN.filas.map((_,f)=>({f,d,txt:(PLAN.celdas[f+'-'+d]||'').trim()})).filter(x=>x.txt);
// Reparte las piezas del día entre los huecos de la plantilla: devuelve los huecos sin cubrir.
function huecosLibres(k,ps){
  const slots=slotsDe(dowOf(k)).map(x=>({...x,...leerHueco(x.txt)}));if(!slots.length)return[];
  const libres=[...ps],faltan=[];
  const score=(p,x)=>(x.formato&&p.formato!==x.formato?-9:0)+(x.cta&&ctaKey(p.cta)===ctaKey(x.cta)?2:0)+(x.tema&&p.tema===x.tema?1:0);
  for(const x of slots){let bi=-1,bs=-1;libres.forEach((p,j)=>{const sc=score(p,x);if(sc>bs){bs=sc;bi=j}});if(bi>=0&&bs>=0)libres.splice(bi,1);else faltan.push(x)}
  return faltan;
}
const ghosts=(k,ps)=>k<TODAY?'':huecosLibres(k,ps).map(x=>`<button class="gslot" type="button" data-slot="${x.f}-${x.d}" data-sday="${k}" title="Hueco de la plantilla: crear pieza">+ ${esc(x.txt)}</button>`).join('');
function planCover(days){let tot=0,fal=0;const all=visible().filter(p=>p.estado!=='Descartado');for(const k of days){if(k<TODAY)continue;const ps=all.filter(p=>p.fecha===k);tot+=slotsDe(dowOf(k)).length;fal+=huecosLibres(k,ps).length}return{tot,fal}}
function planResumen(days,lbl){
  if(!PLAN.filas.length||!Object.values(PLAN.celdas).some(v=>v.trim()))return'<span class="meta">Escribe qué publicas cada día y el calendario te marcará los huecos libres.</span>';
  const cv=planCover(days);return cv.tot?(cv.fal?`<span class="pill bad">${cv.fal} de ${cv.tot} huecos sin pieza ${lbl}</span>`:`<span class="pill good">✓ Plantilla cubierta ${lbl}</span>`):'';
}
function renderPlanT(days,lbl){
  const box=$('#planT');if(!box)return;
  if(box.contains(document.activeElement)&&/TEXTAREA|INPUT/.test(document.activeElement.tagName)){const s=box.querySelector('summary .st');if(s)s.innerHTML=planResumen(days,lbl);return}
  const ro=readOnly;
  const head=`<tr><th></th>${DOW.map(d=>`<th>${d}</th>`).join('')}</tr>`;
  const rows=PLAN.filas.map((n,f)=>`<tr><th><input class="rn" data-fila="${f}" value="${esc(n)}" placeholder="Fila" ${ro?'disabled':''}>${ro?'':`<button type="button" class="x" data-fdel="${f}" aria-label="Quitar fila">✕</button>`}</th>${DOW.map((_,d)=>`<td><textarea data-cel="${f}-${d}" rows="2" placeholder="—" ${ro?'disabled':''}>${esc(PLAN.celdas[f+'-'+d]||'')}</textarea></td>`).join('')}</tr>`).join('');
  box.innerHTML=`<details ${localStorage.getItem('fmpPlanT')==='0'?'':'open'} id="planD"><summary><b>Plantilla semanal</b> <span class="st">${planResumen(days,lbl)}</span></summary>
  <div class="scroll"><table class="ptab">${head}${rows}</table></div>
  <div class="bar" style="margin-top:8px">${ro?'':`<button class="btn" type="button" id="plAdd">+ Fila</button><button class="btn ghost" type="button" id="plSug">Sugerir según las últimas 8 semanas</button>`}<span class="sp"></span><span class="meta" id="plMsg" aria-live="polite">${ro?'':'Escribe lo que quieras. Si pones el formato (reel, carrusel…) o la palabra CTA, se rellenan solos al crear la pieza.'}</span></div></details>`;
}
function sugerirPlan(){
  const from=addDays(TODAY,-56),ps=visible().filter(p=>p.fecha>=from&&p.fecha<TODAY&&p.estado!=='Descartado'),out={filas:[],celdas:{}};
  for(let d=0;d<7;d++){const dia=ps.filter(p=>dowOf(p.fecha)===d),n=Math.min(3,Math.round(dia.length/8));if(!n)continue;
    const top=f=>{const c={};for(const p of dia){const v=f(p);if(v)c[v]=(c[v]||0)+1}return Object.entries(c).sort((a,b)=>b[1]-a[1]).map(x=>x[0])};
    const fm=top(p=>p.formato),ct=top(p=>ctaKey(p.cta)),tm=top(p=>IDEAS.includes(p.tema)?p.tema:'');
    for(let i=0;i<n;i++){while(out.filas.length<=i)out.filas.push('Publicación '+(out.filas.length+1));out.celdas[i+'-'+d]=[fm[i]||fm[0]||'Reel',tm[i]||'',ct[i]||''].filter(Boolean).join(' · ')}}
  return out;
}
function guardarPlanLuego(){if(readOnly)return;clearTimeout(planT);const m=$('#plMsg');if(m)m.textContent='Guardando…';
  planT=setTimeout(async()=>{try{await window.fmpData.guardarPlan(PLAN);const m=$('#plMsg');if(m)m.textContent='Guardado.'}catch(err){const m=$('#plMsg');if(m)m.textContent='No se pudo guardar: '+(err.message||err)}},700)}
const confirmPlan=()=>{const m=$('#plMsg');if(m&&m.dataset.ask!=='1'){m.dataset.ask='1';m.textContent='Esto sustituye la plantilla actual. Pulsa otra vez para confirmar.';return false}if(m)m.dataset.ask='';return true};
$('#planT').addEventListener('input',e=>{const t=e.target;
  if(t.dataset.cel!=null){const v=t.value;if(v.trim())PLAN.celdas[t.dataset.cel]=v;else delete PLAN.celdas[t.dataset.cel];t.style.height='auto';t.style.height=t.scrollHeight+'px'}
  else if(t.dataset.fila!=null)PLAN.filas[+t.dataset.fila]=t.value;else return;
  guardarPlanLuego();});
$('#planT').addEventListener('focusout',e=>{if(e.target.dataset&&e.target.dataset.cel!=null)setTimeout(()=>{if(!$('#planT').contains(document.activeElement))renderPlan()},0)});
$('#planT').addEventListener('toggle',e=>{if(e.target.id==='planD')try{localStorage.setItem('fmpPlanT',e.target.open?'1':'0')}catch{}},true);
$('#planT').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
  if(t.id==='plAdd'){PLAN.filas.push('Publicación '+(PLAN.filas.length+1));guardarPlanLuego();renderPlan();return}
  if(t.dataset.fdel!=null){const f=+t.dataset.fdel,c={};for(const[k,v]of Object.entries(PLAN.celdas)){const[r,d]=k.split('-').map(Number);if(r<f)c[k]=v;else if(r>f)c[(r-1)+'-'+d]=v}PLAN.filas.splice(f,1);PLAN.celdas=c;guardarPlanLuego();renderPlan();return}
  if(t.id==='plSug'){const sg=sugerirPlan();if(!sg.filas.length){$('#plMsg').textContent='No hay suficientes publicaciones recientes.';return}
    if(Object.values(PLAN.celdas).some(v=>v.trim())&&!confirmPlan())return;PLAN=sg;guardarPlanLuego();renderPlan();return}
});
function renderPlan(){
  if(!lDirty&&!($('#props')&&$('#props').contains(document.activeElement))){lDraft=null;renderListasCfg()}
  document.querySelectorAll('#pMode button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===pMode));
  $('#ifil').innerHTML=`<button type="button" data-if="" aria-pressed="${!ifil.size}">Todas las ideas</button>`+IDEAS.map(k=>`<button type="button" data-if="${esc(k)}" aria-pressed="${ifil.has(k)}" style="--ic:${icol(k)}"><i></i>${esc(k)}</button>`).join('');
  const lm=pMode==='lm',board=pMode==='tablero';
  $('#ifil').hidden=true;$('#fBar').hidden=lm;$('#planT').hidden=lm||board;if(!lm)renderFilters();$('#prev').hidden=$('#next').hidden=$('#pTitle').hidden=$('#hoyBtn').hidden=lm||board;$('#pRange').hidden=!board;
  if(lm){if(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#pBody input'))return;renderLMs();return}
  const list=planList();
  if(pMode==='semana')renderWeek(list);else if(pMode==='mes')renderMonth(list);else renderBoard(list);
}
function renderWeek(list){
  const s=weekStart(wk),e=addDays(s,6),a=pd(s),b=pd(e);renderPlanT([0,1,2,3,4,5,6].map(i=>addDays(s,i)),'esta semana');
  $('#pTitle').textContent=`${a.getDate()}${a.getMonth()!==b.getMonth()?' '+MO[a.getMonth()]:''} – ${b.getDate()} ${MO[b.getMonth()]} ${b.getFullYear()}`;
  let h='<div class="week">';
  for(let i=0;i<7;i++){const k=addDays(s,i),ps=list.filter(p=>p.fecha===k).sort((x,y)=>T(x).localeCompare(T(y))),d=pd(k);
    h+=`<section class="wd ${k===TODAY?'today':''}" data-day="${k}"><header><span>${d.toLocaleDateString('es-ES',{weekday:'long'})} ${d.getDate()}</span>${k===TODAY?'<span class="tg">Hoy</span>':''}</header>${ps.map(p=>calChip(p,k)).join('')}${ghosts(k,allDay(k))}<button class="addd" type="button" data-new="${k}">+ Añadir</button></section>`}
  $('#pBody').innerHTML=h+'</div>';
}
const allDay=k=>visible().filter(p=>p.fecha===k&&p.estado!=='Descartado');
const estW=e=>{e=e||PIPE[0];return SHORT[e]||e.split(/\s+/)[0]};
function calChip(p,k){
  const e=p.estado||PIPE[0],st=stepOf(e),l=lmOf(p.cta),warn=l&&l.estado==='Por preparar',late=k<TODAY&&e!=='Publicado',urg=!late&&st<LISTO&&diffDays(k,TODAY)<=2&&k>=TODAY;
  const cls=e==='Publicado'?'pub':e==='Descartado'?'desc':st>=LISTO?'ok':st>=GRAB?'mid':'ini';
  const fm=p.formato||p.estilo?`<span class="cg fm">${esc([p.formato==='Carrusel'?'▦ Carrusel':p.formato==='Reel'?'▶ Reel':p.formato,p.estilo].filter(Boolean).join(' · '))}</span>`:'';
  return`<button class="chip" type="button" draggable="true" data-id="${esc(p.id)}" title="${esc(T(p)+' · '+e)}"><span class="t">${late||urg?'<span class="w">⚠</span> ':''}${esc(T(p))}</span><span class="k">${fm}<span class="cg es ${cls}"><i></i>${esc(estW(e))}</span>${p.cta?`<span class="cg cta">${esc(String(p.cta).toUpperCase())}${warn?' · LM':''}</span>`:''}${p.lugar?`<span class="cg lg">📍 ${esc(p.lugar)}</span>`:''}</span></button>`;
}
function renderMonth(list){
  const y=cur.getFullYear(),m=cur.getMonth();
  const ml=cur.toLocaleDateString('es-ES',{month:'long',year:'numeric'});$('#pTitle').textContent=ml.charAt(0).toUpperCase()+ml.slice(1);
  const first=new Date(y,m,1),start=new Date(y,m,1-((first.getDay()+6)%7)),by={};{const ds=[],nd=new Date(y,m+1,0).getDate();for(let i=1;i<=nd;i++)ds.push(ymd(new Date(y,m,i)));renderPlanT(ds,'este mes')}
  for(const p of list)(by[p.fecha]??=[]).push(p);
  let h='<div class="dow"><div>Lun</div><div>Mar</div><div>Mié</div><div>Jue</div><div>Vie</div><div>Sáb</div><div>Dom</div></div><div class="cal">';
  for(let i=0;i<42;i++){
    const d=new Date(start);d.setDate(start.getDate()+i);if(i===35&&d.getMonth()!==m)break;
    const k=ymd(d),ps=(by[k]||[]).sort((a,b)=>T(a).localeCompare(T(b)));
    h+=`<div class="day ${d.getMonth()!==m?'out':''} ${k===TODAY?'today':''} ${ps.length?'':'none'}" data-d="${k}"><div class="dh"><span class="dn"><span class="wkd">${esc(d.toLocaleDateString('es-ES',{weekday:'long'}))} </span>${d.getDate()}</span><button class="add" type="button" data-new="${k}" aria-label="Nueva pieza el ${d.getDate()}">+</button></div>`+
      ps.map(p=>calChip(p,k)).join('')+ghosts(k,allDay(k))+`</div>`;
  }
  $('#pBody').innerHTML=h+'</div><p class="meta" style="margin-top:8px">⚠ = va tarde o urge; LM = lead magnet por preparar. Arrastra una pieza a otro día para moverla.</p>';
}
function renderBoard(list){
  const r=+$('#pRange').value,to=r?addDays(TODAY,r):'9999-12-31',from=addDays(TODAY,-14);
  const colOf=p=>p.estado==='Reutilizar'?PIPE[REUT]:(PIPE.includes(p.estado)?p.estado:PIPE[0]);
  const old=addDays(TODAY,-30),inR=p=>p.estado==='Publicado'?(p.fecha>=from&&p.fecha<=TODAY):(!p.fecha||(p.fecha<=to&&p.fecha>=old));
  const sel=list.filter(inR);
  $('#pBody').innerHTML='<div class="board">'+PIPE.map(e=>{const ps=sel.filter(p=>colOf(p)===e).sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)));
    return`<section class="col" data-col="${esc(e)}"><header><b><span>${esc(e)}</span><span>${ps.length}</span></b><span>${esc(COLHELP[e])}</span></header>${ps.map(p=>card(p,{date:1})).join('')||'<span class="meta" style="padding:4px">Nada aquí</span>'}</section>`}).join('')+'</div><p class="meta" style="margin-top:8px">Arrastra una tarjeta a otra columna para cambiar su estado, o pulsa el paso en la tarjeta.</p>';
}
function renderLMs(){
  const keys=new Map();
  for(const p of visible()){if(p.estado==='Descartado')continue;const k=ctaKey(p.cta);if(!k)continue;const e=keys.get(k)||{k,n:0,next:null};e.n++;if(p.fecha>=TODAY&&(!e.next||p.fecha<e.next))e.next=p.fecha;keys.set(k,e)}
  for(const l of lms.values()){const k=ctaKey(l.cta);if(k&&!keys.has(k))keys.set(k,{k,n:0,next:null})}
  const arr=[...keys.values()].sort((a,b)=>(a.next?0:1)-(b.next?0:1)||String(a.next).localeCompare(String(b.next))||b.n-a.n);
  const st=k=>(lms.get(lmId(k))||{}).estado||'';
  const c={prep:arr.filter(x=>st(x.k)==='Por preparar').length,ask:arr.filter(x=>!st(x.k)).length,ok:arr.filter(x=>st(x.k)==='Listo').length};
  $('#pBody').innerHTML=`<p class="sub">Cada palabra clave (CTA) entrega algo: una guía, una clase, un test… Marca si ya existe o si hay que prepararlo. Así cada pieza del calendario avisa si su lead magnet no está.</p>
  <div class="lmsum"><span class="pill bad">⚠ ${c.prep} por preparar</span><span class="pill">${c.ask} sin marcar</span><span class="pill good">✓ ${c.ok} listos</span></div>
  <div class="lml">${arr.map(x=>lmRow(x.k,true)).join('')||'<div class="empty">Aún no hay piezas con CTA.</div>'}</div>`;
}

/* ---------- RESULTADOS ---------- */
let showAllR=false,mapPts=[],panelBase=null;
const fdate=s=>s?pd(s).toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'2-digit'}):'';
const NAMES={tema:'idea ganadora',cta:'CTA',formato:'formato',quien:'persona'};
function groupKeys(p,g){if(g==='quien')return quienOf(p);const v=g==='cta'?ctaKey(p.cta):String(p[g]||'');return[v.trim()]}
function renderRes(){
  const days=+$('#per').value,list=lastDays(days),base=panelBase=agg(list),rows=ideaRows(list,base);
  if(document.activeElement!==$('#cpm'))$('#cpm').value=CPM||'';
  const top=list.map(p=>({p,s:agg([p])})).filter(x=>x.s.fv).sort((a,b)=>ladder(a.s,b.s));
  const lead=top[0];
  if(lead){const{p,s}=lead;$('#lead').innerHTML=`Impulsa <em>«${esc(T(p))}»</em>`;
    $('#leadSub').textContent=`Es el reel que mejor convierte por visualización: ${stepLine(s)}${costOf(s.fvV||s.fvL||s.fvR,s.fv)?` (unos ${costOf(s.fvV||s.fvL||s.fvR,s.fv)} cada ${s.fvV?'venta':s.fvL?'llamada':'respuesta'} con tu CPM)`:''}. Idea: ${p.tema||'sin idea'} · CTA ${p.cta||'—'}.`}
  else{$('#lead').textContent='Qué reel impulsar con anuncios';$('#leadSub').textContent='Cuando los reels tengan visualizaciones y respuestas, llamadas o ventas apuntadas, aquí aparecerá el que más vende por visualización.'}
  const kc=(n,lbl)=>{const c=costOf(n,base.fv);return c?`unos ${c} cada ${lbl}`:`${fmt(n)} en total`};
  $('#kpis').innerHTML=[
    ['Ventas',oneIn(base.fvV,base.fv),kc(base.fvV,'venta'),1],
    ['Llamadas',oneIn(base.fvL,base.fv),kc(base.fvL,'llamada'),1],
    ['Respuestas al CTA',oneIn(base.fvR,base.fv),kc(base.fvR,'respuesta')],
    ['% impacto (gancho)',pct(base.impacto),base.impacto==null?'faltan inicios y retenidas':'media de la cuenta'],
    ['Visualizaciones',fmt(base.visualizaciones),`${fmt(list.filter(p=>p.estado==='Publicado'||num(p.visualizaciones)).length)} piezas`]
  ].map(k=>`<div class="kpi ${k[3]?'money':''}"><b>${k[1]}</b><span>${k[0]}${k[1].startsWith('1 cada')?' (visualiz.)':''}</span><small>${esc(k[2])}</small></div>`).join('');
  const mcell=(lbl,n,d,rate,brate,main)=>{const c=costOf(n,d);
    return`<div class="mc ${n>0?luz(rate,brate):''} ${main?'main':''}"><span>${lbl}</span><b>${oneIn(n,d)}</b><small>${c?'≈ '+c+' cada una':(n?fmt(n)+' en ':'en ')+fmt(d)+' visualiz.'}</small></div>`};
  const shown=showAllR?top:top.slice(0,10);
  $('#cand').innerHTML=shown.map(({p,s},i)=>{const v=verdict(s,base),st=s.fvV?'v':s.fvL?'l':'r',few=(s.fvV||s.fvL||s.fvR)===1;
    return`<div class="cr ${v[0]}"><span class="no">${i+1}</span><button class="th" type="button" data-ver="${esc(p.id)}" aria-label="Ver ${esc(T(p))}">${cover(p)}</button>
    <div class="ci"><button class="pt" type="button" data-ver="${esc(p.id)}">${esc(T(p))}</button><div class="meta">${ideaTag(p.tema)}<span>${esc(fdate(p.fecha))} · ${esc(p.cta||'sin CTA')} · ${fmt(num(p.visualizaciones))} visualiz.${s.impacto!=null?' · impacto '+pct(s.impacto):''}</span></div>${vdHTML(v)}${few&&v[0]!=='rojo'?'<span class="meta">Solo 1 dato: confírmalo con un presupuesto pequeño</span>':''}</div>
    <div class="mcs">${mcell('Ventas',s.fvV,s.fv,s.v10k,base.v10k,st==='v')}${mcell('Llamadas',s.fvL,s.fv,s.l10k,base.l10k,st==='l')}${mcell('Respuestas CTA',s.fvR,s.fv,s.r10k,base.r10k,st==='r')}</div></div>`}).join('')||'<div class="empty">Todavía ningún reel tiene visualizaciones con respuestas al CTA, llamadas o ventas apuntadas.</div>';
  $('#rMore').hidden=top.length<=10;$('#rMore').textContent=showAllR?'Ver menos':`Ver los ${top.length} reels con datos`;
  // ideas con la misma escalera
  const icell=(n,d,rate,brate)=>`<td class="n m ${n>0?luz(rate,brate):''}"><b>${oneIn(n,d)}</b><small>${d?fmt(n)+' en total':''}</small></td>`;
  $('#itbl').innerHTML=`<thead><tr><th>Idea ganadora</th><th>Veredicto</th><th class="n">Ventas</th><th class="n">Llamadas</th><th class="n">Respuestas CTA</th><th class="n">% impacto</th><th class="n">Visualiz.</th><th class="n">Piezas</th></tr></thead><tbody>`+
    [...rows].sort((a,b)=>ladder(a.s,b.s)).map(r=>`<tr><td>${ideaTag(r.k)}</td><td>${vPill(r.v)}</td>${icell(r.s.fvV,r.s.fv,r.s.v10k,base.v10k)}${icell(r.s.fvL,r.s.fv,r.s.l10k,base.l10k)}${icell(r.s.fvR,r.s.fv,r.s.r10k,base.r10k)}<td class="n ${luz(r.s.impacto,base.impacto)}">${pct(r.s.impacto)}</td><td class="n">${fmt(r.s.h_visualizaciones?r.s.visualizaciones:null)}</td><td class="n">${r.s.n}</td></tr>`).join('')+'</tbody>';
  // embudo
  const steps=[['Visualizaciones',base.h_visualizaciones?base.visualizaciones:null],['Responden al CTA',base.h_respuestasCTA?base.respuestasCTA:null],['Siguen la conversación',base.h_conversaciones?base.conversaciones:null],['Agendan llamada',base.h_llamadas?base.llamadas:null],['Compran',base.h_ventas?base.ventas:null]];
  const lmx=Math.log10((steps[0][1]||10)+1);
  $('#funnel').innerHTML=steps.map((s,i)=>{const w=s[1]==null?0:Math.max(14,Math.log10(s[1]+1)/lmx*100),prev=i?steps[i-1][1]:null,r=s[1]!=null&&prev?s[1]/prev:null;
    return`<div class="fr ${i===steps.length-1?'last':''}"><span class="lb">${s[0]}</span><span class="bw"><span class="b" style="width:${w.toFixed(1)}%">${fmt(s[1])}</span></span><span class="rt">${i?`<b>${pct(r)}</b>del paso anterior`:''}</span></div>`}).join('');
  mapPts=list.map(p=>({p,s:agg([p])})).filter(({p,s})=>s.fv&&num(p.visualizaciones)).map(({p,s})=>({p,x:p.visualizaciones,y:s.conv,v:verdict(s,base),w:(num(p.llamadas)||0)+2*(num(p.ventas)||0)}));
  drawMap();
  // tabla agrupada
  const g=$('#grp').value,groups=new Map();
  for(const p of list){let ks=groupKeys(p,g).filter(Boolean);if(!ks.length)ks=['(sin '+NAMES[g]+')'];for(const k of ks){if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p)}}
  const gr=[...groups].map(([k,ps])=>{const s=agg(ps);return{k,s,v:verdict(s,base)}}).sort((a,b)=>ladder(a.s,b.s));
  const gc=(n,d,rate,brate)=>`<td class="n ${n>0?luz(rate,brate):''}">${d?oneIn(n,d)+` <span class="meta">(${fmt(n)})</span>`:'—'}</td>`;
  $('#gtbl').innerHTML=`<thead><tr><th>${esc(NAMES[g].charAt(0).toUpperCase()+NAMES[g].slice(1))}</th><th class="n">Piezas</th><th class="n">Visualiz.</th><th class="n">Ventas</th><th class="n">Llamadas</th><th class="n">Resp. CTA</th><th class="n">% impacto</th><th class="n">Seguidores</th><th class="n">Conversac.</th><th>Veredicto</th></tr></thead><tbody>`+
    gr.map(r=>`<tr data-g="${esc(r.k)}"><td class="tema">${esc(r.k)}</td><td class="n">${r.s.n}</td><td class="n">${fmt(r.s.h_visualizaciones?r.s.visualizaciones:null)}</td>${gc(r.s.fvV,r.s.fv,r.s.v10k,base.v10k)}${gc(r.s.fvL,r.s.fv,r.s.l10k,base.l10k)}${gc(r.s.fvR,r.s.fv,r.s.r10k,base.r10k)}<td class="n ${luz(r.s.impacto,base.impacto)}">${pct(r.s.impacto)}</td><td class="n">${fmt(r.s.h_seguidores?r.s.seguidores:null)}</td><td class="n">${fmt(r.s.h_conversaciones?r.s.conversaciones:null)}</td><td>${vdHTML(r.v)}</td></tr>`).join('')+'</tbody>';
}
const COL={verde:'var(--g)',ambar:'var(--a)',rojo:'var(--r)',gris:'var(--gr)'};
function drawMap(){
  const box=$('#mapa'),s=box.querySelector('svg'),W=box.clientWidth,H=box.clientHeight;if(!W||!H)return;
  if(!mapPts.length){s.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle">Faltan reels con visualizaciones y respuestas al CTA</text>`;return}
  const sm=W<520,L=sm?36:50,R=12,TP=14,B=36;
  const xs=mapPts.map(d=>Math.log10(d.x)),x0=Math.floor(Math.min(...xs)*2)/2,x1=Math.ceil(Math.max(...xs)*2)/2||x0+1;
  const ys=mapPts.map(d=>d.y).sort((a,b)=>a-b),y1=Math.max(ys[Math.floor(ys.length*.97)]||ys[ys.length-1],0.001)*1.08;
  const X=v=>L+(Math.log10(v)-x0)/(x1-x0||1)*(W-L-R),Y=v=>TP+(1-Math.min(v,y1)/y1)*(H-TP-B);
  const medX=[...mapPts.map(d=>d.x)].sort((a,b)=>a-b)[Math.floor(mapPts.length/2)],avgY=panelBase&&panelBase.conv!=null?panelBase.conv:ys[Math.floor(ys.length/2)];
  let h='';
  for(let e=Math.ceil(x0);e<=x1;e+=.5){const v=10**e;h+=`<line x1="${X(v)}" x2="${X(v)}" y1="${TP}" y2="${H-B}" stroke="var(--line)"/><text x="${X(v)}" y="${H-B+16}" text-anchor="middle">${v>=1e6?dec(v/1e6)+' M':v>=1e3?Math.round(v/1e3)+' mil':Math.round(v)}</text>`}
  for(let i=0;i<=4;i++){const v=y1*i/4;h+=`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/>`+(sm&&i%2?'':`<text x="${L-6}" y="${Y(v)+4}" text-anchor="end">${dec(v*100)}%</text>`)}
  h+=`<line x1="${X(medX)}" x2="${X(medX)}" y1="${TP}" y2="${H-B}" stroke="var(--ink)" stroke-dasharray="4 4" opacity=".5"/><line x1="${L}" x2="${W-R}" y1="${Y(avgY)}" y2="${Y(avgY)}" stroke="var(--ink)" stroke-dasharray="4 4" opacity=".5"/>`;
  if(!sm)h+=`<text class="q" x="${W-R-6}" y="${TP+16}" text-anchor="end">Viral y vende: escalar</text><text class="q" x="${L+8}" y="${TP+16}">Nicho que vende: anuncios</text><text class="q" x="${W-R-6}" y="${H-B-8}" text-anchor="end">Viral sin conversión</text><text class="q" x="${L+8}" y="${H-B-8}">Descartar</text>`;
  h+=`<text x="${W-R}" y="${H-4}" text-anchor="end">visualizaciones →</text>`;
  h+=[...mapPts].sort((a,b)=>a.w-b.w).map(d=>{const r=Math.min(4+Math.sqrt(d.w)*4.5,24);return`<circle cx="${X(d.x).toFixed(1)}" cy="${Y(d.y).toFixed(1)}" r="${r.toFixed(1)}" fill="${COL[d.v[0]]}" fill-opacity="${d.v[0]==='gris'?.35:.85}" data-ver="${esc(d.p.id)}"/>`}).join('');
  s.innerHTML=h;
}
new ResizeObserver(drawMap).observe($('#mapa'));
function showTip(e){
  const c=e.target.closest('circle[data-ver]'),t=$('#tip');if(!c){t.hidden=true;return}
  const p=items.get(c.dataset.ver);if(!p)return;const s=agg([p]);
  t.innerHTML=`<b>${esc(T(p))}</b><br>${esc(fdate(p.fecha))} · ${esc(p.cta||'')}<br>${fmt(num(p.visualizaciones))} visualiz. · respuestas al CTA ${oneIn(s.fvR,s.fv)}<br>${fmt(num(p.llamadas))} llamadas · ${fmt(num(p.ventas))} ventas`;
  t.hidden=false;const bx=$('#mapa').getBoundingClientRect(),cx=e.clientX-bx.left,cy=e.clientY-bx.top;
  t.style.left=Math.min(cx+12,bx.width-260)+'px';t.style.top=Math.max(cy-80,0)+'px';
}
function openPreview(id){
  const p=items.get(id);if(!p)return;const s=agg([p]),base=panelBase||agg(published(visible())),v=verdict(s,base);
  const vid=blobUrl(p.video),img=blobUrl(p.portada),ig=https(p.linkVideo);
  const media=vid?`<video src="${esc(vid)}" controls playsinline preload="metadata" ${img?`poster="${esc(img)}"`:''}></video>`:cover(p);
  const row=(l,val,cls)=>`<tr><td>${l}</td><td class="n ${cls||''}">${val}</td></tr>`;
  $('#verBody').innerHTML=`<div class="pv"><div><div class="media">${media}</div>${vid?'':`<p class="meta">${ig?'Sin vídeo subido: súbelo en la ficha para verlo aquí.':'Sin vídeo ni enlace todavía.'}</p>`}</div>
  <div>${ideaTag(p.tema)} ${vdHTML(v)}<h3>${esc(T(p))}</h3><p class="meta">${esc(fdate(p.fecha))} · ${esc(p.cta||'sin CTA')} · ${esc(p.estado||'')}</p>
  <p class="meta" style="margin:6px 0 0"><b>${esc(stepLine(s))}</b></p>
  <table>${row('Ventas',fmt(num(p.ventas)))}${row('· una cada',s.fv?oneIn(s.fvV,s.fv)+' visualiz.':'—',s.fvV>0?luz(s.v10k,base.v10k):'')}${row('Llamadas',fmt(num(p.llamadas)))}${row('· una cada',s.fv?oneIn(s.fvL,s.fv)+' visualiz.':'—',s.fvL>0?luz(s.l10k,base.l10k):'')}${row('Respuestas al CTA',fmt(num(p.respuestasCTA)))}${row('· una cada',s.fv?oneIn(s.fvR,s.fv)+' visualiz.':'—',s.fvR>0?luz(s.r10k,base.r10k):'')}${row('Conversaciones',fmt(num(p.conversaciones)))}${row('% impacto (gancho)',pct(s.impacto),luz(s.impacto,base.impacto))}${row('Visualizaciones',fmt(num(p.visualizaciones)))}${row('Visitas',fmt(num(p.visitas)))}${row('Nuevos seguidores',fmt(num(p.seguidores)))}</table>
  ${p.guion?`<h4 style="margin:14px 0 6px">Guion</h4><div class="gn">${esc(p.guion)}</div>`:''}
  <div class="acts">${ig?`<a class="btn" href="${esc(ig)}" target="_blank" rel="noopener">Abrir en Instagram</a>`:''}<button class="btn" type="button" data-variant="${esc(p.id)}">Hacer variante</button><button class="btn" type="button" data-edit="${esc(p.id)}">Editar ficha</button><button class="btn primary" type="button" id="verClose">Cerrar</button></div></div></div>`;
  const d=$('#ver');if(!d.open)d.showModal();
}

/* ---------- DATOS: tabla ---------- */
const COLS=[['fecha','Fecha'],['titulo','Reel'],['tema','Idea ganadora'],['cta','CTA'],['estado','Estado'],['visitas','Visitas',1],['visualizaciones','Visualiz.',1],['impacto','% impacto',1],['respuestasCTA','Resp. CTA',1],['r10k','Resp.: 1 cada… visualiz.',1],['seguidores','Seguidores',1],['conversaciones','Conversac.',1],['llamadas','Llamadas',1],['l10k','Llam.: 1 cada… visualiz.',1],['ventas','Ventas',1],['v10k','Venta: 1 cada… visualiz.',1],['v','Semáforo']];
function rowCalc(p){const s=agg([p]);return{...p,titulo:T(p),impacto:s.impacto,v10k:s.v10k,l10k:s.l10k,r10k:s.r10k,_s:s}}
function renderTable(){
  const q=$('#q').value.trim().toLowerCase(),fe=$('#fEstado').value,fd=$('#fDatos').checked,base=agg(published(visible()));
  let rows=visible().map(rowCalc).filter(p=>(!fe||p.estado===fe)&&(!fd||p._s.h_visitas||p._s.funnel)&&(!q||[p.tema,p.cta,p.titulo].join(' ').toLowerCase().includes(q)));
  rows.forEach(p=>p._v=verdict(p._s,base));
  const rank={verde:3,ambar:2,rojo:1,gris:0},tc=(n,d,r,b)=>`<td class="n ${n>0?luz(r,b):''}">${d?oneIn(n,d).replace('1 cada ',''):''}</td>`;
  rows.sort((a,b)=>{const x=sortK==='v'?rank[a._v[0]]:a[sortK],y=sortK==='v'?rank[b._v[0]]:b[sortK];if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return-1;return(typeof x==='number'?x-y:String(x).localeCompare(String(y)))*sortD});
  const head='<thead><tr>'+COLS.map(c=>`<th class="s ${c[2]?'n':''}" data-k="${c[0]}" aria-sort="${sortK===c[0]?(sortD>0?'ascending':'descending'):'none'}">${c[1]}${sortK===c[0]?(sortD>0?' ↑':' ↓'):''}</th>`).join('')+'</tr></thead>';
  const body=rows.map(p=>`<tr data-id="${esc(p.id)}"><td class="n">${esc(p.fecha?pd(p.fecha).toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'2-digit'}):'')}</td><td class="tema">${esc(p.titulo)}</td><td>${p.tema?ideaTag(p.tema):''}</td><td>${esc(p.cta||'')}</td><td><span class="tag ${ecls(p.estado)}"><i class="sw"></i>${esc(p.estado||'')}</span></td>`+
    ['visitas','visualizaciones'].map(k=>`<td class="n">${fmt(num(p[k]))}</td>`).join('')+
    `<td class="n ${luz(p.impacto,base.impacto)}">${pct(p.impacto)}</td><td class="n">${fmt(num(p.respuestasCTA))}</td>${tc(p._s.fvR,p._s.fv,p.r10k,base.r10k)}`+
    ['seguidores','conversaciones'].map(k=>`<td class="n">${fmt(num(p[k]))}</td>`).join('')+
    `<td class="n">${fmt(num(p.llamadas))}</td>${tc(p._s.fvL,p._s.fv,p.l10k,base.l10k)}<td class="n">${fmt(num(p.ventas))}</td>${tc(p._s.fvV,p._s.fv,p.v10k,base.v10k)}<td>${vdHTML(p._v)}</td></tr>`).join('');
  $('#tbl').innerHTML=head+'<tbody>'+(body||`<tr><td colspan="${COLS.length}" class="empty">Ninguna pieza con estos filtros.</td></tr>`)+'</tbody>';
}

/* ---------- grokbot ---------- */
function renderSchema(){$('#schema').innerHTML='<thead><tr><th>Campo</th><th>Tipo</th><th>Ejemplo / uso</th></tr></thead><tbody>'+SCHEMA.map(r=>`<tr><td><code>${esc(r[0])}</code></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')+'</tbody>'}
const PROMPT=()=>`Actualiza las métricas de Instagram de FitManPower. Devuélveme SOLO un JSON: una lista de objetos, uno por pieza publicada que haya cambiado hoy.
Para identificar la pieza usa "linkVideo" (URL del reel) o, si no la tienes, "fecha" (AAAA-MM-DD) + "cta" (palabra clave en mayúsculas).
Incluye solo los campos que conozcas, como números enteros:
visitas, visualizaciones, inicios (personas que inician la reproducción), retenidas (personas que ven más del X % del vídeo), respuestasCTA (gente que comentó o escribió la palabra clave), seguidores (nuevos seguidores), conversaciones (gente que responde al primer mensaje), llamadas (llamadas agendadas), ventas.
También puedes enviar: titulo (de qué va el reel), tema (idea ganadora, el mensaje del vídeo; usa una de estas: ${IDEAS.join(' / ')}; si el vídeo enseña un cambio físico es «Casos de éxito»), estado (${ESTADOS.join(', ')}), linkMateriales, linkTestimonio.
Ejemplo: [{"linkVideo":"https://www.instagram.com/reel/XXXX/","visitas":4200,"visualizaciones":5100,"respuestasCTA":38,"conversaciones":12,"llamadas":2,"ventas":1}]`;
function clean(o){
  const d={};
  for(const k of TXT){if(typeof o[k]==='string'){const v=o[k].trim();if(v)d[k]=k.startsWith('link')||k==='notion'?https(v):v}}
  if(!d.titulo&&typeof o.angulo==='string'&&o.angulo.trim())d.titulo=o.angulo.trim();
  for(const k of Object.keys(d))if(d[k]==='')delete d[k];
  for(const k of ['portada','video']){const b=blobUrl(o[k]);if(b)d[k]=b}
  const q=quienOf(o);if(q.length)d.quien=q;
  for(const k of NUM){const v=typeof o[k]==='string'&&o[k].trim()!==''?Number(o[k].replace(',','.')):o[k];if(num(v)!=null)d[k]=v}
  if(d.cta)d.cta=d.cta.toUpperCase();
  if(d.tema)d.tema=ideaOf(d.tema);
  return d;
}
function matchPiece(u){
  if(u.id&&items.has(String(u.id)))return items.get(String(u.id));
  const lv=https(u.linkVideo||'');if(lv){const norm=x=>x.replace(/[?#].*$/,'').replace(/\/$/,'');for(const p of items.values())if(p.linkVideo&&norm(p.linkVideo)===norm(lv))return p}
  if(u.fecha&&u.cta){const c=String(u.cta).toUpperCase();for(const p of items.values())if(p.fecha===u.fecha&&String(p.cta||'').toUpperCase()===c)return p}
  return null;
}
function review(){
  const r=$('#pres');pending=null;$('#aplicar').disabled=true;
  let arr;try{arr=JSON.parse($('#paste').value)}catch(e){r.innerHTML='<span class="err">No es un JSON válido.</span> '+esc(e.message);return}
  let lmIn=[];
  if(arr&&!Array.isArray(arr)&&Array.isArray(arr.piezas)){lmIn=Array.isArray(arr.leadmagnets)?arr.leadmagnets:[];arr=arr.piezas}
  if(!Array.isArray(arr))arr=[arr];
  const ops=[];let upd=0,nw=0,bad=0;
  for(const u of arr){if(!u||typeof u!=='object'){bad++;continue}
    const p=matchPiece(u),d=clean(u);
    if(p){ops.push([p.id,{...p,...d}]);upd++}
    else if(d.fecha&&(d.tema||d.cta)){ops.push([u.id?String(u.id).replace(/[^\w.~:@+-]/g,'').slice(0,80)||nid():nid(),{estado:'Publicado',...d}]);nw++}
    else bad++}
  pending=ops;pending.lms=lmIn.filter(l=>l&&l.cta);$('#aplicar').disabled=!(ops.length||pending.lms.length)||readOnly;
  r.innerHTML=`${upd} piezas se actualizan, ${nw} se crean nuevas${pending.lms.length?`, ${pending.lms.length} lead magnets`:''}${bad?`, <span class="err">${bad} sin identificar</span> (necesitan id, linkVideo o fecha + cta)`:''}.`;
}
async function applyPending(){
  if(!pending)return;const btn=$('#aplicar');btn.disabled=true;let i=0;
  for(const[id,d]of pending){btn.textContent=`Guardando ${++i}/${pending.length}`;await save(id,{...d,fuente:'grokbot'})}
  const L=pending.lms||[];for(const l of L){btn.textContent=`Lead magnets ${L.indexOf(l)+1}/${L.length}`;await saveLM(ctaKey(l.cta),{estado:l.estado||'',nombre:l.nombre||'',link:l.link||''})}
  btn.textContent='Aplicar cambios';$('#pres').innerHTML=`<span class="ok">Hecho: ${pending.length} piezas${L.length?` y ${L.length} lead magnets`:''} guardados.</span>`;pending=null;$('#paste').value='';
}
async function copyText(t,el){try{await navigator.clipboard.writeText(t);el.innerHTML='<span class="ok">Copiado.</span>'}catch{el.textContent='No se pudo copiar automáticamente: selecciona el texto en el cuadro de la izquierda.';$('#paste').value=t}}

/* ---------- guardar ---------- */
const nid=()=>'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function save(id,data){
  if(!col||readOnly)throw new Error('Sin conexión a los datos');
  const d={...clean(data),actualizado:new Date().toISOString()};
  if(data.fuente)d.fuente=data.fuente;
  for(let t=0;t<4;t++){
    try{await col.doc(id).set(d);return}
    catch(e){const c=e&&e.code;
      if(c==='invalid_argument'){readOnly=true;note('Solo puedes ver: pide a Carlos acceso de Colaborador o Editor para guardar cambios.');throw e}
      if(c==='quota_exceeded'){note('La base de datos está llena: borra piezas antiguas para crear nuevas.');throw e}
      if(c==='resource_exhausted'||c==='unavailable'){await wait(1500*(t+1)+Math.random()*400);continue}
      throw e}
  }
  throw new Error('No se pudo guardar, inténtalo de nuevo');
}

/* ---------- ficha ---------- */
const F=()=>$('#form').elements;
const FIELDS=['fecha','titulo','tema','estado','cta','formato','estilo','lugar','guion','linkMateriales','linkTestimonio','linkVideo','portada','video'];
function fillOptions(){
  $('#selEstado').innerHTML=ESTADOS.map(e=>`<option>${esc(e)}</option>`).join('');
  $('#selFormato').innerHTML='<option value="">—</option>'+FORMATOS.map(e=>`<option>${esc(e)}</option>`).join('');
  $('#fEstado').innerHTML='<option value="">Todos los estados</option>'+ESTADOS.map(e=>`<option>${esc(e)}</option>`).join('');
  $('#ppl').innerHTML=PERSONAS.map(p=>`<label class="ck"><input type="checkbox" name="quien" value="${esc(p)}"> ${esc(p)}</label>`).join('');
  fillSel('ctas');fillSel('estilos');
  $('#ich').innerHTML=IDEAS.map(k=>`<label style="--ic:${icol(k)}"><input type="radio" name="tema" value="${esc(k)}"><i></i>${esc(k)}</label>`).join('');
  $('#nums').innerHTML=NUM.map(k=>`<label class="f">${esc(LAB[k])}<input type="number" min="0" step="1" inputmode="numeric" name="${k}"></label>`).join('');
}
function lists(){const ctas=new Set(),lug=new Set(['Casa','Cocina','Gimnasio','Calle/Exterior']);for(const p of items.values()){if(p.cta)ctas.add(String(p.cta).toUpperCase());if(p.lugar)lug.add(String(p.lugar).trim())}$('#ctaList').innerHTML=[...ctas].sort().map(c=>`<option value="${esc(c)}">`).join('');$('#lugarList').innerHTML=[...lug].sort().map(c=>`<option value="${esc(c)}">`).join('')}
const SELS={ctas:'#fCta',estilos:'#fEstilo'};
function fillSel(kind,extra){const sel=$(SELS[kind]);if(!sel)return;const cur=extra!=null?extra:sel.value;let arr=kind==='ctas'?ctasAll():ESTILOS;
  if(cur&&cur!=='__new__'&&!arr.includes(cur))arr=[...arr,cur];
  sel.innerHTML='<option value="">—</option>'+arr.map(v=>`<option>${esc(v)}</option>`).join('')+(readOnly?'':`<option value="__new__">+ ${kind==='ctas'?'Nuevo CTA':'Nuevo estilo'}…</option>`);sel.value=cur&&cur!=='__new__'?cur:''}
async function addToList(kind,v){v=String(v||'').trim();if(kind==='ctas')v=v.toUpperCase();if(!v)return'';
  const cur=kind==='ctas'?ctasAll():ESTILOS;if(!cur.includes(v)){const nl={...LISTAS,[kind]:[...cur,v]};
    if(kind==='estilos')ESTILOS=nl.estilos;else CTAS=nl.ctas;LISTAS=nl;try{await window.fmpData.guardarListas(nl,{})}catch(e){toast&&toast('No se pudo guardar la lista: '+(e.message||e))}}
  return v}
document.addEventListener('change',e=>{const t=e.target;if(!(t.matches&&t.matches('#fCta,#fEstilo')))return;const nw=t.parentElement.querySelector('.nw');
  if(t.value==='__new__'){nw.hidden=false;nw.value='';nw.focus()}else nw.hidden=true});
async function commitNew(nw){const kind=nw.dataset.nw,sel=$(SELS[kind]);const v=await addToList(kind,nw.value);nw.hidden=true;fillSel(kind,v);sel.value=v;sel.dispatchEvent(new Event('input',{bubbles:true}))}
document.addEventListener('keydown',e=>{const t=e.target;if(!(t.classList&&t.classList.contains('nw')))return;
  if(e.key==='Enter'){e.preventDefault();commitNew(t)}else if(e.key==='Escape'){e.preventDefault();t.hidden=true;const sel=$(SELS[t.dataset.nw]);sel.value=''}});
document.addEventListener('focusout',e=>{const t=e.target;if(t.classList&&t.classList.contains('nw')&&!t.hidden){if(t.value.trim())commitNew(t);else{t.hidden=true;$(SELS[t.dataset.nw]).value=''}}});
function readForm(){
  const f=F(),o={};
  for(const k of FIELDS)o[k]=f[k].value==='__new__'?'':f[k].value;
  o.quien=[...document.querySelectorAll('#ppl input:checked')].map(i=>i.value);
  for(const k of NUM){const v=f[k].value;if(v!=='')o[k]=Number(v)}
  return o;
}
function renderFormLM(){const k=ctaKey($('#fCta').value);$('#fLMw').hidden=!k;$('#fLM').innerHTML=k?lmRow(k,false):''}
function liveCalc(){
  const o=readForm(),s=agg([o]),base=agg(published(visible())),v=verdict(s,base);
  const w=(n,b)=>s.fv?`<b>${oneIn(n,s.fv)}</b> <span class="meta">(media ${oneIn(b,base.fv)})</span>`:'<b>—</b>';
  $('#calc').innerHTML=`<span>Venta ${w(s.fvV,base.fvV)}</span><span>Llamada ${w(s.fvL,base.fvL)}</span><span>Respuesta al CTA ${w(s.fvR,base.fvR)}</span><span title="Ven más del X % del vídeo ÷ inician la reproducción">% impacto <b>${pct(s.impacto)}</b></span>`;
  const vd=$('#fVd');vd.className='vd '+v[0];vd.textContent=v[1];
  document.querySelectorAll('.lk a[data-for]').forEach(a=>{const u=https(F()[a.dataset.for].value);a.hidden=!u;if(u)a.href=u});
}
function openEditor(id,date,preset){
  const p=id?items.get(id):{fecha:date||TODAY,estado:PIPE[0],formato:'Reel',...(preset||{})};if(!p)return;
  editId=id||null;const f=F();
  fillSel('ctas',p.cta?String(p.cta).trim().toUpperCase():'');fillSel('estilos',p.estilo||'');document.querySelectorAll('#dlg .nw').forEach(n=>n.hidden=true);
  for(const k of FIELDS)f[k].value=(k==='titulo'?p.titulo||p.angulo||'':k==='cta'&&p.cta?String(p.cta).trim().toUpperCase():p[k])??'';
  if(!IDEAS.includes(p.tema))document.querySelectorAll('#ich input').forEach(i=>i.checked=false);
  showMedia();$('#upPortada').value='';$('#upVideo').value='';
  const q=quienOf(p);document.querySelectorAll('#ppl input').forEach(i=>i.checked=q.includes(i.value));
  for(const k of NUM)f[k].value=num(p[k])??'';
  const at=p.actualizado?new Date(p.actualizado):null;
  $('#fMeta').innerHTML=(at&&!isNaN(at)?`Última actualización: ${esc(at.toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'}))}${p.fuente?' · '+esc(p.fuente):''}`:'')+(https(p.notion)?` · <a href="${esc(https(p.notion))}" target="_blank" rel="noopener">Ver en Notion</a>`:'')+(p.tema&&!IDEAS.includes(p.tema)?` · Idea guardada: «${esc(p.tema)}» (elige una de las 5)`:'');
  $('#borrar').hidden=$('#duplicar').hidden=!editId;$('#borrar').textContent='Eliminar';$('#fMsg').textContent=preset&&preset._msg?preset._msg:'';
  $('#guardar').disabled=readOnly||!col;
  renderFormLM();liveCalc();const d=$('#dlg');if(!d.open)d.showModal();$('#fTitulo').focus();
}
function variantOf(id){const p=items.get(id);if(!p)return;const{titulo,tema,cta,formato,quien,guion}=p;
  openEditor(null,nextFreeDay(),{titulo:(titulo||T(p))+' (variante)',tema,cta,formato,quien,guion,_msg:'Variante: cambia el gancho y guarda.'})}

/* ---------- PERFIL (réplica del perfil de Instagram con el embudo de cada zona) ---------- */
let perfilData=null,perfilTab='grid',perfilCargando=false,perfilZona='',pinMode=false;
let perfilPer=(v=>v===null||isNaN(Number(v))?30:Number(v))(localStorage.getItem('fmpPerfilPer'));
let perfilDesde=localStorage.getItem('fmpPerfilDesde')||'',perfilHasta=localStorage.getItem('fmpPerfilHasta')||'';
const igNum=n=>{n=Number(n);if(!isFinite(n))return'—';if(n>=1e6)return(n/1e6).toFixed(n>=1e7?0:1).replace('.',',')+' M';if(n>=1e4)return Math.round(n/1e3)+' mil';return Math.round(n).toLocaleString('es-ES')};
const okImg=u=>typeof u==='string'&&/^https:\/\/[^\s"'<>]+$/i.test(u.trim())?u.trim():'';
const nrm=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toUpperCase();
const ctaCap=c=>(String(c||'').match(/(?:[Cc]omenta|[Ee]scribe|[Pp]on)[^A-ZÁÉÍÓÚÑ]{0,40}[«"“']?([A-ZÁÉÍÓÚÑ]{3,})/)||[])[1]||'';
const PERFIL_F=['enlace','dm','destacadas','anclados'];
async function cargarPerfil(){if(perfilCargando)return;perfilCargando=true;
  try{perfilData=window.fmpData&&window.fmpData.perfil?await window.fmpData.perfil():{cuenta:null};prepPerfil()}catch(e){perfilData={error:String(e.message||e)}}
  perfilCargando=false;if(curView()==='perfil')renderPerfil()}
// Asigna cada lead de reel a la publicación con su palabra clave (primero los anclados) y marca los de anclados.
function prepPerfil(){const D=perfilData;if(!D||!D.cuenta)return;
  D.cfg=D.cfg&&typeof D.cfg==='object'?D.cfg:{};const pins=new Set(Array.isArray(D.cfg.anclados)?D.cfg.anclados:[]);
  const media=(D.media||[]).map(m=>{const p=m.pieza_id?items.get(m.pieza_id):null;return Object.assign(m,{_cta:nrm((p&&p.cta)||ctaCap(m.caption)),_t:Date.parse(m.publicado)||0})}).sort((a,b)=>b._t-a._t);
  D.porMedia=new Map();
  for(const l of D.leads||[]){l._f=l.fuente;l._m=null;
    if(l.fuente!=='reels'||!l.subtipo)continue;
    const s=nrm(l.subtipo),t=Date.parse(l.primer_at);
    const ok=x=>x._cta&&x._t<=t&&(x._cta===s||x._cta.includes(s)||s.includes(x._cta));
    const m=media.find(x=>pins.has(x.ig_media_id)&&ok(x))||media.find(ok);
    if(!m)continue;l._m=m.ig_media_id;if(pins.has(m.ig_media_id))l._f='anclados';
    if(!D.porMedia.has(m.ig_media_id))D.porMedia.set(m.ig_media_id,[]);D.porMedia.get(m.ig_media_id).push(l)}
  D.snap=new Map();for(const r of D.mediaDia||[]){if(!D.snap.has(r.ig_media_id))D.snap.set(r.ig_media_id,[]);D.snap.get(r.ig_media_id).push(r)}
}
const EVK=[['contactos','primer_at'],['conversaciones','respuesta_at'],['propuestas','propuesta_at'],['enlaces','enlace_at'],['agendas',null],['ventas','venta_at']];
function aggL(ls,a,b){const o={contactos:0,conversaciones:0,propuestas:0,enlaces:0,agendas:0,ventas:0,importe:0};
  const inn=v=>{if(!v)return false;const t=Date.parse(v);return t>=a&&t<b};
  for(const l of ls){for(const[k,f]of EVK){const v=f?l[f]:(l.agenda_at||l.agenda_aviso_at);if(inn(v)){o[k]++;if(k==='ventas')o.importe+=Number(l.importe)||0}}}
  return o}
function sumDia(campo,a,b){let n=0,hay=false;for(const d of perfilData.dias||[]){const t=Date.parse(d.fecha+'T12:00:00');if(t>=a&&t<b&&d[campo]!=null){n+=d[campo];hay=true}}return hay?n:null}
function clics(slug,a,b){if(!(perfilData.enlaces||[]).some(e=>e.slug===slug))return null;let n=0;for(const c of perfilData.clics||[]){if(c.slug!==slug)continue;const t=Date.parse(c.at);if(t>=a&&t<b)n++}return n}
// Crecimiento de un contador acumulado de una publicación (visualizaciones, comentarios…) entre a y b, con las fotos diarias.
function delta(id,campo,a,b){const m=(perfilData.media||[]).find(x=>x.ig_media_id===id),s=(perfilData.snap.get(id)||[]).filter(r=>r[campo]!=null);
  if(!s.length)return null;const ts=r=>Date.parse(r.fecha+'T23:59:00');
  const fin=[...s].reverse().find(r=>ts(r)<b);if(!fin)return null;
  const pub=m?Date.parse(m.publicado):0;let ini=pub>=a?0:[...s].reverse().find(r=>ts(r)<a);
  if(ini===undefined){const p=s.find(r=>ts(r)>=a);ini=p&&p!==fin?p:null}
  if(ini==null)return null;return Math.max(0,fin[campo]-(typeof ini==='number'?ini:ini[campo]))}
const sumN=arr=>{const v=arr.filter(x=>x!=null);return v.length?v.reduce((a,b)=>a+b,0):null};
// Semáforo: este periodo frente al anterior de la misma duración.
function sem(cur,prev){if(prev==null||cur==null||(!prev&&!cur))return'gris';if(cur>=prev)return'verde';if(cur>=prev*.8)return'ambar';return'rojo'}
const ratio=(a,b)=>a!=null&&b?a/b:null;
const fPct=v=>{if(v==null)return'—';v*=100;return(v>0&&v<10?v.toFixed(1).replace('.',','):Math.round(v))+' %'};
function rango(){
  if(perfilPer===0&&perfilDesde&&perfilHasta){const a=+new Date(perfilDesde+'T00:00:00'),b=+new Date(perfilHasta+'T00:00:00')+864e5;if(b>a)return{a,b,pa:a-(b-a),pb:a}}
  const fin=new Date();fin.setHours(24,0,0,0);const n=perfilPer||30,b=+fin,a=b-n*864e5;return{a,b,pa:a-n*864e5,pb:a}}
const perTxt=()=>{const r=rango(),d=Math.round((r.b-r.a)/864e5);return perfilPer?`${d} días antes`:`los ${d} días anteriores`};
const leadsF=fs=>(perfilData.leads||[]).filter(l=>fs.includes(l._f));
// Tarjeta de métrica: valor, flecha y color frente al periodo anterior. pct=true muestra porcentaje.
function met(t,cur,prev,{pct=false,sub='',nd=''}={}){
  if(nd)return`<div class="pm gris"><span>${esc(t)}</span><b>—</b><small>${esc(nd)}</small></div>`;
  const k=sem(cur,prev),dif=cur!=null&&prev?Math.round((cur-prev)*100/prev):null;
  return`<div class="pm ${k}${pct?' pc':''}"><span>${esc(t)}</span><b>${cur==null?'—':pct?fPct(cur):igNum(cur)}${dif!=null?`<i class="ar">${dif>=0?'▲':'▼'}</i>`:''}</b>${sub?`<small>${esc(sub)}</small>`:''}<small class="vs">${dif!=null?`${dif>=0?'+':''}${dif} % vs ${perTxt()}`:cur==null?'Sin datos':'Sin datos del periodo anterior'}</small></div>`}
const bola=(ic,cur,prev,pct,t)=>{const k=sem(cur,prev),up=cur!=null&&prev?cur>=prev:null;
  return`<button type="button" class="zc zb ${k}" data-z="global" title="${esc(t)}: ${cur==null?'sin datos':pct?fPct(cur):igNum(cur)}"><small>${ic}</small>${cur==null?'—':pct?fPct(cur):igNum(cur)}${up==null?'':up?' ▲':' ▼'}</button>`};
const zc=(z,n,k,t)=>`<button type="button" class="zc ${k} ${perfilZona===z?'on':''}" data-z="${z}" title="${esc(t)}">${n==null?'—':n}</button>`;
// Métricas de cada bloque para el periodo actual y el anterior.
function bloques(){const r=rango(),P=(f)=>({c:f(r.a,r.b),p:f(r.pa,r.pb)});
  const pins=Array.isArray(perfilData.cfg.anclados)?perfilData.cfg.anclados:[];
  const L=fs=>P((a,b)=>aggL(leadsF(fs),a,b));
  const tot=L(PERFIL_F),vis=P((a,b)=>sumDia('visitas_perfil',a,b)),seg=P((a,b)=>sumDia('seguidores_nuevos',a,b));
  const wa=L(['enlace']),cb=P((a,b)=>clics('bio',a,b)),cw=P((a,b)=>clics('whatsapp',a,b));
  const de=L(['destacadas']),an=L(['anclados']);
  const vAn=P((a,b)=>sumN(pins.map(id=>delta(id,'visualizaciones',a,b))));
  return{r,pins,tot,vis,seg,wa,cb,cw,de,an,vAn,dm:L(['dm']),bo:L(['boton'])}}
function htmlResumen(B){return`<section class="pb" id="pz-global"><h3>Resumen del perfil</h3><div class="pmet">
  ${met('Visitas al perfil',B.vis.c,B.vis.p)}${met('Seguidores nuevos',B.seg.c,B.seg.p)}
  ${met('Conversaciones iniciadas',B.tot.c.contactos,B.tot.p.contactos,{sub:'DM info, WhatsApp landing, destacadas y reels anclados'})}
  ${met('Visita → conversación',ratio(B.tot.c.contactos,B.vis.c),ratio(B.tot.p.contactos,B.vis.p),{pct:true})}
  ${met('Seguidor nuevo → conversación',ratio(B.tot.c.contactos,B.seg.c),ratio(B.tot.p.contactos,B.seg.p),{pct:true,sub:'Conversaciones por cada seguidor nuevo'})}
  </div></section>`}
function htmlEnlace(B){const hayWa=(perfilData.enlaces||[]).some(e=>e.slug==='whatsapp'),hayBio=(perfilData.enlaces||[]).some(e=>e.slug==='bio');
  const ed=window.fmpData&&window.fmpData.canEdit,base=location.origin+'/l/';
  return`<section class="pb ${perfilZona==='enlace'?'sel':''}" id="pz-enlace"><h3>Enlace de la bio</h3><div class="pmet">
  ${met('Clics totales',B.cb.c,B.cb.p,{nd:hayBio?'':'Falta poner el enlace con contador'})}
  ${met('Clics en el botón de WhatsApp',B.cw.c,B.cw.p,{nd:hayWa?'':'Falta el enlace del botón',sub:hayWa?fPct(ratio(B.cw.c,B.cb.c))+' de los clics':''})}
  ${met('Conversaciones WhatsApp',B.wa.c.contactos,B.wa.p.contactos,{sub:B.cw.c?fPct(ratio(B.wa.c.contactos,B.cw.c))+' de los clics de WhatsApp':'«He visto tu web»'})}
  ${met('Agendas',B.wa.c.agendas,B.wa.p.agendas,{sub:fPct(ratio(B.wa.c.agendas,B.wa.c.contactos))+' de las conversaciones'})}
  ${met('Ventas',B.wa.c.ventas,B.wa.p.ventas,{sub:fPct(ratio(B.wa.c.ventas,B.wa.c.agendas))+' de las agendas'})}</div>
  <div class="lnk"><p class="meta">Para contar clics, pon estos enlaces en lugar de los actuales (llevan a la misma página y cuentan cada clic, sin guardar datos de la persona):</p>
   <div><b>Bio de Instagram</b> <code>${esc(base)}bio</code> → ${esc((perfilData.enlaces.find(e=>e.slug==='bio')||{}).destino||'sin configurar')}</div>
   <div><b>Botón de WhatsApp de la web</b> <code>${esc(base)}whatsapp</code> → ${hayWa?esc(perfilData.enlaces.find(e=>e.slug==='whatsapp').destino):'sin configurar'}</div>
   ${ed?`<form id="waForm" class="waf"><input name="d" type="url" required placeholder="Enlace actual del botón (https://wa.me/…)" value="${esc(hayWa?perfilData.enlaces.find(e=>e.slug==='whatsapp').destino:'')}"><button class="btn" type="submit">Guardar</button></form>`:''}</div></section>`}
function htmlDestacadas(B){const r=B.r,g=new Map();
  for(const l of leadsF(['destacadas'])){const t=Date.parse(l.primer_at);if(t<r.a||t>=r.b)continue;const k=l.story_id||'?';g.set(k,(g.get(k)||[]).concat(l))}
  const st=new Map((perfilData.stories||[]).map(s=>[s.ig_media_id,s]));
  return`<section class="pb ${perfilZona==='destacadas'?'sel':''}" id="pz-destacadas"><h3>Historias destacadas</h3><div class="pmet">
  ${met('Visualizaciones nuevas',null,null,{nd:'Instagram no da las vistas de las destacadas'})}
  ${met('Conversaciones iniciadas',B.de.c.contactos,B.de.p.contactos)}
  ${met('Agendas',B.de.c.agendas,B.de.p.agendas,{sub:fPct(ratio(B.de.c.agendas,B.de.c.contactos))+' de las conversaciones'})}
  ${met('Ventas',B.de.c.ventas,B.de.p.ventas,{sub:fPct(ratio(B.de.c.ventas,B.de.c.agendas))+' de las agendas'})}</div>
  ${g.size?`<table class="ptz"><thead><tr><th>Story</th><th>Conversaciones</th><th>Agendas</th><th>Ventas</th></tr></thead><tbody>${[...g].sort((a,b)=>b[1].length-a[1].length).map(([k,ls])=>{const s=st.get(k),x=aggL(ls,0,9e15);
    return`<tr><td>${s?`Story del ${esc(new Date(s.publicado).toLocaleDateString('es-ES',{day:'numeric',month:'short'}))}`:'Story anterior al 7 dic'}</td><td>${x.contactos}</td><td>${x.agendas} <small>${fPct(ratio(x.agendas,x.contactos))}</small></td><td>${x.ventas}</td></tr>`}).join('')}</tbody></table>`:'<p class="meta">Ninguna respuesta a destacadas en este periodo.</p>'}
  <p class="meta">Instagram no dice a qué destacada pertenece cada story, así que se cuenta story a story.</p></section>`}
function pinStats(id){const r=rango(),f=(a,b)=>{const v=delta(id,'visualizaciones',a,b),c=delta(id,'comentarios',a,b),s=delta(id,'seguidores',a,b),x=aggL(perfilData.porMedia.get(id)||[],a,b);
  return{v,com:ratio(c,v),seg:ratio(s,v),x}};return{c:f(r.a,r.b),p:f(r.pa,r.pb)}}
function htmlAnclados(B){const med=new Map((perfilData.media||[]).map(m=>[m.ig_media_id,m])),ed=window.fmpData&&window.fmpData.canEdit;
  return`<section class="pb ${perfilZona==='anclados'?'sel':''}" id="pz-anclados"><h3>Reels anclados</h3><div class="pmet">
  ${met('Visualizaciones nuevas',B.vAn.c,B.vAn.p)}
  ${met('Conversaciones iniciadas',B.an.c.contactos,B.an.p.contactos,{sub:B.vAn.c?fPct(ratio(B.an.c.contactos,B.vAn.c))+' de las visualizaciones':''})}
  ${met('Agendas',B.an.c.agendas,B.an.p.agendas,{sub:fPct(ratio(B.an.c.agendas,B.an.c.contactos))+' de las conversaciones'})}
  ${met('Ventas',B.an.c.ventas,B.an.p.ventas,{sub:fPct(ratio(B.an.c.ventas,B.an.c.agendas))+' de las agendas'})}</div>
  ${B.pins.length?`<div class="pins">${B.pins.map(id=>{const m=med.get(id);if(!m)return'';const S=pinStats(id),c=S.c,p=S.p;
    return`<div class="pin">${okImg(m.portada)?`<img src="${esc(okImg(m.portada))}" alt="">`:'<span class="igph pimg"></span>'}<div><b>${esc(m._cta||'Sin palabra clave')}</b><div class="pmet sm">
      ${met('Views nuevas',c.v,p.v)}${met('View → comentario',c.com,p.com,{pct:true})}${met('View → seguidor',c.seg,p.seg,{pct:true,nd:c.seg==null&&m.tipo==='REELS'?'Instagram no da los seguidores de un reel':''})}
      ${met('Conversaciones',c.x.contactos,p.x.contactos)}${met('Agendas',c.x.agendas,p.x.agendas)}${met('Ventas',c.x.ventas,p.x.ventas)}</div></div></div>`}).join('')}</div>`:'<p class="meta">Todavía no has marcado qué reels están anclados.</p>'}
  ${ed?`<button type="button" class="btn ${pinMode?'primary':''}" id="pinBtn">${pinMode?'Listo':'Elegir reels anclados'}</button>${pinMode?'<p class="meta">Pulsa en la cuadrícula los reels que tienes anclados (hasta 3).</p>':''}`:''}
  <p class="meta">Las views nuevas se calculan con una foto diaria de cada reel desde el 9 de diciembre: hasta tener dos fotos del periodo pueden salir vacías.</p></section>`}
function htmlOtras(B){return`<section class="pb ${['dm','boton'].includes(perfilZona)?'sel':''}" id="pz-otras"><h3>Otras entradas desde el perfil</h3><div class="pmet">
  ${met('Mensaje con plantilla',B.dm.c.contactos,B.dm.p.contactos,{sub:`${B.dm.c.agendas} agendas · ${B.dm.c.ventas} ventas`})}
  ${met('Botón ℹ️ INFO',B.bo.c.contactos,B.bo.p.contactos,{sub:`${B.bo.c.agendas} agendas · ${B.bo.c.ventas} ventas`})}</div></section>`}
function renderPerfil(){
  const box=$('#igBox');if(!box)return;
  if(!perfilData){box.innerHTML='<div class="empty">Cargando el perfil…</div>';cargarPerfil();return}
  if(perfilData.error||!perfilData.cuenta){box.innerHTML=`<div class="empty">${esc(perfilData.error?'No se pudo cargar el perfil: '+perfilData.error:'Todavía no hay ninguna cuenta de Instagram conectada.')}</div>`;return}
  const c=perfilData.cuenta,B=bloques(),pins=B.pins;
  const media=(perfilData.media||[]).filter(m=>m.tipo!=='STORY');
  // Solo los anclados (o todo, mientras se eligen).
  const shown=pinMode?media.filter(m=>perfilTab!=='reels'||m.tipo==='REELS'):pins.map(id=>media.find(m=>m.ig_media_id===id)).filter(Boolean);
  const foto=okImg(c.foto_url),web=String(c.web||'').replace(/^https?:\/\//,'').replace(/\/$/,'');
  const bio=esc(c.bio||'').replace(/\n/g,'<br>');
  const tile=m=>{const piece=m.pieza_id?items.get(m.pieza_id):null,img=okImg(m.portada)||okImg(piece&&piece.portada)||'',pin=pins.includes(m.ig_media_id);
    const S=pin?pinStats(m.ig_media_id):null;
    const pill=(ic,cur,prev,pct)=>`<span class="tp ${sem(cur,prev)}">${ic} ${cur==null?'—':pct?fPct(cur):igNum(cur)}</span>`;
    const attrs=pinMode?`data-pin="${esc(m.ig_media_id)}"`:piece?`data-ver="${esc(piece.id)}"`:(okImg(m.permalink)?`data-ig="${esc(m.permalink)}"`:'');
    return`<button type="button" class="igt ${pin?'pinned':''} ${pinMode?'pick':''}" ${attrs} title="${esc((m._cta?m._cta+' · ':'')+(m.caption||'').split('\n')[0].slice(0,100))}">${img?`<img src="${esc(img)}" alt="" loading="lazy">`:'<span class="igph"></span>'}<span class="igic">${pin?'<svg viewBox="0 0 24 24" aria-label="Anclado"><path d="M15 3l6 6-3 1-4 4 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 4-4z" fill="currentColor"/></svg>':''}</span>
      ${S?`<span class="tps">${pill('👁',S.c.v,S.p.v)}${pill('💬',S.c.com,S.p.com,true)}${pill('➕',S.c.seg,S.p.seg,true)}</span>`:''}</button>`};
  const icon={grid:'<svg viewBox="0 0 24 24"><path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    reels:'<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 8h18M8 3l3 5M14 3l3 5M10 11v6l5-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'};
  box.innerHTML=`<div class="igwrap"><div class="ig">
    <div class="igtop"><b>${esc(c.username||'')}</b><svg viewBox="0 0 24 24" class="chev"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg><span class="sp"></span><span class="zgrp" data-z="global">${bola('👁',B.vis.c,B.vis.p,false,'Visitas al perfil')}${bola('➕',B.seg.c,B.seg.p,false,'Seguidores nuevos')}${bola('👁→💬',ratio(B.tot.c.contactos,B.vis.c),ratio(B.tot.p.contactos,B.vis.p),true,'Visita → conversación')}${bola('➕→💬',ratio(B.tot.c.contactos,B.seg.c),ratio(B.tot.p.contactos,B.seg.p),true,'Seguidor nuevo → conversación')}</span></div>
    <div class="ighd">
      <div class="igav"><span class="ring">${foto?`<img src="${esc(foto)}" alt="">`:'<span class="igph round"></span>'}</span></div>
      <div class="igst">
        <div><b>${igNum(c.publicaciones)}</b><span>publicaciones</span></div>
        <div><b>${igNum(c.seguidores)}</b><span>seguidores</span></div>
        <div><b>${igNum(c.siguiendo)}</b><span>seguidos</span></div>
      </div>
    </div>
    <div class="igbio"><b>${esc(c.nombre||'')}</b><div>${bio}</div>${web?`<span class="igl"><svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2"/></svg>${esc(web)}${zc('enlace',B.cb.c??B.wa.c.contactos,sem(B.cb.c??B.wa.c.contactos,B.cb.p??B.wa.p.contactos),'Enlace de la bio')}</span>`:''}</div>
    <div class="igbt"><span>Seguir</span><span class="zw">Mensaje ${zc('dm',B.dm.c.contactos,sem(B.dm.c.contactos,B.dm.p.contactos),'Mensaje con plantilla')}</span><span class="zw">ℹ️ INFO ${zc('boton',B.bo.c.contactos,sem(B.bo.c.contactos,B.bo.p.contactos),'Botón ℹ️ INFO')}</span></div>
    <div class="ighl">${zc('destacadas',B.de.c.contactos,sem(B.de.c.contactos,B.de.p.contactos),'Historias destacadas')}${['Destacada','Destacada','Destacada','Destacada'].map((n,i)=>`<div><span class="hlc"></span><small>${n} ${i+1}</small></div>`).join('')}</div>
    <div class="igtabs">${['grid','reels'].map(k=>`<button type="button" data-igtab="${k}" aria-pressed="${perfilTab===k}" aria-label="${k==='grid'?'Publicaciones':'Reels'}">${icon[k]}</button>`).join('')}<span class="zw" title="Reels anclados">📌${zc('anclados',B.an.c.contactos,sem(B.an.c.contactos,B.an.p.contactos),'Reels anclados')}</span></div>
    <div class="iggrid">${shown.length?shown.map(tile).join(''):`<div class="empty" style="grid-column:1/-1">${pinMode?'Sin publicaciones.':'Marca tus reels anclados con «Elegir reels anclados» (a la derecha).'}</div>`}</div>
    ${!pinMode&&shown.length?'<p class="meta igpl">Solo se muestran los reels anclados. 👁 views nuevas · 💬 % de views que comentan · ➕ % de views que siguen.</p>':''}
  </div>
  <aside class="igleg">
    <div class="pper">${[7,30,90].map(d=>`<button type="button" data-per="${d}" aria-pressed="${perfilPer===d}">${d} días</button>`).join('')}<button type="button" data-per="0" aria-pressed="${perfilPer===0}">Personalizado</button></div>
    ${perfilPer===0?`<form class="pcus" id="perCus"><label>Desde <input type="date" name="d" value="${esc(perfilDesde)}" required></label><label>Hasta <input type="date" name="h" value="${esc(perfilHasta)}" required></label><button class="btn" type="submit">Aplicar</button></form>`:''}
    ${htmlResumen(B)}${htmlEnlace(B)}${htmlDestacadas(B)}${htmlAnclados(B)}${htmlOtras(B)}
    <p class="meta">Verde: igual o mejor que el periodo anterior de la misma duración; ámbar: hasta un 20 % peor; rojo: más de un 20 % peor; gris: sin datos para comparar. Conversaciones actualizadas cada hora; última sincronización de Instagram: ${c.ultima_sync?esc(new Date(c.ultima_sync).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'})):'—'}.</p>
  </aside></div>`;
}
async function togglePin(id){const cfg=Object.assign({},perfilData.cfg),a=Array.isArray(cfg.anclados)?[...cfg.anclados]:[];
  const i=a.indexOf(id);if(i>=0)a.splice(i,1);else{if(a.length>=3)a.shift();a.push(id)}
  cfg.anclados=a;perfilData.cfg=cfg;prepPerfil();renderPerfil();
  try{await window.fmpData.guardarPerfilCfg(cfg)}catch(e){toast('No se pudieron guardar los anclados: '+(e.message||e))}}
$('#igBox')&&$('#igBox').addEventListener('submit',async e=>{if(e.target.id==='perCus'){e.preventDefault();const f=new FormData(e.target),d=String(f.get('d')),h=String(f.get('h'));
    if(!d||!h||h<d){toast('Elige un «desde» anterior o igual al «hasta».');return}
    perfilDesde=d;perfilHasta=h;try{localStorage.setItem('fmpPerfilDesde',d);localStorage.setItem('fmpPerfilHasta',h)}catch{}renderPerfil();return}
  if(e.target.id!=='waForm')return;e.preventDefault();
  const d=String(new FormData(e.target).get('d')||'').trim();if(!/^https:\/\//.test(d)){toast('El enlace debe empezar por https://');return}
  try{await window.fmpData.guardarEnlace('whatsapp','Botón de WhatsApp de la web',d);toast('Guardado. Pon '+location.origin+'/l/whatsapp en el botón de la web.');perfilData=null;renderPerfil()}catch(err){toast('No se pudo guardar: '+(err.message||err))}});
$('#igBox')&&$('#igBox').addEventListener('click',e=>{const t=e.target.closest('[data-igtab],[data-ig],[data-z],[data-per],[data-pin],#pinBtn');if(!t)return;
  if(t.id==='pinBtn'){pinMode=!pinMode;perfilZona='anclados';renderPerfil();return}
  if(t.dataset.pin){togglePin(t.dataset.pin);return}
  if(t.dataset.per){perfilPer=Number(t.dataset.per);if(perfilPer===0&&!perfilDesde){const h=new Date(),d=new Date(Date.now()-29*864e5);perfilHasta=h.toLocaleDateString('sv-SE');perfilDesde=d.toLocaleDateString('sv-SE')}try{localStorage.setItem('fmpPerfilPer',perfilPer)}catch{}renderPerfil();return}
  if(t.dataset.z){perfilZona=t.dataset.z;renderPerfil();const id={global:'global',enlace:'enlace',destacadas:'destacadas',anclados:'anclados',dm:'otras',boton:'otras'}[perfilZona];const s=document.getElementById('pz-'+id);if(s)s.scrollIntoView({behavior:'smooth',block:'start'});return}
  if(t.dataset.igtab){perfilTab=t.dataset.igtab;renderPerfil();return}
  if(t.dataset.ig)window.open(t.dataset.ig,'_blank','noopener')});

/* ---------- vistas ---------- */
const VIEWS=['hoy','planificar','perfil','resultados','datos'],OLD={calendario:'planificar',tabla:'datos',grokbot:'datos',panel:'resultados'};
const curView=()=>{const h=location.hash.slice(1);return VIEWS.includes(h)?h:OLD[h]||'hoy'};
function render(){
  const v=curView();
  VIEWS.forEach(x=>{$('#v-'+x).hidden=x!==v});
  document.querySelectorAll('.tabs a').forEach(a=>{if(a.getAttribute('href')==='#'+v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  if(v==='hoy')renderHoy();else if(v==='planificar')renderPlan();else if(v==='perfil')renderPerfil();else if(v==='resultados')renderRes();else renderTable();
}

/* ---------- eventos ---------- */
fillOptions();renderSchema();render();
addEventListener('hashchange',render);
$('#prev').onclick=()=>{if(pMode==='semana')wk=addDays(wk,-7);else cur.setMonth(cur.getMonth()-1);renderPlan()};
$('#next').onclick=()=>{if(pMode==='semana')wk=addDays(wk,7);else cur.setMonth(cur.getMonth()+1);renderPlan()};
$('#hoyBtn').onclick=()=>{wk=TODAY;cur=new Date();cur.setDate(1);renderPlan()};
$('#pRange').onchange=renderPlan;
$('#q').oninput=$('#fEstado').onchange=$('#fDatos').onchange=renderTable;
$('#per').onchange=$('#grp').onchange=renderRes;
$('#rMore').onclick=()=>{showAllR=!showAllR;renderRes()};
$('#cpm').oninput=e=>{const v=Number(String(e.target.value).replace(',','.'));CPM=v>0?v:0;try{localStorage.setItem('fmpCPM',CPM||'')}catch{}
  renderRes()};
$('#mapa').addEventListener('mousemove',showTip);$('#mapa').addEventListener('mouseleave',()=>{$('#tip').hidden=true});
$('#mas').addEventListener('toggle',drawMap);
$('#ver').addEventListener('close',()=>{const v=$('#verBody video');if(v)v.pause()});
let assets=null;
function showMedia(){
  const f=F(),pi=$('#pvPortada'),u=blobUrl(f.portada.value),v=blobUrl(f.video.value);
  pi.hidden=!u;if(u)pi.src=u;else pi.removeAttribute('src');
  $('#pvVideo').textContent=v?'Vídeo subido ✓':'';
}
async function upload(input,field){
  const file=input.files&&input.files[0];if(!file)return;
  if(!assets){$('#fMsg').textContent='Solo los editores pueden subir archivos.';return}
  if(file.size>20*1024*1024){$('#fMsg').textContent='El archivo pasa de 20 MB.';input.value='';return}
  $('#fMsg').textContent='Subiendo…';
  try{const r=await assets.upload(file);F()[field].value=r.url||('/_blob/'+r.id);showMedia();$('#fMsg').textContent='Subido. Pulsa Guardar.'}
  catch(err){$('#fMsg').textContent='No se pudo subir: '+(err&&(err.message||err.code))}
}
$('#upPortada').onchange=e=>upload(e.target,'portada');
$('#upVideo').onchange=e=>upload(e.target,'video');
$('#nuevo').onclick=()=>openEditor(null,curView()==='planificar'&&pMode==='semana'&&wk!==TODAY?weekStart(wk):TODAY);
$('#lmX').onclick=$('#lmOk').onclick=()=>$('#lmDlg').close();
document.addEventListener('click',async e=>{
  const t=e.target,c=s=>t.closest(s);let el;
  if(c('#verClose')){$('#ver').close();return}
  if(el=c('[data-edit]')){$('#ver').close();openEditor(el.dataset.edit);return}
  if(el=c('[data-variant]')){if($('#ver').open)$('#ver').close();variantOf(el.dataset.variant);return}
  if(el=c('[data-next]')){const p=items.get(el.dataset.next);if(p){el.disabled=true;await setEstado(p.id,NEXT[p.estado||PIPE[0]])}return}
  if(el=c('[data-setest]')){el.disabled=true;await setEstado(el.dataset.sid,el.dataset.setest);return}
  if(el=c('[data-bulkpub]')){el.disabled=true;const late=visible().filter(p=>p.fecha&&p.fecha<TODAY&&p.fecha>=addDays(TODAY,-45)&&!['Publicado','Descartado'].includes(p.estado)&&(num(p.visitas)||/instagram\.com/i.test(p.linkVideo||'')));let i=0;
    try{for(const p of late){el.textContent=`Guardando ${++i} de ${late.length}…`;await save(p.id,{...p,estado:'Publicado'});await wait(120)}toast(`${late.length} piezas marcadas como publicadas`)}catch(err){toast('Se paró: '+(err.message||err.code));el.disabled=false}return}
  if(c('[data-allate]')){renderHoy.allLate=!renderHoy.allLate;renderHoy();return}
  if(el=c('[data-lmset]')){const k=el.closest('[data-lmkey]').dataset.lmkey;try{await saveLM(k,{estado:el.dataset.lmset});if($('#lmDlg').open)$('#lmMsg').textContent='Guardado.'}catch(err){toast('No se pudo guardar: '+(err.message||err.code))}return}
  if(el=c('[data-lm]')){openLM(el.dataset.lm);return}
  if(el=c('[data-plan]')){openEditor(null,nextFreeDay(),{tema:el.dataset.plan});return}
  if(el=c('[data-seeidea]')){ifil=new Set([el.dataset.seeidea]);pMode='tablero';$('#pRange').value='28';location.hash='planificar';render();return}
  if(el=c('[data-m]')){pMode=el.dataset.m;try{localStorage.setItem('fmpPlan2',pMode)}catch{}renderPlan();return}
  if(el=c('[data-if]')){const k=el.dataset.if;if(!k)ifil.clear();else if(ifil.has(k))ifil.delete(k);else ifil.add(k);renderPlan();return}
  if(el=c('[data-ver]')){openPreview(el.dataset.ver);return}
  if(el=c('[data-slot]')){const h=leerHueco(PLAN.celdas[el.dataset.slot]||'');openEditor(null,el.dataset.sday,{formato:h.formato||'Reel',tema:h.tema,cta:h.cta});return}
  if(el=c('[data-new]')){openEditor(null,el.dataset.new);return}
  if((el=c('[data-id]'))&&!el.closest('dialog')){openEditor(el.dataset.id);return}
  if((el=c('tr[data-g]'))&&['tema','cta'].includes($('#grp').value)){location.hash='datos';$('#q').value=el.dataset.g.startsWith('(sin')?'':el.dataset.g;renderTable();return}
  if(el=c('#tbl th[data-k]')){const k=el.dataset.k;if(sortK===k)sortD*=-1;else{sortK=k;sortD=['fecha','titulo','tema','cta','estado'].includes(k)?1:-1}renderTable()}
});
document.addEventListener('change',async e=>{
  const el=e.target.closest('[data-lmf]');if(!el)return;const k=el.closest('[data-lmkey]').dataset.lmkey;
  try{await saveLM(k,{[el.dataset.lmf]:el.value});if($('#lmDlg').open)$('#lmMsg').textContent='Guardado.';else toast('Lead magnet guardado')}catch(err){toast('No se pudo guardar: '+(err.message||err.code))}
});
// arrastrar: a otro día (semana y mes) o a otra columna (por estado)
const drops='[data-day],[data-d],[data-col]';
document.addEventListener('dragstart',e=>{const el=e.target.closest&&e.target.closest('[data-card],.chip[data-id]');if(!el)return;e.dataTransfer.setData('text/plain',el.dataset.card||el.dataset.id);e.dataTransfer.effectAllowed='move';el.classList.add('dragging')});
document.addEventListener('dragend',e=>{document.querySelectorAll('.dragging,.drop').forEach(x=>x.classList.remove('dragging','drop'))});
document.addEventListener('dragover',e=>{const d=e.target.closest&&e.target.closest(drops);if(!d)return;e.preventDefault();if(!d.classList.contains('drop')){document.querySelectorAll('.drop').forEach(x=>x.classList.remove('drop'));d.classList.add('drop')}});
document.addEventListener('drop',async e=>{const d=e.target.closest&&e.target.closest(drops);if(!d)return;e.preventDefault();d.classList.remove('drop');const id=e.dataTransfer.getData('text/plain');if(!items.has(id))return;
  if(d.dataset.col){if(items.get(id).estado!==d.dataset.col)await setEstado(id,d.dataset.col)}else await moveTo(id,d.dataset.day||d.dataset.d)});
$('#form').addEventListener('input',e=>{liveCalc();if(e.target.id==='fCta')renderFormLM()});
$('#cerrar').onclick=()=>$('#dlg').close();
$('#form').addEventListener('submit',async e=>{
  e.preventDefault();const o=readForm();
  if(!(o.titulo.trim()||o.tema)||!o.fecha){$('#fMsg').textContent='Falta el título o la fecha.';return}
  const id=editId||nid(),prev=editId?items.get(editId):{};
  if(!o.tema&&prev&&prev.tema)o.tema=prev.tema;
  const btn=$('#guardar');btn.disabled=true;$('#fMsg').textContent='Guardando…';
  try{await save(id,{...prev,...o,fuente:'web'});$('#dlg').close()}catch(err){$('#fMsg').textContent='No se guardó: '+(err.message||err.code)}
  btn.disabled=false;
});
$('#borrar').onclick=async()=>{const b=$('#borrar');if(b.textContent==='Eliminar'){b.textContent='¿Seguro? Pulsa otra vez';return}
  try{await col.doc(editId).delete();$('#dlg').close()}catch(err){$('#fMsg').textContent='No se borró: '+(err.message||err.code)}};
$('#duplicar').onclick=()=>{const id=editId;$('#dlg').close();variantOf(id)};
$('#revisar').onclick=review;$('#paste').oninput=()=>{$('#aplicar').disabled=true;pending=null};
$('#aplicar').onclick=()=>applyPending().catch(err=>{$('#pres').innerHTML='<span class="err">Error al guardar:</span> '+esc(err.message||err.code);$('#aplicar').textContent='Aplicar cambios'});
$('#cpPrompt').onclick=()=>copyText(PROMPT(),$('#cpres'));
$('#cpJson').onclick=()=>copyText(JSON.stringify({piezas:visible().map(p=>({...p})),leadmagnets:[...lms.values()]},null,1),$('#cpres'));
async function seedMissing(){const res=await fetch('/marketing/seed.json',{cache:'no-cache'});if(!res.ok)throw new Error('no se encontró el archivo de Notion');const arr=await res.json();return arr.filter(p=>p&&p.id&&!items.has(p.id))}
async function importSeed(b,r){
  b.disabled=true;
  try{
    const miss=await seedMissing();
    if(!miss.length){r.innerHTML='<span class="ok">Todas las piezas de Notion ya están aquí.</span>';b.disabled=false;return 0}
    let i=0;for(const p of miss){r.textContent=`Importando ${++i} de ${miss.length}…`;await save(p.id,{...p,fuente:'notion'});await wait(120)}
    r.innerHTML=`<span class="ok">Importadas ${miss.length} piezas.</span>`;b.disabled=false;return miss.length;
  }catch(err){r.innerHTML='<span class="err">Se paró la importación:</span> '+esc(err.message||err.code)+'. Puedes volver a pulsar para seguir.';b.disabled=false;return -1}
}
$('#imp').onclick=()=>importSeed($('#imp'),$('#impres'));
$('#impGo').onclick=async()=>{const n=await importSeed($('#impGo'),$('#impMsg'));if(n>=0){$('#impGo').hidden=$('#impNo').hidden=true;$('#impTxt').textContent='';setTimeout(()=>$('#impBar').hidden=true,4000)}};
$('#impNo').onclick=()=>{$('#impBar').hidden=true;try{localStorage.setItem('fmpImpHide',String(Date.now()))}catch{}};
let impChecked=false;
async function offerImport(){
  if(impChecked||readOnly||!col)return;impChecked=true;
  try{const h=Number(localStorage.getItem('fmpImpHide')||0);if(Date.now()-h<7*864e5)return}catch{}
  try{const miss=await seedMissing();if(!miss.length)return;
    $('#impTxt').textContent=`Hay ${miss.length} piezas de Notion que aún no están aquí.`;$('#impBar').hidden=false}catch{}
}

/* ---------- datos ---------- */
(async()=>{
  // Datos en Supabase: la página Next.js deja el adaptador en window.fmpData
  const db=window.fmpData;
  if(!db){note('No se pueden cargar los datos. Vuelve a iniciar sesión.');readOnly=true;return}
  col=db.collection('piezas');lmCol=db.collection('leadmagnets');readOnly=!db.canEdit;applyEstados(db.estados);applyListas(db.listas);PLAN=normPlan(db.plan);fillOptions();renderSchema();renderEstadosCfg();renderListasCfg();
  if(readOnly)note('Solo puedes ver: pide a Carlos permiso de edición para guardar cambios.');
  $('#mediaNote').textContent='Pronto: subir portada y vídeo del reel. De momento, usa el enlace de Drive o de Instagram.';$('#upPortada').disabled=$('#upVideo').disabled=true;
  const timer=setTimeout(()=>{if(!ready)note('Los datos aún no llegan. Si sigue así, revisa la conexión.')},10000);
  col.onSnapshot(snap=>{
    const m=new Map();for(const d of snap.docs){const v=d.data();if(v)m.set(d.id,{...v,tema:ideaOf(v.tema),id:d.id})}
    items=m;
    if(!snap.metadata.fromCache){ready=true;clearTimeout(timer);if(!readOnly)note('');offerImport()}
    lists();render();
    if($('#dlg').open&&editId&&!items.has(editId))$('#dlg').close();
  },err=>{clearTimeout(timer);note('Se perdió la conexión con los datos ('+String(err&&(err.code||err.message))+'). Recarga la página.')});
  lmCol.onSnapshot(snap=>{const m=new Map();for(const d of snap.docs){const v=d.data();if(v)m.set(d.id,{...v,id:d.id})}lms=m;render();refreshLMViews()},()=>{});
})();
}
