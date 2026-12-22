// Píxel de apertura de un email. Es orientativo: Apple Mail abre todos los emails por su cuenta.
import { esUuid, publico } from "@/emails/publico";

const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));

export async function GET(_: Request, { params }: { params: Promise<{ t: string }> }) {
  const { t } = await params;
  if (esUuid(t)) await publico().rpc("mkt_em_abrir", { t });
  return new Response(GIF, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store" } });
}
