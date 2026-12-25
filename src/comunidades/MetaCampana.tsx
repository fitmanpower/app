"use client";
// ⚙ Ajustes › Meta: mandar un evento de conversión a Meta cuando alguien entra en un grupo de la campaña.
// Sirve para medir (y optimizar) anuncios que llevan directos al grupo, sin pasar por el formulario de registro.
// Se elige de qué enlaces cuenta: p. ej. solo el principal (anuncios) y no el del email, que ya contó como registro.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { supabase } from "@/lib/supabase";
import { cfgMeta, guardarCampana, leerEnlaces, probarMeta, type Campana, type CfgMeta, type Enlace } from "./datos";
import type { Datos } from "./VistaComunidades";

const EVENTOS = [
  { v: "Lead", t: "Lead (cliente potencial)" },
  { v: "CompleteRegistration", t: "CompleteRegistration (registro completado)" },
  { v: "Subscribe", t: "Subscribe (suscripción)" },
  { v: "Contact", t: "Contact (contacto)" },
];

export function MetaCampana({ d, c }: { d: Datos; c: Campana }) {
  const { sesion, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [cfg, setCfg] = useState<CfgMeta>({ evento: "Lead", ...cfgMeta(c) });
  const [enlaces, setEnlaces] = useState<Enlace[]>([]);
  const [tokens, setTokens] = useState<Set<string>>(new Set());
  const [token, setToken] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [estado, setEstado] = useState<{ ok: number; error: number; pendiente: number; ultimo?: string | null } | null>(null);
  const set = (x: Partial<CfgMeta>) => setCfg({ ...cfg, ...x });
  const editor = d.editor;
  const pixel = (cfg.pixel_id ?? "").replace(/\D/g, "");

  useEffect(() => {
    let vivo = true;
    leerEnlaces(c.id).then((e) => { if (vivo) setEnlaces(e); }, () => {});
    supabase().from("mkt_conexiones").select("herramienta,estado").eq("empresa_id", eid).or("herramienta.like.pixel\\_%,herramienta.eq.meta").then(({ data }) => {
      if (vivo) setTokens(new Set((data ?? []).filter((x) => x.estado !== "pendiente").map((x) => String(x.herramienta).replace(/^pixel_/, ""))));
    });
    // Cómo van los envíos de esta campaña (si la base de datos ya tiene las columnas nuevas).
    supabase().from("mkt_com_eventos").select("meta_estado,meta_error,meta_at").eq("campana_id", c.id).not("meta_estado", "is", null).order("id", { ascending: false }).limit(500).then(({ data, error }) => {
      if (!vivo || error) return;
      const l = data ?? [];
      setEstado({ ok: l.filter((x) => x.meta_estado === "ok").length, pendiente: l.filter((x) => x.meta_estado === "pendiente").length,
        error: l.filter((x) => x.meta_estado === "error" || x.meta_estado === "sin_datos").length, ultimo: l.find((x) => x.meta_error)?.meta_error ?? null });
    });
    return () => { vivo = false; };
  }, [c.id, eid]);

  const origenes = cfg.origenes ?? [];
  const todos = !origenes.length;
  const marcado = (id: string) => todos || origenes.includes(id);
  const alternar = (id: string, si: boolean) => {
    const base = todos ? ["principal", ...enlaces.map((e) => e.id)] : origenes;
    const n = si ? [...new Set([...base, id])] : base.filter((x) => x !== id);
    set({ origenes: n.length === enlaces.length + 1 ? [] : n });
  };
  const hayToken = !!pixel && (tokens.has(pixel) || tokens.has("meta"));

  const guardar = async () => {
    if (cfg.activo && !pixel) { aviso("Pon el id del píxel"); return; }
    setOcupado("guardar");
    try {
      if (token.trim() && pixel) {
        const { error } = await supabase().rpc("mkt_guardar_credencial", { eid, herr: `pixel_${pixel}`, secreto: token.trim(), datos: { pixel_id: pixel } });
        if (error) throw new Error("No se pudo guardar el token: " + error.message);
        setTokens(new Set([...tokens, pixel])); setToken("");
      }
      const meta: CfgMeta = { ...cfg, pixel_id: pixel, evento: (cfg.evento || "Lead").trim(), valor: cfg.valor != null && String(cfg.valor) !== "" ? Number(cfg.valor) : null, test_code: cfg.test_code?.trim() || "" };
      await guardarCampana({ id: c.id, empresa_id: eid, auto: { ...c.auto, meta } });
      await d.recargar();
      aviso(meta.activo ? "Guardado: cada entrada nueva se mandará a Meta" : "Guardado (sin mandar eventos a Meta)");
    } catch (e) { aviso((e as Error).message); }
    setOcupado(null);
  };
  const probar = async () => {
    setOcupado("probar");
    try { await probarMeta(eid, c.id); aviso("Evento de prueba mandado: míralo en Administrador de eventos › Probar eventos"); }
    catch (e) { aviso((e as Error).message); }
    setOcupado(null);
  };

  return (
    <div className="sis-sec">
      <h3>📣 Evento a Meta al entrar en el grupo</h3>
      <label className="com-check">
        <input type="checkbox" disabled={!editor} checked={!!cfg.activo} onChange={(e) => set({ activo: e.target.checked })} /> Mandar un evento de conversión a Meta cuando alguien entre
      </label>
      <small className="sis-mut">Para anuncios que llevan directos al grupo. Se manda una vez por persona y campaña, con su teléfono cifrado y los datos del clic en el enlace (IP, navegador y el identificador del anuncio), para que Meta lo atribuya al anuncio.</small>
      {cfg.activo && (
        <>
          <div className="com-fila">
            <label>Id del píxel (conjunto de datos)<input type="text" inputMode="numeric" disabled={!editor} value={cfg.pixel_id ?? ""} placeholder="400972350881640" onChange={(e) => set({ pixel_id: e.target.value.replace(/\D/g, "") })} /></label>
            <label>Evento<select disabled={!editor} value={cfg.evento ?? "Lead"} onChange={(e) => set({ evento: e.target.value })}>
              {EVENTOS.map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}
              {!EVENTOS.some((x) => x.v === cfg.evento) && cfg.evento && <option value={cfg.evento}>{cfg.evento}</option>}
            </select></label>
            <label>Valor en € (opcional)<input type="number" min={0} step="0.01" disabled={!editor} value={cfg.valor ?? ""} onChange={(e) => set({ valor: e.target.value === "" ? null : Number(e.target.value) })} /></label>
          </div>
          <small className="sis-mut">Usa un evento estándar (Lead o CompleteRegistration): tus píxeles están en «Salud y bienestar» y Meta no recibe los parámetros personalizados ni la ruta de la dirección. Si el formulario ya manda Lead, elige otro para no mezclarlos.</small>
          {pixel && (hayToken
            ? <p className="sis-mut">✓ Hay token para este píxel.</p>
            : <div className="com-fila"><label>Token de la API de conversiones<input type="password" disabled={!editor} value={token} placeholder="EAAB…" onChange={(e) => setToken(e.target.value)} /></label>
                <small className="sis-mut">Administrador de eventos › tu píxel › Configuración › API de conversiones › «Generar token de acceso».</small></div>)}

          <h4>Qué enlaces cuentan</h4>
          <div className="com-fila">
            <label className="com-check"><input type="checkbox" disabled={!editor} checked={marcado("principal")} onChange={(e) => alternar("principal", e.target.checked)} /> Enlace principal</label>
            {enlaces.map((e) => <label key={e.id} className="com-check"><input type="checkbox" disabled={!editor} checked={marcado(e.id)} onChange={(x) => alternar(e.id, x.target.checked)} /> {e.origen}</label>)}
          </div>
          <small className="sis-mut">Quita el del email si esas personas ya contaron como registro en el formulario. Los enlaces por origen se crean en la pestaña Grupos.</small>

          <div className="com-fila">
            <label>Código de prueba (opcional)<input type="text" disabled={!editor} value={cfg.test_code ?? ""} placeholder="TEST12345" onChange={(e) => set({ test_code: e.target.value })} /></label>
            <small className="sis-mut">De Administrador de eventos › Probar eventos. Mientras esté puesto, los eventos solo salen en esa pantalla: quítalo antes de usarlo de verdad.</small>
          </div>
        </>
      )}
      {editor && (
        <div className="com-fila">
          <button type="button" className="btn primario" disabled={!!ocupado} onClick={guardar}>{ocupado === "guardar" ? "Guardando…" : "Guardar"}</button>
          {cfgMeta(c).activo && <button type="button" className="btn" disabled={!!ocupado} onClick={probar}>{ocupado === "probar" ? "Mandando…" : "Mandar evento de prueba"}</button>}
        </div>
      )}
      {estado && (estado.ok + estado.error + estado.pendiente > 0) && (
        <p className="sis-mut">Mandados: {estado.ok} · por mandar: {estado.pendiente} · con error: {estado.error}{estado.ultimo ? ` (último: ${estado.ultimo})` : ""}</p>
      )}
    </div>
  );
}
