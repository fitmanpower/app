// Envío de un mensaje a un grupo sin duplicarlo nunca (la lógica; sin base de datos ni red propias, para poder probarla entera).
//
// Cada fila de la cola es un destino (envío + grupo). Un intento puede acabar de tres maneras:
//   · WhatsApp devuelve el id        → «enviado».
//   · Error claro (no ha salido)     → se vuelve a intentar con espera (400, «Connection Closed», no se pudo ni empezar…).
//   · No se sabe si salió            → timeout, 5xx o corte de red. La fila queda «por comprobar»: antes de reenviar se busca en
//                                      Evolution si el mensaje ya está en el grupo. Evolution puede seguir trabajando varios
//                                      minutos después de que dejemos de esperar, así que solo se reenvía si pasado un margen
//                                      sigue sin estar Y consta que el número ha seguido conectado. Si no se puede saber: «revisar».
// Pruebas: src/comunidades/envio.test.ts

export const MAX_INTENTOS = 5;
const MIN = 60000;

/** Orden de la cola de una tanda: el primer grupo con todos sus mensajes, luego el segundo… (porMensaje = las filas de cada mensaje, en orden). */
export function grupoAGrupo<T extends { jid: string }>(porMensaje: T[][]): T[] {
  const grupos = new Map<string, T[]>();
  for (const filas of porMensaje) for (const f of filas) grupos.set(f.jid, [...(grupos.get(f.jid) ?? []), f]);
  return [...grupos.values()].flat();
}

// ─────────────────────────────── errores
/** claro = seguro que el mensaje no ha salido. */
export class ErrorEnvio extends Error {
  claro: boolean;
  constructor(mensaje: string, claro: boolean) { super(mensaje); this.claro = claro; }
}
/** ¿Es seguro que el mensaje NO salió? status null = sin respuesta (timeout o corte de red). */
export function errorClaro(status: number | null, texto = ""): boolean {
  if (/connection closed/i.test(texto)) return true;
  if (status === null || status < 400 || status >= 500 || status === 408 || status === 499) return false;
  // Evolution envuelve en un 400 cosas que pasan después de mandar (WhatsApp no confirma, no puede guardar el mensaje…).
  return !/tim(e|ed)[ -]?out|abort|socket hang up|econnreset|prisma/i.test(texto);
}

// ─────────────────────────────── archivos
/** Lo que sabemos de un archivo antes de mandarlo. segundos = solo si es OGG/Opus. */
export type Medio = { bytes: number; opus: boolean; segundos: number | null };

const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
/** Lee el principio y el final de un archivo: si es OGG/Opus y cuánto dura. */
export function leerOgg(inicio: Uint8Array, fin: Uint8Array): { opus: boolean; segundos: number | null } {
  const cab = ascii(inicio, 0, Math.min(inicio.length, 200)).indexOf("OpusHead");
  if (ascii(inicio, 0, 4) !== "OggS" || cab < 0) return { opus: false, segundos: null };
  const presalto = inicio[cab + 10] | (inicio[cab + 11] << 8);
  for (let i = fin.length - 14; i >= 0; i--) {
    if (fin[i] !== 0x4f || ascii(fin, i, 4) !== "OggS") continue;
    const muestras = Number(new DataView(fin.buffer, fin.byteOffset + i + 6, 8).getBigInt64(0, true));
    if (muestras > 0) return { opus: true, segundos: Math.max(0, (muestras - presalto) / 48000) };
  }
  return { opus: true, segundos: null };
}

// ─────────────────────────────── tiempos
export type Parte = "texto" | "imagen" | "video" | "audio";
/** Cuánto se espera la respuesta: 60 s para texto; audio y vídeo, según el tamaño, entre 2 y 5 min. */
export function tiempoMax(parte: Parte, m: Medio | null): number {
  if (parte === "texto") return MIN;
  if (parte === "imagen") return 1.5 * MIN;
  if (parte === "audio" && m && !m.opus) return 5 * MIN; // lo tiene que convertir Evolution
  return Math.min(5 * MIN, 2 * MIN + ((m?.bytes ?? 0) / 1048576) * 5000);
}
/** Cuánto hay que esperar desde el fallo, sin que aparezca, para dar por hecho que ya no va a salir. */
export const margen = (parte: Parte) => (parte === "texto" || parte === "imagen" ? 3 : 10) * MIN;
/** Si pasado el margen no se puede saber, se sigue mirando este rato y después queda en «revisar». */
export const PACIENCIA = 15 * MIN;
const ESPERAS = [15, 45, 60, 120, 180, 240]; // segundos entre comprobaciones
const esperaComprobar = (n: number) => ESPERAS[Math.min(n, ESPERAS.length - 1)] * 1000;

