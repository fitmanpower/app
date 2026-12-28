"use server";
// Al guardar o publicar, la página /lm/<slug> se renueva al momento (si no, enseñaría lo anterior a la siguiente visita).
import { updateTag } from "next/cache";
import { tagLM } from "./publico/api";

export async function refrescarLM(slugs: string[]): Promise<void> {
  if (!Array.isArray(slugs)) return;
  for (const s of slugs.slice(0, 2)) if (typeof s === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length <= 40) updateTag(tagLM(s));
}
