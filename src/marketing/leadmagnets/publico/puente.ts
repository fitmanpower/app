// El código que se mete dentro de cada página a medida para medirla y conectarla con la app.
// La página corre aislada (iframe sin allow-same-origin): no ve la sesión del equipo ni nada de team.fitmanpower.com. Solo habla por mensajes con Medida.tsx.
//   LM.responder("dulce", "Chocolate") o LM.responder({…}) · LM.resultado("clave") · LM.whatsapp("mensaje") · LM.pdf({titulo, intro, bloques}) · LM.casos
//   En el HTML: data-lm-pregunta="dulce" data-lm-valor="Chocolate" · data-lm="whatsapp" data-lm-mensaje="…" · data-lm="casos"
// LM.whatsapp solo abre WhatsApp si la página no tiene su botón; si lo tiene, le pone ese mensaje: así nadie sale de la página sin leer su resultado.
// Sin nada de eso (un artefacto traído tal cual) mide igualmente visitas, botones pulsados, enlaces y campos de elegir. Nunca lee campos de escribir.
import type { Caso } from "../motor";

export type MensajeLM = { lm: 1; t: "responder" | "resultado" | "whatsapp" | "pdf" | "clic" | "abrir" | "imprimir" | "error"; d: unknown };
export type DatosPagina = { casos: { texto: string; cita: string; foto: string }[]; titulo: string; prueba: boolean };

