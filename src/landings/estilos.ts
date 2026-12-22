// Estilos de las landings (página pública y lienzo del editor). Van dentro del HTML de la página pública
// para que se pinte sin esperar a ningún archivo más.
export const CSS_LANDING = `/* Landing: lo que ve la gente (y el lienzo del editor). Todo va dentro de .lp para no mezclarse con el panel.
   Se adapta al ancho de su caja (container queries), así el editor puede enseñar la vista de móvil sin cambiar la ventana. */
.lp{container-type:inline-size;font-family:var(--lp-fuente);color:var(--lp-texto);background:var(--lp-fondo);line-height:1.5;-webkit-font-smoothing:antialiased;min-height:100%;color-scheme:light}
.lp *{box-sizing:border-box}
.lp img{max-width:100%;height:auto;display:block}
.lp a{color:inherit}
.lp-sec{position:relative}
.lp-sec.lp-borde{border-bottom:1px solid #e6e6e6}
.lp-cont{max-width:var(--lp-ancho);margin:0 auto;padding:0 20px}
.lp-ancho-estrecho .lp-cont{max-width:min(var(--lp-ancho),720px)}
.lp-ancho-completo .lp-cont{max-width:none;padding:0}
.lp-fila{display:grid;gap:28px;align-items:start}
.lp-col{min-width:0;display:flex;flex-direction:column}
.lp-b{min-width:0}
.lp-b+.lp-b{margin-top:10px}

.lp-txt{margin:0;font-size:calc(var(--t) * 1px);line-height:1.3;overflow-wrap:break-word}
.lp-parrafo{line-height:1.6}
.lp-acento{color:var(--lp-acento)}
.lp-lista{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px;font-size:calc(var(--t) * 1px)}
.lp-lista li{display:flex;gap:10px;align-items:flex-start}
.lp-li-ico{flex:0 0 26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;background:color-mix(in srgb,var(--lp-acento) 22%,transparent);color:color-mix(in srgb,var(--lp-acento) 60%,#000)}
.lp-ico-cruz .lp-li-ico{background:#fde2e1;color:#c0362c}
.lp-ico-punto .lp-li-ico{background:none;font-size:22px}
.lp-img{display:flex;flex-direction:column}
.lp-img img{margin:0 auto}
.lp-img[style*="text-align: left"] img{margin-left:0}
.lp-img[style*="text-align: right"] img{margin-right:0}
.lp-galeria{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:10px}
.lp-galeria img{width:100%;aspect-ratio:1;object-fit:cover}
.lp-galeria-orig{align-items:start}
.lp-galeria-orig img{aspect-ratio:auto;height:auto}
.lp-video{position:relative;aspect-ratio:16/9;overflow:hidden;background:#000;box-shadow:0 10px 30px rgb(0 0 0/.15)}
.lp-video iframe,.lp-video video{position:absolute;inset:0;width:100%;height:100%;border:0}

.lp-boton-caja{display:flex;flex-direction:column}
.lp-boton{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-decoration:none;background:var(--lp-boton);color:var(--lp-boton-t) !important;border-radius:var(--lp-radio);padding:16px 28px;font-weight:800;font-size:calc(var(--t) * 1px);line-height:1.2;box-shadow:0 4px 0 rgb(0 0 0/.12),0 8px 20px rgb(0 0 0/.08);transition:transform .12s,filter .12s;text-align:center;align-self:center}
.lp-boton:hover{transform:translateY(-1px);filter:brightness(1.04)}
.lp-boton.completo{align-self:stretch}
.lp-boton-caja[style*="text-align: left"] .lp-boton:not(.completo){align-self:flex-start}
.lp-boton-caja[style*="text-align: right"] .lp-boton:not(.completo){align-self:flex-end}
.lp-boton-s{font-size:.62em;font-weight:500;opacity:.85}

.lp-incrustado{width:100%;border:0;display:block;background:transparent}
.lp-cuenta{display:flex;justify-content:center;gap:10px}
.lp-cuenta div{display:flex;flex-direction:column;align-items:center;min-width:68px;padding:10px 8px;border-radius:var(--lp-radio);background:#111;color:#fff}
.lp-cuenta b{font-size:30px;line-height:1;font-variant-numeric:tabular-nums}
.lp-cuenta span{font-size:11px;text-transform:uppercase;letter-spacing:.06em;opacity:.75;margin-top:4px}
.lp-cuenta-fin{font-weight:800;font-size:20px}
.lp-testis{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}
.lp-testi{margin:0;border:1px solid #e8e8e8;background:#fff;color:#111;border-radius:var(--lp-radio);padding:18px;display:flex;flex-direction:column;gap:12px;text-align:left}
.lp-testi blockquote{margin:0;font-size:15.5px;line-height:1.55}
.lp-testi blockquote::before{content:"“";display:block;font-size:40px;line-height:.6;color:var(--lp-acento);font-family:Georgia,serif}
.lp-testi figcaption{display:flex;gap:10px;align-items:center;margin-top:auto}
.lp-testi figcaption img{width:44px;height:44px;border-radius:50%;object-fit:cover}
.lp-testi figcaption span{display:flex;flex-direction:column;font-size:14px}
.lp-testi small{color:#2b8a3e;font-weight:700}
.lp-faq{display:flex;flex-direction:column;gap:8px;text-align:left}
.lp-faq details{border:1px solid #e6e6e6;border-radius:var(--lp-radio);background:#fff;color:#111}
.lp-faq summary{cursor:pointer;padding:14px 16px;font-weight:700;list-style:none;display:flex;justify-content:space-between;gap:10px}
.lp-faq summary::after{content:"+";font-size:20px;line-height:1}
.lp-faq details[open] summary::after{content:"−"}
.lp-faq details>div{padding:0 16px 14px;line-height:1.6}
.lp-progreso p{margin:6px 0 0;font-size:14px;text-align:center;font-weight:600}
.lp-progreso-barra{height:14px;border-radius:99px;background:#eee;overflow:hidden}
.lp-progreso-barra span{display:block;height:100%;background:repeating-linear-gradient(45deg,var(--lp-acento) 0 12px,color-mix(in srgb,var(--lp-acento) 80%,#fff) 12px 24px);border-radius:inherit}
.lp-hr{border:0;border-top:1px solid #e2e2e2;margin:8px 0}
.lp-html{width:100%;border:0;display:block}

/* Ventana emergente (formulario o calendario) */
.lp-emergente{border:0;padding:0;border-radius:14px;width:min(560px,94vw);max-height:92vh;overflow:auto;box-shadow:0 20px 60px rgb(0 0 0/.35)}
.lp-emergente::backdrop{background:rgb(0 0 0/.55)}
.lp-emergente-caja{position:relative;padding:18px 14px 8px;font-family:var(--lp-fuente)}
.lp-emergente-caja h2{margin:0 30px 10px;text-align:center;font-size:20px}
.lp-emergente-x{position:absolute;top:8px;right:8px;border:0;background:#f1f1f1;border-radius:50%;width:32px;height:32px;cursor:pointer;font-size:14px}

/* Ocultar en móvil u ordenador */
@container (min-width: 721px){.lp-oculto-ordenador{display:none !important}}
@container (max-width: 720px){
  .lp-oculto-movil{display:none !important}
  .lp-fila{grid-template-columns:1fr !important;gap:18px}
  .lp-cont{padding:0 16px}
  .lp-titular{font-size:calc(var(--t) * .74px)}
  .lp-subtitulo{font-size:calc(var(--t) * .86px)}
  .lp-boton{padding:14px 18px;font-size:calc(var(--t) * .9px)}
  .lp-galeria{grid-template-columns:repeat(var(--cols-m,1),minmax(0,1fr))}
  .lp-cuenta div{min-width:58px}
  .lp-cuenta b{font-size:24px}
}

/* Página pública */
html:has(.lp-publica),body:has(.lp-publica){margin:0;background:#fff}
.lp-publica{min-height:100vh}
.lp-no{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-family:system-ui,sans-serif;color:#555;padding:20px;text-align:center}
/* Formulario o calendario dentro de una landing: sin fondo ni márgenes de página */
html.incrustado,html.incrustado body{background:transparent !important;min-height:0 !important}
.lp-aviso-prueba{position:sticky;top:0;z-index:50;background:#111;color:#fff;font:600 12.5px system-ui,sans-serif;text-align:center;padding:6px}
/* Automatización: bloques que aparecen en un punto del vídeo */
.lp:not(.lp-ed) .lp-revelar:not(.lp-visto){display:none}
.lp-revelar.lp-visto{animation:lp-aparece .5s ease-out}
@keyframes lp-aparece{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.lp-ed .lp-revelar{opacity:.85;outline:1px dashed #f59e0b;outline-offset:2px}
.lp-revelar-marca{display:inline-block;margin-bottom:4px;background:#fef3c7;color:#92400e;font:600 11px system-ui,sans-serif;padding:3px 7px;border-radius:5px}`;
