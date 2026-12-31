"use client";
// Números de WhatsApp por la API oficial de Meta en Conversaciones: desde qué número se contesta y las plantillas aprobadas,
// que es lo único que se puede enviar cuando han pasado 24 h desde el último mensaje de la persona. Las reglas las aplica el servidor.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { leerOficiales, leerPlantillas, leerSalida, type NumeroOficial, type PlantillaWa, type SalidaWa, type UsoEnvio } from "../datos";

/** Por qué número saldrá la respuesta a esta persona. Se vuelve a mirar cuando cambia la conversación.
 *  El número de la API va aparte: se propone si la persona escribió ahí lo último y se le puede contestar; si no, el de siempre. Se puede cambiar a mano. */
export function useSalida(empresa: string, persona: string | null, uso: UsoEnvio | undefined, cambio: number) {
  const [salida, setSalida] = useState<SalidaWa | null>(null);
  const [vez, setVez] = useState(0);
  const [elegida, setElegida] = useState<string | null>(null);
  useEffect(() => {
    if (!persona) return;
    let vivo = true;
    leerSalida(empresa, persona, uso).then((s) => vivo && setSalida(s), () => vivo && setSalida(null));
    return () => { vivo = false; };
  }, [empresa, persona, uso, cambio, vez]);
  const opciones = persona && salida ? [salida, ...(salida.oficiales ?? [])] : [];
  const propuesta = opciones.slice(1).find((o) => o.ultimo && (ventanaWa(o).puede || ventanaWa(o).plantilla)) ?? opciones[0] ?? null;
  return { salida: opciones.find((o) => o.numero && o.numero === elegida) ?? propuesta, opciones, elegir: setElegida, repetir: useCallback(() => setVez((n) => n + 1), []) };
}
export function useOficiales(empresa: string): NumeroOficial[] {
  const [l, setL] = useState<NumeroOficial[]>([]);
  useEffect(() => { let vivo = true; leerOficiales(empresa).then((x) => vivo && setL(x), () => {}); return () => { vivo = false; }; }, [empresa]);
  return l;
}
/** Qué se puede enviar ahora: texto libre, solo plantillas o nada (y por qué). */
export function ventanaWa(s: SalidaWa | null): { puede: boolean; plantilla: boolean; txt: string } {
  if (!s) return { puede: true, plantilla: false, txt: "" };
  if (s.error) return { puede: false, plantilla: false, txt: s.error };
  if (s.modo !== "api") return { puede: true, plantilla: false, txt: "" };
  if (!s.con_cuenta) return { puede: false, plantilla: false, txt: "No se puede enviar: a este número le falta el «ID de la cuenta de WhatsApp» que paga los mensajes (Conexiones › WhatsApp)" };
  if (!s.activo) return { puede: false, plantilla: false, txt: "No se puede enviar: este número aún no está activado. Ábrelo en Conexiones › WhatsApp y pulsa Guardar" };
  if (s.prueba && !s.autorizado) return { puede: false, plantilla: false, txt: "El número de la API está en modo prueba: solo puede escribir a los teléfonos autorizados (Conexiones › WhatsApp)" };
  const h = s.ultimo_suyo ? (Date.now() - Date.parse(s.ultimo_suyo)) / 3600e3 : Infinity;
  if (h < 24) return { puede: true, plantilla: false, txt: `Puedes escribirle libremente durante ${h > 23 ? "menos de 1 h" : `${Math.floor(24 - h)} h`} más. Después, solo con una plantilla aprobada` };
  return { puede: false, plantilla: true, txt: s.ultimo_suyo
    ? "Han pasado más de 24 h desde su último mensaje: WhatsApp solo deja enviarle una plantilla aprobada. Cuando conteste, podrás escribirle libremente otras 24 h"
    : "Aún no ha escrito a este número: WhatsApp solo deja empezar con una plantilla aprobada. Cuando conteste, podrás escribirle libremente durante 24 h" };
}
/** «Se envía desde …», encima de la caja de escribir. Si también se ha hablado por la API oficial, se elige entre ese número y el de siempre. */
export function EnviaDesde({ s, opciones, elegir }: { s: SalidaWa | null; opciones: SalidaWa[]; elegir: (numero: string) => void }) {
  const varias = opciones.filter((o) => o.numero);
  if (varias.length > 1 || (varias.length && s?.error && !s.numero)) return (
    <div className="wa-desde" role="radiogroup" aria-label="Se envía desde">Se envía desde {varias.map((o) => (
      <button key={o.numero} type="button" role="radio" aria-checked={o.numero === s?.numero} className={"crm-bd-chip" + (o.numero === s?.numero ? " on" : "")} title={o.telefono ?? undefined}
        onClick={() => elegir(o.numero!)}>{o.nombre || o.telefono}{o.modo === "api" ? " · API" : ""}{o.prueba ? " (modo prueba)" : ""}</button>))}</div>
  );
  if (!s?.numero || s.error) return null;
  return <div className="wa-desde">Se envía desde <b>{s.nombre}</b>{s.telefono ? ` (${s.telefono})` : ""}{s.modo === "api" ? " · API oficial" : ""}{s.prueba ? <em>modo prueba</em> : null}</div>;
}

