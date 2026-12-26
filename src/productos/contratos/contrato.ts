// Contratos: variables, datos que salen de la venta, estados y emails. Sin dependencias: lo usan el panel, la página de firma y la función
// mkt-contratos (copia: npm run copiar-contratos). Se prueba con node (contrato.test.ts).

// ───── Variables de las plantillas ─────
export type Grupo = "Cliente" | "Programa" | "Pago" | "Fechas" | "Equipo";
export type Variable = { k: string; t: string; g: Grupo; /** Cómo sale en el ejemplo. */ ej: string; /** Lo escribe el cliente al firmar, si no se sabe antes. */ cliente?: true; /** El cliente la puede dejar vacía: en el contrato sale este texto. */ vacia?: string; /** Se pone sola. */ sola?: true; /** Si no se sabe antes, sale de la fecha de la firma. */ firma?: true };
export const VARIABLES: Variable[] = [
  { k: "nombre", t: "Nombre y apellidos", g: "Cliente", ej: "Laura Gómez Pérez", cliente: true },
  { k: "dni", t: "DNI", g: "Cliente", ej: "12345678X", cliente: true },
  { k: "domicilio", t: "Domicilio", g: "Cliente", ej: "Calle Mayor 1, 28013 Madrid", cliente: true },
  { k: "comentarios", t: "Comentarios adicionales", g: "Cliente", ej: "Sin comentarios", cliente: true, vacia: "Sin comentarios" },
  { k: "email", t: "Email", g: "Cliente", ej: "laura@ejemplo.com" },
  { k: "telefono", t: "Teléfono", g: "Cliente", ej: "600 000 000" },
  { k: "programa", t: "Programa", g: "Programa", ej: "Programa de 6 meses" },
  { k: "duracion", t: "Duración", g: "Programa", ej: "6 meses" },
  { k: "semanas", t: "Duración en semanas", g: "Programa", ej: "26 semanas" },
  { k: "precio", t: "Precio total", g: "Pago", ej: "1.200 €" },
  { k: "forma_pago", t: "Forma de pago", g: "Pago", ej: "3 pagos de 400 €" },
  { k: "calendario_pagos", t: "Pagos con sus fechas", g: "Pago", ej: "400 € el 1 de marzo de 2027, 400 € el 1 de abril de 2027 y 400 € el 1 de mayo de 2027" },
  { k: "primer_pago", t: "Primer pago", g: "Pago", ej: "400 €" },
  { k: "fecha", t: "Fecha de la firma", g: "Fechas", ej: "1 de marzo de 2027", sola: true },
  { k: "fecha_inicio", t: "Cuándo empieza", g: "Fechas", ej: "1 de marzo de 2027", firma: true },
  { k: "fecha_fin", t: "Cuándo acaba", g: "Fechas", ej: "1 de septiembre de 2027", firma: true },
  { k: "closer", t: "Closer", g: "Equipo", ej: "Marta" },
  { k: "coach", t: "Coach", g: "Equipo", ej: "Pablo" },
  { k: "puesto", t: "Puesto", g: "Equipo", ej: "Coach" },
  { k: "retribucion", t: "Retribución", g: "Equipo", ej: "1.000 € al mes" },
  { k: "numero", t: "Número de contrato", g: "Equipo", ej: "2027-0001", sola: true },
];
export const nombreVar = (k: string) => VARIABLES.find((v) => v.k === k)?.t ?? k.replace(/_/g, " ");
export type Valores = Record<string, string>;
const VAR = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;

export const usadas = (texto: string): string[] => [...new Set([...texto.matchAll(VAR)].map((m) => m[1].toLowerCase()))];
/** Lo que hay que rellenar antes de enviar: ni lo pone el cliente ni sale solo. */
export const faltan = (texto: string, v: Valores): string[] => usadas(texto).filter((k) => { const d = VARIABLES.find((x) => x.k === k); return !d?.cliente && !d?.sola && !v[k]?.trim() && !(d?.firma && saleAlFirmar(k, v)); });
/** Cuándo empieza, siempre; cuándo acaba, si empieza al firmar y se sabe cuánto dura. */
const saleAlFirmar = (k: string, v: Valores) => k === "fecha_inicio" || (!v.fecha_inicio?.trim() && !!v.plazo);
/** Lo que se le pide al cliente en la página de firma. Nombre y DNI, siempre. */
export const pideCliente = (texto: string): Variable[] => { const u = usadas(texto); return VARIABLES.filter((v) => v.cliente && (v.k === "nombre" || v.k === "dni" || u.includes(v.k))); };

