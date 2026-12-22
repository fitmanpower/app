"use server";
// Borra la copia guardada de una landing pública para que el siguiente visitante ya vea los cambios.
import { updateTag } from "next/cache";
import { tagLanding } from "./servidor";

export async function refrescarLanding(slugs: string[]) {
  for (const s of slugs.slice(0, 4)) if (typeof s === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length <= 80) updateTag(tagLanding(s));
}
