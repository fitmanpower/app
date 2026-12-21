"use client";
// Configuración › Conexiones: qué IA hace cada tarea, cuáles son las reservas y cómo están ahora.
// El orden es el de supabase/functions/_compartido/ia.ts: si cambia allí, cambiarlo aquí.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Conexion } from "@/marketing/embudos/datos";

type Prov = "anthropic" | "gemini" | "groq";
const NOMBRE: Record<Prov, string> = { anthropic: "Claude", gemini: "Gemini", groq: "Groq" };
const TAREAS: { k: string; t: string; ias: Prov[] }[] = [
  { k: "transcribir", t: "Transcribir notas de voz y grabaciones de pantalla", ias: ["gemini", "groq"] },
  { k: "voces", t: "Transcribir llamadas separando quién habla", ias: ["gemini", "groq"] },
  { k: "volumen", t: "Resumir, puntuar y clasificar", ias: ["gemini", "anthropic", "groq"] },
  { k: "pensar", t: "Asistente, roleplay y redactar", ias: ["anthropic", "gemini", "groq"] },
  { k: "ver", t: "Leer capturas", ias: ["gemini", "anthropic"] },
  { k: "video", t: "Ver reels y vídeos", ias: ["gemini"] },
];
type Uso = { tarea: string; proveedor: string; bien: number; mal: number };
type Pausa = { clave: string; hasta: string; motivo: string | null };
/** Nombre que usa el servidor → conexión de esta pantalla. */
const deServidor = (p: string): Prov => (p.startsWith("gemini") ? "gemini" : p.startsWith("claude") ? "anthropic" : "groq");

export function RepartoIA({ empresa, cs, onAbrir }: { empresa: string; cs: Conexion[]; onAbrir: (k: string) => void }) {
  const [d, setD] = useState<{ uso: Uso[]; pausas: Pausa[] } | null>(null);
  useEffect(() => {
    let vivo = true;
    void Promise.all([
      supabase().rpc("mkt_ia_resumen", { eid: empresa }),
      supabase().from("mkt_ia_pausas").select("clave,hasta,motivo").eq("empresa_id", empresa).gt("hasta", new Date().toISOString()),
    ]).then(([u, p]) => { if (vivo) setD({ uso: (u.data ?? []) as Uso[], pausas: (p.data ?? []) as Pausa[] }); });
    return () => { vivo = false; };
  }, [empresa, cs]);

  const puesta = (p: Prov) => { const e = cs.find((x) => x.herramienta === p)?.estado; return !!e && e !== "pendiente"; };
  // «gemini» = toda la IA apartada; «gemini/modelo» = solo ese modelo, y los demás siguen atendiendo.
  const pausa = (p: Prov) => {
    const suyas = (d?.pausas ?? []).filter((x) => deServidor(x.clave) === p);
    return suyas.find((x) => !x.clave.includes("/")) ?? suyas[0];
  };
  const sinCupo = d?.pausas.some((x) => deServidor(x.clave) === "gemini" && /gratuito/i.test(x.motivo ?? ""));

  return (
    <div className="con-ia">
      <p className="meta">Cada tarea usa la primera IA de la lista. Si se queda sin cupo, sin saldo o se cae, la app pasa sola a la siguiente. Con Gemini de pago basta; Claude y Groq son opcionales.</p>
      {(!puesta("gemini") || sinCupo) && (
        <p className="note">{sinCupo ? "Gemini se ha quedado sin cupo gratuito. Para que no haya cortes, activa la facturación: " : "Para que la IA funcione falta conectar "}
          <button type="button" className="con-ia-enlace" onClick={() => onAbrir("gemini")}>{sinCupo ? "ver cómo" : "Gemini"}</button>.</p>
      )}
      <ul>
        {TAREAS.map((t) => {
          const u = (d?.uso ?? []).filter((x) => x.tarea === t.k);
          const bien = u.reduce((s, x) => s + Number(x.bien), 0);
          const cortes = u.filter((x) => x.proveedor === "ninguna").reduce((s, x) => s + Number(x.mal), 0);
          const reserva = u.filter((x) => x.proveedor !== "ninguna" && deServidor(x.proveedor) !== t.ias[0]).reduce((s, x) => s + Number(x.bien), 0);
          return (
            <li key={t.k}>
              <b>{t.t}</b>
              <span className="con-ia-orden">
                {t.ias.map((p) => {
                  const x = pausa(p), est = !puesta(p) ? "falta" : !x ? "ok" : x.clave.includes("/") ? "parte" : "pausa";
                  return (
                    <button key={p} type="button" className={"con-ia-chip " + est} onClick={() => onAbrir(p)} title={x?.motivo ?? undefined}>
                      {NOMBRE[p]}<small>{est === "falta" ? "sin conectar" : est === "pausa" ? "con límite" : est === "parte" ? "un modelo con límite" : "lista"}</small>
                    </button>
                  );
                })}
              </span>
              <span className="meta">{!d ? "…" : !bien && !cortes ? "Sin uso en 24 h" : `24 h: ${bien} hechas${reserva ? ` · ${reserva} con reserva` : ""}`}{cortes > 0 && <b className="con-ia-corte"> · {cortes} sin respuesta</b>}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
