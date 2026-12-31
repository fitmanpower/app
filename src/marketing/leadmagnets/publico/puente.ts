// El código que se mete dentro de cada artefacto para conectarlo con la app. La página corre aislada (iframe sin allow-same-origin): no ve la sesión
// del equipo ni nada de team.fitmanpower.com; solo manda mensajes a PaginaLM.tsx. Qué recoge y qué puede usar el artefacto: README, «Lead magnets».
export type MensajeLM = { lm: 1; t: "responder" | "boton" | "lead" | "abrir" | "descarga"; d: unknown };

const PUENTE = `(function(){
var D=window.__LM__||{};
function env(t,d){try{parent.postMessage({lm:1,t:t,d:JSON.parse(JSON.stringify(d===undefined?null:d))},"*")}catch(e){}}
["localStorage","sessionStorage"].forEach(function(n){try{window[n].length}catch(e){var m={};var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null}};Object.defineProperty(s,"length",{get:function(){return Object.keys(m).length}});try{Object.defineProperty(window,n,{value:s,configurable:true})}catch(x){}}});
function bajar(q){var b=q.data instanceof Blob?q.data:new Blob([q.data]);var x=String(q.filename||"").split(".").pop().toLowerCase(),t={pdf:"application/pdf",png:"image/png",jpg:"image/jpeg",csv:"text/csv",txt:"text/plain",html:"text/html"}[x];if(t&&b.type!==t)b=new Blob([b],{type:t});var u=URL.createObjectURL(b),a=document.createElement("a");a.href=u;a.download=q.filename||"archivo";document.documentElement.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},60000);return Promise.resolve({status:"saved"})}
window.claude={use:function(n){return Promise.resolve(n==="downloads"?{save:bajar}:null)},complete:function(){return Promise.reject(new Error("No disponible"))}};
window.LM={guardado:D.guardado||null,prueba:!!D.prueba,lead:function(d){env("lead",d||{})},contacto:function(d){d=d||{};if(d.respuestas)env("responder",d.respuestas);env("lead",{nombre:d.nombre,email:d.email,telefono:d.telefono,acepta:d.quiere_contacto,consentimiento:d.consentimiento})},responder:function(k,v){var o={};if(k&&typeof k==="object")o=k;else o[k]=v;env("responder",o)}};
window.open=function(u){if(u)env("abrir",String(u));return{closed:false,focus:function(){},close:function(){}}};
function limpio(t,n){return String(t||"").replace(/\\s+/g," ").trim().slice(0,n)}
function texto(e){return limpio(e.getAttribute("aria-label")||e.innerText||e.value||e.title,60)}
function etiqueta(e){var l=e.labels&&e.labels[0],r=e.getAttribute("aria-labelledby"),x=r&&document.getElementById(r.split(" ")[0]);return limpio(l&&l.innerText||e.getAttribute("aria-label")||x&&x.innerText||e.placeholder||e.name||e.id,80).replace(/[\\s:*]+$/,"")}
function grupo(e){var f=e.closest("fieldset"),l=f&&f.querySelector("legend");return l?limpio(l.innerText,80):""}
function sinTildes(t){return t.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase()}
/* qué dato de contacto es un campo */
function dato(e){var t=(e.type||"").toLowerCase(),q=e.getAttribute("data-lm");if(/^(nombre|email|telefono|acepta)$/.test(q||""))return q;if(e.hasAttribute("data-lm-pregunta"))return"";
var s=sinTildes([e.name,e.id,e.autocomplete,etiqueta(e)].join(" "));
if(t==="checkbox")return /contact|llam|escrib(a|e|i)|novedades|avis(ad|en)|quiero que me/.test(s)?"acepta":"";
if(!/^(text|email|tel|)$/.test(t)||e.tagName!=="INPUT")return"";
if(t==="email"||/e-?mail|correo/.test(s))return"email";if(t==="tel"||/telefono|movil|whats|phone/.test(s))return"telefono";if(/\\bnombre\\b|\\bname\\b|como te llamas/.test(s)&&!/usuario|user/.test(s))return"nombre";return""}
var C={},ult="";
function leer(e){if(!e.matches||!e.matches("input,select,textarea"))return;var k=dato(e);if(k)C[k]=k==="acepta"?e.checked:limpio(e.value,200)}
function lead(){document.querySelectorAll("input").forEach(function(e){if(dato(e)&&(e.type==="checkbox"||e.value))leer(e)});
var o={};if(/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(C.email||""))o.email=C.email;if((C.telefono||"").replace(/\\D/g,"").length>=8)o.telefono=C.telefono;if(!o.email&&!o.telefono)return;
if(C.nombre)o.nombre=C.nombre;if(typeof C.acepta==="boolean")o.acepta=C.acepta;var j=JSON.stringify(o);if(j===ult)return;ult=j;env("lead",o)}
document.addEventListener("input",function(ev){leer(ev.target)},true);
function pulsable(e){for(var n=0;e&&e.nodeType===1&&e!==document.body&&n<6;e=e.parentElement,n++){if(e.matches("a,button,summary,[role=button],[role=tab],[role=radio],[data-lm-pregunta],[onclick],input[type=submit],input[type=button]"))return e;if(e.matches("input,select,textarea,label"))return null;if(getComputedStyle(e).cursor==="pointer"&&(!e.parentElement||getComputedStyle(e.parentElement).cursor!=="pointer"))return e}return null}
document.addEventListener("click",function(ev){var e=pulsable(ev.target);if(!e)return;
var q=e.closest("[data-lm-pregunta]"),x=texto(e);if(q&&!q.matches("input,select,textarea")){var o={};o[q.getAttribute("data-lm-pregunta")]=q.getAttribute("data-lm-valor")||texto(q);env("responder",o)}else if(x)env("boton",x);
/* al seguir adelante, no al volver atrás o cerrar */
if(!/^\\W*(volver|atras|anterior|cerrar|cancelar)/.test(sinTildes(x))&&!e.disabled)lead();
var a=e.closest("a[href]");if(!a)return;var h=a.getAttribute("href");if(a.hasAttribute("download")){env("descarga");return}if(h.charAt(0)==="#"||/^(blob|data|javascript):/i.test(h))return;ev.preventDefault();if(/^(https?|tel|mailto):/i.test(h))env("abrir",h)},true);
document.addEventListener("submit",function(e){e.preventDefault();lead()},true);
document.addEventListener("change",function(ev){var e=ev.target;if(!e.matches||!e.matches("input,select,textarea"))return;leer(e);var t=(e.type||"").toLowerCase();if(dato(e)||/^(password|file|email|tel|hidden)$/.test(t))return;
var q=e.getAttribute("data-lm-pregunta"),v=t==="select-one"?(e.options[e.selectedIndex]||{}).text:t==="checkbox"?(e.checked?"sí":"no"):t==="radio"?(e.getAttribute("data-lm-valor")||etiqueta(e)||e.value):limpio(e.value,300);
var k=q||(t==="radio"?grupo(e)||e.name:etiqueta(e));if(!k||!v)return;var o={};o[k]=v;env("responder",o)},true);
})();`;

/** El documento que se enseña: la página con el puente delante de todo lo demás. */
export function montar(html: string, d: { guardado: Record<string, string> | null; prueba?: boolean }): string {
  const guion = `<script>window.__LM__=${JSON.stringify(d).replace(/</g, "\\u003c")};${PUENTE}</script>`;
  const vista = /<meta[^>]+name=["']?viewport/i.test(html) ? "" : `<meta name="viewport" content="width=device-width,initial-scale=1">`;
  const m = html.match(/<head(\s[^>]*)?>/i) ?? html.match(/<html(\s[^>]*)?>/i);
  if (m) { const i = m.index! + m[0].length; return html.slice(0, i) + `<meta charset="utf-8">${vista}` + guion + html.slice(i); }
  return `<!DOCTYPE html><html lang="es"><meta charset="utf-8">${vista}${guion}${html.replace(/^\s*<!doctype[^>]*>/i, "")}`;
}