/** ¿Vale lo que ha escrito? Lo opcional, siempre. */
export const vale = (x: Variable, s: string | undefined) => !!x.vacia || limpio(s ?? "").length >= (x.k === "dni" ? 5 : 3);
/** Hasta cuánto puede escribir el cliente en cada dato. */
export const maximo = (k: string) => (k === "comentarios" ? 1000 : k === "domicilio" ? 300 : 160);

const limpio = (s: string) => s.replace(/\s+/g, " ").trim();
/** Cambia las variables del documento ya leído (rico-texto › bloques): lo escrito por el cliente nunca se lee como formato. */
export function rellenar<B>(bloques: B[], v: Valores): B[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- nodos de rico-texto, que aquí no se importa
  type N = any;
  const nodo = (n: N): N[] => {
    if (n.t !== "txt") return [{ ...n, h: n.h.flatMap(nodo) }];
    const out: N[] = []; let i = 0;
    for (const m of (n.v as string).matchAll(VAR)) {
      const k = m[1].toLowerCase(), val = limpio(v[k] ?? "");
      if (m.index > i) out.push({ t: "txt", v: n.v.slice(i, m.index) });
      out.push(val ? { t: "txt", v: val } : { t: "b", h: [{ t: "txt", v: `[${nombreVar(k)}]` }] });
      i = m.index + m[0].length;
    }
    if (i < n.v.length) out.push({ t: "txt", v: n.v.slice(i) });
    return out;
  };
  return (bloques as N[]).map((b) => b.t === "p" ? { ...b, h: b.h.flatMap(nodo) } : b.t === "lista" ? { ...b, items: b.items.map((x: N) => ({ ...x, h: x.h.flatMap(nodo) })) } : b);
}
/** El documento sin formato, línea a línea (de aquí sale la huella de lo firmado). */
export function enTexto(bloques: unknown[]): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- nodos de rico-texto, que aquí no se importa
  type N = any;
  const t = (ns: N[]): string => ns.map((n) => (n.t === "txt" ? n.v : t(n.h))).join("");
  return (bloques as N[]).map((b) => b.t === "p" ? t(b.h) : b.t === "lista" ? b.items.map((x: N) => "- " + t(x.h)).join("\n") : "").join("\n").trim();
}
/** Una plantilla escrita con títulos de Markdown (# y ##) o saltos de página, a las marcas de la app. */
export function importar(texto: string): string {
  return texto.replace(/\r/g, "").replace(/^\[SALTO\]\n?/gim, "").replace(/^#\s+(.+)$/gm, "[centro] **$1**").replace(/^#{2,}\s+(.+)$/gm, "[centro] **$1**").replace(/\n{3,}/g, "\n\n").trim();
}

// ───── Datos de la venta → valores ─────
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** «2027-03-01» → «1 de marzo de 2027». */
export const fechaLarga = (d: string | null | undefined) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d ?? ""); return m ? `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}` : ""; };
export const euros = (n: number) => { const [e, c] = Math.abs(n).toFixed(2).split("."); return `${n < 0 ? "-" : ""}${e.replace(/\B(?=(\d{3})+$)/g, ".")}${c === "00" ? "" : "," + c} €`; };
const plural = (n: number, uno: string, varios: string) => `${String(n).replace(".", ",")} ${n === 1 ? uno : varios}`;
const enLista = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/** Suma meses sin saltar de mes (31 de enero + 1 mes = 28 de febrero) y después días. */
export function sumar(dia: string, meses: number, dias = 0): string {
  const [a, m, d] = dia.split("-").map(Number), ult = new Date(Date.UTC(a, m + meses, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ult) + dias)).toISOString().slice(0, 10);
}
/** «+2 semanas», «+3 meses». Lo escrito de otra forma sale tal cual en la duración y no se suma. */
const extraDe = (s: string | null | undefined) => { const m = /(\d+)\s*(semana|mes|d[ií]a)/i.exec(s ?? ""), n = m ? Number(m[1]) : 0, q = m?.[2].toLowerCase() ?? ""; return { meses: q === "mes" ? n : 0, dias: q === "semana" ? n * 7 : q.startsWith("d") ? n : 0 }; };

