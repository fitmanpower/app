// Aplica en Supabase las migraciones de supabase/migrations que faltan. Lo lanza GitHub al fusionar en main.
//   node scripts/migrar.mjs --revisar   solo comprueba los nombres (sin clave ni conexión)
//   node scripts/migrar.mjs             aplica las pendientes (necesita SUPABASE_ACCESS_TOKEN y SUPABASE_PROJECT_ID)
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = process.env.MIGRAR_RAIZ ?? join(dirname(fileURLToPath(import.meta.url)), "..");
const carpeta = join(raiz, "supabase/migrations");
const sinFecha = (nombre) => nombre.replace(/^\d{8}_/, "");

function fallar(mensaje) {
  console.log(`::error::${mensaje.replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}`);
  process.exit(1);
}

const nombres = readdirSync(carpeta).filter((f) => f.endsWith(".sql")).map((f) => f.slice(0, -4)).sort();
const anteriores = new Set(
  readFileSync(join(raiz, "supabase/migraciones-anteriores.txt"), "utf8")
    .split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")),
);

// Dos archivos con el mismo nombre y distinta fecha se confundirían en el historial, que a veces no guarda la fecha.
const vistos = new Map();
for (const nombre of nombres) {
  if (!/^\d{8}_[a-z0-9_]+$/.test(nombre)) fallar(`${nombre}.sql: el nombre tiene que ser AAAAMMDD_mkt_algo.sql`);
  const repetido = vistos.get(sinFecha(nombre));
  if (repetido) fallar(`${nombre}.sql se llama igual que ${repetido}.sql. Cámbiale el nombre, no solo la fecha.`);
  vistos.set(sinFecha(nombre), nombre);
}

const candidatas = nombres.filter((n) => !anteriores.has(n));
if (process.argv.includes("--revisar")) {
  console.log(`Nombres correctos. Migraciones que lleva GitHub: ${candidatas.join(", ") || "ninguna"}`);
  process.exit(0);
}

const clave = process.env.SUPABASE_ACCESS_TOKEN;
const proyecto = process.env.SUPABASE_PROJECT_ID;
if (!clave) fallar("Falta el secreto SUPABASE_ACCESS_TOKEN en GitHub. No se ha cambiado nada en la base de datos.");
if (!proyecto) fallar("Falta SUPABASE_PROJECT_ID.");
const url = `${process.env.SUPABASE_API_URL ?? "https://api.supabase.com"}/v1/projects/${proyecto}/database/migrations`;

async function pedir(opciones = {}) {
  const r = await fetch(url, {
    ...opciones,
    headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json", ...opciones.headers },
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`Supabase respondió ${r.status}: ${texto.slice(0, 1500)}`);
  return texto;
}

async function historial() {
  const lista = JSON.parse(await pedir());
  // Sin un historial fiable no se ejecuta nada: esta base de datos ya tiene más de cien migraciones.
  if (!Array.isArray(lista) || !lista.length) throw new Error("El historial de migraciones ha llegado vacío.");
  return new Set(lista.map((m) => sinFecha(m.name ?? "")));
}

let hechas;
try {
  hechas = await historial();
} catch (e) {
  fallar(`No se pudo leer el historial, así que no se ha cambiado nada. ${e.message}`);
}

const pendientes = candidatas.filter((n) => !hechas.has(sinFecha(n)));
console.log(`Historial leído. Pendientes: ${pendientes.join(", ") || "ninguna"}`);

for (const nombre of pendientes) {
  const query = readFileSync(join(carpeta, `${nombre}.sql`), "utf8");
  try {
    // Es la misma llamada que usa el conector de Supabase: ejecuta el SQL y lo apunta en el historial.
    await pedir({ method: "POST", headers: { "Idempotency-Key": nombre }, body: JSON.stringify({ name: nombre, query }) });
  } catch (e) {
    // Si se cortó la conexión puede haberse aplicado igualmente. Nunca se reintenta a ciegas.
    const quedo = await historial().then((h) => h.has(sinFecha(nombre)), () => null);
    if (!quedo) {
      fallar(`${nombre}: ha fallado y no se ha seguido con las demás. ${
        quedo === null ? "No se pudo comprobar si llegó a aplicarse: míralo antes de repetir." : "No consta como aplicada."
      } ${e.message}`);
    }
  }
  console.log(`::notice::Aplicada ${nombre}`);
}
