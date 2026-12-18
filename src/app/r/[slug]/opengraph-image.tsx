// Vista previa al compartir un enlace de reserva (WhatsApp, Instagram…): logo de la marca + que se vea que es la agenda.
import { ImageResponse } from "next/og";

export const alt = "Reserva tu llamada · FitManPower";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
const AMARILLO = "#f9b900";

export default async function Imagen() {
  // Si el logo no se puede leer, la imagen sale igual sin él.
  // El logo está en WebP y el generador de imágenes no lo pinta: se pasa a PNG con sharp.
  const logo = await fetch(LOGO).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  let src: string | null = null;
  if (logo) {
    try {
      const sharp = (await import("sharp")).default;
      const png = await sharp(Buffer.from(logo)).resize({ width: 720 }).png().toBuffer();
      src = `data:image/png;base64,${png.toString("base64")}`;
    } catch { src = null; }
  }
  const dias = Array.from({ length: 21 }, (_, i) => i);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ width: 18, height: "100%", background: AMARILLO }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 70px" }}>
          {src && <img src={src} alt="" width={360} style={{ objectFit: "contain", marginBottom: 36 }} />}
          <div style={{ display: "flex", alignItems: "center", alignSelf: "flex-start", background: "#fff4cc", color: "#8a6500", borderRadius: 40, padding: "8px 22px", fontSize: 28, fontWeight: 700 }}>Agenda</div>
          <div style={{ fontSize: 74, fontWeight: 800, color: "#111", marginTop: 18, lineHeight: 1.05 }}>Reserva tu llamada</div>
          <div style={{ fontSize: 32, color: "#5b6474", marginTop: 16 }}>Elige día y hora en un minuto</div>
        </div>
        <div style={{ width: 400, display: "flex", alignItems: "center", justifyContent: "center", paddingRight: 60 }}>
          <div style={{ width: 340, display: "flex", flexDirection: "column", borderRadius: 28, overflow: "hidden", boxShadow: "0 18px 50px rgba(16,24,40,.18)", border: "2px solid #eef0f3" }}>
            <div style={{ height: 70, background: AMARILLO, display: "flex", alignItems: "center", justifyContent: "center", color: "#111", fontSize: 30, fontWeight: 800 }}>Elige tu día</div>
            <div style={{ display: "flex", flexWrap: "wrap", padding: 22, gap: 12, background: "#fff" }}>
              {dias.map((i) => (
                <div key={i} style={{ width: 30, height: 30, borderRadius: 15, display: "flex",
                  background: i === 9 ? AMARILLO : [3, 4, 10, 11, 16, 17].includes(i) ? "#fff4cc" : "#f1f2f4" }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