const PUENTE = `(function(){
var D=window.__LM__||{casos:[]};
function env(t,d){try{parent.postMessage({lm:1,t:t,d:JSON.parse(JSON.stringify(d===undefined?null:d))},"*")}catch(e){}}
["localStorage","sessionStorage"].forEach(function(n){try{window[n].length}catch(e){var m={};var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null}};Object.defineProperty(s,"length",{get:function(){return Object.keys(m).length}});try{Object.defineProperty(window,n,{value:s,configurable:true})}catch(x){}}});
window.LM={casos:D.casos,responder:function(k,v){var o={};if(k&&typeof k==="object")o=k;else o[k]=v;env("responder",o)},resultado:function(c){env("resultado",String(c))},whatsapp:function(m){var b=document.querySelector("[data-lm=whatsapp]");if(b)b.setAttribute("data-lm-mensaje",String(m||""));else env("whatsapp",String(m||""))},pdf:function(p){env("pdf",p||{})}};
window.open=function(u){if(u)env("abrir",String(u));return{closed:false,focus:function(){},close:function(){}}};
var imp=window.print;window.print=function(){env("imprimir");try{imp.call(window)}catch(e){}};
if(D.prueba){window.addEventListener("error",function(e){if(e.message)env("error",e.message)});window.addEventListener("unhandledrejection",function(e){env("error",String(e.reason&&e.reason.message||e.reason))})}
function texto(e){return((e.getAttribute("aria-label")||e.innerText||e.value||e.title||"")+"").replace(/\\s+/g," ").trim().slice(0,60)}
function pulsable(e){for(var n=0;e&&e.nodeType===1&&e!==document.body&&n<6;e=e.parentElement,n++){if(e.matches("a,button,summary,[role=button],[role=tab],[data-lm=whatsapp],[data-lm-pregunta],[onclick],input[type=submit],input[type=button]"))return e;if(e.matches("input,select,textarea,label"))return null;if(getComputedStyle(e).cursor==="pointer"&&(!e.parentElement||getComputedStyle(e.parentElement).cursor!=="pointer"))return e}return null}
document.addEventListener("click",function(ev){var e=pulsable(ev.target);if(!e)return;
var q=e.closest("[data-lm-pregunta]");if(q&&!q.matches("input,select,textarea")){var o={};o[q.getAttribute("data-lm-pregunta")]=q.getAttribute("data-lm-valor")||texto(q);env("responder",o)}
var x=texto(e);if(x)env("clic",x);
if(e.getAttribute("data-lm")==="whatsapp"){ev.preventDefault();env("whatsapp",e.getAttribute("data-lm-mensaje")||"");return}
var a=e.closest("a[href]");if(a&&!a.hasAttribute("download")){var h=a.getAttribute("href");if(h.charAt(0)!=="#"){if(!/^(blob|data|javascript):/i.test(h))ev.preventDefault();if(/^(https?|tel|mailto):/i.test(h))env("abrir",h)}}
if(a&&a.hasAttribute("download"))env("imprimir")},true);
document.addEventListener("submit",function(e){e.preventDefault()},true);
document.addEventListener("change",function(ev){var e=ev.target,t=(e.type||"").toLowerCase(),q=e.getAttribute&&e.getAttribute("data-lm-pregunta");if(!q&&!/^(radio|checkbox|range|number|select-one)$/.test(t))return;if(/^(password|email|tel|file)$/.test(t))return;
var l=e.labels&&e.labels[0],k=q||(t!=="radio"&&l?texto(l):"")||e.name||e.id;if(!k)return;var v=t==="select-one"?(e.options[e.selectedIndex]||{}).text:t==="checkbox"?(e.checked?"sí":"no"):t==="radio"?(l&&texto(l)||e.value):e.value;var o={};o[k]=v;env("responder",o)},true);
function casos(){document.querySelectorAll('[data-lm="casos"]').forEach(function(c){if(c.getAttribute("data-lm-hecho"))return;c.setAttribute("data-lm-hecho","1");c.textContent="";
if(!D.casos.length){if(D.prueba){c.style.cssText+=";border:2px dashed currentColor;border-radius:12px;padding:16px;opacity:.7";c.textContent="Espacio reservado: aquí saldrán los casos de éxito autorizados. Mientras no haya, quien abra la página no ve este hueco."}else c.style.display="none";return}
var h=document.createElement("h2");h.textContent=D.titulo;c.appendChild(h);
D.casos.forEach(function(x){var f=document.createElement("figure");f.style.cssText="margin:0 0 16px;display:flex;gap:12px;align-items:flex-start";if(x.foto){var i=document.createElement("img");i.src=x.foto;i.alt="";i.style.cssText="width:64px;height:64px;border-radius:50%;object-fit:cover;flex:none";f.appendChild(i)}var d=document.createElement("div");if(x.cita){var b=document.createElement("p");b.style.margin="0 0 4px";b.textContent="«"+x.cita+"»";d.appendChild(b)}var s=document.createElement("strong");s.textContent=x.texto;d.appendChild(s);f.appendChild(d);c.appendChild(f)})})}
function listo(){casos();new MutationObserver(casos).observe(document.documentElement,{childList:true,subtree:true})}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",listo);else listo();
})();`;

export const datosCasos = (cs: Caso[], frase: (c: Caso) => string): DatosPagina["casos"] =>
  cs.map((c) => ({ texto: frase(c), cita: c.cita ?? "", foto: /^https:\/\//.test(c.foto_url ?? "") ? c.foto_url! : "" }));

/** El documento que se enseña: la página con el puente delante de todo lo demás. */
export function montar(html: string, d: DatosPagina): string {
  const guion = `<script>window.__LM__=${JSON.stringify(d).replace(/</g, "\\u003c")};${PUENTE}</script>`;
  const vista = /<meta[^>]+name=["']?viewport/i.test(html) ? "" : `<meta name="viewport" content="width=device-width,initial-scale=1">`;
  const m = html.match(/<head(\s[^>]*)?>/i) ?? html.match(/<html(\s[^>]*)?>/i);
  if (m) { const i = m.index! + m[0].length; return html.slice(0, i) + `<meta charset="utf-8">${vista}` + guion + html.slice(i); }
  return `<!DOCTYPE html><html lang="es"><meta charset="utf-8">${vista}${guion}${html.replace(/^\s*<!doctype[^>]*>/i, "")}`;
}
