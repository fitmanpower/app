"use client";
// Elegir en qué calendario de Google salen las llamadas, cuáles cuentan como ocupado («conflictos», como en GHL)
// y crear un calendario nuevo para la agenda. Funciona con el enlace personal de la persona (token_google),
// así sirve igual en /g/<token>, en «Mi agenda» y en la ficha del equipo.
import { useEffect, useState } from "react";
import "./elegir-calendario.css";

const FN = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-conexiones`;
type Cal = { id: string; nombre: string; principal: boolean; escribir: boolean; color: string | null };
type Estado = { calendarios?: Cal[]; calendario?: string; conflictos?: string[]; falta_permiso?: boolean; error?: string; reconectar?: boolean };

const llamar = async (accion: string, body: Record<string, unknown>) => {
  const r = await fetch(`${FN}?accion=${accion}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ error: "Sin respuesta" }));
};

export function ElegirCalendario({ token, nombrePersona, onAviso }: { token: string; nombrePersona?: string; onAviso?: (t: string) => void }) {
  const [e, setE] = useState<Estado | null>(null);
  const [cal, setCal] = useState("");
  const [confl, setConfl] = useState<string[]>([]);
  const [cambios, setCambios] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [creando, setCreando] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const aviso = (t: string) => (onAviso ? onAviso(t) : setMsg(t));

  const poner = (j: Estado) => { setE(j); setCal(j.calendario ?? ""); setConfl(j.conflictos ?? []); setCambios(false); };
  const leer = async () => poner((await llamar("gcal_calendarios", { token })) as Estado);
  useEffect(() => { llamar("gcal_calendarios", { token }).then(poner); }, [token]);

  const reconectar = async () => {
    const j = await llamar("gcal_inicio", { token, vuelta: window.location.origin + window.location.pathname });
    if (j.url) window.location.assign(j.url); else aviso(j.error ?? "No se pudo abrir Google");
  };
  const guardar = async () => {
    setOcupado(true);
    const j = await llamar("gcal_guardar", { token, calendario: cal, conflictos: confl });
    setOcupado(false);
    if (j.error) return aviso(j.error);
    aviso("Calendarios guardados"); await leer();
  };
  const crear = async () => {
    if (creando === null) return;
    setOcupado(true);
    const j = await llamar("gcal_crear", { token, nombre: creando, conflictos: confl });
    setOcupado(false);
    if (j.error) { if (j.reconectar) setE({ ...e, falta_permiso: true }); return aviso(j.error); }
    setCreando(null); aviso("Calendario creado: las llamadas saldrán ahí"); await leer();
  };

  if (!e) return <div className="ec"><p className="ec-sub">Cargando tus calendarios…</p></div>;
  if (e.error) return <div className="ec"><p className="ec-err">{e.error}</p>{e.reconectar && <button type="button" className="ec-btn" onClick={reconectar}>Volver a conectar Google</button>}</div>;
  if (e.falta_permiso) return (
    <div className="ec">
      <h4>Elegir calendarios</h4>
      <p className="ec-sub">Para elegir en qué calendario salen las llamadas, cuáles cuentan como ocupado o crear uno nuevo, Google necesita un permiso más. Vuelve a conectar y marca todas las casillas.</p>
      <button type="button" className="ec-btn" onClick={reconectar}>Volver a conectar Google</button>
    </div>
  );
  const cals = e.calendarios ?? [];
  const escribibles = cals.filter((c) => c.escribir);
  const punto = (c: Cal) => <i className="ec-punto" style={{ background: c.color ?? "#98a2b3" }} />;

  return (
    <div className="ec">
      <h4>Calendario de las llamadas</h4>
      <p className="ec-sub">Aquí se crean las llamadas (con su Meet) y tu horario «Disponible».</p>
      <select className="ec-sel" value={cal} onChange={(ev) => { setCal(ev.target.value); if (!confl.includes(ev.target.value)) setConfl([...confl, ev.target.value]); setCambios(true); }}>
        {escribibles.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.principal ? " (principal)" : ""}</option>)}
      </select>
      {creando === null
        ? <button type="button" className="ec-link" onClick={() => setCreando(`Llamadas FitManPower${nombrePersona ? ` · ${nombrePersona.split(" ")[0]}` : ""}`)}>+ Crear un calendario nuevo para las llamadas</button>
        : <div className="ec-crear">
            <input type="text" maxLength={100} value={creando} onChange={(ev) => setCreando(ev.target.value)} placeholder="Nombre del calendario" />
            <button type="button" className="ec-btn" disabled={ocupado || !creando.trim()} onClick={crear}>{ocupado ? "Creando…" : "Crear"}</button>
            <button type="button" className="ec-link" onClick={() => setCreando(null)}>Cancelar</button>
            <p className="ec-sub">Útil si varios closers usan la misma cuenta de Google: cada uno tiene su propio calendario.</p>
          </div>}

      <h4>Calendarios de conflictos</h4>
      <p className="ec-sub">Si tienes algo en cualquiera de estos calendarios, esa hora no se ofrece para reservar.</p>
      <div className="ec-lista">
        {cals.map((c) => (
          <label key={c.id} className="ec-ck">
            <input type="checkbox" checked={confl.includes(c.id)} disabled={c.id === cal}
              onChange={(ev) => { setConfl(ev.target.checked ? [...confl, c.id] : confl.filter((x) => x !== c.id)); setCambios(true); }} />
            {punto(c)}<span>{c.nombre}{c.principal ? " (principal)" : ""}{c.id === cal ? " · el de las llamadas" : ""}</span>
          </label>
        ))}
      </div>
      <div className="ec-pie">
        <button type="button" className="ec-btn" disabled={!cambios || ocupado} onClick={guardar}>{ocupado ? "Guardando…" : "Guardar calendarios"}</button>
        {msg && <span className="ec-sub">{msg}</span>}
      </div>
    </div>
  );
}
