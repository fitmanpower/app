// Miniatura de un vídeo de YouTube desde nuestro dominio: el panel de Salas la guarda como imagen de la espera.
// Se guarda una copia porque la dirección de YouTube lleva el id del vídeo, y con él se podría ver la clase antes de hora.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\w-]{11}$/.test(id)) return new Response("No válido", { status: 400 });
  for (const t of ["maxresdefault", "hq720", "mqdefault"]) { // de más a menos calidad, todas en 16:9
    const r = await fetch(`https://i.ytimg.com/vi/${id}/${t}.jpg`, { signal: AbortSignal.timeout(6000) }).catch(() => null);
    if (r?.ok && r.headers.get("content-type")?.startsWith("image/")) {
      return new Response(await r.arrayBuffer(), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=300" } });
    }
  }
  return new Response("Sin miniatura", { status: 404 });
}
