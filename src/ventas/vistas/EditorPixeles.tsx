"use client";
// Configuración avanzada › Enviar a píxeles: cada envío manda un evento a Meta (API de conversiones) o a cualquier otro
// sitio por webhook, al reservar o cuando la llamada pasa a un estado (realizada, cerrada…), y si se quiere solo si cualifica.
// Así Meta aprende de los leads buenos (los que cualifican, los que hacen la llamada o los que compran) y no de todos.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { ESTADOS_ELEGIBLES, EVENTOS_META, type Agenda, type Pixel } from "../logica";

const nid = () => "px" + Math.random().toString(36).slice(2, 8);

function resumen(p: Pixel): string {
  const cuando = p.cuando === "reserva" ? "al reservar"
    : `al pasar a ${(p.estados ?? []).map((k) => ESTADOS_ELEGIBLES.find((e) => e.k === k)?.t ?? k).join(" o ") || "(elige estado)"}`;
  return `${p.evento || "(sin evento)"} · ${cuando}${p.solo_cualifica ? (p.y_setter ? " · si cualifica o el setter lo pasa al closer" : " · solo si cualifica") : ""}`;
}

type Envio = { cita: string; nombre: string | null; inicio: string; k: string; ok: boolean; at: string; evento: string; error?: string };