export type Pago = { importe: number; fecha: string };
export type Venta = {
  programa: string; meses: number | null; /** En qué se escribe la duración: sin nada, en meses. */ unidad?: string | null; tiempo_extra?: string | null; contratado: number | null; /** Nombre de la forma de pago. */ forma?: string | null;
  inicio?: string | null; pagos: Pago[]; closer?: string | null; coach?: string | null; nombre?: string | null; email?: string | null; telefono?: string | null;
};
/** «3 pagos de 400 €», «un pago de 500 € y 2 pagos de 350 €». */
export function textoPagos(ps: Pago[]): string {
  if (ps.length === 1) return `un solo pago de ${euros(ps[0].importe)}`;
  const g: { n: number; i: number }[] = [];
  for (const p of ps) { const u = g[g.length - 1]; if (u && u.i === p.importe) u.n++; else g.push({ n: 1, i: p.importe }); }
  return enLista(g.map((x) => (x.n === 1 ? `un pago de ${euros(x.i)}` : `${x.n} pagos de ${euros(x.i)}`)));
}
export function valoresDe(d: Venta): Valores {
  const ps = d.pagos.filter((p) => p.importe > 0).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const extra = limpio(d.tiempo_extra ?? "").replace(/^\+\s*/, ""), x = extraDe(extra), m = d.meses;
  const entero = m != null && Number.isInteger(m), enDias = m == null || !(d.unidad === "semanas" || d.unidad === "dias") ? 0 : d.unidad === "semanas" ? Math.round((m * 52) / 12) * 7 : Math.round(m * 30);
  // Lo que dura en meses enteros y días. En semanas o días, todo son días.
  const masMeses = m == null || enDias ? 0 : Math.floor(m), masDias = m == null ? 0 : enDias || (entero ? 0 : Math.round((m % 1) * 30));
  const dura = !m ? "" : !enDias ? plural(m, "mes", "meses") : d.unidad === "semanas" ? plural(enDias / 7, "semana", "semanas") : plural(enDias, "día", "días");
  const forma = limpio((d.forma ?? "").split(" · ")[0]);
  const pago = textoPagos(ps);
  return {
    nombre: limpio(d.nombre ?? ""), email: limpio(d.email ?? ""), telefono: limpio(d.telefono ?? ""), programa: limpio(d.programa),
    duracion: dura && dura + (extra ? ` y ${extra}` : ""),
    semanas: m ? plural(Math.round((m * 52) / 12 + (x.meses * 52) / 12 + x.dias / 7), "semana", "semanas") : "",
    precio: d.contratado != null ? euros(d.contratado) : "",
    forma_pago: !pago ? forma : forma && !/^(a medida|pago único)$/i.test(forma) ? `${pago} (${forma})` : pago,
    calendario_pagos: enLista(ps.map((p) => `${euros(p.importe)} el ${fechaLarga(p.fecha)}`)),
    primer_pago: ps[0] ? euros(ps[0].importe) : "",
    fecha_inicio: fechaLarga(d.inicio), fecha_fin: d.inicio && m ? fechaLarga(sumar(d.inicio, masMeses + x.meses, x.dias + masDias)) : "",
    plazo: m ? `${masMeses + x.meses}+${x.dias + masDias}` : "", // meses+días, para sacar cuándo acaba si empieza al firmar
    closer: limpio(d.closer ?? ""), coach: limpio(d.coach ?? ""),
  };
}
/** Las fechas que dependen de la firma: la de hoy, cuándo empieza (si no se había puesto) y cuándo acaba. */
export function alFirmar(v: Valores, dia: string): Valores {
  const r: Valores = { ...v, fecha: fechaLarga(dia) }, p = /^(\d+)\+(\d+)$/.exec(v.plazo ?? "");
  if (v.fecha_inicio?.trim()) return r;
  r.fecha_inicio = fechaLarga(dia);
  if (!v.fecha_fin?.trim() && p) r.fecha_fin = fechaLarga(sumar(dia, Number(p[1]), Number(p[2])));
  return r;
}
export const EJEMPLO: Valores = Object.fromEntries(VARIABLES.map((v) => [v.k, v.ej]));

// ───── Con quién es ─────
export type Para = "cliente" | "equipo";
export const FIRMANTE: Record<Para, string> = { cliente: "El cliente", equipo: "El colaborador" };

