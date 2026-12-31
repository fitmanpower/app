// Envío a grupos sin duplicar: se prueba la lógica real de la función contra un Evolution de mentira que guarda lo que «sale».
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buscarEnviado, buscarPrivado, ErrorEnvio, errorClaro, leerOgg, margen, MAX_INTENTOS, PACIENCIA, procesarFila, tiempoMax,
  type Cambio, type Envio, type Fila, type Medio, type Puerto,
} from "../../supabase/functions/mkt-comunidades/envio.ts";
import { esOggOpus } from "./audio.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Suelto = any;
const T0 = Date.parse("2026-12-31T08:51:00Z"), MIN = 60000, JID = "120363000000000001@g.us";
const VOZ: Medio = { bytes: 5904628, opus: true, segundos: 1439.4 };
const audio: Envio = { tipo: "audio", media_ruta: "e/comunidades/nota.ogg", mime: "audio/ogg" };
const texto: Envio = { tipo: "texto", media_ruta: null, mime: null };
const video: Envio = { tipo: "video", media_ruta: "e/comunidades/v.mp4", mime: "video/mp4" };

type Paso = "ok" | { sale: boolean; error: ErrorEnvio };
/** Un grupo, una fila de cola y un Evolution falso. `pasos` = qué hace cada envío (si sale de verdad y qué nos contesta). */
function escena(v: Envio, pasos: Paso[], o: { texto?: string | null; medio?: Medio; vivo?: boolean } = {}) {
  const m = { ahora: T0, vivo: o.vivo ?? true, buscable: true, enGrupo: [] as Suelto[], pedidos: [] as { ruta: string; cuerpo: Suelto; ms: number }[], avisos: [] as string[], usados: new Set<string>() };
  const fila: Fila & { estado: string; [k: string]: Suelto } = { id: 1, envio_id: "e", jid: JID, texto: o.texto === undefined ? (v.tipo === "texto" ? "Hola a todas" : null) : o.texto, intentos: 0, mid: null,
    comprobar: false, comprobaciones: 0, primer_intento_at: null, fallo_at: null, estado: "pendiente", proximo_at: new Date(T0).toISOString() };
  const medio = o.medio ?? VOZ;
  const sale = (ruta: string, c: Suelto) => {
    const id = `3EB0${m.enGrupo.length}`;
    const message = ruta.includes("sendText") ? { conversation: c.text }
      : ruta.includes("Audio") ? { audioMessage: { ptt: true, seconds: Math.floor(medio.segundos ?? 10), fileLength: { low: c.encoding ? 24517811 : medio.bytes, high: 0, unsigned: true } } }
      : { videoMessage: { caption: c.caption, fileLength: { low: medio.bytes, high: 0 } } };
    m.enGrupo.push({ key: { id, fromMe: true, remoteJid: JID }, message, messageTimestamp: Math.floor(m.ahora / 1000), MessageUpdate: [] });
    return id;
  };
  const p: Puerto = {
    instancia: "inst",
    evo: async (ruta, cuerpo: Suelto, ms) => {
      if (ruta.startsWith("/chat/findMessages")) {
        if (!m.buscable) throw new ErrorEnvio("WhatsApp 502", false);
        const w = cuerpo.where;
        // Como el de verdad: fromMe false no filtra nada, y sin remoteJid devuelve toda la instancia.
        const ajeno = m.vivo ? [{ key: { id: "OTRO", fromMe: false, remoteJid: "34600@s.whatsapp.net" }, message: { conversation: "hola" }, messageTimestamp: Math.floor(m.ahora / 1000) }] : [];
        const rs = (w.key ? m.enGrupo : [...m.enGrupo, ...ajeno]).filter((r) => r.messageTimestamp * 1000 >= Date.parse(w.messageTimestamp.gte));
        return { messages: { total: rs.length, pages: 1, records: rs } };
      }
      m.pedidos.push({ ruta, cuerpo, ms });
      const paso = pasos.shift() ?? "ok";
      if (paso === "ok") return { key: { id: sale(ruta, cuerpo) } };
      if (paso.sale) sale(ruta, cuerpo);
      throw paso.error;
    },
    url: async (r) => "https://almacen/" + r, medio: async () => medio, conectado: async () => true,
    usados: async () => new Set(m.usados), guardar: async (c: Cambio) => { Object.assign(fila, c); },
    avisar: async (t) => { m.avisos.push(t); }, ahora: () => m.ahora,
  };
  /** Lo que hace el cron: tomar la fila cuando le toca y procesarla, hasta que quede cerrada. */
  const cron = async (max = 60) => {
    while (fila.estado === "pendiente" && max-- > 0) {
      m.ahora = Math.max(m.ahora, Date.parse(fila.proximo_at));
      if (!fila.comprobar) fila.intentos++;
      fila.primer_intento_at ??= new Date(m.ahora).toISOString();
      fila.estado = "enviando";
      await procesarFila(p, { ...fila }, v);
    }
    return fila;
  };
  return { m, fila, p, cron, sale };
}
const timeout = (sale: boolean): Paso => ({ sale, error: new ErrorEnvio("WhatsApp no ha contestado en 148 s", errorClaro(null)) });
const http = (status: number, t: string, sale = false): Paso => ({ sale, error: new ErrorEnvio(`WhatsApp ${status}: ${t}`, errorClaro(status, t)) });