// ─────────────────────────────── ¿está ya en el grupo?
export type Buscado = { jid: string; parte: Parte; texto: string | null; medio: Medio | null; desde: number; usados: Set<string>; borrados?: boolean };
/** si = está; no = no está; dudoso = hay algo del mismo tipo que podría ser, pero no se puede asegurar. */
export type Hallazgo = { r: "si"; id: string; at: number } | { r: "no" | "dudoso" };

const numero = (x: any): number => (x == null ? 0 : typeof x === "object" ? Number(x.low ?? 0) + Number(x.high ?? 0) * 2 ** 32 + (Number(x.low ?? 0) < 0 ? 2 ** 32 : 0) : Number(x) || 0);
export const horaDe = (r: any) => { const t = numero(r?.messageTimestamp); return t > 1e12 ? t : t * 1000; };
const limpio = (t: unknown) => String(t ?? "").replace(/\r\n/g, "\n").trim();

/** Busca entre los mensajes de Evolution el que intentamos mandar. borrados = false: los que se borraron en WhatsApp no valen. */
export function buscarEnviado(registros: any[], b: Buscado): Hallazgo {
  let dudoso = false;
  const orden = [...registros].sort((x, y) => horaDe(x) - horaDe(y));
  for (const r of orden) {
    const k = r?.key ?? {}, m = r?.message ?? {}, id = String(k.id ?? "");
    if (!id || k.fromMe !== true || k.remoteJid !== b.jid || horaDe(r) < b.desde || b.usados.has(id)) continue;
    if (b.borrados === false && (k.deleted || (r.MessageUpdate ?? []).some((u: any) => u?.status === "DELETED"))) continue;
    // La marca ERROR no cuenta: en los grupos WhatsApp también se la pone a mensajes que sí han llegado (comprobado el 31-dic).
    const si: Hallazgo = { r: "si", id, at: horaDe(r) };
    if (b.parte === "texto") {
      if (limpio(m.conversation ?? m.extendedTextMessage?.text) === limpio(b.texto)) return si;
      continue;
    }
    const x = b.parte === "audio" ? m.audioMessage : b.parte === "imagen" ? m.imageMessage : m.videoMessage;
    if (!x) continue;
    const pesa = numero(x.fileLength), dura = numero(x.seconds);
    if (b.medio && pesa && pesa === b.medio.bytes) return si; // el mismo archivo, sin recodificar
    if (b.parte === "audio") {
      if (b.medio?.segundos != null && dura) { if (Math.abs(dura - b.medio.segundos) <= 2) return si; continue; }
    } else if (limpio(b.texto)) { if (limpio(x.caption) === limpio(b.texto)) return si; continue; }
    dudoso = true;
  }
  return { r: dudoso ? "dudoso" : "no" };
}

/** Lo mismo para un privado: el chat puede estar guardado con el teléfono o con el id oculto (@lid) de la persona. */
export function buscarPrivado(registros: any[], b: { tel: string; texto: string; desde: number }): Hallazgo {
  let dudoso = false;
  for (const r of registros) {
    const k = r?.key ?? {}, id = String(k.id ?? ""), jid = String(k.remoteJid ?? "");
    if (!id || k.fromMe !== true || jid.endsWith("@g.us") || horaDe(r) < b.desde) continue;
    if (limpio(r.message?.conversation ?? r.message?.extendedTextMessage?.text) !== limpio(b.texto)) continue;
    const jids = [jid, k.remoteJidAlt, k.senderPn].map((x) => String(x ?? "").split("@")[0].split(":")[0]);
    if (jids.includes(b.tel.replace(/^lid:/, ""))) return { r: "si", id, at: horaDe(r) };
    if (jid.endsWith("@lid") && !k.remoteJidAlt) dudoso = true; // el mismo texto, a alguien sin teléfono visible
  }
  return { r: dudoso ? "dudoso" : "no" };
}

// ─────────────────────────────── una fila de la cola
export type Fila = {
  id: number; envio_id: string; jid: string; texto: string | null; intentos: number; mid: string | null;
  comprobar: boolean; comprobaciones: number; primer_intento_at: string | null; fallo_at: string | null;
};
export type Envio = { tipo: Parte; media_ruta: string | null; mime: string | null };
export type Cambio = {
  estado?: "pendiente" | "enviado" | "fallido" | "revisar"; mid?: string | null; mid_texto?: string | null; enviado_at?: string | null; error?: string | null;
  proximo_at?: string; comprobar?: boolean; comprobaciones?: number; fallo_at?: string | null; primer_intento_at?: string | null;
};
export type Puerto = {
  instancia: string;                                                 // ya codificada para la dirección
  evo: (ruta: string, cuerpo: unknown, ms: number) => Promise<any>;  // lanza ErrorEnvio
  url: (ruta: string) => Promise<string>;                            // enlace temporal al archivo
  medio: (ruta: string) => Promise<Medio>;
  conectado: () => Promise<boolean>;                                 // Evolution dice que la sesión está abierta
  usados: (jid: string, fila: number) => Promise<Set<string>>;       // ids que ya son de otros envíos a ese grupo
  guardar: (c: Cambio) => Promise<void>;
  avisar: (texto: string) => Promise<void>;                          // alerta en el panel
  ahora: () => number;
};

