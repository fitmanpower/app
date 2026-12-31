// Notas de voz: WhatsApp las quiere en OGG/Opus. Si el archivo ya lo es, se sube tal cual; si no, se convierte aquí, una sola vez,
// antes de subirlo (mono, 48 kHz, 32 kb/s). Se hace en el navegador porque las funciones de Supabase solo tienen 2 s de procesador.

/** ¿Es ya OGG/Opus? Se mira el contenido, no la extensión. */
export async function esOggOpus(b: Blob): Promise<boolean> {
  const t = String.fromCharCode(...new Uint8Array(await b.slice(0, 200).arrayBuffer()));
  return t.startsWith("OggS") && t.includes("OpusHead");
}

/** Devuelve el audio listo para WhatsApp. progreso: de 0 a 1 mientras se convierte. */
export async function aNotaDeVoz(b: Blob, progreso?: (p: number) => void): Promise<Blob> {
  if (await esOggOpus(b)) return new Blob([b], { type: "audio/ogg" });
  progreso?.(0);
  const w = new Worker("/audio/convertir.js");
  try {
    const salida = await new Promise<Uint8Array<ArrayBuffer>>((ok, mal) => {
      w.onerror = () => mal(new Error("No se ha podido cargar el conversor de audio. Recarga la página y prueba otra vez."));
      w.onmessage = (e: MessageEvent<{ progreso?: number; salida?: Uint8Array<ArrayBuffer>; error?: string }>) => {
        if (e.data.salida) ok(e.data.salida);
        else if (e.data.error) { console.error("convertir audio", e.data.error); mal(new Error("No se ha podido convertir el audio. Prueba con otro archivo.")); }
        else progreso?.(e.data.progreso ?? 0);
      };
      w.postMessage(b);
    });
    const r = new Blob([salida], { type: "audio/ogg" });
    if (!(await esOggOpus(r))) throw new Error("No se ha podido convertir el audio. Prueba con otro archivo.");
    return r;
  } finally { w.terminate(); }
}
