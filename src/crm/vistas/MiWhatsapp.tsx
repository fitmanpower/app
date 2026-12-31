"use client";
// Mi WhatsApp: cada persona del equipo vincula su propio número por QR en nuestro servidor.
// Es solo suyo. Para qué se usa sale de su puesto, y un administrador puede cambiarlo en Configuración › Números de WhatsApp.
// Debajo salen los números de la empresa a los que tiene acceso.
import { useCallback, useEffect, useState } from "react";
import { FUNCIONES, funcionesPuesto, nombreFuncion, type Funcion } from "@/configuracion/numeros-wa";
import { comprobarNumero, conectarMiWhatsapp, leerMiNumero, leerNumerosUso, type MiNumero, type NumeroUso } from "../datos";

const lista = (fs: Funcion[]) => FUNCIONES.filter((f) => fs.includes(f.k)).map((f) => nombreFuncion(f.k)).join(", ");

export function MiWhatsapp({ empresa, compacto }: { empresa: string; compacto?: boolean }) {
  const [yo, setYo] = useState<MiNumero | null | undefined>(undefined);
  const [conectado, setConectado] = useState<boolean | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [numeros, setNumeros] = useState<NumeroUso[]>([]);
  useEffect(() => { let vivo = true; leerNumerosUso(empresa).then((l) => vivo && setNumeros(l), () => {}); return () => { vivo = false; }; }, [empresa, conectado]);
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
  const uso = yo.uso ?? yo.permitido, mio = numeros.find((n) => n.numero === yo.numero);
  const para = mio ? lista(mio.funciones) : uso ? lista(funcionesPuesto(uso)) : "Conversaciones";
  const empresaNums = numeros.filter((n) => n.puede && !n.equipo_id);
  const deEmpresa = !!empresaNums.length && <p className="meta">También puedes usar {empresaNums.map((n, i) => <span key={n.numero}>{i ? "; " : ""}<b>{n.nombre || n.telefono}</b> ({lista(n.funciones)})</span>)}.</p>;
  if (compacto && empresaNums.length) return null; // ya puede escribir desde uno de la empresa
  if (!yo.permitido && !yo.numero) return compacto ? null : (
    <section className="gd-card mi-wa"><h3>Mi WhatsApp</h3><p className="meta">Para conectar tu número necesitas acceso a Conversaciones (Setting, Closer o Soporte). Pídeselo a un administrador.</p>{deEmpresa}</section>
  );
  if (compacto && conectado !== false) return null; // en la bandeja solo se avisa si falta conectarlo
  return (
    <section className={compacto ? "mi-wa compacto" : "gd-card mi-wa"}>
      {!compacto && <h3>Mi WhatsApp</h3>}
      {conectado
        ? <p className="meta"><span className="wa-punto ok" /> Conectado{yo.telefono ? ` · ${yo.telefono}` : ""}. Es solo tuyo y se usa para {para}.</p>
        : <p className="meta">{yo.numero ? "Tu número no está vinculado." : "Conecta tu número de WhatsApp para escribir desde la app."} Será solo tuyo y se usará para {para}.</p>}
      {!conectado && !qr && <button type="button" className="btn primary" disabled={ocupado} onClick={vincular}>{ocupado ? "Preparando…" : yo.numero ? "Vincular de nuevo" : "Conectar mi WhatsApp"}</button>}
      {qr && <div className="wa-qr"><img src={qr} alt="Código QR para vincular tu WhatsApp" /><p className="meta">En tu móvil abre WhatsApp › Dispositivos vinculados › Vincular un dispositivo y escanéalo. Se comprueba solo. <button type="button" className="btn ghost" onClick={vincular}>Nuevo QR</button></p></div>}
      {!compacto && deEmpresa}
      {error && <p className="con-mal">{error}</p>}
    </section>
  );
}
