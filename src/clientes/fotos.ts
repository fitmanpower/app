/* eslint-disable @typescript-eslint/no-explicit-any */
// Fotos de progreso: miniaturas, poses (frente, perfil, espalda) y sets por fecha.

export const POSES: [string, string][] = [["frente", "Frente"], ["perfil", "Perfil"], ["espalda", "Espaldas"]];

/** Cuántas fotos se guardan por clienta (las más antiguas se quitan). */
export const MAX_FOTOS = 90;

export function thumb(file: File, max = 720): Promise<string | null> {
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.width, im.height));
        const cv = document.createElement("canvas");
        cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        cv.getContext("2d")!.drawImage(im, 0, 0, cv.width, cv.height);
        res(cv.toDataURL("image/jpeg", 0.7));
      };
      im.onerror = () => res(null);
      im.src = String(r.result);
    };
    r.onerror = () => res(null);
    r.readAsDataURL(file);
  });
}

/** Fotos elegidas por pose (null = sin foto) → entradas para c.photos. */
export async function fotosNuevas(files: (File | null)[], date: string) {
  const r: { date: string; src: string; pose: string }[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (!f) continue;
    const src = await thumb(f);
    if (src) r.push({ date, src, pose: POSES[i]?.[0] || "frente" });
  }
  return r;
}



export type SetFotos = { date: string; fotos: Record<string, string>; todas: { src: string; pose: string; i: number }[] };

/** Agrupa las fotos por fecha (de la más reciente a la más antigua). Sin pose guardada: por orden frente, perfil, espalda. */
export function setsDe(photos: any[]): SetFotos[] {
  const by = new Map<string, SetFotos>();
  (photos || []).forEach((x: any, i: number) => {
    if (!x?.src) return;
    const s: SetFotos = by.get(x.date) || { date: x.date, fotos: {}, todas: [] };
    const pose: string = x.pose || POSES[s.todas.length]?.[0] || "otra" + s.todas.length;
    s.todas.push({ src: x.src, pose, i });
    if (!s.fotos[pose]) s.fotos[pose] = x.src;
    by.set(x.date, s);
  });
  return [...by.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
}
