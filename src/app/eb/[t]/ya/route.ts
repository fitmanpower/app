// Baja con un clic (RFC 8058): Gmail, Yahoo y Outlook mandan aquí un POST cuando alguien pulsa «Cancelar suscripción» en su buzón.
import { esUuid, publico } from "@/emails/publico";

export async function POST(request: Request, { params }: { params: Promise<{ t: string }> }) {
  const { t } = await params, c = new URL(request.url).searchParams.get("c");
  if (!esUuid(t)) return new Response("No válido", { status: 404 });
  const { error } = await publico().rpc("mkt_em_baja", { t, c: esUuid(c) ? c : null });
  return error ? new Response("Inténtalo de nuevo", { status: 500 }) : new Response("Baja hecha", { status: 200 });
}
/** Si alguien abre esta dirección a mano (o la visita un antivirus), se le enseña la página con el botón: visitar no da de baja. */
export async function GET(request: Request, { params }: { params: Promise<{ t: string }> }) {
  const u = new URL(request.url);
  return Response.redirect(new URL(`/eb/${(await params).t}${u.search}`, u.origin), 302);
}
