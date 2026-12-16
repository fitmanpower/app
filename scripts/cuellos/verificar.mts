// Comprueba los números de «Cuellos de botella» con los datos reales del webinar (leídos de la app el 16/12/2026).
// Uso: node --experimental-strip-types --import ./scripts/cuellos/registrar.mjs scripts/cuellos/verificar.mts
// La app aún no tenía impresiones (CPM) ni las agendas de diciembre: aquí se ponen las del diagnóstico del 15/12
// (hoja Registro y Meta) para reproducirlo. En la app, el CPM saldrá solo cuando la sincronización lea las impresiones.
import fs from "node:fs";
import { analizar, impacto, type EdicionCB } from "../../src/marketing/embudos/cuellosBotella";
import { OBJETIVOS_EJEMPLO } from "../../src/marketing/embudos/semillaCuellos";

const eds: EdicionCB[] = JSON.parse(fs.readFileSync(new URL("./ediciones_webinar_2026-12-16.json", import.meta.url), "utf8"));
const reg: Record<string, [number | null, number]> = { "Febrero 2026": [36, 4.96], "Marzo 2026": [33, 5.85], "Abril 2026": [74, 4.71], "Mayo 2026": [89, 5.83], "Junio 2026": [56, 6.09], "Julio 2026": [77, 4.71], "Agosto 2026": [83, 4.32], "Septiembre 2026": [49, 7.90], "Octubre 2026": [71, 5.52], "Noviembre 2026": [44, 5.93], "Diciembre 2026": [null, 6.89] };
for (const e of eds) if (reg[e.nombre]) { if (reg[e.nombre][0] != null) e.valores.agendas = reg[e.nombre][0]; e.valores.cpm = reg[e.nombre][1]; }
const dic = eds.find((e) => e.nombre === "Diciembre 2026")!;
const { pasos } = analizar(dic, eds.filter((e) => e !== dic), { objetivos: OBJETIVOS_EJEMPLO });
const im = impacto(dic, pasos, { ticket: 1500 });

const pct = (f: number) => Math.round((f - 1) * 100);
const factor = (id: string) => pasos.find((r) => r.paso.id === id)!.factor;
const esperado: [string, boolean][] = [
  ["cierre ×1,89", Math.abs(factor("cierre") - 1.89) < 0.01],
  ["CPM +25 %", pct(factor("cpm")) === 25],
  ["optin +22 % (+902 registros)", pct(factor("optin")) === 22 && Math.round(im.porPaso.find((p) => p.paso.id === "optin")!.leads! - im.base.leads!) === 902],
  ["Clase 2→3 +20 %", pct(factor("c2_c3")) === 20],
  ["WhatsApp +14 %", pct(factor("grupo")) === 14],
  ["Clase 1→2 +12 %", pct(factor("c1_c2")) === 12],
  ["Todos juntos: Clase 3 de 92 a ~217", Math.round(im.base.c3!) === 92 && Math.round(im.todos.c3!) === 217],
];
for (const r of pasos) console.log(r.paso.id.padEnd(9), r.color.padEnd(8), "×" + r.factor.toFixed(2));
for (const [t, ok] of esperado) console.log(ok ? "✓" : "✗", t);
if (esperado.some(([, ok]) => !ok)) process.exit(1);