/** Elegir una plantilla aprobada, rellenar sus huecos y enviarla. */
export function EnviarPlantilla({ empresa, numero, alEnviar, boton = "Enviar plantilla", disabled }: {
  empresa: string; numero: string; /** No se espera: el mensaje sale por detrás. false = falta algo por rellenar. */ alEnviar: (p: { nombre: string; idioma: string; valores: string[] }, vista: string) => void | false; boton?: string; disabled?: boolean;
}) {
  const [lista, setLista] = useState<PlantillaWa[] | null>(null);
  const [error, setError] = useState("");
  const [sel, setSel] = useState("");
  const [valores, setValores] = useState<string[]>([]);
  useEffect(() => {
    let vivo = true;
    leerPlantillas(empresa, numero).then((l) => vivo && setLista(l), (e) => vivo && setError((e as Error).message));
    return () => { vivo = false; };
  }, [empresa, numero]);
  const clave = (p: PlantillaWa) => `${p.nombre}|${p.idioma}`;
  const p = lista?.find((x) => clave(x) === sel);
  const vista = p ? p.cuerpo.replace(/\{\{\s*(\w+)\s*\}\}/g, (t, k) => valores[p.variables.indexOf(k)]?.trim() || t) : "";
  const listo = !!p && !p.no_vale && p.variables.every((_, i) => valores[i]?.trim());
  const entera = p ? [p.cabecera, vista, p.pie].filter(Boolean).join("\n\n") : "";
  const enviar = () => {
    if (!p || !listo || alEnviar({ nombre: p.nombre, idioma: p.idioma, valores: p.variables.map((_, i) => valores[i].trim()) }, entera) === false) return;
    setSel(""); setValores([]); // así un doble clic no la manda dos veces
  };
  if (error) return <p className="crm-adj-error">No se pudieron leer las plantillas: {error}</p>;
  if (!lista) return <p className="meta">Leyendo las plantillas aprobadas…</p>;
  if (!lista.length) return <p className="meta">No hay ninguna plantilla aprobada. Créala en <Link href="/configuracion/plantillas-whatsapp">Plantillas de WhatsApp</Link>.</p>;
  return (
    <div className="wa-plantilla">
      <label>Plantilla aprobada
        <select value={sel} onChange={(e) => { setSel(e.target.value); setValores([]); }}>
          <option value="">Elige una…</option>
          {lista.map((x) => <option key={clave(x)} value={clave(x)} disabled={!!x.no_vale}>{x.media ? { image: "📷 ", video: "🎥 ", document: "📄 " }[x.media] : ""}{x.nombre} ({x.idioma}){x.no_vale ? `: ${x.no_vale}` : ""}</option>)}
        </select></label>
      {p?.variables.map((v, i) => <label key={v}>Hueco {`{{${v}}}`}<input value={valores[i] ?? ""} onChange={(e) => setValores((x) => p.variables.map((_, j) => (j === i ? e.target.value : x[j] ?? "")))} /></label>)}
      {p && <div className="wa-plantilla-vista">{p.archivo && <b>{{ image: "📷 Foto", video: "🎥 Vídeo", document: "📄 PDF" }[p.media ?? "document"]}: {p.archivo.nombre}{"\n\n"}</b>}{entera}</div>}
      <button type="button" className="btn primary" disabled={!listo || disabled} onClick={enviar}>{boton}</button>
    </div>
  );
}
