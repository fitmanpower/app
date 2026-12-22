"use client";
// Grabador de pantalla (nuestro «Loom»), presente en todas las pantallas: pestaña «⏺ Grabar» a la derecha, debajo de la de IA.
// Graba la pantalla, una ventana o una pestaña, con el micrófono, el sonido de lo que se comparte y la cámara en una burbuja.
// El vídeo y el audio se suben por trozos mientras se graba (si se cierra la pestaña no se pierde lo grabado).
// Al terminar, la función mkt-pantallas transcribe, resume y saca capítulos; la grabación se abre en otra pestaña (no se pierde la página en la que estabas).
// Otras pantallas lo abren con opciones: useGrabador().abrir({ tipo: "feedback", grabacionId, para… }) o { tipo: "sop", carpetaId }.
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { BUCKET, borrarPantalla, crearPantalla, fnPan, guardarPantalla, mmss, rutaParte, TIPOS_PANTALLA, yo, type Pantalla, type TipoPantalla } from "./datos";
import { activarPrivado, desactivarPrivado } from "./privado";
import "./pantallas.css";

export type OpcionesGrabar = {
  tipo?: TipoPantalla; titulo?: string; carpetaId?: string | null;
  grabacionId?: string | null; paraEquipoId?: string | null; paraEmail?: string | null; paraNombre?: string | null; sobre?: string | null;
};
type Fase = "cerrado" | "opciones" | "cuenta" | "grabando" | "subiendo";
type Ctx = { abrir: (o?: OpcionesGrabar) => void; fase: Fase; puede: boolean };
const C = createContext<Ctx>({ abrir: () => {}, fase: "cerrado", puede: false });
export const useGrabador = () => useContext(C);

// MP4 (H.264) primero: es lo único que se ve en todos lados, iPhone incluido (Safari en iOS no reproduce los webm de Chrome).
const MIME_VIDEO = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,opus", "video/mp4",
  "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const MIME_AUDIO = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
const guardado = (k: string) => { try { return typeof localStorage === "undefined" ? null : localStorage.getItem(k); } catch { return null; } };
const elegir = (l: string[]) => (typeof MediaRecorder === "undefined" ? "" : l.find((m) => MediaRecorder.isTypeSupported(m)) ?? "");
const ahoraMs = () => Date.now();
/** Pestaña nueva para la grabación, abierta en el mismo clic (si se abre después, el navegador la bloquea). */
function abrirPestana(): Window | null {
  const w = window.open("", "_blank");
  if (w) { try { w.document.title = "Guardando el vídeo…"; w.document.body.innerHTML = '<p style="font:16px system-ui,sans-serif;padding:40px;color:#555">Guardando el vídeo…</p>'; } catch { /* otra pestaña */ } }
  return w;
}
const TAM_PARTE = 2 * 1024 * 1024; // el vídeo se sube en trozos de unos 2 MB mientras se graba: al terminar solo falta el último
const SEG_AUDIO = 30;             // el audio, cada 30 s