// ───── Estados ─────
export type Estado = "enviado" | "visto" | "firmado" | "caducado" | "anulado";
export const ESTADOS: Record<Estado, { t: string; color: "" | "ambar" | "verde" | "rojo" }> = {
  enviado: { t: "Sin abrir", color: "ambar" }, visto: { t: "Abierto, sin firmar", color: "ambar" }, firmado: { t: "Firmado", color: "verde" },
  caducado: { t: "Caducado", color: "rojo" }, anulado: { t: "Anulado", color: "" },
};
export const pendiente = (e: Estado) => e === "enviado" || e === "visto";

// ───── Ajustes: a quién se avisa, cuándo y con qué texto ─────
export type Momento = "enviado" | "recordatorio" | "firmado" | "caducado";
export type Papel = "cliente" | "closer" | "coach" | "empresa";
export const PAPELES: { k: Papel; t: string }[] = [{ k: "cliente", t: "Cliente" }, { k: "closer", t: "Closer" }, { k: "coach", t: "Coach" }, { k: "empresa", t: "Empresa" }];
export const MOMENTOS: { k: Momento; t: string; d: string }[] = [
  { k: "enviado", t: "Al enviarlo", d: "Al cliente le llega el enlace para firmar" },
  { k: "recordatorio", t: "Recordatorio", d: "Los días que pongas abajo, si aún no ha firmado" },
  { k: "firmado", t: "Al firmarlo", d: "Con el PDF firmado adjunto" },
  { k: "caducado", t: "Si caduca sin firmar", d: "" },
];
/** Estos emails al cliente no se pueden quitar: sin ellos no puede firmar o se queda sin su copia. */
export const FIJO = (m: Momento, p: Papel) => p === "cliente" && (m === "enviado" || m === "firmado");
export type Texto = { asunto: string; texto: string };
export type Ajustes = {
  empresa_email: string; firmante: string; cargo: string; /** Imagen PNG (data:) de la firma de la empresa. */ firma: string;
  caduca_dias: number; /** Días después de enviarlo. */ recordatorios: number[];
  avisos: Record<Momento, Papel[]>; textos: { enviado: Texto; recordatorio: Texto; firmado: Texto };
};
export const AJUSTES: Ajustes = {
  empresa_email: "", firmante: "", cargo: "", firma: "", caduca_dias: 30, recordatorios: [1, 3, 7],
  avisos: { enviado: ["cliente", "closer", "coach", "empresa"], recordatorio: ["cliente", "closer", "coach", "empresa"], firmado: ["cliente", "closer", "coach", "empresa"], caducado: ["closer", "empresa"] },
  textos: {
    enviado: { asunto: "Tu contrato de {{programa}} está listo para firmar", texto: "¡Hola, {{nombre}}!\n\nAquí tienes tu contrato de *{{programa}}*. Léelo con calma y fírmalo desde el móvil o el ordenador: son dos minutos.\n\nSi tienes cualquier duda, responde a este email." },
    recordatorio: { asunto: "Te falta firmar tu contrato de {{programa}}", texto: "¡Hola, {{nombre}}!\n\nTodavía no hemos recibido tu contrato firmado de *{{programa}}*. Puedes firmarlo ahora desde el móvil, son dos minutos. El enlace funciona hasta el {{caduca}}.\n\nSi hay algo que no te cuadra, responde a este email y lo vemos." },
    firmado: { asunto: "Tu contrato firmado de {{programa}}", texto: "¡Hola, {{nombre}}!\n\nYa está firmado tu contrato de *{{programa}}*. Te lo dejamos adjunto en PDF para que lo guardes." },
  },
};
/** Lo guardado encima de lo de partida. Un «avisos» guardado manda aunque esté vacío, salvo lo fijo del cliente. */
export function conAjustes(g: Partial<Ajustes> | null | undefined): Ajustes {
  const a = { ...AJUSTES, ...(g ?? {}) };
  a.textos = { ...AJUSTES.textos, ...(g?.textos ?? {}) };
  a.avisos = Object.fromEntries(MOMENTOS.map(({ k }) => { const xs = g?.avisos?.[k] ?? AJUSTES.avisos[k]; return [k, PAPELES.map((p) => p.k).filter((p) => xs.includes(p) || FIJO(k, p))]; })) as Ajustes["avisos"];
  a.recordatorios = [...new Set((a.recordatorios ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 90))].sort((x, y) => x - y);
  a.caduca_dias = Math.min(365, Math.max(1, Math.round(Number(a.caduca_dias)) || AJUSTES.caduca_dias));
  return a;
}
export const emailValido = (e: string | null | undefined): e is string => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(e ?? "");
export const emailsDe = (s: string) => s.split(/[,;\s]+/).filter(emailValido);

