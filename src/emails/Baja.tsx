"use client";
// Baja de los emails, para quien los recibe.
import { useEffect, useState } from "react";
import { esUuid, publico } from "./publico";

type Info = { email: string; baja: boolean; marca: string };

export function Baja({ token, campana }: { token: string; campana: string | null }) {
  const [info, setInfo] = useState<Info | null | "cargando" | "error">("cargando");
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    if (!esUuid(token)) { Promise.resolve().then(() => setInfo(null)); return; }
    publico().rpc("mkt_em_baja_ver", { t: token }).then(({ data, error }) => setInfo(error ? "error" : (data as Info | null)));
  }, [token]);
  const hacer = async (baja: boolean) => {
    setOcupado(true); setFallo(false);
    const { data, error } = baja ? await publico().rpc("mkt_em_baja", { t: token, c: esUuid(campana) ? campana : null }) : await publico().rpc("mkt_em_volver", { t: token });
    if (error || !data) setFallo(true); else setInfo((i) => (i && typeof i === "object" ? { ...i, baja } : i));
    setOcupado(false);
  };
  return (
    <main className="auth"><form onSubmit={(e) => { e.preventDefault(); void hacer(true); }}>
      {info === "cargando" ? <p>Cargando…</p>
        : info === "error" ? <p className="msg">No se ha podido cargar. Recarga la página.</p>
        : !info ? <><h1>Enlace no válido</h1><p>Si es un email de prueba, es normal. Si no, responde al email y te damos de baja a mano.</p></>
        : info.baja ? <><h1>Ya no recibirás más emails</h1><p>Hemos dado de baja {info.email} de los emails de {info.marca}.</p><button type="button" className="link" disabled={ocupado} onClick={() => hacer(false)}>Ha sido un error, quiero seguir recibiéndolos</button></>
        : <><h1>¿Dejamos de escribirte?</h1><p>{info.email} dejará de recibir los emails de {info.marca}.</p><button className="primary" disabled={ocupado}>Darme de baja</button></>}
      {fallo && <p className="msg">No se ha podido hacer. Prueba otra vez.</p>}
    </form></main>
  );
}
