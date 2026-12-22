/* Landings de FitManPower: todo lo que se mueve en la página pública, sin librerías (unos pocos KB).
   - cuenta las visitas, los clics y los registros (con la versión del test A/B) y mide clics, scroll y vídeo (mapa de calor);
   - píxel de Meta, código propio de la cabecera;
   - pasa los utm de la visita a los enlaces propios y a los formularios; carga los formularios al acercarse y ajusta su alto;
   - ventana emergente, cuenta atrás, bloques que aparecen en un punto del vídeo.
   Si cambias este archivo, súbele el número (lp-2.js) y cambia JS_LANDING en src/landings/servidor.ts y en Prueba.tsx. */
(function () {
  "use strict";
  var el = document.getElementById("lp-cfg");
  if (!el || window.__lp) return;
  window.__lp = 1;
  var cfg = {};
  try { cfg = JSON.parse(el.textContent || "{}"); } catch (e) { return; }
  var slug = cfg.slug, v = cfg.v || null, prueba = !!cfg.prueba;
  var registrar = !prueba && !/bot|crawl|spider|preview|facebookexternalhit|whatsapp|headless|lighthouse/i.test(navigator.userAgent);
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var rpc = function (fn, body, salida) {
    if (!cfg.sb || !cfg.key) return;
    try {
      fetch(cfg.sb + "/rest/v1/rpc/" + fn, { method: "POST", keepalive: !!salida,
        headers: { "content-type": "application/json", apikey: cfg.key, authorization: "Bearer " + cfg.key }, body: JSON.stringify(body) }).catch(function () {});
    } catch (e) { /* */ }
  };
  var evento = function (tipo) { if (registrar) rpc("mkt_lan_evento", { s: slug, tipo: tipo, v: v }); };

  // ── Consulta de la visita (utm, fbclid…) para enlaces propios y formularios ──────────────────────────────────────
  var q = (function () {
    var p = new URLSearchParams(location.search); p.delete("prueba"); p.delete("v");
    if (v && !p.has("lp_version")) p.set("lp_version", v);
    return p.toString();
  })();
  var conQ = function (u) {
    if (!q || !u) return u;
    var h = u.split("#"); return h[0] + (h[0].indexOf("?") >= 0 ? "&" : "?") + q + (h[1] ? "#" + h[1] : "");
  };
  $$("a[data-lp-q]").forEach(function (a) { a.setAttribute("href", conQ(a.getAttribute("href"))); });

  // ── Formularios y calendarios en marcos: se cargan al acercarse; su alto lo avisa la página de dentro ───────────
  var cargarMarco = function (f) { if (!f.getAttribute("src") && f.dataset.lpSrc) f.setAttribute("src", conQ(f.dataset.lpSrc)); };
  var cerca = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      var t = e.target; cerca.unobserve(t);
      if (t.tagName === "IFRAME") cargarMarco(t); else if (t.tagName === "VIDEO") t.preload = "metadata";
    });
  }, { rootMargin: "800px 0px" }) : null;
  $$("iframe[data-lp-src]").forEach(function (f) { if (cerca) cerca.observe(f); else cargarMarco(f); });
  $$("video[data-lp-cerca]").forEach(function (x) { if (cerca) cerca.observe(x); else x.preload = "metadata"; });

  // ── Píxel de Meta y código propio ───────────────────────────────────────────────────────────────────────────────
  var fbq = function () { if (window.fbq) window.fbq.apply(null, arguments); };
  if (cfg.pixel) {
    (function (f, b, e, u, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = u; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", cfg.pixel); window.fbq("track", "PageView");
  }
  if (cfg.cabecera) { try { document.head.appendChild(document.createRange().createContextualFragment(cfg.cabecera)); } catch (e) { /* código mal escrito */ } }

  // ── Ventana emergente ───────────────────────────────────────────────────────────────────────────────────────────
  var dlg = null, dlgMarco = null;
  if (cfg.emergente && cfg.emergente.slug) {
    var em = cfg.emergente, fuera = /^https:\/\/\S+$/i.test(em.slug);
    var src = fuera ? em.slug : "/" + (em.tipo === "calendario" ? "r" : "f") + "/" + em.slug + "?incrustado=1";
    dlg = document.createElement("dialog"); dlg.className = "lp-emergente";
    dlg.innerHTML = '<div class="lp-emergente-caja"><button type="button" class="lp-emergente-x" aria-label="Cerrar">✕</button>' +
      (em.titulo ? "<h2></h2>" : "") + '<iframe class="lp-incrustado" title="Formulario" allow="camera; microphone; autoplay; clipboard-write"></iframe></div>';
    if (em.titulo) dlg.querySelector("h2").textContent = em.titulo;
    dlgMarco = dlg.querySelector("iframe");
    dlgMarco.style.height = (em.tipo === "calendario" ? 680 : 520) + "px";
    dlgMarco.dataset.lpSrc = src;
    dlg.querySelector(".lp-emergente-x").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    (document.querySelector(".lp-publica") || document.body).appendChild(dlg);
    // Se prepara en cuanto la página está quieta, para que al pulsar el botón salga al momento.
    var preparar = function () { cargarMarco(dlgMarco); };
    if ("requestIdleCallback" in window) requestIdleCallback(preparar, { timeout: 4000 }); else setTimeout(preparar, 2500);
  }

  // ── Clics en botones: contador, evento del píxel y ventana emergente ───────────────────────────────────────────
  var hizoClic = false; // se cuenta una vez por visita: así «% que hace clic» compara bien las versiones del test
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-lp-clic]");
    if (!a) return;
    if (!hizoClic) { hizoClic = true; evento("clic"); }
    if (a.dataset.lpPixel) fbq("track", a.dataset.lpPixel);
    if (a.dataset.lpEmergente && dlg) { e.preventDefault(); cargarMarco(dlgMarco); dlg.showModal(); }
  });
  evento("visita");

  // ── Mensajes de los marcos: alto del formulario y registro terminado ───────────────────────────────────────────
  var marcosVideo = new Map(), envio = false;
  window.addEventListener("message", function (e) {
    var d = e.data;
    if (e.origin === location.origin && d && typeof d === "object") {
      if (d.fmpAltura > 100) $$("iframe.lp-incrustado").forEach(function (f) {
        if (f.contentWindow === e.source && Math.abs(f.offsetHeight - d.fmpAltura) > 2) f.style.height = Math.min(d.fmpAltura, 4000) + "px";
      });
      if (d.fmpEnviado && !envio) { envio = true; evento("conversion"); fbq("track", "Lead"); }
    }
    var bid = e.source ? marcosVideo.get(e.source) : null;
    if (!bid) return;
    try { d = typeof d === "string" ? JSON.parse(d) : d; } catch (x) { return; }
    if (!d) return;
    if (d.fmp === "pantalla" && e.origin === location.origin && typeof d.s === "number") tiempo(bid, d.s, typeof d.d === "number" ? d.d : undefined);
    else if (/youtube/.test(e.origin) && d.event === "infoDelivery" && d.info && d.info.currentTime != null) tiempo(bid, d.info.currentTime, d.info.duration);
    else if (/vimeo/.test(e.origin)) {
      if (d.event === "ready") e.source.postMessage(JSON.stringify({ method: "addEventListener", value: "timeupdate" }), "*");
      else if (d.event === "timeupdate" && d.data && d.data.seconds != null) tiempo(bid, d.data.seconds, d.data.duration);
    }
  });

  // ── Cuenta atrás ────────────────────────────────────────────────────────────────────────────────────────────────
  $$("[data-lp-cuenta]").forEach(function (c) {
    var o = {}; try { o = JSON.parse(c.dataset.lpCuenta); } catch (e) { return; }
    var fin;
    if (o.modo === "fecha") fin = o.fecha ? new Date(o.fecha).getTime() : Date.now();
    else {
      var k = "lpCuenta:" + o.id, ini = 0;
      try { ini = Number(localStorage.getItem(k)) || 0; if (!ini) { ini = Date.now(); localStorage.setItem(k, String(ini)); } } catch (e) { ini = Date.now(); }
      fin = ini + (o.minutos || 15) * 60000;
    }
    var cajas = {}; $$("[data-k]", c).forEach(function (d) { cajas[d.dataset.k] = d; });
    var pinta = function () {
      var queda = Math.max(0, fin - Date.now());
      if (!queda) { var f = document.createElement("div"); f.className = "lp-cuenta-fin"; f.textContent = o.fin; c.replaceWith(f); clearInterval(t); return; }
      var s = Math.floor(queda / 1000), val = { "días": Math.floor(s / 86400), horas: Math.floor(s / 3600) % 24, min: Math.floor(s / 60) % 60, seg: s % 60 };
      for (var k in cajas) { cajas[k].firstChild.textContent = String(val[k]).padStart(2, "0"); if (k === "días") cajas[k].style.display = val[k] > 0 ? "" : "none"; }
    };
    var t = setInterval(pinta, 1000); pinta();
  });

  // ── Medición (mapa de calor, scroll, vídeo) ────────────────────────────────────────────────────────────────────
  var visita = "";
  try { visita = sessionStorage.getItem("lpVisita:" + slug) || ""; } catch (e) { /* */ }
  if (!visita) { visita = Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4); try { sessionStorage.setItem("lpVisita:" + slug, visita); } catch (e) { /* */ } }
  var movil = window.innerWidth < 721, cola = [];
  var r2 = function (n) { return Math.round(n * 1000) / 1000; };
  var meter = function (ev) {
    if (!registrar) return;
    if (ev.t !== "clic") cola = cola.filter(function (x) { return !(x.t === ev.t && x.b === ev.b); });
    cola.push(ev);
  };
  var enviar = function (salida) {
    if (!cola.length) return;
    var eventos = cola.slice(0, 60); cola = cola.slice(60);
    rpc("mkt_lan_registrar", { s: slug, visita: visita, movil: movil, eventos: eventos, v: v }, salida);
  };
  setInterval(function () { enviar(false); }, 4000);
  window.addEventListener("pagehide", function () { enviar(true); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") enviar(true); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && (e.target.closest("[data-lp-id]") || e.target.closest("[data-lp-sid]"));
    if (!b) return;
    var r = b.getBoundingClientRect();
    meter({ t: "clic", b: b.dataset.lpId || b.dataset.lpSid, x: r2((e.clientX - r.left) / r.width), y: r2((e.clientY - r.top) / r.height) });
  }, true);
  var maxScroll = 0;
  var scroll = function () {
    var p = Math.min(100, Math.round(((window.scrollY + window.innerHeight) / document.documentElement.scrollHeight) * 100));
    if (p >= maxScroll + 5 || (p === 100 && maxScroll < 100)) { maxScroll = p; meter({ t: "scroll", v: p }); }
  };
  window.addEventListener("scroll", scroll, { passive: true });
  setTimeout(scroll, 500);

  // Bloques que aparecen en un punto del vídeo (y los que ya vio en otra visita, directamente).
  var revelados = function () { try { return JSON.parse(localStorage.getItem("lpRevelados") || "[]"); } catch (e) { return []; } };
  var vistos = revelados();
  $$("[data-lp-revelar]").forEach(function (b) { if (vistos.indexOf(b.dataset.lpId) >= 0) b.classList.add("lp-visto"); });
  var estado = {};
  var tiempo = function (bid, seg, dur) {
    var s = estado[bid]; if (!s || !(seg >= 0)) return;
    if (seg > s.max) {
      s.max = seg;
      if (seg - s.enviado >= 3 || (dur && seg >= dur - 1)) { s.enviado = seg; meter({ t: "video", b: bid, v: Math.round(seg), d: dur ? Math.round(dur) : undefined }); }
    }
    $$("[data-lp-revelar]").forEach(function (b) {
      var p = (b.dataset.lpRevelar || "").split(":");
      if (p[0] === bid && seg >= Number(p[1]) && !b.classList.contains("lp-visto")) {
        b.classList.add("lp-visto");
        try { var r = revelados(); if (r.indexOf(b.dataset.lpId) < 0) r.push(b.dataset.lpId); localStorage.setItem("lpRevelados", JSON.stringify(r.slice(-200))); } catch (e) { /* */ }
      }
    });
    s.hitos.forEach(function (h, i) {
      if (seg >= h.seg && !s.hechos[i]) { s.hechos[i] = 1; if (h.pixel && registrar) fbq("track", h.pixel, { content_name: "video " + Math.round(h.seg) + "s" }); }
    });
  };
  $$("[data-lp-video]").forEach(function (caja) {
    var bid = caja.dataset.lpVideo, hitos = [];
    try { hitos = JSON.parse(caja.dataset.lpHitos || "[]"); } catch (e) { /* */ }
    estado[bid] = { max: -1, enviado: -10, hitos: hitos, hechos: {} };
    var vid = caja.querySelector("video");
    if (vid) { vid.addEventListener("timeupdate", function () { tiempo(bid, vid.currentTime, vid.duration || undefined); }); return; }
    var f = caja.querySelector("iframe");
    if (!f) return;
    var hola = function () {
      if (!f.contentWindow) return;
      marcosVideo.set(f.contentWindow, bid);
      if (/youtube/.test(f.src)) f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: bid, channel: "widget" }), "*");
      if (/vimeo/.test(f.src)) f.contentWindow.postMessage(JSON.stringify({ method: "addEventListener", value: "timeupdate" }), "*");
    };
    f.addEventListener("load", hola); hola();
  });
  // YouTube a veces no contesta al primer «listening».
  var reintento = setInterval(function () {
    marcosVideo.forEach(function (bid, w) { if (estado[bid] && estado[bid].max < 0) w.postMessage(JSON.stringify({ event: "listening", id: bid, channel: "widget" }), "*"); });
  }, 2000);
  setTimeout(function () { clearInterval(reintento); }, 20000);
})();
