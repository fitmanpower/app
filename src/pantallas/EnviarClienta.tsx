"use client";
// Mandar una grabación a una clienta por su chat (su grupo de soporte o su WhatsApp) con el enlace para verla sin entrar en la app.
// La grabación queda en el historial de la clienta (Planificador › ficha › Seguimiento) y en el de su coach.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { enviarMensaje, nuevaConversacion } from "@/crm/datos";
import { enlacePublico, guardarPantalla, yo, type Envio, type Pantalla } from "./datos";

type Clienta = { id: string; nombre: string; telefono: string | null; email: string | null; coach_id: string | null };
type Grupo = { jid: string; nombre: string | null };

export function EnviarClienta({ p, onListo, onCerrar }: { p: Pantalla; onListo: (cambios: Partial<Pantalla>) => void; onCerrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [q, setQ] = useState("");
  const [hall, setHall] = useState<Clienta[]>([]);
  const [hallG, setHallG] = useState<Grupo[]>([]);
  const [soloGrupo, setSoloGrupo] = useState<Grupo | null>(null);
  const [cl, setCl] = useState<Clienta | null>(null);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [coach, setCoach] = useState<{ nombre: string; email: string | null } | null>(null);
  const [destino, setDestino] = useState<string>("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  // Buscar clientas del Planificador.
  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim().length < 2) { setHall([]); setHallG([]); return; }
      const t = q.trim().replace(/[%,()]/g, " ");
      supabase().from("mkt_cl_clientes").select("id,nombre,telefono,email,coach_id").eq("empresa_id", sesion.empresaId)
        .or(`nombre.ilike.%${t}%,email.ilike.%${t}%`).limit(8)
        .then(({ data }) => setHall((data ?? []) as Clienta[]));
      // También sus grupos de soporte de WhatsApp: la clienta y su coach se asignan solos al mandarlo.
      supabase().from("mkt_wa_grupos").select("jid,nombre").eq("empresa_id", sesion.empresaId).eq("oculto", false).ilike("nombre", `%${t}%`)
        .order("msg_at", { ascending: false, nullsFirst: false }).limit(8)
        .then(({ data }) => setHallG((data ?? []) as Grupo[]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, sesion.empresaId]);

  // Al elegirla: sus grupos de soporte (por el nombre) y su coach.
  useEffect(() => {
    if (!cl) return;
    let vivo = true;
    const nombre = cl.nombre.trim().split(/\s+/).slice(0, 2).join(" ");
    void (async () => {
      const sb = supabase();
      const [{ data: gs }, { data: co }] = await Promise.all([
        sb.from("mkt_wa_grupos").select("jid,nombre").eq("empresa_id", sesion.empresaId).eq("oculto", false).ilike("nombre", `%${nombre.split(" ")[0]}%`).order("msg_at", { ascending: false, nullsFirst: false }).limit(8),
        cl.coach_id ? sb.from("mkt_cl_equipo").select("nombre,email").eq("id", cl.coach_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      if (!vivo) return;
      const g = (gs ?? []) as Grupo[];
      // Primero los que llevan nombre y apellido.
      g.sort((a, b) => Number((b.nombre ?? "").toLowerCase().includes(nombre.toLowerCase())) - Number((a.nombre ?? "").toLowerCase().includes(nombre.toLowerCase())));
      setGrupos(g);
      setCoach((co as { nombre: string; email: string | null } | null) ?? null);
      setDestino(g[0] ? "g:" + g[0].jid : cl.telefono ? "wa" : "");
    })();
    return () => { vivo = false; };
  }, [cl, sesion.empresaId]);
  const elegir = (c: Clienta) => { setCl(c); setTexto(`Hola ${c.nombre.split(" ")[0]}, te he grabado este vídeo 👇\n${enlacePublico(p)}`); };

  const enviarGrupo = async () => {
    if (!soloGrupo || !texto.trim()) return;
    setEnviando(true);
    try {
      if (!p.publico) await guardarPantalla(p.id, { publico: true });
      await enviarMensaje(sesion.empresaId, "", texto.trim(), "WA", soloGrupo.jid, undefined, "soporte");
      // La base de datos asigna sola el grupo, la clienta y su coach al guardar el mensaje: se lee lo que ha quedado.
      const { data } = await supabase().from("mkt_pantallas").select("publico,grupo_jid,cliente_id,coach_id,coach_nombre,coach_email,enviada").eq("id", p.id).maybeSingle();
      onListo({ publico: true, ...((data ?? {}) as Partial<Pantalla>) });
      aviso(`Enviado a «${soloGrupo.nombre ?? "el grupo"}»`);
    } catch (e) { aviso("No se pudo enviar: " + (e as Error).message); setEnviando(false); }
  };

  const enviar = async () => {
    if (!cl || !destino || !texto.trim()) return;
    setEnviando(true);
    try {
      // Primero el enlace público (si no, la clienta no podría verlo).
      if (!p.publico) await guardarPantalla(p.id, { publico: true });
      const grupo = destino.startsWith("g:") ? destino.slice(2) : null;
      const m = grupo
        ? await enviarMensaje(sesion.empresaId, "", texto.trim(), "WA", grupo, undefined, "soporte")
        : await nuevaConversacion(sesion.empresaId, cl.telefono ?? "", texto.trim(), "soporte");
      const y = await yo(sesion.empresaId);
      const mid = (m as { mid?: string } | null)?.mid;
      const envio: Envio = { ...(mid ? { mid } : {}), canal: grupo ? "grupo" : "whatsapp", destino: grupo ?? cl.telefono ?? "", nombre: grupo ? grupos.find((x) => x.jid === grupo)?.nombre ?? cl.nombre : cl.nombre, at: new Date().toISOString(), por: y.nombre };
      const cambios = {
        publico: true, cliente_id: cl.id, coach_id: cl.coach_id, coach_nombre: coach?.nombre ?? null, coach_email: coach?.email?.toLowerCase() ?? null,
        persona_id: (m as { persona_id?: string | null })?.persona_id ?? p.persona_id ?? null, ...(grupo ? { grupo_jid: p.grupo_jid ?? grupo } : {}),
        // Si el envío ya lo apuntó la base de datos al guardar el mensaje (mismo mid), no se repite.
        enviada: [...(p.enviada ?? []).filter((x) => !mid || x.mid !== mid), envio],
      };
      await guardarPantalla(p.id, cambios);
      onListo(cambios);
      aviso(`Enviado a ${cl.nombre}`);
    } catch (e) { aviso("No se pudo enviar: " + (e as Error).message); setEnviando(false); }
  };

  return (
    <div className="pan-velo" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="pan-opc" role="dialog" aria-label="Enviar a una clienta">
        <div className="pan-opc-top"><b>📤 Enviar a una clienta por su chat</b><span className="sp" /><button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
        {soloGrupo ? (
          <>
            <p className="pan-nota">👥 Grupo <b>«{soloGrupo.nombre ?? soloGrupo.jid}»</b> <button type="button" className="crm-mas" onClick={() => setSoloGrupo(null)}>cambiar</button><br />
              <span className="m">Al mandarlo, el vídeo queda en la conversación del grupo y, si la clienta está en el Planificador, en su ficha y la de su coach.</span></p>
            <label className="pan-campo">Mensaje<textarea rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
            <div className="pan-opc-pie">
              <button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button>
              <button type="button" className="btn primary" onClick={enviarGrupo} disabled={enviando || !texto.trim()}>{enviando ? "Enviando…" : "Enviar"}</button>
            </div>
          </>
        ) : !cl ? (
          <>
            <label className="pan-campo">Clienta o grupo
              <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca por nombre, email o grupo" />
            </label>
            {!!(hall.length || hallG.length) && <ul className="pan-hall">
              {hall.map((c) => <li key={c.id}><button type="button" onClick={() => elegir(c)}><b>{c.nombre}</b> <span className="m">{c.email ?? c.telefono ?? ""}</span></button></li>)}
              {hallG.map((g) => <li key={g.jid}><button type="button" onClick={() => { setSoloGrupo(g); setTexto(`Hola, os he grabado este vídeo 👇\n${enlacePublico(p)}`); }}>👥 <b>{g.nombre ?? g.jid}</b> <span className="m">grupo de WhatsApp</span></button></li>)}
            </ul>}
            {q.trim().length >= 2 && !hall.length && !hallG.length && <p className="m">Ninguna clienta ni grupo con ese nombre.</p>}
            <p className="m pan-ayuda">También puedes copiar el enlace y pegarlo en cualquier chat (aquí o en el WhatsApp del móvil): el vídeo se asigna solo a esa conversación.</p>
          </>
        ) : (
          <>
            <p className="pan-nota"><b>{cl.nombre}</b>{coach ? <> · coach: <b>{coach.nombre}</b></> : null} <button type="button" className="crm-mas" onClick={() => { setCl(null); setGrupos([]); }}>cambiar</button><br />
              <span className="m">El vídeo quedará en su ficha (Seguimiento) y lo verá también su coach.</span></p>
            <fieldset className="pan-destinos"><legend>Por dónde</legend>
              {grupos.map((g) => <label key={g.jid} className="pan-ck"><input type="radio" name="dest" checked={destino === "g:" + g.jid} onChange={() => setDestino("g:" + g.jid)} /> 👥 Grupo «{g.nombre ?? g.jid}»</label>)}
              {cl.telefono && <label className="pan-ck"><input type="radio" name="dest" checked={destino === "wa"} onChange={() => setDestino("wa")} /> 💬 Su WhatsApp ({cl.telefono})</label>}
              {!grupos.length && !cl.telefono && <p className="pan-error">No tiene grupo de soporte ni teléfono: copia el enlace y mándaselo por donde habléis.</p>}
            </fieldset>
            <label className="pan-campo">Mensaje<textarea rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
            <p className="m pan-ayuda">El enlace se abre sin entrar en la app (se activa el enlace público de este vídeo).</p>
            <div className="pan-opc-pie">
              <button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button>
              <button type="button" className="btn primary" onClick={enviar} disabled={enviando || !destino || !texto.trim()}>{enviando ? "Enviando…" : "Enviar"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
