"use client";
// Apartado Conexiones: qué herramientas están conectadas, qué datos traen y qué falta para conectar el resto.
import { useEffect, useState } from "react";
import { useMarketing } from "../../Contexto";
import { leerConexiones, type Conexion } from "../../embudos/datos";

type Herr = { k: string; t: string; trae: string[]; estado: "ok" | "pendiente" | "auto"; nota: string };

const HERRAMIENTAS: Herr[] = [
  { k: "instagram", t: "Instagram", estado: "ok", trae: ["Publicaciones, alcance, views, comentarios", "Conversaciones por DM", "Stories"], nota: "@fitmanpower conectada. Se lee cada 10–15 minutos." },
  { k: "meta_ads", t: "Meta Ads", estado: "auto", trae: ["Gasto", "CTR e impresiones", "Clics y visitas a la landing", "Registros del píxel"], nota: "Se lee cada hora para cada edición de los embudos, con la cuenta y el filtro de campañas de cada embudo (Ajustes)." },
  { k: "gemini", t: "Gemini (IA)", estado: "ok", trae: ["Idea y gancho de cada reel", "Seguidores desde capturas"], nota: "Clave guardada en Supabase." },
  { k: "sendflow", t: "Sendflow", estado: "pendiente", trae: ["Clics al WhatsApp", "Entradas y salidas de los grupos"], nota: "Falta la clave API de Sendflow." },
  { k: "youtube", t: "YouTube", estado: "pendiente", trae: ["Asistencia a cada clase (pico y únicos)", "Duración media vista"], nota: "Falta autorizar el canal de YouTube." },
  { k: "ghl", t: "GoHighLevel", estado: "pendiente", trae: ["Leads registrados", "Tags del webinar"], nota: "Falta la clave API de GoHighLevel." },
  { k: "crm", t: "CRM de la app", estado: "pendiente", trae: ["Agendas, llamadas, cierres", "Contratado y cobrado"], nota: "Lo construiremos dentro de la app; mientras, estos datos se meten a mano." },
  { k: "ia_externa", t: "Claude / Grok (IA)", estado: "pendiente", trae: ["Que una IA meta datos por API (p. ej. seguidores por reel)"], nota: "Próximo paso: una clave de API de la app para que una IA escriba datos." },
];

export function VistaConexiones() {
  const { sesion } = useMarketing();
  const [cs, setCs] = useState<Conexion[]>([]);
  useEffect(() => { leerConexiones(sesion.empresaId).then(setCs, () => {}); }, [sesion.empresaId]);

  return (
    <>
      <h1>Conexiones</h1>
      <p className="sub">Herramientas de las que la app saca datos sola. Cada métrica automática de un embudo dice de cuál sale.</p>
      <div className="con-lista">
        {HERRAMIENTAS.map((h) => {
          const c = cs.find((x) => x.herramienta === h.k);
          const est = c ? c.estado : h.estado === "auto" ? "pendiente" : h.estado;
          const pill = est === "ok" ? <span className="pill good">Conectada</span> : est === "error" ? <span className="pill bad">Con error</span> : <span className="pill">Sin conectar</span>;
          return (
            <section key={h.k} className="con-card">
              <h3>{h.t}{pill}</h3>
              <ul>{h.trae.map((t) => <li key={t}>{t}</li>)}</ul>
              <p className="meta">{c?.detalle || h.nota}</p>
              {c && <p className="meta">Última comprobación: {new Date(c.updated_at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