const iso = (ms: number) => new Date(ms).toISOString();
const sinWa = (mid: string | null) => String(mid ?? "").replace(/^wa:/, "");
const PAGINA = 50;

/** Qué parte toca: una nota de voz con texto son dos mensajes; si la voz ya salió, solo falta el texto. */
export const parteDe = (q: Fila, v: Envio): Parte => (!v.media_ruta || v.tipo === "texto" ? "texto" : v.tipo === "audio" && q.mid && q.texto ? "texto" : v.tipo);

/** Mensajes de Evolution desde una hora; null = no se han podido leer todos. */
export async function mensajes(p: Pick<Puerto, "evo" | "instancia" | "ahora">, where: Record<string, unknown>, desde: number, paginas: number): Promise<any[] | null> {
  const out: any[] = [];
  for (let n = 1; n <= paginas; n++) {
    const j = await p.evo(`/chat/findMessages/${p.instancia}`, { where: { ...where, messageTimestamp: { gte: iso(desde), lte: iso(p.ahora() + 10 * MIN) } }, page: n, offset: PAGINA }, 30000);
    const rs = j?.messages?.records;
    if (!Array.isArray(rs)) return null;
    out.push(...rs);
    if (rs.length < PAGINA || n >= Number(j.messages.pages ?? 1)) return out;
  }
  return null;
}

/** Busca el mensaje de esta fila en el grupo. error = no se ha podido consultar. */
export async function localizar(p: Puerto, q: Fila, v: Envio, o: { borrados?: boolean } = {}): Promise<Hallazgo | { r: "error" }> {
  const parte = parteDe(q, v);
  try {
    const desde = Date.parse(q.primer_intento_at ?? "") - 30000; // por si los relojes no van iguales
    if (isNaN(desde)) return { r: "error" };
    const rs = await mensajes(p, { key: { remoteJid: q.jid, fromMe: true } }, desde, 5);
    if (!rs) return { r: "error" };
    const usados = await p.usados(q.jid, q.id);
    if (q.mid) usados.add(sinWa(q.mid));
    return buscarEnviado(rs, { jid: q.jid, parte, texto: q.texto, medio: parte === "texto" ? null : await p.medio(v.media_ruta!), desde, usados, borrados: o.borrados });
  } catch { return { r: "error" }; }
}

/** ¿Ha seguido vivo el número desde el fallo? No basta con que Evolution diga «open» (a veces lo dice con la conexión caída):
 *  tiene que haber recibido algún mensaje de otra persona después. */
async function vivoDesde(p: Puerto, desde: number): Promise<boolean> {
  try {
    if (!(await p.conectado())) return false;
    const j = await p.evo(`/chat/findMessages/${p.instancia}`, { where: { messageTimestamp: { gte: iso(desde), lte: iso(p.ahora() + 10 * MIN) } }, page: 1, offset: 100 }, 30000);
    return (j?.messages?.records ?? []).some((r: any) => r?.key?.fromMe === false && horaDe(r) >= desde);
  } catch { return false; }
}

/** La parte ya está en WhatsApp: se cierra la fila, o se pasa al texto si era la voz de una nota con texto. */
async function dada(p: Puerto, q: Fila, v: Envio, parte: Parte, id: string, at: number): Promise<"enviado" | "sigue"> {
  const limpia = { error: null, comprobar: false, comprobaciones: 0, fallo_at: null };
  if (parte === "audio" && q.texto) { await p.guardar({ ...limpia, mid: `wa:${id}` }); q.mid = `wa:${id}`; q.comprobar = false; return "sigue"; }
  await p.guardar({ ...limpia, estado: "enviado", enviado_at: iso(at), ...(parte === "texto" && v.tipo === "audio" && q.mid ? { mid_texto: `wa:${id}` } : { mid: `wa:${id}` }) });
  return "enviado";
}