test("timeout que en realidad llegó: queda enviado con su id y no se reenvía", async () => {
  const { m, cron } = escena(audio, [timeout(true)]);
  const f = await cron();
  assert.equal(f.estado, "enviado"); assert.equal(f.mid, "wa:3EB00"); assert.equal(f.error, null);
  assert.equal(m.enGrupo.length, 1); assert.equal(m.pedidos.length, 1);
});

test("un texto que llegó aunque WhatsApp lo marque con ERROR: no se reenvía", async () => {
  const { m, cron, p } = escena(texto, [timeout(true)]);
  const evo = p.evo;
  p.evo = async (...a) => { const j = await evo(...a); for (const r of m.enGrupo) r.MessageUpdate = [{ status: "ERROR" }]; return j; };
  const f = await cron();
  assert.equal(f.estado, "enviado"); assert.equal(m.enGrupo.length, 1); assert.equal(m.pedidos.length, 1);
});

test("502 de Caddy con el mensaje ya en el grupo: enviado, sin reenviar", async () => {
  const { m, cron } = escena(texto, [http(502, "Bad Gateway", true)]);
  assert.equal((await cron()).estado, "enviado"); assert.equal(m.enGrupo.length, 1);
});

test("timeout y Evolution lo manda 4 minutos después (lo que pasó el 31-dic): no se duplica", async () => {
  const { m, fila, p, sale } = escena(audio, [timeout(false)]);
  let tarde = false;
  for (let i = 0; i < 40 && fila.estado === "pendiente"; i++) {
    m.ahora = Math.max(m.ahora, Date.parse(fila.proximo_at));
    if (!tarde && m.ahora >= T0 + 4 * MIN) { sale("sendWhatsAppAudio", { encoding: false }); tarde = true; }
    if (!fila.comprobar) fila.intentos++;
    fila.primer_intento_at ??= new Date(m.ahora).toISOString(); fila.estado = "enviando";
    await procesarFila(p, { ...fila }, audio);
  }
  assert.ok(tarde); assert.equal(fila.estado, "enviado"); assert.equal(m.enGrupo.length, 1); assert.equal(m.pedidos.length, 1);
});

test("502 y no llegó: solo se reenvía pasado el margen y con el número funcionando", async () => {
  const { m, cron } = escena(texto, [http(502, "Bad Gateway")]);
  const f = await cron();
  assert.equal(f.estado, "enviado"); assert.equal(f.intentos, 2); assert.equal(m.enGrupo.length, 1);
  assert.ok(m.ahora - T0 >= margen("texto"));
});

test("502 y no se puede consultar Evolution: revisar y aviso, nunca reenvío a ciegas", async () => {
  const s = escena(texto, [http(502, "Bad Gateway")]); s.m.buscable = false;
  const f = await s.cron();
  assert.equal(f.estado, "revisar"); assert.equal(s.m.pedidos.length, 1); assert.equal(s.m.avisos.length, 1);
  assert.ok(s.m.ahora - T0 >= margen("texto") + PACIENCIA);
});

