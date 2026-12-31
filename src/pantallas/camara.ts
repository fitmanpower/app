// Mete la cámara (la «bolita») dentro del propio vídeo: cada fotograma grabado = lo que se comparte + el círculo de la cámara encima.
// Así la cara sale siempre, se comparta lo que se comparta (otra pestaña, una ventana o toda la pantalla) y aunque se cambie de programa.
// Lo hace un worker con los fotogramas directos (Chrome y Edge): no se frena cuando la pestaña de la app queda detrás.
import { huecoCamara, type Esquina } from "./bolita";

export type { Esquina };
type Procesador = new (o: { track: MediaStreamTrack; maxBufferSize?: number }) => { readable: ReadableStream };
type Generador = new (o: { kind: "video" }) => MediaStreamTrack & { writable: WritableStream };
const api = () => window as unknown as { MediaStreamTrackProcessor?: Procesador; MediaStreamTrackGenerator?: Generador };
export const puedeComponer = () => typeof window !== "undefined" && !!api().MediaStreamTrackProcessor && !!api().MediaStreamTrackGenerator && typeof OffscreenCanvas !== "undefined";

export type Compositor = {
  /** Pista de vídeo que hay que grabar. */ pista: MediaStreamTrack;
  camara: (t: MediaStreamTrack | null) => void;
  /** Con `ver` en falso no se pinta (se comparte esta misma pestaña y la bolita ya se ve en la página). */ poner: (o: { ver?: boolean; esquina?: Esquina }) => void;
  cerrar: () => void;
};

// Código del worker. Se pinta al ritmo de la cámara (una pantalla quieta no da fotogramas nuevos) o de la pantalla si no hay cámara.
const CODIGO = `
const hueco = __HUECO__;
let lienzo, c, salida, pant = null, cam = null, ver = true, esquina = "abajo-izquierda", ultimo = 0, turno = 0;
function pintar() {
  if (!pant || !salida) return;
  if (salida.desiredSize !== null && salida.desiredSize <= 0) return;
  const W = lienzo.width, H = lienzo.height, w = pant.displayWidth, h = pant.displayHeight;
  const k = Math.min(W / w, H / h), dw = w * k, dh = h * k;
  if (dw < W - 1 || dh < H - 1) { c.fillStyle = "#000"; c.fillRect(0, 0, W, H); }
  c.drawImage(pant, (W - dw) / 2, (H - dh) / 2, dw, dh);
  if (cam && ver) {
    const b = hueco(W, H, esquina), cw = cam.displayWidth, ch = cam.displayHeight, l = Math.min(cw, ch);
    c.save();
    c.beginPath(); c.arc(b.x + b.d / 2, b.y + b.d / 2, b.d / 2, 0, Math.PI * 2); c.clip();
    c.translate(b.x + b.d, b.y); c.scale(-1, 1);
    c.drawImage(cam, (cw - l) / 2, (ch - l) / 2, l, l, 0, 0, b.d, b.d);
    c.restore();
    c.lineWidth = Math.max(2, b.d * 0.02); c.strokeStyle = "#fff";
    c.beginPath(); c.arc(b.x + b.d / 2, b.y + b.d / 2, b.d / 2, 0, Math.PI * 2); c.stroke();
  }
  ultimo = performance.now();
  const f = new VideoFrame(lienzo, { timestamp: Math.round(ultimo * 1000) });
  salida.write(f).catch(() => { f.close(); });
}
async function leerPantalla(r) {
  const l = r.getReader();
  for (;;) {
    const { value, done } = await l.read();
    if (done) break;
    if (!lienzo) { lienzo = new OffscreenCanvas(value.displayWidth & ~1, value.displayHeight & ~1); c = lienzo.getContext("2d", { alpha: false }); }
    if (pant) pant.close();
    pant = value;
    if (!cam || performance.now() - ultimo > 45) pintar();
  }
  if (pant) { pant.close(); pant = null; }
  if (salida) salida.close().catch(() => {});
}
async function leerCamara(r, mio) {
  const l = r.getReader();
  for (;;) {
    const { value, done } = await l.read();
    if (done) break;
    if (mio !== turno) { value.close(); l.cancel().catch(() => {}); return; }
    if (cam) cam.close();
    cam = value;
    if (performance.now() - ultimo > 28) pintar();
  }
  if (mio === turno && cam) { cam.close(); cam = null; pintar(); }
}
onmessage = (e) => {
  const m = e.data;
  if (m.salida) { salida = m.salida.getWriter(); leerPantalla(m.pantalla).catch(() => {}); }
  if (m.camara !== undefined) {
    const mio = ++turno;
    if (m.camara) leerCamara(m.camara, mio).catch(() => {});
    else if (cam) { cam.close(); cam = null; pintar(); }
  }
  if (m.ver !== undefined) { ver = m.ver; pintar(); }
  if (m.esquina) { esquina = m.esquina; pintar(); }
};`;

export function componer(pantalla: MediaStreamTrack): Compositor {
  const { MediaStreamTrackProcessor: P, MediaStreamTrackGenerator: G } = api();
  const url = URL.createObjectURL(new Blob([CODIGO.replace("__HUECO__", () => huecoCamara.toString())], { type: "text/javascript" }));
  const w = new Worker(url);
  URL.revokeObjectURL(url);
  // Copia de la pista: la original se queda para saber cuándo se deja de compartir.
  const copia = pantalla.clone(), pista = new G!({ kind: "video" }), entrada = new P!({ track: copia }).readable;
  let cam: MediaStreamTrack | null = null;
  w.postMessage({ salida: pista.writable, pantalla: entrada }, [pista.writable, entrada] as unknown as Transferable[]);
  return {
    pista,
    camara: (t) => {
      cam?.stop(); cam = t?.clone() ?? null;
      if (!cam) { w.postMessage({ camara: null }); return; }
      const r = new P!({ track: cam }).readable;
      w.postMessage({ camara: r }, [r] as unknown as Transferable[]);
    },
    poner: (o) => w.postMessage(o),
    cerrar: () => { cam?.stop(); copia.stop(); pista.stop(); setTimeout(() => w.terminate(), 500); },
  };
}
