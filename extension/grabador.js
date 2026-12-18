// FitManPower Grabador · parte que vive dentro de la página de Meet (mundo MAIN).
// Engancha las conexiones de la llamada (RTCPeerConnection) para coger el audio de los demás y el de tu micro,
// los mezcla y los graba en trozos de 1 minuto. Los trozos van a puente.js, que los sube a la app.
// Si tienes el micro silenciado en Meet, tu voz no se graba (se usa la misma pista que Meet silencia).
(() => {
  if (window.__fmpGrabador) return;
  window.__fmpGrabador = true;
  const MARCA = "fmp-grabador";
  const enviar = (tipo, datos) => window.postMessage({ [MARCA]: true, de: "pagina", tipo, ...datos }, location.origin);

  const pcs = new Set();
  const pistas = new Map(); // id → MediaStreamTrack de audio
  let ctx = null, destino = null, grabadora = null, estado = "parada", auto = true, n = 0, iniciada = 0;
  const fuentes = new Map(); // id → MediaStreamAudioSourceNode

  function conectar(t) {
    if (!t || t.kind !== "audio" || fuentes.has(t.id) || t.readyState === "ended" || !ctx) return;
    try {
      const s = ctx.createMediaStreamSource(new MediaStream([t]));
      s.connect(destino);
      fuentes.set(t.id, s);
      t.addEventListener("ended", () => { try { s.disconnect(); } catch { /* */ } fuentes.delete(t.id); });
    } catch (e) { console.warn("[FitManPower] pista", e); }
  }
  function apuntar(t) { if (t && t.kind === "audio") { pistas.set(t.id, t); conectar(t); } }

  function enLlamada() { return [...pcs].some((pc) => pc.connectionState === "connected" || pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed"); }
  function codigo() { return (location.pathname.match(/^\/([a-z]{3,4}-[a-z]{4}-[a-z]{3,4})/) || [])[1] || null; }

  function empezar() {
    if (estado !== "parada") return;
    estado = "pidiendo";
    enviar("inicio", { codigo: codigo(), inicio: Date.now(), mime: "audio/webm;codecs=opus" });
  }
  function grabar() {
    if (grabadora) return;
    ctx = ctx || new AudioContext();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    destino = destino || ctx.createMediaStreamDestination();
    for (const t of pistas.values()) conectar(t);
    grabadora = new MediaRecorder(destino.stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 32000 });
    n = 0; iniciada = Date.now();
    grabadora.ondataavailable = (e) => { if (e.data && e.data.size) enviar("trozo", { n: n++, blob: e.data }); };
    grabadora.onstop = () => { enviar("fin", { fin: Date.now(), partes: n }); grabadora = null; estado = enLlamada() ? "no" : "parada"; enviar("estado", { estado }); };
    grabadora.start(60000);
    estado = "grabando";
    enviar("estado", { estado, desde: iniciada });
  }
  function parar() {
    if (grabadora && grabadora.state !== "inactive") { estado = "parando"; grabadora.stop(); }
    else if (estado === "pidiendo") estado = "parada";
  }
  function revisar() {
    const dentro = enLlamada();
    if (dentro && estado === "parada" && auto) empezar();
    if (!dentro && estado === "grabando") parar();
    if (!dentro && estado === "no") estado = "parada"; // la próxima llamada vuelve a empezar sola
  }

  // Engancha RTCPeerConnection antes de que Meet cree la suya.
  const Orig = window.RTCPeerConnection;
  if (Orig) {
    const Nueva = function (...a) {
      const pc = new Orig(...a);
      pcs.add(pc);
      pc.addEventListener("track", (e) => apuntar(e.track));
      pc.addEventListener("connectionstatechange", () => { if (pc.connectionState === "closed" || pc.connectionState === "failed") pcs.delete(pc); setTimeout(revisar, 500); });
      pc.addEventListener("iceconnectionstatechange", () => setTimeout(revisar, 500));
      const cerrar = pc.close.bind(pc);
      pc.close = () => { pcs.delete(pc); setTimeout(revisar, 500); return cerrar(); };
      const addTrack = pc.addTrack.bind(pc);
      pc.addTrack = (t, ...s) => { apuntar(t); return addTrack(t, ...s); };
      const addTr = pc.addTransceiver.bind(pc);
      pc.addTransceiver = (t, ...r) => { if (t && typeof t === "object") apuntar(t); return addTr(t, ...r); };
      return pc;
    };
    Nueva.prototype = Orig.prototype;
    Object.setPrototypeOf(Nueva, Orig);
    window.RTCPeerConnection = Nueva;
    // Meet cambia la pista del micro al cambiar de dispositivo.
    const rep = RTCRtpSender.prototype.replaceTrack;
    RTCRtpSender.prototype.replaceTrack = function (t) { apuntar(t); return rep.call(this, t); };
  }

  window.addEventListener("message", (e) => {
    const d = e.data;
    if (e.source !== window || !d || !d[MARCA] || d.de !== "puente") return;
    if (d.tipo === "config") { auto = d.auto !== false; enviar("estado", { estado, desde: iniciada }); revisar(); }
    if (d.tipo === "grabar") grabar();
    if (d.tipo === "no_grabar") { estado = "no"; enviar("estado", { estado, motivo: d.motivo }); }
    if (d.tipo === "empezar") { if (estado === "no") estado = "parada"; empezar(); }
    if (d.tipo === "parar") parar();
  });
  window.addEventListener("pagehide", () => parar());
  setInterval(revisar, 5000);
})();
