import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["500", "600", "700", "800"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://team.fitmanpower.com"),
  title: "FitManPower",
  description: "FitManPower",
  openGraph: { siteName: "FitManPower", images: [{ url: "/og-fitmanpower.png", width: 1200, height: 630 }] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={montserrat.variable}>
      <body>{children}</body>
    </html>
  );
}
