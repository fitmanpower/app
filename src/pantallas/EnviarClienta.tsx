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
  const [cl, setCl] = useState<Clienta | null>(null);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [coach, setCoach] = useState<{ nombre: string; email: string | null } | null>(null);
  const [destino, setDestino] = useState<string>("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  // Buscar clientas del Planificador.
  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim().length < 2) { setHall([]); return; }
      supabase().from("mkt_cl_clientes").select("id,nombre,telefono,email,coach_id").eq("empresa_id", sesion.empresaId)
        .or(`nombre.ilike.%${q.trim().replace(/[%,()]/g, " ")}%,email.ilike.%${q.trim().replace(/[%,()]/g, " ")}%`).limit(8)
        .then(({ data }) => setHall((data ?? []) as Clienta[]));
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
      const envio: Envio = { canal: grupo ? "grupo" : "whatsapp", destino: grupo ?? cl.telefono ?? "", nombre: grupo ? grupos.find((x) => x.jid === grupo)?.nombre ?? cl.nombre : cl.nombre, at: new Date().toISOString(), por: y.nombre };
      const cambios = {
        publico: true, cliente_id: cl.id, coach_id: cl.coach_id, coach_nombre: coach?.nombre ?? null, coach_email: coach?.email?.toLowerCase() ?? null,
        persona_id: (m as { persona_id?: string | null })?.persona_id ?? p.persona_id ?? null, enviada: [...(p.enviada ?? []), envio],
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
        {!cl ? (
          <>
            <label className="pan-campo">Clienta
              <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca por nombre o email" />
            </label>
            {!!hall.length && <ul className="pan-hall">{hall.map((c) => <li key={c.id}><button type="button" onClick={() => elegir(c)}><b>{c.nombre}</b> <span className="m">{c.email ?? c.telefono ?? ""}</span></button></li>)}</ul>}
            {q.trim().length >= 2 && !hall.length && <p className="m">Ninguna clienta del Planificador con ese nombre.</p>}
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