test("no aparece pero el número no da señales de vida (dice «open» con la conexión caída): revisar", async () => {
  const s = escena(audio, [timeout(false)], { vivo: false });
  assert.equal((await s.cron()).estado, "revisar"); assert.equal(s.m.pedidos.length, 1); assert.equal(s.m.avisos.length, 1);
});

test("Connection Closed: error claro, se reintenta con espera y sin comprobar", async () => {
  const { m, cron } = escena(texto, [http(400, "Error: Connection Closed"), http(500, "Connection Closed")]);
  const f = await cron();
  assert.equal(f.estado, "enviado"); assert.equal(f.intentos, 3); assert.equal(m.enGrupo.length, 1);
  assert.equal(m.ahora - T0, 90000); // 30 s + 1 min
});

test("Connection Closed siempre: fallido tras los intentos, con aviso", async () => {
  const { m, cron } = escena(texto, Array.from({ length: 9 }, () => http(400, "Connection Closed")));
  const f = await cron();
  assert.equal(f.estado, "fallido"); assert.equal(m.pedidos.length, MAX_INTENTOS); assert.equal(m.avisos.length, 1);
});

test("nota de voz con texto: si falla el texto no se repite la voz", async () => {
  const { m, cron } = escena(audio, ["ok", http(400, "Connection Closed"), "ok"], { texto: "¿Qué os ha parecido?" });
  const f = await cron();
  assert.equal(f.estado, "enviado"); assert.equal(f.mid, "wa:3EB00"); assert.equal(f.mid_texto, "wa:3EB01");
  assert.deepEqual(m.pedidos.map((x) => x.ruta.split("/")[2]), ["sendWhatsAppAudio", "sendText", "sendText"]);
});

test("nota de voz con texto: timeout en la voz que sí llegó, se manda solo el texto", async () => {
  const { m, cron } = escena(audio, [timeout(true)], { texto: "¿Qué os ha parecido?" });
  assert.equal((await cron()).estado, "enviado"); assert.equal(m.enGrupo.length, 2);
  assert.equal(m.enGrupo.filter((r) => r.message.audioMessage).length, 1);
});

test("audio OGG/Opus: encoding false; uno antiguo sin convertir: lo convierte Evolution", async () => {
  const a = escena(audio, []); await a.cron();
  assert.equal(a.m.pedidos[0].cuerpo.encoding, false);
  const b = escena(audio, [], { medio: { bytes: 48596, opus: false, segundos: null } }); await b.cron();
  assert.equal(b.m.pedidos[0].cuerpo.encoding, true);
});

test("un vídeo grande con timeout que llegó se reconoce por el pie o por el tamaño", async () => {
  const mp4: Medio = { bytes: 48331092, opus: false, segundos: null };
  for (const pie of ["Clase 1", null]) {
    const { m, cron } = escena(video, [timeout(true)], { medio: mp4, texto: pie });
    assert.equal((await cron()).estado, "enviado"); assert.equal(m.enGrupo.length, 1);
  }
});

test("tiempos: texto 60 s; audio y vídeo según tamaño, máximo 5 min", () => {
  assert.equal(tiempoMax("texto", null), MIN);
  assert.ok(tiempoMax("audio", VOZ) > 2 * MIN && tiempoMax("audio", VOZ) < 3 * MIN);
  assert.equal(tiempoMax("video", { bytes: 48e6, opus: false, segundos: null }), 5 * MIN);
  assert.equal(tiempoMax("audio", { ...VOZ, opus: false }), 5 * MIN);
});

test("qué errores son claros", () => {
  for (const [s, t, claro] of [[400, "Bad Request", true], [400, "Error: Connection Closed", true], [500, "Connection Closed", true], [404, "instance does not exist", true],
    [400, "Error: Timed Out", false], [408, "", false], [500, "Internal Server Error", false], [502, "", false], [503, "", false], [504, "", false], [null, "", false]] as [number | null, string, boolean][])
    assert.equal(errorClaro(s, t), claro, `${s} ${t}`);
});

