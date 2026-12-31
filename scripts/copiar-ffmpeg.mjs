// Copia el conversor de audio (ffmpeg para navegador) a public/audio antes de `next dev` y `next build`. No se guarda en el repo: pesa 35 MB.
import { copyFileSync } from "node:fs";
for (const f of ["ffmpeg-core.js", "ffmpeg-core.wasm"]) copyFileSync(new URL(`../node_modules/@ffmpeg/core/dist/umd/${f}`, import.meta.url), new URL(`../public/audio/${f}`, import.meta.url));