export function EditorPixeles({ x, set, editor, aviso }: { x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; editor: boolean; aviso: (t: string) => void }) {
  const lista = x.pixeles ?? [];
  const [abierto, setAbierto] = useState<string | null>(null);
  const [tokens, setTokens] = useState<Set<string>>(new Set());
  const [envios, setEnvios] = useState<Envio[]>([]);
  const poner = (l: Pixel[]) => set("pixeles", l);
  const cambiar = (id: string, c: Partial<Pixel>) => poner(lista.map((p) => (p.id === id ? { ...p, ...c } : p)));

  useEffect(() => {
    let vivo = true;
    supabase().from("mkt_conexiones").select("herramienta,estado").eq("empresa_id", x.empresa_id).like("herramienta", "pixel\\_%").then(({ data }) => {
      if (vivo) setTokens(new Set((data ?? []).filter((d) => d.estado !== "pendiente").map((d) => String(d.herramienta).slice(6))));
    });
    // Últimos envíos de este calendario, para ver si salen bien.
    supabase().from("mkt_citas").select("id,nombre,inicio,pixeles_log").eq("agenda_id", x.id).neq("pixeles_log", "{}").order("created_at", { ascending: false }).limit(15).then(({ data }) => {
      if (!vivo) return;
      const l: Envio[] = [];
      for (const c of data ?? []) for (const [k, v] of Object.entries((c.pixeles_log ?? {}) as Record<string, Omit<Envio, "cita" | "nombre" | "inicio" | "k">>)) l.push({ cita: c.id, nombre: c.nombre, inicio: c.inicio, k, ...v });
      setEnvios(l.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 15));
    });
    return () => { vivo = false; };
  }, [x.empresa_id, x.id]);

  const anadir = (tipo: Pixel["tipo"]) => {
    const p: Pixel = { id: nid(), activo: true, tipo, evento: tipo === "meta" ? "Schedule" : "llamada_reservada", cuando: "reserva", solo_cualifica: true };
    poner([...lista, p]);
    setAbierto(p.id);
  };
  const guardarToken = async (pid: string, token: string) => {
    const id = pid.replace(/\D/g, "");
    if (!id) { aviso("Pon primero el id del píxel"); return; }
    const { error } = await supabase().rpc("mkt_guardar_credencial", { eid: x.empresa_id, herr: `pixel_${id}`, secreto: token.trim(), datos: { pixel_id: id } });
    if (error) { aviso("No se pudo guardar el token: " + error.message); return; }
    setTokens((s) => { const n = new Set(s); if (token.trim()) n.add(id); else n.delete(id); return n; });
    aviso(token.trim() ? "Token guardado" : "Token quitado");
  };

  return <>
    {!lista.length && <p className="av-vacio">Aún no se manda nada a ningún píxel.</p>}
    {lista.map((p) => (
      <div key={p.id} className={"av-item" + (p.activo === false ? " off" : "")}>
        <div className="av-cab">
          <label className="ge-switch" title={p.activo !== false ? "Activo" : "Desactivado"}><input type="checkbox" checked={p.activo !== false} disabled={!editor} onChange={(e) => cambiar(p.id, { activo: e.target.checked })} /><span /></label>
          <button type="button" className="av-abrir" onClick={() => setAbierto(abierto === p.id ? null : p.id)}>
            <span className="av-canal">{p.tipo === "meta" ? "M" : "↗"}</span>
            <b>{p.nombre || (p.tipo === "meta" ? `Píxel de Meta${p.pixel_id ? " " + p.pixel_id : ""}` : "Webhook")}</b>
            <span className="av-res">{resumen(p)}</span>
            <span className="av-flecha">{abierto === p.id ? "⌃" : "⌄"}</span>
          </button>
          {editor && <button type="button" className="ge-ico" aria-label="Quitar envío" onClick={() => poner(lista.filter((q) => q.id !== p.id))}>🗑</button>}
        </div>
        {abierto === p.id && <div className="av-cuerpo">
          <label className="ge-campo">Nombre (para ti)<input type="text" value={p.nombre ?? ""} disabled={!editor} placeholder={p.tipo === "meta" ? "Píxel de Meta" : "Webhook"} onChange={(e) => cambiar(p.id, { nombre: e.target.value || undefined })} /></label>
          {p.tipo === "meta" ? <>
            <div className="ge-2">
              <label className="ge-campo">Id del píxel (conjunto de datos)<input type="text" inputMode="numeric" value={p.pixel_id ?? ""} disabled={!editor} placeholder="123456789012345" onChange={(e) => cambiar(p.id, { pixel_id: e.target.value.replace(/\D/g, "") })} />
                <small>Administrador de eventos › tu píxel › Configuración.</small></label>
              <TokenPixel pid={p.pixel_id ?? ""} guardado={tokens.has(p.pixel_id ?? "")} editor={editor} onGuardar={(t) => guardarToken(p.pixel_id ?? "", t)} />
            </div>
          </> : <label className="ge-campo">Dirección del webhook<input type="url" value={p.url ?? ""} disabled={!editor} placeholder="https://hooks.zapier.com/…" onChange={(e) => cambiar(p.id, { url: e.target.value })} />
            <small>Recibe un POST con el evento y los datos de la llamada (nombre, email, teléfono, estado, cualificación, closer, setter, UTM y respuestas). Sirve para TikTok, Google Ads, Zapier, Make o lo que uses.</small></label>}
          <div className="ge-2">
            <label className="ge-campo">Evento{p.tipo === "meta" ? <>
              <select value={EVENTOS_META.some((e) => e.k === p.evento) ? p.evento : "otro"} disabled={!editor} onChange={(e) => cambiar(p.id, { evento: e.target.value === "otro" ? "" : e.target.value })}>
                {EVENTOS_META.map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}<option value="otro">Otro (evento personalizado)</option></select>
              {!EVENTOS_META.some((e) => e.k === p.evento) && <input type="text" value={p.evento} disabled={!editor} placeholder="LlamadaCualificada" onChange={(e) => cambiar(p.id, { evento: e.target.value.replace(/[^\w]/g, "") })} />}
            </> : <input type="text" value={p.evento} disabled={!editor} onChange={(e) => cambiar(p.id, { evento: e.target.value })} />}</label>
            <label className="ge-campo">Valor (opcional, €)<input type="number" min={0} step="any" value={p.valor ?? ""} disabled={!editor} placeholder="Sin valor" onChange={(e) => cambiar(p.id, { valor: e.target.value === "" ? null : Number(e.target.value) })} />
              <small>Útil con Purchase (venta) para que Meta optimice por valor.</small></label>
          </div>
          <label className="ge-campo">Cuándo se manda<select value={p.cuando} disabled={!editor} onChange={(e) => cambiar(p.id, { cuando: e.target.value as Pixel["cuando"] })}>
            <option value="reserva">Al reservar la llamada</option><option value="estado">Cuando la llamada pasa a un estado</option></select></label>
          {p.cuando === "estado" && <div className="ge-campo"><span>Estados</span>
            <div className="px-estados">{ESTADOS_ELEGIBLES.map((e) => (
              <label key={e.k} className="frm-check"><input type="checkbox" checked={!!p.estados?.includes(e.k)} disabled={!editor}
                onChange={(ev) => cambiar(p.id, { estados: ev.target.checked ? [...(p.estados ?? []), e.k] : (p.estados ?? []).filter((k) => k !== e.k) })} /> {e.t}</label>))}</div>
            <small>Se manda una vez por llamada y estado, en cuanto alguien del equipo (o Google Calendar) la cambia.</small></div>}
          <label className="frm-check"><input type="checkbox" checked={!!p.solo_cualifica} disabled={!editor} onChange={(e) => cambiar(p.id, { solo_cualifica: e.target.checked })} /> Solo si el lead cualifica (según el formulario del calendario)</label>
          {p.solo_cualifica && <label className="frm-check px-sub"><input type="checkbox" checked={!!p.y_setter} disabled={!editor} onChange={(e) => cambiar(p.id, { y_setter: e.target.checked })} /> …o si no cualificaba pero el setter se lo pasa al closer (cualificado por chat): se manda en ese momento, una sola vez</label>}
          {p.tipo === "meta" && <label className="ge-campo">Código de prueba (opcional)<input type="text" value={p.test_code ?? ""} disabled={!editor} placeholder="TEST12345" onChange={(e) => cambiar(p.id, { test_code: e.target.value.trim() || undefined })} />
            <small>Del Administrador de eventos › Probar eventos. Mientras esté puesto, los eventos salen ahí y no cuentan en las campañas: quítalo cuando lo veas bien.</small></label>}
        </div>}
      </div>
    ))}
    {editor && <div className="px-mas">
      <button type="button" className="ge-mas" onClick={() => anadir("meta")}>+ Píxel de Meta</button>
      <button type="button" className="ge-mas" onClick={() => anadir("webhook")}>+ Otro píxel o herramienta (webhook)</button>
    </div>}
    {!!envios.length && <>
      <p className="ge-lbl">Últimos envíos</p>
      <ul className="px-log">{envios.map((e) => {
        const p = lista.find((q) => e.k.startsWith(q.id + ":"));
        return <li key={e.cita + e.k} className={e.ok ? "ok" : "mal"}>{e.ok ? "✓" : "✕"} {new Date(e.at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {e.evento} · {e.nombre ?? "Lead"}{p ? ` · ${p.nombre || (p.tipo === "meta" ? "Meta" : "Webhook")}` : ""}{e.error ? ` · ${e.error}` : ""}</li>;
      })}</ul>
    </>}
  </>;
}

function TokenPixel({ pid, guardado, editor, onGuardar }: { pid: string; guardado: boolean; editor: boolean; onGuardar: (t: string) => void }) {
  const [t, setT] = useState("");
  return (
    <label className="ge-campo">Token de la API de conversiones
      {guardado ? <div className="px-token"><span>✓ Guardado</span>{editor && <button type="button" className="ge-mas" onClick={() => onGuardar("")}>Quitar</button>}</div>
        : <div className="px-token"><input type="password" value={t} disabled={!editor || !pid} placeholder={pid ? "EAAB…" : "Pon antes el id del píxel"} onChange={(e) => setT(e.target.value)} />
          {editor && <button type="button" className="btn mini" disabled={!t.trim() || !pid} onClick={() => { onGuardar(t); setT(""); }}>Guardar</button>}</div>}
      <small>Administrador de eventos › tu píxel › Configuración › API de conversiones › «Generar token de acceso». Sin él se usa la conexión de Meta de Conexiones (si tiene permiso sobre el píxel).</small>
    </label>
  );
}
