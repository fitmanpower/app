// Llamadas a la función mkt-formularios (pública para quien responde; con sesión para el panel y las pruebas).
import { supabase } from "@/lib/supabase";

export const FN_FORMULARIOS = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-formularios`;
export const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
export const BUCKET = "mkt-formularios";

export class ErrorApi extends Error { constructor(m: string, public status: number, public datos?: Record<string, unknown>) { super(m); } }

/** POST a la función. Con `sesion`, manda el JWT del equipo (vista de prueba y acciones del panel). */
export async function llamar<T = Record<string, unknown>>(accion: string, cuerpo: object, sesion = false): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (sesion) {
    const { data } = await supabase().auth.getSession();
    if (data.session) headers.authorization = `Bearer ${data.session.access_token}`;
  }
  const r = await fetch(`${FN_FORMULARIOS}?accion=${accion}`, { method: "POST", headers, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new ErrorApi(j.error ?? `Error ${r.status}`, r.status, j);
  return j as T;
}

/** Sube un archivo a la URL firmada que da la función, con progreso (0-1). */
export function subirFirmado(ruta: string, token: string, archivo: Blob, mime: string, progreso?: (p: number) => void): Promise<void> {
  return new Promise((ok, mal) => {
    const x = new XMLHttpRequest();
    x.open("PUT", `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/upload/sign/${BUCKET}/${ruta.split("/").map(encodeURIComponent).join("/")}?token=${encodeURIComponent(token)}`);
    x.setRequestHeader("content-type", mime || "application/octet-stream");
    x.setRequestHeader("x-upsert", "false");
    x.upload.onprogress = (e) => { if (e.lengthComputable) progreso?.(e.loaded / e.total); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? ok() : mal(new Error(`La subida falló (${x.status}). Prueba otra vez.`)));
    x.onerror = () => mal(new Error("Se ha cortado la conexión al subir. Prueba otra vez."));
    x.send(archivo);
  });
}
