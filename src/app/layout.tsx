import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["500", "600", "700", "800"] });

const LOGO_MARCA = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;

export const metadata: Metadata = {
  metadataBase: new URL("https://team.fitmanpower.com"),
  title: "FitManPower",
  description: "FitManPower",
  openGraph: { siteName: "FitManPower", images: [{ url: "/og-fitmanpower-2.png", width: 1200, height: 630 }] },
  // Icono de la pestaña: el mismo logo que sale arriba en los formularios y en el menú.
  icons: { icon: [{ url: LOGO_MARCA, type: "image/webp" }], apple: [{ url: LOGO_MARCA }] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={montserrat.variable}>
      <body>{children}</body>
    </html>
  );
}
