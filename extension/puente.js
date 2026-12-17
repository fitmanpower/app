// FitManPower Grabador · parte de la extensión (mundo aislado): lee tu código, habla con la app y sube los trozos de audio.
// También pinta el aviso «● Grabando» en Meet.
(() => {
  const API = "https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-grabaciones";
  const MARCA = "fmp-grabador";
  const aPagina = (tipo, datos) => window.postMessage({ [MARCA]: true, de: "puente", tipo, ...datos }, location.origin);
  let token = "", auto = true, id = null, cola = Promise.resolve(), errores = 0;

  const llamar = (accion, cuerpo, keepalive) => fetch(`${API}?accion=${accion}`, {
    method: "POST", headers: { "content-type": "application/json" }, keepalive: !!keepalive, body: JSON.stringify({ token, ...cuerpo }),
  }).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || "Error " + r.status); return j; });

  chrome.storage.sync.get({ token: "", auto: true }, (c) => { token = c.token; auto = c.auto; enviarConfig(); });
  chrome.storage.onChanged.addListener((c) => { if (c.token) token = c.token.newValue || ""; if (c.auto) auto = c.auto.newValue !== false; enviarConfig(); });
  function enviarConfig() { aPagina("config", { auto: auto && !!token }); pintar(); }

  window.addEventListener("message", async (e) => {
    const d = e.data;
    if (e.source !== window || !d || !d[MARCA] || d.de !== "pagina") return;
    if (d.tipo === "inicio") {
      if (!token) { aPagina("no_grabar", { motivo: "Falta tu código" }); return pintar("sin_codigo"); }
      try {
        const r = await llamar("ext_inicio", { codigo: d.codigo, inicio: d.inicio, mime: d.mime, titulo: document.title.replace(/^Meet\s*[-–]\s*/, "") });
        if (!r.grabar) { aPagina("no_grabar", { motivo: r.motivo }); return pintar("meet", r.motivo); }
        id = r.id; errores = 0; aPagina("grabar");
      } catch (x) { aPagina("no_grabar", { motivo: x.message }); pintar("error", x.message); }
    }
    if (d.tipo === "trozo" && id) {
      const gid = id, n = d.n, blob = d.blob;
      cola = cola.then(() => subir(gid, n, blob));
    }
    if (d.tipo === "fin" && id) {
      const gid = id; id = null;
      cola = cola.then(() => llamar("ext_fin", { id: gid, fin: d.fin, partes: d.partes }, true).catch(() => {}));
      pintar("parada");
    }
    if (d.tipo === "estado") pintar(d.estado, d.motivo, d.desde);
  });

  async function subir(gid, n, blob) {
    for (let i = 0; i < 3; i++) {
      try {
        const { url } = await llamar("ext_parte", { id: gid, n });
        const r = await fetch(url, { method: "PUT", headers: { "content-type": "audio/webm", "x-upsert": "true" }, body: blob });
        if (!r.ok) throw new Error("Subida " + r.status);
        return;
      } catch (x) { if (i === 2) { errores++; pintar("error", "No se pudo subir un trozo: " + x.message); } else await new Promise((ok) => setTimeout(ok, 3000 * (i + 1))); }
    }
  }

  // Aviso flotante en Meet.
  let caja = null, reloj = null;
  function pintar(estado, motivo, desde) {
    if (!document.body) return void document.addEventListener("DOMContentLoaded", () => pintar(estado, motivo, desde), { once: true });
    if (!caja) {
      caja = document.createElement("div");
      caja.style.cssText = "position:fixed;left:12px;bottom:84px;z-index:2147483647;background:#202124;color:#fff;font:600 12px/1.2 system-ui,sans-serif;border-radius:999px;padding:6px 12px;display:none;align-items:center;gap:8px;box-shadow:0 2px 8px rgba(0,0,0,.35)";
      document.body.appendChild(caja);
    }
    clearInterval(reloj);
    const boton = (t, tipo) => { const b = document.createElement("button"); b.textContent = t; b.style.cssText = "background:#fff2;color:#fff;border:0;border-radius:999px;padding:3px 8px;font:inherit;cursor:pointer"; b.onclick = () => aPagina(tipo); return b; };
    caja.replaceChildren();
    const txt = document.createElement("span");
    caja.appendChild(txt);
    if (estado === "grabando") {
      const t0 = desde || Date.now();
      const tic = () => { const s = Math.floor((Date.now() - t0) / 1000); txt.textContent = `🔴 Grabando para FitManPower · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
      tic(); reloj = setInterval(tic, 1000);
      caja.appendChild(boton("Parar", "parar"));
    } else if (estado === "meet") { txt.textContent = "✓ Esta llamada ya la graba Meet"; setTimeout(() => (caja.style.display = "none"), 8000); }
    else if (estado === "error") { txt.textContent = "⚠ Grabador: " + (motivo || "error"); }
    else if (estado === "sin_codigo") { txt.textContent = "⚠ Grabador sin configurar: pon tu código (icono de la extensión)"; }
    else if (estado === "no" || (!auto && token && estado === "parada")) { txt.textContent = "Grabador de FitManPower"; caja.appendChild(boton("● Grabar", "empezar")); }
    else { caja.style.display = "none"; return; }
    caja.style.display = "flex";
  }
})();