test("buscar: no confunde con otro audio, otro grupo, un mensaje anterior ni uno que ya es de otro envío", () => {
  const r = (x: Suelto = {}) => ({ key: { id: "A", fromMe: true, remoteJid: JID, ...x.key }, message: { audioMessage: { seconds: x.s ?? 1439, fileLength: { low: 24517811, high: 0 } } }, messageTimestamp: (x.at ?? T0) / 1000, MessageUpdate: x.mu ?? [] });
  const b = { jid: JID, parte: "audio" as const, texto: null, medio: VOZ, desde: T0 - 30000, usados: new Set<string>() };
  assert.equal(buscarEnviado([r()], b).r, "si"); // recodificado por Evolution: coincide la duración
  assert.equal(buscarEnviado([r({ s: 60 })], b).r, "no");
  assert.equal(buscarEnviado([r({ key: { remoteJid: "otro@g.us" } })], b).r, "no");
  assert.equal(buscarEnviado([r({ key: { fromMe: false } })], b).r, "no");
  assert.equal(buscarEnviado([r({ at: T0 - 10 * MIN })], b).r, "no");
  assert.equal(buscarEnviado([r()], { ...b, usados: new Set(["A"]) }).r, "no");
  assert.equal(buscarEnviado([r()], { ...b, medio: { ...VOZ, segundos: null } }).r, "dudoso");
  const borrado = r({ key: { deleted: true }, mu: [{ status: "DELETED" }] });
  assert.equal(buscarEnviado([borrado], b).r, "si"); // salió, aunque alguien lo borrase
  assert.equal(buscarEnviado([borrado], { ...b, borrados: false }).r, "no"); // al reintentar a mano, sí se puede reenviar
});

/** OGG mínimo: cabecera Opus y una última página con su posición. */
function ogg(segundos: number, codec = "OpusHead") {
  const ini = new Uint8Array(64); ini.set(new TextEncoder().encode("OggS")); ini.set(new TextEncoder().encode(codec), 28); ini[38] = 0x38; ini[39] = 0x01; // 312
  const fin = new Uint8Array(200); fin.set(new TextEncoder().encode("OggS"), 100); new DataView(fin.buffer).setBigInt64(106, BigInt(segundos * 48000 + 312), true);
  return { ini, fin };
}
test("OGG/Opus: se reconoce por el contenido y se lee la duración", async () => {
  const { ini, fin } = ogg(1439);
  assert.deepEqual(leerOgg(ini, fin), { opus: true, segundos: 1439 });
  assert.equal(leerOgg(ogg(5, "\x01vorbis").ini, fin).opus, false);
  assert.equal(leerOgg(new TextEncoder().encode("ID3 mp3"), fin).opus, false);
  assert.equal(await esOggOpus(new Blob([ini])), true);
  assert.equal(await esOggOpus(new Blob(["RIFF"], { type: "audio/ogg" })), false);
});

test("privado de bienvenida: se reconoce por teléfono o id oculto, y no se confunde con el de otra persona", () => {
  const r = (key: Suelto, t = "¡Hola, Ana! Bienvenida", at = T0) => ({ key: { id: "P", fromMe: true, ...key }, message: { extendedTextMessage: { text: t } }, messageTimestamp: at / 1000 });
  const b = { tel: "34600111222", texto: "¡Hola, Ana! Bienvenida", desde: T0 - 30000 };
  assert.equal(buscarPrivado([r({ remoteJid: "34600111222@s.whatsapp.net" })], b).r, "si");
  assert.equal(buscarPrivado([r({ remoteJid: "999@lid", remoteJidAlt: "34600111222@s.whatsapp.net" })], b).r, "si");
  assert.equal(buscarPrivado([r({ remoteJid: "999@lid" })], { ...b, tel: "lid:999" }).r, "si");
  assert.equal(buscarPrivado([r({ remoteJid: "999@lid" })], b).r, "dudoso");
  assert.equal(buscarPrivado([r({ remoteJid: "34600999999@s.whatsapp.net" })], b).r, "no");
  assert.equal(buscarPrivado([r({ remoteJid: "34600111222@s.whatsapp.net" }, "Otro texto")], b).r, "no");
  assert.equal(buscarPrivado([r({ remoteJid: "34600111222@s.whatsapp.net" }, undefined, T0 - 5 * MIN)], b).r, "no");
});
