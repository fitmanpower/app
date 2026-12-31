// Convierte un audio a nota de voz de WhatsApp (OGG/Opus, mono, 48 kHz, 32 kb/s) dentro del navegador, en segundo plano.
// Lo usa src/comunidades/audio.ts al subir un audio que no viene ya en OGG/Opus. El conversor (ffmpeg) lo copia aquí
// scripts/copiar-ffmpeg.mjs antes de cada build.
importScripts("/audio/ffmpeg-core.js");
self.onmessage = async (ev) => {
  const registro = [];
  try {
    const f = await self.createFFmpegCore({ mainScriptUrlOrBlob: "/audio/ffmpeg-core.js", locateFile: (x) => "/audio/" + x });
    f.setLogger(({ message }) => { registro.push(message); if (registro.length > 30) registro.shift(); });
    f.setProgress(({ progress }) => { if (progress >= 0 && progress <= 1) self.postMessage({ progreso: progress }); });
    f.FS.writeFile("entrada", new Uint8Array(await ev.data.arrayBuffer()));
    const codigo = await f.exec("-i", "entrada", "-vn", "-map_metadata", "-1", "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", "-f", "ogg", "salida.ogg");
    if (codigo !== 0) throw new Error(registro.slice(-3).join(" "));
    const salida = f.FS.readFile("salida.ogg");
    self.postMessage({ salida }, [salida.buffer]);
  } catch (e) {
    self.postMessage({ error: String((e && e.message) || e).slice(0, 300) });
  }
};