/** Cola de subida de una pista: junta lo que da el grabador y sube trozos en orden, con reintentos. */
class Cola {
  private buf: Blob[] = []; private tam = 0; private n = 0; private cadena: Promise<void> = Promise.resolve(); fallos = 0; subido = 0; pendiente = 0;
  constructor(private ruta: (n: number) => string, private mime: string, private alSubir: (partes: number) => void) {}
  meter(b: Blob, umbral: number) { if (b.size) { this.buf.push(b); this.tam += b.size; } if (this.tam >= umbral) this.vaciar(); }
  vaciar() {
    if (!this.tam) return this.cadena;
    const blob = new Blob(this.buf, { type: this.mime }), n = this.n++;
    this.buf = []; this.tam = 0; this.pendiente += blob.size;
    this.cadena = this.cadena.then(async () => {
      for (let i = 0; i < 6; i++) {
        const { error } = await supabase().storage.from(BUCKET).upload(this.ruta(n), blob, { contentType: this.mime.split(";")[0], upsert: true });
        if (!error) { this.subido += blob.size; this.pendiente -= blob.size; this.alSubir(n + 1); return; }
        this.fallos++;
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
      throw new Error("No se pudo subir un trozo de la grabación (revisa la conexión)");
    });
    return this.cadena;
  }
  get partes() { return this.n; }
}

export function GrabadorProvider({ children }: { children: React.ReactNode }) {
  const { sesion, aviso } = useMarketing();
  const ruta = usePathname();
  const [fase, setFase] = useState<Fase>("cerrado");
  const [op, setOp] = useState<OpcionesGrabar>({});
  const [tipo, setTipo] = useState<TipoPantalla>("normal");
  const [titulo, setTitulo] = useState("");
  const tipoSel = tipo, tituloSel = titulo, opSel = op;
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [mic, setMic] = useState<string>(() => { try { return localStorage.getItem("fmpPanMic") ?? "def"; } catch { return "def"; } });
  const [cam, setCam] = useState<string>(() => { try { return localStorage.getItem("fmpPanCam") ?? ""; } catch { return ""; } });
  const [privado, setPrivado] = useState<boolean>(() => { try { return localStorage.getItem("fmpPanPrivado") !== "0"; } catch { return true; } });
  const [cuenta, setCuenta] = useState(3);
  const [t, setT] = useState(0);
  const [pausa, setPausa] = useState(false);
  const [mudo, setMudo] = useState(false);
  const [conMic, setConMic] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [camStream, setCamStream] = useState<MediaStream | null>(null);
  // Ventanita flotante con la cámara, encima de todas las ventanas y programas (Chrome/Edge: Document Picture-in-Picture).
  // Así la cara sale en la grabación aunque cambies a otra app: la burbuja de dentro de la página solo se ve con la app delante.
  const [flotante, setFlotante] = useState<Window | null>(null);
  const camFuera = !!flotante;
  const abrirFlotante = useCallback(() => {
    const dpip = (window as unknown as { documentPictureInPicture?: { window: Window | null; requestWindow: (o: { width: number; height: number }) => Promise<Window> } }).documentPictureInPicture;
    if (!dpip || dpip.window) return;
    // Tiene que llamarse justo tras un clic (o justo después de que el navegador acepte lo que se comparte, que cuenta como clic).
    dpip.requestWindow({ width: 220, height: 220 }).then((w) => {
      w.document.body.style.cssText = "margin:0;background:#000;overflow:hidden";
      const v = w.document.createElement("video");
      v.id = "cam"; v.muted = true; v.playsInline = true; v.autoplay = true;
      v.style.cssText = "width:100vw;height:100vh;object-fit:cover;transform:scaleX(-1)";
      w.document.body.appendChild(v);
      w.addEventListener("pagehide", () => setFlotante(null));
      setFlotante(w);
    }, () => {});
  }, []);
  const cerrarFlotante = useCallback(() => {
    (window as unknown as { documentPictureInPicture?: { window: Window | null } }).documentPictureInPicture?.window?.close();
    setFlotante((w) => { w?.close(); return null; });
  }, []);

  const puede = sesion.apartados.includes("pantallas") && typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder !== "undefined";

  // Todo lo de la grabación en marcha (no se pinta).
  const g = useRef<{
    fila: Pantalla; pantalla: MediaStream; micS: MediaStream | null; ctx: AudioContext | null; recV: MediaRecorder; recA: MediaRecorder | null;
    colaV: Cola; colaA: Cola | null; micGain: GainNode | null; inicio: number; acumulado: number; tramo: number; cancelado: boolean; terminando: boolean;
  } | null>(null);

  // Grabación de un feedback desde la página de una llamada grabada (si se abre el grabador ahí sin opciones).
  const llamadaEnRuta = /^\/llamadas\/grabacion\/([0-9a-f-]{36})/.exec(ruta)?.[1] ?? null;

  /** Un clic en ⏺: si ya ha grabado antes, empieza directamente con lo de la última vez (micro, cámara, difuminar, pantalla/ventana/pestaña). */
  const rapido = () => {
    if (g.current) { aviso("Ya estás grabando"); return; }
    const t = guardado("fmpPanTipo");
    void empezar({ tipo: t === "sop" ? "sop" : "normal", titulo: "", op: {} });
  };

  const abrir = useCallback((o: OpcionesGrabar = {}) => {
    if (g.current) { aviso("Ya estás grabando"); return; }
    setOp(o); setTipo(o.tipo ?? "normal"); setTitulo(o.titulo ?? ""); setError(null); setFase("opciones");
  }, [aviso]);

  // Al abrir las opciones: lista de micrófonos y cámaras (con nombre solo si ya dio permiso alguna vez).
  useEffect(() => {
    if (fase !== "opciones") return;
    navigator.mediaDevices.enumerateDevices().then((d) => { setMics(d.filter((x) => x.kind === "audioinput")); setCams(d.filter((x) => x.kind === "videoinput")); }, () => {});
  }, [fase]);

  // Vista previa de la cámara (burbuja) mientras se eligen opciones y mientras se graba.
  const camActiva = !!cam && (fase === "opciones" || fase === "cuenta" || fase === "grabando");
  useEffect(() => {
    if (!camActiva) return;
    let s: MediaStream | null = null, vivo = true;
    navigator.mediaDevices.getUserMedia({ video: { deviceId: cam === "def" ? undefined : { exact: cam }, width: 480, height: 480 } })
      .then((x) => { if (!vivo) { x.getTracks().forEach((k) => k.stop()); return; } s = x; setCamStream(x); }, () => { if (vivo) setError("No se pudo abrir la cámara (¿permiso del navegador?)"); });
    return () => { vivo = false; s?.getTracks().forEach((k) => k.stop()); setCamStream(null); };
  }, [cam, camActiva]);

  // La cámara en la ventanita flotante (llega después de abrirla) y cerrarla al dejar de usar la cámara.
  useEffect(() => {
    if (!flotante) return;
    if (!camStream) return; // se abre con el clic, antes de que llegue la cámara; se cierra al terminar o cancelar
    const v = flotante.document.getElementById("cam") as HTMLVideoElement | null;
    if (v && v.srcObject !== camStream) { v.srcObject = camStream; void v.play().catch(() => {}); }
  }, [flotante, camStream]);

  // Reloj.
  useEffect(() => {
    if (fase !== "grabando" || pausa) return;
    const i = setInterval(() => { const x = g.current; if (x) setT(Math.floor((x.acumulado + (Date.now() - x.tramo)) / 1000)); }, 250);
    return () => clearInterval(i);
  }, [fase, pausa]);

  // Avisar antes de cerrar la pestaña con una grabación en marcha.
  useEffect(() => {
    if (fase !== "grabando" && fase !== "subiendo") return;
    const f = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [fase]);

  const pararTodo = () => {
    desactivarPrivado();
    const x = g.current;
    if (!x) return;
    x.pantalla.getTracks().forEach((k) => k.stop());
    x.micS?.getTracks().forEach((k) => k.stop());
    void x.ctx?.close().catch(() => {});
  };

  /** Empieza a grabar. Con «rapido» usa lo de la última vez sin enseñar las opciones (un clic en ⏺ y elegir en el navegador). */
  const empezar = async (rapido?: { tipo: TipoPantalla; titulo: string; op: OpcionesGrabar }) => {
    const tipo = rapido?.tipo ?? tipoSel, titulo = rapido?.titulo ?? tituloSel, op = rapido?.op ?? opSel;
    // La ventanita flotante con la cámara se abre YA, con el propio clic (Chrome solo deja abrirla justo tras un clic;
    // después de elegir qué compartir ya no lo deja). Queda encima de todas las ventanas: la cara sale aunque cambies de ventana o de app.
    if (cam) abrirFlotante();
    setError(null);
    try { localStorage.setItem("fmpPanMic", mic); localStorage.setItem("fmpPanCam", cam); localStorage.setItem("fmpPanPrivado", privado ? "1" : "0"); } catch { /* sin almacenamiento */ }
    const mimeV = elegir(MIME_VIDEO), mimeA = elegir(MIME_AUDIO);
    // Lo elegido la última vez: «esta» = esta misma pestaña (entonces Chrome solo pregunta «¿Compartir esta pestaña?»: un clic).
    // Desde ⚙ (sin «rapido») se enseña siempre el selector entero para poder cambiarlo.
    const ultima = guardado("fmpPanSuperficie");
    const estaPestana = !!rapido && ultima === "esta";
    const superficie = ultima === "esta" ? "browser" : ultima;
    // Marca de esta pestaña: al terminar de elegir se sabe si se compartió esta misma (Capture Handle de Chrome).
    const marca = crypto.randomUUID();
    try { (navigator.mediaDevices as unknown as { setCaptureHandleConfig?: (c: object) => void }).setCaptureHandleConfig?.({ handle: marca, permittedOrigins: [location.origin] }); } catch { /* otro navegador */ }
    if (!mimeV) { cerrarFlotante(); setError("Este navegador no puede grabar vídeo. Usa Chrome, Edge o Firefox en el ordenador."); return; }
    let pantalla: MediaStream, micS: MediaStream | null = null;
    try {
      pantalla = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 30 }, width: { max: 1920 }, height: { max: 1080 } },
        audio: { echoCancellation: false, noiseSuppression: false } as MediaTrackConstraints,
        // Opciones de Chrome: dejar elegir también esta pestaña y el sonido del sistema, y abrir la ventana del navegador
        // en lo que se eligió la última vez (pantalla entera, ventana o pestaña). Elegir y compartir lo tiene que hacer la persona: el navegador no deja saltarlo.
        selfBrowserSurface: "include", systemAudio: "include", surfaceSwitching: "include", monitorTypeSurfaces: "include",
        ...(superficie ? { video: { frameRate: { ideal: 30, max: 30 }, width: { max: 1920 }, height: { max: 1080 }, displaySurface: superficie } } : {}),
        ...(estaPestana ? { preferCurrentTab: true } : {}),
      } as DisplayMediaStreamOptions);
    } catch { cerrarFlotante(); if (rapido) aviso("No se compartió nada: no se graba"); else setError("No se compartió ninguna pantalla."); return; }

    if (mic !== "no") {
      try { micS = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: mic === "def" ? undefined : { exact: mic }, echoCancellation: true, noiseSuppression: true } }); }
      catch { setError("No se pudo usar el micrófono: se graba sin tu voz."); }
    }
    // Mezcla: tu voz + el sonido de lo que compartes, en una sola pista.
    let ctx: AudioContext | null = null, micGain: GainNode | null = null, audio: MediaStreamTrack | null = null;
    if (micS || pantalla.getAudioTracks().length) {
      ctx = new AudioContext();
      const dest = ctx.createMediaStreamDestination();
      if (micS) { micGain = ctx.createGain(); ctx.createMediaStreamSource(micS).connect(micGain).connect(dest); }
      if (pantalla.getAudioTracks().length) ctx.createMediaStreamSource(new MediaStream(pantalla.getAudioTracks())).connect(dest);
      audio = dest.stream.getAudioTracks()[0];
    }
    const vt = pantalla.getVideoTracks()[0];
    const ajustes = vt.getSettings();
    const elegida = (ajustes as { displaySurface?: string }).displaySurface;
    try {
      const misma = (vt as unknown as { getCaptureHandle?: () => { handle?: string } | null }).getCaptureHandle?.()?.handle === marca;
      if (elegida) localStorage.setItem("fmpPanSuperficie", elegida === "browser" && misma ? "esta" : elegida);
      localStorage.setItem("fmpPanTipo", tipo === "feedback" ? "normal" : tipo);
    } catch { /* sin almacenamiento */ }
    let fila: Pantalla;
    try {
      const y = await yo(sesion.empresaId);
      const fecha = new Date().toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      fila = await crearPantalla({
        empresa_id: sesion.empresaId, autor_nombre: y.nombre, autor_email: y.email, tipo,
        titulo: titulo.trim() || (tipo === "feedback" && op.sobre ? `Feedback: ${op.sobre}` : `Grabación del ${fecha}`),
        compartir: tipo === "feedback" ? "privado" : "empresa", carpeta_id: op.carpetaId ?? null,
        grabacion_id: tipo === "feedback" ? op.grabacionId ?? null : null,
        para_equipo_id: tipo === "feedback" ? op.paraEquipoId ?? null : null, para_email: tipo === "feedback" ? op.paraEmail?.toLowerCase() ?? null : null,
        para_nombre: tipo === "feedback" ? op.paraNombre ?? null : null,
        video: { partes: 0, mime: mimeV, ancho: ajustes.width, alto: ajustes.height }, audio: audio && mimeA ? { partes: 0, mime: mimeA } : {},
      });
    } catch (e) {
      pantalla.getTracks().forEach((k) => k.stop()); micS?.getTracks().forEach((k) => k.stop()); void ctx?.close();
      cerrarFlotante(); setError("No se pudo empezar: " + (e as Error).message); if (rapido) setFase("opciones"); return;
    }

    const stream = new MediaStream([vt, ...(audio ? [audio] : [])]);
    const recV = new MediaRecorder(stream, { mimeType: mimeV, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 96_000 });
    const recA = audio && mimeA ? new MediaRecorder(new MediaStream([audio]), { mimeType: mimeA, audioBitsPerSecond: 48_000 }) : null;
    const guardarPartes = () => {
      const x = g.current;
      if (!x || x.cancelado) return;
      void guardarPantalla(fila.id, { video: { ...fila.video, partes: x.colaV.partes }, ...(x.colaA ? { audio: { ...fila.audio, partes: x.colaA.partes } } : {}) }).catch(() => {});
    };
    const colaV = new Cola((n) => rutaParte(fila, "v", n, mimeV), mimeV, guardarPartes);
    const colaA = recA ? new Cola((n) => rutaParte(fila, "a", n, mimeA), mimeA, guardarPartes) : null;
    recV.ondataavailable = (e) => colaV.meter(e.data, TAM_PARTE);
    if (recA && colaA) recA.ondataavailable = (e) => colaA.meter(e.data, 1);
    g.current = { fila, pantalla, micS, ctx, recV, recA, colaV, colaA, micGain, inicio: 0, acumulado: 0, tramo: 0, cancelado: false, terminando: false };
    vt.addEventListener("ended", () => { void terminar(); }); // «Dejar de compartir» del navegador

    // Lo privado se difumina antes de que empiece a grabar.
    if (privado) activarPrivado();
    // Cuenta atrás y a grabar.
    setFase("cuenta"); setT(0); setPausa(false); setMudo(false); setConMic(!!micGain);
    for (let i = 3; i > 0; i--) { setCuenta(i); await new Promise((r) => setTimeout(r, 800)); if (!g.current || g.current.cancelado) return; }
    const x = g.current;
    x.inicio = x.tramo = ahoraMs();
    recV.start(3000);
    recA?.start(SEG_AUDIO * 1000);
    setFase("grabando");
    void miniatura(fila, vt);
  };

  /** Miniatura: un fotograma del principio. */
  const miniatura = async (fila: Pantalla, vt: MediaStreamTrack) => {
    try {
      await new Promise((r) => setTimeout(r, 1200));
      const v = document.createElement("video");
      v.muted = true; v.srcObject = new MediaStream([vt]);
      await v.play();
      const c = document.createElement("canvas");
      const k = Math.min(1, 640 / (v.videoWidth || 640));
      c.width = Math.round((v.videoWidth || 640) * k); c.height = Math.round((v.videoHeight || 360) * k);
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      v.pause(); v.srcObject = null;
      const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.75));
      if (!b) return;
      const r = `${fila.empresa_id}/${fila.id}/poster.jpg`;
      const { error } = await supabase().storage.from(BUCKET).upload(r, b, { contentType: "image/jpeg", upsert: true });
      if (!error) await guardarPantalla(fila.id, { poster: r });
    } catch { /* sin miniatura */ }
  };

  const alternarPausa = () => {
    const x = g.current;
    if (!x) return;
    if (x.recV.state === "recording") { x.recV.pause(); if (x.recA?.state === "recording") x.recA.pause(); x.acumulado += Date.now() - x.tramo; setPausa(true); }
    else if (x.recV.state === "paused") { x.recV.resume(); if (x.recA?.state === "paused") x.recA.resume(); x.tramo = Date.now(); setPausa(false); }
  };
  const alternarMudo = () => {
    const x = g.current;
    if (!x?.micGain) return;
    const m = !mudo;
    x.micGain.gain.value = m ? 0 : 1;
    setMudo(m);
  };

  const parar = (r: MediaRecorder | null) => new Promise<void>((ok) => {
    if (!r || r.state === "inactive") { ok(); return; }
    r.addEventListener("stop", () => ok(), { once: true });
    r.stop();
  });

  /** Termina y guarda. `pestana`: la pestaña nueva abierta al pulsar «Terminar», donde se abre la grabación (así no se pierde la página en la que estabas). */
  const terminar = async (pestana?: Window | null) => {
    const x = g.current;
    if (!x || x.terminando || x.cancelado) { pestana?.close(); return; }
    x.terminando = true;
    const dur = (x.acumulado + (x.recV.state === "recording" ? Date.now() - x.tramo : 0)) / 1000;
    await Promise.all([parar(x.recV), parar(x.recA)]);
    pararTodo();
    setFase("subiendo"); cerrarFlotante();
    const total = () => x.colaV.subido + x.colaV.pendiente + (x.colaA ? x.colaA.subido + x.colaA.pendiente : 0);
    const marcha = setInterval(() => { const tt = total(); setProgreso(tt ? Math.round(((x.colaV.subido + (x.colaA?.subido ?? 0)) / tt) * 100) : 100); }, 300);
    try {
      await Promise.all([x.colaV.vaciar(), x.colaA?.vaciar()]);
      await guardarPantalla(x.fila.id, {
        video: { ...x.fila.video, partes: x.colaV.partes, tam: x.colaV.subido }, ...(x.colaA ? { audio: { ...x.fila.audio, partes: x.colaA.partes } } : {}),
        duracion_s: Math.round(dur * 10) / 10, estado: "procesando", motivo: "Transcribiendo",
      });
      // La IA trabaja en segundo plano; la página de la grabación se actualiza sola cuando acaba.
      void fnPan("procesar", { empresa: x.fila.empresa_id, id: x.fila.id }).catch(() => { /* lo termina el repaso */ });
      g.current = null;
      setFase("cerrado");
      const url = `/grabaciones-pantalla/${x.fila.id}`;
      if (pestana && !pestana.closed) { pestana.location.href = url; aviso("✓ Vídeo guardado: lo tienes abierto en otra pestaña"); }
      else aviso("✓ Vídeo guardado: lo tienes arriba del todo en Grabaciones de pantalla");
    } catch (e) {
      pestana?.close();
      g.current = null;
      setFase("cerrado");
      aviso((e as Error).message + ". Lo que se subió se puede ver en Grabaciones de pantalla.");
      void guardarPantalla(x.fila.id, { estado: "procesando", duracion_s: Math.round(dur) }).catch(() => {});
    } finally { clearInterval(marcha); }
  };

  const cancelar = async () => {
    const x = g.current;
    if (!x) { setFase("cerrado"); return; }
    if (fase === "grabando" && t > 5 && !window.confirm("¿Borrar esta grabación? No se guardará nada.")) return;
    x.cancelado = true;
    await Promise.all([parar(x.recV), parar(x.recA)]).catch(() => {});
    pararTodo();
    g.current = null;
    setFase("cerrado"); cerrarFlotante();
    await Promise.all([x.colaV.vaciar(), x.colaA?.vaciar()]).catch(() => {});
    await borrarPantalla(x.fila).catch(() => {});
  };

  const valor = useMemo(() => ({ abrir, fase, puede }), [abrir, fase, puede]);
  const enMarcha = fase === "cuenta" || fase === "grabando";

  return (
    <C.Provider value={valor}>
      {children}
      {puede && fase === "cerrado" && (
        <div className="pan-pestanas">
          <button type="button" className="pan-pestana" onClick={(e) => (llamadaEnRuta || e.shiftKey ? abrir(llamadaEnRuta ? { tipo: "feedback", grabacionId: llamadaEnRuta } : {}) : rapido())}
            title={!llamadaEnRuta ? "Grabar ya, como la última vez (⚙ debajo para cambiar qué se graba, micro, cámara…)" : "Grabar la pantalla (vídeo con transcripción y resumen)"} aria-label="Grabar la pantalla">⏺<span>Grabar</span></button>
          {!llamadaEnRuta && <button type="button" className="pan-pestana-opc" onClick={() => abrir({})} title="Opciones: qué grabar (pantalla, ventana o pestaña), micro, cámara, tipo, título…" aria-label="Opciones de grabación">⚙</button>}
        </div>
      )}
      {fase === "opciones" && (
        <Opciones op={op} tipo={tipo} setTipo={setTipo} titulo={titulo} setTitulo={setTitulo} mics={mics} cams={cams} mic={mic} setMic={setMic} cam={cam} setCam={setCam}
          privado={privado} setPrivado={setPrivado} error={error} llamadaEnRuta={llamadaEnRuta} setOp={setOp} onCerrar={() => setFase("cerrado")} onEmpezar={() => void empezar()} />
      )}
      {fase === "cuenta" && <div className="pan-cuenta" aria-live="assertive"><b>{cuenta}</b><button type="button" className="btn" onClick={cancelar}>Cancelar</button></div>}
      {enMarcha && camStream && !camFuera && <Burbuja stream={camStream} />}
      {fase === "grabando" && (
        <div className="pan-barra" role="toolbar" aria-label="Grabación en marcha">
          <span className={"pan-rec" + (pausa ? " pausa" : "")} aria-hidden />
          <b className="pan-t">{mmss(t)}</b>
          <button type="button" className="btn mini primary" onClick={() => void terminar(abrirPestana())} title="Terminar y guardar (se abre en otra pestaña)">✓ Terminar</button>
          <button type="button" className="btn mini" onClick={alternarPausa}>{pausa ? "▶ Seguir" : "⏸ Pausa"}</button>
          {conMic && <button type="button" className="btn mini" onClick={alternarMudo} title={mudo ? "Activar micrófono" : "Silenciar micrófono"}>{mudo ? "🔇" : "🎙️"}</button>}
          {camStream && "documentPictureInPicture" in window && !camFuera && <button type="button" className="btn mini" onClick={abrirFlotante} title="Sacar la cámara encima de todas las ventanas">📌 Cámara</button>}
          <button type="button" className="btn mini ghost" onClick={cancelar} title="Borrar la grabación">🗑</button>
        </div>
      )}
      {fase === "subiendo" && <div className="pan-barra"><span className="pan-cargando" aria-hidden />Guardando la grabación… {progreso}%</div>}
    </C.Provider>
  );
}

