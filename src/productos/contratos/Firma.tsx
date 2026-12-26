"use client";
// Recuadro para firmar con el dedo o el ratón. Devuelve la firma recortada en PNG, o null si está vacío.
import { useEffect, useRef, useState } from "react";

export function Firma({ onCambio, alto = 180 }: { onCambio: (png: string | null) => void; alto?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const trazos = useRef<{ x: number; y: number }[][]>([]);
  const yendo = useRef(false);
  const [vacia, setVacia] = useState(true);

  const pintar = () => {
    const c = ref.current; if (!c) return;
    const k = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
    const x = c.getContext("2d")!; x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); trazar(x, trazos.current);
  };
  useEffect(() => { const o = new ResizeObserver(pintar); if (ref.current) o.observe(ref.current); return () => o.disconnect(); }, []);

  const punto = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const acabar = () => {
    if (!yendo.current) return;
    yendo.current = false;
    // Un toque suelto no es una firma.
    const ps = trazos.current.flat(), xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    const ok = ps.length > 8 && Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) > 30;
    onCambio(ok ? recortar(trazos.current) : null);
  };
  return (
    <div className="ct-pad" style={{ height: alto }}>
      <canvas ref={ref} aria-label="Recuadro para firmar" onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); yendo.current = true; trazos.current.push([punto(e)]); setVacia(false); pintar(); }}
        onPointerMove={(e) => { if (!yendo.current) return; trazos.current[trazos.current.length - 1].push(punto(e)); pintar(); }} onPointerUp={acabar} onPointerCancel={acabar} />
      {vacia ? <span className="ct-pad-guia">Firma aquí con el dedo o el ratón</span>
        : <button type="button" onClick={() => { trazos.current = []; setVacia(true); pintar(); onCambio(null); }}>Borrar</button>}
    </div>
  );
}
function trazar(x: CanvasRenderingContext2D, ts: { x: number; y: number }[][]) {
  x.lineWidth = 2.4; x.lineCap = "round"; x.lineJoin = "round"; x.strokeStyle = "#111";
  for (const t of ts) {
    x.beginPath(); x.moveTo(t[0].x, t[0].y);
    if (t.length === 1) x.lineTo(t[0].x + 0.1, t[0].y);
    for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i]; x.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2); }
    x.stroke();
  }
}
function recortar(ts: { x: number; y: number }[][]): string {
  const ps = ts.flat(), m = 6, x0 = Math.min(...ps.map((p) => p.x)) - m, y0 = Math.min(...ps.map((p) => p.y)) - m;
  const w = Math.max(40, Math.max(...ps.map((p) => p.x)) + m - x0), h = Math.max(24, Math.max(...ps.map((p) => p.y)) + m - y0), k = Math.min(2, 1200 / w);
  const c = document.createElement("canvas"); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const x = c.getContext("2d")!; x.scale(k, k); x.translate(-x0, -y0); trazar(x, ts);
  return c.toDataURL("image/png");
}
/** Una foto o imagen de la firma, a PNG de como mucho 800 px de ancho. */
export async function imagenAPng(f: File): Promise<string> {
  const i = await createImageBitmap(f).catch(() => null);
  if (!i) throw new Error("No se puede leer esa imagen: prueba con un PNG o JPG.");
  const k = Math.min(1, 800 / i.width, 400 / i.height), c = document.createElement("canvas"); c.width = Math.max(21, Math.round(i.width * k)); c.height = Math.max(11, Math.round(i.height * k));
  c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
