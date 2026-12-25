"use client";
// Mensajes de WhatsApp por contestar, a la vista (Llamadas de venta y Respuestas de formularios, la misma pieza):
// · En la fila: el botón de WhatsApp con el número sin leer y, debajo, el principio del último mensaje y hace cuánto llegó.
// · Arriba: «Por contestar (N)», en rojo si hay alguno, que deja solo esos (el que más lleva esperando primero).
// El aviso se quita al contestar (no al abrir el chat) o con «No hace falta contestar»; vuelve si escribe otra vez.
import "./panel.css";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Avatar } from "@/crm/vistas/PanelChat";
import type { ConvTel } from "../datos";

/** Solo avisa de lo que escribió en los últimos 14 días (un «gracias» de hace meses no es algo por contestar). */
const VENTANA = 14 * 864e5;
/** Tiene mensajes sin leer o lo último lo escribió el lead y nadie le ha contestado (ni marcado «No hace falta contestar»). */
export function porContestar(w?: ConvTel | null): boolean {
  if (!w) return false;
  if (w.sin_leer > 0) return true;
  if (w.msg_nos !== false || !w.msg_at || Date.now() - Date.parse(w.msg_at) > VENTANA) return false;
  return !(w.no_contestar_at && w.no_contestar_at >= w.msg_at);
}
/** Desde cuándo espera (para ordenar: el que más lleva esperando, primero). */
export const esperaDesde = (w?: ConvTel | null) => (w?.msg_at ? Date.parse(w.msg_at) : Date.now());

export function hace(at: string | null | undefined): string {
  if (!at) return "";
  const min = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 6e4));
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ayer" : `hace ${d} días`;
}

export type Ultimo = { texto: string; at: string };
/** Último mensaje que escribió cada persona por contestar (para ver de qué va sin abrir el chat). */
export function useUltimos(convs: Map<string, ConvTel>): Map<string, Ultimo> {
  const clave = useMemo(() => [...convs.values()].filter(porContestar).map((w) => w.id + "@" + w.msg_at).sort().join(","), [convs]);
  const [m, setM] = useState<Map<string, Ultimo>>(new Map());
  useEffect(() => {
    const ids = clave ? clave.split(",").map((x) => x.split("@")[0]) : [];
    if (!ids.length) return;
    let vivo = true;
    (async () => {
      const out = new Map<string, Ultimo>();
      for (let i = 0; i < ids.length; i += 50) {
        const parte = ids.slice(i, i + 50);
        const { data: ms } = await supabase().from("mkt_mensajes").select("persona_id,texto,transcripcion,adjunto,at")
          .in("persona_id", parte).eq("nos", false).neq("canal", "NOTA").is("borrado_at", null).order("at", { ascending: false }).limit(parte.length * 4);
        for (const x of (ms ?? []) as { persona_id: string; texto: string | null; transcripcion?: string | null; adjunto?: { tipo?: string } | null; at: string }[]) {
          if (out.has(x.persona_id)) continue;
          const t = (x.texto || x.transcripcion || "").trim() || (x.adjunto?.tipo === "audio" ? "🎤 Audio" : x.adjunto?.tipo === "imagen" ? "📷 Foto" : x.adjunto ? "📎 Archivo" : "");
          out.set(x.persona_id, { texto: t, at: x.at });
        }
      }
      if (vivo) setM(out);
    })().catch(() => {});
    return () => { vivo = false; };
  }, [clave]);
  return m;
}

/** «No hace falta contestar»: quita el aviso hasta que vuelva a escribir. */
export async function noHaceFaltaContestar(pid: string): Promise<string | null> {
  const { data, error } = await supabase().rpc("mkt_wa_no_contestar", { pid });
  if (error) throw new Error(error.message);
  return (data as string | null) ?? new Date().toISOString();
}

/** Botón de WhatsApp de la fila con el aviso de lo que falta por contestar. */
export function BotonWa({ w, ultimo, nombre, telefono, extraTitulo, onAbrir, onNoContestar }: {
  w?: ConvTel | null; ultimo?: Ultimo; nombre: string | null; telefono: string; extraTitulo?: string;
  onAbrir: () => void; onNoContestar?: (pid: string) => void;
}) {
  const n = w?.sin_leer ?? 0;
  const pend = porContestar(w);
  const titulo = n ? `${n} ${n === 1 ? "mensaje" : "mensajes"} sin leer` : pend ? "Te ha escrito: falta contestar" : extraTitulo ?? (w?.msg_at ? "Conversación al día" : "Aún no habéis hablado");
  const [g, setG] = useState(false);
  return (
    <div className="wa-celda">
      <button type="button" className={"btn mini frm-wa" + (n ? " nuevo" : pend ? " pendiente" : extraTitulo ? " pendiente" : "")} onClick={onAbrir} title={titulo + " · " + telefono}>
        {w?.foto ? <Avatar mini nombre={nombre || "?"} foto={w.foto} /> : <span aria-hidden="true">💬</span>} WhatsApp
        {n > 0 ? <span className="frm-wa-bola" aria-label={titulo}>{n > 99 ? "99+" : n}</span> : pend || extraTitulo ? <span className="frm-wa-bola punto" aria-label={titulo} /> : null}
      </button>
      {pend && <button type="button" className="wa-globo" onClick={onAbrir} title="Abrir el chat">
        <span className="wa-globo-txt">{ultimo?.texto ? `«${ultimo.texto}»` : "Te ha escrito"}</span>
        <small>{hace(ultimo?.at ?? w?.msg_at)}</small>
      </button>}
      {pend && w && onNoContestar && <button type="button" className="wa-no-cont" disabled={g} title="No hace falta contestar: quita el aviso hasta que vuelva a escribir"
        onClick={() => { setG(true); onNoContestar(w.id); }}>✓ No hace falta</button>}
    </div>
  );
}

/** Botón de arriba: deja solo los que están por contestar. */
export function FiltroPorContestar({ n, activo, onClick }: { n: number; activo: boolean; onClick: () => void }) {
  return (
    <button type="button" className={"wa-filtro" + (n ? " hay" : "")} aria-pressed={activo} onClick={onClick}
      title="Leads que te han escrito y aún no les has contestado (el que más lleva esperando, primero)">
      💬 Por contestar <b>{n}</b>{activo && " ✕"}
    </button>
  );
}
