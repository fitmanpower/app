import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Landings: las imágenes se sirven optimizadas (webp/avif, tamaño justo) desde estos orígenes.
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400,
    remotePatterns: [
      { protocol: "https", hostname: "storage.googleapis.com" },
      { protocol: "https", hostname: "assets.cdn.filesafe.space" },
      { protocol: "https", hostname: "zhbgdyavnmvwxlptvmgv.supabase.co" },
    ],
  },
  async redirects() {
    // Vista previa con el logo antiguo: los enlaces ya compartidos que la piden reciben la nueva.
    return [{ source: "/og-fitmanpower.png", destination: "/og-fitmanpower-2.png", permanent: true }];
  },
  async headers() {
    // El código de las landings lleva la versión en el nombre (lp-1.js): se guarda un año en el navegador.
    return [{ source: "/lp/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/audio/ffmpeg-core.wasm", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] }];
  },
};

export default nextConfig;
