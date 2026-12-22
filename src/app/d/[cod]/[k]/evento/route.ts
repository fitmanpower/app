// Añadir una clase al calendario: en iPhone, iPad y Mac se abre un evento (.ics); en el resto, Google Calendar con todo relleno.
// ?en=google o ?en=ics para forzar uno. La descripción lleva el enlace fijo de la clase, que siempre va al directo bueno.
import { archivoIcs, enlaceGoogle } from "@/lib/eventoCalendario";
import { leerClase } from "@/lib/lanzamientoPublico";

export async function GET(req: Request, { params }: { params: Promise<{ cod: string; k: string }> }) {
  const { cod, k } = await params;
  const c = await leerClase(cod, k);
  if (!c) return new Response("Enlace no encontrado", { status: 404 });
  const enlace = c.enlace ?? "";
  const ev = { uid: c.uid, titulo: c.titulo, desc: [c.desc.trim(), enlace && `Entra a la clase aquí: ${enlace}`].filter(Boolean).join("\n\n"), lugar: enlace, inicio: new Date(c.at), min: c.min };
  const en = new URL(req.url).searchParams.get("en"), ua = req.headers.get("user-agent") ?? "";
  if (en === "ics" || (en !== "google" && /iPhone|iPad|iPod|Macintosh/i.test(ua)))
    return new Response(archivoIcs(ev), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'inline; filename="clase.ics"', "Cache-Control": "no-store" } });
  return new Response(null, { status: 302, headers: { Location: enlaceGoogle(ev), "Cache-Control": "no-store", Vary: "User-Agent" } });
}
