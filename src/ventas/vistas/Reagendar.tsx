"use client";
// Reagendar una llamada en una sola ventana, desde la tabla de Llamadas de venta y desde la ficha:
// · Elegir hora: las horas libres del closer (o cualquier otra) y un botón que ya dice a qué día y hora pasa.
// · Que elija el lead: mensaje con su enlace para mandárselo por WhatsApp; mientras tanto queda «Pendiente de reagenda».
// · Aún no se sabe: queda «Pendiente de reagenda» con el día para volver a escribirle.
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { supabase } from "@/lib/supabase";
import { guardarLlamada, type Visibles } from "@/closer/datos";
import { aDia, deDia } from "@/closer/logica";
import { huecosParaMover, moverCita } from "../datos";
import { leerLlamada, type Llamada } from "../llamada";
import { ACTIVAS, REAGENDABLES, type Persona } from "../logica";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hora2 = (d: string) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const diaCorto = (d: string) => cap(new Date(d).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(".", ""));
const cuando = (d: string) => `${new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })} a las ${hora2(d)}`;
const manana = () => { const d = new Date(); d.setDate(d.getDate() + 1); return iso(d); };

type Modo = "hora" | "lead" | "luego";
type Cita = Pick<Llamada, "id" | "empresa_id" | "inicio" | "estado" | "nombre" | "email" | "telefono" | "equipo_id"> & { fup_at?: string | null };