export type DatosEmail = {
  id: string; numero: string; programa: string; cliente_nombre: string; cliente_email: string; closer_nombre: string | null; closer_email: string | null; coach_nombre: string | null; coach_email: string | null;
  /** «26 de enero de 2027». */ caduca: string; enlace: string;
};
export type Email = { papel: Papel; para: string; asunto: string; texto: string; boton: { url: string; t: string }; adjunto: boolean };
/** Los emails que tocan en ese momento. A cada dirección le llega uno solo, y el enlace para firmar solo va al cliente. */
export function emailsMomento(m: Momento, c: DatosEmail, a: Ajustes, panel: string): Email[] {
  const nombre = c.cliente_nombre.trim() || c.cliente_email, v: Valores = { nombre: nombre.split(" ")[0], programa: c.programa, numero: c.numero, caduca: c.caduca, closer: c.closer_nombre ?? "", coach: c.coach_nombre ?? "" };
  const pon = (s: string) => s.replace(VAR, (_, k: string) => v[k.toLowerCase()] ?? "");
  const equipo: Record<Momento, Texto> = {
    enviado: { asunto: `Contrato enviado a ${nombre}`, texto: `Se le ha enviado a *${nombre}* el contrato ${c.numero} de *${c.programa}*. Tiene hasta el ${c.caduca} para firmarlo.` },
    recordatorio: { asunto: `${nombre} todavía no ha firmado su contrato`, texto: `*${nombre}* no ha firmado aún el contrato ${c.numero} de *${c.programa}*. Le acabamos de mandar un recordatorio. El enlace caduca el ${c.caduca}.` },
    firmado: { asunto: `${nombre} ha firmado su contrato`, texto: `*${nombre}* ha firmado el contrato ${c.numero} de *${c.programa}*. Va adjunto en PDF.` },
    caducado: { asunto: `Ha caducado el contrato de ${nombre}`, texto: `El contrato ${c.numero} de *${c.programa}* de *${nombre}* ha caducado sin firmar. Puedes volver a enviárselo desde la app.` },
  };
  const para: Record<Papel, string[]> = { cliente: [c.cliente_email], closer: [c.closer_email ?? ""], coach: [c.coach_email ?? ""], empresa: emailsDe(a.empresa_email) };
  const vistos = new Set<string>(), out: Email[] = [];
  for (const { k: papel } of PAPELES) {
    if (!a.avisos[m].includes(papel) || (papel === "cliente" && m === "caducado")) continue;
    // Si no se le recuerda al cliente, no se le dice al equipo que se le ha recordado.
    if (m === "recordatorio" && (!a.avisos.recordatorio.includes("cliente") || !emailValido(c.cliente_email))) equipo.recordatorio.texto = `*${nombre}* no ha firmado aún el contrato ${c.numero} de *${c.programa}*. El enlace caduca el ${c.caduca}.`;
    for (const e of para[papel]) {
      const clave = e.trim().toLowerCase();
      if (!emailValido(clave) || vistos.has(clave)) continue;
      vistos.add(clave);
      const tx = papel === "cliente" ? a.textos[m as "enviado"] : equipo[m];
      out.push({ papel, para: clave, asunto: papel === "cliente" ? pon(tx.asunto) : tx.asunto, texto: papel === "cliente" ? pon(tx.texto) : tx.texto, adjunto: m === "firmado",
        boton: papel === "cliente" ? { url: c.enlace, t: m === "firmado" ? "Ver mi contrato" : "Leer y firmar" } : { url: `${panel}/productos/contratos/${c.id}`, t: "Ver el contrato" } });
    }
  }
  return out;
}

// ───── Plantilla de partida ─────
export const PLANTILLA_BASE = `[centro] **CONTRATO DE PRESTACIÓN DE SERVICIOS**

**De una parte:** (nombre de la empresa, número de identificación y domicilio)

**Y de otra:** {{nombre}}, con DNI {{dni}} y domicilio en {{domicilio}} (en adelante, «el cliente»).

**1. Servicio.** La empresa presta al cliente el programa **{{programa}}**, con una duración de {{duracion}}, que empieza el {{fecha_inicio}}.

**2. Precio y forma de pago.** El precio total es de {{precio}}, que se paga así: {{forma_pago}}.

**3. Obligaciones del cliente.** (…)

**4. Protección de datos.** (…)

Y en prueba de conformidad, ambas partes firman este contrato el {{fecha}}.`;
