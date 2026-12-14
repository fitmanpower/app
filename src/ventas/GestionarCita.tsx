"use client";
// Página del lead para cambiar la hora o cancelar su llamada (enlace /c/<token> de los emails).
// Siempre pide el motivo; el equipo recibe el aviso con ese motivo.
import { useEffect, useMemo, useState } from "react";
import { FN_AGENDA } from "./datos";

type Info = { nombre: string; inicio: string; fin: string; estado: string; calendario: string; closer: string; zona: string; meet_url: string | null; puede: boolean };
type Paso = "inicio" | "cambiar" | "cancelar" | "hecho";

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
async function llamar(accion: string, cuerpo: object) {
  const r = await fetch(`${FN_AGENDA}?accion=${accion}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error ?? `Error ${r.status}`);
  return j;
}
const zonaLocal = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Madrid"; } catch { return "Europe/Madrid"; } };
const fecha = (iso: string, zona: string) => new Date(iso).toLocaleString("es-ES", { timeZone: zona, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const dia = (iso: string, zona: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: zona });
const hora = (iso: string, zona: string) => new Date(iso).toLocaleTimeString("es-ES", { timeZone: zona, hour: "2-digit", minute: "2-digit" });

export function GestionarCita({ token }: { token: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState("");
  const [paso, setPaso] = useState<Paso>("inicio");
  const [huecos, setHuecos] = useState<string[] | null>(null);
  const [diaSel, setDiaSel] = useState("");
  const [horaSel, setHoraSel] = useState("");
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [hecho, setHecho] = useState("");
  const zona = useMemo(() => zonaLocal(), []);

  useEffect(() => {
    llamar("cita", { token }).then((j: Info) => {
      setInfo(j);
      const a = new URLSearchParams(window.location.search).get("a");
      if (j.puede && (a === "cambiar" || a === "cancelar")) setPaso(a);
    }, (e) => setErr(e.message));
  }, [token]);
  useEffect(() => {
    if (paso !== "cambiar" || huecos) return;
    llamar("cita_huecos", { token }).then((j: { huecos: { inicio: string }[] }) => setHuecos(j.huecos.map((h) => h.inicio)), (e) => setErr(e.message));
  }, [paso, huecos, token]);

  const dias = useMemo(() => [...new Set((huecos ?? []).map((h) => dia(h, zona)))], [huecos, zona]);
  const diaActivo = diaSel || dias[0] || "";
  const horas = (huecos ?? []).filter((h) => dia(h, zona) === diaActivo);
  const motivoOk = motivo.trim().length >= 3;

  async function enviar() {
    setOcupado(true); setErr("");
    try {
      if (paso === "cancelar") {
        await llamar("cancelar", { token, motivo });
        setHecho("Tu llamada se ha cancelado. Si más adelante quieres buscar otra hora, escríbenos.");
      } else {
        const j = await llamar("reagendar", { token, inicio: horaSel, motivo });
        setHecho(`¡Listo! Tu nueva llamada es el ${fecha(j.inicio, zona)}. Te hemos enviado la confirmación por email.`);
      }
      setPaso("hecho");
    } catch (e) { setErr((e as Error).message); if (paso === "cambiar") setHuecos(null); }
    setOcupado(false);
  }

  return (
    <div className="rs">
      <header className="rs-top"><img src={LOGO} alt="FitManPower" /></header>
      <main className="rs-main">
        {!info ? <p className={err ? "rs-err" : "rs-meta"}>{err || "Cargando…"}</p> : paso === "hecho" ? (
          <div className="rs-fin"><div className="rs-check">✓</div><h1>Hecho</h1><p className="rs-desc">{hecho}</p></div>
        ) : (
          <>
            <h1>{info.nombre ? `${info.nombre}, tu llamada` : "Tu llamada"}</h1>
            <p className="rs-desc">
              {info.estado === "cancelada" ? "Esta llamada está cancelada." : info.estado === "pendiente_reagenda" ? "Tenemos que buscarte otra hora: elige la que mejor te venga." : <>📅 <b>{fecha(info.inicio, zona)}</b>{info.closer ? ` con ${info.closer}` : ""}</>}
            </p>
            {!info.puede && info.estado !== "cancelada" && <p className="rs-meta">Esta llamada ya no se puede cambiar desde aquí. Si lo necesitas, escríbenos por WhatsApp.</p>}

            {info.puede && paso === "inicio" && (
              <div className="rs-ops">
                {info.meet_url && <a className="rs-ok" href={info.meet_url}>Entrar a la videollamada</a>}
                <button type="button" className="rs-op" onClick={() => setPaso("cambiar")}><span className="rs-k">↺</span>{info.estado === "pendiente_reagenda" ? "Elegir nueva hora" : "Cambiar la hora"}</button>
                {info.estado !== "pendiente_reagenda" && <button type="button" className="rs-op" onClick={() => setPaso("cancelar")}><span className="rs-k">✕</span>Cancelar la llamada</button>}
              </div>
            )}

            {info.puede && paso === "cambiar" && (
              <>
                <h2 className="rs-q">Elige la nueva hora</h2>
                {!huecos ? <p className="rs-meta">Buscando horas libres…</p> : !huecos.length ? <p className="rs-meta">Ahora mismo no hay otras horas libres. Escríbenos por WhatsApp y te ayudamos.</p> : (
                  <>
                    <div className="rs-dias">
                      {dias.map((d) => {
                        const f = new Date(`${d}T12:00:00`);
                        return <button key={d} type="button" className={`rs-dia${d === diaActivo ? " on" : ""}`} onClick={() => { setDiaSel(d); setHoraSel(""); }}>
                          {f.toLocaleDateString("es-ES", { weekday: "short" })}<b>{f.getDate()}</b>{f.toLocaleDateString("es-ES", { month: "short" })}</button>;
                      })}
                    </div>
                    <div className="rs-horas">
                      {horas.map((h) => <button key={h} type="button" className={`rs-h${h === horaSel ? " on" : ""}`} onClick={() => setHoraSel(h)}>{hora(h, zona)}</button>)}
                    </div>
                    <p className="rs-meta">Horas en tu zona horaria ({zona.replace(/_/g, " ")}).</p>
                  </>
                )}
              </>
            )}

            {info.puede && (paso === "cambiar" || paso === "cancelar") && (
              <>
                <label className="rs-q" htmlFor="motivo" style={{ marginTop: 22 }}>{paso === "cancelar" ? "¿Por qué cancelas la llamada?" : "¿Por qué necesitas cambiarla?"}</label>
                <textarea id="motivo" rows={2} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Escribe el motivo" />
                {err && <p className="rs-err">{err}</p>}
                <div className="rs-nav">
                  <button type="button" className="rs-atras" aria-label="Volver" onClick={() => { setPaso("inicio"); setErr(""); }}>←</button>
                  <button type="button" className="rs-ok" disabled={ocupado || !motivoOk || (paso === "cambiar" && !horaSel)} onClick={enviar}>
                    {ocupado ? "Un momento…" : paso === "cancelar" ? "Cancelar la llamada" : "Cambiar a esta hora"}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
