// Landings: cada visita a /p/<slug> va a su versión en caché (/p/<slug>/k/<cubo>). El cubo (0-9) se guarda en una
// cookie para que la misma persona vea siempre la misma versión del test A/B. Sin base de datos: no añade espera.
// ?prueba=1 = vista previa del borrador (con sesión del equipo).
import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  const m = req.nextUrl.pathname.match(/^\/p\/([a-z0-9-]{2,80})\/?$/);
  if (!m) return NextResponse.next();
  const slug = m[1];
  if (req.nextUrl.searchParams.get("prueba") === "1") {
    const u = req.nextUrl.clone(); u.pathname = `/p/${slug}/borrador`;
    return NextResponse.rewrite(u);
  }
  const guardado = req.cookies.get("lpc")?.value;
  const cubo = guardado && /^[0-9]$/.test(guardado) ? guardado : String(Math.floor(Math.random() * 10));
  // Sin la consulta (utm, fbclid…): así todas las visitas comparten la misma copia en caché; lp-1.js la lee en el navegador.
  const res = NextResponse.rewrite(new URL(`/p/${slug}/k/${cubo}`, req.url));
  if (cubo !== guardado) res.cookies.set("lpc", cubo, { path: "/p", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: true });
  return res;
}

export const config = { matcher: "/p/:slug" };