export function Reagendar({ cita: c, equipo, vis, venta = true, inicial = "hora", onCerrar, onListo, onChat }: {
  cita: Cita; equipo: Persona[]; vis: Visibles | null; /** Solo las de venta quedan «Pendiente de reagenda». */ venta?: boolean; inicial?: Modo;
  onCerrar: () => void; /** La llamada ya cambiada. */ onListo: (n: Llamada) => void; /** Abre su WhatsApp con el mensaje escrito. */ onChat?: (texto: string) => void;
}) {
  const { edita, aviso } = useMarketing();
  const [modo, setModo] = useState<Modo>(inicial);
  const [closer, setCloser] = useState(c.equipo_id ?? "");
  const [huecos, setHuecos] = useState<string[] | null>(null);
  const [dia, setDia] = useState("");
  const [hora, setHora] = useState("");
  const [fuera, setFuera] = useState(false);
  const [fecha, setFecha] = useState("");
  const [horaF, setHoraF] = useState(hora2(c.inicio));
  const [motivo, setMotivo] = useState("");
  const [volver, setVolver] = useState(aDia(c.fup_at) || manana());
  const [token, setToken] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quien edita Calendarios la puede pasar a cualquier closer; un closer, solo a él y a su gente.
  const todos = edita("calendarios") || !!vis?.admin;
  const closers = equipo.filter((p) => p.id === c.equipo_id || (p.activo && p.roles?.includes("closer") && (todos || !!vis?.ids.includes(p.id))));
  const nombreDe = (id: string) => equipo.find((p) => p.id === id)?.nombre ?? "sin closer";
  const lead = c.nombre || c.email || "Sin nombre", pila = (c.nombre ?? "").trim().split(/\s+/)[0];
  const cambiaCloser = closer !== (c.equipo_id ?? "");
  const enPie = ACTIVAS.includes(c.estado), hecha = !REAGENDABLES.includes(c.estado);

  useEffect(() => {
    if (!closer) return;
    let vivo = true;
    huecosParaMover(c.empresa_id, c.id, closer).then((h) => { if (!vivo) return; setHuecos(h); setDia(h[0] ? iso(new Date(h[0])) : ""); setHora(""); if (!h.length) setFuera(true); },
      (e) => { if (vivo) { setHuecos([]); setError("No se pudieron leer las horas libres: " + (e as Error).message); } });
    return () => { vivo = false; };
  }, [closer, c.id, c.empresa_id]);
  useEffect(() => {
    supabase().from("mkt_citas").select("token").eq("id", c.id).maybeSingle().then(({ data }) => {
      const t = (data as { token?: string } | null)?.token ?? null;
      setToken(t);
      if (t) setMensaje(`Hola${pila ? " " + pila : ""}, vamos a buscar otra hora para tu llamada. Elige aquí la que mejor te venga: ${window.location.origin}/c/${t}?a=cambiar`);
    }, () => {});
  }, [c.id, pila]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onCerrar(); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onCerrar]);

  const porDia = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const h of huecos ?? []) { const k = iso(new Date(h)); m.set(k, [...(m.get(k) ?? []), h]); }
    return m;
  }, [huecos]);
  const aMano = fuera && fecha && horaF ? new Date(`${fecha}T${horaF}`) : null;
  const elegida = fuera ? (aMano && !isNaN(+aMano) ? aMano.toISOString() : "") : hora;
  const pasada = !!elegida && new Date(elegida) < new Date();

  const hacer = async (f: () => Promise<void>) => {
    setGuardando(true); setError(null);
    try { await f(); } catch (e) { setError((e as Error).message); setGuardando(false); }
  };
  const mover = () => hacer(async () => {
    // Sin hora elegida solo cambia el closer: misma hora (fuera de su horario si a esa hora no está libre).
    const inicio = elegida || new Date(c.inicio).toISOString();
    await moverCita(c.empresa_id, c.id, { inicio, equipo_id: closer, fuera: elegida ? fuera : !(huecos ?? []).includes(inicio), motivo: motivo.trim() || undefined });
    const n = await leerLlamada(c.id);
    // Si estaba cancelada, en Google salía tachada y sin ocupar la agenda: se vuelve a poner bien.
    if (!enPie) supabase().functions.invoke("mkt-conexiones?accion=cita", { body: { empresa: c.empresa_id, cita: c.id } }).catch(() => {});
    aviso(elegida ? `Reagendada: ${cuando(n.inicio)}` : `Ahora la lleva ${nombreDe(closer)}`);
    onListo(n); onCerrar();
  });
  /** Queda sin hora: deja de ocupar la agenda y ese día sale en Follow-ups. */
  const pendiente = async () => {
    await guardarLlamada(c.id, { estado: "pendiente_reagenda", fup_at: deDia(volver), ...(motivo.trim() ? { nota_nueva: "Reagenda: " + motivo.trim() } : {}) });
    onListo(await leerLlamada(c.id));
  };
  const mandar = (como: "chat" | "copiar") => hacer(async () => {
    if (!volver) throw new Error("Pon el día para volver a escribirle si no elige.");
    if (como === "copiar") {
      try { await navigator.clipboard.writeText(mensaje); } catch { throw new Error("No se pudo copiar: selecciona el texto y cópialo a mano."); }
    }
    await pendiente();
    if (como === "copiar") aviso("Mensaje copiado. La llamada queda pendiente de reagenda");
    onCerrar();
    if (como === "chat") onChat?.(mensaje);
  });
  const luego = () => hacer(async () => {
    if (!volver) throw new Error("Pon el día para volver a escribirle.");
    await pendiente(); aviso("Queda pendiente de reagenda"); onCerrar();
  });

  const campoVolver = (t: string) => <label className="rg-campo">{t}<input type="date" value={volver} min={iso(new Date())} onChange={(e) => setVolver(e.target.value)} /></label>;

  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !guardando) onCerrar(); }}>
      <div className="cl-modal-c rg" role="dialog" aria-modal="true" aria-label={"Reagendar la llamada con " + lead}>
        <div className="cl-modal-cab">
          <div><h2>{hecha ? "Cambiar hora o closer" : "Reagendar"}</h2><small>{lead} · {enPie || hecha ? "" : "era el "}{cuando(c.inicio)}</small></div>
          <button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>

        {venta && !hecha && <div className="frm-seg rg-modos" role="tablist" aria-label="Cómo reagendar">
          {([["hora", "Elegir hora"], ["lead", "Que elija el lead"], ["luego", "Aún no se sabe"]] as [Modo, string][]).map(([k, t]) =>
            <button key={k} type="button" role="tab" aria-selected={modo === k} disabled={guardando} onClick={() => { setModo(k); setError(null); }}>{t}</button>)}
        </div>}

        {modo === "hora" && <>
          {closers.length > 1 && <label className="rg-campo">Closer
            <select value={closer} onChange={(e) => { setHuecos(null); setHora(""); setFuera(false); setError(null); setCloser(e.target.value); }}>
              {!c.equipo_id && <option value="">— Elige —</option>}
              {closers.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.id === c.equipo_id ? " (el actual)" : ""}</option>)}</select></label>}
          {!fuera && closer && (huecos === null ? <p className="mut">Buscando horas libres…</p> : <>
            <div className="fc-dias">{[...porDia.keys()].map((k) => <button key={k} type="button" aria-pressed={k === dia} className={"fc-dia" + (k === dia ? " on" : "")} onClick={() => { setDia(k); setHora(""); }}>{diaCorto(k + "T12:00:00")}</button>)}</div>
            <div className="fc-horas">{(porDia.get(dia) ?? []).map((h) => <button key={h} type="button" aria-pressed={h === hora} className={"fc-hora" + (h === hora ? " on" : "")} onClick={() => setHora(h)}>{hora2(h)}</button>)}</div>
          </>)}
          {fuera && <>
            {huecos && !huecos.length && <p className="mut">No hay horas libres que proponer. Elige el día y la hora a mano.</p>}
            <div className="rg-fuera"><label className="rg-campo">Día<input type="date" value={fecha} min={iso(new Date())} onChange={(e) => setFecha(e.target.value)} /></label>
              <label className="rg-campo">Hora<input type="time" step={300} value={horaF} onChange={(e) => setHoraF(e.target.value)} /></label></div>
            {elegida && huecos && !huecos.includes(elegida) && <p className="mut">{pasada ? "Esa hora ya ha pasado." : "Fuera de las horas libres del closer: comprueba que puede."}</p>}
          </>}
          {!!huecos?.length && <button type="button" className="fc-link rg-otra" onClick={() => { setFuera((x) => !x); setHora(""); }}>{fuera ? "Ver las horas libres" : "Poner otro día u hora"}</button>}
          <label className="rg-campo">Motivo (opcional)<input type="text" value={motivo} maxLength={300} placeholder="Ej.: le ha surgido trabajo" onChange={(e) => setMotivo(e.target.value)} /></label>
        </>}

        {modo === "lead" && <>
          <label className="rg-campo">Mensaje<textarea rows={4} value={mensaje} onChange={(e) => setMensaje(e.target.value)} placeholder="Preparando su enlace…" /></label>
          {campoVolver("Si no elige, escribirle el")}
          <p className="mut">Hasta que elija hora queda «Pendiente de reagenda» y deja de ocupar la agenda.</p>
        </>}

        {modo === "luego" && <>
          {campoVolver("Volver a escribirle el")}
          <label className="rg-campo">Nota (opcional)<input type="text" value={motivo} maxLength={300} placeholder="Ej.: me dice algo cuando vuelva de viaje" onChange={(e) => setMotivo(e.target.value)} /></label>
          <p className="mut">Ese día te sale en Follow-ups. Mientras tanto cuenta como cancelada en las métricas.</p>
        </>}

        {error && <p className="cl-error" role="alert">{error}</p>}
        <div className="cl-modal-pie">
          {modo === "hora" && <button type="button" className="btn primary" disabled={guardando || !closer || pasada || (!elegida && (!cambiaCloser || fuera))} onClick={mover}>
            {guardando ? "Guardando…" : elegida ? `Pasar al ${diaCorto(elegida).toLowerCase()}, ${hora2(elegida)}` : cambiaCloser && !fuera ? "Cambiar solo el closer" : "Elige una hora"}</button>}
          {modo === "lead" && <>
            <button type="button" className={"btn" + (c.telefono && onChat ? "" : " primary")} disabled={guardando || !token} onClick={() => mandar("copiar")}>Copiar mensaje</button>
            {c.telefono && onChat && <button type="button" className="btn primary" disabled={guardando || !token || !mensaje.trim()} onClick={() => mandar("chat")}>{guardando ? "Guardando…" : "Abrir su WhatsApp"}</button>}</>}
          {modo === "luego" && <button type="button" className="btn primary" disabled={guardando} onClick={luego}>{guardando ? "Guardando…" : "Dejar pendiente"}</button>}
        </div>
      </div>
    </div>
  );
}
