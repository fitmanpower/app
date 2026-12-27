// El logo como foto del grupo: se le quita el fondo si lo trae y se cambian solo los colores que se perderían sobre el color elegido.
// Trabaja con los píxeles RGBA de un canvas, sin tocar el DOM (así se puede probar).
type Rgb = [number, number, number];
export const deHex = (h: string): Rgb => { const x = /^#?([0-9a-f]{6})$/i.exec(h.trim())?.[1] ?? "ffffff"; return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as Rgb; };
const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luz = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
/** Se confunde con el fondo: casi la misma luz y casi el mismo color. */
export function seConfunde(r: number, g: number, b: number, f: Rgb) {
  const a = luz(r, g, b), z = luz(...f);
  return (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05) < 1.9 && Math.hypot(r - f[0], g - f[1], b - f[2]) < 120;
}
const vecinos = (i: number, w: number, h: number) => { const x = i % w, r: number[] = []; if (x) r.push(i - 1); if (x < w - 1) r.push(i + 1); if (i >= w) r.push(i - w); if (i < w * (h - 1)) r.push(i + w); return r; };

/** Si la imagen trae un fondo liso (un JPG, un PNG con recuadro blanco), lo vuelve transparente. Devuelve si lo ha hecho. */
export function quitarFondo(p: Uint8ClampedArray, w: number, h: number): boolean {
  const borde: number[] = []; for (let x = 0; x < w; x++) borde.push(x, (h - 1) * w + x); for (let y = 1; y < h - 1; y++) borde.push(y * w, y * w + w - 1);
  if (borde.filter((i) => p[i * 4 + 3] > 250).length < borde.length * 0.95) return false;
  const med = (c: number) => borde.map((i) => p[i * 4 + c]).sort((a, b) => a - b)[borde.length >> 1], f: Rgb = [med(0), med(1), med(2)];
  const dist = (i: number) => Math.hypot(p[i * 4] - f[0], p[i * 4 + 1] - f[1], p[i * 4 + 2] - f[2]);
  if (borde.filter((i) => dist(i) < 30).length < borde.length * 0.8) return false;
  const N = w * h, fuera = new Uint8Array(N), D = Float32Array.from({ length: N }, (_, i) => dist(i));
  const mancha = (de: number[], visto: Uint8Array) => { const cola = de; for (const i of cola) visto[i] = 1; for (let n = 0; n < cola.length; n++) for (const v of vecinos(cola[n], w, h)) if (!visto[v] && D[v] <= 30) { visto[v] = 1; cola.push(v); } return cola; };
  mancha(borde.filter((i) => D[i] <= 30), fuera);
  // El hueco de una «O» o una «A» también es fondo; una zona grande del mismo color, no.
  const visto = fuera.slice(); for (let i = 0; i < N; i++) if (!visto[i] && D[i] <= 12) { const m = mancha([i], visto); if (m.length < N * 0.01) for (const x of m) fuera[x] = 1; }
  // El borde suavizado es mezcla de fondo y dibujo: se deja medio transparente con el color del dibujo que tiene al lado.
  const antes = p.slice();
  for (let i = 0; i < N; i++) {
    if (fuera[i]) { p[i * 4 + 3] = 0; continue; }
    const x = i % w, y = (i / w) | 0; let cerca = false, m = i;
    for (let b = Math.max(0, y - 2); b <= Math.min(h - 1, y + 2); b++) for (let a = Math.max(0, x - 2); a <= Math.min(w - 1, x + 2); a++) { const v = b * w + a; if (fuera[v]) cerca = true; else if (D[v] > D[m]) m = v; }
    if (cerca && D[i] < D[m] * 0.92) { p[i * 4 + 3] = (D[i] / D[m]) * 255; for (let c = 0; c < 3; c++) p[i * 4 + c] = antes[m * 4 + c]; }
  }
  return true;
}

/** Cambia a blanco o a negro lo que se confunde con «fondo». En un logo de varios colores solo toca el borde de fuera (letras finas y contorno), para no estropear el dibujo; si casi todo se confunde, lo cambia entero. */
export function contrastar(p: Uint8ClampedArray, w: number, h: number, fondo: string): number {
  const f = deHex(fondo), a: Rgb = luz(...f) < 0.4 ? [255, 255, 255] : [17, 17, 17], N = w * h, mal = new Uint8Array(N);
  let hay = 0, malos = 0;
  for (let i = 0; i < N; i++) { const k = i * 4; if (!p[k + 3]) continue; mal[i] = +seConfunde(p[k], p[k + 1], p[k + 2], f); if (p[k + 3] > 128) { hay++; malos += mal[i]; } }
  if (!malos) return 0;
  // Con un contorno que ya se ve, el relleno puede ser del color del fondo: no se toca.
  let orilla = 0, orillaMal = 0; for (let i = 0; i < N; i++) if (p[i * 4 + 3] > 128 && vecinos(i, w, h).some((v) => p[v * 4 + 3] <= 128)) { orilla++; orillaMal += mal[i]; }
  const todo = malos >= hay * 0.7 && orillaMal >= orilla * 0.7, tope = todo ? Infinity : Math.max(2, Math.max(w, h) * 0.022), prof = new Float32Array(N), cola: number[] = [];
  for (let i = 0; i < N; i++) if (todo ? mal[i] : p[i * 4 + 3] < 40) { prof[i] = 1; cola.push(i); }
  if (!todo) for (let n = 0; n < cola.length; n++) { const i = cola[n]; if (prof[i] > tope + 1) continue; for (const v of vecinos(i, w, h)) if (!prof[v] && mal[v]) { prof[v] = prof[i] + 1; cola.push(v); } }
  let n = 0;
  for (const i of cola) { const k = i * 4; if (!mal[i]) continue; n++; const m = todo ? 1 : Math.min(1, Math.max(0, (tope + 2 - prof[i]) / 1.5)); for (let c = 0; c < 3; c++) p[k + c] += (a[c] - p[k + c]) * m; }
  return n;
}
/** Lo que ocupa el dibujo, sin los márgenes transparentes. */
export function recorte(p: Uint8ClampedArray, w: number, h: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) if (p[i * 4 + 3] > 20) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? { x: 0, y: 0, w, h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
