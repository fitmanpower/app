"use client";
// Mi WhatsApp: cada persona del equipo vincula su propio número por QR en nuestro servidor.
// Para qué se usa (Setting, Closer o Soporte) no se elige: sale de su puesto y de los permisos que le dé un administrador.
import { useCallback, useEffect, useState } from "react";
import { comprobarNumero, conectarMiWhatsapp, leerMiNumero, type MiNumero, type Uso } from "../datos";

const USO: Record<Uso, string> = { setting: "Setting · Conversaciones", closer: "Closer · Llamadas de venta y follow-ups (solo quien ha agendado)", soporte: "Servicio · Soporte (grupos con clientas)" };

export function MiWhatsapp({ empresa, compacto }: { empresa: string; compacto?: boolean }) {
  const [yo, setYo] = useState<MiNumero | null | undefined>(undefined);
  const [conectado, setConectado] = useState<boolean | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const leer = useCallback(() => leerMiNumero(empresa).then((y) => {
    setYo(y);
    if (y?.numero) conectarMiWhatsapp(empresa, {}).then((r) => setConectado(r.conectado), () => setConectado(false));
    else setConectado(false);
  }, () => setYo(null)), [empresa]);
  useEffect(() => { void leer(); }, [leer]);

  // Con el QR a la vista: cada 4 s se mira si ya se escaneó.
  useEffect(() => {
    if (!qr) return;
    const t = setInterval(async () => {
      const r = await conectarMiWhatsapp(empresa, {}).catch(() => null);
      if (r?.conectado) { setQr(null); setConectado(true); if (r.numero) await comprobarNumero(empresa, r.numero); void leer(); }
    }, 4000);
    return () => clearInterval(t);
  }, [qr, empresa, leer]);

  const vincular = async () => {
    setOcupado(true); setError("");
    try {
      const r = await conectarMiWhatsapp(empresa, { crear: true, qr: true });
      if (r.conectado) { setConectado(true); if (r.numero) await comprobarNumero(empresa, r.numero); void leer(); }
      else if (r.qr) setQr(r.qr);
      else setError("El servidor no ha dado el QR. Prueba otra vez en unos segundos.");
    } catch (e) { setError((e as Error).message); }
    setOcupado(false);
  };

  if (yo === undefined || !yo) return null; // sin ficha en el equipo: nada que conectar
  const uso = yo.uso ?? yo.permitido;
  if (!yo.permitido && !yo.numero) return compacto ? null : (
    <section className="gd-card mi-wa"><h3>Mi WhatsApp</h3><p className="meta">Para conectar tu número necesitas acceso a Conversaciones (Setting, Closer o Soporte). Pídeselo a un administrador.</p></section>
  );
  if (compacto && conectado !== false) return null; // en la bandeja solo se avisa si falta conectarlo
  return (
    <section className={compacto ? "mi-wa compacto" : "gd-card mi-wa"}>
      {!compacto && <h3>Mi WhatsApp</h3>}
      {conectado
        ? <p className="meta"><span className="wa-punto ok" /> Conectado{yo.telefono ? ` · ${yo.telefono}` : ""}. Es tu número personal y se usa en {uso ? USO[uso] : "Conversaciones"}.</p>
        : <p className="meta">{yo.numero ? "Tu número no está vinculado." : "Conecta tu número de WhatsApp para escribir desde la app."} Se usará en {uso ? USO[uso] : "Conversaciones"}, según tu puesto.</p>}
      {!conectado && !qr && <button type="button" className="btn primary" disabled={ocupado} onClick={vincular}>{ocupado ? "Preparando…" : yo.numero ? "Vincular de nuevo" : "Conectar mi WhatsApp"}</button>}
      {qr && <div className="wa-qr"><img src={qr} alt="Código QR para vincular tu WhatsApp" /><p className="meta">En tu móvil abre WhatsApp › Dispositivos vinculados › Vincular un dispositivo y escanéalo. Se comprueba solo. <button type="button" className="btn ghost" onClick={vincular}>Nuevo QR</button></p></div>}
      {error && <p className="con-mal">{error}</p>}
    </section>
  );
}
