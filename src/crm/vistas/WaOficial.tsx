"use client";
// Números de WhatsApp por la API oficial de Meta en Conversaciones: desde qué número se contesta y las plantillas aprobadas,
// que es lo único que se puede enviar cuando han pasado 24 h desde el último mensaje de la persona. Las reglas las aplica el servidor.
import { useCallback, useEffect, useState } from "react";
import { leerOficiales, leerPlantillas, leerSalida, type NumeroOficial, type PlantillaWa, type SalidaWa, type Uso } from "../datos";

/** Por qué número saldrá la respuesta a esta persona. Se vuelve a mirar cuando cambia la conversación. */
export function useSalida(empresa: string, persona: string | null, uso: Uso | undefined, cambio: number) {
  const [salida, setSalida] = useState<SalidaWa | null>(null);
  const [vez, setVez] = useState(0);
  useEffect(() => {
    if (!persona) return;
    let vivo = true;
    leerSalida(empresa, persona, uso).then((s) => vivo && setSalida(s), () => vivo && setSalida(null));
    return () => { vivo = false; };
  }, [empresa, persona, uso, cambio, vez]);
  return { salida: persona ? salida : null, repetir: useCallback(() => setVez((n) => n + 1), []) };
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
  if (s.prueba && !s.autorizado) return { puede: false, plantilla: false, txt: "Número en modo prueba: solo puede escribir a los teléfonos autorizados (Conexiones › WhatsApp)" };
  const h = s.ultimo_suyo ? (Date.now() - Date.parse(s.ultimo_suyo)) / 3600e3 : Infinity;
  if (h < 24) return { puede: true, plantilla: false, txt: `Puedes escribirle libremente durante ${h > 23 ? "menos de 1 h" : `${Math.floor(24 - h)} h`} más. Después, solo con una plantilla aprobada` };
  return { puede: false, plantilla: true, txt: s.ultimo_suyo
    ? "Han pasado más de 24 h desde su último mensaje: WhatsApp solo deja enviarle una plantilla aprobada. Cuando conteste, podrás escribirle libremente otras 24 h"
    : "Aún no ha escrito a este número: WhatsApp solo deja empezar con una plantilla aprobada. Cuando conteste, podrás escribirle libremente durante 24 h" };
}
/** «Se envía desde …», encima de la caja de escribir. */
export function EnviaDesde({ s }: { s: SalidaWa | null }) {
  if (!s?.numero || s.error) return null;
  return <div className="wa-desde">Se envía desde <b>{s.nombre}</b>{s.telefono ? ` (${s.telefono})` : ""}{s.modo === "api" ? " · API oficial" : ""}{s.prueba ? <em>modo prueba</em> : null}</div>;
}

/** Elegir una plantilla aprobada, rellenar sus huecos y enviarla. */
export function EnviarPlantilla({ empresa, numero, alEnviar, boton = "Enviar plantilla", disabled }: {
  empresa: string; numero: string; alEnviar: (p: { nombre: string; idioma: string; valores: string[] }) => Promise<void>; boton?: string; disabled?: boolean;
}) {
  const [lista, setLista] = useState<PlantillaWa[] | null>(null);
  const [error, setError] = useState("");
  const [sel, setSel] = useState("");
  const [valores, setValores] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    let vivo = true;
    leerPlantillas(empresa, numero).then((l) => vivo && setLista(l), (e) => vivo && setError((e as Error).message));
    return () => { vivo = false; };
  }, [empresa, numero]);
  const clave = (p: PlantillaWa) => `${p.nombre}|${p.idioma}`;
  const p = lista?.find((x) => clave(x) === sel);
  const vista = p ? p.cuerpo.replace(/\{\{\s*(\w+)\s*\}\}/g, (t, k) => valores[p.variables.indexOf(k)]?.trim() || t) : "";
  const listo = !!p && !p.no_vale && p.variables.every((_, i) => valores[i]?.trim());
  const enviar = async () => {
    if (!p || !listo || ocupado) return;
    setOcupado(true);
    try { await alEnviar({ nombre: p.nombre, idioma: p.idioma, valores: p.variables.map((_, i) => valores[i].trim()) }); } finally { setOcupado(false); }
  };
  if (error) return <p className="crm-adj-error">No se pudieron leer las plantillas: {error}</p>;
  if (!lista) return <p className="meta">Leyendo las plantillas aprobadas…</p>;
  if (!lista.length) return <p className="meta">No hay ninguna plantilla aprobada en la cuenta que paga. Créala en WhatsApp Manager.</p>;
  return (
    <div className="wa-plantilla">
      <label>Plantilla aprobada
        <select value={sel} onChange={(e) => { setSel(e.target.value); setValores([]); }}>
          <option value="">Elige una…</option>
          {lista.map((x) => <option key={clave(x)} value={clave(x)} disabled={!!x.no_vale}>{x.nombre} ({x.idioma}){x.no_vale ? `: ${x.no_vale}` : ""}</option>)}
        </select></label>
      {p?.variables.map((v, i) => <label key={v}>Hueco {`{{${v}}}`}<input value={valores[i] ?? ""} onChange={(e) => setValores((x) => p.variables.map((_, j) => (j === i ? e.target.value : x[j] ?? "")))} /></label>)}
      {p && <div className="wa-plantilla-vista">{[p.cabecera, vista, p.pie].filter(Boolean).join("\n\n")}</div>}
      <button type="button" className="btn primary" disabled={!listo || ocupado || disabled} onClick={() => void enviar()}>{ocupado ? "Enviando…" : boton}</button>
    </div>
  );
}