async function mandarParte(p: Puerto, q: Fila, v: Envio, parte: Parte, quedan: () => number): Promise<string> {
  let ruta: string, cuerpo: Record<string, unknown>, medio: Medio | null = null;
  try { // aún no se ha pedido nada a WhatsApp: cualquier fallo de aquí es claro
    if (parte === "texto") {
      if (!q.texto) throw new Error("Mensaje vacío");
      ruta = "sendText"; cuerpo = { number: q.jid, text: q.texto, linkPreview: true };
    } else {
      medio = await p.medio(v.media_ruta!);
      const url = await p.url(v.media_ruta!);
      // Un OGG/Opus se manda tal cual. Solo los audios subidos antes de convertirlos nosotros los tiene que convertir Evolution.
      if (parte === "audio") { ruta = "sendWhatsAppAudio"; cuerpo = { number: q.jid, audio: url, encoding: !medio.opus }; }
      else {
        ruta = "sendMedia";
        cuerpo = { number: q.jid, mediatype: parte === "imagen" ? "image" : "video", mimetype: v.mime || undefined, media: url, caption: q.texto || undefined, fileName: v.media_ruta!.split("/").pop() };
      }
    }
  } catch (e) { throw new ErrorEnvio(String((e as Error).message ?? e), true); }
  const j = await p.evo(`/message/${ruta}/${p.instancia}`, cuerpo, Math.max(10000, Math.min(tiempoMax(parte, medio), quedan())));
  if (!j?.key?.id) throw new ErrorEnvio("WhatsApp no ha devuelto el id del mensaje", false);
  return String(j.key.id);
}

export type Fin = "enviado" | "reintentar" | "comprobar" | "revisar" | "fallido";

/** Procesa una fila ya tomada. quedan = milisegundos de vida que le quedan a la función. No lanza por fallos de WhatsApp. */
export async function procesarFila(p: Puerto, q: Fila, v: Envio, quedan: () => number = () => Infinity): Promise<Fin> {
  if (q.comprobar) {
    const r = await comprobar(p, q, v);
    if (r) return r; // sin r: la voz ya estaba y falta el texto, que se manda ahora
  }
  for (;;) {
    const parte = parteDe(q, v);
    try {
      const id = await mandarParte(p, q, v, parte, quedan);
      if (await dada(p, q, v, parte, id, p.ahora()) === "enviado") return "enviado";
      q.primer_intento_at = iso(p.ahora());
      await p.guardar({ primer_intento_at: q.primer_intento_at });
    } catch (e) {
      const error = String((e as Error).message ?? e).slice(0, 300), t = p.ahora();
      if (!(e instanceof ErrorEnvio) || !e.claro) {
        await p.guardar({ estado: "pendiente", comprobar: true, comprobaciones: 0, fallo_at: iso(t), proximo_at: iso(t + esperaComprobar(0)), error: `${error} · comprobando si llegó` });
        return "comprobar";
      }
      if (q.intentos >= MAX_INTENTOS) {
        await p.guardar({ estado: "fallido", error });
        await p.avisar(`no se pudo enviar tras ${q.intentos} intentos: ${error}`);
        return "fallido";
      }
      await p.guardar({ estado: "pendiente", error, proximo_at: iso(t + 30000 * 2 ** (Math.max(1, q.intentos) - 1)) }); // 30 s, 1 min, 2 min, 4 min
      return "reintentar";
    }
  }
}

async function comprobar(p: Puerto, q: Fila, v: Envio): Promise<Fin | null> {
  const parte = parteDe(q, v), h = await localizar(p, q, v);
  if (h.r === "si") return (await dada(p, q, v, parte, h.id, h.at)) === "enviado" ? "enviado" : null;
  const t = p.ahora(), fallo = Date.parse(q.fallo_at ?? "") || t, pasado = t - fallo;
  const aRevisar = async (error: string): Promise<Fin> => {
    await p.guardar({ estado: "revisar", comprobar: false, error });
    await p.avisar(`${error} No se reenvía solo, para no duplicarlo.`);
    return "revisar";
  };
  if (h.r === "dudoso") return aRevisar("Hay un mensaje parecido en el grupo y no se puede asegurar que sea este: míralo en WhatsApp.");
  if (h.r === "no" && pasado >= margen(parte) && await vivoDesde(p, fallo)) {
    // No está, ha pasado tiempo de sobra y el número ha seguido funcionando: no salió.
    if (q.intentos >= MAX_INTENTOS) {
      await p.guardar({ estado: "fallido", comprobar: false, error: `No llegó tras ${q.intentos} intentos (comprobado en WhatsApp).` });
      await p.avisar(`no llegó tras ${q.intentos} intentos (comprobado en WhatsApp).`);
      return "fallido";
    }
    await p.guardar({ estado: "pendiente", comprobar: false, comprobaciones: 0, fallo_at: null, proximo_at: iso(t), error: "Comprobado que no llegó: se vuelve a enviar." });
    return "reintentar";
  }
  if (pasado >= margen(parte) + PACIENCIA) return aRevisar("No se ha podido comprobar en WhatsApp si llegó: míralo en el grupo.");
  await p.guardar({ estado: "pendiente", comprobar: true, comprobaciones: q.comprobaciones + 1, fallo_at: iso(fallo), proximo_at: iso(t + esperaComprobar(q.comprobaciones + 1)) });
  return "comprobar";
}
