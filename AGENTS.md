<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Publicar cambios de la base de datos

- No apliques migraciones con el conector de Supabase: al fusionar la PR en `main`, GitHub las aplica solo (detalles en README, «Base de datos»).
- El OK de Carlos para publicar es el único filtro. Antes de pedírselo, dile si la migración borra o cambia datos ya guardados, o si toca tablas sin prefijo `mkt_` (son de otra app en uso).
- Vercel publica la web a la vez que se aplica la migración: el código nuevo tiene que aguantar un par de minutos sin ella.
- Después de fusionar, espera a que la marca «Aplicar migraciones» del commit salga en verde antes de desplegar funciones que dependan del cambio y antes de decir que está publicado.