/** Opciones antes de grabar: qué tipo de vídeo, título, micrófono y cámara. */
function Opciones(p: {
  op: OpcionesGrabar; tipo: TipoPantalla; setTipo: (t: TipoPantalla) => void; titulo: string; setTitulo: (t: string) => void;
  mics: MediaDeviceInfo[]; cams: MediaDeviceInfo[]; mic: string; setMic: (m: string) => void; cam: string; setCam: (c: string) => void;
  privado: boolean; setPrivado: (b: boolean) => void; error: string | null; llamadaEnRuta: string | null; setOp: (o: OpcionesGrabar) => void; onCerrar: () => void; onEmpezar: () => void;
}) {
  const { op, tipo } = p;
  const [cargando, setCargando] = useState(false);
  // Feedback: de qué llamada y para quién (se lee de la llamada si no viene dado).
  const idLlamada = op.grabacionId ?? p.llamadaEnRuta;
  const { setOp } = p;
  useEffect(() => {
    if (tipo !== "feedback" || !idLlamada || op.paraEmail !== undefined) return;
    let vivo = true;
    (async () => {
      setCargando(true);
      const sb = supabase();
      const { data: gr } = await sb.from("mkt_grabaciones").select("id,titulo,equipo_id,mkt_personas(nombre)").eq("id", idLlamada).maybeSingle();
      const gx = gr as { id: string; titulo: string | null; equipo_id: string | null; mkt_personas?: { nombre: string | null } | null } | null;
      const { data: eq } = gx?.equipo_id ? await sb.from("mkt_equipo").select("id,nombre,email").eq("id", gx.equipo_id).maybeSingle() : { data: null };
      const e = eq as { id: string; nombre: string; email: string | null } | null;
      if (vivo) {
        setOp({ ...op, grabacionId: idLlamada, paraEquipoId: e?.id ?? null, paraEmail: e?.email ?? null, paraNombre: e?.nombre ?? null,
          sobre: gx?.mkt_personas?.nombre ? `llamada con ${gx.mkt_personas.nombre}` : gx?.titulo ?? "llamada" });
        setCargando(false);
      }
    })().catch(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [tipo, idLlamada, op, setOp]);

  const tipos: TipoPantalla[] = idLlamada ? ["feedback", "normal", "sop"] : ["normal", "sop"];
  return (
    <div className="pan-velo" onClick={(e) => { if (e.target === e.currentTarget) p.onCerrar(); }}>
      <div className="pan-opc" role="dialog" aria-label="Grabar la pantalla">
        <div className="pan-opc-top"><b>⏺ Grabar la pantalla</b><span className="sp" /><button type="button" className="btn ghost mini" onClick={p.onCerrar} aria-label="Cerrar">✕</button></div>
        <div className="pan-tipos">
          {tipos.map((k) => (
            <button key={k} type="button" className={"pan-tipo" + (tipo === k ? " on" : "")} onClick={() => p.setTipo(k)}>
              <span aria-hidden>{TIPOS_PANTALLA[k].ico}</span><b>{TIPOS_PANTALLA[k].t}</b><small>{TIPOS_PANTALLA[k].d}</small>
            </button>
          ))}
        </div>
        {tipo === "feedback" && (
          <p className="pan-nota">{cargando ? "Mirando de quién es la llamada…" : op.paraNombre
            ? <>Le llegará a <b>{op.paraNombre}</b>{op.paraEmail ? " (aviso en la app y email)" : " (aviso en la app; no tiene email en el equipo)"}. Solo lo veis vosotros y los administradores.</>
            : "Esta llamada no tiene closer o coach asignado: el feedback quedará en la llamada, sin aviso a nadie."}
            <br /><span className="m">Consejo: comparte <b>esta pestaña</b> y ve poniendo la llamada mientras hablas.</span></p>
        )}
        {tipo === "sop" && <p className="pan-nota">Enseña la tarea de principio a fin y ve diciendo en voz alta cada paso. Al acabar, la IA escribe el SOP con capturas de cada paso y lo deja en Sistemas.</p>}
        <label className="pan-campo">Título <span className="m">(si lo dejas vacío, lo pone la IA)</span>
          <input type="text" value={p.titulo} onChange={(e) => p.setTitulo(e.target.value)} placeholder={tipo === "sop" ? "Cómo dar de alta a una clienta nueva" : "¿De qué va?"} maxLength={140} />
        </label>
        <div className="pan-fila">
          <label className="pan-campo">🎙️ Micrófono
            <select value={p.mic} onChange={(e) => p.setMic(e.target.value)}>
              <option value="def">El de siempre</option>
              {p.mics.filter((m) => m.deviceId && m.deviceId !== "default").map((m, i) => <option key={m.deviceId} value={m.deviceId}>{m.label || `Micrófono ${i + 1}`}</option>)}
              <option value="no">Sin micrófono</option>
            </select>
          </label>
          <label className="pan-campo">📷 Cámara
            <select value={p.cam} onChange={(e) => p.setCam(e.target.value)}>
              <option value="">Sin cámara</option>
              <option value="def">La de siempre</option>
              {p.cams.filter((m) => m.deviceId).map((m, i) => <option key={m.deviceId} value={m.deviceId}>{m.label || `Cámara ${i + 1}`}</option>)}
            </select>
          </label>
        </div>
        <label className="pan-ck pan-priv"><input type="checkbox" checked={p.privado} onChange={(e) => p.setPrivado(e.target.checked)} />
          <span>🙈 <b>Difuminar lo privado</b> de la app mientras grabas: teléfonos, emails, IBAN y DNI se ponen borrosos solos. Con <kbd>Alt</kbd> + clic difuminas cualquier otra cosa (otro Alt + clic lo quita).
          <span className="m"> Funciona en las pantallas de la app; en otros programas o webs no.</span></span></label>
        <p className="m pan-ayuda">Al pulsar, el navegador te deja elegir qué compartir: <b>toda la pantalla del ordenador</b> (cualquier programa), una ventana o una pestaña (marca «Compartir audio» si quieres que se oiga). La burbuja de la cámara sale en lo que grabes.</p>
        {p.error && <p className="pan-error">{p.error}</p>}
        <div className="pan-opc-pie">
          <button type="button" className="btn ghost" onClick={p.onCerrar}>Cancelar</button>
          <button type="button" className="btn primary" onClick={p.onEmpezar} disabled={cargando}>⏺ Empezar a grabar</button>
        </div>
      </div>
    </div>
  );
}

/** Burbuja de la cámara dentro de la app (se puede arrastrar). */
function Burbuja({ stream }: { stream: MediaStream }) {
  const v = useRef<HTMLVideoElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [grande, setGrande] = useState(false);
  useEffect(() => { if (v.current) { v.current.srcObject = stream; void v.current.play().catch(() => {}); } }, [stream]);
  const arrastrar = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement, r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    el.setPointerCapture(e.pointerId);
    const mover = (m: PointerEvent) => setPos({ x: Math.max(0, Math.min(window.innerWidth - r.width, m.clientX - dx)), y: Math.max(0, Math.min(window.innerHeight - r.height, m.clientY - dy)) });
    const soltar = () => { el.removeEventListener("pointermove", mover); el.removeEventListener("pointerup", soltar); };
    el.addEventListener("pointermove", mover); el.addEventListener("pointerup", soltar);
  };
  return (
    <div className={"pan-burbuja" + (grande ? " grande" : "")} style={pos ? { left: pos.x, top: pos.y, bottom: "auto" } : undefined} onPointerDown={arrastrar} onDoubleClick={() => setGrande(!grande)} title="Arrástrala; doble clic para cambiar el tamaño">
      <video ref={v} muted playsInline />
    </div>
  );
}

// Para guardar el tipo en el que se exporta (y no importar el archivo entero).
export type { Pantalla };
